import * as THREE from "../vendor/three.module.min.js";
import { Arena } from "./arena.js";
import { StylizedCharacter } from "./character.js";
import { RockSystem } from "./rockSystem.js";
import { AIBotController } from "./aiBot.js";
import { SoundFX } from "./audio.js";
import { NetClient } from "./netClient.js";
import { AuthClient } from "./authClient.js";
import { HEROES, EMPOWER_CONFIG, getHeroById } from "./heroes.js";
import {
  MetaSystem,
  RANKS,
  ACHIEVEMENTS,
  DAILY_QUESTS,
  SHOP_ITEMS,
  QUICK_EMOTES,
} from "./metaSystem.js";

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
    this.auth = new AuthClient();
    this.meta = new MetaSystem((toast) => this._showToast(toast));

    this.mode = "lobby"; // "lobby" | "playing" | "victory"
    this.lobbyMode = "offline"; // "offline" | "online"
    this.isOnline = false;
    this.isPaused = false;
    this.chatOpen = false;
    this.lastEmoteAt = 0;
    this.pingMs = null;
    this.pingIntervalId = null;
    this.activeMetaTab = "profile";
    this.activeShopFilter = "all";
    this.matchHeadshots = 0;
    this.matchPowerThrows = 0;
    this.cameraMode = "tps"; // "tps" | "orbit"
    this.showcaseAnim = null;

    this.selectedPresetIdx = 0;
    this.selectedHat = "headband";
    this.selectedHeroId = this._loadSelectedHero();
    this.botCount = 3;
    this.botDifficulty = "normal";
    this.lanInfo = null;
    this.beaconMeshes = new Map();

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
      heroCards: document.getElementById("hero-cards"),
      skillPanel: document.getElementById("skill-panel"),
      skillIcon: document.getElementById("skill-icon"),
      skillName: document.getElementById("skill-name"),
      skillStatusText: document.getElementById("skill-status-text"),
      skillBarFill: document.getElementById("skill-bar-fill"),
      empowerPanel: document.getElementById("empower-panel"),
      empowerStatusText: document.getElementById("empower-status-text"),
      empowerBarFill: document.getElementById("empower-bar-fill"),
      awpScopeOverlay: document.getElementById("awp-scope-overlay"),
      scopeTimerText: document.getElementById("scope-timer-text"),
      scopeChargeFill: document.getElementById("scope-charge-fill"),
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
      toastLayer: document.getElementById("toast-layer"),
      profileChip: document.getElementById("profile-chip"),
      chipAvatarDot: document.getElementById("chip-avatar-dot"),
      chipNickname: document.getElementById("chip-nickname"),
      chipTitle: document.getElementById("chip-title"),
      chipRank: document.getElementById("chip-rank"),
      chipXpFill: document.getElementById("chip-xp-fill"),
      chipXpText: document.getElementById("chip-xp-text"),
      chipCoins: document.getElementById("chip-coins"),
      btnOpenProfile: document.getElementById("btn-open-profile"),
      btnOpenQuests: document.getElementById("btn-open-quests"),
      badgeDailyCount: document.getElementById("badge-daily-count"),
      btnOpenShop: document.getElementById("btn-open-shop"),
      btnOpenSettings: document.getElementById("btn-open-settings"),
      btnOpenGuide: document.getElementById("btn-open-guide"),
      btnFullscreen: document.getElementById("btn-fullscreen"),
      btnRefreshRooms: document.getElementById("btn-refresh-rooms"),
      roomList: document.getElementById("room-list"),
      metaModal: document.getElementById("meta-modal"),
      btnCloseMeta: document.getElementById("btn-close-meta"),
      metaModalBody: document.getElementById("meta-modal-body"),
      perfHud: document.getElementById("perf-hud"),
      controlsBar: document.getElementById("controls-bar"),
      chatMessages: document.getElementById("chat-messages"),
      chatEmotes: document.getElementById("chat-emotes"),
      chatInputRow: document.getElementById("chat-input-row"),
      chatInput: document.getElementById("chat-input"),
      btnChatSend: document.getElementById("btn-chat-send"),
      btnChatClose: document.getElementById("btn-chat-close"),
      pauseOverlay: document.getElementById("pause-overlay"),
      btnPauseResume: document.getElementById("btn-pause-resume"),
      btnPauseSettings: document.getElementById("btn-pause-settings"),
      btnPauseRestart: document.getElementById("btn-pause-restart"),
      btnPauseGuide: document.getElementById("btn-pause-guide"),
      btnPauseLobby: document.getElementById("btn-pause-lobby"),
      victoryRewards: document.getElementById("victory-rewards"),
      crosshair: document.getElementById("crosshair"),
      chipAuthBadge: document.getElementById("chip-auth-badge"),
      btnOpenAuth: document.getElementById("btn-open-auth"),
      authModal: document.getElementById("auth-modal"),
      authHeading: document.getElementById("auth-heading"),
      btnCloseAuth: document.getElementById("btn-close-auth"),
      authTabLogin: document.getElementById("auth-tab-login"),
      authTabRegister: document.getElementById("auth-tab-register"),
      formLogin: document.getElementById("form-login"),
      loginUsername: document.getElementById("login-username"),
      loginPassword: document.getElementById("login-password"),
      authErrorLogin: document.getElementById("auth-error-login"),
      btnSubmitLogin: document.getElementById("btn-submit-login"),
      formRegister: document.getElementById("form-register"),
      regUsername: document.getElementById("reg-username"),
      regNickname: document.getElementById("reg-nickname"),
      regPassword: document.getElementById("reg-password"),
      regPasswordConfirm: document.getElementById("reg-password-confirm"),
      regKeepGuest: document.getElementById("reg-keep-guest"),
      authErrorRegister: document.getElementById("auth-error-register"),
      btnSubmitRegister: document.getElementById("btn-submit-register"),
      btnContinueGuest: document.getElementById("btn-continue-guest"),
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

    this.meta.setOnProfileSave((profile) => {
      if (this.auth.isLoggedIn()) {
        this.auth.saveProfile(profile, false);
      }
    });

    this._initLobbyUI();
    this._initMetaUI();
    this._initAuthUI();
    this._bindInputs();
    this._spawnMatchParticipants();

    await this._restoreAuthSession();

    this._applySettings();
    this._applyCosmetics();
    this._renderLobbyTopbar();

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
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(this.constants.palette.sunColor, 1.55);
    this.sunLight = sun;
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
    // Hero cards
    this._renderHeroCards();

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
        this._renderLobbyTopbar();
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
    this.dom.inputPlayerName.value = this.meta.profile.nickname;
    this.dom.inputPlayerName.addEventListener("change", () => {
      this.meta.setNickname(this.dom.inputPlayerName.value);
      this._renderLobbyTopbar();
      if (this.player && !this.isOnline) {
        this.player.name = this.meta.profile.nickname;
        this._updateScoreboard();
      }
    });
    this._fetchLanInfo();
    this._fetchRooms();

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
    if (this.dom.heroCards) {
      this.dom.heroCards.querySelectorAll(".hero-card").forEach((el) => {
        el.classList.toggle("active", el.dataset.hero === this.selectedHeroId);
      });
    }
  }

  _loadSelectedHero() {
    try {
      const saved = localStorage.getItem("ht_hero_v1");
      if (saved && HEROES.some((h) => h.id === saved)) return saved;
    } catch (_) {}
    const def = HEROES[0];
    this.selectedPresetIdx = def.defaultPresetIdx;
    this.selectedHat = def.defaultHat;
    return def.id;
  }

  _renderHeroCards() {
    if (!this.dom.heroCards) return;
    this.dom.heroCards.innerHTML = HEROES.map((h) => `
      <button type="button" class="hero-card ${h.id === this.selectedHeroId ? "active" : ""}" data-hero="${h.id}" title="${h.skillDesc}">
        <div class="hero-card-head">
          <span class="hero-icon">${h.icon}</span>
          <span class="hero-name">${h.name}</span>
          <span class="hero-role">${h.role}</span>
        </div>
        <div class="hero-skill-title">${h.skillName}</div>
        <div class="hero-skill-short">${h.skillShort}</div>
      </button>
    `).join("");

    this.dom.heroCards.querySelectorAll(".hero-card").forEach((card) => {
      card.addEventListener("click", () => {
        const hero = getHeroById(card.dataset.hero);
        this.selectedHeroId = hero.id;
        this.selectedPresetIdx = hero.defaultPresetIdx;
        this.selectedHat = hero.defaultHat;
        try {
          localStorage.setItem("ht_hero_v1", hero.id);
        } catch (_) {}
        if (this.player) this.player.heroId = hero.id;
        this.sound.playUiClick();
        this._syncLobbyButtons();
        this._applyLocalCustomization();
        this._renderLobbyTopbar();
      });
    });
  }

  _applyLocalCustomization() {
    if (!this.player) return;
    const base = this.constants.palette.avatars[this.selectedPresetIdx];
    this.player.applyPreset({ ...base, hat: this.selectedHat });
  }

  _spawnMatchParticipants() {
    // Clean old characters & nameplates
    this._clearAllBeacons();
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
        name: this.meta.profile.nickname || "Bạn (P1)",
        isBot: false,
        numberLabel: 1,
        heroId: this.selectedHeroId,
        preset: { ...playerBase, hat: this.selectedHat },
      },
      this.constants
    );
    this.player.respawnAt(this.arenaData.spawns[0]);
    this.characters.push(this.player);

    // Spawn 1..3 AI Bots using remaining color presets and rotating heroes
    const otherPresets = avatars.filter((_, idx) => idx !== this.selectedPresetIdx);
    const otherHeroes = HEROES.filter((h) => h.id !== this.selectedHeroId);
    for (let i = 0; i < this.botCount; i++) {
      const p = otherPresets[i % otherPresets.length];
      const botHero = otherHeroes.length ? otherHeroes[i % otherHeroes.length] : HEROES[i % HEROES.length];
      const botChar = new StylizedCharacter(
        this.scene,
        {
          id: `bot_${i + 1}`,
          name: `Bot ${p.name}`,
          isBot: true,
          numberLabel: i + 2,
          heroId: botHero.id,
          preset: { ...p },
        },
        this.constants
      );
      botChar.respawnAt(this.arenaData.spawns[(i + 1) % this.arenaData.spawns.length]);

      // Build overhead nameplate element
      const np = document.createElement("div");
      np.className = "nameplate hidden";
      np.innerHTML = `<div class="np-name">${this._escapeHtml(botChar.name)}</div><div class="np-hp"></div>`;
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
    if (onl) this._fetchRooms();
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
      entry.char.shieldTimer = msg.shieldActive ? Math.max(entry.char.shieldTimer, 0.25) : 0;
      entry.char.scopeActive = !!msg.scopeActive;
      entry.char.empowerTimer = msg.empowerActive ? Math.max(entry.char.empowerTimer, 0.25) : 0;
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
      c.scopeActive = false;
      if (msg.empowered) c.empowerTimer = 0;
      c.triggerThrowImpulse();
      const origin = new THREE.Vector3(msg.origin[0], msg.origin[1], msg.origin[2]);
      const dir = new THREE.Vector3(msg.dir[0], msg.dir[1], msg.dir[2]).normalize();
      this.rockSystem.spawnRock(c, origin, dir, msg.charge || 0, !!msg.scoped, !!msg.empowered);
      if (this.player && origin.distanceTo(this.player.position) < 18) {
        this.sound.playThrow(msg.charge || 0);
      }
    });

    this.net.on("shield_blocked", (msg) => {
      if (!this.isOnline) return;
      const pt = msg.point ? new THREE.Vector3(msg.point[0], msg.point[1], msg.point[2]) : null;
      if (pt) this.rockSystem.spawnBurst(pt, "#38BDF8", 14, 5.2);
      const attacker = this._findCharacterById(msg.attackerId);
      const target = this._findCharacterById(msg.targetId);
      if (attacker === this.player || target === this.player) {
        this.sound.playShieldBlock();
      }
      if (attacker === this.player) {
        this._spawnCombatPopup("BỊ CHẶN BỞI LÁ CHẮN!", false);
      }
    });

    this.net.on("peer_skill", (msg) => {
      if (!this.isOnline) return;
      const ch = this._findCharacterById(msg.playerId);
      if (!ch) return;
      const isMe = ch === this.player;
      if (msg.action === "shield") {
        ch.shieldTimer = Number(msg.duration) || 3.5;
        if (!isMe && this.player && ch.position.distanceTo(this.player.position) < 20) {
          this.sound.playShieldActivate();
        }
      } else if (msg.action === "mark_place" && Array.isArray(msg.pos)) {
        const pos = new THREE.Vector3(msg.pos[0], msg.pos[1], msg.pos[2]);
        ch.markPos = pos;
        ch.markTimer = Number(msg.duration) || 15.0;
        this._setBeaconMesh(ch.id, pos);
        if (!isMe && this.player && pos.distanceTo(this.player.position) < 20) {
          this.sound.playMarkPlace();
        }
      } else if (msg.action === "teleport" && Array.isArray(msg.to)) {
        const fromPos = Array.isArray(msg.from)
          ? new THREE.Vector3(msg.from[0], msg.from[1] + 0.8, msg.from[2])
          : ch.position.clone();
        const toPos = new THREE.Vector3(msg.to[0], msg.to[1], msg.to[2]);
        this.rockSystem.spawnBurst(fromPos, "#A855F7", 14, 5.0);
        this.rockSystem.spawnBurst(toPos.clone().add(new THREE.Vector3(0, 0.8, 0)), "#A855F7", 16, 5.4);
        ch.position.copy(toPos);
        ch.velocity.set(0, 0, 0);
        if (!isMe) {
          const entry = this.remotePlayers.get(ch.id);
          if (entry) {
            entry.targetPos.copy(toPos);
            entry.targetVel.set(0, 0, 0);
          }
        }
        ch.markPos = null;
        ch.markTimer = 0;
        this._clearBeaconMesh(ch.id);
        if (!isMe && this.player && toPos.distanceTo(this.player.position) < 22) {
          this.sound.playTeleport();
        }
      } else if (msg.action === "mark_clear") {
        ch.markPos = null;
        ch.markTimer = 0;
        this._clearBeaconMesh(ch.id);
      } else if (msg.action === "scope") {
        ch.scopeActive = !!msg.active;
      } else if (msg.action === "empower") {
        ch.empowerTimer = Number(msg.duration) || EMPOWER_CONFIG.durationSec;
        if (!isMe && this.player && ch.position.distanceTo(this.player.position) < 22) {
          this.sound.playEmpowerActivate();
        }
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
      this.rockSystem.spawnBurst(
        pt,
        msg.isHeadshot ? "#FFCA3A" : msg.isEmpowered ? "#FF9F1C" : "#FF595E",
        msg.isHeadshot || msg.isEmpowered ? 16 : 10,
        msg.isHeadshot || msg.isEmpowered ? 6.0 : 4.2
      );

      if (target === this.player && msg.knockDir) {
        const k = this.constants.rock.knockbackImpulseMps * (msg.isEmpowered && !msg.isSplash ? EMPOWER_CONFIG.knockbackMultiplier : 1.0);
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
        if (msg.isHeadshot) this.matchHeadshots += 1;
        if (msg.isFullCharge) this.matchPowerThrows += 1;
        this.meta.recordCombatEvent({
          type: "hit",
          isHeadshot: !!msg.isHeadshot,
          isFullCharge: !!msg.isFullCharge,
        });
        this._renderLobbyTopbar();
        let label = `-${msg.damage}`;
        if (msg.isSplash) label = `🔥 SÓNG XUNG KÍCH! -${msg.damage}`;
        else if (msg.isEmpowered && msg.isHeadshot) label = `🔥 CƯỜNG HÓA HEADSHOT! -${msg.damage}`;
        else if (msg.isEmpowered) label = `🔥 CƯỜNG HÓA! -${msg.damage}`;
        else if (msg.isHeadshot && msg.isFullCharge) label = `POWER HEADSHOT! -${msg.damage}`;
        else if (msg.isHeadshot) label = `HEADSHOT! -${msg.damage}`;
        else if (msg.isFullCharge) label = `POWER THROW! -${msg.damage}`;
        this._spawnCombatPopup(label, !!msg.isHeadshot || !!msg.isEmpowered);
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
        target.shieldTimer = 0;
        target.scopeActive = false;
        target.markPos = null;
        target.markTimer = 0;
        target.empowerTimer = 0;
        target._empowerActiveFlag = false;
        this._clearBeaconMesh(target.id);
        if (target === this.player) this._exitLocalScope(false);
        target.respawnTimer = msg.respawnDelay || this.constants.match.respawnDelaySec;
        target.lastAttackerName = msg.attackerName || "Đối thủ";
        target._setExpression("ko");
      }
      if (attacker === this.player) {
        this.sound.playElimination();
        this.meta.recordCombatEvent({ type: "elimination" });
        this._renderLobbyTopbar();
      }
      if (target === this.player) {
        this.meta.recordCombatEvent({ type: "death" });
      }
      this.killFeed.unshift({
        killer: msg.attackerName,
        victim: msg.targetName,
        isHeadshot: !!msg.isHeadshot,
        isFullCharge: !!msg.isFullCharge,
        isEmpowered: !!msg.isEmpowered,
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
      this.isPaused = false;
      this.matchHeadshots = 0;
      this.matchPowerThrows = 0;
      this._exitLocalScope(false);
      this._clearAllBeacons();
      this.dom.pauseOverlay.classList.add("hidden");
      this.dom.victoryOverlay.classList.add("hidden");
      this.dom.victoryRewards.classList.add("hidden");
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

    this.net.on("chat", (msg) => {
      if (!this.isOnline) return;
      this._appendChatMessage(msg.senderName || "Player", msg.text || "", !!msg.isEmote);
      if (msg.senderId !== this.net.selfId) {
        this.sound.playChatPing();
      }
    });

    this.net.on("pong", (msg) => {
      if (!this.isOnline || typeof msg.ts !== "number") return;
      this.pingMs = Math.max(1, Math.round(performance.now() - msg.ts));
    });

    this.net.on("disconnect", () => {
      if (this.isOnline) {
        this._stopPingLoop();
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
          heroId: pData.heroId || "aegis",
          preset: { ...basePreset, hat: pData.hat || basePreset.hat },
        },
        this.constants
      );
      char.position.set(pData.x, pData.y, pData.z);
      char.yaw = pData.yaw;
      char.health = pData.health;
      char.rocks = pData.rocks;
      char.alive = pData.alive;
      char.shieldTimer = pData.shieldActive ? 0.5 : 0;
      char.scopeActive = !!pData.scopeActive;
      char.empowerTimer = pData.empowerActive ? 0.5 : 0;
      char.eliminations = pData.eliminations || 0;
      char.deaths = pData.deaths || 0;

      const np = document.createElement("div");
      np.className = "nameplate hidden";
      np.innerHTML = `<div class="np-name">${this._escapeHtml(char.name)}</div><div class="np-hp"></div>`;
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
    this._clearBeaconMesh(pid);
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
        heroId: this.selectedHeroId,
      });

      this.isOnline = true;
      this.isPaused = false;
      this.mode = "playing";
      this.matchHeadshots = 0;
      this.matchPowerThrows = 0;
      this.bots = [];
      this.remotePlayers.clear();
      this._clearAllBeacons();
      for (const c of this.characters) this.scene.remove(c.root);
      this.characters = [];
      this.dom.nameplateLayer.innerHTML = "";
      this.rockSystem.clearAll();
      this.killFeed = [];
      this._renderKillFeed();
      this._clearChat();
      this._appendChatMessage("Hệ thống", `Đã vào phòng ${roomCode}. Nhấn T hoặc Enter để chat, phím 1-4 để gửi Emote!`, true);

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
              heroId: p.heroId || this.selectedHeroId,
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
      this.dom.pauseOverlay.classList.add("hidden");
      this.dom.victoryOverlay.classList.add("hidden");
      this.dom.victoryRewards.classList.add("hidden");
      this.dom.hud.classList.remove("hidden");
      this._updateScoreboard();
      this._updateOnlineBadge();
      this._startPingLoop();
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
    this._stopPingLoop();
    this.net.disconnect();
    this.remotePlayers.clear();
    this._updateOnlineBadge();

    this.isPaused = false;
    this.matchHeadshots = 0;
    this.matchPowerThrows = 0;
    this.mode = "playing";
    this._exitLocalScope(false);
    this._clearAllBeacons();
    this.dom.lobbyOverlay.classList.add("hidden");
    this.dom.pauseOverlay.classList.add("hidden");
    this.dom.victoryOverlay.classList.add("hidden");
    this.dom.victoryRewards.classList.add("hidden");
    this.dom.hud.classList.remove("hidden");

    this._spawnMatchParticipants();
    this.killFeed = [];
    this._renderKillFeed();
    this._clearChat();
    this._appendChatMessage("Hệ thống", "Trận đấu bắt đầu! Nhấn P hoặc ESC để tạm dừng, 1-4 để gửi Emote.", true);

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
    this._stopPingLoop();
    this.isPaused = false;
    this._exitLocalScope(false);
    this._clearAllBeacons();
    this._closeChat();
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
    this.dom.pauseOverlay.classList.add("hidden");
    this.dom.victoryOverlay.classList.add("hidden");
    this.dom.debugDrawer.classList.add("hidden");
    this.dom.lobbyOverlay.classList.remove("hidden");
    this.rockSystem.hideTrajectory();
    this._spawnMatchParticipants();
    this._renderLobbyTopbar();
    if (this.lobbyMode === "online") this._fetchRooms();
  }

  resetMatch() {
    if (this.isOnline) {
      this.net.sendRestart();
      return;
    }
    this.isPaused = false;
    this.matchHeadshots = 0;
    this.matchPowerThrows = 0;
    this.mode = "playing";
    this._exitLocalScope(false);
    this._clearAllBeacons();
    this.dom.pauseOverlay.classList.add("hidden");
    this.dom.victoryOverlay.classList.add("hidden");
    this.dom.victoryRewards.classList.add("hidden");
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
    if (this.cameraMode !== "tps" || this.mode !== "playing" || this.isPaused || this.chatOpen) return;
    if (!this.dom.metaModal.classList.contains("hidden")) return;
    if (!this.dom.authModal.classList.contains("hidden")) return;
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
      const modalOpen =
        !this.dom.metaModal.classList.contains("hidden") ||
        !this.dom.authModal.classList.contains("hidden");
      const showPrompt =
        this.mode === "playing" &&
        this.cameraMode === "tps" &&
        !this.pointerLocked &&
        !this.isPaused &&
        !this.chatOpen &&
        !modalOpen;
      this.dom.pointerPrompt.classList.toggle("hidden", !showPrompt);
    });

    this.renderer.domElement.addEventListener("mousedown", (e) => {
      if (this.mode !== "playing" || this.isPaused) return;
      if (this.chatOpen) {
        this._closeChat(true);
        return;
      }
      if (!this.dom.metaModal.classList.contains("hidden")) return;
      if (!this.dom.authModal.classList.contains("hidden")) return;
      this.sound.unlock();

      if (this.cameraMode === "tps" && !this.pointerLocked) {
        this.requestPointerLock();
        return;
      }

      if (e.button === 0) {
        this._beginPlayerCharge();
      } else if (e.button === 2) {
        if (this.player && this.player.isCharging) {
          this._cancelPlayerCharge();
        } else if (this.player && this.player.heroId === "hawkeye") {
          this._triggerLocalSkill();
        }
      }
    });

    window.addEventListener("mouseup", (e) => {
      if (this.mode !== "playing" || this.isPaused || this.chatOpen) return;
      if (e.button === 0) {
        this._releasePlayerThrow();
      }
    });

    window.addEventListener("contextmenu", (e) => e.preventDefault());

    window.addEventListener("mousemove", (e) => {
      if (this.mode !== "playing" || this.isPaused || this.chatOpen) return;
      if (this.pointerLocked && this.cameraMode === "tps" && this.player && this.player.alive) {
        const scopeMult = this.player.scopeActive ? 0.42 : 1.0;
        const sens = 0.0023 * (this.meta.settings.mouseSensitivity || 1.0) * scopeMult;
        const ySign = this.meta.settings.invertY ? -1 : 1;
        this.player.yaw -= e.movementX * sens;
        this.player.pitch = THREE.MathUtils.clamp(
          this.player.pitch - e.movementY * sens * ySign,
          THREE.MathUtils.degToRad(this.constants.camera.minPitchDeg),
          THREE.MathUtils.degToRad(this.constants.camera.maxPitchDeg)
        );
      } else if (this.cameraMode === "orbit" && e.buttons === 1) {
        this.orbitAngle -= e.movementX * 0.01;
      }
    });

    window.addEventListener("keydown", (e) => {
      if (e.code === "F11") {
        e.preventDefault();
        if (!e.repeat) this._toggleFullscreen();
        return;
      }

      if (this.chatOpen) {
        if (e.code === "Escape" || e.key === "Escape") {
          e.preventDefault();
          this._closeChat(false);
        }
        return;
      }

      if (document.activeElement && (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA")) {
        return;
      }

      if (e.code === "Escape" && !this.dom.authModal.classList.contains("hidden")) {
        e.preventDefault();
        this._closeAuthModal();
        return;
      }

      if (e.code === "Escape" && !this.dom.metaModal.classList.contains("hidden")) {
        e.preventDefault();
        this._closeMetaModal();
        return;
      }

      this.keys.add(e.code);

      if (e.code === "F1") {
        e.preventDefault();
        if (!e.repeat) this.dom.debugDrawer.classList.toggle("hidden");
        return;
      }

      if (this.mode !== "playing" || e.repeat) return;

      if (e.code === "KeyP" || (e.code === "Escape" && !this.pointerLocked)) {
        e.preventDefault();
        this._togglePause();
        return;
      }

      if (
        this.isPaused ||
        !this.dom.metaModal.classList.contains("hidden") ||
        !this.dom.authModal.classList.contains("hidden")
      ) {
        return;
      }

      if (e.code === "Enter" || e.code === "KeyT") {
        e.preventDefault();
        this._openChat();
        return;
      }

      const emoteMatch = QUICK_EMOTES.find((em) => `Digit${em.key}` === e.code);
      if (emoteMatch) {
        this._sendQuickEmote(emoteMatch.text);
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        if (this.player.triggerJump()) this.sound.playJump();
      } else if (e.code === "KeyC") {
        this.player.crouching = !this.player.crouching;
      } else if (e.code === "ControlLeft" || e.code === "ControlRight") {
        this.player.crouching = true;
      } else if (e.code === "KeyV") {
        this.shoulderSign = -this.shoulderSign;
      } else if (e.code === "KeyF") {
        this._triggerLocalSkill();
      } else if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyG") {
        this._triggerLocalEmpower();
      } else if (e.code === "KeyK") {
        this._beginPlayerCharge();
      } else if (e.code === "KeyR") {
        this.resetMatch();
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
      const wasScoped = !!(this.player.scopeActive && this.player.heroId === "hawkeye");
      const wasEmpowered = this.player.empowerTimer > 0;
      const { muzzle, dir } = this._computePlayerAimVector();
      this.player.rocks -= 1;
      if (wasEmpowered) {
        this.player.empowerTimer = 0;
        this.player._empowerActiveFlag = false;
        this.player.empowerMaxCooldown = EMPOWER_CONFIG.cooldownSec;
        this.player.empowerCooldown = EMPOWER_CONFIG.cooldownSec;
      }
      this.player.triggerThrowImpulse();
      this.rockSystem.spawnRock(this.player, muzzle, dir, finalCharge, wasScoped, wasEmpowered);
      this.sound.playThrow(finalCharge);
      this.cameraShake = Math.max(this.cameraShake, (wasEmpowered ? 0.14 : 0.08) + finalCharge * 0.08);
      if (this.isOnline) {
        this.net.sendThrow(
          [muzzle.x, muzzle.y, muzzle.z],
          [dir.x, dir.y, dir.z],
          finalCharge,
          wasScoped,
          wasEmpowered
        );
      }
      if (wasScoped) {
        this._exitLocalScope(true);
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
    const { attacker, victim, damage, isHeadshot, isFullCharge, isEmpowered, isSplash, eliminated, point } = event;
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
          isEmpowered: !!isEmpowered,
          isSplash: !!isSplash,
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
      if (isHeadshot) this.matchHeadshots += 1;
      if (isFullCharge) this.matchPowerThrows += 1;
      this.meta.recordCombatEvent({ type: "hit", isHeadshot, isFullCharge });
      this._renderLobbyTopbar();

      let label = `-${damage}`;
      if (isSplash) label = `🔥 SÓNG XUNG KÍCH! -${damage}`;
      else if (isEmpowered && isHeadshot) label = `🔥 CƯỜNG HÓA HEADSHOT! -${damage}`;
      else if (isEmpowered) label = `🔥 CƯỜNG HÓA! -${damage}`;
      else if (isHeadshot && isFullCharge) label = `POWER HEADSHOT! -${damage}`;
      else if (isHeadshot) label = `HEADSHOT! -${damage}`;
      else if (isFullCharge) label = `POWER THROW! -${damage}`;
      this._spawnCombatPopup(label, isHeadshot || !!isEmpowered);
    } else if (victim === this.player) {
      this.sound.playHurt();
      this.cameraShake = 0.24;
    }

    if (eliminated) {
      if (attacker && attacker !== victim) {
        attacker.eliminations += 1;
        if (attacker === this.player) {
          this.sound.playElimination();
          this.meta.recordCombatEvent({ type: "elimination" });
          this._renderLobbyTopbar();
        }
      }
      if (victim === this.player) {
        this.meta.recordCombatEvent({ type: "death" });
        this.player._empowerActiveFlag = false;
        this._exitLocalScope(false);
      }
      victim.shieldTimer = 0;
      victim.scopeActive = false;
      victim.markPos = null;
      victim.markTimer = 0;
      victim.empowerTimer = 0;
      this._clearBeaconMesh(victim.id);
      this.killFeed.unshift({
        killer: attacker ? attacker.name : "Arena",
        victim: victim.name,
        isHeadshot,
        isFullCharge,
        isEmpowered: !!isEmpowered,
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
    if (this.mode === "victory") return;
    this.mode = "victory";
    this.isPaused = false;
    this._exitLocalScope(false);
    this._clearAllBeacons();
    this._closeChat();
    this.dom.pauseOverlay.classList.add("hidden");
    if (document.pointerLockElement) document.exitPointerLock();
    this.rockSystem.hideTrajectory();
    this.dom.victoryWinner.textContent = `${winner.name.toUpperCase()} CHIẾN THẮNG!`;

    const sorted = [...this.characters].sort((a, b) => b.eliminations - a.eliminations);
    this.dom.victoryTable.innerHTML = sorted
      .map(
        (c, i) => `
        <div class="v-row">
          <span>#${i + 1} ${this._escapeHtml(c.name)}</span>
          <span>${c.eliminations} KO · ${c.deaths} Thua</span>
        </div>`
      )
      .join("");

    const won = this.player && winner && winner.id === this.player.id;
    const reward = this.meta.recordMatchEnd({
      won,
      mode: this.isOnline ? "Online" : "Offline",
      eliminations: this.player ? this.player.eliminations : 0,
      deaths: this.player ? this.player.deaths : 0,
      headshots: this.matchHeadshots,
      powerThrows: this.matchPowerThrows,
      winnerName: winner ? winner.name : "",
    });
    this._renderLobbyTopbar();
    if (this.auth.isLoggedIn()) {
      this.auth.saveProfile(this.meta.profile, true);
    }
    if (reward) {
      const bonusText = reward.leveledUp ? ` · ⬆️ LÊN CẤP ${reward.newLevel}!` : "";
      this.dom.victoryRewards.textContent = `Phần thưởng trận: +${reward.earnedCoins} Xu · +${reward.earnedXp} XP${bonusText}`;
      this.dom.victoryRewards.classList.remove("hidden");
    }

    this.dom.victoryOverlay.classList.remove("hidden");
  }

  _spawnCombatPopup(text, isHeadshot) {
    const el = document.createElement("div");
    el.className = "combat-popup" + (isHeadshot ? " headshot" : "");
    el.textContent = text;
    this.dom.popupLayer.appendChild(el);
    setTimeout(() => el.remove(), 880);
  }

  _escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  _renderKillFeed() {
    this.dom.killFeed.innerHTML = this.killFeed
      .map((item) => {
        const badges =
          (item.isHeadshot ? `<span class="kf-badge">HEADSHOT</span>` : "") +
          (item.isFullCharge ? `<span class="kf-badge power">POWER</span>` : "") +
          (item.isEmpowered ? `<span class="kf-badge empower">🔥 CƯỜNG HÓA</span>` : "");
        return `<div class="kf-item"><span>${this._escapeHtml(item.killer)}</span><span>→</span><span>${this._escapeHtml(item.victim)}</span>${badges}</div>`;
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
            <span class="sb-dot" style="background:${this._escapeHtml(c.preset.shirt)}"></span>
            <span>${this._escapeHtml(c.name)}</span>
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

    // Hide crosshair while admiring in 360° Showcase Mode, scoped, or knocked out
    const showReticle = this.cameraMode === "tps" && this.player.alive && !this.player.scopeActive;
    this.dom.reticleWrap.classList.toggle("hidden", !showReticle);

    // AWP Scope Overlay & Skill Panel
    this._updateSkillHud();
    const showScope = this.cameraMode === "tps" && this.player.alive && this.player.scopeActive;
    if (this.dom.awpScopeOverlay) {
      this.dom.awpScopeOverlay.classList.toggle("hidden", !showScope);
      if (showScope) {
        if (this.dom.scopeTimerText) {
          this.dom.scopeTimerText.textContent = `${Math.max(0, this.player.scopeTimer).toFixed(1)}s`;
        }
        if (this.dom.scopeChargeFill) {
          this.dom.scopeChargeFill.style.width = `${Math.round(this.player.chargeAlpha * 100)}%`;
        }
      }
    }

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
      if (this.player) this.player.root.visible = true;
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
      if (this.player) this.player.root.visible = true;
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

    // TPS Over-the-Shoulder Camera with Q/E Peek shift, Shoulder Swap, FOV Zoom, and AWP Scope
    this.smoothShoulder = THREE.MathUtils.lerp(this.smoothShoulder, this.shoulderSign, 1 - Math.exp(-12 * dt));
    const camCfg = this.constants.camera;

    const fwd = new THREE.Vector3(
      Math.sin(this.player.yaw) * Math.cos(this.player.pitch),
      Math.sin(this.player.pitch),
      Math.cos(this.player.yaw) * Math.cos(this.player.pitch)
    ).normalize();

    const right = new THREE.Vector3(-Math.cos(this.player.yaw), 0, Math.sin(this.player.yaw));
    const eyeHeight = THREE.MathUtils.lerp(camCfg.tpsHeightM, camCfg.tpsCrouchHeightM, this.player.crouchAlpha);

    if (this.mode === "playing" && this.player.alive && this.player.scopeActive && this.player.heroId === "hawkeye") {
      this.player.root.visible = false;
      const peekShift = this.player.peekAlpha * this.constants.player.peekOffsetM;
      const eyePos = new THREE.Vector3(
        this.player.position.x,
        this.player.position.y + eyeHeight,
        this.player.position.z
      ).addScaledVector(right, peekShift);
      this.camera.position.copy(eyePos);
      this.camera.lookAt(eyePos.clone().addScaledVector(fwd, 32.0));
      if (Math.abs(this.camera.fov - 24) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 24, 1 - Math.exp(-18 * dt));
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.player) this.player.root.visible = true;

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
      if (this.dom.perfHud) {
        const pingTxt = this.isOnline && this.pingMs !== null ? ` · Ping: ${this.pingMs}ms` : "";
        this.dom.perfHud.textContent = `FPS: ${this.currentFps}${pingTxt}`;
      }
    }

    if (this.mode === "playing" && this.isPaused && !this.isOnline) {
      this.renderer.render(this.scene, this.camera);
      return;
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

        // Expire Blink mark or Hawkeye scope cleanly when duration runs out
        if (this.player.heroId === "blink" && this.player.markPos && this.player.markTimer <= 0) {
          const hero = getHeroById("blink");
          this.player.markPos = null;
          this.player.skillMaxCooldown = hero.cancelCooldownSec;
          this.player.skillCooldown = hero.cancelCooldownSec;
          this._clearBeaconMesh(this.player.id);
          if (this.isOnline) this.net.sendSkill({ action: "mark_clear" });
        }
        if (this.player.heroId === "hawkeye" && this.player.scopeActive && this.player.scopeTimer <= 0) {
          this._exitLocalScope(false);
        }
        if (this.player._empowerActiveFlag && this.player.empowerTimer <= 0) {
          this.player._empowerActiveFlag = false;
          this.player.empowerMaxCooldown = EMPOWER_CONFIG.cancelCooldownSec;
          this.player.empowerCooldown = EMPOWER_CONFIG.cancelCooldownSec;
        }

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
              scopeActive: this.player.scopeActive,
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
            const botMove =
              this.cameraMode === "orbit"
                ? new THREE.Vector3()
                : bot.update(dt, this.characters, this.sound, (ch, act) => this._handleBotSkillAction(ch, act));
            bot.char.updatePhysics(dt, botMove, this.arena);
            if (bot.char.heroId === "blink" && bot.char.markPos && bot.char.markTimer <= 0) {
              bot.char.markPos = null;
              this._clearBeaconMesh(bot.char.id);
            }
            if (bot.char.heroId === "hawkeye" && bot.char.scopeActive && bot.char.scopeTimer <= 0) {
              bot.char.scopeActive = false;
            }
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
        onShieldBlock: (ev) => {
          this.sound.playShieldBlock();
          if (ev.attacker === this.player) {
            this._spawnCombatPopup("BỊ CHẶN BỞI LÁ CHẮN!", false);
          }
        },
        onEmpowerImpact: (pt) => {
          if (this.player && pt.distanceTo(this.player.position) < 24) {
            this.sound.playEmpowerImpact();
          }
        },
        onBounce: () => this.sound.playBounce(),
      });
    }

    // Animate 3D Teleport Beacons
    for (const grp of this.beaconMeshes.values()) {
      grp.rotation.y += dt * 2.4;
      const crystal = grp.children[1];
      if (crystal) crystal.position.y = 0.8 + Math.sin(elapsed * 4.5) * 0.14;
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
      const isScoped = !!(this.player.scopeActive && this.player.heroId === "hawkeye");
      const isEmpowered = this.player.empowerTimer > 0;
      arcStatus = this.rockSystem.updateTrajectoryPreview(
        muzzle,
        dir,
        this.player.chargeAlpha,
        this.characters,
        this.player,
        isScoped,
        isEmpowered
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

  /* ================= META SHELL UI (PROFILE, QUESTS, SHOP, SETTINGS, PAUSE, CHAT, ROOMS) ================= */

  _initMetaUI() {
    this.dom.profileChip.addEventListener("click", () => this._openMetaModal("profile"));
    this.dom.btnOpenProfile.addEventListener("click", () => this._openMetaModal("profile"));
    this.dom.btnOpenQuests.addEventListener("click", () => this._openMetaModal("quests"));
    this.dom.btnOpenShop.addEventListener("click", () => this._openMetaModal("shop"));
    this.dom.btnOpenSettings.addEventListener("click", () => this._openMetaModal("settings"));
    this.dom.btnOpenGuide.addEventListener("click", () => this._openMetaModal("guide"));
    this.dom.btnFullscreen.addEventListener("click", () => this._toggleFullscreen());
    this.dom.btnCloseMeta.addEventListener("click", () => this._closeMetaModal());

    this.dom.metaModal.addEventListener("click", (e) => {
      if (e.target === this.dom.metaModal) this._closeMetaModal();
    });

    document.querySelectorAll(".meta-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        this.sound.playUiClick();
        this.activeMetaTab = tab.dataset.metaTab;
        this._syncMetaTabs();
        this._renderMetaModalBody();
      });
    });

    this.dom.btnRefreshRooms.addEventListener("click", () => this._fetchRooms());

    // Pause Overlay buttons
    this.dom.btnPauseResume.addEventListener("click", () => this._togglePause(false));
    this.dom.btnPauseSettings.addEventListener("click", () => this._openMetaModal("settings"));
    this.dom.btnPauseGuide.addEventListener("click", () => this._openMetaModal("guide"));
    this.dom.btnPauseRestart.addEventListener("click", () => {
      this._togglePause(false);
      this.resetMatch();
    });
    this.dom.btnPauseLobby.addEventListener("click", () => this.openLobby());

    // Chat & Quick Emotes
    this.dom.chatEmotes.innerHTML = QUICK_EMOTES.map(
      (em) => `<button type="button" class="emote-pill" data-emote="${em.text}">[${em.key}] ${em.text.split(" ")[0]}</button>`
    ).join("");
    this.dom.chatEmotes.addEventListener("click", (e) => {
      const btn = e.target.closest(".emote-pill");
      if (!btn) return;
      this._sendQuickEmote(btn.dataset.emote);
    });

    this.dom.btnChatSend.addEventListener("click", () => this._submitChatInput());
    if (this.dom.btnChatClose) {
      this.dom.btnChatClose.addEventListener("click", () => this._closeChat(false));
    }
    this.dom.chatInput.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.code === "Enter" || e.code === "NumpadEnter" || e.key === "Enter") {
        e.preventDefault();
        this._submitChatInput();
      } else if (e.code === "Escape" || e.key === "Escape") {
        e.preventDefault();
        this._closeChat(false);
      }
    });

    // Event delegation inside Meta Modal Body
    this.dom.metaModalBody.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;

      if (action === "save-nickname") {
        const inp = document.getElementById("meta-nickname-input");
        const saved = this.meta.setNickname(inp ? inp.value : "Player 1");
        this.dom.inputPlayerName.value = saved;
        if (this.player && !this.isOnline) {
          this.player.name = saved;
          this._updateScoreboard();
        }
        if (this.auth.isLoggedIn()) {
          this.auth.saveProfile(this.meta.profile, true);
        }
        this._renderLobbyTopbar();
        this._showToast({ icon: "✅", title: "Đã lưu tên", desc: `Tên hiển thị: ${saved}` });
        this._renderMetaModalBody();
      } else if (action === "open-auth-login") {
        this._closeMetaModal();
        this._openAuthModal("login");
      } else if (action === "open-auth-register") {
        this._closeMetaModal();
        this._openAuthModal("register");
      } else if (action === "auth-logout") {
        this._handleLogout();
      } else if (action === "refresh-leaderboard") {
        this._renderMetaModalBody();
      } else if (action === "reset-profile") {
        if (confirm("Đặt lại toàn bộ cấp độ, Xu, lịch sử trận và vật phẩm đã mua?")) {
          this.meta.resetProfile();
          this.dom.inputPlayerName.value = this.meta.profile.nickname;
          if (this.auth.isLoggedIn()) {
            this.auth.saveProfile(this.meta.profile, true);
          }
          this._applyCosmetics();
          this._renderLobbyTopbar();
          this._renderMetaModalBody();
        }
      } else if (action === "claim-daily") {
        const res = this.meta.claimDailyQuest(btn.dataset.id);
        if (res.ok) {
          this.sound.playUnlock();
          if (this.auth.isLoggedIn()) {
            this.auth.saveProfile(this.meta.profile, true);
          }
        }
        this._renderLobbyTopbar();
        this._renderMetaModalBody();
      } else if (action === "shop-filter") {
        this.activeShopFilter = btn.dataset.filter || "all";
        this._renderMetaModalBody();
      } else if (action === "buy-or-equip") {
        const id = btn.dataset.id;
        const owned = this.meta.profile.ownedItems.includes(id);
        const res = owned ? this.meta.equipItem(id) : this.meta.buyItem(id);
        if (res.ok) {
          this.sound.playUnlock();
          if (this.auth.isLoggedIn()) {
            this.auth.saveProfile(this.meta.profile, true);
          }
          this._applyCosmetics();
          this._renderLobbyTopbar();
          this._renderMetaModalBody();
        } else {
          this._showToast({ icon: "⚠️", title: "Không thể mua", desc: res.message });
        }
      } else if (action === "toggle-fullscreen") {
        this._toggleFullscreen();
      }
    });

    this.dom.metaModalBody.addEventListener("input", (e) => {
      const el = e.target;
      if (!el.dataset.setting) return;
      const key = el.dataset.setting;
      if (key === "volume") {
        const v = parseFloat(el.value);
        this.meta.updateSettings({ volume: v });
        const lbl = document.getElementById("lbl-setting-vol");
        if (lbl) lbl.textContent = `${Math.round(v * 100)}%`;
        this._applySettings();
      } else if (key === "mouseSensitivity") {
        const v = parseFloat(el.value);
        this.meta.updateSettings({ mouseSensitivity: v });
        const lbl = document.getElementById("lbl-setting-sens");
        if (lbl) lbl.textContent = `${v.toFixed(2)}x`;
      }
    });

    this.dom.metaModalBody.addEventListener("change", (e) => {
      const el = e.target;
      if (!el.dataset.setting) return;
      const key = el.dataset.setting;
      if (key === "muted" || key === "invertY" || key === "showPerfHud" || key === "showControlsBar") {
        this.meta.updateSettings({ [key]: !!el.checked });
        this._applySettings();
      } else if (key === "graphicsQuality") {
        this.meta.updateSettings({ graphicsQuality: el.value });
        this._applySettings();
      }
    });
  }

  _renderLobbyTopbar() {
    const p = this.meta.profile;
    const lv = this.meta.getLevelInfo();
    const eq = this.meta.getEquippedItems();

    this.dom.chipNickname.textContent = p.nickname;
    this.dom.chipTitle.textContent = eq.title.preview;
    this.dom.chipRank.textContent = `${lv.rank.badge} ${lv.rank.name} · Lv.${lv.level}`;
    this.dom.chipXpFill.style.width = `${lv.progressPct}%`;
    this.dom.chipXpText.textContent = `${lv.currentXp}/${lv.nextLevelXp} XP`;
    this.dom.chipCoins.textContent = String(p.coins);

    this.dom.profileChip.classList.remove("banner-sky", "banner-sunset", "banner-gold", "banner-emerald");
    this.dom.profileChip.classList.add(eq.banner.bannerClass || "banner-sky");

    if (this.constants && this.constants.palette?.avatars?.[this.selectedPresetIdx]) {
      this.dom.chipAvatarDot.style.background = this.constants.palette.avatars[this.selectedPresetIdx].shirt;
    }

    const unclaimed = this.meta.getUnclaimedDailyCount();
    this.dom.badgeDailyCount.textContent = String(unclaimed);
    this.dom.badgeDailyCount.classList.toggle("hidden", unclaimed <= 0);

    const loggedIn = this.auth.isLoggedIn();
    if (this.dom.chipAuthBadge) {
      this.dom.chipAuthBadge.textContent = loggedIn ? `☁️ @${this.auth.user.username}` : "KHÁCH";
      this.dom.chipAuthBadge.classList.toggle("cloud", loggedIn);
    }
    if (this.dom.btnOpenAuth) {
      this.dom.btnOpenAuth.textContent = loggedIn ? `☁️ @${this.auth.user.username}` : "🔑 Đăng Nhập";
      this.dom.btnOpenAuth.classList.toggle("logged-in", loggedIn);
    }
  }

  _syncMetaTabs() {
    document.querySelectorAll(".meta-tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.metaTab === this.activeMetaTab);
    });
  }

  _openMetaModal(tab = "profile") {
    this.sound.playUiClick();
    this.activeMetaTab = tab;
    this._syncMetaTabs();
    this._renderMetaModalBody();
    this.dom.metaModal.classList.remove("hidden");
  }

  _closeMetaModal() {
    this.dom.metaModal.classList.add("hidden");
  }

  _renderMetaModalBody() {
    const tab = this.activeMetaTab;
    const p = this.meta.profile;
    const lv = this.meta.getLevelInfo();
    const eq = this.meta.getEquippedItems();
    const s = this.meta.settings;

    if (tab === "profile") {
      const kd = p.stats.deaths > 0 ? (p.stats.eliminations / p.stats.deaths).toFixed(2) : p.stats.eliminations.toFixed(2);
      const winRate = p.stats.matches > 0 ? Math.round((p.stats.wins / p.stats.matches) * 100) : 0;
      const historyHtml = p.matchHistory.length
        ? p.matchHistory
            .map((h) => {
              const dt = new Date(h.at);
              const timeStr = `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")} ${dt.getDate()}/${dt.getMonth() + 1}`;
              return `
                <div class="history-row">
                  <div>
                    <span class="history-badge ${h.won ? "win" : "lose"}">${h.won ? "THẮNG #1" : "THUA"}</span>
                    <strong style="margin-left:6px">${this._escapeHtml(h.mode)}</strong> · ${Number(h.eliminations) || 0} KO / ${Number(h.deaths) || 0} Thua · ${Number(h.headshots) || 0} HS
                  </div>
                  <div style="color:#475569;font-weight:700">+${Number(h.earnedCoins) || 0} Xu · +${Number(h.earnedXp) || 0} XP · ${this._escapeHtml(timeStr)}</div>
                </div>`;
            })
            .join("")
        : `<div class="rb-empty">Chưa có trận đấu nào. Hãy vào chơi một ván để ghi nhận thành tích!</div>`;

      const accountStrip = this.auth.isLoggedIn()
        ? `<div class="quest-card" style="background:#ecfdf5;border-color:#6ee7b7">
             <div>
               <div style="font-weight:900;color:#065f46">☁️ Đã đăng nhập: @${this._escapeHtml(this.auth.user.username)}</div>
               <div style="font-size:12px;color:#047857">Tiến độ, Xu và vật phẩm được tự động đồng bộ lên máy chủ.</div>
             </div>
             <button class="shop-btn" style="background:#fee2e2;color:#991b1b" data-action="auth-logout">Đăng Xuất</button>
           </div>`
        : `<div class="quest-card" style="background:#eff6ff;border-color:#93c5fd">
             <div>
               <div style="font-weight:900;color:#1e3a8a">Bạn đang chơi ở chế độ Khách (chỉ lưu trên trình duyệt)</div>
               <div style="font-size:12px;color:#1d4ed8">Đăng nhập hoặc Đăng ký để lưu hồ sơ lên máy chủ &amp; lên Bảng Xếp Hạng!</div>
             </div>
             <div style="display:flex;gap:6px">
               <button class="shop-btn equip" data-action="open-auth-login">Đăng Nhập</button>
               <button class="shop-btn buy" data-action="open-auth-register">Đăng Ký</button>
             </div>
           </div>`;

      this.dom.metaModalBody.innerHTML = `
        ${accountStrip}
        <div class="profile-banner-card ${eq.banner.bannerClass || "banner-sky"}">
          <div>
            <div style="font-size:12px;font-weight:800;opacity:0.9">${lv.rank.badge} ${lv.rank.name} · CẤP ${lv.level} (${lv.currentXp}/${lv.nextLevelXp} XP)</div>
            <div style="font-size:22px;font-weight:900;margin-top:2px">${this._escapeHtml(p.nickname)} <span style="font-size:13px;background:rgba(255,255,255,0.22);padding:2px 8px;border-radius:999px">${eq.title.preview}</span></div>
            <div class="profile-edit-row">
              <input id="meta-nickname-input" type="text" maxlength="16" value="${this._escapeHtml(p.nickname)}" />
              <button class="shop-btn equip" data-action="save-nickname">Lưu Tên</button>
            </div>
          </div>
          <div style="text-align:right">
            <div style="font-size:22px;font-weight:900;color:#ffca3a">🪙 ${p.coins} Xu</div>
            <button class="shop-btn" style="margin-top:8px;background:rgba(255,255,255,0.2);color:#fff" data-action="reset-profile">Đặt lại dữ liệu</button>
          </div>
        </div>
        <div class="stats-grid">
          <div class="stat-tile"><div class="val">${p.stats.matches}</div><div class="lbl">Số Trận</div></div>
          <div class="stat-tile"><div class="val">${p.stats.wins} (${winRate}%)</div><div class="lbl">Chiến Thắng</div></div>
          <div class="stat-tile"><div class="val">${p.stats.eliminations}</div><div class="lbl">Tổng Hạ Gục</div></div>
          <div class="stat-tile"><div class="val">${kd}</div><div class="lbl">Tỉ lệ K/D</div></div>
          <div class="stat-tile"><div class="val">${p.stats.headshots}</div><div class="lbl">Headshot</div></div>
          <div class="stat-tile"><div class="val">${p.stats.powerThrows}</div><div class="lbl">Power Throw</div></div>
          <div class="stat-tile"><div class="val">${p.stats.bestStreak}</div><div class="lbl">Chuỗi Thắng Max</div></div>
          <div class="stat-tile"><div class="val">${p.unlockedAchievements.length}/${ACHIEVEMENTS.length}</div><div class="lbl">Thành Tựu</div></div>
        </div>
        <h3 class="meta-section-title">Lịch sử 15 trận gần nhất</h3>
        <div class="history-list">${historyHtml}</div>
      `;
    } else if (tab === "quests") {
      const questsHtml = DAILY_QUESTS.map((q) => {
        const prog = Number(p.daily.progress[q.id] || 0);
        const claimed = p.daily.claimed.includes(q.id);
        const ready = prog >= q.target && !claimed;
        const btnHtml = claimed
          ? `<button class="claim-btn done" disabled>Đã nhận</button>`
          : ready
          ? `<button class="claim-btn ready" data-action="claim-daily" data-id="${q.id}">Nhận +${q.rewardCoins} Xu</button>`
          : `<span style="font-weight:800;color:#475569">${prog}/${q.target}</span>`;
        return `
          <div class="quest-card">
            <div>
              <div style="font-weight:900">${q.icon} ${q.name}</div>
              <div style="font-size:12px;color:#475569">${q.desc} · Thưởng: +${q.rewardCoins} Xu, +${q.rewardXp} XP</div>
            </div>
            <div>${btnHtml}</div>
          </div>`;
      }).join("");

      const achHtml = ACHIEVEMENTS.map((a) => {
        const unlocked = p.unlockedAchievements.includes(a.id);
        return `
          <div class="ach-card ${unlocked ? "unlocked" : ""}">
            <div>
              <div style="font-weight:900">${a.icon} ${a.name}</div>
              <div style="font-size:12px;color:#475569;margin-top:3px">${a.desc}</div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:800">
              <span>🪙 +${a.rewardCoins} Xu</span>
              <span style="color:${unlocked ? "#15803d" : "#64748b"}">${unlocked ? "✓ ĐÃ MỞ KHÓA" : "Chưa đạt"}</span>
            </div>
          </div>`;
      }).join("");

      this.dom.metaModalBody.innerHTML = `
        <h3 class="meta-section-title">Nhiệm vụ hàng ngày (Reset mỗi ngày)</h3>
        <div class="quest-list">${questsHtml}</div>
        <h3 class="meta-section-title">Thành tựu (${p.unlockedAchievements.length}/${ACHIEVEMENTS.length})</h3>
        <div class="ach-grid">${achHtml}</div>
      `;
    } else if (tab === "shop") {
      const filters = [
        { id: "all", label: "Tất cả" },
        { id: "title", label: "Danh hiệu" },
        { id: "crosshair", label: "Tâm ngắm" },
        { id: "banner", label: "Nền hồ sơ" },
        { id: "sky", label: "Bầu trời 3D" },
      ];
      const filterRow = filters
        .map((f) => `<button class="chip ${this.activeShopFilter === f.id ? "active" : ""}" data-action="shop-filter" data-filter="${f.id}">${f.label}</button>`)
        .join("");

      const items = SHOP_ITEMS.filter((it) => this.activeShopFilter === "all" || it.category === this.activeShopFilter);
      const itemsHtml = items
        .map((it) => {
          const owned = p.ownedItems.includes(it.id);
          const equipped = p.equipped[it.category] === it.id;
          let btnHtml = `<button class="shop-btn buy" data-action="buy-or-equip" data-id="${it.id}">Mua · 🪙 ${it.price}</button>`;
          if (equipped) btnHtml = `<button class="shop-btn equipped" disabled>✓ Đang dùng</button>`;
          else if (owned) btnHtml = `<button class="shop-btn equip" data-action="buy-or-equip" data-id="${it.id}">Trang bị</button>`;

          return `
            <div class="shop-card ${equipped ? "equipped" : ""}">
              <div class="shop-top">
                <div class="shop-preview">${it.preview.split(" ")[0]}</div>
                <div>
                  <div style="font-weight:900;font-size:13.5px">${it.name}</div>
                  <div style="font-size:11.5px;color:#475569">${it.desc}</div>
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase">${it.category}</span>
                ${btnHtml}
              </div>
            </div>`;
        })
        .join("");

      this.dom.metaModalBody.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div class="chip-row" style="flex:1">${filterRow}</div>
          <div style="font-weight:900;color:#b45309;font-size:15px">🪙 ${p.coins} Xu</div>
        </div>
        <div class="shop-grid">${itemsHtml}</div>
      `;
    } else if (tab === "leaderboard") {
      this._renderLeaderboardTab();
    } else if (tab === "settings") {
      this.dom.metaModalBody.innerHTML = `
        <div class="settings-list">
          <div class="setting-row">
            <span>Âm lượng tổng: <strong id="lbl-setting-vol">${Math.round(s.volume * 100)}%</strong></span>
            <input type="range" min="0" max="1" step="0.05" value="${s.volume}" data-setting="volume" />
          </div>
          <div class="setting-row">
            <span>Tắt toàn bộ âm thanh (Mute)</span>
            <input type="checkbox" ${s.muted ? "checked" : ""} data-setting="muted" />
          </div>
          <div class="setting-row">
            <span>Độ nhạy chuột: <strong id="lbl-setting-sens">${Number(s.mouseSensitivity).toFixed(2)}x</strong></span>
            <input type="range" min="0.4" max="2.5" step="0.05" value="${s.mouseSensitivity}" data-setting="mouseSensitivity" />
          </div>
          <div class="setting-row">
            <span>Đảo ngược trục Y chuột (Invert Y)</span>
            <input type="checkbox" ${s.invertY ? "checked" : ""} data-setting="invertY" />
          </div>
          <div class="setting-row">
            <span>Chất lượng đồ họa 3D</span>
            <select data-setting="graphicsQuality">
              <option value="low" ${s.graphicsQuality === "low" ? "selected" : ""}>Thấp (Tắt đổ bóng, mượt nhất)</option>
              <option value="medium" ${s.graphicsQuality === "medium" ? "selected" : ""}>Trung bình (Cân bằng)</option>
              <option value="high" ${s.graphicsQuality === "high" ? "selected" : ""}>Cao (Nét + Đổ bóng đẹp)</option>
            </select>
          </div>
          <div class="setting-row">
            <span>Hiển thị bảng FPS / Ping trong trận</span>
            <input type="checkbox" ${s.showPerfHud ? "checked" : ""} data-setting="showPerfHud" />
          </div>
          <div class="setting-row">
            <span>Hiển thị thanh gợi ý phím dưới đáy</span>
            <input type="checkbox" ${s.showControlsBar ? "checked" : ""} data-setting="showControlsBar" />
          </div>
          <div class="setting-row">
            <span>Chế độ Toàn màn hình (F11)</span>
            <button class="shop-btn equip" data-action="toggle-fullscreen">Bật / Tắt Fullscreen</button>
          </div>
        </div>
      `;
    } else if (tab === "guide") {
      this.dom.metaModalBody.innerHTML = `
        <h3 class="meta-section-title">Điều khiển &amp; Phím tắt tiện ích</h3>
        <div class="guide-grid">
          <div class="guide-item"><kbd>W A S D</kbd> Di chuyển nhân vật</div>
          <div class="guide-item"><kbd>Space</kbd> Nhảy qua vật cản</div>
          <div class="guide-item"><kbd>C / Ctrl</kbd> Cúi nấp sau thùng gỗ</div>
          <div class="guide-item"><kbd>Q / E</kbd> Nghiêng người Peek trái/phải</div>
          <div class="guide-item"><kbd>V</kbd> Đổi góc nhìn vai trái / phải</div>
          <div class="guide-item"><kbd>F</kbd> Kỹ năng Nhân vật (Lá Chắn / Dấu Ấn Tele / Scope AWP)</div>
          <div class="guide-item"><kbd>Shift / G</kbd> Cường hóa đòn đánh (Mọi nhân vật: +1 ST, ném nhanh, sóng xung kích)</div>
          <div class="guide-item"><kbd>Giữ LMB</kbd> Gồng lực &amp; ném đá (RMB hủy / Scope)</div>
          <div class="guide-item"><kbd>T / Enter</kbd> Mở khung Chat (Enter gửi, Esc / ✕ / Click màn hình để đóng)</div>
          <div class="guide-item"><kbd>1 2 3 4</kbd> Gửi nhanh Quick Emote</div>
          <div class="guide-item"><kbd>P / ESC</kbd> Mở Menu Tạm Dừng</div>
          <div class="guide-item"><kbd>F11</kbd> Bật/Tắt Toàn màn hình</div>
          <div class="guide-item"><kbd>R</kbd> Chơi lại ván mới nhanh</div>
          <div class="guide-item"><kbd>F1</kbd> Mở Art &amp; Animation Inspector</div>
        </div>
      `;
    }
  }

  _applySettings() {
    const s = this.meta.settings;
    this.sound.setVolume(s.volume);
    this.sound.setMuted(s.muted);

    if (this.renderer) {
      const dpr = window.devicePixelRatio || 1;
      if (s.graphicsQuality === "low") {
        this.renderer.setPixelRatio(1);
        this.renderer.shadowMap.enabled = false;
      } else if (s.graphicsQuality === "medium") {
        this.renderer.setPixelRatio(Math.min(dpr, 1.25));
        this.renderer.shadowMap.enabled = true;
      } else {
        this.renderer.setPixelRatio(Math.min(dpr, 2));
        this.renderer.shadowMap.enabled = true;
      }
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.dom.perfHud) {
      this.dom.perfHud.classList.toggle("hidden", !s.showPerfHud);
    }
    if (this.dom.controlsBar) {
      this.dom.controlsBar.classList.toggle("hidden", !s.showControlsBar);
    }
  }

  _applyCosmetics() {
    const eq = this.meta.getEquippedItems();
    if (this.dom.crosshair) {
      this.dom.crosshair.className = "";
      if (eq.crosshair.styleClass) this.dom.crosshair.classList.add(eq.crosshair.styleClass);
      if (eq.crosshair.colorClass) this.dom.crosshair.classList.add(eq.crosshair.colorClass);
    }

    const sky = eq.sky;
    if (this.arena && sky) {
      this.arena.setSkyTheme(sky.skyTop, sky.skyHorizon);
      if (this.scene?.fog) this.scene.fog.color.set(sky.fogColor);
      if (this.hemiLight) {
        this.hemiLight.color.set(sky.hemiSky);
        this.hemiLight.groundColor.set(sky.hemiGround);
        this.hemiLight.intensity = sky.hemiIntensity;
      }
      if (this.sunLight) {
        this.sunLight.color.set(sky.sunColor);
        this.sunLight.intensity = sky.sunIntensity;
      }
    }
  }

  async _fetchRooms() {
    if (!this.dom.roomList) return;
    try {
      const res = await fetch("/api/rooms");
      if (!res.ok) return;
      const rooms = await res.json();
      if (!Array.isArray(rooms) || rooms.length === 0) {
        this.dom.roomList.innerHTML = `<div class="rb-empty">Chưa có phòng nào đang mở. Hãy tạo phòng mới!</div>`;
        return;
      }
      this.dom.roomList.innerHTML = rooms
        .map(
          (r) => `
          <div class="room-item">
            <span>Phòng <strong>${this._escapeHtml(r.code)}</strong> · ${Number(r.players) || 0}/${Number(r.maxPlayers) || 4} người ${r.host ? `(Host: ${this._escapeHtml(r.host)})` : ""}</span>
            <button type="button" class="room-join-btn" data-room="${this._escapeHtml(r.code)}">Vào</button>
          </div>`
        )
        .join("");

      this.dom.roomList.querySelectorAll(".room-join-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.dom.inputRoomCode.value = btn.dataset.room;
          this.startOnlineMatch();
        });
      });
    } catch (_) {
      this.dom.roomList.innerHTML = `<div class="rb-empty">Không tải được danh sách phòng (chế độ Offline).</div>`;
    }
  }

  _togglePause(forceState = null) {
    if (this.mode !== "playing") return;
    this.isPaused = forceState !== null ? !!forceState : !this.isPaused;
    this.dom.pauseOverlay.classList.toggle("hidden", !this.isPaused);
    if (this.isPaused) {
      this.keys.clear();
      this._cancelPlayerCharge();
      this._exitLocalScope(false);
      if (document.pointerLockElement) document.exitPointerLock();
      this.dom.pointerPrompt.classList.add("hidden");
    } else {
      this.requestPointerLock();
    }
  }

  _openChat() {
    if (this.mode !== "playing") return;
    this.chatOpen = true;
    this.keys.clear();
    this._exitLocalScope(false);
    if (document.pointerLockElement) document.exitPointerLock();
    this.dom.pointerPrompt.classList.add("hidden");
    this.dom.chatInputRow.classList.remove("hidden");
    this.dom.chatInput.focus();
  }

  _closeChat(reLockPointer = false) {
    this.chatOpen = false;
    this.keys.clear();
    if (this.dom.chatInputRow) this.dom.chatInputRow.classList.add("hidden");
    if (this.dom.chatInput) this.dom.chatInput.blur();
    if (reLockPointer) {
      this.requestPointerLock();
    } else {
      const modalOpen =
        !this.dom.metaModal.classList.contains("hidden") ||
        !this.dom.authModal.classList.contains("hidden");
      const showPrompt =
        this.mode === "playing" &&
        this.cameraMode === "tps" &&
        !this.pointerLocked &&
        !this.isPaused &&
        !modalOpen;
      if (this.dom.pointerPrompt) this.dom.pointerPrompt.classList.toggle("hidden", !showPrompt);
    }
  }

  _submitChatInput() {
    const text = (this.dom.chatInput.value || "").trim().slice(0, 120);
    this.dom.chatInput.value = "";
    this._closeChat(false);
    if (!text) return;
    if (this.isOnline) {
      this.net.sendChat(text, false);
    } else {
      this._appendChatMessage(this.meta.profile.nickname || "Bạn", text, false);
    }
  }

  _sendQuickEmote(text) {
    const now = performance.now();
    if (now - this.lastEmoteAt < 1200) return;
    this.lastEmoteAt = now;
    if (this.isOnline) {
      this.net.sendChat(text, true);
    } else {
      this._appendChatMessage(this.meta.profile.nickname || "Bạn", text, true);
      if (this.bots.length > 0 && Math.random() < 0.45) {
        const bot = this.bots[Math.floor(Math.random() * this.bots.length)];
        const replies = ["👍 Chiến tiếp nào!", "🪨 Coi chừng viên đá nhé!", "🔥 Hay lắm!"];
        setTimeout(() => {
          if (this.mode === "playing" && !this.isOnline) {
            this._appendChatMessage(bot.char.name, replies[Math.floor(Math.random() * replies.length)], true);
          }
        }, 600);
      }
    }
  }

  _clearChat() {
    if (this.dom.chatMessages) this.dom.chatMessages.innerHTML = "";
  }

  _appendChatMessage(sender, text, isEmote = false) {
    if (!this.dom.chatMessages) return;
    const div = document.createElement("div");
    div.className = "chat-msg" + (isEmote ? " emote" : "");
    const nameSpan = document.createElement("span");
    nameSpan.className = "chat-sender";
    nameSpan.textContent = `${sender}:`;
    div.appendChild(nameSpan);
    div.appendChild(document.createTextNode(text));
    this.dom.chatMessages.appendChild(div);
    while (this.dom.chatMessages.children.length > 18) {
      this.dom.chatMessages.firstChild.remove();
    }
    this.dom.chatMessages.scrollTop = this.dom.chatMessages.scrollHeight;
  }

  _showToast({ icon = "✨", title = "", desc = "" }) {
    if (!this.dom.toastLayer) return;
    const el = document.createElement("div");
    el.className = "toast-item";
    el.innerHTML = `
      <div class="toast-icon">${this._escapeHtml(icon)}</div>
      <div>
        <div class="toast-title">${this._escapeHtml(title)}</div>
        <div class="toast-desc">${this._escapeHtml(desc)}</div>
      </div>`;
    this.dom.toastLayer.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  _toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    } catch (_) {}
  }

  _startPingLoop() {
    this._stopPingLoop();
    this.pingMs = null;
    this.net.sendPing(performance.now());
    this.pingIntervalId = setInterval(() => {
      if (this.isOnline && this.net.connected) {
        this.net.sendPing(performance.now());
      }
    }, 2500);
  }

  _stopPingLoop() {
    if (this.pingIntervalId) {
      clearInterval(this.pingIntervalId);
      this.pingIntervalId = null;
    }
    this.pingMs = null;
  }

  /* ================= AUTH (LOGIN / REGISTER / CLOUD SYNC / LEADERBOARD) ================= */

  _initAuthUI() {
    this.dom.btnOpenAuth.addEventListener("click", () => {
      if (this.auth.isLoggedIn()) {
        this._openMetaModal("profile");
      } else {
        this._openAuthModal("login");
      }
    });

    this.dom.btnCloseAuth.addEventListener("click", () => this._closeAuthModal());
    this.dom.btnContinueGuest.addEventListener("click", () => this._closeAuthModal());
    this.dom.authModal.addEventListener("click", (e) => {
      if (e.target === this.dom.authModal) this._closeAuthModal();
    });

    this.dom.authTabLogin.addEventListener("click", () => this._setAuthTab("login"));
    this.dom.authTabRegister.addEventListener("click", () => this._setAuthTab("register"));

    document.querySelectorAll("[data-toggle-pwd]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const inp = document.getElementById(btn.dataset.togglePwd);
        if (!inp) return;
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        btn.textContent = show ? "🙈" : "👁️";
      });
    });

    this.dom.formLogin.addEventListener("submit", async (e) => {
      e.preventDefault();
      this._setAuthError("login", "");
      const username = (this.dom.loginUsername.value || "").trim();
      const password = this.dom.loginPassword.value || "";

      this.dom.btnSubmitLogin.disabled = true;
      this.dom.btnSubmitLogin.textContent = "ĐANG ĐĂNG NHẬP...";
      try {
        const res = await this.auth.login({ username, password });
        this._onAuthenticated(res, false);
        this._closeAuthModal();
      } catch (err) {
        this._setAuthError("login", err.message || "Đăng nhập thất bại.");
      } finally {
        this.dom.btnSubmitLogin.disabled = false;
        this.dom.btnSubmitLogin.textContent = "ĐĂNG NHẬP";
      }
    });

    this.dom.formRegister.addEventListener("submit", async (e) => {
      e.preventDefault();
      this._setAuthError("register", "");
      const username = (this.dom.regUsername.value || "").trim();
      const nickname = (this.dom.regNickname.value || "").trim();
      const password = this.dom.regPassword.value || "";
      const confirmPwd = this.dom.regPasswordConfirm.value || "";

      if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
        this._setAuthError("register", "Tên đăng nhập phải dài 3-20 ký tự (chữ, số, dấu _).");
        return;
      }
      if (password.length < 6) {
        this._setAuthError("register", "Mật khẩu phải có tối thiểu 6 ký tự.");
        return;
      }
      if (password !== confirmPwd) {
        this._setAuthError("register", "Mật khẩu nhập lại không khớp.");
        return;
      }

      const guestProfile = this.dom.regKeepGuest.checked ? this.meta.exportProfileClone() : null;
      this.dom.btnSubmitRegister.disabled = true;
      this.dom.btnSubmitRegister.textContent = "ĐANG TẠO TÀI KHOẢN...";
      try {
        const res = await this.auth.register({ username, password, nickname, guestProfile });
        this._onAuthenticated(res, true);
        this._closeAuthModal();
      } catch (err) {
        this._setAuthError("register", err.message || "Đăng ký thất bại.");
      } finally {
        this.dom.btnSubmitRegister.disabled = false;
        this.dom.btnSubmitRegister.textContent = "TẠO TÀI KHOẢN";
      }
    });
  }

  _openAuthModal(tab = "login") {
    this.sound.playUiClick();
    this._setAuthTab(tab);
    this._setAuthError("login", "");
    this._setAuthError("register", "");
    this.dom.authModal.classList.remove("hidden");
  }

  _closeAuthModal() {
    this.dom.authModal.classList.add("hidden");
  }

  _setAuthTab(tab) {
    const isReg = tab === "register";
    this.dom.authTabLogin.classList.toggle("active", !isReg);
    this.dom.authTabRegister.classList.toggle("active", isReg);
    this.dom.formLogin.classList.toggle("hidden", isReg);
    this.dom.formRegister.classList.toggle("hidden", !isReg);
    this.dom.authHeading.textContent = isReg ? "ĐĂNG KÝ TÀI KHOẢN MỚI" : "ĐĂNG NHẬP HIDE & THROW";
  }

  _setAuthError(which, msg) {
    const el = which === "register" ? this.dom.authErrorRegister : this.dom.authErrorLogin;
    if (!el) return;
    el.textContent = msg || "";
    el.classList.toggle("hidden", !msg);
  }

  _onAuthenticated(res, isNewAccount) {
    if (!res || !res.user) return;
    this.meta.applyAccountProfile(res.user.username, res.profile);
    this.dom.inputPlayerName.value = this.meta.profile.nickname;
    if (this.player && !this.isOnline) {
      this.player.name = this.meta.profile.nickname;
      this._updateScoreboard();
    }
    this._applyCosmetics();
    this._renderLobbyTopbar();
    this.sound.playUnlock();
    this._showToast({
      icon: isNewAccount ? "🎉" : "☁️",
      title: isNewAccount ? `Chào mừng @${res.user.username}!` : `Đã đăng nhập @${res.user.username}`,
      desc: "Hồ sơ & vật phẩm đã được đồng bộ với máy chủ.",
    });
  }

  async _restoreAuthSession() {
    const session = await this.auth.restoreSession();
    if (session && session.user) {
      this.meta.applyAccountProfile(session.user.username, session.profile);
      this.dom.inputPlayerName.value = this.meta.profile.nickname;
      if (this.player && !this.isOnline) {
        this.player.name = this.meta.profile.nickname;
        this._updateScoreboard();
      }
    }
  }

  async _handleLogout() {
    await this.auth.logout();
    this.meta.switchToGuest();
    this.dom.inputPlayerName.value = this.meta.profile.nickname;
    if (this.player && !this.isOnline) {
      this.player.name = this.meta.profile.nickname;
      this._updateScoreboard();
    }
    this._applyCosmetics();
    this._renderLobbyTopbar();
    this._renderMetaModalBody();
    this._showToast({ icon: "👋", title: "Đã đăng xuất", desc: "Đã chuyển về hồ sơ Khách." });
  }

  _computeLevelFromXp(rawXp) {
    let xp = Math.max(0, Number(rawXp) || 0);
    let level = 1;
    let need = 100;
    while (xp >= need) {
      xp -= need;
      level += 1;
      need = 100 + (level - 1) * 40;
    }
    let rank = RANKS[0];
    for (const r of RANKS) {
      if (level >= r.minLevel) rank = r;
    }
    return { level, rank };
  }

  async _renderLeaderboardTab() {
    this.dom.metaModalBody.innerHTML = `<div class="rb-empty">Đang tải bảng xếp hạng...</div>`;
    try {
      const board = await this.auth.fetchLeaderboard();
      if (!Array.isArray(board) || board.length === 0) {
        this.dom.metaModalBody.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h3 class="meta-section-title">Bảng Xếp Hạng Tài Khoản (Top 10)</h3>
            <button class="rb-refresh-btn" data-action="refresh-leaderboard">↻ Làm mới</button>
          </div>
          <div class="rb-empty">Chưa có tài khoản nào trên bảng xếp hạng. Hãy đăng ký ngay để lên Top!</div>
        `;
        return;
      }

      const myUsername = this.auth.isLoggedIn() ? this.auth.user.username.toLowerCase() : "";
      const rowsHtml = board
        .map((row, idx) => {
          const info = this._computeLevelFromXp(row.xp);
          const titleItem = this.meta.getItem(row.titleId) || this.meta.getItem("title_rookie");
          const isMe = myUsername && row.username.toLowerCase() === myUsername;
          const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;
          return `
            <div class="lb-row ${isMe ? "lb-me" : ""}">
              <div class="lb-left">
                <div class="lb-rank">${medal}</div>
                <div>
                  <div style="font-weight:900">${this._escapeHtml(row.nickname)} <span style="font-size:11px;color:#64748b">@${this._escapeHtml(row.username)}</span></div>
                  <div style="font-size:11.5px;color:#475569">${info.rank.badge} ${info.rank.name} · Lv.${info.level} · ${titleItem.preview}</div>
                </div>
              </div>
              <div style="text-align:right;font-weight:800;font-size:12px">
                <div style="color:#b45309">${Number(row.xp) || 0} XP</div>
                <div style="color:#475569">${Number(row.wins) || 0} Thắng · ${Number(row.eliminations) || 0} KO</div>
              </div>
            </div>`;
        })
        .join("");

      this.dom.metaModalBody.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h3 class="meta-section-title">Bảng Xếp Hạng Tài Khoản (Top 10)</h3>
          <button class="rb-refresh-btn" data-action="refresh-leaderboard">↻ Làm mới</button>
        </div>
        <div class="lb-list">${rowsHtml}</div>
      `;
    } catch (err) {
      this.dom.metaModalBody.innerHTML = `<div class="rb-empty">Không tải được bảng xếp hạng: ${this._escapeHtml(err.message)}</div>`;
    }
  }

  /* ================= HERO ACTIVE SKILLS (SHIELD / TELEPORT MARK / AWP SCOPE) ================= */

  _triggerLocalSkill() {
    if (this.mode !== "playing" || !this.player || !this.player.alive) return;
    if (this.player.skillCooldown > 0) return;

    const hero = getHeroById(this.player.heroId);

    if (hero.id === "aegis") {
      if (this.player.shieldTimer > 0) return;
      this.player.shieldTimer = hero.durationSec;
      this.player.skillMaxCooldown = hero.cooldownSec;
      this.player.skillCooldown = hero.cooldownSec;
      this.sound.playShieldActivate();
      this._spawnCombatPopup("LÁ CHẮN NĂNG LƯỢNG!", false);
      if (this.isOnline) {
        this.net.sendSkill({ action: "shield" });
      }
      return;
    }

    if (hero.id === "blink") {
      if (!this.player.markPos) {
        const pos = this.player.position.clone();
        this.player.markPos = pos;
        this.player.markTimer = hero.durationSec;
        this._setBeaconMesh(this.player.id, pos);
        this.sound.playMarkPlace();
        this._spawnCombatPopup("ĐÃ ĐẶT DẤU ẤN!", false);
        if (this.isOnline) {
          this.net.sendSkill({ action: "mark_place", pos: [pos.x, pos.y, pos.z] });
        }
      } else {
        const fromPos = this.player.position.clone().add(new THREE.Vector3(0, 0.8, 0));
        const dest = this.player.markPos.clone();
        this.rockSystem.spawnBurst(fromPos, "#A855F7", 14, 5.0);
        this.rockSystem.spawnBurst(dest.clone().add(new THREE.Vector3(0, 0.8, 0)), "#A855F7", 16, 5.4);
        this.player.position.copy(dest);
        this.player.velocity.set(0, 0, 0);
        this.player.markPos = null;
        this.player.markTimer = 0;
        this.player.skillMaxCooldown = hero.cooldownSec;
        this.player.skillCooldown = hero.cooldownSec;
        this._clearBeaconMesh(this.player.id);
        this.sound.playTeleport();
        this.cameraShake = 0.16;
        this._spawnCombatPopup("DỊCH CHUYỂN!", false);
        if (this.isOnline) {
          this.net.sendSkill({ action: "teleport" });
        }
      }
      return;
    }

    if (hero.id === "hawkeye") {
      if (!this.player.scopeActive) {
        this.player.scopeActive = true;
        this.player.scopeTimer = hero.durationSec;
        this.sound.playScopeToggle(true);
        if (this.isOnline) {
          this.net.sendSkill({ action: "scope", active: true });
        }
      } else {
        this._exitLocalScope(false);
      }
    }
  }

  _exitLocalScope(firedShot = false) {
    if (!this.player) return;
    if (this.dom.awpScopeOverlay) this.dom.awpScopeOverlay.classList.add("hidden");
    this.player.root.visible = true;
    if (!this.player.scopeActive) return;

    this.player.scopeActive = false;
    this.player.scopeTimer = 0;
    const hero = getHeroById("hawkeye");
    const cd = firedShot ? hero.cooldownSec : hero.cancelCooldownSec;
    this.player.skillMaxCooldown = cd;
    this.player.skillCooldown = cd;
    if (!firedShot) this.sound.playScopeToggle(false);
    if (this.isOnline) {
      this.net.sendSkill({ action: "scope", active: false });
    }
  }

  _triggerLocalEmpower() {
    if (this.mode !== "playing" || !this.player || !this.player.alive) return;
    if (this.player.empowerCooldown > 0 || this.player.empowerTimer > 0) return;

    this.player.empowerTimer = EMPOWER_CONFIG.durationSec;
    this.player._empowerActiveFlag = true;
    this.sound.playEmpowerActivate();
    this._spawnCombatPopup("🔥 CƯỜNG HÓA ĐÒN ĐÁNH!", true);
    if (this.isOnline) {
      this.net.sendSkill({ action: "empower" });
    }
  }

  _handleBotSkillAction(botChar, action) {
    if (!botChar || !botChar.alive) return;
    const hero = getHeroById(botChar.heroId);

    if (action === "empower" && botChar.empowerCooldown <= 0 && botChar.empowerTimer <= 0) {
      botChar.empowerTimer = EMPOWER_CONFIG.durationSec;
      if (this.player && botChar.position.distanceTo(this.player.position) < 20) {
        this.sound.playEmpowerActivate();
      }
      return;
    }
    if (action === "empower_consumed") {
      botChar.empowerTimer = 0;
      botChar.empowerMaxCooldown = EMPOWER_CONFIG.cooldownSec;
      botChar.empowerCooldown = EMPOWER_CONFIG.cooldownSec;
      return;
    }

    if (action === "shield" && botChar.skillCooldown <= 0 && botChar.shieldTimer <= 0) {
      botChar.shieldTimer = hero.durationSec;
      botChar.skillMaxCooldown = hero.cooldownSec;
      botChar.skillCooldown = hero.cooldownSec;
      if (this.player && botChar.position.distanceTo(this.player.position) < 20) {
        this.sound.playShieldActivate();
      }
    } else if (action === "mark_place" && !botChar.markPos && botChar.skillCooldown <= 0) {
      const pos = botChar.position.clone();
      botChar.markPos = pos;
      botChar.markTimer = hero.durationSec;
      this._setBeaconMesh(botChar.id, pos);
    } else if (action === "teleport" && botChar.markPos) {
      this.rockSystem.spawnBurst(botChar.position.clone().add(new THREE.Vector3(0, 0.8, 0)), "#A855F7", 12, 4.8);
      botChar.position.copy(botChar.markPos);
      botChar.velocity.set(0, 0, 0);
      this.rockSystem.spawnBurst(botChar.position.clone().add(new THREE.Vector3(0, 0.8, 0)), "#A855F7", 14, 5.2);
      botChar.markPos = null;
      botChar.markTimer = 0;
      botChar.skillMaxCooldown = hero.cooldownSec;
      botChar.skillCooldown = hero.cooldownSec;
      this._clearBeaconMesh(botChar.id);
      if (this.player && botChar.position.distanceTo(this.player.position) < 20) {
        this.sound.playTeleport();
      }
    } else if (action === "scope_enter" && !botChar.scopeActive && botChar.skillCooldown <= 0) {
      botChar.scopeActive = true;
      botChar.scopeTimer = hero.durationSec;
    } else if (action === "scope_exit_fired") {
      botChar.scopeActive = false;
      botChar.scopeTimer = 0;
      botChar.skillMaxCooldown = hero.cooldownSec;
      botChar.skillCooldown = hero.cooldownSec;
    }
  }

  _setBeaconMesh(charId, pos) {
    this._clearBeaconMesh(charId);
    const grp = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.58, 24),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    grp.add(ring);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 0.85, roughness: 0.25 })
    );
    crystal.position.y = 0.8;
    grp.add(crystal);

    grp.position.set(pos.x, pos.y, pos.z);
    this.scene.add(grp);
    this.beaconMeshes.set(charId, grp);
  }

  _clearBeaconMesh(charId) {
    const grp = this.beaconMeshes.get(charId);
    if (!grp) return;
    this.scene.remove(grp);
    grp.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    this.beaconMeshes.delete(charId);
  }

  _clearAllBeacons() {
    for (const id of Array.from(this.beaconMeshes.keys())) {
      this._clearBeaconMesh(id);
    }
  }

  _updateSkillHud() {
    if (!this.dom.skillPanel || !this.player) return;
    const hero = getHeroById(this.player.heroId);
    this.dom.skillIcon.textContent = hero.icon;
    this.dom.skillName.textContent = hero.skillName;

    let stateClass = "skill-ready";
    let statusText = "SẴN SÀNG";
    let pct = 100;

    if (this.player.shieldTimer > 0) {
      stateClass = "skill-active";
      statusText = `ĐANG BẬT ${this.player.shieldTimer.toFixed(1)}s`;
      pct = (this.player.shieldTimer / hero.durationSec) * 100;
    } else if (this.player.markPos && this.player.markTimer > 0) {
      stateClass = "skill-active";
      statusText = `TELE! ${this.player.markTimer.toFixed(1)}s`;
      pct = (this.player.markTimer / hero.durationSec) * 100;
    } else if (this.player.scopeActive && this.player.scopeTimer > 0) {
      stateClass = "skill-active";
      statusText = `SCOPE ${this.player.scopeTimer.toFixed(1)}s`;
      pct = (this.player.scopeTimer / hero.durationSec) * 100;
    } else if (this.player.skillCooldown > 0) {
      stateClass = "skill-cooldown";
      statusText = `HỒI CHIÊU ${this.player.skillCooldown.toFixed(1)}s`;
      const maxCd = this.player.skillMaxCooldown || hero.cooldownSec;
      pct = Math.max(0, 100 - (this.player.skillCooldown / maxCd) * 100);
    }

    this.dom.skillPanel.className = stateClass;
    this.dom.skillStatusText.textContent = statusText;
    this.dom.skillBarFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;

    if (this.dom.empowerPanel) {
      let empClass = "skill-ready";
      let empText = "SẴN SÀNG";
      let empPct = 100;

      if (this.player.empowerTimer > 0) {
        empClass = "skill-active";
        empText = `CƯỜNG HÓA ${this.player.empowerTimer.toFixed(1)}s`;
        empPct = (this.player.empowerTimer / EMPOWER_CONFIG.durationSec) * 100;
      } else if (this.player.empowerCooldown > 0) {
        empClass = "skill-cooldown";
        empText = `HỒI CHIÊU ${this.player.empowerCooldown.toFixed(1)}s`;
        const empMaxCd = this.player.empowerMaxCooldown || EMPOWER_CONFIG.cooldownSec;
        empPct = Math.max(0, 100 - (this.player.empowerCooldown / empMaxCd) * 100);
      }

      this.dom.empowerPanel.className = empClass;
      this.dom.empowerStatusText.textContent = empText;
      this.dom.empowerBarFill.style.width = `${Math.max(0, Math.min(100, empPct))}%`;
    }
  }
}

const game = new HideAndThrowGame();
game.init().catch((err) => {
  console.error("Failed to initialize Hide & Throw:", err);
});
