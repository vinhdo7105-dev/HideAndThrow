import * as THREE from "../vendor/three.module.min.js";
import { Arena } from "./arena.js";
import { StylizedCharacter } from "./character.js";
import { RockSystem } from "./rockSystem.js";
import { AIBotController } from "./aiBot.js";
import { SoundFX } from "./audio.js";
import { NetClient } from "./netClient.js";

const HAT_OPTIONS = [
  { id: "headband", label: "Băng đô" },
  { id: "cap", label: "Mũ lưỡi trai" },
  { id: "spiky", label: "Tóc dựng" },
  { id: "beanie", label: "Mũ len" },
];

class HideAndThrowGame {
  constructor() {
    this.constants = null;
    this.arenaData = null;
    this.sound = new SoundFX();
    this.net = new NetClient();

    this.mode = "lobby"; // "lobby" | "playing" | "victory"
    this.lobbyMode = "offline"; // "offline" | "online"
    this.isOnline = false;
    this.cameraMode = "tps"; // "tps" | "orbit"
    this.showcaseAnim = null;

    this.selectedPresetIdx = 0;
    this.selectedHat = "headband";
    this.botCount = 3;
    this.botDifficulty = "normal";
    this.lanInfo = null;

    this.keys = new Set();
    this.pointerLocked = false;
    this.shoulderSign = 1; // +1 right shoulder, -1 left shoulder
    this.smoothShoulder = 1;
    this.cameraShake = 0;
    this.hitStopTimer = 0;
    this.fullChargeDingPlayed = false;
    this.orbitAngle = 0.5;

    this.characters = [];
    this.bots = [];
    this.remotePlayers = new Map();
    this.netSendAccum = 0;
    this.player = null;
    this.killFeed = [];
    this.hitmarkerTimer = 0;

    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.currentFps = 60;

    this._cacheDom();
  }

  _cacheDom() {
    this.dom = {
      canvasRoot: document.getElementById("canvas-root"),
      nameplateLayer: document.getElementById("nameplate-layer"),
      popupLayer: document.getElementById("popup-layer"),
      lobbyOverlay: document.getElementById("lobby-overlay"),
      tabOffline: document.getElementById("tab-offline"),
      tabOnline: document.getElementById("tab-online"),
      panelOffline: document.getElementById("panel-offline"),
      panelOnline: document.getElementById("panel-online"),
      actionsOffline: document.getElementById("actions-offline"),
      actionsOnline: document.getElementById("actions-online"),
      inputPlayerName: document.getElementById("input-player-name"),
      inputRoomCode: document.getElementById("input-room-code"),
      btnRandomRoom: document.getElementById("btn-random-room"),
      inputServerUrl: document.getElementById("input-server-url"),
      lanHint: document.getElementById("lan-hint"),
      btnCopyInvite: document.getElementById("btn-copy-invite"),
      onlineStatus: document.getElementById("online-status"),
      btnPlayOnline: document.getElementById("btn-play-online"),
      onlineHudBadge: document.getElementById("online-hud-badge"),
      onlineHudText: document.getElementById("online-hud-text"),
      btnHudCopyInvite: document.getElementById("btn-hud-copy-invite"),
      colorSwatches: document.getElementById("color-swatches"),
      hatButtons: document.getElementById("hat-buttons"),
      botCountButtons: document.getElementById("bot-count-buttons"),
      difficultyButtons: document.getElementById("difficulty-buttons"),
      btnPlay: document.getElementById("btn-play"),
      btnShowcase: document.getElementById("btn-showcase"),
      hud: document.getElementById("hud"),
      killFeed: document.getElementById("kill-feed"),
      sbTarget: document.getElementById("sb-target"),
      sbRows: document.getElementById("sb-rows"),
      reticleWrap: document.getElementById("reticle-wrap"),
      chargeSvg: document.getElementById("charge-svg"),
      chargeRing: document.getElementById("charge-ring"),
      hitmarker: document.getElementById("hitmarker"),
      chargeLabel: document.getElementById("charge-label"),
      hpPips: document.getElementById("hp-pips"),
      rockPips: document.getElementById("rock-pips"),
      rockHint: document.getElementById("rock-hint"),
      badgeCrouch: document.getElementById("badge-crouch"),
      badgePeek: document.getElementById("badge-peek"),
      badgeShield: document.getElementById("badge-shield"),
      pointerPrompt: document.getElementById("pointer-prompt"),
      respawnBanner: document.getElementById("respawn-banner"),
      respawnBy: document.getElementById("respawn-by"),
      respawnCountdown: document.getElementById("respawn-countdown"),
      victoryOverlay: document.getElementById("victory-overlay"),
      victoryWinner: document.getElementById("victory-winner"),
      victoryTable: document.getElementById("victory-table"),
      btnPlayAgain: document.getElementById("btn-play-again"),
      btnBackLobby: document.getElementById("btn-back-lobby"),
      debugDrawer: document.getElementById("debug-drawer"),
      btnCloseDebug: document.getElementById("btn-close-debug"),
      btnModeTps: document.getElementById("btn-mode-tps"),
      btnModeOrbit: document.getElementById("btn-mode-orbit"),
      sliderMaxSpeed: document.getElementById("slider-max-speed"),
      valMaxSpeed: document.getElementById("val-max-speed"),
      sliderGravity: document.getElementById("slider-gravity"),
      valGravity: document.getElementById("val-gravity"),
      btnDebugRestart: document.getElementById("btn-debug-restart"),
      debugFps: document.getElementById("debug-fps"),
    };
  }

  async init() {
    const [constRes, arenaRes] = await Promise.all([
      fetch("/Shared/game_constants.json"),
      fetch("/Shared/arena_layout.json"),
    ]);
    this.constants = await constRes.json();
    this.arenaData = await arenaRes.json();

    this._initRenderer();
    this.arena = new Arena(this.scene, this.arenaData, this.constants);
    this.rockSystem = new RockSystem(this.scene, this.constants, this.arena);

    this._initLobbyUI();
    this._bindInputs();
    this._spawnMatchParticipants();

    this.dom.sbTarget.textContent = `FIRST TO ${this.constants.match.targetScore}`;
    this._renderHudPips();

    // Expose safe read/debug handle for verification & tweaking
    window.__HT_GAME__ = this;

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(this.constants.palette.skyHorizon, 44, 115);

    this.camera = new THREE.PerspectiveCamera(
      this.constants.camera.defaultFovDeg,
      window.innerWidth / window.innerHeight,
      0.1,
      200
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.dom.canvasRoot.appendChild(this.renderer.domElement);

    // Clean bright daytime lighting (just volleyball clarity)
    const hemi = new THREE.HemisphereLight(0xdff5ff, 0xe8cfb0, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(this.constants.palette.sunColor, 1.55);
    sun.position.set(16, 26, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 75;
    const d = 19;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    window.addEventListener("resize", () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _initLobbyUI() {
    // Color swatches
    this.dom.colorSwatches.innerHTML = "";
    this.constants.palette.avatars.forEach((av, idx) => {
      const btn = document.createElement("button");
      btn.className = "swatch" + (idx === this.selectedPresetIdx ? " active" : "");
      btn.style.background = av.shirt;
      btn.title = av.name;
      btn.addEventListener("click", () => {
        this.selectedPresetIdx = idx;
        this.selectedHat = av.hat;
        this._syncLobbyButtons();
        this._applyLocalCustomization();
      });
      this.dom.colorSwatches.appendChild(btn);
    });

    // Hat chips
    this.dom.hatButtons.innerHTML = "";
    HAT_OPTIONS.forEach((hat) => {
      const btn = document.createElement("button");
      btn.className = "chip" + (hat.id === this.selectedHat ? " active" : "");
      btn.dataset.hat = hat.id;
      btn.textContent = hat.label;
      btn.addEventListener("click", () => {
        this.selectedHat = hat.id;
        this._syncLobbyButtons();
        this._applyLocalCustomization();
      });
      this.dom.hatButtons.appendChild(btn);
    });

    // Bot count selector
    this.dom.botCountButtons.querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.botCount = parseInt(btn.dataset.bots, 10);
        this.dom.botCountButtons.querySelectorAll(".chip").forEach((b) => b.classList.toggle("active", b === btn));
        this._spawnMatchParticipants();
      });
    });

    // Difficulty selector
    this.dom.difficultyButtons.querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.botDifficulty = btn.dataset.diff;
        this.dom.difficultyButtons.querySelectorAll(".chip").forEach((b) => b.classList.toggle("active", b === btn));
        for (const bot of this.bots) bot.setDifficulty(this.botDifficulty);
      });
    });

    this.dom.btnPlay.addEventListener("click", () => {
      this.sound.unlock();
      this.startMatch(false);
    });

    this.dom.btnShowcase.addEventListener("click", () => {
      this.sound.unlock();
      this.startMatch(true);
    });

    this.dom.tabOffline.addEventListener("click", () => this._setLobbyMode("offline"));
    this.dom.tabOnline.addEventListener("click", () => this._setLobbyMode("online"));

    this.dom.btnRandomRoom.addEventListener("click", () => {
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let code = "";
      for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
      this.dom.inputRoomCode.value = code;
    });

    this.dom.btnCopyInvite.addEventListener("click", () => this._copyInviteLink(this.dom.btnCopyInvite));
    this.dom.btnHudCopyInvite.addEventListener("click", () => this._copyInviteLink(this.dom.btnHudCopyInvite));
    this.dom.btnPlayOnline.addEventListener("click", () => {
      this.sound.unlock();
      this.startOnlineMatch();
    });

    // Populate default server URL & check LAN IP + ?room= invite link
    const defaultOrigin = window.location.origin;
    this.dom.inputServerUrl.value = defaultOrigin;
    this._fetchLanInfo();

    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get("room");
    if (roomParam) {
      this.dom.inputRoomCode.value = roomParam.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 12) || "SOLO";
      this._setLobbyMode("online");
    }

    this._bindNetHandlers();

    this.dom.btnPlayAgain.addEventListener("click", () => this.resetMatch());
    this.dom.btnBackLobby.addEventListener("click", () => this.openLobby());

    // Debug / Art Inspector drawer
    this.dom.btnCloseDebug.addEventListener("click", () => this.dom.debugDrawer.classList.add("hidden"));
    this.dom.btnModeTps.addEventListener("click", () => this.setCameraMode("tps"));
    this.dom.btnModeOrbit.addEventListener("click", () => this.setCameraMode("orbit"));

    document.querySelectorAll(".anim-test-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const anim = btn.dataset.anim;
        if (anim === "jump") {
          this.showcaseAnim = null;
          this.player.triggerJump();
          return;
        }
        if (anim === "throw") {
          this.showcaseAnim = null;
          this.player.triggerThrowImpulse();
          this.sound.playThrow(0.8);
          return;
        }
        this.showcaseAnim = this.showcaseAnim === anim ? null : anim;
        document.querySelectorAll(".anim-test-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.anim === this.showcaseAnim);
        });
      });
    });

    this.dom.sliderMaxSpeed.addEventListener("input", () => {
      const v = parseFloat(this.dom.sliderMaxSpeed.value);
      this.constants.rock.maxThrowSpeedMps = v;
      this.dom.valMaxSpeed.textContent = v.toFixed(1);
    });
    this.dom.sliderGravity.addEventListener("input", () => {
      const v = parseFloat(this.dom.sliderGravity.value);
      this.constants.rock.throwGravityMps2 = v;
      this.dom.valGravity.textContent = v.toFixed(1);
    });
    this.dom.btnDebugRestart.addEventListener("click", () => this.resetMatch());
  }

  _syncLobbyButtons() {
    this.dom.colorSwatches.querySelectorAll(".swatch").forEach((el, idx) => {
      el.classList.toggle("active", idx === this.selectedPresetIdx);
    });
    this.dom.hatButtons.querySelectorAll(".chip").forEach((el) => {
      el.classList.toggle("active", el.dataset.hat === this.selectedHat);
    });
  }

  _applyLocalCustomization() {
    if (!this.player) return;
    const base = this.constants.palette.avatars[this.selectedPresetIdx];
    this.player.applyPreset({ ...base, hat: this.selectedHat });
  }

  _spawnMatchParticipants() {
    // Clean old characters & nameplates
    for (const c of this.characters) {
      this.scene.remove(c.root);
    }
    this.characters = [];
    this.bots = [];
    this.dom.nameplateLayer.innerHTML = "";
    this.rockSystem.clearAll();

    const avatars = this.constants.palette.avatars;
    const playerBase = avatars[this.selectedPresetIdx];
    this.player = new StylizedCharacter(
      this.scene,
      {
        id: "player",
        name: "Bạn (P1)",
        isBot: false,
        numberLabel: 1,
        preset: { ...playerBase, hat: this.selectedHat },
      },
      this.constants
    );
    this.player.respawnAt(this.arenaData.spawns[0]);
    this.characters.push(this.player);

    // Spawn 1..3 AI Bots using remaining color presets
    const otherPresets = avatars.filter((_, idx) => idx !== this.selectedPresetIdx);
    for (let i = 0; i < this.botCount; i++) {
      const p = otherPresets[i % otherPresets.length];
      const botChar = new StylizedCharacter(
        this.scene,
        {
          id: `bot_${i + 1}`,
          name: `Bot ${p.name}`,
          isBot: true,
          numberLabel: i + 2,
          preset: { ...p },
        },
        this.constants
      );
      botChar.respawnAt(this.arenaData.spawns[(i + 1) % this.arenaData.spawns.length]);

      // Build overhead nameplate element
      const np = document.createElement("div");
      np.className = "nameplate hidden";
      np.innerHTML = `<div class="np-name">${botChar.name}</div><div class="np-hp"></div>`;
      this.dom.nameplateLayer.appendChild(np);
      botChar._nameplateEl = np;

      this.characters.push(botChar);
      this.bots.push(new AIBotController(botChar, this.arena, this.rockSystem, this.constants, this.botDifficulty));
    }

    this._updateScoreboard();
  }

  _setLobbyMode(mode) {
    this.lobbyMode = mode === "online" ? "online" : "offline";
    const onl = this.lobbyMode === "online";
    this.dom.tabOffline.classList.toggle("active", !onl);
    this.dom.tabOnline.classList.toggle("active", onl);
    this.dom.panelOffline.classList.toggle("hidden", onl);
    this.dom.panelOnline.classList.toggle("hidden", !onl);
    this.dom.actionsOffline.classList.toggle("hidden", onl);
    this.dom.actionsOnline.classList.toggle("hidden", !onl);
  }

  async _fetchLanInfo() {
    try {
      const res = await fetch("/api/info");
      if (!res.ok) return;
      this.lanInfo = await res.json();
      if (this.lanInfo && this.lanInfo.lanIp) {
        const lanUrl = `http://${this.lanInfo.lanIp}:${this.lanInfo.port}`;
        this.dom.lanHint.textContent = `Mạng LAN cùng Wi-Fi/Router: ${lanUrl} · Nếu chơi qua Internet dùng link Share_Internet_Tunnel.bat`;
      }
    } catch (_) {
      this.dom.lanHint.textContent = "Mẹo: Chạy online_server.py để bật phòng WebSocket 4 người.";
    }
  }

  _setOnlineStatus(msg, isOk = false) {
    if (!msg) {
      this.dom.onlineStatus.classList.add("hidden");
      return;
    }
    this.dom.onlineStatus.textContent = msg;
    this.dom.onlineStatus.classList.toggle("ok", !!isOk);
    this.dom.onlineStatus.classList.remove("hidden");
  }

  _buildInviteUrl() {
    const rawServer = (this.dom.inputServerUrl.value || "").trim().replace(/\/+$/, "");
    const base = rawServer || window.location.origin;
    const room = (this.dom.inputRoomCode.value || "SOLO").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 12) || "SOLO";
    try {
      const u = new URL(base);
      if (this.lanInfo && (u.hostname === "127.0.0.1" || u.hostname === "localhost") && this.lanInfo.lanIp && this.lanInfo.lanIp !== "127.0.0.1") {
        u.hostname = this.lanInfo.lanIp;
      }
      u.searchParams.set("room", room);
      return u.toString();
    } catch (_) {
      return `${window.location.origin}/?room=${room}`;
    }
  }

  async _copyInviteLink(btnEl) {
    const url = this._buildInviteUrl();
    const prev = btnEl.textContent;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      }
      this._setOnlineStatus(`Đã copy link mời: ${url}`, true);
      btnEl.textContent = "ĐÃ COPY!";
    } catch (_) {
      this._setOnlineStatus(`Link mời: ${url}`, true);
      btnEl.textContent = "ĐÃ TẠO LINK";
    }
    setTimeout(() => {
      btnEl.textContent = prev;
    }, 1600);
  }

  _updateOnlineBadge() {
    if (!this.isOnline) {
      this.dom.onlineHudBadge.classList.add("hidden");
      return;
    }
    this.dom.onlineHudBadge.classList.remove("hidden");
    const count = this.characters.length;
    const maxP = this.constants.match.maxPlayers;
    this.dom.onlineHudText.textContent = `ONLINE · PHÒNG ${this.net.roomCode} · ${count}/${maxP}`;
  }

  _bindNetHandlers() {
    this.net.on("player_joined", (msg) => {
      if (!this.isOnline || !msg.player || msg.player.id === this.net.selfId) return;
      this._addOrUpdateRemotePlayer(msg.player, true);
      this._updateScoreboard();
      this._updateOnlineBadge();
    });

    this.net.on("player_left", (msg) => {
      if (!this.isOnline) return;
      this._removeRemotePlayer(msg.playerId);
      this._updateScoreboard();
      this._updateOnlineBadge();
    });

    this.net.on("peer_state", (msg) => {
      if (!this.isOnline) return;
      const entry = this.remotePlayers.get(msg.id);
      if (!entry) return;
      entry.targetPos.set(msg.x, msg.y, msg.z);
      entry.targetVel.set(msg.vx || 0, msg.vy || 0, msg.vz || 0);
      entry.targetYaw = msg.yaw;
      entry.targetPitch = msg.pitch;
      entry.char.crouching = !!msg.crouching;
      entry.char.peekInput = msg.peek || 0;
      entry.char.isCharging = !!msg.charging;
      entry.char.chargeAlpha = msg.chargeAlpha || 0;
      entry.char.spawnProtection = msg.spawnProtected ? 0.5 : 0;
    });

    this.net.on("self_rocks", (msg) => {
      if (this.isOnline && this.player && typeof msg.rocks === "number") {
        this.player.rocks = msg.rocks;
      }
    });

    this.net.on("peer_throw", (msg) => {
      if (!this.isOnline) return;
      const entry = this.remotePlayers.get(msg.playerId);
      if (!entry) return;
      const c = entry.char;
      c.isCharging = false;
      c.chargeAlpha = 0;
      c.triggerThrowImpulse();
      const origin = new THREE.Vector3(msg.origin[0], msg.origin[1], msg.origin[2]);
      const dir = new THREE.Vector3(msg.dir[0], msg.dir[1], msg.dir[2]).normalize();
      this.rockSystem.spawnRock(c, origin, dir, msg.charge || 0);
      if (this.player && origin.distanceTo(this.player.position) < 18) {
        this.sound.playThrow(msg.charge || 0);
      }
    });

    this.net.on("pile_state", (msg) => {
      if (!this.isOnline) return;
      const wasAvailable = this.arena.rockPiles.find((p) => p.id === msg.pileId)?.available;
      this.arena.setPileAvailable(msg.pileId, msg.available);
      if (wasAvailable && !msg.available && this.player && msg.available === false) {
        // Sound plays smoothly if local player just received rocks or is near
      }
    });

    this.net.on("player_hit", (msg) => {
      if (!this.isOnline) return;
      const target = this._findCharacterById(msg.targetId);
      const attacker = this._findCharacterById(msg.attackerId);
      if (!target) return;

      target.health = msg.health;
      target.hitFlashTimer = 0.18;
      target.hitFaceTimer = 0.45;
      target.squashZ = msg.isHeadshot ? 0.72 : 0.84;
      target.squashVel = 1.5;

      const pt = new THREE.Vector3(msg.point[0], msg.point[1], msg.point[2]);
      this.rockSystem.spawnBurst(pt, msg.isHeadshot ? "#FFCA3A" : "#FF595E", msg.isHeadshot ? 16 : 10, msg.isHeadshot ? 6.0 : 4.2);

      if (target === this.player && msg.knockDir) {
        const k = this.constants.rock.knockbackImpulseMps;
        this.player.velocity.x += msg.knockDir[0] * k;
        this.player.velocity.z += msg.knockDir[2] * k;
        if (this.player.onGround) {
          this.player.velocity.y = Math.max(this.player.velocity.y, 2.6);
          this.player.onGround = false;
        }
        this.sound.playHurt();
        this.cameraShake = 0.24;
      }

      if (attacker === this.player) {
        this.sound.playHit(msg.isHeadshot);
        this.hitmarkerTimer = msg.health <= 0 ? 0.35 : 0.22;
        this.dom.hitmarker.classList.toggle("headshot", !!msg.isHeadshot);
        this.hitStopTimer = this.constants.rock.hitStopSec;
        let label = `-${msg.damage}`;
        if (msg.isHeadshot && msg.isFullCharge) label = `POWER HEADSHOT! -${msg.damage}`;
        else if (msg.isHeadshot) label = `HEADSHOT! -${msg.damage}`;
        else if (msg.isFullCharge) label = `POWER THROW! -${msg.damage}`;
        this._spawnCombatPopup(label, !!msg.isHeadshot);
      }
    });

    this.net.on("player_eliminated", (msg) => {
      if (!this.isOnline) return;
      const attacker = this._findCharacterById(msg.attackerId);
      const target = this._findCharacterById(msg.targetId);
      if (attacker) attacker.eliminations = msg.attackerScore;
      if (target) {
        target.alive = false;
        target.health = 0;
        target.deaths = msg.targetDeaths;
        target.isCharging = false;
        target.chargeAlpha = 0;
        target.respawnTimer = msg.respawnDelay || this.constants.match.respawnDelaySec;
        target.lastAttackerName = msg.attackerName || "Đối thủ";
        target._setExpression("ko");
      }
      if (attacker === this.player) {
        this.sound.playElimination();
      }
      this.killFeed.unshift({
        killer: msg.attackerName,
        victim: msg.targetName,
        isHeadshot: !!msg.isHeadshot,
        isFullCharge: !!msg.isFullCharge,
        time: performance.now(),
      });
      if (this.killFeed.length > 5) this.killFeed.pop();
      this._renderKillFeed();
      this._updateScoreboard();
    });

    this.net.on("player_respawn", (msg) => {
      if (!this.isOnline || !msg.player) return;
      const p = msg.player;
      const ch = this._findCharacterById(p.id);
      if (!ch) return;
      ch.respawnAt({ x: p.x, y: p.y, z: p.z });
      ch.yaw = p.yaw;
      ch.rocks = p.rocks;
      ch.health = p.health;
      if (ch !== this.player) {
        const entry = this.remotePlayers.get(p.id);
        if (entry) {
          entry.targetPos.set(p.x, p.y, p.z);
          entry.targetVel.set(0, 0, 0);
          entry.targetYaw = p.yaw;
          entry.targetPitch = 0;
        }
      }
    });

    this.net.on("match_victory", (msg) => {
      if (!this.isOnline) return;
      const winner = this._findCharacterById(msg.winnerId) || { name: msg.winnerName || "Player" };
      this._showVictory(winner);
    });

    this.net.on("match_reset", (msg) => {
      if (!this.isOnline) return;
      this.mode = "playing";
      this.dom.victoryOverlay.classList.add("hidden");
      this.killFeed = [];
      this._renderKillFeed();
      this.rockSystem.clearAll();
      if (msg.piles) {
        for (const [pileId, avail] of Object.entries(msg.piles)) {
          this.arena.setPileAvailable(pileId, avail);
        }
      }
      if (Array.isArray(msg.players)) {
        for (const p of msg.players) {
          const ch = this._findCharacterById(p.id);
          if (ch) {
            ch.eliminations = p.eliminations || 0;
            ch.deaths = p.deaths || 0;
            ch.respawnAt({ x: p.x, y: p.y, z: p.z });
            ch.yaw = p.yaw;
            if (ch !== this.player) {
              const entry = this.remotePlayers.get(p.id);
              if (entry) {
                entry.targetPos.set(p.x, p.y, p.z);
                entry.targetVel.set(0, 0, 0);
                entry.targetYaw = p.yaw;
              }
            }
          }
        }
      }
      this._updateScoreboard();
    });

    this.net.on("disconnect", () => {
      if (this.isOnline) {
        this.openLobby();
        this._setOnlineStatus("Mất kết nối tới server Online.", false);
      }
    });
  }

  _findCharacterById(id) {
    return this.characters.find((c) => c.id === id) || null;
  }

  _addOrUpdateRemotePlayer(pData, announce = false) {
    const avatars = this.constants.palette.avatars;
    const basePreset = avatars[(pData.presetIdx || 0) % avatars.length];
    let entry = this.remotePlayers.get(pData.id);
    if (!entry) {
      const char = new StylizedCharacter(
        this.scene,
        {
          id: pData.id,
          name: pData.name,
          isBot: false,
          numberLabel: this.characters.length + 1,
          preset: { ...basePreset, hat: pData.hat || basePreset.hat },
        },
        this.constants
      );
      char.position.set(pData.x, pData.y, pData.z);
      char.yaw = pData.yaw;
      char.health = pData.health;
      char.rocks = pData.rocks;
      char.alive = pData.alive;
      char.eliminations = pData.eliminations || 0;
      char.deaths = pData.deaths || 0;

      const np = document.createElement("div");
      np.className = "nameplate hidden";
      np.innerHTML = `<div class="np-name">${char.name}</div><div class="np-hp"></div>`;
      this.dom.nameplateLayer.appendChild(np);
      char._nameplateEl = np;

      entry = {
        char,
        targetPos: new THREE.Vector3(pData.x, pData.y, pData.z),
        targetVel: new THREE.Vector3(pData.vx || 0, pData.vy || 0, pData.vz || 0),
        targetYaw: pData.yaw || 0,
        targetPitch: pData.pitch || 0,
      };
      this.remotePlayers.set(pData.id, entry);
      this.characters.push(char);
      if (announce) {
        this._spawnCombatPopup(`${char.name} ĐÃ VÀO PHÒNG!`, false);
      }
    }
    return entry;
  }

  _removeRemotePlayer(pid) {
    const entry = this.remotePlayers.get(pid);
    if (!entry) return;
    this.scene.remove(entry.char.root);
    if (entry.char._nameplateEl) entry.char._nameplateEl.remove();
    this.characters = this.characters.filter((c) => c !== entry.char);
    this.remotePlayers.delete(pid);
  }

  async startOnlineMatch() {
    const playerName = (this.dom.inputPlayerName.value || "Player").trim().slice(0, 16) || "Player";
    const roomCode = (this.dom.inputRoomCode.value || "SOLO").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 12) || "SOLO";
    const serverUrl = (this.dom.inputServerUrl.value || "").trim() || window.location.origin;

    this.dom.btnPlayOnline.disabled = true;
    this._setOnlineStatus("Đang kết nối tới phòng " + roomCode + "...", true);

    try {
      const welcome = await this.net.connect(serverUrl, {
        room: roomCode,
        name: playerName,
        presetIdx: this.selectedPresetIdx,
        hat: this.selectedHat,
      });

      this.isOnline = true;
      this.mode = "playing";
      this.bots = [];
      this.remotePlayers.clear();
      for (const c of this.characters) this.scene.remove(c.root);
      this.characters = [];
      this.dom.nameplateLayer.innerHTML = "";
      this.rockSystem.clearAll();
      this.killFeed = [];
      this._renderKillFeed();

      // Sync piles from server
      if (welcome.piles) {
        for (const [pileId, avail] of Object.entries(welcome.piles)) {
          this.arena.setPileAvailable(pileId, avail);
        }
      }

      // Create self + existing peers
      const avatars = this.constants.palette.avatars;
      for (const p of welcome.players || []) {
        if (p.id === welcome.selfId) {
          const base = avatars[this.selectedPresetIdx];
          this.player = new StylizedCharacter(
            this.scene,
            {
              id: p.id,
              name: p.name,
              isBot: false,
              numberLabel: 1,
              preset: { ...base, hat: this.selectedHat },
            },
            this.constants
          );
          this.player.respawnAt({ x: p.x, y: p.y, z: p.z });
          this.player.yaw = p.yaw;
          this.player.health = p.health;
          this.player.rocks = p.rocks;
          this.player.eliminations = p.eliminations || 0;
          this.player.deaths = p.deaths || 0;
          this.characters.push(this.player);
        } else {
          this._addOrUpdateRemotePlayer(p, false);
        }
      }

      this._setOnlineStatus("", true);
      this.dom.lobbyOverlay.classList.add("hidden");
      this.dom.victoryOverlay.classList.add("hidden");
      this.dom.hud.classList.remove("hidden");
      this._updateScoreboard();
      this._updateOnlineBadge();
      this.setCameraMode("tps");
      this.requestPointerLock();
    } catch (err) {
      this._setOnlineStatus(err.message || "Không thể kết nối server Online.", false);
    } finally {
      this.dom.btnPlayOnline.disabled = false;
    }
  }

  startMatch(showcaseMode = false) {
    this.isOnline = false;
    this.net.disconnect();
    this.remotePlayers.clear();
    this._updateOnlineBadge();

    this.mode = "playing";
    this.dom.lobbyOverlay.classList.add("hidden");
    this.dom.victoryOverlay.classList.add("hidden");
    this.dom.hud.classList.remove("hidden");

    this._spawnMatchParticipants();
    this.killFeed = [];
    this._renderKillFeed();

    if (showcaseMode) {
      this.player.position.set(-1.8, 0, -3.0);
      this.player.yaw = 0.35;
      this.setCameraMode("orbit");
      this.dom.debugDrawer.classList.remove("hidden");
    } else {
      this.setCameraMode("tps");
      this.requestPointerLock();
    }
  }

  openLobby() {
    if (this.isOnline) {
      this.net.disconnect();
      this.isOnline = false;
      this.remotePlayers.clear();
      this._updateOnlineBadge();
    }
    this.mode = "lobby";
    this.showcaseAnim = null;
    if (document.pointerLockElement) document.exitPointerLock();
    this.dom.hud.classList.add("hidden");
    this.dom.victoryOverlay.classList.add("hidden");
    this.dom.debugDrawer.classList.add("hidden");
    this.dom.lobbyOverlay.classList.remove("hidden");
    this.rockSystem.hideTrajectory();
    this._spawnMatchParticipants();
  }

  resetMatch() {
    if (this.isOnline) {
      this.net.sendRestart();
      return;
    }
    this.mode = "playing";
    this.dom.victoryOverlay.classList.add("hidden");
    this.killFeed = [];
    this._renderKillFeed();
    this.rockSystem.clearAll();
    this.characters.forEach((c, idx) => {
      c.eliminations = 0;
      c.deaths = 0;
      c.respawnAt(this.arenaData.spawns[idx % this.arenaData.spawns.length]);
    });
    this._updateScoreboard();
  }

  setCameraMode(newMode) {
    this.cameraMode = newMode;
    this.dom.btnModeTps.classList.toggle("active", newMode === "tps");
    this.dom.btnModeOrbit.classList.toggle("active", newMode === "orbit");
    if (newMode === "orbit") {
      if (document.pointerLockElement) document.exitPointerLock();
      this.dom.pointerPrompt.classList.add("hidden");
      // Frame character from front 3/4 angle looking toward the CS solo cover arena
      if (this.player) {
        this.orbitAngle = this.player.yaw + 0.42;
      }
    }
  }

  requestPointerLock() {
    if (this.cameraMode !== "tps" || this.mode !== "playing") return;
    try {
      const res = this.renderer.domElement.requestPointerLock();
      if (res && typeof res.catch === "function") {
        res.catch(() => {});
      }
    } catch (_) {}
  }

  _bindInputs() {
    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      const showPrompt = this.mode === "playing" && this.cameraMode === "tps" && !this.pointerLocked;
      this.dom.pointerPrompt.classList.toggle("hidden", !showPrompt);
    });

    this.renderer.domElement.addEventListener("mousedown", (e) => {
      if (this.mode !== "playing") return;
      this.sound.unlock();

      if (this.cameraMode === "tps" && !this.pointerLocked) {
        this.requestPointerLock();
        return;
      }

      if (e.button === 0) {
        this._beginPlayerCharge();
      } else if (e.button === 2) {
        this._cancelPlayerCharge();
      }
    });

    window.addEventListener("mouseup", (e) => {
      if (this.mode !== "playing") return;
      if (e.button === 0) {
        this._releasePlayerThrow();
      }
    });

    window.addEventListener("contextmenu", (e) => e.preventDefault());

    window.addEventListener("mousemove", (e) => {
      if (this.mode !== "playing") return;
      if (this.pointerLocked && this.cameraMode === "tps" && this.player && this.player.alive) {
        const sens = 0.0023;
        this.player.yaw -= e.movementX * sens;
        this.player.pitch = THREE.MathUtils.clamp(
          this.player.pitch - e.movementY * sens,
          THREE.MathUtils.degToRad(this.constants.camera.minPitchDeg),
          THREE.MathUtils.degToRad(this.constants.camera.maxPitchDeg)
        );
      } else if (this.cameraMode === "orbit" && e.buttons === 1) {
        this.orbitAngle -= e.movementX * 0.01;
      }
    });

    window.addEventListener("keydown", (e) => {
      if (document.activeElement && (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA")) {
        return;
      }
      this.keys.add(e.code);

      if (e.code === "F1") {
        e.preventDefault();
        if (!e.repeat) this.dom.debugDrawer.classList.toggle("hidden");
        return;
      }

      if (this.mode !== "playing" || e.repeat) return;

      if (e.code === "Space") {
        e.preventDefault();
        if (this.player.triggerJump()) this.sound.playJump();
      } else if (e.code === "KeyC") {
        this.player.crouching = !this.player.crouching;
      } else if (e.code === "ControlLeft" || e.code === "ControlRight") {
        this.player.crouching = true;
      } else if (e.code === "KeyV") {
        this.shoulderSign = -this.shoulderSign;
      } else if (e.code === "KeyK") {
        this._beginPlayerCharge();
      } else if (e.code === "KeyR") {
        this.resetMatch();
      } else if (e.code === "Escape" && !this.pointerLocked) {
        this.openLobby();
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (e.code === "ControlLeft" || e.code === "ControlRight") {
        if (this.player) this.player.crouching = false;
      } else if (e.code === "KeyK" && this.mode === "playing") {
        this._releasePlayerThrow();
      }
    });
  }

  _beginPlayerCharge() {
    if (!this.player || !this.player.alive || this.player.rocks <= 0 || this.player.throwCooldown > 0) return;
    this.player.isCharging = true;
    this.player.chargeAlpha = 0;
    this.fullChargeDingPlayed = false;
  }

  _cancelPlayerCharge() {
    if (!this.player) return;
    this.player.isCharging = false;
    this.player.chargeAlpha = 0;
    this.rockSystem.hideTrajectory();
  }

  _releasePlayerThrow() {
    if (!this.player || !this.player.isCharging) return;
    const finalCharge = this.player.chargeAlpha;
    this.player.isCharging = false;
    this.rockSystem.hideTrajectory();

    if (this.player.alive && this.player.rocks > 0 && this.player.throwCooldown <= 0) {
      const { muzzle, dir } = this._computePlayerAimVector();
      this.player.rocks -= 1;
      this.player.triggerThrowImpulse();
      this.rockSystem.spawnRock(this.player, muzzle, dir, finalCharge);
      this.sound.playThrow(finalCharge);
      this.cameraShake = Math.max(this.cameraShake, 0.08 + finalCharge * 0.08);
      if (this.isOnline) {
        this.net.sendThrow(
          [muzzle.x, muzzle.y, muzzle.z],
          [dir.x, dir.y, dir.z],
          finalCharge
        );
      }
    }
    this.player.chargeAlpha = 0;
  }

  _computePlayerAimVector() {
    const muzzle = this.player.getThrowMuzzleWorldPosition();
    const camPos = this.camera.position.clone();
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);

    // Raycast from TPS center crosshair to find true aim focus point
    const obsHit = this.arena.raycastObstacles(camPos, camDir, 55);
    const aimPoint = obsHit ? obsHit.point : camPos.clone().addScaledVector(camDir, 45);

    const dir = new THREE.Vector3().subVectors(aimPoint, muzzle).normalize();
    // Slight upward arcade lob so crosshair feels snappy & natural
    dir.y = THREE.MathUtils.clamp(dir.y + 0.08, -0.75, 0.88);
    dir.normalize();
    return { muzzle, dir };
  }

  _chooseSafeSpawn(character) {
    let bestSpawn = this.arenaData.spawns[0];
    let bestMinDist = -1;
    for (const sp of this.arenaData.spawns) {
      let minDist = Infinity;
      for (const other of this.characters) {
        if (other === character || !other.alive) continue;
        const d = Math.hypot(sp.x - other.position.x, sp.z - other.position.z);
        minDist = Math.min(minDist, d);
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestSpawn = sp;
      }
    }
    return bestSpawn;
  }

  _handleRockHit(event) {
    const { attacker, victim, damage, isHeadshot, isFullCharge, eliminated, point } = event;
    if (this.isOnline) {
      // In Online mode, local client reports hits dealt by local player's own rock;
      // server validates and broadcasts authoritative damage/KO/score to everyone.
      if (attacker === this.player && victim !== this.player) {
        const kd = new THREE.Vector3().subVectors(victim.position, attacker.position);
        kd.y = 0;
        if (kd.lengthSq() > 1e-5) kd.normalize();
        this.net.sendHit({
          targetId: victim.id,
          damage,
          isHeadshot,
          isFullCharge,
          knockDir: [kd.x, 0, kd.z],
          point: [point.x, point.y, point.z],
        });
      }
      return;
    }

    const involvesPlayer = attacker === this.player || victim === this.player;

    if (attacker === this.player) {
      this.sound.playHit(isHeadshot);
      this.hitmarkerTimer = eliminated ? 0.35 : 0.22;
      this.dom.hitmarker.classList.toggle("headshot", isHeadshot);
      this.hitStopTimer = this.constants.rock.hitStopSec;

      let label = `-${damage}`;
      if (isHeadshot && isFullCharge) label = `POWER HEADSHOT! -${damage}`;
      else if (isHeadshot) label = `HEADSHOT! -${damage}`;
      else if (isFullCharge) label = `POWER THROW! -${damage}`;
      this._spawnCombatPopup(label, isHeadshot);
    } else if (victim === this.player) {
      this.sound.playHurt();
      this.cameraShake = 0.24;
    }

    if (eliminated) {
      if (attacker && attacker !== victim) {
        attacker.eliminations += 1;
        if (attacker === this.player) this.sound.playElimination();
      }
      this.killFeed.unshift({
        killer: attacker ? attacker.name : "Arena",
        victim: victim.name,
        isHeadshot,
        isFullCharge,
        time: performance.now(),
      });
      if (this.killFeed.length > 5) this.killFeed.pop();
      this._renderKillFeed();
      this._updateScoreboard();

      if (attacker && attacker.eliminations >= this.constants.match.targetScore && this.mode === "playing") {
        this._showVictory(attacker);
      }
    } else if (involvesPlayer) {
      this._updateScoreboard();
    }
  }

  _showVictory(winner) {
    this.mode = "victory";
    if (document.pointerLockElement) document.exitPointerLock();
    this.rockSystem.hideTrajectory();
    this.dom.victoryWinner.textContent = `${winner.name.toUpperCase()} CHIẾN THẮNG!`;

    const sorted = [...this.characters].sort((a, b) => b.eliminations - a.eliminations);
    this.dom.victoryTable.innerHTML = sorted
      .map(
        (c, i) => `
        <div class="v-row">
          <span>#${i + 1} ${c.name}</span>
          <span>${c.eliminations} KO · ${c.deaths} Thua</span>
        </div>`
      )
      .join("");
    this.dom.victoryOverlay.classList.remove("hidden");
  }

  _spawnCombatPopup(text, isHeadshot) {
    const el = document.createElement("div");
    el.className = "combat-popup" + (isHeadshot ? " headshot" : "");
    el.textContent = text;
    this.dom.popupLayer.appendChild(el);
    setTimeout(() => el.remove(), 880);
  }

  _renderKillFeed() {
    this.dom.killFeed.innerHTML = this.killFeed
      .map((item) => {
        const badges =
          (item.isHeadshot ? `<span class="kf-badge">HEADSHOT</span>` : "") +
          (item.isFullCharge ? `<span class="kf-badge power">POWER</span>` : "");
        return `<div class="kf-item"><span>${item.killer}</span><span>→</span><span>${item.victim}</span>${badges}</div>`;
      })
      .join("");
  }

  _updateScoreboard() {
    const sorted = [...this.characters].sort((a, b) => b.eliminations - a.eliminations);
    this.dom.sbRows.innerHTML = sorted
      .map(
        (c) => `
        <div class="sb-row ${c === this.player ? "is-me" : ""}">
          <div class="sb-left">
            <span class="sb-dot" style="background:${c.preset.shirt}"></span>
            <span>${c.name}</span>
          </div>
          <span class="sb-score">${c.eliminations}</span>
        </div>`
      )
      .join("");
  }

  _renderHudPips() {
    this.dom.hpPips.innerHTML = "";
    for (let i = 0; i < this.constants.player.maxHealth; i++) {
      const pip = document.createElement("div");
      pip.className = "hp-pip";
      this.dom.hpPips.appendChild(pip);
    }
    this.dom.rockPips.innerHTML = "";
    for (let i = 0; i < this.constants.rock.maxCarry; i++) {
      const pip = document.createElement("div");
      pip.className = "rock-pip";
      this.dom.rockPips.appendChild(pip);
    }
  }

  _updateHud(dt, arcStatus) {
    if (!this.player) return;

    // HP & Rock pips
    const hpEls = this.dom.hpPips.children;
    for (let i = 0; i < hpEls.length; i++) {
      hpEls[i].classList.toggle("filled", i < this.player.health);
    }
    const rockEls = this.dom.rockPips.children;
    for (let i = 0; i < rockEls.length; i++) {
      rockEls[i].classList.toggle("filled", i < this.player.rocks);
    }
    this.dom.rockHint.classList.toggle("hidden", this.player.rocks > 0 || !this.player.alive);

    // Stance indicators
    this.dom.badgeCrouch.classList.toggle("on", this.player.crouching);
    this.dom.badgePeek.classList.toggle("on", Math.abs(this.player.peekInput) > 0.1);
    this.dom.badgeShield.classList.toggle("on", this.player.spawnProtection > 0);

    // Hide crosshair while admiring in 360° Showcase Mode or while knocked out
    const showReticle = this.cameraMode === "tps" && this.player.alive;
    this.dom.reticleWrap.classList.toggle("hidden", !showReticle);

    // Charge ring & crosshair lock color
    const charge = this.player.chargeAlpha;
    const fullPower = charge >= this.constants.rock.fullChargeThreshold;
    this.dom.chargeSvg.classList.toggle("active", this.player.isCharging || charge > 0.02);
    const circ = 150.8;
    this.dom.chargeRing.style.strokeDashoffset = String(circ * (1 - charge));
    this.dom.chargeRing.style.stroke = arcStatus.hitEnemy
      ? this.constants.palette.arcTargetHit
      : fullPower
      ? this.constants.palette.arcFullCharge
      : "#FFFFFF";

    this.dom.reticleWrap.classList.toggle("enemy-lock", !!arcStatus.hitEnemy);
    this.dom.reticleWrap.classList.toggle("full-charge", !arcStatus.hitEnemy && fullPower);
    this.dom.chargeLabel.classList.toggle("hidden", !(this.player.isCharging && fullPower));

    // Hitmarker decay
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
      this.dom.hitmarker.style.opacity = String(Math.min(1, this.hitmarkerTimer * 5));
    } else {
      this.dom.hitmarker.style.opacity = "0";
    }

    // Respawn banner
    if (!this.player.alive) {
      this.dom.respawnBanner.classList.remove("hidden");
      this.dom.respawnBy.textContent = `Bị hạ bởi ${this.player.lastAttackerName}`;
      this.dom.respawnCountdown.textContent = `Hồi sinh sau ${this.player.respawnTimer.toFixed(1)}s`;
    } else {
      this.dom.respawnBanner.classList.add("hidden");
    }

    // LOS-Aware Overhead Nameplates (vanish completely when rival hides behind cover!)
    const camPos = this.camera.position;
    for (const c of this.characters) {
      if (c === this.player || !c._nameplateEl) continue;
      if (!c.alive || this.mode !== "playing") {
        c._nameplateEl.classList.add("hidden");
        continue;
      }

      const headWorld = c.getHeadWorldPosition();
      const visible = this.arena.hasLineOfSight(camPos, headWorld);
      if (!visible) {
        c._nameplateEl.classList.add("hidden");
        continue;
      }

      const proj = headWorld.clone().add(new THREE.Vector3(0, 0.42, 0)).project(this.camera);
      if (proj.z > 1) {
        c._nameplateEl.classList.add("hidden");
        continue;
      }

      const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
      c._nameplateEl.classList.remove("hidden");
      c._nameplateEl.style.left = `${sx}px`;
      c._nameplateEl.style.top = `${sy}px`;

      const hpContainer = c._nameplateEl.querySelector(".np-hp");
      if (hpContainer) {
        let html = "";
        for (let h = 0; h < c.maxHealth; h++) {
          html += `<span class="np-pip ${h < c.health ? "on" : ""}"></span>`;
        }
        hpContainer.innerHTML = html;
      }
    }
  }

  _updateCamera(dt, elapsed) {
    if (this.mode === "lobby") {
      // Bright showcase orbit around local Mii-like avatar in the sunlit CS solo arena
      const angle = elapsed * 0.42 + 0.35;
      const target = this.player.position.clone().add(new THREE.Vector3(0.45, 1.05, 0));
      const camPos = new THREE.Vector3(
        this.player.position.x + Math.sin(angle) * 3.85,
        this.player.position.y + 1.95,
        this.player.position.z + Math.cos(angle) * 3.85
      );
      this.camera.position.lerp(camPos, 1 - Math.exp(-8 * dt));
      this.camera.lookAt(target);
      return;
    }

    if (this.cameraMode === "orbit") {
      this.orbitAngle += dt * 0.35;
      const target = this.player.position.clone().add(new THREE.Vector3(0, 1.05, 0));
      const desired = new THREE.Vector3(
        target.x + Math.sin(this.orbitAngle) * 3.2,
        target.y + 0.9,
        target.z + Math.cos(this.orbitAngle) * 3.2
      );
      this.camera.position.lerp(desired, 1 - Math.exp(-10 * dt));
      this.camera.lookAt(target);
      return;
    }

    // TPS Over-the-Shoulder Camera with Q/E Peek shift, Shoulder Swap, FOV Zoom, and Wall Avoidance
    this.smoothShoulder = THREE.MathUtils.lerp(this.smoothShoulder, this.shoulderSign, 1 - Math.exp(-12 * dt));
    const camCfg = this.constants.camera;

    const fwd = new THREE.Vector3(
      Math.sin(this.player.yaw) * Math.cos(this.player.pitch),
      Math.sin(this.player.pitch),
      Math.cos(this.player.yaw) * Math.cos(this.player.pitch)
    ).normalize();

    const right = new THREE.Vector3(-Math.cos(this.player.yaw), 0, Math.sin(this.player.yaw));
    const eyeHeight = THREE.MathUtils.lerp(camCfg.tpsHeightM, camCfg.tpsCrouchHeightM, this.player.crouchAlpha);
    const lateralOffset =
      this.smoothShoulder * camCfg.tpsShoulderOffsetM +
      this.player.peekAlpha * this.constants.player.peekOffsetM;

    const pivot = new THREE.Vector3(
      this.player.position.x,
      this.player.position.y + eyeHeight,
      this.player.position.z
    ).addScaledVector(right, lateralOffset);

    const desiredBack = fwd.clone().multiplyScalar(-1);
    let armDist = camCfg.tpsDistanceM;
    const wallHit = this.arena.raycastObstacles(pivot, desiredBack, armDist + 0.25);
    if (wallHit) {
      armDist = Math.max(0.75, wallHit.distance - 0.28);
    }

    const desiredCamPos = pivot.clone().addScaledVector(desiredBack, armDist);

    // Subtle arcade camera shake on throw/hit
    if (this.cameraShake > 0.002) {
      desiredCamPos.x += (Math.random() - 0.5) * this.cameraShake;
      desiredCamPos.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
    }

    this.camera.position.copy(desiredCamPos);
    const lookPoint = pivot.clone().addScaledVector(fwd, 28.0);
    this.camera.lookAt(lookPoint);

    const targetFov = this.player.isCharging ? camCfg.chargeFovDeg : camCfg.defaultFovDeg;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-12 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const rawDt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    // FPS tracking
    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.4) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      this.dom.debugFps.textContent = `FPS: ${this.currentFps} | Players: ${this.characters.length} | Active Rocks: ${this.rockSystem.projectiles.length}`;
    }

    // Crisp local hit-stop freeze on strong impacts
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= rawDt;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const dt = rawDt;
    const elapsed = now * 0.001;

    this.arena.update(dt, elapsed);

    let arcStatus = { hitEnemy: false, fullPower: false };

    if (this.mode === "playing") {
      // 1. Update Local Player Input
      if (this.player.alive) {
        // Keyboard arrow fallback aiming when pointer isn't locked
        const turnSpeed = 2.2;
        if (this.keys.has("ArrowLeft")) this.player.yaw += turnSpeed * dt;
        if (this.keys.has("ArrowRight")) this.player.yaw -= turnSpeed * dt;
        if (this.keys.has("ArrowUp")) {
          this.player.pitch = Math.min(THREE.MathUtils.degToRad(this.constants.camera.maxPitchDeg), this.player.pitch + turnSpeed * 0.7 * dt);
        }
        if (this.keys.has("ArrowDown")) {
          this.player.pitch = Math.max(THREE.MathUtils.degToRad(this.constants.camera.minPitchDeg), this.player.pitch - turnSpeed * 0.7 * dt);
        }

        const moveFwd = (this.keys.has("KeyW") ? 1 : 0) - (this.keys.has("KeyS") ? 1 : 0);
        const moveStrafe = (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0);

        const fwdX = Math.sin(this.player.yaw);
        const fwdZ = Math.cos(this.player.yaw);
        const rightX = -Math.cos(this.player.yaw);
        const rightZ = Math.sin(this.player.yaw);

        const moveWorld = new THREE.Vector3(
          fwdX * moveFwd + rightX * moveStrafe,
          0,
          fwdZ * moveFwd + rightZ * moveStrafe
        );
        if (moveWorld.lengthSq() > 1) moveWorld.normalize();

        // Peek Q (-1 left) / E (+1 right)
        this.player.peekInput = (this.keys.has("KeyE") ? 1 : 0) - (this.keys.has("KeyQ") ? 1 : 0);

        // Charge rock throw
        if (this.player.isCharging) {
          this.player.chargeAlpha = Math.min(1, this.player.chargeAlpha + dt / this.constants.rock.maxChargeTimeSec);
          if (!this.fullChargeDingPlayed && this.player.chargeAlpha >= this.constants.rock.fullChargeThreshold) {
            this.fullChargeDingPlayed = true;
            this.sound.playFullChargeReady();
          }
        } else {
          this.player.chargeAlpha = Math.max(0, this.player.chargeAlpha - dt * 10);
        }

        this.player.updatePhysics(dt, moveWorld, this.arena);
        if (this.isOnline) {
          const nearbyPile = this.arena.findNearbyAvailablePile(this.player);
          if (nearbyPile) {
            this.arena.setPileAvailable(nearbyPile.id, false);
            this.net.sendPickup(nearbyPile.id);
            this.sound.playPickup();
          }
          this.netSendAccum += dt;
          if (this.netSendAccum >= 0.04) {
            this.netSendAccum = 0;
            this.net.sendState({
              x: this.player.position.x,
              y: this.player.position.y,
              z: this.player.position.z,
              vx: this.player.velocity.x,
              vy: this.player.velocity.y,
              vz: this.player.velocity.z,
              yaw: this.player.yaw,
              pitch: this.player.pitch,
              crouching: this.player.crouching,
              peek: this.player.peekInput,
              charging: this.player.isCharging,
              chargeAlpha: this.player.chargeAlpha,
            });
          }
        } else if (this.arena.tryPickupRock(this.player)) {
          this.sound.playPickup();
        }
      } else {
        this.player.updatePhysics(dt, new THREE.Vector3(), this.arena);
        if (!this.isOnline && this.player.respawnTimer <= 0) {
          this.player.respawnAt(this._chooseSafeSpawn(this.player));
        }
      }

      // 2. Update AI Bots (Offline) OR Remote Player Interpolation (Online)
      if (this.isOnline) {
        const lerpAlpha = 1 - Math.exp(-16 * dt);
        for (const entry of this.remotePlayers.values()) {
          const rc = entry.char;
          if (!rc.alive) {
            rc.respawnTimer = Math.max(0, rc.respawnTimer - dt);
            continue;
          }
          rc.position.lerp(entry.targetPos, lerpAlpha);
          rc.velocity.lerp(entry.targetVel, lerpAlpha);
          let dyaw = entry.targetYaw - rc.yaw;
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          rc.yaw += dyaw * lerpAlpha;
          rc.pitch = THREE.MathUtils.lerp(rc.pitch, entry.targetPitch, lerpAlpha);
          rc.onGround = rc.position.y <= 0.55;
        }
      } else {
        for (const bot of this.bots) {
          if (bot.char.alive) {
            const botMove = this.cameraMode === "orbit" ? new THREE.Vector3() : bot.update(dt, this.characters, this.sound);
            bot.char.updatePhysics(dt, botMove, this.arena);
            this.arena.tryPickupRock(bot.char);
          } else {
            bot.char.updatePhysics(dt, new THREE.Vector3(), this.arena);
            if (bot.char.respawnTimer <= 0) {
              bot.char.respawnAt(this._chooseSafeSpawn(bot.char));
            }
          }
        }
      }

      // 3. Update Flying Rocks & Particles
      this.rockSystem.update(dt, this.characters, {
        onCharacterHit: (ev) => this._handleRockHit(ev),
        onBounce: () => this.sound.playBounce(),
      });
    }

    // 4. Update 60 FPS Procedural Animations on all characters
    for (const c of this.characters) {
      const override = c === this.player ? this.showcaseAnim : null;
      c.updateProceduralAnimation(dt, override);
    }

    // 5. Update Camera
    this._updateCamera(dt, elapsed);

    // 6. Update 3D Trajectory Arc Preview after camera has synced
    if (this.mode === "playing" && this.player.alive && this.player.isCharging && this.player.rocks > 0) {
      const { muzzle, dir } = this._computePlayerAimVector();
      arcStatus = this.rockSystem.updateTrajectoryPreview(
        muzzle,
        dir,
        this.player.chargeAlpha,
        this.characters,
        this.player
      );
    } else {
      this.rockSystem.hideTrajectory();
    }

    // 7. Update HUD
    if (this.mode === "playing") {
      this._updateHud(dt, arcStatus);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

const game = new HideAndThrowGame();
game.init().catch((err) => {
  console.error("Failed to initialize Hide & Throw:", err);
});
