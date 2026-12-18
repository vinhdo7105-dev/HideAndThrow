"""
Hide & Throw — Combined HTTP + RFC 6455 WebSocket 4-Player Server
Zero external dependencies (Python 3.10.5 stdlib asyncio).
Serves PlayablePrototype/ at /, Shared/ at /Shared/, /api/info, and WebSocket /ws.
"""

import asyncio
import base64
import hashlib
import hmac
import json
import math
import mimetypes
import os
import re
import secrets
import socket
import sqlite3
import struct
import sys
import time
from datetime import datetime, timezone

PROTO_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(PROTO_DIR, ".."))
SHARED_DIR = os.path.join(PROJECT_ROOT, "Shared")
AUTH_DB_PATH = os.path.join(PROTO_DIR, "hide_and_throw_auth.db")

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
    def __init__(self, player_id, writer, room, name, preset_idx, hat, spawn, hero_id="aegis"):
        self.id = player_id
        self.writer = writer
        self.room = room
        self.name = name
        self.preset_idx = preset_idx
        self.hat = hat
        self.hero_id = hero_id if hero_id in ("aegis", "blink", "hawkeye") else "aegis"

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
        self.last_chat_time = 0.0
        self.last_hit_time = 0.0
        self.last_hit_by_target = {}
        self.shield_until = 0.0
        self.scope_active = False
        self.last_skill_time = 0.0
        self.mark_pos = None
        self.mark_until = 0.0
        self.empower_until = 0.0
        self.last_empower_time = 0.0
        self.last_empowered_throw_time = 0.0

    def to_public_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "presetIdx": self.preset_idx,
            "hat": self.hat,
            "heroId": self.hero_id,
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
            "shieldActive": time.monotonic() < self.shield_until,
            "scopeActive": self.scope_active,
            "empowerActive": time.monotonic() < self.empower_until,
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
        self.host_id = None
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

        raw_name = AuthStore._sanitize_name(join_msg.get("name", ""), max_len=16)
        if not raw_name:
            raw_name = f"Player {len(self.players) + 1}"

        preset_idx = int(join_msg.get("presetIdx", len(self.players) % 4)) % 4
        hat = str(join_msg.get("hat", "headband"))[:16]
        if hat not in ("headband", "cap", "spiky", "beanie"):
            hat = "headband"
        hero_id = str(join_msg.get("heroId", "aegis"))[:16]
        if hero_id not in ("aegis", "blink", "hawkeye"):
            hero_id = "aegis"

        spawn = self.choose_safe_spawn()
        player = PlayerConn(pid, writer, self, raw_name, preset_idx, hat, spawn, hero_id=hero_id)
        self.players[pid] = player
        if self.host_id is None:
            self.host_id = pid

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
        if self.host_id == pid:
            self.host_id = next(iter(self.players.keys()), None)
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
            if player.hero_id == "hawkeye":
                player.scope_active = bool(msg.get("scopeActive", False))
            else:
                player.scope_active = False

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
                    "shieldActive": time.monotonic() < player.shield_until,
                    "scopeActive": player.scope_active,
                    "empowerActive": time.monotonic() < player.empower_until,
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
            scoped = bool(msg.get("scoped", False)) and player.hero_id == "hawkeye"
            empowered = bool(msg.get("empowered", False)) and (now <= player.empower_until + 0.35)
            if empowered:
                player.empower_until = 0.0
                player.last_empowered_throw_time = now

            await self.send_json(player.writer, {"type": "self_rocks", "rocks": player.rocks})
            await self.broadcast(
                {
                    "type": "peer_throw",
                    "playerId": player.id,
                    "origin": origin[:3],
                    "dir": direction[:3],
                    "charge": charge,
                    "scoped": scoped,
                    "empowered": empowered,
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
            now = time.monotonic()
            if self.match_ended or not player.alive:
                return
            if now - player.last_throw_time > 6.0:
                return
            target_id = str(msg.get("targetId", ""))
            if now - player.last_hit_by_target.get(target_id, 0.0) < 0.15:
                return
            target = self.players.get(target_id)
            if not target or target is player or not target.alive:
                return
            if now < target.spawn_protection_until:
                return

            point = msg.get("point") or [target.x, target.y + 1.0, target.z]
            if now < target.shield_until:
                await self.broadcast(
                    {
                        "type": "shield_blocked",
                        "attackerId": player.id,
                        "targetId": target.id,
                        "point": point[:3],
                    }
                )
                return

            player.last_hit_time = now
            player.last_hit_by_target[target_id] = now
            is_headshot = bool(msg.get("isHeadshot", False))
            is_full_charge = bool(msg.get("isFullCharge", False))
            is_empowered = bool(msg.get("isEmpowered", False)) and (now - player.last_empowered_throw_time <= 5.5)
            is_splash = bool(msg.get("isSplash", False)) and is_empowered
            if is_splash:
                max_dmg = 1
                is_headshot = False
                is_full_charge = False
            else:
                max_dmg = min(3, 1 + (1 if is_full_charge else 0) + (1 if is_headshot else 0) + (1 if is_empowered else 0))
            try:
                raw_dmg = int(msg.get("damage", 1))
            except (TypeError, ValueError):
                raw_dmg = 1
            dmg = max(1, min(max_dmg, raw_dmg))
            knock_dir = msg.get("knockDir") or [0.0, 0.0, 0.0]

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
                    "isEmpowered": is_empowered,
                    "isSplash": is_splash,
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
                        "isEmpowered": is_empowered,
                        "isSplash": is_splash,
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
            if self.match_ended or len(self.players) <= 1 or player.id == self.host_id:
                await self.restart_match()

        elif mtype == "chat":
            now = time.monotonic()
            if now - player.last_chat_time < 0.7:
                return
            text = re.sub(r"[\x00-\x1f\x7f]", "", str(msg.get("text", ""))).strip()[:120]
            if text:
                player.last_chat_time = now
                await self.broadcast(
                    {
                        "type": "chat",
                        "senderId": player.id,
                        "senderName": player.name,
                        "text": text,
                        "isEmote": bool(msg.get("isEmote", False)),
                    }
                )

        elif mtype == "ping":
            await self.send_json(player.writer, {"type": "pong", "ts": msg.get("ts", 0)})

        elif mtype == "skill":
            now = time.monotonic()
            if self.match_ended or not player.alive:
                return
            action = str(msg.get("action", ""))
            if action == "shield":
                if player.hero_id != "aegis" or (now - player.last_skill_time) < 10.5:
                    return
                player.last_skill_time = now
                player.shield_until = now + 3.5
                await self.broadcast(
                    {
                        "type": "peer_skill",
                        "playerId": player.id,
                        "action": "shield",
                        "duration": 3.5,
                    }
                )
            elif action == "mark_place":
                if player.hero_id != "blink":
                    return
                raw_pos = msg.get("pos") or [player.x, player.y, player.z]
                try:
                    pos = [float(raw_pos[0]), float(raw_pos[1]), float(raw_pos[2])]
                except (TypeError, ValueError, IndexError):
                    pos = [player.x, player.y, player.z]
                player.mark_pos = pos
                player.mark_until = now + 15.0
                await self.broadcast(
                    {
                        "type": "peer_skill",
                        "playerId": player.id,
                        "action": "mark_place",
                        "pos": pos,
                        "duration": 15.0,
                    }
                )
            elif action == "teleport":
                if player.hero_id != "blink" or player.mark_pos is None or now > player.mark_until:
                    return
                from_pos = [player.x, player.y, player.z]
                to_pos = list(player.mark_pos)
                player.x, player.y, player.z = to_pos[0], to_pos[1], to_pos[2]
                player.vx = player.vy = player.vz = 0.0
                player.mark_pos = None
                player.mark_until = 0.0
                player.last_skill_time = now
                await self.broadcast(
                    {
                        "type": "peer_skill",
                        "playerId": player.id,
                        "action": "teleport",
                        "from": from_pos,
                        "to": to_pos,
                    }
                )
            elif action == "mark_clear":
                if player.hero_id != "blink":
                    return
                player.mark_pos = None
                player.mark_until = 0.0
                await self.broadcast(
                    {
                        "type": "peer_skill",
                        "playerId": player.id,
                        "action": "mark_clear",
                    }
                )
            elif action == "scope":
                if player.hero_id != "hawkeye":
                    return
                player.scope_active = bool(msg.get("active", False))
                await self.broadcast(
                    {
                        "type": "peer_skill",
                        "playerId": player.id,
                        "action": "scope",
                        "active": player.scope_active,
                    }
                )
            elif action == "empower":
                if (now - player.last_empower_time) < 8.5 or now < player.empower_until:
                    return
                player.last_empower_time = now
                player.empower_until = now + 5.0
                await self.broadcast(
                    {
                        "type": "peer_skill",
                        "playerId": player.id,
                        "action": "empower",
                        "duration": 5.0,
                    }
                )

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
        target.shield_until = 0.0
        target.scope_active = False
        target.mark_pos = None
        target.mark_until = 0.0
        target.empower_until = 0.0
        target.last_empowered_throw_time = 0.0
        target.last_hit_by_target.clear()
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
            p.shield_until = 0.0
            p.scope_active = False
            p.mark_pos = None
            p.mark_until = 0.0
            p.last_skill_time = 0.0
            p.empower_until = 0.0
            p.last_empower_time = 0.0
            p.last_empowered_throw_time = 0.0
            p.last_hit_by_target.clear()
            p.spawn_protection_until = time.monotonic() + self.spawn_protection_sec

        await self.broadcast(
            {
                "type": "match_reset",
                "players": [p.to_public_dict() for p in self.players.values()],
                "piles": dict(self.piles),
            }
        )


class RateLimiter:
    def __init__(self):
        self._hits = {}

    def allow(self, key, limit, window_sec=60.0):
        now = time.monotonic()
        cutoff = now - window_sec
        arr = [ts for ts in self._hits.get(key, []) if ts > cutoff]
        if len(arr) >= limit:
            self._hits[key] = arr
            return False
        arr.append(now)
        self._hits[key] = arr
        if len(self._hits) > 2048:
            for k in list(self._hits.keys()):
                if not self._hits[k] or self._hits[k][-1] <= cutoff:
                    self._hits.pop(k, None)
        return True


class AuthStore:
    USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,20}$")
    SESSION_TTL_SEC = 30 * 24 * 3600
    VALID_TITLES = {"title_rookie", "title_sniper", "title_ninja", "title_legend"}
    VALID_CROSSHAIRS = {"ch_default", "ch_dot_mint", "ch_brackets_gold", "ch_cross_coral"}
    VALID_BANNERS = {"banner_sky", "banner_sunset", "banner_gold", "banner_emerald"}
    VALID_SKIES = {"sky_day", "sky_sunset", "sky_night", "sky_autumn"}
    VALID_ITEMS = VALID_TITLES | VALID_CROSSHAIRS | VALID_BANNERS | VALID_SKIES
    VALID_ACHIEVEMENTS = {
        "first_match", "first_win", "headshot_5", "power_10",
        "streak_3", "ko_30", "ko_100", "fashion_3",
    }
    VALID_DAILY_QUESTS = {"daily_play_2", "daily_ko_8", "daily_hs_2"}

    @staticmethod
    def _sanitize_name(raw, max_len=16):
        cleaned = re.sub(r"[\x00-\x1f\x7f<>\"']", "", str(raw or "")).strip()
        return cleaned[:max_len]

    @staticmethod
    def _safe_int(val, default=0, min_val=0, max_val=None):
        try:
            num = int(val)
        except (TypeError, ValueError):
            return default
        if num < min_val:
            num = min_val
        if max_val is not None and num > max_val:
            num = max_val
        return num

    @classmethod
    def _sanitize_profile(cls, raw_profile, fallback_nickname, existing_profile=None, is_guest_import=False):
        base = cls._default_profile(fallback_nickname)
        if not isinstance(raw_profile, dict):
            return existing_profile if isinstance(existing_profile, dict) else base

        prev = existing_profile if isinstance(existing_profile, dict) else None
        prev_stats = (prev.get("stats") or {}) if prev else {}

        nick = cls._sanitize_name(raw_profile.get("nickname", ""), max_len=16) or fallback_nickname
        max_xp = 2000 if is_guest_import else (cls._safe_int(prev.get("xp"), 0) + 500 if prev else 2000)
        max_coins = 2000 if is_guest_import else (cls._safe_int(prev.get("coins"), 150) + 1000 if prev else 2000)

        xp = cls._safe_int(raw_profile.get("xp"), cls._safe_int(prev.get("xp"), 0) if prev else 0, 0, max_xp)
        coins = cls._safe_int(raw_profile.get("coins"), cls._safe_int(prev.get("coins"), 150) if prev else 150, 0, max_coins)

        raw_stats = raw_profile.get("stats") if isinstance(raw_profile.get("stats"), dict) else {}
        stat_caps = {
            "matches": 50 if is_guest_import else (cls._safe_int(prev_stats.get("matches"), 0) + 2 if prev else 50),
            "wins": 50 if is_guest_import else (cls._safe_int(prev_stats.get("wins"), 0) + 2 if prev else 50),
            "eliminations": 500 if is_guest_import else (cls._safe_int(prev_stats.get("eliminations"), 0) + 30 if prev else 500),
            "deaths": 500 if is_guest_import else (cls._safe_int(prev_stats.get("deaths"), 0) + 30 if prev else 500),
            "headshots": 500 if is_guest_import else (cls._safe_int(prev_stats.get("headshots"), 0) + 30 if prev else 500),
            "powerThrows": 500 if is_guest_import else (cls._safe_int(prev_stats.get("powerThrows"), 0) + 30 if prev else 500),
            "currentStreak": 50 if is_guest_import else (cls._safe_int(prev_stats.get("currentStreak"), 0) + 2 if prev else 50),
            "bestStreak": 50 if is_guest_import else (cls._safe_int(prev_stats.get("bestStreak"), 0) + 2 if prev else 50),
        }
        stats = {}
        for k, cap in stat_caps.items():
            prev_v = cls._safe_int(prev_stats.get(k), 0) if prev else 0
            stats[k] = cls._safe_int(raw_stats.get(k), prev_v, 0, cap)

        owned_raw = raw_profile.get("ownedItems") if isinstance(raw_profile.get("ownedItems"), list) else []
        owned_set = {"title_rookie", "ch_default", "banner_sky", "sky_day"}
        for item_id in owned_raw:
            if isinstance(item_id, str) and item_id in cls.VALID_ITEMS:
                owned_set.add(item_id)
        owned_items = sorted(owned_set)

        eq_raw = raw_profile.get("equipped") if isinstance(raw_profile.get("equipped"), dict) else {}
        equipped = {
            "title": eq_raw.get("title") if eq_raw.get("title") in cls.VALID_TITLES and eq_raw.get("title") in owned_set else "title_rookie",
            "crosshair": eq_raw.get("crosshair") if eq_raw.get("crosshair") in cls.VALID_CROSSHAIRS and eq_raw.get("crosshair") in owned_set else "ch_default",
            "banner": eq_raw.get("banner") if eq_raw.get("banner") in cls.VALID_BANNERS and eq_raw.get("banner") in owned_set else "banner_sky",
            "sky": eq_raw.get("sky") if eq_raw.get("sky") in cls.VALID_SKIES and eq_raw.get("sky") in owned_set else "sky_day",
        }

        ach_raw = raw_profile.get("unlockedAchievements") if isinstance(raw_profile.get("unlockedAchievements"), list) else []
        unlocked_ach = sorted({a for a in ach_raw if isinstance(a, str) and a in cls.VALID_ACHIEVEMENTS})

        daily_raw = raw_profile.get("daily") if isinstance(raw_profile.get("daily"), dict) else {}
        daily_date = str(daily_raw.get("date") or base["daily"]["date"])[:16]
        daily_prog = {}
        if isinstance(daily_raw.get("progress"), dict):
            for qid in cls.VALID_DAILY_QUESTS:
                if qid in daily_raw["progress"]:
                    daily_prog[qid] = cls._safe_int(daily_raw["progress"][qid], 0, 0, 100)
        daily_claimed = sorted({
            q for q in (daily_raw.get("claimed") if isinstance(daily_raw.get("claimed"), list) else [])
            if isinstance(q, str) and q in cls.VALID_DAILY_QUESTS
        })

        hist_raw = raw_profile.get("matchHistory") if isinstance(raw_profile.get("matchHistory"), list) else []
        history = []
        for h in hist_raw[:15]:
            if not isinstance(h, dict):
                continue
            history.append({
                "at": str(h.get("at") or "")[:32],
                "mode": "Online" if h.get("mode") == "Online" else "Offline",
                "won": bool(h.get("won", False)),
                "eliminations": cls._safe_int(h.get("eliminations"), 0, 0, 100),
                "deaths": cls._safe_int(h.get("deaths"), 0, 0, 100),
                "headshots": cls._safe_int(h.get("headshots"), 0, 0, 100),
                "powerThrows": cls._safe_int(h.get("powerThrows"), 0, 0, 100),
                "winnerName": cls._sanitize_name(h.get("winnerName", ""), max_len=24),
                "earnedXp": cls._safe_int(h.get("earnedXp"), 0, 0, 500),
                "earnedCoins": cls._safe_int(h.get("earnedCoins"), 0, 0, 500),
            })

        return {
            "nickname": nick,
            "xp": xp,
            "coins": coins,
            "stats": stats,
            "matchHistory": history,
            "unlockedAchievements": unlocked_ach,
            "daily": {"date": daily_date, "progress": daily_prog, "claimed": daily_claimed},
            "ownedItems": owned_items,
            "equipped": equipped,
        }

    def __init__(self, db_path=AUTH_DB_PATH):
        self.db_path = db_path
        self._init_db()

    def _connect(self):
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def _init_db(self):
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL,
                    username_lower TEXT NOT NULL UNIQUE,
                    nickname TEXT NOT NULL,
                    password_salt TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    profile_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    expires_at REAL NOT NULL,
                    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
                )
                """
            )
            conn.commit()

    @staticmethod
    def _hash_password(password, salt_hex):
        return hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            bytes.fromhex(salt_hex),
            120000,
        ).hex()

    @staticmethod
    def _default_profile(nickname):
        now_date = datetime.now().strftime("%Y-%m-%d")
        return {
            "nickname": nickname,
            "xp": 0,
            "coins": 150,
            "stats": {
                "matches": 0,
                "wins": 0,
                "eliminations": 0,
                "deaths": 0,
                "headshots": 0,
                "powerThrows": 0,
                "currentStreak": 0,
                "bestStreak": 0,
            },
            "matchHistory": [],
            "unlockedAchievements": [],
            "daily": {"date": now_date, "progress": {}, "claimed": []},
            "ownedItems": ["title_rookie", "ch_default", "banner_sky", "sky_day"],
            "equipped": {
                "title": "title_rookie",
                "crosshair": "ch_default",
                "banner": "banner_sky",
                "sky": "sky_day",
            },
        }

    @staticmethod
    def _user_dict(row):
        return {
            "id": row["id"],
            "username": row["username"],
            "nickname": row["nickname"],
            "createdAt": row["created_at"],
        }

    def _create_session(self, conn, user_id):
        token = secrets.token_urlsafe(32)
        expires_at = time.time() + self.SESSION_TTL_SEC
        conn.execute(
            "INSERT INTO sessions(token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, user_id, expires_at),
        )
        return token

    def register(self, username, password, nickname=None, guest_profile=None):
        uname = str(username or "").strip()
        pwd = str(password or "")
        nick = self._sanitize_name(nickname, max_len=16) or uname[:16]

        if not self.USERNAME_RE.match(uname):
            return 400, {"message": "Tên đăng nhập phải dài 3-20 ký tự, chỉ gồm chữ, số và dấu gạch dưới (_)."}
        if len(pwd) < 6 or len(pwd) > 64:
            return 400, {"message": "Mật khẩu phải có từ 6 đến 64 ký tự."}

        base_profile = self._sanitize_profile(guest_profile, nick, is_guest_import=True)

        salt_hex = secrets.token_hex(16)
        pwd_hash = self._hash_password(pwd, salt_hex)
        created_at = datetime.now(timezone.utc).isoformat()
        profile_json = json.dumps(base_profile, ensure_ascii=False)

        with self._connect() as conn:
            existing = conn.execute(
                "SELECT id FROM users WHERE username_lower = ?",
                (uname.lower(),),
            ).fetchone()
            if existing is not None:
                return 409, {"message": "Tên đăng nhập đã tồn tại. Hãy chọn tên khác!"}

            cur = conn.execute(
                """
                INSERT INTO users(username, username_lower, nickname, password_salt, password_hash, profile_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (uname, uname.lower(), nick, salt_hex, pwd_hash, profile_json, created_at),
            )
            user_id = cur.lastrowid
            token = self._create_session(conn, user_id)
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            conn.commit()
            return 201, {
                "token": token,
                "user": self._user_dict(row),
                "profile": base_profile,
            }

    def login(self, username, password):
        uname = str(username or "").strip()
        pwd = str(password or "")
        if not uname or not pwd:
            return 400, {"message": "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu."}

        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE username_lower = ?",
                (uname.lower(),),
            ).fetchone()
            if row is None:
                return 401, {"message": "Sai tên đăng nhập hoặc mật khẩu."}

            expected = self._hash_password(pwd, row["password_salt"])
            if not hmac.compare_digest(expected, row["password_hash"]):
                return 401, {"message": "Sai tên đăng nhập hoặc mật khẩu."}

            token = self._create_session(conn, row["id"])
            conn.commit()
            try:
                profile = json.loads(row["profile_json"])
            except Exception:
                profile = self._default_profile(row["nickname"])
            return 200, {
                "token": token,
                "user": self._user_dict(row),
                "profile": profile,
            }

    def get_session(self, token):
        tok = str(token or "").strip()
        if not tok:
            return None
        now = time.time()
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT s.token, s.expires_at, u.*
                FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token = ?
                """,
                (tok,),
            ).fetchone()
            if row is None:
                return None
            if float(row["expires_at"]) < now:
                conn.execute("DELETE FROM sessions WHERE token = ?", (tok,))
                conn.commit()
                return None
            try:
                profile = json.loads(row["profile_json"])
            except Exception:
                profile = self._default_profile(row["nickname"])
            return self._user_dict(row), profile

    def logout(self, token):
        tok = str(token or "").strip()
        if not tok:
            return
        with self._connect() as conn:
            conn.execute("DELETE FROM sessions WHERE token = ?", (tok,))
            conn.commit()

    def save_profile(self, user_id, profile_dict):
        if not isinstance(profile_dict, dict):
            return 400, {"message": "Dữ liệu hồ sơ không hợp lệ."}

        with self._connect() as conn:
            row = conn.execute("SELECT nickname, profile_json FROM users WHERE id = ?", (user_id,)).fetchone()
            if row is None:
                return 404, {"message": "Không tìm thấy người dùng."}
            try:
                existing_profile = json.loads(row["profile_json"])
            except Exception:
                existing_profile = self._default_profile(row["nickname"])

            sanitized = self._sanitize_profile(profile_dict, row["nickname"], existing_profile=existing_profile)
            serialized = json.dumps(sanitized, ensure_ascii=False)
            if len(serialized.encode("utf-8")) > 65536:
                return 413, {"message": "Dữ liệu hồ sơ vượt quá giới hạn cho phép."}

            conn.execute(
                "UPDATE users SET profile_json = ?, nickname = ? WHERE id = ?",
                (serialized, sanitized["nickname"], user_id),
            )
            conn.commit()
        return 200, {"ok": True, "profile": sanitized}

    def get_leaderboard(self, limit=10):
        with self._connect() as conn:
            rows = conn.execute("SELECT username, nickname, profile_json FROM users").fetchall()
        board = []
        for row in rows:
            try:
                prof = json.loads(row["profile_json"])
                if not isinstance(prof, dict):
                    prof = {}
            except Exception:
                prof = {}
            stats = prof.get("stats") if isinstance(prof.get("stats"), dict) else {}
            equipped = prof.get("equipped") if isinstance(prof.get("equipped"), dict) else {}
            title_id = equipped.get("title")
            if title_id not in self.VALID_TITLES:
                title_id = "title_rookie"
            board.append(
                {
                    "username": row["username"],
                    "nickname": self._sanitize_name(prof.get("nickname") or row["nickname"] or row["username"], 16) or row["username"],
                    "xp": self._safe_int(prof.get("xp"), 0),
                    "wins": self._safe_int(stats.get("wins"), 0),
                    "eliminations": self._safe_int(stats.get("eliminations"), 0),
                    "matches": self._safe_int(stats.get("matches"), 0),
                    "titleId": title_id,
                }
            )
        board.sort(key=lambda item: (item["xp"], item["wins"], item["eliminations"]), reverse=True)
        return board[:limit]


class HideAndThrowOnlineServer:
    def __init__(self, host="0.0.0.0", port=8765):
        self.host = host
        self.port = port
        self.lan_ip = detect_lan_ip()
        self.constants, self.arena_data = load_shared_configs()
        self.auth = AuthStore()
        self.rate_limiter = RateLimiter()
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

        if method == "OPTIONS":
            await self._send_http_bytes(
                writer, 204, "text/plain", b"",
                allow_cors_wildcard=not clean_path.startswith("/api/auth/"),
            )
            return

        if method not in ("GET", "HEAD", "POST", "PUT"):
            await self._send_http_bytes(writer, 405, "text/plain", b"Method Not Allowed")
            return

        peer = writer.get_extra_info("peername")
        client_ip = peer[0] if isinstance(peer, (tuple, list)) and peer else "unknown"

        if clean_path == "/api/auth/register" and method == "POST":
            if not self.rate_limiter.allow(f"reg:{client_ip}", limit=5, window_sec=60.0):
                await self._send_json_response(
                    writer, 429,
                    {"message": "Quá nhiều yêu cầu đăng ký. Vui lòng thử lại sau 1 phút."},
                    allow_cors_wildcard=False,
                )
                return
            body, err = await self._read_json_body(reader, headers)
            if err is not None:
                await self._send_json_response(writer, err[0], {"message": err[1]}, allow_cors_wildcard=False)
                return
            status, res_payload = self.auth.register(
                body.get("username"),
                body.get("password"),
                body.get("nickname"),
                body.get("guestProfile"),
            )
            await self._send_json_response(writer, status, res_payload, allow_cors_wildcard=False)
            return

        if clean_path == "/api/auth/login" and method == "POST":
            if not self.rate_limiter.allow(f"login:{client_ip}", limit=10, window_sec=60.0):
                await self._send_json_response(
                    writer, 429,
                    {"message": "Quá nhiều lần thử đăng nhập. Vui lòng đợi 1 phút rồi thử lại."},
                    allow_cors_wildcard=False,
                )
                return
            body, err = await self._read_json_body(reader, headers)
            if err is not None:
                await self._send_json_response(writer, err[0], {"message": err[1]}, allow_cors_wildcard=False)
                return
            status, res_payload = self.auth.login(body.get("username"), body.get("password"))
            await self._send_json_response(writer, status, res_payload, allow_cors_wildcard=False)
            return

        if clean_path == "/api/auth/me" and method == "GET":
            token = self._extract_bearer_token(headers)
            session = self.auth.get_session(token)
            if session is None:
                await self._send_json_response(
                    writer, 401,
                    {"message": "Phiên đăng nhập không hợp lệ hoặc đã hết hạn."},
                    allow_cors_wildcard=False,
                )
                return
            user_dict, profile_dict = session
            await self._send_json_response(writer, 200, {"user": user_dict, "profile": profile_dict}, allow_cors_wildcard=False)
            return

        if clean_path == "/api/auth/logout" and method == "POST":
            token = self._extract_bearer_token(headers)
            self.auth.logout(token)
            await self._send_json_response(writer, 200, {"ok": True}, allow_cors_wildcard=False)
            return

        if clean_path == "/api/auth/profile" and method in ("PUT", "POST"):
            token = self._extract_bearer_token(headers)
            session = self.auth.get_session(token)
            if session is None:
                await self._send_json_response(writer, 401, {"message": "Chưa đăng nhập."}, allow_cors_wildcard=False)
                return
            body, err = await self._read_json_body(reader, headers)
            if err is not None:
                await self._send_json_response(writer, err[0], {"message": err[1]}, allow_cors_wildcard=False)
                return
            user_dict, _ = session
            profile_payload = body.get("profile") if "profile" in body else body
            status, res_payload = self.auth.save_profile(user_dict["id"], profile_payload)
            await self._send_json_response(writer, status, res_payload, allow_cors_wildcard=False)
            return

        if clean_path == "/api/leaderboard" and method in ("GET", "HEAD"):
            board = self.auth.get_leaderboard(limit=10)
            await self._send_json_response(writer, 200, board, head_only=(method == "HEAD"))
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

        if clean_path == "/api/rooms":
            rooms_list = []
            for code, room in list(self.rooms.items()):
                if not room.players:
                    continue
                first_player = next(iter(room.players.values()), None)
                rooms_list.append(
                    {
                        "code": code,
                        "players": len(room.players),
                        "maxPlayers": room.max_players,
                        "matchEnded": room.match_ended,
                        "host": first_player.name if first_player else "",
                    }
                )
            payload = json.dumps(rooms_list).encode("utf-8")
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

    @staticmethod
    def _extract_bearer_token(headers):
        auth_val = headers.get("authorization", "")
        if auth_val.lower().startswith("bearer "):
            return auth_val[7:].strip()
        return ""

    async def _read_json_body(self, reader, headers):
        try:
            content_len = int(headers.get("content-length", "0"))
        except ValueError:
            return None, (400, "Content-Length không hợp lệ.")
        if content_len > 131072:
            return None, (413, "Payload quá lớn.")
        if content_len <= 0:
            return {}, None
        try:
            raw = await asyncio.wait_for(reader.readexactly(content_len), timeout=5.0)
            parsed = json.loads(raw.decode("utf-8"))
            if not isinstance(parsed, dict):
                return None, (400, "JSON body phải là object.")
            return parsed, None
        except Exception:
            return None, (400, "JSON body không hợp lệ.")

    async def _send_json_response(self, writer, status, obj, head_only=False, allow_cors_wildcard=True):
        payload = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        await self._send_http_bytes(
            writer,
            status,
            "application/json; charset=utf-8",
            payload,
            head_only=head_only,
            allow_cors_wildcard=allow_cors_wildcard,
        )

    async def _send_http_bytes(self, writer, status, content_type, body, head_only=False, allow_cors_wildcard=True):
        reason = {
            200: "OK",
            201: "Created",
            204: "No Content",
            400: "Bad Request",
            401: "Unauthorized",
            403: "Forbidden",
            404: "Not Found",
            405: "Method Not Allowed",
            409: "Conflict",
            413: "Payload Too Large",
            429: "Too Many Requests",
        }.get(status, "OK")
        cors_headers = (
            "Access-Control-Allow-Origin: *\r\n"
            "Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS\r\n"
            "Access-Control-Allow-Headers: Content-Type, Authorization\r\n"
            if allow_cors_wildcard
            else ""
        )
        header = (
            f"HTTP/1.1 {status} {reason}\r\n"
            f"Content-Type: {content_type}\r\n"
            f"Content-Length: {len(body)}\r\n"
            "Cache-Control: no-store\r\n"
            "X-Content-Type-Options: nosniff\r\n"
            "X-Frame-Options: SAMEORIGIN\r\n"
            "Referrer-Policy: no-referrer\r\n"
            f"{cors_headers}"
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
