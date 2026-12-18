import * as THREE from "../vendor/three.module.min.js";
import { StylizedCharacter } from "./character.js";

function createHandballCourtTexture(data) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 2048;
  const ctx = canvas.getContext("2d");

  const W = canvas.width;
  const H = canvas.height;
  const boundsW = data.bounds.width;
  const boundsD = data.bounds.depth;
  const court = data.court;

  const toPxX = (x) => ((x + boundsW * 0.5) / boundsW) * W;
  const toPxZ = (z) => ((z + boundsD * 0.5) / boundsD) * H;
  const scaleX = W / boundsW;
  const scaleZ = H / boundsD;

  // Vibrant Olympic coral-orange apron outside the playing lines
  ctx.fillStyle = "#EA6A47";
  ctx.fillRect(0, 0, W, H);

  // Subtle glossy wood/synthetic grain lines on apron
  ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
  ctx.lineWidth = 3;
  for (let y = 0; y < H; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Playing surface (Olympic vibrant cobalt-teal)
  const playLeft = toPxX(-court.playWidth * 0.5);
  const playRight = toPxX(court.playWidth * 0.5);
  const playTop = toPxZ(-court.playDepth * 0.5);
  const playBot = toPxZ(court.playDepth * 0.5);
  const playWpx = playRight - playLeft;
  const playHpx = playBot - playTop;

  const courtGrad = ctx.createLinearGradient(0, playTop, 0, playBot);
  courtGrad.addColorStop(0, "#1D78B4");
  courtGrad.addColorStop(0.5, "#2389C9");
  courtGrad.addColorStop(1, "#1D78B4");
  ctx.fillStyle = courtGrad;
  ctx.fillRect(playLeft, playTop, playWpx, playHpx);

  // Subtle court stripe sheen
  ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
  for (let i = 0; i < 14; i += 2) {
    const sy = playTop + (playHpx / 14) * i;
    ctx.fillRect(playLeft, sy, playWpx, playHpx / 14);
  }

  // Helper to draw authentic Handball D-shaped goal crease (2 quarter arcs + straight segment)
  const drawGoalArc = (goalZ, dirSign, radiusM, fillStyle, strokeStyle, lineWidth, dashed) => {
    const halfGoal = court.goalWidth * 0.5;
    const rx = radiusM * scaleX;
    const rz = radiusM * scaleZ;
    const gZ = toPxZ(goalZ);
    const leftPostX = toPxX(-halfGoal);
    const rightPostX = toPxX(halfGoal);

    ctx.save();
    if (dashed) ctx.setLineDash([18, 16]);
    ctx.beginPath();
    if (dirSign > 0) {
      // Red goal at -Z, arc bulges toward +Z (downward in canvas)
      ctx.moveTo(leftPostX - rx, gZ);
      ctx.ellipse(leftPostX, gZ, rx, rz, 0, Math.PI, Math.PI * 0.5, true);
      ctx.lineTo(rightPostX, gZ + rz);
      ctx.ellipse(rightPostX, gZ, rx, rz, 0, Math.PI * 0.5, 0, true);
      if (fillStyle) ctx.closePath();
    } else {
      // Blue goal at +Z, arc bulges toward -Z (upward in canvas)
      ctx.moveTo(leftPostX - rx, gZ);
      ctx.ellipse(leftPostX, gZ, rx, rz, 0, Math.PI, Math.PI * 1.5, false);
      ctx.lineTo(rightPostX, gZ - rz);
      ctx.ellipse(rightPostX, gZ, rx, rz, 0, Math.PI * 1.5, Math.PI * 2, false);
      if (fillStyle) ctx.closePath();
    }
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    ctx.restore();
  };

  // Clip court markings inside playing area
  ctx.save();
  ctx.beginPath();
  ctx.rect(playLeft, playTop, playWpx, playHpx);
  ctx.clip();

  // 6m Goal Area visual markings (decorative court look; physical keeper box is much smaller for fun!)
  const visualR = court.visualArcRadius || court.creaseRadius;
  drawGoalArc(court.redGoalZ, 1, visualR, "rgba(239, 68, 68, 0.34)", "#FFFFFF", 7, false);
  drawGoalArc(court.blueGoalZ, -1, visualR, "rgba(14, 165, 233, 0.30)", "#FFFFFF", 7, false);

  // 9m Free-Throw Dashed Arcs
  drawGoalArc(court.redGoalZ, 1, court.nineMeterRadius, null, "rgba(255,255,255,0.88)", 5, true);
  drawGoalArc(court.blueGoalZ, -1, court.nineMeterRadius, null, "rgba(255,255,255,0.88)", 5, true);

  ctx.restore();

  // Outer court boundary lines
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 8;
  ctx.strokeRect(playLeft, playTop, playWpx, playHpx);

  // Center line & Center Throw-Off Circle
  const midY = toPxZ(0);
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(playLeft, midY);
  ctx.lineTo(playRight, midY);
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.beginPath();
  ctx.ellipse(toPxX(0), midY, 2.2 * scaleX, 2.2 * scaleZ, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Center dot
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(toPxX(0), midY, 10, 0, Math.PI * 2);
  ctx.fill();

  // 7m Penalty Marks & 4m Goalkeeper Restraint Lines
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 7;
  const drawMark = (z, halfWidthM) => {
    const py = toPxZ(z);
    ctx.beginPath();
    ctx.moveTo(toPxX(-halfWidthM), py);
    ctx.lineTo(toPxX(halfWidthM), py);
    ctx.stroke();
  };
  drawMark(court.redGoalZ + court.penaltyDist, 0.55);
  drawMark(court.blueGoalZ - court.penaltyDist, 0.55);
  drawMark(court.redGoalZ + 3.2, 0.25);
  drawMark(court.blueGoalZ - 3.2, 0.25);

  // Subtle team endzone banners painted on apron behind each goal
  ctx.font = "900 44px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.fillText("RED GOAL", W * 0.5, playTop * 0.5);
  ctx.fillText("BLUE GOAL", W * 0.5, playBot + (H - playBot) * 0.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createGoalPostTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const stripes = 8;
  const sh = canvas.height / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#FFFFFF" : "#E11D48";
    ctx.fillRect(0, i * sh, 64, sh);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createNetTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.lineWidth = 4;
  const step = 32;
  for (let i = 0; i <= 256; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function createHandballTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(0, 0, 256, 256);

  // Classic handball resin panels (vibrant amber + cobalt)
  ctx.fillStyle = "#F59E0B";
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      if (((x + y) / 64) % 2 === 0) {
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 24, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.fillStyle = "#1D4ED8";
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      if (((x + y) / 64) % 2 === 1) {
        ctx.fillRect(x + 12, y + 12, 40, 40);
      }
    }
  }
  ctx.strokeStyle = "#0F172A";
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 3D Handball Stadium Arena implementing the same collision/raycast API as Arena
 * so StylizedCharacter.updatePhysics() and TPS camera work seamlessly.
 */
export class HandballArena {
  constructor(scene, data, constants) {
    this.scene = scene;
    this.arenaData = data;
    this.constants = constants;
    this.court = data.court;
    this.halfW = data.bounds.width * 0.5;
    this.halfD = data.bounds.depth * 0.5;

    this.colliders = [];
    this.obstacleMeshes = [];
    this.rockPiles = [];
    this.coverAnchors = [];
    this.goalNets = { red: null, blue: null };
    this.goalFlashTimers = { red: 0, blue: 0 };

    this.worldGroup = new THREE.Group();
    this.worldGroup.visible = false;
    this.scene.add(this.worldGroup);

    this._buildCourtAndBounds();
    this._buildGoals();
    this._buildStadiumBleachers();
  }

  setVisible(visible) {
    this.worldGroup.visible = !!visible;
  }

  _buildCourtAndBounds() {
    const w = this.arenaData.bounds.width;
    const d = this.arenaData.bounds.depth;
    const wh = this.arenaData.bounds.wallHeight;
    const wt = this.arenaData.bounds.wallThickness;

    // Outer stadium floor apron
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshLambertMaterial({ color: "#334155" })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    this.worldGroup.add(outerGround);

    // Main Handball Court floor
    const floorMat = new THREE.MeshStandardMaterial({
      map: createHandballCourtTexture(this.arenaData),
      roughness: 0.55,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), floorMat);
    floor.position.set(0, -0.2, 0);
    floor.receiveShadow = true;
    this.worldGroup.add(floor);
    this.obstacleMeshes.push(floor);

    // Perimeter LED-style stadium dasher boards
    const boardMat = new THREE.MeshStandardMaterial({
      color: "#1E293B",
      roughness: 0.65,
      metalness: 0.08,
    });
    const trimBlueMat = new THREE.MeshStandardMaterial({ color: "#38BDF8", roughness: 0.4 });
    const trimRedMat = new THREE.MeshStandardMaterial({ color: "#F43F5E", roughness: 0.4 });
    const trimGoldMat = new THREE.MeshStandardMaterial({ color: "#FACC15", roughness: 0.4 });

    const walls = [
      { id: "HB_Wall_N", x: 0, z: -(this.halfD + wt * 0.5), sx: w + wt * 2, sz: wt, trim: trimRedMat },
      { id: "HB_Wall_S", x: 0, z: this.halfD + wt * 0.5, sx: w + wt * 2, sz: wt, trim: trimBlueMat },
      { id: "HB_Wall_W", x: -(this.halfW + wt * 0.5), z: 0, sx: wt, sz: d, trim: trimGoldMat },
      { id: "HB_Wall_E", x: this.halfW + wt * 0.5, z: 0, sx: wt, sz: d, trim: trimGoldMat },
    ];

    for (const wl of walls) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(wl.sx, wh, wl.sz), boardMat);
      mesh.position.set(wl.x, wh * 0.5, wl.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.worldGroup.add(mesh);
      this.obstacleMeshes.push(mesh);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(wl.sx + 0.04, 0.16, wl.sz + 0.04), wl.trim);
      trim.position.set(wl.x, wh + 0.08, wl.z);
      this.worldGroup.add(trim);

      this.colliders.push({
        id: wl.id,
        coverType: "boundary",
        minX: wl.x - wl.sx * 0.5,
        maxX: wl.x + wl.sx * 0.5,
        minY: 0,
        maxY: wh + 2.5,
        minZ: wl.z - wl.sz * 0.5,
        maxZ: wl.z + wl.sz * 0.5,
        cx: wl.x,
        cy: wh * 0.5,
        cz: wl.z,
        mesh,
      });
    }
  }

  _buildGoals() {
    const postTex = createGoalPostTexture();
    const postMat = new THREE.MeshStandardMaterial({ map: postTex, roughness: 0.45, metalness: 0.1 });
    const frameBackMat = new THREE.MeshStandardMaterial({ color: "#CBD5E1", roughness: 0.5, metalness: 0.25 });
    const netTex = createNetTexture();

    const gw = this.court.goalWidth;
    const gh = this.court.goalHeight;
    const gd = this.court.goalDepth;
    const postR = 0.065;

    const specs = [
      { key: "red", z: this.court.redGoalZ, backDir: -1, color: 0xf43f5e },
      { key: "blue", z: this.court.blueGoalZ, backDir: 1, color: 0x38bdf8 },
    ];

    for (const sp of specs) {
      const grp = new THREE.Group();
      const halfGW = gw * 0.5;
      const backZ = sp.z + sp.backDir * gd;

      // Front left & right posts
      for (const sx of [-halfGW, halfGW]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(postR * 2, gh, postR * 2), postMat);
        post.position.set(sx, gh * 0.5, sp.z);
        post.castShadow = true;
        grp.add(post);

        this.colliders.push({
          id: `GoalPost_${sp.key}_${sx > 0 ? "R" : "L"}`,
          coverType: "goalpost",
          minX: sx - postR,
          maxX: sx + postR,
          minY: 0,
          maxY: gh,
          minZ: sp.z - postR,
          maxZ: sp.z + postR,
          cx: sx,
          cy: gh * 0.5,
          cz: sp.z,
          mesh: post,
        });

        // Back stanchion + top/bottom depth bars
        const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, gh, 8), frameBackMat);
        backPost.position.set(sx, gh * 0.5, backZ);
        grp.add(backPost);

        const topDepth = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, gd, 8), frameBackMat);
        topDepth.rotation.x = Math.PI * 0.5;
        topDepth.position.set(sx, gh, sp.z + sp.backDir * gd * 0.5);
        grp.add(topDepth);

        const botDepth = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, gd, 8), frameBackMat);
        botDepth.rotation.x = Math.PI * 0.5;
        botDepth.position.set(sx, 0.04, sp.z + sp.backDir * gd * 0.5);
        grp.add(botDepth);
      }

      // Crossbar
      const bar = new THREE.Mesh(new THREE.BoxGeometry(gw + postR * 2, postR * 2, postR * 2), postMat);
      bar.position.set(0, gh, sp.z);
      bar.castShadow = true;
      grp.add(bar);

      this.colliders.push({
        id: `GoalBar_${sp.key}`,
        coverType: "goalpost",
        minX: -halfGW - postR,
        maxX: halfGW + postR,
        minY: gh - postR,
        maxY: gh + postR,
        minZ: sp.z - postR,
        maxZ: sp.z + postR,
        cx: 0,
        cy: gh,
        cz: sp.z,
        mesh: bar,
      });

      // Back crossbar & bottom bar
      const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, gw, 8), frameBackMat);
      backBar.rotation.z = Math.PI * 0.5;
      backBar.position.set(0, gh, backZ);
      grp.add(backBar);

      // Semi-transparent woven net (back, left, right, top)
      const netMat = new THREE.MeshStandardMaterial({
        map: netTex,
        color: 0xffffff,
        emissive: new THREE.Color(sp.color),
        emissiveIntensity: 0.06,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      const backNet = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), netMat);
      backNet.position.set(0, gh * 0.5, backZ);
      grp.add(backNet);

      const topNet = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd), netMat);
      topNet.rotation.x = Math.PI * 0.5;
      topNet.position.set(0, gh, sp.z + sp.backDir * gd * 0.5);
      grp.add(topNet);

      const leftNet = new THREE.Mesh(new THREE.PlaneGeometry(gd, gh), netMat);
      leftNet.rotation.y = Math.PI * 0.5;
      leftNet.position.set(-halfGW, gh * 0.5, sp.z + sp.backDir * gd * 0.5);
      grp.add(leftNet);

      const rightNet = new THREE.Mesh(new THREE.PlaneGeometry(gd, gh), netMat);
      rightNet.rotation.y = Math.PI * 0.5;
      rightNet.position.set(halfGW, gh * 0.5, sp.z + sp.backDir * gd * 0.5);
      grp.add(rightNet);

      // Solid invisible net-backstop colliders for character physics
      const minZ = Math.min(sp.z, backZ);
      const maxZ = Math.max(sp.z, backZ);
      this.colliders.push({
        id: `GoalBack_${sp.key}`,
        coverType: "goalnet",
        minX: -halfGW - 0.1,
        maxX: halfGW + 0.1,
        minY: 0,
        maxY: gh + 0.1,
        minZ: backZ - 0.12,
        maxZ: backZ + 0.12,
        cx: 0,
        cy: gh * 0.5,
        cz: backZ,
        mesh: backNet,
      });
      for (const sx of [-halfGW, halfGW]) {
        this.colliders.push({
          id: `GoalSide_${sp.key}_${sx > 0 ? "R" : "L"}`,
          coverType: "goalnet",
          minX: sx - 0.08,
          maxX: sx + 0.08,
          minY: 0,
          maxY: gh,
          minZ,
          maxZ,
          cx: sx,
          cy: gh * 0.5,
          cz: (minZ + maxZ) * 0.5,
          mesh: sx > 0 ? rightNet : leftNet,
        });
      }

      // Glowing target light strip above each goal for instant directional clarity
      const signMat = new THREE.MeshBasicMaterial({ color: sp.color });
      const signBar = new THREE.Mesh(new THREE.BoxGeometry(gw * 0.72, 0.16, 0.16), signMat);
      signBar.position.set(0, gh + 0.45, sp.z);
      grp.add(signBar);

      this.goalNets[sp.key] = { group: grp, netMat };
      this.worldGroup.add(grp);
    }
  }

  _buildStadiumBleachers() {
    // Stepped stylized spectator stands on East & West sides + floodlight towers
    const concreteMat = new THREE.MeshStandardMaterial({ color: "#475569", roughness: 0.85 });
    const seatColors = ["#0EA5E9", "#F43F5E", "#FACC15", "#10B981"];
    const seatMats = seatColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));

    for (const side of [-1, 1]) {
      const baseX = side * (this.halfW + 2.4);
      for (let tier = 0; tier < 4; tier++) {
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65 + tier * 0.55, 28), concreteMat);
        stepMesh.position.set(baseX + side * tier * 1.35, (0.65 + tier * 0.55) * 0.5, 0);
        stepMesh.receiveShadow = true;
        this.worldGroup.add(stepMesh);

        // Stylized colorful seat strips
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 27.2), seatMats[tier % seatMats.length]);
        strip.position.set(baseX + side * tier * 1.35 - side * 0.25, 0.72 + tier * 0.55, 0);
        this.worldGroup.add(strip);
      }
    }

    // 4 Corner Stadium Floodlight Pylons
    const poleMat = new THREE.MeshStandardMaterial({ color: "#64748B", metalness: 0.35, roughness: 0.5 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    const corners = [
      [-this.halfW - 1.2, -this.halfD - 1.2],
      [this.halfW + 1.2, -this.halfD - 1.2],
      [-this.halfW - 1.2, this.halfD + 1.2],
      [this.halfW + 1.2, this.halfD + 1.2],
    ];
    for (const [cx, cz] of corners) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 10.5, 8), poleMat);
      pole.position.set(cx, 5.25, cz);
      this.worldGroup.add(pole);

      const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 0.55), lampMat);
      head.position.set(cx, 10.4, cz);
      head.lookAt(0, 0, 0);
      this.worldGroup.add(head);
    }

    // Animated Stylized Low-Poly Cheering Crowd (InstancedMesh for 200+ FPS!)
    this._buildCheeringCrowd();

    // Live 3D Jumbotron Scoreboard Arch above Red Goal (-Z)
    this._buildJumbotron();

    // Glowing Sideline LED Sponsor Boards
    this._buildSidelineLedBoards();
  }

  _buildCheeringCrowd() {
    this.crowdCheerTimer = 0;
    this.crowdSpecs = [];
    const palette = [0x38bdf8, 0xf43f5e, 0xfacc15, 0x10b981, 0xa855f7, 0xf97316, 0xe2e8f0];
    const bodyGeo = new THREE.CapsuleGeometry(0.22, 0.32, 4, 8);
    const headGeo = new THREE.SphereGeometry(0.18, 8, 8);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const headMat = new THREE.MeshLambertMaterial({ color: 0xffd6b8 });

    for (const side of [-1, 1]) {
      const baseX = side * (this.halfW + 2.4);
      for (let tier = 0; tier < 4; tier++) {
        const x = baseX + side * tier * 1.35 - side * 0.22;
        const baseY = 1.05 + tier * 0.55;
        for (let z = -12.2; z <= 12.2; z += 1.65) {
          if (Math.random() < 0.14) continue; // Natural gaps in stands
          this.crowdSpecs.push({
            x,
            y: baseY,
            z: z + (Math.random() - 0.5) * 0.28,
            phase: Math.random() * Math.PI * 2,
            color: new THREE.Color(palette[Math.floor(Math.random() * palette.length)]),
          });
        }
      }
    }

    const count = this.crowdSpecs.length;
    this.crowdBodies = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
    this.crowdHeads = new THREE.InstancedMesh(headGeo, headMat, count);
    this._crowdDummy = new THREE.Object3D();

    for (let i = 0; i < count; i++) {
      const s = this.crowdSpecs[i];
      this.crowdBodies.setColorAt(i, s.color);
      this._crowdDummy.position.set(s.x, s.y, s.z);
      this._crowdDummy.updateMatrix();
      this.crowdBodies.setMatrixAt(i, this._crowdDummy.matrix);
      this._crowdDummy.position.set(s.x, s.y + 0.42, s.z);
      this._crowdDummy.updateMatrix();
      this.crowdHeads.setMatrixAt(i, this._crowdDummy.matrix);
    }
    this.crowdBodies.instanceMatrix.needsUpdate = true;
    this.crowdHeads.instanceMatrix.needsUpdate = true;
    if (this.crowdBodies.instanceColor) this.crowdBodies.instanceColor.needsUpdate = true;

    this.worldGroup.add(this.crowdBodies);
    this.worldGroup.add(this.crowdHeads);
  }

  _buildJumbotron() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 192;
    this.jumboCanvas = canvas;
    this.jumboCtx = canvas.getContext("2d");
    this.jumboTex = new THREE.CanvasTexture(canvas);
    this.jumboTex.colorSpace = THREE.SRGBColorSpace;
    this._lastJumboKey = "";

    const frameMat = new THREE.MeshStandardMaterial({ color: "#0F172A", roughness: 0.45, metalness: 0.35 });
    const grp = new THREE.Group();
    grp.position.set(0, 5.2, -(this.halfD + 0.65));

    // Support pillars
    for (const sx of [-4.4, 4.4]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.4, 0.32), frameMat);
      leg.position.set(sx, -2.6, 0);
      grp.add(leg);
    }

    const housing = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.2, 0.55), frameMat);
    grp.add(housing);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 2.75),
      new THREE.MeshBasicMaterial({ map: this.jumboTex })
    );
    screen.position.z = 0.29;
    grp.add(screen);

    this.worldGroup.add(grp);
    this.updateJumbotron(0, 0, "03:00", "");
  }

  updateJumbotron(blueScore, redScore, clockStr, bannerStr = "") {
    if (!this.jumboCtx) return;
    const key = `${blueScore}|${redScore}|${clockStr}|${bannerStr}`;
    if (key === this._lastJumboKey) return;
    this._lastJumboKey = key;

    const ctx = this.jumboCtx;
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, 512, 192);

    // Top bar
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(0, 0, 512, 42);
    ctx.fillStyle = "#FACC15";
    ctx.font = "900 22px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(bannerStr || "HIDE & THROW · HANDBALL CUP", 256, 22);

    // Blue & Red Score boxes
    ctx.fillStyle = "#0284C7";
    ctx.fillRect(24, 58, 165, 112);
    ctx.fillStyle = "#DC2626";
    ctx.fillRect(323, 58, 165, 112);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 20px Segoe UI, sans-serif";
    ctx.fillText("ĐỘI XANH", 106, 84);
    ctx.fillText("ĐỘI ĐỎ", 405, 84);

    ctx.font = "900 62px Segoe UI, sans-serif";
    ctx.fillText(String(blueScore), 106, 136);
    ctx.fillText(String(redScore), 405, 136);

    // Center clock
    ctx.fillStyle = "#FDE047";
    ctx.font = "900 30px Segoe UI, sans-serif";
    ctx.fillText(clockStr, 256, 114);
    ctx.fillStyle = "#94A3B8";
    ctx.font = "800 14px Segoe UI, sans-serif";
    ctx.fillText("CHẠM 5 BÀN", 256, 148);

    this.jumboTex.needsUpdate = true;
  }

  _buildSidelineLedBoards() {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 1024, 0);
    grad.addColorStop(0, "#0284C7");
    grad.addColorStop(0.5, "#0F172A");
    grad.addColorStop(1, "#E11D48");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 96);
    ctx.fillStyle = "#FACC15";
    ctx.font = "900 36px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★ HIDE & THROW HANDBALL CUP ★ CHUYỀN LÊN LỰC ★ NHỬ THỦ MÔN ★", 512, 48);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const ledMat = new THREE.MeshBasicMaterial({ map: tex });

    for (const side of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(24, 1.05), ledMat);
      board.position.set(side * (this.halfW - 0.04), 0.72, 0);
      board.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      this.worldGroup.add(board);
    }
  }

  triggerCrowdCheer(duration = 2.6) {
    this.crowdCheerTimer = Math.max(this.crowdCheerTimer || 0, duration);
  }

  triggerGoalFlash(goalKey) {
    this.goalFlashTimers[goalKey] = 1.8;
  }

  /**
   * Returns "red" if (x, z) is inside Red's 6m crease, "blue" if inside Blue's 6m crease, else null.
   */
  getCreaseAt(x, z, pad = 0) {
    const halfG = this.court.goalWidth * 0.5;
    const r = this.court.creaseRadius + pad;
    const clampedX = THREE.MathUtils.clamp(x, -halfG, halfG);

    // Red goal at -Z
    if (z >= this.court.redGoalZ - 0.15) {
      const dx = x - clampedX;
      const dz = z - this.court.redGoalZ;
      if (dx * dx + dz * dz < r * r) return "red";
    }
    // Blue goal at +Z
    if (z <= this.court.blueGoalZ + 0.15) {
      const dx = x - clampedX;
      const dz = z - this.court.blueGoalZ;
      if (dx * dx + dz * dz < r * r) return "blue";
    }
    return null;
  }

  /**
   * Push grounded outfield player smoothly outside both 6m goal creases.
   */
  pushOutOfCrease(pos, radius) {
    const halfG = this.court.goalWidth * 0.5;
    const targetR = this.court.creaseRadius + radius + 0.04;
    const clampedX = THREE.MathUtils.clamp(pos.x, -halfG, halfG);

    // Red crease (-Z)
    if (pos.z >= this.court.redGoalZ - 0.5) {
      const dx = pos.x - clampedX;
      const dz = Math.max(0.01, pos.z - this.court.redGoalZ);
      const d = Math.hypot(dx, dz);
      if (d < targetR) {
        pos.x = clampedX + (dx / d) * targetR;
        pos.z = this.court.redGoalZ + (dz / d) * targetR;
      }
    }
    // Blue crease (+Z)
    if (pos.z <= this.court.blueGoalZ + 0.5) {
      const dx = pos.x - clampedX;
      const dz = Math.min(-0.01, pos.z - this.court.blueGoalZ);
      const d = Math.hypot(dx, dz);
      if (d < targetR) {
        pos.x = clampedX + (dx / d) * targetR;
        pos.z = this.court.blueGoalZ + (dz / d) * targetR;
      }
    }
  }

  update(dt, elapsed) {
    if (!this.worldGroup.visible) return;
    for (const key of ["red", "blue"]) {
      if (this.goalFlashTimers[key] > 0) {
        this.goalFlashTimers[key] = Math.max(0, this.goalFlashTimers[key] - dt);
        const pulse = 0.35 + Math.abs(Math.sin(elapsed * 18)) * 0.65;
        if (this.goalNets[key]) {
          this.goalNets[key].netMat.emissiveIntensity = pulse;
        }
      } else if (this.goalNets[key]) {
        this.goalNets[key].netMat.emissiveIntensity = 0.06;
      }
    }

    // Animate stadium cheering crowd (throttled to ~30 FPS idle, ~60 FPS cheering for zero CPU stutter!)
    if (this.crowdBodies && this.crowdSpecs) {
      const cheering = this.crowdCheerTimer > 0;
      if (cheering) this.crowdCheerTimer = Math.max(0, this.crowdCheerTimer - dt);
      this._crowdAnimAccum = (this._crowdAnimAccum || 0) + dt;
      const interval = cheering ? 0.016 : 0.036;
      if (this._crowdAnimAccum < interval) return;
      this._crowdAnimAccum = 0;

      const amp = cheering ? 0.36 : 0.06;
      const freq = cheering ? 12.5 : 3.2;
      for (let i = 0; i < this.crowdSpecs.length; i++) {
        const s = this.crowdSpecs[i];
        const hop = Math.abs(Math.sin(elapsed * freq + s.phase)) * amp;
        this._crowdDummy.position.set(s.x, s.y + hop, s.z);
        this._crowdDummy.updateMatrix();
        this.crowdBodies.setMatrixAt(i, this._crowdDummy.matrix);
        this._crowdDummy.position.set(s.x, s.y + 0.42 + hop, s.z);
        this._crowdDummy.updateMatrix();
        this.crowdHeads.setMatrixAt(i, this._crowdDummy.matrix);
      }
      this.crowdBodies.instanceMatrix.needsUpdate = true;
      this.crowdHeads.instanceMatrix.needsUpdate = true;
    }
  }

  getFloorHeightAt() {
    return 0;
  }

  resolveHorizontalCollision(pos, radius, height) {
    const limX = this.halfW - radius;
    const limZ = this.halfD - radius;
    pos.x = Math.max(-limX, Math.min(limX, pos.x));
    pos.z = Math.max(-limZ, Math.min(limZ, pos.z));

    for (const c of this.colliders) {
      if (c.coverType === "boundary") continue;
      if (pos.y >= c.maxY - 0.1 || pos.y + height <= c.minY + 0.05) continue;
      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          pos.z += pos.z < 0 ? 0.3 : -0.3;
        }
      }
    }
  }

  raycastObstacles(origin, direction, maxDist) {
    let bestT = maxDist;
    let hitNormal = null;
    let hitPoint = null;
    let hitCollider = null;

    if (direction.y < -1e-5 && origin.y > 0) {
      const tFloor = -origin.y / direction.y;
      if (tFloor > 0 && tFloor < bestT) {
        bestT = tFloor;
        hitNormal = new THREE.Vector3(0, 1, 0);
        hitPoint = origin.clone().addScaledVector(direction, tFloor);
        hitCollider = { id: "Floor", coverType: "floor" };
      }
    }

    for (const c of this.colliders) {
      const hit = this._rayAABB(origin, direction, c, bestT);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        hitNormal = hit.normal;
        hitPoint = origin.clone().addScaledVector(direction, hit.t);
        hitCollider = c;
      }
    }

    if (!hitPoint) return null;
    return { distance: bestT, point: hitPoint, normal: hitNormal, collider: hitCollider };
  }

  _rayAABB(origin, dir, box, maxT) {
    let tmin = 0;
    let tmax = maxT;
    let nx = 0, ny = 0, nz = 0;
    const axes = [
      ["x", box.minX, box.maxX, 1, 0, 0],
      ["y", box.minY, box.maxY, 0, 1, 0],
      ["z", box.minZ, box.maxZ, 0, 0, 1],
    ];
    for (const [axis, bmin, bmax, ax, ay, az] of axes) {
      const o = origin[axis];
      const d = dir[axis];
      if (Math.abs(d) < 1e-7) {
        if (o < bmin || o > bmax) return null;
      } else {
        const inv = 1 / d;
        let t1 = (bmin - o) * inv;
        let t2 = (bmax - o) * inv;
        let sign = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          sign = 1;
        }
        if (t1 > tmin) {
          tmin = t1;
          nx = ax * sign;
          ny = ay * sign;
          nz = az * sign;
        }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
      }
    }
    if (tmin <= 1e-4) return null;
    return { t: tmin, normal: new THREE.Vector3(nx, ny, nz) };
  }

  hasLineOfSight() {
    return true;
  }

  tryPickupRock() {
    return false;
  }

  findNearbyAvailablePile() {
    return null;
  }
}

/**
 * Full 3v3 Handball Gameplay Controller:
 * - Shared 3D Handball physics, pickup, pass, dribble, power throw & Jump Shot
 * - Authentic 3-Step, 3.6-Second Hold, and 6m Goal Crease rules
 * - 2 Goalkeepers + 1 Blue AI Teammate + 2 Red AI Opponents
 */
export class HandballMatchController {
  constructor(game, arena, data, constants) {
    this.game = game;
    this.scene = game.scene;
    this.arena = arena;
    this.data = data;
    this.rules = data.rules;
    this.court = data.court;
    this.constants = constants;

    this.active = false;
    this.cameraStyle = "wide"; // "wide" | "broadcast"
    this.scores = { blue: 0, red: 0 };
    this.gkSaves = { blue: 0, red: 0 };
    this.playerGoals = 0;
    this.playerAssists = 0;
    this.playerGoalStreak = 0;
    this.timeLeft = this.rules.matchDurationSec;
    this.isGoldenGoal = false;
    this.goalPauseTimer = 0;
    this.whistleNotice = "";
    this.whistleTimer = 0;
    this.lastScorerTeam = null;

    // Ball state
    this.ballPos = new THREE.Vector3(0, this.rules.ballRadiusM, 0);
    this.ballVel = new THREE.Vector3(0, 0, 0);
    this.ballHolder = null;
    this.lastThrower = null;
    this.lastTouchTeam = null;
    this.lastPassFrom = null;
    this.throwIgnoreOwnerTimer = 0;
    this.isJumpShotBall = false;
    this.isFireballBall = false;
    this.overchargeTier = 0; // 0..3 built by passing between teammates!
    this.ballCurveAccelX = 0;
    this.fakeCooldown = 0;
    this.goalScoredThisPlay = false;
    this.ballTrailPts = [];

    // Arcade Sprint Dash & Steal State (zero step/hold penalty rules!)
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.stealCooldown = 0;
    this.dribbleAnimTimer = 0;

    // AI per-bot state
    this.aiStates = new Map();
    this.passCallTimer = 0;

    // Confetti & visual particles (pre-allocated shared geometries & cached materials — ZERO GC stutter!)
    this.particles = [];
    this._confettiGeo = new THREE.BoxGeometry(0.12, 0.12, 0.03);
    this._sparkGeo = new THREE.OctahedronGeometry(0.09, 0);
    this._particleMats = new Map();
    this._trailMaxPts = 14;
    this._trailPositions = new Float32Array(this._trailMaxPts * 3);

    // 3D Ball & Ground Indicator & Trajectory Arc
    this.visualGroup = new THREE.Group();
    this.visualGroup.visible = false;
    this.scene.add(this.visualGroup);

    this._buildBallVisuals();
    this._buildTrajectoryVisuals();
  }

  _buildBallVisuals() {
    const r = this.rules.ballRadiusM;
    const ballMat = new THREE.MeshStandardMaterial({
      map: createHandballTexture(),
      roughness: 0.42,
      metalness: 0.05,
      emissive: new THREE.Color("#F59E0B"),
      emissiveIntensity: 0.08,
    });
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 16), ballMat);
    this.ballMesh.castShadow = true;
    this.visualGroup.add(this.ballMesh);

    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(r * 1.4, 18),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.34, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.025;
    this.visualGroup.add(this.ballShadow);

    this.ballRing = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.56, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    this.ballRing.rotation.x = -Math.PI / 2;
    this.ballRing.position.y = 0.03;
    this.visualGroup.add(this.ballRing);

    // Dynamic 3D flying ball ribbon trail — pre-allocated Float32Array buffer (ZERO per-frame geometry allocation!)
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute("position", new THREE.BufferAttribute(this._trailPositions, 3));
    this.ballTrailMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
    this.ballTrailLine = new THREE.Line(trailGeo, this.ballTrailMat);
    this.ballTrailLine.frustumCulled = false;
    this.ballTrailLine.visible = false;
    this.visualGroup.add(this.ballTrailLine);
  }

  _getParticleMat(hex) {
    let mat = this._particleMats.get(hex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: hex });
      this._particleMats.set(hex, mat);
    }
    return mat;
  }

  toggleCameraStyle() {
    this.cameraStyle = this.cameraStyle === "wide" ? "broadcast" : "wide";
    this.game._spawnCombatPopup(
      this.cameraStyle === "broadcast" ? "📺 GÓC NHÌN SÂN ĐẤU (KHÔNG CẦN XOAY CHUỘT)" : "🎥 GÓC NHÌN TPS RỘNG",
      false
    );
    return this.cameraStyle;
  }

  _buildTrajectoryVisuals() {
    this.arcGroup = new THREE.Group();
    this.arcGroup.visible = false;
    this.visualGroup.add(this.arcGroup);

    this.arcDots = [];
    const dotGeo = new THREE.SphereGeometry(0.07, 8, 8);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
      const dot = new THREE.Mesh(dotGeo, mat);
      dot.visible = false;
      this.arcGroup.add(dot);
      this.arcDots.push(dot);
    }

    this.landingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.38, 22),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this.landingRing.visible = false;
    this.arcGroup.add(this.landingRing);
  }

  setVisible(visible) {
    this.active = !!visible;
    this.visualGroup.visible = !!visible;
    if (!visible) {
      this.arcGroup.visible = false;
      this._clearParticles();
    }
  }

  spawnParticipants(playerName, selectedHat, selectedHeroId) {
    const chars = [];
    this.aiStates.clear();

    const blueShirt = "#1982C4";
    const blueGkShirt = "#06D6A0";
    const redShirt = "#EF4444";
    const redGkShirt = "#F59E0B";

    const specs = [
      // BLUE TEAM (attacks -Z)
      {
        id: "player",
        name: playerName || "Bạn (P1)",
        isBot: false,
        team: "blue",
        hbRole: "player",
        numberLabel: 10,
        heroId: selectedHeroId || "aegis",
        spawn: this.data.spawns.blue[0],
        preset: { name: "Blue", shirt: blueShirt, shorts: "#0F172A", skin: "#FFD6B8", accent: "#38BDF8", hat: selectedHat || "headband" },
      },
      {
        id: "blue_wing",
        name: "Đồng Đội Cánh",
        isBot: true,
        team: "blue",
        hbRole: "wing",
        numberLabel: 7,
        heroId: "blink",
        spawn: this.data.spawns.blue[1],
        preset: { name: "BlueWing", shirt: blueShirt, shorts: "#0F172A", skin: "#F7C5A0", accent: "#FFFFFF", hat: "cap" },
      },
      {
        id: "blue_gk",
        name: "Thủ Môn Xanh",
        isBot: true,
        team: "blue",
        hbRole: "gk",
        numberLabel: 1,
        heroId: "aegis",
        spawn: this.data.spawns.blue[2],
        preset: { name: "BlueGK", shirt: blueGkShirt, shorts: "#1E293B", skin: "#FFDCC4", accent: "#FFFFFF", hat: "beanie" },
      },
      // RED TEAM (attacks +Z)
      {
        id: "red_back",
        name: "Đỏ Hậu Vệ",
        isBot: true,
        team: "red",
        hbRole: "back",
        numberLabel: 9,
        heroId: "aegis",
        spawn: this.data.spawns.red[0],
        preset: { name: "RedBack", shirt: redShirt, shorts: "#1E293B", skin: "#F7C5A0", accent: "#FACC15", hat: "spiky" },
      },
      {
        id: "red_wing",
        name: "Đỏ Tiền Cắm",
        isBot: true,
        team: "red",
        hbRole: "wing",
        numberLabel: 11,
        heroId: "hawkeye",
        spawn: this.data.spawns.red[1],
        preset: { name: "RedWing", shirt: redShirt, shorts: "#1E293B", skin: "#E6B48F", accent: "#FFFFFF", hat: "headband" },
      },
      {
        id: "red_gk",
        name: "Thủ Môn Đỏ",
        isBot: true,
        team: "red",
        hbRole: "gk",
        numberLabel: 12,
        heroId: "aegis",
        spawn: this.data.spawns.red[2],
        preset: { name: "RedGK", shirt: redGkShirt, shorts: "#1E293B", skin: "#FFD6B8", accent: "#0F172A", hat: "cap" },
      },
    ];

    for (const sp of specs) {
      const ch = new StylizedCharacter(
        this.scene,
        {
          id: sp.id,
          name: sp.name,
          isBot: sp.isBot,
          numberLabel: sp.numberLabel,
          heroId: sp.heroId,
          preset: sp.preset,
        },
        this.constants
      );
      ch.team = sp.team;
      ch.hbRole = sp.hbRole;
      ch.hbHomeSpawn = sp.spawn;
      ch.rocks = 0; // Hide rock visual in hand; handball is rendered separately
      ch.spawnProtection = 0;
      ch.position.set(sp.spawn.x, sp.spawn.y || 0, sp.spawn.z);
      ch.yaw = THREE.MathUtils.degToRad(sp.spawn.yawDeg);
      ch.pitch = 0;
      if (sp.hbRole === "gk") {
        ch.equipGoalkeeperGloves(sp.team === "blue" ? "#38BDF8" : "#FACC15", "#0F172A");
      }
      chars.push(ch);

      if (sp.isBot) {
        this.aiStates.set(ch.id, {
          shootDecisionTimer: 0.5 + Math.random() * 0.6,
          dribbleTimer: 0.7 + Math.random() * 0.5,
          wanderOffset: (Math.random() - 0.5) * 4.5,
          wanderRefresh: 1.5,
          gkSaveCooldown: 0,
          gkDiveCooldown: 0,
          gkAimError: 0,
          gkErrorRefresh: 0,
          stealCooldown: 0,
        });
      }
    }

    this.resetMatchState(chars);
    return chars;
  }

  resetMatchState(characters) {
    this.scores = { blue: 0, red: 0 };
    this.gkSaves = { blue: 0, red: 0 };
    this.playerGoals = 0;
    this.playerAssists = 0;
    this.playerGoalStreak = 0;
    this.timeLeft = this.rules.matchDurationSec;
    this.isGoldenGoal = false;
    this.goalPauseTimer = 0;
    this.whistleNotice = "";
    this.whistleTimer = 0;
    this.lastScorerTeam = null;
    this.stealCooldown = 0;
    this._clearParticles();
    // Start with the ball in the player's hands so they immediately feel in control!
    this.resetPositionsForThrowOff(characters, "blue");
  }

  resetPositionsForThrowOff(characters, possessionTeam = "center") {
    this.ballHolder = null;
    this.lastThrower = null;
    this.lastPassFrom = null;
    this.throwIgnoreOwnerTimer = 0;
    this.isJumpShotBall = false;
    this.isFireballBall = false;
    this.overchargeTier = 0;
    this.ballCurveAccelX = 0;
    this.fakeCooldown = 0;
    this.goalScoredThisPlay = false;
    this.ballTrailPts = [];
    if (this.ballTrailLine) this.ballTrailLine.visible = false;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dribbleAnimTimer = 0;
    this.arcGroup.visible = false;

    for (const c of characters) {
      const sp = c.hbHomeSpawn || { x: 0, y: 0, z: 0, yawDeg: 0 };
      c.position.set(sp.x, sp.y || 0, sp.z);
      c.velocity.set(0, 0, 0);
      c.yaw = THREE.MathUtils.degToRad(sp.yawDeg);
      c.pitch = 0;
      c.onGround = true;
      c.crouching = false;
      c.isCharging = false;
      c.chargeAlpha = 0;
      c.rocks = 0;
      c.alive = true;
      c.spawnProtection = 0;
      c.gkDiveTimer = 0;
      c.gkReadyStance = false;
    }

    if (possessionTeam === "blue") {
      const p = characters.find((c) => c.id === "player");
      if (p) {
        p.position.set(0, 0, 1.8);
        this._giveBallTo(p);
        return;
      }
    } else if (possessionTeam === "red") {
      const rb = characters.find((c) => c.id === "red_back");
      if (rb) {
        rb.position.set(0, 0, -2.0);
        this._giveBallTo(rb);
        return;
      }
    }

    // Center neutral tip-off drop
    this.ballPos.set(0, 1.35, 0);
    this.ballVel.set(0, 1.5, 0);
  }

  _giveBallTo(char) {
    if (this.ballHolder && this.ballHolder !== char) {
      this.ballHolder.isCharging = false;
      this.ballHolder.chargeAlpha = 0;
    }
    const sameTeamPass = !!(this.lastPassFrom && this.lastPassFrom.team === char.team && this.lastPassFrom !== char);
    if (sameTeamPass) {
      this.overchargeTier = Math.min(3, (this.overchargeTier || 0) + 1);
      if (char.team === "blue") {
        this.game.sound.playOverchargePass(this.overchargeTier);
        const tierLabel =
          this.overchargeTier >= 3
            ? "🌟 OVERCHARGE MAX! (XUYÊN THỦ MÔN!)"
            : this.overchargeTier === 2
            ? "🔥 CHUYỀN LÊN LỰC CẤP 2! (+28%)"
            : "⚡ CHUYỀN LÊN LỰC CẤP 1! (+15%)";
        this.game._spawnCombatPopup(tierLabel, this.overchargeTier >= 2);
      }
    } else if (this.lastTouchTeam && this.lastTouchTeam !== char.team) {
      this.overchargeTier = 0;
    }

    this.ballHolder = char;
    this.lastTouchTeam = char.team;
    this.dribbleAnimTimer = 0;
    this.isJumpShotBall = false;
    this.isFireballBall = false;
    this.ballCurveAccelX = 0;
    this.goalScoredThisPlay = false;
    this.ballTrailPts = [];
    if (this.ballTrailLine) this.ballTrailLine.visible = false;

    const st = this.aiStates.get(char.id);
    if (st) {
      st.shootDecisionTimer = char.hbRole === "gk" ? 0.55 : 0.45 + Math.random() * 0.45;
      st.dribbleTimer = 0.65;
    }
  }

  isPlayerHolding(player) {
    return this.ballHolder === player;
  }

  /**
   * Player initiates shot charge (LMB down) or Steal/Block attempt if without ball.
   */
  handlePlayerPrimaryDown(player, characters) {
    if (this.goalPauseTimer > 0) return;
    if (this.ballHolder === player) {
      player.isCharging = true;
      player.chargeAlpha = 0;
      this.game.fullChargeDingPlayed = false;
    } else {
      this.attemptStealOrBlock(player, characters);
    }
  }

  /**
   * Player releases shot (LMB up).
   */
  handlePlayerPrimaryUp(player, aimMuzzle, aimDir, strafeCurveSign = 0) {
    if (!player.isCharging) return;
    const charge = player.chargeAlpha;
    player.isCharging = false;
    player.chargeAlpha = 0;
    this.arcGroup.visible = false;

    if (this.ballHolder !== player || this.goalPauseTimer > 0) return;

    const isJumpShot = !player.onGround && player.position.y > 0.18;
    const tier = this.overchargeTier || 0;
    const isFireball = !!(this.game.powerups && this.game.powerups.buffs.fireball) || tier >= 3;
    if (this.game.powerups && this.game.powerups.buffs.fireball) {
      this.game.powerups.buffs.fireball = false;
    }

    const baseSpeed = THREE.MathUtils.lerp(
      this.rules.minThrowSpeedMps,
      this.rules.maxThrowSpeedMps,
      THREE.MathUtils.clamp(charge, 0, 1)
    );
    const ocBoost = tier === 3 ? 1.38 : tier === 2 ? 1.26 : tier === 1 ? 1.14 : 1.0;
    let speed = baseSpeed * ocBoost;
    if (isJumpShot) speed *= this.rules.jumpShotBoost;
    if (isFireball && tier < 3) speed *= 1.28;

    const curveAccelX = Math.abs(strafeCurveSign) > 0.1 ? strafeCurveSign * 10.5 : 0;
    this.overchargeTier = 0;

    this._launchBall(player, aimMuzzle, aimDir, speed, isJumpShot, false, isFireball, curveAccelX);
    if (isFireball) {
      this.game._spawnCombatPopup(
        tier >= 3 ? "🌟 CÚ NÉM OVERCHARGE MAX!" : "🔥 SIÊU BÓNG LỬA! XUYÊN THỦ MÔN!",
        true
      );
      this.game.sound.playEmpowerActivate();
    } else if (Math.abs(curveAccelX) > 1) {
      this.game._spawnCombatPopup("🌀 NÉM XOÁY VÒNG CUNG!", true);
      this.game.sound.playCurveThrow();
    } else if (isJumpShot) {
      this.game._spawnCombatPopup("SIÊU CÚ NÉM! ⚡", true);
    }
  }

  /**
   * Pump Fake / Nhử Thủ Môn (RMB while charging, or key X):
   * Fakes a throw without releasing the ball — baits the opposing Pro Goalkeeper into diving prematurely!
   */
  handlePlayerFake(player, characters) {
    if (this.goalPauseTimer > 0 || this.ballHolder !== player || this.fakeCooldown > 0) return false;
    this.fakeCooldown = 1.35;
    player.isCharging = false;
    player.chargeAlpha = 0;
    this.arcGroup.visible = false;
    player.triggerThrowImpulse();
    this.game.sound.playFakeWhoosh();

    // Bait Red GK into diving prematurely if within shooting range!
    const redGk = characters.find((c) => c.team === "red" && c.hbRole === "gk");
    let baited = false;
    if (redGk && player.position.distanceTo(redGk.position) < 15.0 && redGk.gkDiveTimer <= 0) {
      const fakeDir = redGk.position.x >= 0 ? -1 : 1;
      redGk.velocity.x = fakeDir * 10.8;
      redGk.velocity.y = 2.6;
      redGk.onGround = false;
      redGk.gkDiveTimer = 0.68;
      redGk.gkDiveDir = -fakeDir;
      const st = this.aiStates.get(redGk.id);
      if (st) st.gkDiveCooldown = 1.4;
      baited = true;
    }
    this.game._spawnCombatPopup(
      baited ? "🎭 ĐỘNG TÁC GIẢ! THỦ MÔN BỊ LỪA!" : "🎭 ĐỘNG TÁC GIẢ (PUMP FAKE)!",
      baited
    );
    return true;
  }

  /**
   * Player RMB or E: Pass to teammate if holding ball, else Call for Pass if teammate holds it!
   */
  handlePlayerPassOrCall(player, characters) {
    if (this.goalPauseTimer > 0) return;
    if (this.ballHolder === player) {
      const mate = characters.find((c) => c.team === player.team && c !== player && c.hbRole !== "gk")
        || characters.find((c) => c.team === player.team && c !== player);
      if (!mate) return;
      player.isCharging = false;
      player.chargeAlpha = 0;
      this.arcGroup.visible = false;

      const muzzle = player.getThrowMuzzleWorldPosition();
      const leadTarget = mate.position.clone().addScaledVector(mate.velocity, 0.25);
      leadTarget.y = 1.15;
      const dist = muzzle.distanceTo(leadTarget);
      const flightT = Math.min(0.85, dist / this.rules.passSpeedMps);
      const vel = new THREE.Vector3(
        (leadTarget.x - muzzle.x) / Math.max(0.12, flightT),
        (leadTarget.y - muzzle.y + 0.5 * this.rules.throwGravityMps2 * flightT * flightT) / Math.max(0.12, flightT),
        (leadTarget.z - muzzle.z) / Math.max(0.12, flightT)
      );
      const speed = vel.length();
      this._launchBall(player, muzzle, vel.normalize(), Math.min(22, speed), false, true);
      this.game._spawnCombatPopup("CHUYỀN BÓNG!", false);
    } else if (this.ballHolder && this.ballHolder.team === player.team) {
      this.passCallTimer = 1.6;
      this.game._spawnCombatPopup("XIN BÓNG!", false);
      this.game.sound.playUiClick();
    }
  }

  /**
   * Player Shift or Q: Arcade Sprint Dash! Fast burst forward with or without the ball!
   */
  triggerPlayerDash(player) {
    if (this.goalPauseTimer > 0 || !player || this.dashCooldown > 0) return;
    this.dashTimer = this.rules.dashDurationSec || 0.42;
    this.dashCooldown = this.rules.dashCooldownSec || 2.0;

    // Immediate burst impulse in movement or facing direction
    const spd = Math.hypot(player.velocity.x, player.velocity.z);
    let dx = Math.sin(player.yaw);
    let dz = Math.cos(player.yaw);
    if (spd > 0.6) {
      dx = player.velocity.x / spd;
      dz = player.velocity.z / spd;
    }
    const burst = this.constants.player.walkSpeedMps * (this.rules.dashSpeedBoost || 1.65);
    player.velocity.x = dx * burst;
    player.velocity.z = dz * burst;
    player.squashZ = 1.15;
    player.squashVel = -1.4;
    this.game.sound.playJump();
    this.game._spawnCombatPopup("TĂNG TỐC! 💨", false);
  }

  getPlayerMoveSpeedMultiplier() {
    let m = this.dashTimer > 0 ? (this.rules.dashSpeedBoost || 1.65) : 1.12;
    if (this.game.powerups && this.game.powerups.buffs.turbo > 0) {
      m *= 1.32;
    }
    return m;
  }

  /**
   * Player F or LMB without ball: Defensive Steal / Block lunge!
   */
  attemptStealOrBlock(actor, characters) {
    if (actor === this.game.player && this.stealCooldown > 0) return;
    if (actor === this.game.player) {
      this.stealCooldown = this.rules.stealCooldownSec;
    }

    // Melee Body-Check / Punch Tackle lunge!
    const fwdX = Math.sin(actor.yaw);
    const fwdZ = Math.cos(actor.yaw);
    actor.velocity.x += fwdX * 4.6;
    actor.velocity.z += fwdZ * 4.6;
    actor.meleeComboStep = actor.meleeComboStep === 1 ? 2 : 1;
    actor.meleeTimer = 0.22;
    this.game.sound.playPunchSwing(actor.meleeComboStep);

    // Check melee tackle against ANY nearby opponent (knocks them back + steals ball if holding!)
    const magnetOn = actor === this.game.player && this.game.powerups && this.game.powerups.buffs.magnet > 0;
    const reach = magnetOn ? this.rules.stealReachM + 1.4 : this.rules.stealReachM;
    for (const opp of characters) {
      if (opp.team === actor.team || opp.hbRole === "gk") continue;
      const dist = actor.position.distanceTo(opp.position);
      if (dist <= reach) {
        const push = new THREE.Vector3(opp.position.x - actor.position.x, 0, opp.position.z - actor.position.z);
        if (push.lengthSq() > 1e-4) push.normalize();
        else push.set(fwdX, 0, fwdZ);
        opp.velocity.x += push.x * 7.5;
        opp.velocity.z += push.z * 7.5;
        opp.velocity.y = Math.max(opp.velocity.y, 2.6);
        opp.onGround = false;
        opp.hitFlashTimer = 0.20;
        opp.stunTimer = 0.55;
        opp.squashZ = 0.78;
        this._spawnSaveSparks(
          new THREE.Vector3(opp.position.x, opp.position.y + 1.0, opp.position.z),
          0xfde047
        );
        this.game.sound.playPunchHit(this.ballHolder === opp);

        if (this.ballHolder === opp) {
          this._giveBallTo(actor);
          if (actor === this.game.player) {
            this.game._spawnCombatPopup("🥊 ĐẤM CƯỚP BÓNG!", true);
          }
        } else if (actor === this.game.player) {
          this.game._spawnCombatPopup("🥊 ĐẨY VĂNG ĐỐI THỦ!", false);
        }
        return true;
      }
    }

    // Also allow intercepting a nearby flying ball
    if (!this.ballHolder && actor.position.distanceTo(this.ballPos) <= 2.4) {
      this._giveBallTo(actor);
      this.game.sound.playPickup();
      if (actor === this.game.player) {
        this.game._spawnCombatPopup("BẮT GỌN BÓNG! ✋", true);
      }
      return true;
    }
    return false;
  }

  _launchBall(thrower, origin, dir, speed, isJumpShot, isPass, isFireball = false, curveAccelX = 0) {
    this.lastThrower = thrower;
    this.lastPassFrom = isPass ? thrower : null;
    this.lastTouchTeam = thrower.team;
    this.ballHolder = null;
    this.throwIgnoreOwnerTimer = 0.22;
    this.isJumpShotBall = !!isJumpShot;
    this.isFireballBall = !!isFireball;
    this.ballCurveAccelX = curveAccelX || 0;
    this.ballTrailPts = [origin.clone()];

    this.ballPos.copy(origin);
    this.ballVel.copy(dir).normalize().multiplyScalar(speed);

    thrower.triggerThrowImpulse();
    this.game.sound.playThrow(isFireball || isJumpShot ? 1.0 : Math.min(1, speed / this.rules.maxThrowSpeedMps));
  }

  _triggerWhistleViolation(reasonText, awardTeam, characters) {
    this.game.sound.playWhistle();
    this.whistleNotice = reasonText;
    this.whistleTimer = 2.0;
    this.game._spawnCombatPopup(reasonText, false);

    // Award ball to opponent goalkeeper or nearest opponent field player
    const candidates = characters.filter((c) => c.team === awardTeam);
    let recipient = candidates.find((c) => c.hbRole === "gk") || candidates[0];
    if (reasonText.includes("3 bước") || reasonText.includes("3 giây")) {
      const fieldOpp = candidates
        .filter((c) => c.hbRole !== "gk")
        .sort((a, b) => a.position.distanceTo(this.ballPos) - b.position.distanceTo(this.ballPos))[0];
      if (fieldOpp) recipient = fieldOpp;
    }
    if (recipient) {
      this._giveBallTo(recipient);
    }
  }

  update(dt, elapsed, characters, player, difficulty) {
    if (!this.active) return;

    this._updateParticles(dt);

    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.fakeCooldown > 0) this.fakeCooldown = Math.max(0, this.fakeCooldown - dt);
    if (this.dribbleAnimTimer > 0) this.dribbleAnimTimer = Math.max(0, this.dribbleAnimTimer - dt);
    if (this.stealCooldown > 0) this.stealCooldown = Math.max(0, this.stealCooldown - dt);
    if (this.throwIgnoreOwnerTimer > 0) this.throwIgnoreOwnerTimer = Math.max(0, this.throwIgnoreOwnerTimer - dt);
    if (this.passCallTimer > 0) this.passCallTimer = Math.max(0, this.passCallTimer - dt);
    if (this.whistleTimer > 0) this.whistleTimer = Math.max(0, this.whistleTimer - dt);

    // Goal celebration pause countdown
    if (this.goalPauseTimer > 0) {
      this.goalPauseTimer -= dt;
      this._updateFreeBallPhysics(dt, characters, false);
      this._syncBallVisuals(dt, elapsed);
      if (this.goalPauseTimer <= 0) {
        // Check match end
        if (this._checkMatchEnd(characters)) return;
        const kickoffTeam = this.lastScorerTeam === "blue" ? "red" : "blue";
        this.resetPositionsForThrowOff(characters, kickoffTeam);
        this.game.sound.playWhistle();
      }
      return;
    }

    // Match clock
    if (!this.isGoldenGoal) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        if (this.scores.blue !== this.scores.red) {
          this._finishMatch();
          return;
        } else {
          this.isGoldenGoal = true;
          this.whistleNotice = "BÀN THẮNG VÀNG! (GOLDEN GOAL)";
          this.whistleTimer = 3.0;
          this.game.sound.playWhistle();
        }
      }
    }

    // Keep GK in extended goal box & only gently prevent outfield players from clipping into keeper
    for (const c of characters) {
      if (c.hbRole === "gk") {
        const goalZ = c.team === "blue" ? this.court.blueGoalZ : this.court.redGoalZ;
        const minZ = c.team === "blue" ? goalZ - 4.6 : goalZ + 0.42;
        const maxZ = c.team === "blue" ? goalZ - 0.42 : goalZ + 4.6;
        c.position.x = THREE.MathUtils.clamp(c.position.x, -3.6, 3.6);
        c.position.z = THREE.MathUtils.clamp(c.position.z, minZ, maxZ);
      } else {
        const crease = this.arena.getCreaseAt(c.position.x, c.position.z, 0.12);
        if (crease && c.onGround) {
          this.arena.pushOutOfCrease(c.position, this.constants.player.capsuleRadiusM);
        }
      }
    }

    // Subtle visual bounce while running with the ball (purely cosmetic, ZERO step/time penalties!)
    if (this.ballHolder && this.ballHolder.onGround && !this.ballHolder.isCharging) {
      const hSpeed = Math.hypot(this.ballHolder.velocity.x, this.ballHolder.velocity.z);
      if (hSpeed > 2.0 && this.dribbleAnimTimer <= 0) {
        this.dribbleAnimTimer = 0.28;
      }
    }

    // Update AI bots (teammates, opponents, goalkeepers)
    this._updateHandballAI(dt, characters, player, difficulty);

    // Update Ball position (held or flying/bouncing)
    if (this.ballHolder) {
      const handPos = this.ballHolder.getThrowMuzzleWorldPosition();
      if (this.dribbleAnimTimer > 0) {
        // Bouncing dribble down to court floor and back to hand
        const p = 1 - this.dribbleAnimTimer / 0.28;
        const dip = Math.sin(p * Math.PI);
        this.ballPos.set(
          handPos.x,
          THREE.MathUtils.lerp(handPos.y, this.rules.ballRadiusM + 0.02, dip),
          handPos.z
        );
      } else {
        this.ballPos.copy(handPos);
      }
      this.ballVel.set(0, 0, 0);
    } else {
      this._updateFreeBallPhysics(dt, characters, true);
    }

    this._syncBallVisuals(dt, elapsed);
  }

  _updateFreeBallPhysics(dt, characters, allowGameplayEvents) {
    const r = this.rules.ballRadiusM;
    const prevPos = this.ballPos.clone();

    // Gravity, Curve spin & integrate
    this.ballVel.y -= this.rules.throwGravityMps2 * dt;
    if (Math.abs(this.ballCurveAccelX) > 0.1 && this.ballPos.y > r + 0.05) {
      this.ballVel.x += this.ballCurveAccelX * dt;
    }
    // Magnet power-up gently pulls loose balls toward the local player!
    if (
      allowGameplayEvents &&
      this.game.player &&
      this.game.powerups &&
      this.game.powerups.buffs.magnet > 0 &&
      this.throwIgnoreOwnerTimer <= 0
    ) {
      const toPlayer = new THREE.Vector3().subVectors(this.game.player.position, this.ballPos);
      toPlayer.y = 0.6 - this.ballPos.y;
      const d = toPlayer.length();
      if (d > 0.4 && d < 6.0) {
        this.ballVel.addScaledVector(toPlayer.normalize(), 24 * dt);
      }
    }
    this.ballPos.addScaledVector(this.ballVel, dt);

    // Floor bounce
    if (this.ballPos.y <= r) {
      this.ballPos.y = r;
      if (Math.abs(this.ballVel.y) > 1.8) {
        this.ballVel.y = -this.ballVel.y * 0.62;
        this.ballVel.x *= 0.86;
        this.ballVel.z *= 0.86;
        this.game.sound.playBallBounce(Math.min(1, Math.abs(this.ballVel.y) / 10));
      } else {
        this.ballVel.y = 0;
        const damp = Math.exp(-2.8 * dt);
        this.ballVel.x *= damp;
        this.ballVel.z *= damp;
      }
    }

    // 1. SWEPT-SEGMENT GOALKEEPER SAVE CHECK *BEFORE* GOAL LINE DETECTION (prevents fast shots tunneling through GK!)
    if (allowGameplayEvents && !this.goalScoredThisPlay) {
      if (this._checkGoalkeeperSave(prevPos, this.ballPos, characters)) {
        return;
      }
    }

    // 2. Goal detection BEFORE wall/net bounce
    if (allowGameplayEvents && !this.goalScoredThisPlay) {
      const halfGW = this.court.goalWidth * 0.5 - r * 0.5;
      const gh = this.court.goalHeight - r * 0.4;

      // Crossed RED goal line (-Z) -> BLUE scores!
      if (
        prevPos.z >= this.court.redGoalZ &&
        this.ballPos.z < this.court.redGoalZ &&
        Math.abs(this.ballPos.x) < halfGW &&
        this.ballPos.y > 0 &&
        this.ballPos.y < gh
      ) {
        this._scoreGoal("blue", characters);
      }
      // Crossed BLUE goal line (+Z) -> RED scores!
      else if (
        prevPos.z <= this.court.blueGoalZ &&
        this.ballPos.z > this.court.blueGoalZ &&
        Math.abs(this.ballPos.x) < halfGW &&
        this.ballPos.y > 0 &&
        this.ballPos.y < gh
      ) {
        this._scoreGoal("red", characters);
      }
    }

    // Outer arena bounds bounce
    const limX = this.arena.halfW - r;
    const limZ = this.arena.halfD - r;
    if (this.ballPos.x < -limX) {
      this.ballPos.x = -limX;
      this.ballVel.x = Math.abs(this.ballVel.x) * 0.65;
      this.game.sound.playBounce();
    } else if (this.ballPos.x > limX) {
      this.ballPos.x = limX;
      this.ballVel.x = -Math.abs(this.ballVel.x) * 0.65;
      this.game.sound.playBounce();
    }
    if (this.ballPos.z < -limZ) {
      this.ballPos.z = -limZ;
      this.ballVel.z = Math.abs(this.ballVel.z) * 0.5;
      this.game.sound.playBounce();
    } else if (this.ballPos.z > limZ) {
      this.ballPos.z = limZ;
      this.ballVel.z = -Math.abs(this.ballVel.z) * 0.5;
      this.game.sound.playBounce();
    }

    // Goalpost & Net collisions
    const segDelta = new THREE.Vector3().subVectors(this.ballPos, prevPos);
    const segLen = segDelta.length();
    if (segLen > 1e-4) {
      const segDir = segDelta.clone().divideScalar(segLen);
      for (const c of this.arena.colliders) {
        if (c.coverType !== "goalpost" && c.coverType !== "goalnet") continue;
        const hit = this.arena._rayAABB(prevPos, segDir, c, segLen + r);
        if (hit) {
          this.ballPos.copy(prevPos).addScaledVector(segDir, Math.max(0, hit.t - r * 0.8));
          const rest = c.coverType === "goalnet" ? 0.22 : 0.72;
          const vn = this.ballVel.dot(hit.normal);
          if (vn < 0) {
            this.ballVel.addScaledVector(hit.normal, -(1 + rest) * vn);
            if (c.coverType === "goalpost") {
              this.game.sound.playShieldBlock();
            }
          }
          break;
        }
      }
    }

    if (!allowGameplayEvents || this.goalScoredThisPlay) return;

    // Outfield player catch check (Goalkeepers already checked via swept-segment save BEFORE goal line!)
    for (const c of characters) {
      if (c.hbRole === "gk") continue;
      if (c === this.lastThrower && this.throwIgnoreOwnerTimer > 0) continue;

      const bodyCenter = new THREE.Vector3(c.position.x, c.position.y + 1.0, c.position.z);
      const dist = bodyCenter.distanceTo(this.ballPos);

      // Super-generous catch reach for local player (2.0m) so picking up loose balls & passes feels effortless!
      const catchReach = c === this.game.player ? 2.0 : 0.95;
      if (dist <= catchReach && this.ballPos.y <= 2.45) {
        this._giveBallTo(c);
        this.game.sound.playPickup();
        return;
      }
    }
  }

  /**
   * Continuous swept-segment Goalkeeper Save / Parry / Scoop detection.
   * Runs BEFORE goal-line check so fast 30 m/s shots can NEVER tunnel through a diving keeper!
   */
  _checkGoalkeeperSave(prevPos, currPos, characters) {
    const ballSpeed = this.ballVel.length();
    const segZ = currPos.z - prevPos.z;

    for (const gk of characters) {
      if (gk.hbRole !== "gk") continue;
      if (gk === this.lastThrower && this.throwIgnoreOwnerTimer > 0) continue;

      // Fireball power-up blasts straight through Red GK!
      if (this.isFireballBall && gk.team === "red" && this.lastTouchTeam === "blue") {
        continue;
      }

      // Find exact point along prevPos -> currPos closest to GK's Z plane
      let t = 1.0;
      if (Math.abs(segZ) > 1e-4) {
        t = THREE.MathUtils.clamp((gk.position.z - prevPos.z) / segZ, 0, 1);
      }
      const pt = new THREE.Vector3().lerpVectors(prevPos, currPos, t);

      const isDiving = gk.gkDiveTimer > 0;
      const facingZ = gk.team === "blue" ? -1 : 1;

      // Wide athletic arms-out reach (even wider during a full-stretch flying dive!)
      const reachX = isDiving ? 1.48 : 0.96;
      const reachZ = isDiving ? 0.82 : 0.68;
      const minY = Math.max(0, gk.position.y - 0.15);
      const maxY = gk.position.y + (isDiving ? 2.38 : 2.15);

      const dx = pt.x - gk.position.x;
      const dz = Math.abs(pt.z - gk.position.z);

      if (Math.abs(dx) <= reachX && dz <= reachZ && pt.y >= minY && pt.y <= maxY) {
        const isIncomingShot = ballSpeed > 7.5 && this.lastTouchTeam !== gk.team;
        if (isIncomingShot) {
          this.gkSaves[gk.team] = (this.gkSaves[gk.team] || 0) + 1;
          gk.squashZ = 0.74;
          gk.squashVel = 2.0;

          // Spectacular Flying Parry on hard / wide / jump shots vs Clean Heroic Catch on central shots!
          const shouldParry = ballSpeed > 22.0 || this.isJumpShotBall || Math.abs(dx) > 0.78;
          if (shouldParry) {
            this.ballPos.copy(pt);
            this.ballPos.z += facingZ * 0.45;
            const outSide = Math.abs(dx) > 0.12 ? Math.sign(dx) : (Math.random() < 0.5 ? -1 : 1);
            this.ballVel.set(
              outSide * (5.2 + Math.random() * 4.2),
              4.2 + Math.random() * 2.4,
              facingZ * (8.5 + Math.random() * 4.5)
            );
            this.lastThrower = gk;
            this.lastTouchTeam = gk.team;
            this.throwIgnoreOwnerTimer = 0.28;
            this.isJumpShotBall = false;
            this.isFireballBall = false;
            this.game.sound.playSuperSave();
            this.arena.triggerCrowdCheer(1.4);
            this._spawnSaveSparks(pt, gk.team === "blue" ? 0x38bdf8 : 0xfacc15);
            this.game._spawnCombatPopup(
              gk.team === "blue"
                ? "🧤 THỦ MÔN XANH BAY NGƯỜI ĐẨY BÓNG!"
                : "🧤 THỦ MÔN ĐỎ SIÊU CỨU THUA!",
              true
            );
          } else {
            this.game.sound.playSave();
            this._spawnSaveSparks(pt, gk.team === "blue" ? 0x38bdf8 : 0xfacc15);
            this.game._spawnCombatPopup(
              gk.team === "blue" ? "🧤 THỦ MÔN XANH BẮT DÍNH!" : "🧤 THỦ MÔN ĐỎ BẮT GỌN!",
              false
            );
            this._giveBallTo(gk);
          }
          return true;
        } else {
          // Scoop up slow/loose ball cleanly inside keeper box
          this._giveBallTo(gk);
          this.game.sound.playPickup();
          return true;
        }
      }
    }
    return false;
  }

  _spawnSaveSparks(origin, colorHex) {
    const colors = [colorHex, 0xffffff];
    while (this.particles.length > 48) {
      const old = this.particles.shift();
      this.visualGroup.remove(old.mesh);
    }
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(this._sparkGeo, this._getParticleMat(colors[i % 2]));
      mesh.position.copy(origin);
      this.visualGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 8.5,
          2.0 + Math.random() * 5.0,
          (Math.random() - 0.5) * 8.5
        ),
        life: 0.42 + Math.random() * 0.22,
      });
    }
  }

  _scoreGoal(scoringTeam, characters) {
    this.goalScoredThisPlay = true;
    this.scores[scoringTeam] += 1;
    this.lastScorerTeam = scoringTeam;
    this.goalPauseTimer = 2.4;

    const goalKey = scoringTeam === "blue" ? "red" : "blue";
    this.arena.triggerGoalFlash(goalKey);
    this.arena.triggerCrowdCheer(3.0);
    this.game.sound.playGoalFanfare();
    this.game.sound.playCrowdCheer();

    const scorer = this.lastThrower && this.lastThrower.team === scoringTeam ? this.lastThrower : null;
    if (scorer === this.game.player) {
      this.playerGoals += 1;
      this.playerGoalStreak += 1;
    } else {
      if (scoringTeam === "red") this.playerGoalStreak = 0;
      if (this.lastPassFrom === this.game.player && scoringTeam === "blue") {
        this.playerAssists += 1;
      }
    }

    const scorerName = scorer ? scorer.name : scoringTeam === "blue" ? "Đội Xanh" : "Đội Đỏ";
    const tag = this.isFireballBall
      ? " 🔥 SIÊU BÓNG LỬA!"
      : this.isJumpShotBall
      ? " ⚡ SIÊU NÉM!"
      : "";
    const streakTag =
      scorer === this.game.player && this.playerGoalStreak >= 3
        ? " · 👑 HAT-TRICK!"
        : scorer === this.game.player && this.playerGoalStreak === 2
        ? " · 🔥 CÚ ĐÚP!"
        : "";
    this.whistleNotice = `VÀO! ${scorerName.toUpperCase()} GHI BÀN!${tag}${streakTag}`;
    this.whistleTimer = 2.3;

    this.game._spawnCombatPopup(
      scoringTeam === "blue" ? `GOAL ĐỘI XANH! (${this.scores.blue}-${this.scores.red})${tag}` : `ĐỘI ĐỎ GHI BÀN! (${this.scores.blue}-${this.scores.red})`,
      scoringTeam === "blue"
    );
    this.game._appendChatMessage(
      "Trọng tài",
      `⚽ VÀO! ${scorerName} ghi bàn cho ${scoringTeam === "blue" ? "Đội Xanh" : "Đội Đỏ"}${tag} (${this.scores.blue} - ${this.scores.red})`,
      true
    );

    // Burst confetti from the scored goal!
    const gz = scoringTeam === "blue" ? this.court.redGoalZ : this.court.blueGoalZ;
    this._spawnGoalConfetti(new THREE.Vector3(0, 1.4, gz), scoringTeam === "blue" ? 0x38bdf8 : 0xf43f5e);
  }

  _checkMatchEnd(characters) {
    if (
      this.isGoldenGoal ||
      this.scores.blue >= this.rules.targetGoals ||
      this.scores.red >= this.rules.targetGoals
    ) {
      this._finishMatch();
      return true;
    }
    return false;
  }

  _finishMatch() {
    const blueWon = this.scores.blue >= this.scores.red;
    const winnerSummary = {
      id: blueWon ? "player" : "red_team",
      name: blueWon ? `ĐỘI XANH (${this.scores.blue} - ${this.scores.red})` : `ĐỘI ĐỎ (${this.scores.red} - ${this.scores.blue})`,
      isHandball: true,
      blueWon,
      scores: { ...this.scores },
      gkSaves: { ...this.gkSaves },
      playerGoals: this.playerGoals,
      playerAssists: this.playerAssists,
    };
    this.game._showHandballVictory(winnerSummary);
  }

  _updateHandballAI(dt, characters, player, difficulty) {
    const baseDiff = difficulty === "chill" ? 0.65 : difficulty === "sharp" ? 1.02 : 0.80;

    for (const c of characters) {
      if (!c.isBot) continue;
      const st = this.aiStates.get(c.id);
      if (!st) continue;
      if (st.stealCooldown > 0) st.stealCooldown = Math.max(0, st.stealCooldown - dt);

      const moveWorld = new THREE.Vector3();
      const diffMult = c.team === "blue" ? Math.min(1.05, baseDiff + 0.14) : baseDiff;

      if (c.hbRole === "gk") {
        this._updateGoalkeeperAI(c, st, dt, characters, moveWorld, difficulty);
      } else {
        this._updateFieldBotAI(c, st, dt, characters, player, moveWorld, diffMult);
        if (moveWorld.lengthSq() > 1) moveWorld.normalize();
      }

      c.updatePhysics(dt, moveWorld, this.arena);
    }
  }

  _updateGoalkeeperAI(gk, st, dt, characters, moveWorld, difficulty) {
    const goalZ = gk.team === "blue" ? this.court.blueGoalZ : this.court.redGoalZ;
    const facingZ = gk.team === "blue" ? -1 : 1;

    if (st.gkDiveCooldown > 0) st.gkDiveCooldown = Math.max(0, st.gkDiveCooldown - dt);
    st.gkErrorRefresh = (st.gkErrorRefresh || 0) - dt;

    // Pro GK skill tiers scaled by selected Lobby Difficulty (both GKs are sharp & athletic!)
    const gkCfg =
      difficulty === "chill"
        ? { agility: 1.15, diveSpeed: 9.8, diveCd: 1.15, errRange: 0.36, reactRange: 16 }
        : difficulty === "sharp"
        ? { agility: 1.60, diveSpeed: 13.8, diveCd: 0.55, errRange: 0.08, reactRange: 25 }
        : { agility: 1.38, diveSpeed: 11.8, diveCd: 0.80, errRange: 0.18, reactRange: 21 };

    if (st.gkErrorRefresh <= 0) {
      st.gkErrorRefresh = 0.55 + Math.random() * 0.45;
      st.gkAimError = (Math.random() - 0.5) * 2 * gkCfg.errRange;
    }

    // Face the ball
    gk.yaw = Math.atan2(this.ballPos.x - gk.position.x, this.ballPos.z - gk.position.z);

    // 1. GK holds the ball -> quick counter-attack outlet pass!
    if (this.ballHolder === gk) {
      gk.gkReadyStance = false;
      st.shootDecisionTimer -= dt;
      if (st.shootDecisionTimer <= 0) {
        const mates = characters.filter((m) => m.team === gk.team && m !== gk);
        // Prefer furthest-forward open teammate for fast break!
        const preferred =
          gk.team === "blue"
            ? mates.find((m) => m.id === "player") || mates[0]
            : mates.sort((a, b) => Math.abs(b.position.z - goalZ) - Math.abs(a.position.z - goalZ))[0];
        if (preferred) {
          this._aiPassBall(gk, preferred);
        }
      }
      return;
    }

    const distBallZ = Math.abs(this.ballPos.z - goalZ);
    gk.gkReadyStance = distBallZ < 16.5;

    // If currently mid-dive, maintain horizontal dive momentum cleanly across the goal mouth!
    if (gk.gkDiveTimer > 0.14) {
      if (Math.abs(gk.velocity.x) > 0.5) {
        moveWorld.x = Math.sign(gk.velocity.x) * (gkCfg.agility * 1.15);
      }
      return;
    }

    const ballSpeed = this.ballVel.length();

    // 2. SWEEPER-KEEPER RUSH: scoop up slow/loose balls rolling near the box!
    if (!this.ballHolder && ballSpeed < 7.5 && distBallZ < 5.6 && Math.abs(this.ballPos.x) < 4.6) {
      const dx = this.ballPos.x - gk.position.x;
      const dz = this.ballPos.z - gk.position.z;
      const len = Math.hypot(dx, dz) || 1;
      moveWorld.set((dx / len) * gkCfg.agility, 0, (dz / len) * gkCfg.agility);
      return;
    }

    // 3. SMART ANGLE-CUTTING (Đóng góc sút): step out further when shooter gets close!
    const halfGW = this.court.goalWidth * 0.5;
    const maxPatrolX = halfGW - 0.30;
    const closeFactor = THREE.MathUtils.clamp(1 - (distBallZ - 4.0) / 12.0, 0, 1);
    const stepOutDepth = THREE.MathUtils.lerp(1.05, 2.35, closeFactor);
    const targetZ = goalZ + facingZ * stepOutDepth;

    // Position on the exact angle bisector between Goal Center and Ball/Attacker
    const angleFrac = stepOutDepth / Math.max(2.6, distBallZ);
    let desiredX = THREE.MathUtils.clamp(this.ballPos.x * Math.min(0.88, angleFrac * 1.45), -maxPatrolX, maxPatrolX);

    // 4. 3D BALLISTIC SHOT PREDICTION + EXPLOSIVE SIDEWAYS DIVE + HIGH-SHOT JUMP!
    const flyingTowardMe =
      !this.ballHolder &&
      distBallZ < gkCfg.reactRange &&
      ((gk.team === "blue" && this.ballVel.z > 4.5) || (gk.team === "red" && this.ballVel.z < -4.5));

    if (flyingTowardMe) {
      const tArrive = (gk.position.z - this.ballPos.z) / this.ballVel.z;
      if (tArrive > 0.03 && tArrive < 1.35) {
        const predX = this.ballPos.x + this.ballVel.x * tArrive;
        const predY =
          this.ballPos.y +
          this.ballVel.y * tArrive -
          0.5 * this.rules.throwGravityMps2 * tArrive * tArrive;

        const aimAtGoal = Math.abs(predX) <= halfGW + 0.55 && predY >= -0.2 && predY <= this.court.goalHeight + 0.65;
        if (aimAtGoal) {
          desiredX = THREE.MathUtils.clamp(predX + st.gkAimError, -maxPatrolX, maxPatrolX);
          const lateralGap = desiredX - gk.position.x;

          // Explosive Sideways Dive for corner shots!
          if (Math.abs(lateralGap) > 0.48 && tArrive < 0.62 && st.gkDiveCooldown <= 0) {
            const diveSign = Math.sign(lateralGap);
            gk.velocity.x = diveSign * gkCfg.diveSpeed;
            gk.velocity.y = Math.max(gk.velocity.y, predY > 1.45 ? 5.8 : 3.0);
            gk.onGround = false;
            gk.gkDiveTimer = 0.52;
            // Roll visually toward the dive side in character local space
            gk.gkDiveDir = (gk.team === "blue" ? 1 : -1) * diveSign;
            st.gkDiveCooldown = gkCfg.diveCd;
            this.game.sound.playJump();
            return;
          }

          // Vertical Jump for high top-shelf shots right above the keeper!
          if (predY > 1.48 && tArrive < 0.55 && gk.onGround && Math.abs(lateralGap) <= 1.25) {
            gk.triggerJump();
            gk.velocity.y = Math.max(gk.velocity.y, 7.6);
            this.game.sound.playJump();
          }
        }
      }
    }

    const dx = desiredX - gk.position.x;
    const dz = targetZ - gk.position.z;
    const moveScale = flyingTowardMe ? gkCfg.agility * 1.12 : gkCfg.agility;
    if (Math.abs(dx) > 0.06) moveWorld.x = THREE.MathUtils.clamp(dx * 3.4, -moveScale, moveScale);
    if (Math.abs(dz) > 0.08) moveWorld.z = THREE.MathUtils.clamp(dz * 2.2, -0.95, 0.95);
  }

  _updateFieldBotAI(bot, st, dt, characters, player, moveWorld, diffMult) {
    const attackGoalZ = bot.team === "blue" ? this.court.redGoalZ : this.court.blueGoalZ;
    const defendGoalZ = bot.team === "blue" ? this.court.blueGoalZ : this.court.redGoalZ;
    const attackDirZ = bot.team === "blue" ? -1 : 1;

    st.wanderRefresh -= dt;
    if (st.wanderRefresh <= 0) {
      st.wanderRefresh = 1.8 + Math.random() * 1.5;
      st.wanderOffset = (Math.random() - 0.5) * 7.5;
    }

    // CASE 1: This bot HAS the ball!
    if (this.ballHolder === bot) {
      // If human teammate calls for pass, immediately pass to player!
      if (bot.team === "blue" && this.passCallTimer > 0) {
        this.passCallTimer = 0;
        this._aiPassBall(bot, player);
        return;
      }

      // Cosmetic dribble pulse for bots
      st.dribbleTimer -= dt;
      if (st.dribbleTimer <= 0 && bot.onGround) {
        st.dribbleTimer = 1.1 + Math.random() * 0.4;
        this.dribbleAnimTimer = 0.24;
      }

      const distToGoal = Math.hypot(bot.position.x, bot.position.z - attackGoalZ);
      const aimPos = new THREE.Vector3(
        (Math.random() > 0.5 ? 1 : -1) * (this.court.goalWidth * 0.34),
        1.15,
        attackGoalZ
      );
      bot.yaw = Math.atan2(aimPos.x - bot.position.x, aimPos.z - bot.position.z);

      if (distToGoal > 7.4) {
        // Drive toward shooting arc!
        const targetX = THREE.MathUtils.clamp(bot.position.x + st.wanderOffset * 0.25, -5.5, 5.5);
        const targetZ = attackGoalZ - attackDirZ * 6.4;
        moveWorld.set(targetX - bot.position.x, 0, targetZ - bot.position.z).normalize().multiplyScalar(0.86 * diffMult);
      } else {
        // Within shooting range (6m - 8m): Jump-shoot OR pass to an open teammate!
        st.shootDecisionTimer -= dt;
        bot.isCharging = true;
        bot.chargeAlpha = Math.min(1, bot.chargeAlpha + dt * 1.25);

        if (st.shootDecisionTimer <= 0) {
          bot.isCharging = false;
          const charge = bot.chargeAlpha;
          bot.chargeAlpha = 0;

          // Check if teammate is closer/more open (25% pass chance)
          const mate = characters.find((m) => m.team === bot.team && m !== bot && m.hbRole !== "gk");
          if (mate && Math.random() < (bot.team === "blue" ? 0.35 : 0.22)) {
            this._aiPassBall(bot, mate);
            return;
          }

          // Jump Shot!
          const doJump = Math.random() < 0.65;
          if (doJump && bot.onGround) {
            bot.triggerJump();
          }
          const muzzle = bot.getThrowMuzzleWorldPosition();
          // Aim for left or right corner away from opposing GK
          const oppGk = characters.find((g) => g.team !== bot.team && g.hbRole === "gk");
          const cornerSide = oppGk && oppGk.position.x > 0 ? -1 : 1;
          const shotTarget = new THREE.Vector3(
            cornerSide * (this.court.goalWidth * 0.36) + (Math.random() - 0.5) * 0.6,
            0.55 + Math.random() * 1.25,
            attackGoalZ
          );
          const dist = muzzle.distanceTo(shotTarget);
          const speed = THREE.MathUtils.lerp(18.5, 25.5, Math.max(0.4, charge)) * (doJump ? 1.1 : 1.0) * diffMult;
          const flightT = dist / speed;
          const dir = new THREE.Vector3(
            shotTarget.x - muzzle.x,
            shotTarget.y - muzzle.y + 0.5 * this.rules.throwGravityMps2 * flightT * flightT,
            shotTarget.z - muzzle.z
          ).normalize();
          this._launchBall(bot, muzzle, dir, speed, doJump, false);
        }
      }
      return;
    }

    bot.isCharging = false;
    bot.chargeAlpha = 0;

    // CASE 2: Ball is LOOSE -> nearest field bot chases it!
    if (!this.ballHolder) {
      const teamFieldBots = characters.filter((m) => m.team === bot.team && m.hbRole !== "gk");
      const closestToBall = teamFieldBots.sort(
        (a, b) => a.position.distanceTo(this.ballPos) - b.position.distanceTo(this.ballPos)
      )[0];
      if (closestToBall === bot && !this.arena.getCreaseAt(this.ballPos.x, this.ballPos.z, 0.2)) {
        const dx = this.ballPos.x - bot.position.x;
        const dz = this.ballPos.z - bot.position.z;
        bot.yaw = Math.atan2(dx, dz);
        moveWorld.set(dx, 0, dz).normalize().multiplyScalar(0.95 * diffMult);
        return;
      }
    }

    // CASE 3: Teammate has ball -> Make smart offensive wing/pivot support run!
    if (this.ballHolder && this.ballHolder.team === bot.team) {
      const oppSideX = this.ballHolder.position.x >= 0 ? -4.8 : 4.8;
      const targetX = THREE.MathUtils.clamp(oppSideX + st.wanderOffset * 0.25, -6.5, 6.5);
      const targetZ = attackGoalZ - attackDirZ * (bot.hbRole === "wing" ? 6.4 : 8.6);
      const dx = targetX - bot.position.x;
      const dz = targetZ - bot.position.z;
      bot.yaw = Math.atan2(this.ballPos.x - bot.position.x, this.ballPos.z - bot.position.z);
      if (Math.hypot(dx, dz) > 0.6) {
        moveWorld.set(dx, 0, dz).normalize().multiplyScalar(0.84 * diffMult);
      }
      return;
    }

    // CASE 4: Opponent has ball -> Defend (press ball carrier or protect 6m arc!)
    if (this.ballHolder && this.ballHolder.team !== bot.team) {
      const holder = this.ballHolder;
      const teamFieldBots = characters.filter((m) => m.team === bot.team && m.hbRole !== "gk");
      const chaser = teamFieldBots.sort(
        (a, b) => a.position.distanceTo(holder.position) - b.position.distanceTo(holder.position)
      )[0];

      bot.yaw = Math.atan2(holder.position.x - bot.position.x, holder.position.z - bot.position.z);

      if (chaser === bot && holder.hbRole !== "gk") {
        // Press between ball holder and our goal
        const guardX = THREE.MathUtils.lerp(holder.position.x, 0, 0.22);
        const guardZ = THREE.MathUtils.lerp(holder.position.z, defendGoalZ, 0.22);
        const dx = guardX - bot.position.x;
        const dz = guardZ - bot.position.z;
        if (Math.hypot(dx, dz) > 0.5) {
          moveWorld.set(dx, 0, dz).normalize().multiplyScalar(0.82 * diffMult);
        }
        // Attempt steal if very close
        if (
          st.stealCooldown <= 0 &&
          bot.position.distanceTo(holder.position) < 1.38 &&
          Math.random() < 0.025 * diffMult
        ) {
          st.stealCooldown = 2.2;
          this.attemptStealOrBlock(bot, characters);
        }
      } else {
        // Hold defensive wall right outside our 6m crease
        const defX = THREE.MathUtils.clamp(holder.position.x * 0.5 + (bot.hbRole === "wing" ? 2.4 : -2.4), -5.0, 5.0);
        const defZ = defendGoalZ + attackDirZ * 6.3;
        const dx = defX - bot.position.x;
        const dz = defZ - bot.position.z;
        if (Math.hypot(dx, dz) > 0.5) {
          moveWorld.set(dx, 0, dz).normalize().multiplyScalar(0.78 * diffMult);
        }
      }
    }
  }

  _aiPassBall(thrower, target) {
    const muzzle = thrower.getThrowMuzzleWorldPosition();
    const lead = target.position.clone().addScaledVector(target.velocity, 0.22);
    lead.y = 1.15;
    const dist = muzzle.distanceTo(lead);
    const flightT = Math.max(0.16, Math.min(0.85, dist / this.rules.passSpeedMps));
    const vel = new THREE.Vector3(
      (lead.x - muzzle.x) / flightT,
      (lead.y - muzzle.y + 0.5 * this.rules.throwGravityMps2 * flightT * flightT) / flightT,
      (lead.z - muzzle.z) / flightT
    );
    const speed = Math.min(22, vel.length());
    this._launchBall(thrower, muzzle, vel.normalize(), speed, false, true);
  }

  updateTrajectoryPreview(origin, dir, chargeAlpha, isAirborne, strafeCurveSign = 0) {
    this.arcGroup.visible = true;
    const tier = this.overchargeTier || 0;
    const ocBoost = tier === 3 ? 1.38 : tier === 2 ? 1.26 : tier === 1 ? 1.14 : 1.0;
    const baseSpeed = THREE.MathUtils.lerp(
      this.rules.minThrowSpeedMps,
      this.rules.maxThrowSpeedMps,
      THREE.MathUtils.clamp(chargeAlpha, 0, 1)
    ) * ocBoost;
    const speed = isAirborne ? baseSpeed * this.rules.jumpShotBoost : baseSpeed;
    const gravity = this.rules.throwGravityMps2;
    const curveX = Math.abs(strafeCurveSign) > 0.1 ? strafeCurveSign * 10.5 : 0;
    const dtStep = 0.05;

    let pos = origin.clone();
    let vel = dir.clone().normalize().multiplyScalar(speed);
    let aimingGoal = false;
    let hitPoint = null;

    const halfGW = this.court.goalWidth * 0.5;
    const gh = this.court.goalHeight;

    for (let i = 0; i < this.arcDots.length; i++) {
      const nextVel = vel.clone();
      nextVel.y -= gravity * dtStep;
      nextVel.x += curveX * dtStep;
      const nextPos = pos.clone().addScaledVector(vel, dtStep);
      nextPos.y -= 0.5 * gravity * dtStep * dtStep;
      nextPos.x += 0.5 * curveX * dtStep * dtStep;

      // Check if trajectory passes into target RED goal mouth (-Z)
      if (pos.z >= this.court.redGoalZ && nextPos.z < this.court.redGoalZ) {
        const frac = (pos.z - this.court.redGoalZ) / Math.max(1e-5, pos.z - nextPos.z);
        const ix = THREE.MathUtils.lerp(pos.x, nextPos.x, frac);
        const iy = THREE.MathUtils.lerp(pos.y, nextPos.y, frac);
        if (Math.abs(ix) < halfGW && iy > 0 && iy < gh) {
          aimingGoal = true;
          hitPoint = new THREE.Vector3(ix, iy, this.court.redGoalZ);
          for (let j = i; j < this.arcDots.length; j++) this.arcDots[j].visible = false;
          break;
        }
      }

      if (nextPos.y <= 0.05) {
        hitPoint = new THREE.Vector3(nextPos.x, 0.05, nextPos.z);
        for (let j = i; j < this.arcDots.length; j++) this.arcDots[j].visible = false;
        break;
      }

      const dot = this.arcDots[i];
      dot.visible = true;
      dot.position.copy(nextPos);
      const fade = 1 - i / this.arcDots.length;
      dot.scale.setScalar(0.55 + fade * 0.6);
      pos = nextPos;
      vel = nextVel;
    }

    const arcHex = aimingGoal
      ? "#10B981"
      : Math.abs(curveX) > 1
      ? "#22D3EE"
      : tier >= 2 || isAirborne
      ? "#FACC15"
      : "#FFFFFF";
    for (const dot of this.arcDots) {
      if (dot.visible) dot.material.color.set(arcHex);
    }

    if (hitPoint) {
      this.landingRing.visible = true;
      this.landingRing.position.copy(hitPoint);
      this.landingRing.material.color.set(arcHex);
      if (aimingGoal) {
        this.landingRing.rotation.set(0, 0, 0);
      } else {
        this.landingRing.rotation.set(-Math.PI / 2, 0, 0);
      }
    } else {
      this.landingRing.visible = false;
    }

    return { hitEnemy: aimingGoal, fullPower: isAirborne || chargeAlpha >= 0.85 };
  }

  hideTrajectory() {
    this.arcGroup.visible = false;
  }

  _syncBallVisuals(dt, elapsed) {
    this.ballMesh.position.copy(this.ballPos);
    if (!this.ballHolder) {
      this.ballMesh.rotation.x += this.ballVel.z * dt * 2.2;
      this.ballMesh.rotation.z -= this.ballVel.x * dt * 2.2;
    } else {
      this.ballMesh.rotation.y += dt * 2.5;
    }

    this.ballShadow.position.set(this.ballPos.x, 0.025, this.ballPos.z);
    const heightScale = Math.max(0.45, 1.0 - this.ballPos.y * 0.14);
    this.ballShadow.scale.setScalar(heightScale);

    this.ballRing.position.set(this.ballPos.x, 0.032, this.ballPos.z);
    if (this.ballHolder) {
      this.ballRing.material.color.set(this.ballHolder.team === "blue" ? 0x38bdf8 : 0xf43f5e);
      this.ballRing.scale.setScalar(1.25 + Math.sin(elapsed * 8) * 0.08);
      if (this.ballTrailLine) this.ballTrailLine.visible = false;
      const fireHeld =
        this.ballHolder === this.game.player && this.game.powerups && this.game.powerups.buffs.fireball;
      this.ballMesh.material.emissive.set(fireHeld ? 0xf97316 : 0xf59e0b);
      this.ballMesh.material.emissiveIntensity = fireHeld ? 0.85 : 0.08;
    } else {
      const trailHex = this.isFireballBall ? 0xf97316 : this.isJumpShotBall ? 0xfacc15 : 0x38bdf8;
      this.ballRing.material.color.set(this.isFireballBall ? 0xf97316 : this.isJumpShotBall ? 0xfacc15 : 0xfef08a);
      this.ballRing.scale.setScalar(1.0 + Math.sin(elapsed * 10) * 0.18);
      this.ballMesh.material.emissive.set(this.isFireballBall ? 0xf97316 : 0xf59e0b);
      this.ballMesh.material.emissiveIntensity = this.isFireballBall ? 0.95 : this.isJumpShotBall ? 0.45 : 0.08;

      if (this.ballTrailLine && this.ballVel.lengthSq() > 16) {
        if (this.ballTrailPts.length >= this._trailMaxPts) {
          const recycled = this.ballTrailPts.shift();
          recycled.copy(this.ballPos);
          this.ballTrailPts.push(recycled);
        } else {
          this.ballTrailPts.push(this.ballPos.clone());
        }
        const n = this.ballTrailPts.length;
        if (n >= 2) {
          const posAttr = this.ballTrailLine.geometry.getAttribute("position");
          for (let i = 0; i < this._trailMaxPts; i++) {
            const pt = this.ballTrailPts[Math.min(i, n - 1)];
            posAttr.setXYZ(i, pt.x, pt.y, pt.z);
          }
          posAttr.needsUpdate = true;
          this.ballTrailLine.geometry.setDrawRange(0, n);
          this.ballTrailMat.color.setHex(trailHex);
          this.ballTrailLine.visible = true;
        }
      } else if (this.ballTrailLine) {
        this.ballTrailLine.visible = false;
      }
    }
  }

  _spawnGoalConfetti(origin, primaryHex) {
    const colors = [primaryHex, 0xfacc15, 0xffffff, 0x10b981];
    while (this.particles.length > 36) {
      const old = this.particles.shift();
      this.visualGroup.remove(old.mesh);
    }
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(this._confettiGeo, this._getParticleMat(colors[i % colors.length]));
      mesh.position.copy(origin);
      this.visualGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 9.5,
          3.5 + Math.random() * 6.5,
          (Math.random() - 0.5) * 9.5
        ),
        life: 1.6 + Math.random() * 0.7,
      });
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.visualGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 8;
      p.mesh.rotation.y += dt * 6;
    }
  }

  _clearParticles() {
    for (const p of this.particles) {
      this.visualGroup.remove(p.mesh);
    }
    this.particles = [];
  }

  getHudSnapshot(player) {
    const mins = Math.floor(this.timeLeft / 60);
    const secs = Math.floor(this.timeLeft % 60);
    const clock = this.isGoldenGoal
      ? "BÀN THẮNG VÀNG"
      : `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

    const holding = this.ballHolder === player;
    const teamHolding = this.ballHolder && this.ballHolder.team === "blue";
    const dashCd = this.rules.dashCooldownSec || 2.0;
    const dashRatio = this.dashTimer > 0
      ? 1
      : this.dashCooldown > 0
      ? Math.max(0, 1 - this.dashCooldown / dashCd)
      : 1;

    // Sync live 3D Jumbotron Scoreboard in stadium!
    this.arena.updateJumbotron(
      this.scores.blue,
      this.scores.red,
      clock,
      this.whistleTimer > 0 ? this.whistleNotice : ""
    );

    let contextHint = "Chạy tới nhặt bóng · F/LMB cướp bóng";
    if (holding) {
      contextHint =
        this.overchargeTier >= 1
          ? `⚡ BÓNG LÊN LỰC CẤP ${this.overchargeTier}! Nhả LMB ném ngay (hoặc A/D ném xoáy!)`
          : "Giữ LMB: Ném (A/D: Xoáy · RMB lúc gồng: Nhử GK 🎭) · RMB/E: Chuyền lên lực";
    } else if (teamHolding) {
      contextHint = "Nhấn RMB hoặc E để XIN BÓNG (tăng lực Overcharge!)";
    }

    return {
      blueScore: this.scores.blue,
      redScore: this.scores.red,
      targetGoals: this.rules.targetGoals,
      clock,
      holding,
      teamHolding,
      overchargeTier: this.overchargeTier || 0,
      holderName: this.ballHolder ? this.ballHolder.name : "Bóng tự do",
      holderTeam: this.ballHolder ? this.ballHolder.team : null,
      dashRatio,
      dashReady: this.dashCooldown <= 0,
      dashActive: this.dashTimer > 0,
      stealReady: this.stealCooldown <= 0,
      contextHint,
      whistleNotice: this.whistleTimer > 0 ? this.whistleNotice : "",
      isGoalPause: this.goalPauseTimer > 0,
    };
  }

  /**
   * Returns a helpful off-screen directional indicator ("⬅️ BÓNG BÊN TRÁI" etc.)
   * so the player never has to spin wildly searching for the ball!
   */
  getBallDirectionHint(player) {
    if (!player || this.ballHolder === player) return "";
    const dx = this.ballPos.x - player.position.x;
    const dz = this.ballPos.z - player.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.2) return "";

    const fwdX = Math.sin(player.yaw);
    const fwdZ = Math.cos(player.yaw);
    const rightX = -Math.cos(player.yaw);
    const rightZ = Math.sin(player.yaw);

    const dotFwd = (dx * fwdX + dz * fwdZ) / dist;
    const dotRight = (dx * rightX + dz * rightZ) / dist;

    if (dotFwd > 0.68) return ""; // Already clearly in front of view
    if (dotFwd < -0.35) return `⬇️ BÓNG PHÍA SAU (${Math.round(dist)}m)`;
    if (dotRight > 0) return `➡️ BÓNG BÊN PHẢI (${Math.round(dist)}m)`;
    return `⬅️ BÓNG BÊN TRÁI (${Math.round(dist)}m)`;
  }
}
