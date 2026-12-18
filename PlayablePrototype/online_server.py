"""
Hide & Throw — Combined HTTP + RFC 6455 WebSocket 4-Player Server
Zero external dependencies (Python 3.10.5 stdlib asyncio).
Serves PlayablePrototype/ at /, Shared/ at /Shared/, /api/info, and WebSocket /ws.
"""

import asyncio
import base64
import hashlib
import json
import math
import mimetypes
import os
import re
import socket
import struct
import sys
import time

PROTO_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(PROTO_DIR, ".."))
SHARED_DIR = os.path.join(PROJECT_ROOT, "Shared")

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".txt": "text/plain; charset=utf-8",
}


def detect_lan_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
    except OSError:
        pass
    try:
        host_ip = socket.gethostbyname(socket.gethostname())
        if host_ip and not host_ip.startswith("127."):
            return host_ip
    except OSError:
        pass
    return "127.0.0.1"


def load_shared_configs():
    with open(os.path.join(SHARED_DIR, "game_constants.json"), "r", encoding="utf-8") as f:
        constants = json.load(f)
    with open(os.path.join(SHARED_DIR, "arena_layout.json"), "r", encoding="utf-8") as f:
        arena = json.load(f)
    return constants, arena


def encode_ws_frame(payload_bytes, opcode=0x1):
    length = len(payload_bytes)
    header = bytearray([0x80 | (opcode & 0x0F)])
    if length < 126:
        header.append(length)
    elif length < 65536:
        header.append(126)
        header.extend(struct.pack("!H", length))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", length))
    return bytes(header) + payload_bytes


async def read_ws_frame(reader):
    b1_b2 = await reader.readexactly(2)
    b1, b2 = b1_b2[0], b1_b2[1]
    fin = (b1 & 0x80) != 0
    opcode = b1 & 0x0F
    masked = (b2 & 0x80) != 0
    length = b2 & 0x7F

    if length == 126:
        ext = await reader.readexactly(2)
        length = struct.unpack("!H", ext)[0]
    elif length == 127:
        ext = await reader.readexactly(8)
        length = struct.unpack("!Q", ext)[0]

    if length > 2 * 1024 * 1024:
        raise ValueError("WebSocket frame too large")

    mask_key = await reader.readexactly(4) if masked else None
    payload = await reader.readexactly(length) if length > 0 else b""

    if masked and mask_key:
        payload = bytes(payload[i] ^ mask_key[i % 4] for i in range(length))

    return fin, opcode, payload


class PlayerConn:
    def __init__(self, player_id, writer, room, name, preset_idx, hat, spawn):
        self.id = player_id
        self.writer = writer
        self.room = room
        self.name = name
        self.preset_idx = preset_idx
        self.hat = hat

        self.x = float(spawn["x"])
        self.y = float(spawn.get("y", 0.0))
        self.z = float(spawn["z"])
        self.vx = 0.0
        self.vy = 0.0
        self.vz = 0.0
        self.yaw = math.atan2(-self.x, -self.z)
        self.pitch = 0.0
        self.crouching = False
        self.peek = 0.0
        self.charging = False
        self.charge_alpha = 0.0

        self.health = room.max_health
        self.max_health = room.max_health
        self.rocks = room.starting_rocks
        self.max_rocks = room.max_rocks
        self.alive = True
        self.eliminations = 0
        self.deaths = 0
        self.spawn_protection_until = time.monotonic() + room.spawn_protection_sec
        self.last_throw_time = 0.0

    def to_public_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "presetIdx": self.preset_idx,
            "hat": self.hat,
            "x": self.x,
            "y": self.y,
            "z": self.z,
            "vx": self.vx,
            "vy": self.vy,
            "vz": self.vz,
            "yaw": self.yaw,
            "pitch": self.pitch,
            "crouching": self.crouching,
            "peek": self.peek,
            "charging": self.charging,
            "chargeAlpha": self.charge_alpha,
            "health": self.health,
            "maxHealth": self.max_health,
            "rocks": self.rocks,
            "alive": self.alive,
            "eliminations": self.eliminations,
            "deaths": self.deaths,
            "spawnProtected": time.monotonic() < self.spawn_protection_until,
        }


class GameRoom:
    def __init__(self, code, constants, arena_data, on_empty_cb):
        self.code = code
        self.constants = constants
        self.arena_data = arena_data
        self.on_empty_cb = on_empty_cb

        self.max_players = int(constants["match"]["maxPlayers"])
        self.target_score = int(constants["match"]["targetScore"])
        self.respawn_delay = float(constants["match"]["respawnDelaySec"])
        self.spawn_protection_sec = float(constants["match"]["spawnProtectionSec"])

        self.max_health = int(constants["player"]["maxHealth"])
        self.starting_rocks = int(constants["rock"]["startingRocks"])
        self.max_rocks = int(constants["rock"]["maxCarry"])
        self.pile_respawn_sec = float(constants["rock"]["pileRespawnSec"])
        self.center_pile_respawn_sec = float(constants["rock"]["centerPileRespawnSec"])

        self.players = {}
        self.next_player_num = 1
        self.match_ended = False
        self.winner_id = None
        self.piles = {}
        self.pile_specs = {}
        self._bg_tasks = set()
        self._reset_piles()

    def _reset_piles(self):
        for p in self.arena_data["rockPiles"]:
            self.piles[p["id"]] = True
            self.pile_specs[p["id"]] = p

    def _spawn_task(self, coro):
        task = asyncio.create_task(coro)
        self._bg_tasks.add(task)
        task.add_done_callback(self._bg_tasks.discard)
        return task

    async def send_json(self, writer, payload):
        if writer.is_closing():
            return
        try:
            data = json.dumps(payload, separators=(",", ":")).encode("utf-8")
            writer.write(encode_ws_frame(data, 0x1))
            await writer.drain()
        except (OSError, ConnectionError, RuntimeError):
            pass

    async def broadcast(self, payload, exclude_id=None):
        data = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        frame = encode_ws_frame(data, 0x1)
        dead = []
        for pid, p in list(self.players.items()):
            if pid == exclude_id:
                continue
            if p.writer.is_closing():
                dead.append(pid)
                continue
            try:
                p.writer.write(frame)
            except (OSError, ConnectionError, RuntimeError):
                dead.append(pid)
        for pid in list(self.players.keys()):
            if pid != exclude_id and pid not in dead:
                try:
                    await self.players[pid].writer.drain()
                except (OSError, ConnectionError, RuntimeError):
                    dead.append(pid)
        for pid in dead:
            await self.remove_player(pid)

    def choose_safe_spawn(self, exclude_id=None):
        spawns = self.arena_data["spawns"]
        others = [p for pid, p in self.players.items() if pid != exclude_id and p.alive]
        if not others:
            return spawns[len(self.players) % len(spawns)]

        best_sp = spawns[0]
        best_min_dist_sq = -1.0
        for sp in spawns:
            min_d_sq = float("inf")
            for o in others:
                dx = sp["x"] - o.x
                dz = sp["z"] - o.z
                d_sq = dx * dx + dz * dz
                if d_sq < min_d_sq:
                    min_d_sq = d_sq
            if min_d_sq > best_min_dist_sq:
                best_min_dist_sq = min_d_sq
                best_sp = sp
        return best_sp

    async def add_player(self, writer, join_msg):
        if len(self.players) >= self.max_players:
            await self.send_json(writer, {"type": "error", "message": "Phòng đã đầy (4/4)!"})
            return None

        pid = f"p{self.next_player_num}"
        self.next_player_num += 1

        raw_name = str(join_msg.get("name", "")).strip()[:16]
        if not raw_name:
            raw_name = f"Player {len(self.players) + 1}"

        preset_idx = int(join_msg.get("presetIdx", len(self.players) % 4)) % 4
        hat = str(join_msg.get("hat", "headband"))[:16]
        if hat not in ("headband", "cap", "spiky", "beanie"):
            hat = "headband"

        spawn = self.choose_safe_spawn()
        player = PlayerConn(pid, writer, self, raw_name, preset_idx, hat, spawn)
        self.players[pid] = player

        await self.send_json(
            writer,
            {
                "type": "welcome",
                "selfId": pid,
                "room": self.code,
                "targetScore": self.target_score,
                "maxPlayers": self.max_players,
                "matchEnded": self.match_ended,
                "winnerId": self.winner_id,
                "players": [p.to_public_dict() for p in self.players.values()],
                "piles": dict(self.piles),
            },
        )

        await self.broadcast({"type": "player_joined", "player": player.to_public_dict()}, exclude_id=pid)
        return player

    async def remove_player(self, pid):
        player = self.players.pop(pid, None)
        if player is None:
            return
        await self.broadcast({"type": "player_left", "playerId": pid})
        if not self.players:
            for t in list(self._bg_tasks):
                t.cancel()
            self._bg_tasks.clear()
            self.on_empty_cb(self.code)

    async def handle_message(self, player, msg):
        mtype = msg.get("type")

        if mtype == "state":
            if not player.alive or self.match_ended:
                return
            player.x = float(msg.get("x", player.x))
            player.y = float(msg.get("y", player.y))
            player.z = float(msg.get("z", player.z))
            player.vx = float(msg.get("vx", 0.0))
            player.vy = float(msg.get("vy", 0.0))
            player.vz = float(msg.get("vz", 0.0))
            player.yaw = float(msg.get("yaw", player.yaw))
            player.pitch = float(msg.get("pitch", player.pitch))
            player.crouching = bool(msg.get("crouching", False))
            player.peek = max(-1.0, min(1.0, float(msg.get("peek", 0.0))))
            player.charging = bool(msg.get("charging", False))
            player.charge_alpha = max(0.0, min(1.0, float(msg.get("chargeAlpha", 0.0))))

            await self.broadcast(
                {
                    "type": "peer_state",
                    "id": player.id,
                    "x": player.x,
                    "y": player.y,
                    "z": player.z,
                    "vx": player.vx,
                    "vy": player.vy,
                    "vz": player.vz,
                    "yaw": player.yaw,
                    "pitch": player.pitch,
                    "crouching": player.crouching,
                    "peek": player.peek,
                    "charging": player.charging,
                    "chargeAlpha": player.charge_alpha,
                    "spawnProtected": time.monotonic() < player.spawn_protection_until,
                },
                exclude_id=player.id,
            )

        elif mtype == "throw":
            now = time.monotonic()
            if self.match_ended or not player.alive or player.rocks <= 0:
                await self.send_json(player.writer, {"type": "self_rocks", "rocks": player.rocks})
                return
            if now - player.last_throw_time < 0.18:
                return

            player.last_throw_time = now
            player.rocks -= 1
            player.charging = False
            player.charge_alpha = 0.0

            charge = max(0.0, min(1.0, float(msg.get("charge", 0.0))))
            origin = msg.get("origin") or [player.x, player.y + 1.2, player.z]
            direction = msg.get("dir") or [0.0, 0.2, 1.0]

            await self.send_json(player.writer, {"type": "self_rocks", "rocks": player.rocks})
            await self.broadcast(
                {
                    "type": "peer_throw",
                    "playerId": player.id,
                    "origin": origin[:3],
                    "dir": direction[:3],
                    "charge": charge,
                },
                exclude_id=player.id,
            )

        elif mtype == "pickup":
            if self.match_ended or not player.alive or player.rocks >= self.max_rocks:
                return
            pile_id = str(msg.get("pileId", ""))
            if pile_id not in self.piles or not self.piles[pile_id]:
                return

            spec = self.pile_specs[pile_id]
            granted = int(spec.get("rocksGranted", 2))
            player.rocks = min(self.max_rocks, player.rocks + granted)
            self.piles[pile_id] = False

            await self.send_json(player.writer, {"type": "self_rocks", "rocks": player.rocks})
            await self.broadcast({"type": "pile_state", "pileId": pile_id, "available": False})

            delay = self.center_pile_respawn_sec if spec.get("isCenter") else self.pile_respawn_sec
            self._spawn_task(self._respawn_pile_after(pile_id, delay))

        elif mtype == "hit":
            if self.match_ended or not player.alive:
                return
            target_id = str(msg.get("targetId", ""))
            target = self.players.get(target_id)
            if not target or target is player or not target.alive:
                return
            if time.monotonic() < target.spawn_protection_until:
                return

            dmg = max(1, min(3, int(msg.get("damage", 1))))
            is_headshot = bool(msg.get("isHeadshot", False))
            is_full_charge = bool(msg.get("isFullCharge", False))
            knock_dir = msg.get("knockDir") or [0.0, 0.0, 0.0]
            point = msg.get("point") or [target.x, target.y + 1.0, target.z]

            target.health = max(0, target.health - dmg)
            eliminated = target.health <= 0

            await self.broadcast(
                {
                    "type": "player_hit",
                    "attackerId": player.id,
                    "targetId": target.id,
                    "damage": dmg,
                    "health": target.health,
                    "isHeadshot": is_headshot,
                    "isFullCharge": is_full_charge,
                    "knockDir": knock_dir[:3],
                    "point": point[:3],
                }
            )

            if eliminated:
                target.alive = False
                target.charging = False
                target.charge_alpha = 0.0
                target.deaths += 1
                player.eliminations += 1

                await self.broadcast(
                    {
                        "type": "player_eliminated",
                        "attackerId": player.id,
                        "attackerName": player.name,
                        "attackerScore": player.eliminations,
                        "targetId": target.id,
                        "targetName": target.name,
                        "targetDeaths": target.deaths,
                        "isHeadshot": is_headshot,
                        "isFullCharge": is_full_charge,
                        "respawnDelay": self.respawn_delay,
                    }
                )

                if player.eliminations >= self.target_score:
                    self.match_ended = True
                    self.winner_id = player.id
                    await self.broadcast(
                        {
                            "type": "match_victory",
                            "winnerId": player.id,
                            "winnerName": player.name,
                            "scores": [
                                {
                                    "id": p.id,
                                    "name": p.name,
                                    "eliminations": p.eliminations,
                                    "deaths": p.deaths,
                                }
                                for p in self.players.values()
                            ],
                        }
                    )
                else:
                    self._spawn_task(self._respawn_player_after(target.id, self.respawn_delay))

        elif mtype == "restart":
            await self.restart_match()

    async def _respawn_pile_after(self, pile_id, delay):
        try:
            await asyncio.sleep(delay)
        except asyncio.CancelledError:
            return
        if pile_id in self.piles:
            self.piles[pile_id] = True
            await self.broadcast({"type": "pile_state", "pileId": pile_id, "available": True})

    async def _respawn_player_after(self, target_id, delay):
        try:
            await asyncio.sleep(delay)
        except asyncio.CancelledError:
            return
        target = self.players.get(target_id)
        if not target or self.match_ended:
            return
        sp = self.choose_safe_spawn(exclude_id=target_id)
        target.x = float(sp["x"])
        target.y = float(sp.get("y", 0.0))
        target.z = float(sp["z"])
        target.vx = target.vy = target.vz = 0.0
        target.yaw = math.atan2(-target.x, -target.z)
        target.pitch = 0.0
        target.crouching = False
        target.peek = 0.0
        target.health = self.max_health
        target.rocks = self.starting_rocks
        target.alive = True
        target.charging = False
        target.charge_alpha = 0.0
        target.spawn_protection_until = time.monotonic() + self.spawn_protection_sec

        await self.broadcast(
            {
                "type": "player_respawn",
                "player": target.to_public_dict(),
            }
        )

    async def restart_match(self):
        for t in list(self._bg_tasks):
            t.cancel()
        self._bg_tasks.clear()
        self.match_ended = False
        self.winner_id = None
        self._reset_piles()

        spawns = self.arena_data["spawns"]
        for idx, p in enumerate(self.players.values()):
            sp = spawns[idx % len(spawns)]
            p.x = float(sp["x"])
            p.y = float(sp.get("y", 0.0))
            p.z = float(sp["z"])
            p.vx = p.vy = p.vz = 0.0
            p.yaw = math.atan2(-p.x, -p.z)
            p.pitch = 0.0
            p.crouching = False
            p.peek = 0.0
            p.health = self.max_health
            p.rocks = self.starting_rocks
            p.alive = True
            p.charging = False
            p.charge_alpha = 0.0
            p.eliminations = 0
            p.deaths = 0
            p.spawn_protection_until = time.monotonic() + self.spawn_protection_sec

        await self.broadcast(
            {
                "type": "match_reset",
                "players": [p.to_public_dict() for p in self.players.values()],
                "piles": dict(self.piles),
            }
        )


class HideAndThrowOnlineServer:
    def __init__(self, host="0.0.0.0", port=8765):
        self.host = host
        self.port = port
        self.lan_ip = detect_lan_ip()
        self.constants, self.arena_data = load_shared_configs()
        self.rooms = {}
        self.server = None

    def _on_room_empty(self, code):
        self.rooms.pop(code, None)

    def _get_or_create_room(self, raw_code):
        cleaned = re.sub(r"[^A-Za-z0-9]", "", str(raw_code or "")).upper()[:12]
        if not cleaned:
            cleaned = "SOLO"
        if cleaned not in self.rooms:
            self.rooms[cleaned] = GameRoom(cleaned, self.constants, self.arena_data, self._on_room_empty)
        return self.rooms[cleaned]

    async def start(self):
        self.server = await asyncio.start_server(self._handle_client, self.host, self.port)
        sock = self.server.sockets[0]
        self.port = sock.getsockname()[1]
        print(
            f"[HideAndThrow Online] Serving HTTP + WebSocket on http://127.0.0.1:{self.port} "
            f"(LAN: http://{self.lan_ip}:{self.port})",
            flush=True,
        )
        return self.server

    async def close(self):
        if self.server is not None:
            self.server.close()
            await self.server.wait_closed()
            self.server = None

    async def _handle_client(self, reader, writer):
        try:
            raw_head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=10.0)
        except Exception:
            writer.close()
            return

        head_text = raw_head.decode("latin-1", errors="replace")
        lines = head_text.split("\r\n")
        if not lines:
            writer.close()
            return

        parts = lines[0].split(" ")
        if len(parts) < 2:
            writer.close()
            return

        method, raw_target = parts[0].upper(), parts[1]
        headers = {}
        for line in lines[1:]:
            if ":" in line:
                k, v = line.split(":", 1)
                headers[k.strip().lower()] = v.strip()

        clean_path = raw_target.split("?", 1)[0].split("#", 1)[0]

        # WebSocket Upgrade
        if clean_path == "/ws" and headers.get("upgrade", "").lower() == "websocket":
            ws_key = headers.get("sec-websocket-key", "")
            if not ws_key:
                await self._send_http_bytes(writer, 400, "text/plain", b"Missing Sec-WebSocket-Key")
                return
            accept_token = base64.b64encode(hashlib.sha1((ws_key + WS_GUID).encode("ascii")).digest()).decode("ascii")
            handshake = (
                "HTTP/1.1 101 Switching Protocols\r\n"
                "Upgrade: websocket\r\n"
                "Connection: Upgrade\r\n"
                f"Sec-WebSocket-Accept: {accept_token}\r\n"
                "\r\n"
            ).encode("ascii")
            writer.write(handshake)
            await writer.drain()
            await self._handle_ws_session(reader, writer)
            return

        if method not in ("GET", "HEAD"):
            await self._send_http_bytes(writer, 405, "text/plain", b"Method Not Allowed")
            return

        if clean_path == "/api/info":
            total_players = sum(len(r.players) for r in self.rooms.values())
            payload = json.dumps(
                {
                    "lanIp": self.lan_ip,
                    "port": self.port,
                    "rooms": len(self.rooms),
                    "players": total_players,
                }
            ).encode("utf-8")
            await self._send_http_bytes(writer, 200, "application/json; charset=utf-8", payload, head_only=(method == "HEAD"))
            return

        await self._serve_static(writer, clean_path, head_only=(method == "HEAD"))

    async def _serve_static(self, writer, clean_path, head_only=False):
        if clean_path.startswith("/Shared/"):
            base_dir = SHARED_DIR
            rel = clean_path[len("/Shared/"):].lstrip("/")
        else:
            base_dir = PROTO_DIR
            rel = clean_path.lstrip("/")
            if rel == "":
                rel = "index.html"

        base_real = os.path.realpath(base_dir)
        target_real = os.path.realpath(os.path.join(base_real, rel))

        if not (target_real == base_real or target_real.startswith(base_real + os.sep)):
            await self._send_http_bytes(writer, 403, "text/plain", b"Forbidden")
            return

        if not os.path.isfile(target_real):
            await self._send_http_bytes(writer, 404, "text/plain", b"Not Found")
            return

        ext = os.path.splitext(target_real)[1].lower()
        ctype = MIME_TYPES.get(ext) or mimetypes.guess_type(target_real)[0] or "application/octet-stream"
        with open(target_real, "rb") as f:
            data = f.read()
        await self._send_http_bytes(writer, 200, ctype, data, head_only=head_only)

    async def _send_http_bytes(self, writer, status, content_type, body, head_only=False):
        reason = {200: "OK", 400: "Bad Request", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed"}.get(status, "OK")
        header = (
            f"HTTP/1.1 {status} {reason}\r\n"
            f"Content-Type: {content_type}\r\n"
            f"Content-Length: {len(body)}\r\n"
            "Cache-Control: no-store\r\n"
            "Access-Control-Allow-Origin: *\r\n"
            "Connection: close\r\n"
            "\r\n"
        ).encode("ascii")
        try:
            writer.write(header)
            if not head_only:
                writer.write(body)
            await writer.drain()
        except (OSError, ConnectionError):
            pass
        finally:
            try:
                writer.close()
            except Exception:
                pass

    async def _handle_ws_session(self, reader, writer):
        player = None
        room = None
        frag_buffer = bytearray()

        try:
            while True:
                fin, opcode, payload = await read_ws_frame(reader)

                if opcode == 0x8:  # Close
                    try:
                        writer.write(encode_ws_frame(b"", 0x8))
                        await writer.drain()
                    except Exception:
                        pass
                    break
                elif opcode == 0x9:  # Ping -> Pong
                    writer.write(encode_ws_frame(payload, 0xA))
                    await writer.drain()
                    continue
                elif opcode == 0xA:  # Pong
                    continue

                if opcode in (0x1, 0x0):
                    frag_buffer.extend(payload)
                    if not fin:
                        continue
                    text = bytes(frag_buffer).decode("utf-8", errors="replace")
                    frag_buffer.clear()

                    try:
                        msg = json.loads(text)
                    except json.JSONDecodeError:
                        continue

                    if msg.get("type") == "join" and player is None:
                        room = self._get_or_create_room(msg.get("room", "SOLO"))
                        player = await room.add_player(writer, msg)
                        if player is None:
                            break
                    elif player is not None and room is not None:
                        await room.handle_message(player, msg)
        except (asyncio.IncompleteReadError, ConnectionError, OSError, ValueError):
            pass
        finally:
            if player is not None and room is not None:
                await room.remove_player(player.id)
            try:
                writer.close()
            except Exception:
                pass


async def run_server(port=8765, host="0.0.0.0"):
    srv = HideAndThrowOnlineServer(host=host, port=port)
    await srv.start()
    async with srv.server:
        await srv.server.serve_forever()


def main():
    default_port = int(os.environ.get("PORT", "8765"))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else default_port
    try:
        asyncio.run(run_server(port=port))
    except KeyboardInterrupt:
        print("\n[HideAndThrow Online] Server stopped.")


if __name__ == "__main__":
    main()
