import * as THREE from "../vendor/three.module.min.js";

const ARENA_POWERUPS = [
  { id: "heal", icon: "❤️", label: "HỒI +2 MÁU!", color: "#10B981", hex: 0x10b981 },
  { id: "turbo", icon: "⚡", label: "SIÊU TỐC ĐỘ 7s!", color: "#38BDF8", hex: 0x38bdf8 },
  { id: "ammo", icon: "🔥", label: "FULL ĐÁ + CƯỜNG HÓA!", color: "#F59E0B", hex: 0xf59e0b },
];

const HANDBALL_POWERUPS = [
  { id: "fireball", icon: "🔥", label: "SIÊU BÓNG LỬA (XUYÊN THỦ MÔN)!", color: "#F97316", hex: 0xf97316 },
  { id: "turbo", icon: "⚡", label: "SIÊU TỐC ĐỘ 7s!", color: "#38BDF8", hex: 0x38bdf8 },
  { id: "magnet", icon: "🧲", label: "NAM CHÂM HÚT BÓNG 8s!", color: "#A855F7", hex: 0xa855f7 },
];

/**
 * Floating 3D Arcade Power-Up Orbs for both Combat Arenas and Handball!
 */
export class PowerUpSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.orbs = [];
    this.spawnTimer = 6.0;
    this.mode = "arena";

    // Active local player buff timers
    this.buffs = {
      turbo: 0,
      fireball: false,
      magnet: 0,
    };
  }

  reset(mode = "arena") {
    this.mode = mode;
    this.clearAll();
    this.spawnTimer = mode === "handball" ? 5.5 : 6.5;
    this.buffs.turbo = 0;
    this.buffs.fireball = false;
    this.buffs.magnet = 0;
  }

  clearAll() {
    for (const o of this.orbs) {
      this.group.remove(o.root);
    }
    this.orbs = [];
  }

  _pickSpawnSpot() {
    if (this.mode === "handball") {
      const spots = [
        { x: -5.2, y: 0.0, z: 0.0 },
        { x: 5.2, y: 0.0, z: 0.0 },
        { x: 0.0, y: 0.0, z: -4.5 },
        { x: 0.0, y: 0.0, z: 4.5 },
      ];
      return spots[Math.floor(Math.random() * spots.length)];
    }
    const spots = [
      { x: 0.0, y: 0.55, z: 0.0 },
      { x: -6.8, y: 0.0, z: 0.0 },
      { x: 6.8, y: 0.0, z: 0.0 },
      { x: 0.0, y: 0.0, z: -6.8 },
      { x: 0.0, y: 0.0, z: 6.8 },
    ];
    return spots[Math.floor(Math.random() * spots.length)];
  }

  _spawnOrb() {
    const table = this.mode === "handball" ? HANDBALL_POWERUPS : ARENA_POWERUPS;
    const def = table[Math.floor(Math.random() * table.length)];
    const spot = this._pickSpawnSpot();

    // Avoid stacking on an existing active orb at same spot
    if (this.orbs.some((o) => o.active && Math.hypot(o.x - spot.x, o.z - spot.z) < 2.0)) {
      return;
    }

    const root = new THREE.Group();
    root.position.set(spot.x, spot.y, spot.z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.78, 28),
      new THREE.MeshBasicMaterial({
        color: def.hex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshStandardMaterial({
        color: def.hex,
        emissive: def.hex,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.2,
      })
    );
    crystal.position.y = 0.88;
    root.add(crystal);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.045, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78 })
    );
    halo.position.y = 0.88;
    root.add(halo);

    this.group.add(root);
    this.orbs.push({
      ...def,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      active: true,
      age: 0,
      root,
      ring,
      crystal,
      halo,
    });
  }

  update(dt, elapsed, player, onPickup) {
    if (this.buffs.turbo > 0) this.buffs.turbo = Math.max(0, this.buffs.turbo - dt);
    if (this.buffs.magnet > 0) this.buffs.magnet = Math.max(0, this.buffs.magnet - dt);

    // Spawn up to 2 orbs on court at once
    const activeCount = this.orbs.filter((o) => o.active).length;
    if (activeCount < 2) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnOrb();
        this.spawnTimer = this.mode === "handball" ? 10.5 : 12.0;
      }
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.age += dt;
      o.crystal.rotation.y += dt * 2.6;
      o.crystal.position.y = 0.88 + Math.sin(elapsed * 4.2 + o.x) * 0.16;
      o.halo.rotation.x = elapsed * 2.1;
      o.halo.rotation.y = elapsed * 1.6;
      o.ring.scale.setScalar(1.0 + Math.sin(elapsed * 5.0) * 0.12);

      // Despawn after 24s if nobody grabs it
      if (o.age > 24) {
        this.group.remove(o.root);
        this.orbs.splice(i, 1);
        continue;
      }

      if (player && player.alive) {
        const dist = Math.hypot(player.position.x - o.x, player.position.z - o.z);
        if (dist <= 1.55) {
          this.group.remove(o.root);
          this.orbs.splice(i, 1);
          if (o.id === "turbo") this.buffs.turbo = 7.0;
          if (o.id === "fireball") this.buffs.fireball = true;
          if (o.id === "magnet") this.buffs.magnet = 8.0;
          if (onPickup) onPickup(o);
        }
      }
    }
  }

  getActiveBuffText() {
    const parts = [];
    if (this.buffs.fireball) parts.push("🔥 SIÊU BÓNG LỬA");
    if (this.buffs.turbo > 0) parts.push(`⚡ TURBO ${this.buffs.turbo.toFixed(0)}s`);
    if (this.buffs.magnet > 0) parts.push(`🧲 NAM CHÂM ${this.buffs.magnet.toFixed(0)}s`);
    return parts.join(" · ");
  }
}
