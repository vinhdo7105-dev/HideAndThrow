import * as THREE from "../vendor/three.module.min.js";

function createFloorTexture(palette, theme = null) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");

  // Floor base (warm sand for Classic, cyber slate for Neon Jump-Pad)
  ctx.fillStyle = (theme && theme.floorBase) || palette.floorBase;
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle stylized tile grid
  ctx.strokeStyle = (theme && theme.gridColor) || "rgba(180, 145, 105, 0.18)";
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= 1024; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Center tactical quarry square zone
  const centerPad = 330;
  ctx.fillStyle = (theme && theme.floorAccent) || palette.floorAccent;
  ctx.fillRect(512 - centerPad / 2, 512 - centerPad / 2, centerPad, centerPad);

  // Clean crisp court lines
  ctx.strokeStyle = (theme && theme.lineColor) || "rgba(255, 255, 255, 0.90)";
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, 952, 952);
  ctx.strokeRect(512 - centerPad / 2, 512 - centerPad / 2, centerPad, centerPad);

  // Cross-lane center lines
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(512, 36);
  ctx.lineTo(512, 988);
  ctx.moveTo(36, 512);
  ctx.lineTo(988, 512);
  ctx.stroke();

  // Center ring
  ctx.beginPath();
  ctx.arc(512, 512, 118, 0, Math.PI * 2);
  ctx.stroke();

  // 4 colored corner spawn circles matching the 4 avatar presets
  const corners = [
    { x: 102, y: 102, c: palette.avatars[0].shirt },
    { x: 922, y: 102, c: palette.avatars[1].shirt },
    { x: 102, y: 922, c: palette.avatars[2].shirt },
    { x: 922, y: 922, c: palette.avatars[3].shirt },
  ];
  for (const corner of corners) {
    ctx.fillStyle = corner.c + "33";
    ctx.beginPath();
    ctx.arc(corner.x, corner.y, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = corner.c;
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createCrateTexture(baseHex, darkHex) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal planks
  ctx.strokeStyle = darkHex;
  ctx.lineWidth = 5;
  for (let y = 52; y < 256; y += 52) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(240, y);
    ctx.stroke();
  }

  // Diagonal CS crate brace
  ctx.lineWidth = 22;
  ctx.strokeStyle = darkHex;
  ctx.beginPath();
  ctx.moveTo(26, 26);
  ctx.lineTo(230, 230);
  ctx.stroke();

  // Outer clean stylized wooden frame
  ctx.lineWidth = 26;
  ctx.strokeRect(13, 13, 230, 230);

  // Subtle top highlight inside frame
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, 200, 200);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createConcreteTexture(baseHex, topHex) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Clean top trim band so crouch-height walls read instantly
  ctx.fillStyle = topHex;
  ctx.fillRect(0, 0, 256, 36);

  // Subtle architectural panel seams
  ctx.strokeStyle = "rgba(15, 23, 42, 0.16)";
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 244);
  ctx.beginPath();
  ctx.moveTo(128, 36);
  ctx.lineTo(128, 250);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Arena {
  constructor(scene, arenaData, constants, options = {}) {
    this.scene = scene;
    this.arenaData = arenaData;
    this.constants = constants;
    this.palette = constants.palette;
    this.theme = arenaData.theme || null;
    this.halfW = arenaData.bounds.width * 0.5;
    this.halfD = arenaData.bounds.depth * 0.5;

    /** @type {Array<{id:string, coverType:string, minX:number, maxX:number, minY:number, maxY:number, minZ:number, maxZ:number, cx:number, cy:number, cz:number, mesh:THREE.Mesh}>} */
    this.colliders = [];
    this.obstacleMeshes = [];
    this.rockPiles = [];
    this.jumpPads = [];
    this.coverAnchors = [];
    this.decorAnimItems = [];
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    if (options.buildSky !== false) {
      this._buildSkyAndBackdrop();
    } else {
      this._buildOuterGroundOnly();
    }
    this._buildFloorAndBounds();
    this._buildCoverObjects();
    this._buildRockPiles();
    this._buildJumpPads();
    this._buildEnvironmentDecor();
    this._buildCoverAnchors();
  }

  _buildOuterGroundOnly() {
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshLambertMaterial({ color: (this.theme && this.theme.outerGround) || "#93C572" })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    this.worldGroup.add(outerGround);
  }

  setVisible(visible) {
    this.worldGroup.visible = !!visible;
  }

  _buildSkyAndBackdrop() {
    // Vibrant stylized sky dome (just volleyball daytime clarity)
    const skyGeo = new THREE.SphereGeometry(140, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(this.palette.skyTop) },
        horizonColor: { value: new THREE.Color(this.palette.skyHorizon) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y * 1.45, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.72));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMat = skyMat;
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Distant low-poly clouds & stadium horizon rim for bright outdoor arcade feel
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const cloudPositions = [
      [-32, 24, -44], [26, 28, -48], [46, 22, 12], [-48, 25, 18], [8, 30, 52], [-22, 26, 46]
    ];
    for (const [cx, cy, cz] of cloudPositions) {
      const grp = new THREE.Group();
      const radii = [
        [0, 0, 0, 3.6], [3.2, -0.4, 0.4, 2.7], [-3.0, -0.5, -0.2, 2.6], [1.2, 1.2, -0.4, 2.5]
      ];
      for (const [rx, ry, rz, r] of radii) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
        puff.position.set(rx, ry, rz);
        grp.add(puff);
      }
      grp.position.set(cx, cy, cz);
      this.scene.add(grp);
    }

    // Soft outer ground apron so arena feels grounded
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshLambertMaterial({ color: "#93C572" })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    this.worldGroup.add(outerGround);
  }

  setSkyTheme(topHex, horizonHex) {
    if (!this.skyMat) return;
    if (topHex) this.skyMat.uniforms.topColor.value.set(topHex);
    if (horizonHex) this.skyMat.uniforms.horizonColor.value.set(horizonHex);
  }

  _buildFloorAndBounds() {
    const w = this.arenaData.bounds.width;
    const d = this.arenaData.bounds.depth;
    const wh = this.arenaData.bounds.wallHeight;
    const wt = this.arenaData.bounds.wallThickness;

    const floorMat = new THREE.MeshStandardMaterial({
      map: createFloorTexture(this.palette, this.theme),
      roughness: 0.84,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), floorMat);
    floor.position.set(0, -0.2, 0);
    floor.receiveShadow = true;
    this.worldGroup.add(floor);
    this.obstacleMeshes.push(floor);

    const wallMat = new THREE.MeshStandardMaterial({
      color: (this.theme && this.theme.boundaryWall) || this.palette.boundaryWall,
      roughness: 0.84,
      metalness: 0.04,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: (this.theme && this.theme.boundaryTrim) || this.palette.boundaryTrim,
      roughness: 0.55,
      metalness: 0.0,
    });

    const walls = [
      { id: "Wall_N", x: 0, z: -(this.halfD + wt * 0.5), sx: w + wt * 2, sz: wt },
      { id: "Wall_S", x: 0, z: this.halfD + wt * 0.5, sx: w + wt * 2, sz: wt },
      { id: "Wall_W", x: -(this.halfW + wt * 0.5), z: 0, sx: wt, sz: d },
      { id: "Wall_E", x: this.halfW + wt * 0.5, z: 0, sx: wt, sz: d },
    ];

    for (const wl of walls) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(wl.sx, wh, wl.sz), wallMat);
      mesh.position.set(wl.x, wh * 0.5, wl.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.worldGroup.add(mesh);
      this.obstacleMeshes.push(mesh);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(wl.sx + 0.06, 0.22, wl.sz + 0.06), trimMat);
      trim.position.set(wl.x, wh + 0.11, wl.z);
      this.worldGroup.add(trim);

      this.colliders.push({
        id: wl.id,
        coverType: "boundary",
        minX: wl.x - wl.sx * 0.5,
        maxX: wl.x + wl.sx * 0.5,
        minY: 0,
        maxY: wh,
        minZ: wl.z - wl.sz * 0.5,
        maxZ: wl.z + wl.sz * 0.5,
        cx: wl.x,
        cy: wh * 0.5,
        cz: wl.z,
        mesh,
      });
    }
  }

  _buildCoverObjects() {
    const mats = {
      crateWood: new THREE.MeshStandardMaterial({
        map: createCrateTexture(this.palette.crateWood, this.palette.crateWoodDark),
        roughness: 0.78,
        metalness: 0.0,
      }),
      crateWoodDark: new THREE.MeshStandardMaterial({
        map: createCrateTexture(this.palette.crateWoodDark, "#8A4318"),
        roughness: 0.80,
        metalness: 0.0,
      }),
      coverConcrete: new THREE.MeshStandardMaterial({
        map: createConcreteTexture(this.palette.coverConcrete, this.palette.coverConcreteTop),
        roughness: 0.84,
        metalness: 0.0,
      }),
      centerPillar: new THREE.MeshStandardMaterial({
        map: createConcreteTexture(this.palette.centerPillar, "#9FB3C8"),
        roughness: 0.80,
        metalness: 0.02,
      }),
      centerPlatform: new THREE.MeshStandardMaterial({
        color: this.palette.centerPlatform,
        roughness: 0.82,
        metalness: 0.0,
      }),
    };

    for (const obj of this.arenaData.coverObjects) {
      const geo = new THREE.BoxGeometry(obj.sx, obj.sy, obj.sz);
      const mat = mats[obj.material] || mats.coverConcrete;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(obj.x, obj.y, obj.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.coverId = obj.id;
      this.worldGroup.add(mesh);
      this.obstacleMeshes.push(mesh);

      // Subtle cap trim on pillars for crisp silhouette readability
      if (obj.kind === "pillar") {
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(obj.sx + 0.12, 0.16, obj.sz + 0.12),
          new THREE.MeshStandardMaterial({ color: this.palette.boundaryTrim, roughness: 0.65 })
        );
        cap.position.set(obj.x, obj.y + obj.sy * 0.5 + 0.08, obj.z);
        cap.castShadow = true;
        this.worldGroup.add(cap);
      }

      this.colliders.push({
        id: obj.id,
        coverType: obj.coverType,
        minX: obj.x - obj.sx * 0.5,
        maxX: obj.x + obj.sx * 0.5,
        minY: obj.y - obj.sy * 0.5,
        maxY: obj.y + obj.sy * 0.5,
        minZ: obj.z - obj.sz * 0.5,
        maxZ: obj.z + obj.sz * 0.5,
        cx: obj.x,
        cy: obj.y,
        cz: obj.z,
        mesh,
      });
    }
  }

  _buildRockPiles() {
    const rockMat = new THREE.MeshStandardMaterial({
      color: this.palette.rockColor,
      roughness: 0.82,
      flatShading: true,
    });
    const highlightRockMat = new THREE.MeshStandardMaterial({
      color: "#A8B2C1",
      emissive: this.palette.rockHighlight,
      emissiveIntensity: 0.18,
      roughness: 0.72,
      flatShading: true,
    });

    for (const p of this.arenaData.rockPiles) {
      const group = new THREE.Group();
      group.position.set(p.x, p.y, p.z);

      const ringGeo = new THREE.RingGeometry(0.42, 0.56, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: p.isCenter ? "#FF9F1C" : this.palette.rockHighlight,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.025;
      group.add(ring);

      const rockA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), rockMat);
      rockA.position.set(-0.15, 0.14, 0.06);
      rockA.scale.set(1.1, 0.85, 0.95);
      rockA.castShadow = true;
      group.add(rockA);

      const rockB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), rockMat);
      rockB.position.set(0.16, 0.13, -0.05);
      rockB.scale.set(0.95, 0.85, 1.15);
      rockB.castShadow = true;
      group.add(rockB);

      const rockTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), highlightRockMat);
      rockTop.position.set(0.0, 0.34, 0.0);
      rockTop.castShadow = true;
      group.add(rockTop);

      this.worldGroup.add(group);
      this.rockPiles.push({
        id: p.id,
        x: p.x,
        y: p.y,
        z: p.z,
        rocksGranted: p.rocksGranted,
        isCenter: p.isCenter,
        respawnDuration: p.isCenter
          ? this.constants.rock.centerPileRespawnSec
          : this.constants.rock.pileRespawnSec,
        available: true,
        respawnTimer: 0,
        group,
        rockTop,
        ring,
        rocksMeshes: [rockA, rockB, rockTop],
      });
    }
  }

  _buildJumpPads() {
    const pads = this.arenaData.jumpPads || [];
    if (!pads.length) return;

    const baseMat = new THREE.MeshStandardMaterial({ color: "#1E293B", roughness: 0.5, metalness: 0.35 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.88 });

    for (const jp of pads) {
      const grp = new THREE.Group();
      grp.position.set(jp.x, jp.y || 0, jp.z);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.22, 0.16, 18), baseMat);
      base.position.y = 0.08;
      grp.add(base);

      const padTop = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.08, 18), glowMat.clone());
      padTop.position.y = 0.17;
      grp.add(padTop);

      const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.18, 24), glowMat.clone());
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.24;
      grp.add(ring);

      // Floating upward chevron cone so Jump Pads read clearly from across the whole map
      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.48, 4),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.72 })
      );
      arrow.position.y = 1.15;
      grp.add(arrow);

      this.worldGroup.add(grp);
      this.jumpPads.push({
        ...jp,
        group: grp,
        ring,
        padTop,
        arrow,
        pulse: 0,
      });
    }
  }

  _buildEnvironmentDecor() {
    if (this.theme) {
      // NEON JUMP-PAD ARENA: Floating cyber holo-rings + tall corner neon beacons!
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      });
      const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.11, 8, 40), haloMat);
      outerHalo.rotation.x = Math.PI / 2;
      outerHalo.position.set(0, 7.6, 0);
      this.worldGroup.add(outerHalo);
      this.decorAnimItems.push({ kind: "spinRing", mesh: outerHalo, speed: 0.65, baseY: 7.6 });

      const innerHalo = new THREE.Mesh(
        new THREE.TorusGeometry(4.2, 0.08, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.6 })
      );
      innerHalo.rotation.x = Math.PI / 2.2;
      innerHalo.position.set(0, 8.2, 0);
      this.worldGroup.add(innerHalo);
      this.decorAnimItems.push({ kind: "spinRing", mesh: innerHalo, speed: -1.1, baseY: 8.2 });

      const pylonMat = new THREE.MeshStandardMaterial({ color: "#0F172A", roughness: 0.45, metalness: 0.4 });
      const stripCyan = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      const stripMagenta = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
      const corners = [
        [-this.halfW - 1.1, -this.halfD - 1.1],
        [this.halfW + 1.1, -this.halfD - 1.1],
        [-this.halfW - 1.1, this.halfD + 1.1],
        [this.halfW + 1.1, this.halfD + 1.1],
      ];
      corners.forEach(([cx, cz], idx) => {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 9.5, 1.1), pylonMat);
        pylon.position.set(cx, 4.75, cz);
        this.worldGroup.add(pylon);

        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(1.18, 0.35, 1.18),
          idx % 2 === 0 ? stripCyan : stripMagenta
        );
        strip.position.set(cx, 8.6, cz);
        this.worldGroup.add(strip);

        const beacon = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.45, 0),
          idx % 2 === 0 ? stripCyan : stripMagenta
        );
        beacon.position.set(cx, 10.2, cz);
        this.worldGroup.add(beacon);
        this.decorAnimItems.push({ kind: "floatGem", mesh: beacon, speed: 2.2, baseY: 10.2, phase: idx * 1.5 });
      });
      return;
    }

    // CLASSIC COURTYARD ARENA: Corner flag towers, festive wall pennants & stylized trees around apron!
    const towerMat = new THREE.MeshStandardMaterial({ color: "#E2E8F0", roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#EA580C", roughness: 0.72 });
    const poleMat = new THREE.MeshStandardMaterial({ color: "#475569", metalness: 0.3, roughness: 0.5 });

    const cornerCoords = [
      { x: -this.halfW - 1.2, z: -this.halfD - 1.2, col: this.palette.avatars[0].shirt },
      { x: this.halfW + 1.2, z: -this.halfD - 1.2, col: this.palette.avatars[1].shirt },
      { x: -this.halfW - 1.2, z: this.halfD + 1.2, col: this.palette.avatars[2].shirt },
      { x: this.halfW + 1.2, z: this.halfD + 1.2, col: this.palette.avatars[3].shirt },
    ];
    cornerCoords.forEach((cc, i) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 4.8, 2.1), towerMat);
      base.position.set(cc.x, 2.4, cc.z);
      base.castShadow = true;
      base.receiveShadow = true;
      this.worldGroup.add(base);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.6, 4), roofMat);
      roof.position.set(cc.x, 5.6, cc.z);
      roof.rotation.y = Math.PI * 0.25;
      roof.castShadow = true;
      this.worldGroup.add(roof);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 8), poleMat);
      pole.position.set(cc.x, 7.1, cc.z);
      this.worldGroup.add(pole);

      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.62, 0.06),
        new THREE.MeshStandardMaterial({ color: cc.col, roughness: 0.6 })
      );
      flag.position.set(cc.x + 0.58, 7.85, cc.z);
      this.worldGroup.add(flag);
      this.decorAnimItems.push({ kind: "flagWave", mesh: flag, phase: i * 1.4 });
    });

    // Stylized low-poly trees scattered around the sunlit outer grass perimeter (shared geometries!)
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#8B5A2B", roughness: 0.9 });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: "#22C55E", roughness: 0.82, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: "#16A34A", roughness: 0.84, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: "#4ADE80", roughness: 0.80, flatShading: true }),
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.9, 6);
    const crownAGeo = new THREE.DodecahedronGeometry(1.45, 0);
    const crownBGeo = new THREE.DodecahedronGeometry(1.05, 0);
    const treePositions = [
      [-19, -15], [-21, -4], [-19, 9], [-16, 20],
      [19, -14], [21, 2], [18, 15], [14, 21],
      [-7, -21], [8, -20], [-6, 21], [6, 20],
    ];
    treePositions.forEach(([tx, tz], idx) => {
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);
      const scale = 0.85 + (idx % 3) * 0.22;
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 0.95;
      tg.add(trunk);

      const crownA = new THREE.Mesh(crownAGeo, leafMats[idx % leafMats.length]);
      crownA.position.y = 2.65;
      tg.add(crownA);

      const crownB = new THREE.Mesh(crownBGeo, leafMats[(idx + 1) % leafMats.length]);
      crownB.position.set(0.55, 3.35, -0.35);
      tg.add(crownB);

      tg.scale.setScalar(scale);
      this.worldGroup.add(tg);
    });

    // Colorful Tournament Pennant Banners along North & South walls (shared geo + 4 cached mats!)
    const pennantGeo = new THREE.ConeGeometry(0.42, 0.78, 3);
    const pennantMats = [0xff595e, 0xffca3a, 0x06d6a0, 0x1982c4].map(
      (col) => new THREE.MeshBasicMaterial({ color: col })
    );
    for (const sideZ of [-(this.halfD + 0.05), this.halfD + 0.05]) {
      for (let i = -5; i <= 5; i++) {
        const pennant = new THREE.Mesh(pennantGeo, pennantMats[Math.abs(i) % pennantMats.length]);
        pennant.rotation.x = Math.PI;
        pennant.position.set(i * 2.2, 3.15, sideZ);
        this.worldGroup.add(pennant);
      }
    }
  }

  tryTriggerJumpPad(character) {
    if (!character || !character.alive || !this.jumpPads.length) return false;
    if (character._jumpPadCooldown && character._jumpPadCooldown > 0) return false;
    for (const jp of this.jumpPads) {
      const dist = Math.hypot(character.position.x - jp.x, character.position.z - jp.z);
      if (dist <= 1.25 && character.position.y <= (jp.y || 0) + 0.55) {
        character.velocity.y = jp.launchVy || 13.5;
        character.velocity.x += jp.boostX || 0;
        character.velocity.z += jp.boostZ || 0;
        character.onGround = false;
        character.squashZ = 1.28;
        character.squashVel = -2.2;
        character._jumpPadCooldown = 0.75;
        jp.pulse = 1.0;
        return true;
      }
    }
    return false;
  }

  _buildCoverAnchors() {
    // Precompute clean tactical cover spots around all low & high cover blocks for AI Bots
    for (const c of this.colliders) {
      if (c.coverType !== "low" && c.coverType !== "high") continue;
      const pad = 0.88;
      const candidates = [
        { x: c.cx, z: c.minZ - pad, coverType: c.coverType, box: c },
        { x: c.cx, z: c.maxZ + pad, coverType: c.coverType, box: c },
        { x: c.minX - pad, z: c.cz, coverType: c.coverType, box: c },
        { x: c.maxX + pad, z: c.cz, coverType: c.coverType, box: c },
      ];
      for (const cand of candidates) {
        if (Math.abs(cand.x) < this.halfW - 1.0 && Math.abs(cand.z) < this.halfD - 1.0) {
          if (!this.isPointInsideSolid(cand.x, 0.6, cand.z, 0.35)) {
            this.coverAnchors.push(cand);
          }
        }
      }
    }
  }

  update(dt, elapsed) {
    if (!this.worldGroup.visible) return;
    for (const pile of this.rockPiles) {
      if (!pile.available) {
        pile.respawnTimer -= dt;
        if (pile.respawnTimer <= 0) {
          pile.available = true;
          pile.respawnTimer = 0;
          for (const m of pile.rocksMeshes) m.visible = true;
          pile.ring.material.opacity = 0.85;
        } else {
          const frac = 1 - pile.respawnTimer / pile.respawnDuration;
          pile.ring.scale.setScalar(0.35 + frac * 0.65);
          pile.ring.material.opacity = 0.28;
        }
      } else {
        pile.rockTop.position.y = 0.34 + Math.sin(elapsed * 3.5 + pile.x) * 0.05;
        pile.rockTop.rotation.y += dt * 1.4;
        pile.ring.scale.setScalar(1.0 + Math.sin(elapsed * 3.0 + pile.z) * 0.06);
      }
    }

    for (const jp of this.jumpPads) {
      if (jp.pulse > 0) jp.pulse = Math.max(0, jp.pulse - dt * 3.0);
      const hover = 0.24 + ((elapsed * 1.4 + jp.x) % 0.65);
      jp.ring.position.y = hover;
      jp.ring.scale.setScalar(0.95 + jp.pulse * 0.35 + (hover - 0.24) * 0.3);
      jp.ring.material.opacity = Math.max(0.15, 0.9 - (hover - 0.24) * 1.1);
      if (jp.arrow) {
        jp.arrow.position.y = 1.15 + Math.sin(elapsed * 4.5 + jp.z) * 0.22;
        jp.arrow.rotation.y += dt * 2.2;
      }
    }

    for (const item of this.decorAnimItems) {
      if (item.kind === "spinRing") {
        item.mesh.rotation.z += dt * item.speed;
        item.mesh.position.y = item.baseY + Math.sin(elapsed * 1.6) * 0.25;
      } else if (item.kind === "floatGem") {
        item.mesh.rotation.y += dt * item.speed;
        item.mesh.position.y = item.baseY + Math.sin(elapsed * 2.8 + item.phase) * 0.3;
      } else if (item.kind === "flagWave") {
        item.mesh.rotation.y = Math.sin(elapsed * 3.6 + item.phase) * 0.22;
      }
    }
  }

  setPileAvailable(pileId, available) {
    const pile = this.rockPiles.find((p) => p.id === pileId);
    if (!pile) return;
    pile.available = !!available;
    pile.respawnTimer = available ? 0 : pile.respawnDuration;
    for (const m of pile.rocksMeshes) m.visible = !!available;
    if (available) {
      pile.ring.scale.setScalar(1.0);
      pile.ring.material.opacity = 0.85;
    }
  }

  findNearbyAvailablePile(character) {
    if (!character.alive || character.rocks >= this.constants.rock.maxCarry) return null;
    const rSq = this.constants.rock.pickupRadiusM * this.constants.rock.pickupRadiusM;
    for (const pile of this.rockPiles) {
      if (!pile.available) continue;
      const dx = character.position.x - pile.x;
      const dz = character.position.z - pile.z;
      if (dx * dx + dz * dz <= rSq) {
        return pile;
      }
    }
    return null;
  }

  tryPickupRock(character) {
    if (!character.alive || character.rocks >= this.constants.rock.maxCarry) return false;
    const rSq = this.constants.rock.pickupRadiusM * this.constants.rock.pickupRadiusM;
    for (const pile of this.rockPiles) {
      if (!pile.available) continue;
      const dx = character.position.x - pile.x;
      const dz = character.position.z - pile.z;
      if (dx * dx + dz * dz <= rSq) {
        character.rocks = Math.min(this.constants.rock.maxCarry, character.rocks + pile.rocksGranted);
        pile.available = false;
        pile.respawnTimer = pile.respawnDuration;
        for (const m of pile.rocksMeshes) m.visible = false;
        return true;
      }
    }
    return false;
  }

  isPointInsideSolid(x, y, z, pad = 0) {
    for (const c of this.colliders) {
      if (
        x >= c.minX - pad && x <= c.maxX + pad &&
        y >= c.minY - pad && y <= c.maxY + pad &&
        z >= c.minZ - pad && z <= c.maxZ + pad
      ) {
        return true;
      }
    }
    return false;
  }

  getFloorHeightAt(x, z, currentY, radius) {
    let floorY = 0;
    for (const c of this.colliders) {
      if (
        x + radius > c.minX && x - radius < c.maxX &&
        z + radius > c.minZ && z - radius < c.maxZ
      ) {
        // Allow stepping smoothly onto low step platform or landing atop low crates
        if (currentY >= c.maxY - 0.52) {
          floorY = Math.max(floorY, c.maxY);
        }
      }
    }
    return floorY;
  }

  resolveHorizontalCollision(pos, radius, height) {
    // Clamp inside outer walls
    const limX = this.halfW - radius;
    const limZ = this.halfD - radius;
    pos.x = Math.max(-limX, Math.min(limX, pos.x));
    pos.z = Math.max(-limZ, Math.min(limZ, pos.z));

    for (const c of this.colliders) {
      if (c.coverType === "boundary") continue;
      // Ignore blocks we are standing above (or can step up smoothly onto low step)
      if (pos.y >= c.maxY - 0.48) continue;
      if (pos.y + height <= c.minY + 0.05) continue;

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
          // Center inside AABB: push out along shallowest axis
          const pushL = Math.abs(pos.x - c.minX);
          const pushR = Math.abs(c.maxX - pos.x);
          const pushN = Math.abs(pos.z - c.minZ);
          const pushS = Math.abs(c.maxZ - pos.z);
          const m = Math.min(pushL, pushR, pushN, pushS);
          if (m === pushL) pos.x = c.minX - radius;
          else if (m === pushR) pos.x = c.maxX + radius;
          else if (m === pushN) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }
  }

  raycastObstacles(origin, direction, maxDist) {
    let bestT = maxDist;
    let hitNormal = null;
    let hitPoint = null;
    let hitCollider = null;

    // Ground plane y = 0 check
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

  hasLineOfSight(fromVec, toVec) {
    const delta = new THREE.Vector3().subVectors(toVec, fromVec);
    const dist = delta.length();
    if (dist < 0.05) return true;
    delta.divideScalar(dist);
    const hit = this.raycastObstacles(fromVec, delta, dist - 0.12);
    return hit === null;
  }
}
