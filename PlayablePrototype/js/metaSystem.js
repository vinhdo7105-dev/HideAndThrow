// Meta-progression, Profile, Ranks, Achievements, Daily Quests, Cosmetics Shop, Settings & Quick Emotes

const STORAGE_PROFILE_KEY = "ht_profile_v1";
const STORAGE_SETTINGS_KEY = "ht_settings_v1";

export const RANKS = [
  { minLevel: 1, name: "Tân Binh", badge: "🪨", color: "#64748b" },
  { minLevel: 3, name: "Đấu Sĩ", badge: "🥉", color: "#b45309" },
  { minLevel: 5, name: "Xạ Thủ", badge: "🥈", color: "#0284c7" },
  { minLevel: 8, name: "Cao Thủ", badge: "🥇", color: "#d97706" },
  { minLevel: 12, name: "Huyền Thoại", badge: "👑", color: "#dc2626" },
];

export const ACHIEVEMENTS = [
  {
    id: "first_match",
    icon: "🎮",
    name: "Khởi Động Sân Đấu",
    desc: "Hoàn thành trận đấu đầu tiên.",
    rewardCoins: 50,
    check: (p) => p.stats.matches >= 1,
  },
  {
    id: "first_win",
    icon: "🏆",
    name: "Chiến Thắng Đầu Tay",
    desc: "Giành hạng #1 trong một trận đấu.",
    rewardCoins: 100,
    check: (p) => p.stats.wins >= 1,
  },
  {
    id: "headshot_5",
    icon: "🎯",
    name: "Xạ Thủ Bách Phát",
    desc: "Thực hiện tổng cộng 5 cú Headshot.",
    rewardCoins: 120,
    check: (p) => p.stats.headshots >= 5,
  },
  {
    id: "power_10",
    icon: "⚡",
    name: "Cú Ném Sấm Sét",
    desc: "Thực hiện tổng cộng 10 cú Power Throw.",
    rewardCoins: 100,
    check: (p) => p.stats.powerThrows >= 10,
  },
  {
    id: "streak_3",
    icon: "🔥",
    name: "Bất Bại",
    desc: "Đạt chuỗi 3 trận thắng liên tiếp.",
    rewardCoins: 200,
    check: (p) => p.stats.bestStreak >= 3,
  },
  {
    id: "ko_30",
    icon: "💥",
    name: "Chiến Binh Đấu Trường",
    desc: "Hạ gục tổng cộng 30 đối thủ.",
    rewardCoins: 150,
    check: (p) => p.stats.eliminations >= 30,
  },
  {
    id: "ko_100",
    icon: "👑",
    name: "Siêu Xạ Thủ",
    desc: "Hạ gục tổng cộng 100 đối thủ.",
    rewardCoins: 300,
    check: (p) => p.stats.eliminations >= 100,
  },
  {
    id: "fashion_3",
    icon: "🛍️",
    name: "Thời Trang Sân Đấu",
    desc: "Mua ít nhất 3 vật phẩm trong Cửa Hàng.",
    rewardCoins: 150,
    check: (p) => p.ownedItems.length >= 7,
  },
  {
    id: "handball_star",
    icon: "🤾",
    name: "Ngôi Sao Bóng Ném",
    desc: "Chơi ít nhất 1 trận ở Sân Bóng Ném Arcade.",
    rewardCoins: 100,
    check: (p) => (p.history || []).some((h) => h.mode === "Handball"),
  },
  {
    id: "jump_pad_ace",
    icon: "🚀",
    name: "Phi Công Bệ Phóng",
    desc: "Hoàn thành 1 trận ở Đấu Trường Bệ Phóng.",
    rewardCoins: 110,
    check: (p) => (p.history || []).some((h) => h.mode === "JumpPad"),
  },
];

export const DAILY_QUESTS = [
  {
    id: "daily_play_2",
    icon: "🕹️",
    name: "Khởi Động Hôm Nay",
    desc: "Hoàn thành 2 trận đấu hôm nay.",
    target: 2,
    rewardCoins: 60,
    rewardXp: 40,
  },
  {
    id: "daily_ko_8",
    icon: "🪨",
    name: "Tay Ném Cừ Khôi",
    desc: "Hạ gục 8 đối thủ hôm nay.",
    target: 8,
    rewardCoins: 80,
    rewardXp: 50,
  },
  {
    id: "daily_hs_2",
    icon: "🎯",
    name: "Ngắm Chuẩn Đầu",
    desc: "Thực hiện 2 cú Headshot hôm nay.",
    target: 2,
    rewardCoins: 90,
    rewardXp: 60,
  },
];

export const SHOP_ITEMS = [
  // Titles
  { id: "title_rookie", category: "title", name: "Tân Binh", price: 0, preview: "🪨 Tân Binh", desc: "Danh hiệu mặc định khi mới vào đấu trường." },
  { id: "title_sniper", category: "title", name: "Thiện Xạ Đá", price: 80, preview: "🎯 Thiện Xạ Đá", desc: "Dành cho những tay ném chuẩn xác từng pixel." },
  { id: "title_ninja", category: "title", name: "Vua Nấp", price: 120, preview: "🥷 Vua Nấp", desc: "Ẩn sau thùng gỗ, lấp ló tung đòn bất ngờ." },
  { id: "title_legend", category: "title", name: "Huyền Thoại Sân Đấu", price: 220, preview: "👑 Huyền Thoại", desc: "Danh hiệu tối thượng của bậc thầy Hide & Throw." },
  { id: "title_handball", category: "title", name: "Vua Bóng Ném", price: 100, preview: "🤾 Vua Bóng Ném", desc: "Chủ nhân của những cú Siêu Ném cháy lưới." },
  { id: "title_volt", category: "title", name: "Tia Chớp Sân Đấu", price: 130, preview: "⚡ Tia Chớp", desc: "Tốc độ xé gió trên mọi bản đồ." },

  // Crosshair styles/colors (purely visual)
  { id: "ch_default", category: "crosshair", name: "Chữ Thập Trắng", price: 0, styleClass: "", colorClass: "", preview: "✛", desc: "Tâm ngắm arcade cổ điển sắc nét." },
  { id: "ch_dot_mint", category: "crosshair", name: "Chấm Neon Mint", price: 70, styleClass: "ch-style-dot", colorClass: "ch-color-mint", preview: "●", desc: "Chấm tròn xanh ngọc siêu gọn, thoáng tầm nhìn." },
  { id: "ch_brackets_gold", category: "crosshair", name: "Khung Vàng Xạ Thủ", price: 110, styleClass: "ch-style-brackets", colorClass: "ch-color-gold", preview: "[·]", desc: "Khung ngắm vàng rực phong cách đấu trường." },
  { id: "ch_cross_coral", category: "crosshair", name: "Chữ Thập San Hô", price: 90, styleClass: "", colorClass: "ch-color-coral", preview: "✛", desc: "Tâm ngắm đỏ san hô nổi bật trên nền cát." },

  // Profile Banner themes
  { id: "banner_sky", category: "banner", name: "Biển Xanh", price: 0, bannerClass: "banner-sky", preview: "🌊", desc: "Nền thẻ hồ sơ xanh da trời tươi mát." },
  { id: "banner_sunset", category: "banner", name: "Hoàng Hôn", price: 80, bannerClass: "banner-sunset", preview: "🌅", desc: "Chuyển sắc cam san hô rực rỡ." },
  { id: "banner_gold", category: "banner", name: "Hoàng Kim", price: 140, bannerClass: "banner-gold", preview: "✨", desc: "Thẻ hồ sơ ánh vàng sang trọng." },
  { id: "banner_emerald", category: "banner", name: "Ngọc Lục Bảo", price: 110, bannerClass: "banner-emerald", preview: "💎", desc: "Thẻ hồ sơ xanh ngọc mát mắt." },

  // 3D Sky & Lighting Themes (purely visual)
  {
    id: "sky_day",
    category: "sky",
    name: "Ban Ngày Sáng",
    price: 0,
    preview: "☀️",
    desc: "Bầu trời xanh trong, ánh nắng rực rỡ mặc định.",
    skyTop: "#4ea8de",
    skyHorizon: "#bde8ff",
    fogColor: "#bde8ff",
    hemiSky: "#dff5ff",
    hemiGround: "#e8cfb0",
    hemiIntensity: 0.92,
    sunColor: "#fff4dc",
    sunIntensity: 1.55,
  },
  {
    id: "sky_sunset",
    category: "sky",
    name: "Hoàng Hôn Ấm",
    price: 100,
    preview: "🌇",
    desc: "Ánh chiều tà cam hồng ấm áp trên sân đấu.",
    skyTop: "#4c3b71",
    skyHorizon: "#ffb088",
    fogColor: "#f7b290",
    hemiSky: "#ffd1ba",
    hemiGround: "#c99679",
    hemiIntensity: 0.85,
    sunColor: "#ffae6d",
    sunIntensity: 1.45,
  },
  {
    id: "sky_night",
    category: "sky",
    name: "Đêm Neon",
    price: 130,
    preview: "🌙",
    desc: "Đấu trường ban đêm dịu mắt với ánh trăng xanh.",
    skyTop: "#0f172a",
    skyHorizon: "#1e3a5f",
    fogColor: "#1b3355",
    hemiSky: "#7dd3fc",
    hemiGround: "#475569",
    hemiIntensity: 0.78,
    sunColor: "#bae6fd",
    sunIntensity: 1.15,
  },
  {
    id: "sky_autumn",
    category: "sky",
    name: "Chiều Thu Vàng",
    price: 110,
    preview: "🍂",
    desc: "Nắng vàng mật ong nhẹ nhàng, dễ quan sát.",
    skyTop: "#3b82a6",
    skyHorizon: "#fde68a",
    fogColor: "#f8df9c",
    hemiSky: "#fef3c7",
    hemiGround: "#d6b287",
    hemiIntensity: 0.9,
    sunColor: "#ffe08a",
    sunIntensity: 1.5,
  },
];

export const QUICK_EMOTES = [
  { key: "1", text: "👋 Chào mọi người!" },
  { key: "2", text: "🔥 Đỉnh thật!" },
  { key: "3", text: "😂 Hụt rồi nhé!" },
  { key: "4", text: "🏆 GG! Chơi hay lắm!" },
];

function getLocalDateKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function defaultProfile() {
  return {
    nickname: "Player 1",
    xp: 0,
    coins: 150,
    stats: {
      matches: 0,
      wins: 0,
      eliminations: 0,
      deaths: 0,
      headshots: 0,
      powerThrows: 0,
      currentStreak: 0,
      bestStreak: 0,
    },
    matchHistory: [],
    unlockedAchievements: [],
    daily: {
      date: getLocalDateKey(),
      progress: {},
      claimed: [],
    },
    ownedItems: ["title_rookie", "ch_default", "banner_sky", "sky_day"],
    equipped: {
      title: "title_rookie",
      crosshair: "ch_default",
      banner: "banner_sky",
      sky: "sky_day",
    },
  };
}

function defaultSettings() {
  return {
    volume: 0.8,
    muted: false,
    mouseSensitivity: 1.0,
    invertY: false,
    graphicsQuality: "high",
    showPerfHud: true,
    showControlsBar: true,
  };
}

export class MetaSystem {
  constructor(onToast = null, onProfileSave = null) {
    this.onToast = onToast;
    this.onProfileSave = onProfileSave;
    this.storageKey = STORAGE_PROFILE_KEY;
    this.profile = this._loadProfile();
    this.settings = this._loadSettings();
    this._ensureDailyReset();
  }

  setOnProfileSave(fn) {
    this.onProfileSave = fn;
  }

  _sanitizeProfile(parsed) {
    const def = defaultProfile();
    if (!parsed || typeof parsed !== "object") return def;
    return {
      ...def,
      ...parsed,
      stats: { ...def.stats, ...(parsed.stats || {}) },
      matchHistory: Array.isArray(parsed.matchHistory) ? parsed.matchHistory.slice(0, 15) : [],
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      daily: {
        date: parsed.daily?.date || def.daily.date,
        progress: parsed.daily?.progress || {},
        claimed: Array.isArray(parsed.daily?.claimed) ? parsed.daily.claimed : [],
      },
      ownedItems: Array.from(new Set([...def.ownedItems, ...(Array.isArray(parsed.ownedItems) ? parsed.ownedItems : [])])),
      equipped: { ...def.equipped, ...(parsed.equipped || {}) },
    };
  }

  _emitToast(toast) {
    if (typeof this.onToast === "function") {
      this.onToast(toast);
    }
  }

  _loadProfile() {
    const def = defaultProfile();
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return def;
      return this._sanitizeProfile(JSON.parse(raw));
    } catch (_) {
      return def;
    }
  }

  _saveProfile(notifyRemote = true) {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.profile));
    } catch (_) {}
    if (notifyRemote && typeof this.onProfileSave === "function") {
      this.onProfileSave(this.profile);
    }
  }

  applyAccountProfile(username, remoteProfile) {
    const safeUser = String(username || "user").toLowerCase().replace(/[^a-z0-9_]/g, "");
    this.storageKey = `ht_profile_user_${safeUser}`;
    this.profile = this._sanitizeProfile(remoteProfile);
    this._ensureDailyReset();
    this._saveProfile(false);
    return this.profile;
  }

  switchToGuest() {
    this.storageKey = STORAGE_PROFILE_KEY;
    this.profile = this._loadProfile();
    this._ensureDailyReset();
    return this.profile;
  }

  exportProfileClone() {
    return JSON.parse(JSON.stringify(this.profile));
  }

  _loadSettings() {
    const def = defaultSettings();
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (!raw) return def;
      return { ...def, ...JSON.parse(raw) };
    } catch (_) {
      return def;
    }
  }

  _saveSettings() {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(this.settings));
    } catch (_) {}
  }

  _ensureDailyReset() {
    const today = getLocalDateKey();
    if (this.profile.daily.date !== today) {
      this.profile.daily = { date: today, progress: {}, claimed: [] };
      this._saveProfile();
    }
  }

  getLevelInfo() {
    let xp = Math.max(0, Number(this.profile.xp) || 0);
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
    return {
      level,
      currentXp: xp,
      nextLevelXp: need,
      progressPct: Math.min(100, Math.round((xp / need) * 100)),
      rank,
    };
  }

  getItem(id) {
    return SHOP_ITEMS.find((it) => it.id === id) || null;
  }

  getEquippedItems() {
    const eq = this.profile.equipped;
    return {
      title: this.getItem(eq.title) || this.getItem("title_rookie"),
      crosshair: this.getItem(eq.crosshair) || this.getItem("ch_default"),
      banner: this.getItem(eq.banner) || this.getItem("banner_sky"),
      sky: this.getItem(eq.sky) || this.getItem("sky_day"),
    };
  }

  setNickname(name) {
    const cleaned = String(name || "").trim().slice(0, 16) || "Player 1";
    this.profile.nickname = cleaned;
    this._saveProfile();
    return cleaned;
  }

  _addDailyProgress(questId, amount = 1) {
    this._ensureDailyReset();
    const q = DAILY_QUESTS.find((x) => x.id === questId);
    if (!q) return;
    const prev = Number(this.profile.daily.progress[questId] || 0);
    const next = Math.min(q.target, prev + amount);
    this.profile.daily.progress[questId] = next;
    if (prev < q.target && next >= q.target) {
      this._emitToast({
        icon: q.icon,
        title: "Hoàn thành Nhiệm Vụ Ngày!",
        desc: `${q.name} — Vào mục Nhiệm Vụ để nhận +${q.rewardCoins} Xu!`,
        kind: "quest",
      });
    }
  }

  _checkAchievements() {
    const newlyUnlocked = [];
    for (const ach of ACHIEVEMENTS) {
      if (this.profile.unlockedAchievements.includes(ach.id)) continue;
      if (ach.check(this.profile)) {
        this.profile.unlockedAchievements.push(ach.id);
        this.profile.coins += ach.rewardCoins;
        newlyUnlocked.push(ach);
        this._emitToast({
          icon: ach.icon,
          title: `Mở khóa Thành Tựu: ${ach.name}`,
          desc: `+${ach.rewardCoins} Xu · ${ach.desc}`,
          kind: "achievement",
        });
      }
    }
    return newlyUnlocked;
  }

  recordCombatEvent({ type, isHeadshot = false, isFullCharge = false }) {
    this._ensureDailyReset();
    if (type === "hit") {
      if (isHeadshot) {
        this.profile.stats.headshots += 1;
        this._addDailyProgress("daily_hs_2", 1);
      }
      if (isFullCharge) {
        this.profile.stats.powerThrows += 1;
      }
    } else if (type === "elimination") {
      this.profile.stats.eliminations += 1;
      this._addDailyProgress("daily_ko_8", 1);
    } else if (type === "death") {
      this.profile.stats.deaths += 1;
    }
    this._checkAchievements();
    this._saveProfile();
  }

  recordMatchEnd({ won, mode, eliminations, deaths, headshots, powerThrows, winnerName }) {
    this._ensureDailyReset();
    const beforeLevel = this.getLevelInfo().level;

    this.profile.stats.matches += 1;
    if (won) {
      this.profile.stats.wins += 1;
      this.profile.stats.currentStreak += 1;
      this.profile.stats.bestStreak = Math.max(this.profile.stats.bestStreak, this.profile.stats.currentStreak);
    } else {
      this.profile.stats.currentStreak = 0;
    }

    const baseXp = 35;
    const koXp = (eliminations || 0) * 12;
    const hsXp = (headshots || 0) * 8;
    const winXp = won ? 55 : 0;
    const earnedXp = baseXp + koXp + hsXp + winXp;

    const baseCoins = 25;
    const koCoins = (eliminations || 0) * 6;
    const winCoins = won ? 45 : 0;
    const earnedCoins = baseCoins + koCoins + winCoins;

    this.profile.xp += earnedXp;
    this.profile.coins += earnedCoins;

    this._addDailyProgress("daily_play_2", 1);

    this.profile.matchHistory.unshift({
      at: new Date().toISOString(),
      mode: mode || "Offline",
      won: !!won,
      eliminations: eliminations || 0,
      deaths: deaths || 0,
      headshots: headshots || 0,
      powerThrows: powerThrows || 0,
      winnerName: winnerName || "",
      earnedXp,
      earnedCoins,
    });
    if (this.profile.matchHistory.length > 15) {
      this.profile.matchHistory.length = 15;
    }

    const unlocked = this._checkAchievements();
    const afterLevel = this.getLevelInfo().level;
    if (afterLevel > beforeLevel) {
      this._emitToast({
        icon: "⬆️",
        title: `Lên Cấp ${afterLevel}!`,
        desc: `Danh hiệu mới: ${this.getLevelInfo().rank.badge} ${this.getLevelInfo().rank.name}`,
        kind: "level",
      });
    }

    this._saveProfile();
    return {
      earnedXp,
      earnedCoins,
      leveledUp: afterLevel > beforeLevel,
      newLevel: afterLevel,
      unlocked,
    };
  }

  getUnclaimedDailyCount() {
    this._ensureDailyReset();
    let count = 0;
    for (const q of DAILY_QUESTS) {
      const prog = Number(this.profile.daily.progress[q.id] || 0);
      const claimed = this.profile.daily.claimed.includes(q.id);
      if (prog >= q.target && !claimed) count += 1;
    }
    return count;
  }

  claimDailyQuest(questId) {
    this._ensureDailyReset();
    const q = DAILY_QUESTS.find((x) => x.id === questId);
    if (!q) return { ok: false, message: "Không tìm thấy nhiệm vụ." };
    const prog = Number(this.profile.daily.progress[questId] || 0);
    if (prog < q.target) return { ok: false, message: "Nhiệm vụ chưa hoàn thành." };
    if (this.profile.daily.claimed.includes(questId)) return { ok: false, message: "Đã nhận thưởng hôm nay rồi." };

    const beforeLevel = this.getLevelInfo().level;
    this.profile.daily.claimed.push(questId);
    this.profile.coins += q.rewardCoins;
    this.profile.xp += q.rewardXp;
    const afterLevel = this.getLevelInfo().level;
    this._saveProfile();

    this._emitToast({
      icon: "🎁",
      title: `Nhận thưởng: ${q.name}`,
      desc: `+${q.rewardCoins} Xu · +${q.rewardXp} XP`,
      kind: "quest",
    });
    if (afterLevel > beforeLevel) {
      this._emitToast({
        icon: "⬆️",
        title: `Lên Cấp ${afterLevel}!`,
        desc: `Rank hiện tại: ${this.getLevelInfo().rank.badge} ${this.getLevelInfo().rank.name}`,
        kind: "level",
      });
    }
    return { ok: true };
  }

  buyItem(itemId) {
    const item = this.getItem(itemId);
    if (!item) return { ok: false, message: "Vật phẩm không tồn tại." };
    if (this.profile.ownedItems.includes(itemId)) {
      return this.equipItem(itemId);
    }
    if (this.profile.coins < item.price) {
      return { ok: false, message: `Không đủ Xu (cần ${item.price} Xu).` };
    }
    this.profile.coins -= item.price;
    this.profile.ownedItems.push(itemId);
    this.profile.equipped[item.category] = itemId;
    this._checkAchievements();
    this._saveProfile();
    this._emitToast({
      icon: "🛍️",
      title: `Đã mua & trang bị: ${item.name}`,
      desc: `Còn lại ${this.profile.coins} Xu`,
      kind: "shop",
    });
    return { ok: true };
  }

  equipItem(itemId) {
    const item = this.getItem(itemId);
    if (!item) return { ok: false, message: "Vật phẩm không tồn tại." };
    if (!this.profile.ownedItems.includes(itemId)) {
      return { ok: false, message: "Bạn chưa sở hữu vật phẩm này." };
    }
    this.profile.equipped[item.category] = itemId;
    this._saveProfile();
    return { ok: true };
  }

  updateSettings(partial) {
    this.settings = { ...this.settings, ...partial };
    this._saveSettings();
    return this.settings;
  }

  resetProfile() {
    this.profile = defaultProfile();
    this._saveProfile();
    return this.profile;
  }
}
