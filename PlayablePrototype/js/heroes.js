// Selectable Characters (Heroes) & Active Cooldown Skills (Key F)

export const HEROES = [
  {
    id: "aegis",
    name: "AEGIS",
    role: "Hộ Vệ",
    icon: "🛡️",
    accentColor: "#38BDF8",
    defaultPresetIdx: 1, // Cobalt
    defaultHat: "cap",
    skillName: "Lá Chắn Năng Lượng",
    skillShort: "Chắn 3.5s · CD 12s",
    skillDesc: "Tạo vòm lá chắn chặn toàn bộ đá ném tới trong 3.5 giây.",
    durationSec: 3.5,
    cooldownSec: 12.0,
    cancelCooldownSec: 12.0,
  },
  {
    id: "blink",
    name: "PHANTOM",
    role: "Bóng Ma",
    icon: "🌀",
    accentColor: "#A855F7",
    defaultPresetIdx: 2, // Mint
    defaultHat: "spiky",
    skillName: "Dấu Ấn Dịch Chuyển",
    skillShort: "Đặt dấu / Tele · CD 10s",
    skillDesc: "Bấm F lần 1 đặt dấu ấn (15s); bấm F lần 2 dịch chuyển tức thì về đó.",
    durationSec: 15.0,
    cooldownSec: 10.0,
    cancelCooldownSec: 5.0,
  },
  {
    id: "hawkeye",
    name: "HAWKEYE",
    role: "Xạ Thủ AWP",
    icon: "🔭",
    accentColor: "#F59E0B",
    defaultPresetIdx: 0, // Coral
    defaultHat: "headband",
    skillName: "Ống Ngắm AWP",
    skillShort: "Zoom 3x + Đá Xuyên · CD 8s",
    skillDesc: "Bấm F / RMB bật ống ngắm AWP: zoom 24°, đá bay nhanh hơn & ít rơi.",
    durationSec: 6.0,
    cooldownSec: 8.0,
    cancelCooldownSec: 4.0,
  },
  {
    id: "volt",
    name: "VOLT",
    role: "Tia Chớp",
    icon: "⚡",
    accentColor: "#22D3EE",
    defaultPresetIdx: 3, // Gold
    defaultHat: "beanie",
    skillName: "Lướt Sấm Sét",
    skillShort: "Lướt nhanh + Tốc 3.5s · CD 7s",
    skillDesc: "Lướt cực nhanh theo hướng di chuyển, tăng +40% tốc chạy & đẩy lùi đối thủ gần.",
    durationSec: 3.5,
    cooldownSec: 7.0,
    cancelCooldownSec: 7.0,
  },
];

export const EMPOWER_CONFIG = {
  name: "Cường Hóa Đòn Đánh",
  icon: "🔥",
  durationSec: 5.0,
  cooldownSec: 10.0,
  cancelCooldownSec: 5.0,
  speedMultiplier: 1.22,
  knockbackMultiplier: 1.65,
  bonusDamage: 1,
  splashRadiusM: 2.3,
  splashDamage: 1,
};

export function getHeroById(id) {
  return HEROES.find((h) => h.id === id) || HEROES[0];
}
