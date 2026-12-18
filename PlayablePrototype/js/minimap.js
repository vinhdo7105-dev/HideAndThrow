/**
 * Lightweight 2D Canvas Tactical Minimap / Radar for all 3 maps:
 * - Classic Cover Arena (cover blocks, rock piles, power-ups, enemies, player FOV cone)
 * - Jump-Pad Neon Arena (cover blocks, cyan jump pads, rock piles, power-ups, enemies)
 * - Arcade Handball 3v3 (court lines, goals, Blue/Red players, pulsing Gold ball, power-ups)
 */
export class TacticalMinimap {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl ? canvasEl.getContext("2d") : null;
  }

  render({ mapId, arena, characters, player, handball = null, powerups = [] }) {
    if (!this.ctx || !arena || !player) return;
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const pad = 10;

    ctx.clearRect(0, 0, W, H);

    // Background card
    ctx.fillStyle = mapId === "handball" ? "#134e7a" : mapId === "neon" ? "#0f172a" : "#283548";
    ctx.fillRect(0, 0, W, H);

    const boundsW = arena.halfW * 2;
    const boundsD = arena.halfD * 2;
    const availW = W - pad * 2;
    const availH = H - pad * 2;
    const scale = Math.min(availW / boundsW, availH / boundsD);
    const drawW = boundsW * scale;
    const drawH = boundsD * scale;
    const offX = (W - drawW) * 0.5;
    const offY = (H - drawH) * 0.5;

    const toX = (wx) => offX + (wx + arena.halfW) * scale;
    const toY = (wz) => offY + (wz + arena.halfD) * scale;

    // Court/Arena border
    ctx.strokeStyle = mapId === "neon" ? "#22d3ee" : "rgba(255,255,255,0.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(offX, offY, drawW, drawH);

    if (mapId === "handball" && handball) {
      // Center line & circle
      const midY = toY(0);
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(offX, midY);
      ctx.lineTo(offX + drawW, midY);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(toX(0), midY, 2.2 * scale, 0, Math.PI * 2);
      ctx.stroke();

      // Goals (Red at top -Z, Blue at bottom +Z)
      const gw = handball.court.goalWidth * scale;
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(toX(0) - gw * 0.5, toY(handball.court.redGoalZ) - 4, gw, 5);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(toX(0) - gw * 0.5, toY(handball.court.blueGoalZ) - 1, gw, 5);
    } else {
      // Cover blocks
      ctx.fillStyle = mapId === "neon" ? "rgba(56, 189, 248, 0.25)" : "rgba(203, 213, 225, 0.35)";
      for (const c of arena.colliders) {
        if (c.coverType === "boundary") continue;
        const x1 = toX(c.minX);
        const y1 = toY(c.minZ);
        const bw = (c.maxX - c.minX) * scale;
        const bh = (c.maxZ - c.minZ) * scale;
        ctx.fillRect(x1, y1, bw, bh);
      }

      // Jump pads (Neon Arena)
      if (arena.jumpPads && arena.jumpPads.length) {
        for (const jp of arena.jumpPads) {
          ctx.fillStyle = "rgba(34, 211, 238, 0.85)";
          ctx.beginPath();
          ctx.arc(toX(jp.x), toY(jp.z), 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Available rock piles
      for (const p of arena.rockPiles || []) {
        if (!p.available) continue;
        ctx.fillStyle = p.isCenter ? "#fb923c" : "#fde047";
        ctx.beginPath();
        ctx.arc(toX(p.x), toY(p.z), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Active Power-Up Orbs
    for (const pu of powerups) {
      if (!pu.active) continue;
      ctx.fillStyle = pu.color;
      ctx.beginPath();
      ctx.arc(toX(pu.x), toY(pu.z), 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Characters
    for (const c of characters) {
      if (!c.alive) continue;
      const cx = toX(c.position.x);
      const cy = toY(c.position.z);

      if (c === player) {
        // Vision cone showing camera yaw
        const dirX = Math.sin(c.yaw);
        const dirY = Math.cos(c.yaw);
        const angle = Math.atan2(dirY, dirX);
        ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, 22, angle - 0.55, angle + 0.55);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.arc(cx, cy, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        let dotColor = "#ef4444";
        if (mapId === "handball") {
          dotColor = c.team === "blue" ? (c.hbRole === "gk" ? "#10b981" : "#60a5fa") : (c.hbRole === "gk" ? "#f59e0b" : "#f43f5e");
        }
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Handball (bright pulsing gold!)
    if (mapId === "handball" && handball && handball.ballPos) {
      const bx = toX(handball.ballPos.x);
      const by = toY(handball.ballPos.z);
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}
