import * as THREE from "../vendor/three.module.min.js";

function drawFaceCanvas(ctx, skinHex, expression) {
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  // Soft warm rosy cheeks (Mii / just volleyball charm)
  ctx.fillStyle = "rgba(255, 118, 128, 0.34)";
  ctx.beginPath();
  ctx.ellipse(82, 152, 16, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(174, 152, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#1E293B";
  ctx.fillStyle = "#1E293B";
  ctx.lineCap = "round";

  if (expression === "ko") {
    // X _ X knockout eyes
    ctx.lineWidth = 8;
    const drawX = (cx, cy) => {
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 12);
      ctx.lineTo(cx + 12, cy + 12);
      ctx.moveTo(cx + 12, cy - 12);
      ctx.lineTo(cx - 12, cy + 12);
      ctx.stroke();
    };
    drawX(96, 122);
    drawX(160, 122);
    ctx.beginPath();
    ctx.arc(128, 174, 14, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  if (expression === "hit") {
    // Wide shocked eyes + open O mouth
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(96, 122, 16, 0, Math.PI * 2);
    ctx.arc(160, 122, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1E293B";
    ctx.beginPath();
    ctx.arc(96, 122, 7, 0, Math.PI * 2);
    ctx.arc(160, 122, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#B91C1C";
    ctx.beginPath();
    ctx.ellipse(128, 168, 14, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Normal or Charging determined eyes
  const eyeH = expression === "charging" ? 11 : 17;
  ctx.fillStyle = "#1E293B";
  ctx.beginPath();
  ctx.ellipse(96, 124, 11, eyeH, 0, 0, Math.PI * 2);
  ctx.ellipse(160, 124, 11, eyeH, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bright eye highlights
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(100, 118, 4.5, 0, Math.PI * 2);
  ctx.arc(164, 118, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = 7;
  if (expression === "charging") {
    ctx.beginPath();
    ctx.moveTo(78, 96);
    ctx.lineTo(112, 108);
    ctx.moveTo(178, 96);
    ctx.lineTo(144, 108);
    ctx.stroke();
    // Focused grit mouth
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(108, 158, 40, 14);
    ctx.lineWidth = 4;
    ctx.strokeRect(108, 158, 40, 14);
  } else {
    ctx.beginPath();
    ctx.moveTo(82, 98);
    ctx.lineTo(108, 95);
    ctx.moveTo(148, 95);
    ctx.lineTo(174, 98);
    ctx.stroke();
    // Confident playful smile
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 152, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
}

function createJerseyTexture(shirtHex, accentHex, numberLabel) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = shirtHex;
  ctx.fillRect(0, 0, 256, 256);

  // Sporty collar & horizontal chest band (just volleyball jersey feel)
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 42, 256, 28);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(0, 70, 256, 8);

  // Back & front jersey number
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 72px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(numberLabel), 128, 145);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class StylizedCharacter {
  constructor(scene, config, constants) {
    this.scene = scene;
    this.constants = constants;
    this.id = config.id;
    this.name = config.name;
    this.isBot = !!config.isBot;
    this.numberLabel = config.numberLabel || 1;
    this.heroId = config.heroId || "aegis";
    this.preset = { ...config.preset };

    // Hero Skill State
    this.shieldTimer = 0;
    this.skillCooldown = 0;
    this.skillMaxCooldown = 0;
    this.scopeActive = false;
    this.scopeTimer = 0;
    this.markPos = null;
    this.markTimer = 0;

    // Universal Attack Empowerment State
    this.empowerTimer = 0;
    this.empowerCooldown = 0;
    this.empowerMaxCooldown = 0;

    // Gameplay State
    this.position = new THREE.Vector3(0, 0, 0);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = true;
    this.crouching = false;
    this.crouchAlpha = 0;
    this.peekInput = 0;
    this.peekAlpha = 0;

    this.health = constants.player.maxHealth;
    this.maxHealth = constants.player.maxHealth;
    this.rocks = constants.rock.startingRocks;
    this.maxRocks = constants.rock.maxCarry;
    this.alive = true;
    this.respawnTimer = 0;
    this.spawnProtection = constants.match.spawnProtectionSec;
    this.lastAttackerName = "";

    this.eliminations = 0;
    this.deaths = 0;

    // Combat & Procedural Animation State (60 FPS snappy feel)
    this.isCharging = false;
    this.chargeAlpha = 0;
    this.throwCooldown = 0;
    this.throwReleasePulse = 0;
    this.gaitPhase = Math.random() * Math.PI * 2;
    this.squashZ = 1.0;
    this.squashVel = 0.0;
    this.prevHorizVel = new THREE.Vector3();
    this.moveLeanPitch = 0;
    this.moveLeanRoll = 0;
    this.hitFlashTimer = 0;
    this.hitFaceTimer = 0;
    this.koTilt = 0;
    this.currentExpression = "normal";
    this.gkReadyStance = false;
    this.gkDiveTimer = 0;
    this.gkDiveDir = 0;
    this.gkDiveRoll = 0;
    this.catchWindowTimer = 0;
    this.catchCooldown = 0;
    this.isMatchLeader = false;
    this.meleeTimer = 0;
    this.meleeCooldown = 0;
    this.meleeComboStep = 0; // 1 = Left Jab, 2 = Right Cross, 3 = Uppercut Finisher
    this.meleeComboWindow = 0;
    this.stunTimer = 0;
    // Reusable scratch vectors to eliminate per-frame GC allocations!
    this._tmpHVel = new THREE.Vector3();
    this._tmpAccel = new THREE.Vector3();

    // Build 3D hierarchy
    this.root = new THREE.Group();
    this.scaleRoot = new THREE.Group();
    this.root.add(this.scaleRoot);

    this.pelvisPivot = new THREE.Group();
    this.scaleRoot.add(this.pelvisPivot);

    this.headPivot = new THREE.Group();
    this.pelvisPivot.add(this.headPivot);

    this.hatGroup = new THREE.Group();
    this.headPivot.add(this.hatGroup);

    this.leftArmPivot = new THREE.Group();
    this.rightArmPivot = new THREE.Group();
    this.pelvisPivot.add(this.leftArmPivot);
    this.pelvisPivot.add(this.rightArmPivot);

    this.leftLegPivot = new THREE.Group();
    this.rightLegPivot = new THREE.Group();
    this.scaleRoot.add(this.leftLegPivot);
    this.scaleRoot.add(this.rightLegPivot);

    this._buildMeshes();
    this.applyPreset(this.preset);
    this.scene.add(this.root);
  }

  _buildMeshes() {
    // Contact shadow blob on ground for instant spatial readability
    const blobGeo = new THREE.CircleGeometry(0.42, 20);
    const blobMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.blobShadow = new THREE.Mesh(blobGeo, blobMat);
    this.blobShadow.rotation.x = -Math.PI / 2;
    this.blobShadow.position.y = 0.02;
    this.root.add(this.blobShadow);

    // 3D Energy Shield Dome (Hero: Aegis)
    const shieldGeo = new THREE.IcosahedronGeometry(0.95, 2);
    this.shieldMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.shieldMesh = new THREE.Mesh(shieldGeo, this.shieldMat);
    this.shieldMesh.position.y = 0.88;
    this.shieldMesh.visible = false;
    const shieldWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.96, 1),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, wireframe: true, transparent: true, opacity: 0.55 })
    );
    this.shieldMesh.add(shieldWire);
    this.root.add(this.shieldMesh);

    // Perfect Catch / Deflect Front Ring Aura (Knockout City-inspired parry!)
    this.catchAura = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.055, 10, 24),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9 })
    );
    this.catchAura.position.set(0, 1.05, 0.58);
    this.catchAura.visible = false;
    this.scaleRoot.add(this.catchAura);

    // Floating Golden Leader Crown (visible above current #1 leader in FFA!)
    this.leaderCrown = new THREE.Mesh(
      new THREE.ConeGeometry(0.20, 0.24, 5),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.4,
      })
    );
    this.leaderCrown.rotation.x = Math.PI;
    this.leaderCrown.position.set(0, 0.62, 0);
    this.leaderCrown.visible = false;
    this.headPivot.add(this.leaderCrown);

    // Melee Fist Impact Flash Ring (visible briefly on punch!)
    this.meleeArcMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.42, 16, 1, -Math.PI * 0.4, Math.PI * 0.8),
      new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this.meleeArcMesh.position.set(0, 1.05, 0.78);
    this.meleeArcMesh.rotation.x = Math.PI * 0.5;
    this.meleeArcMesh.visible = false;
    this.scaleRoot.add(this.meleeArcMesh);

    this.faceCanvas = document.createElement("canvas");
    this.faceCanvas.width = 256;
    this.faceCanvas.height = 256;
    this.faceCtx = this.faceCanvas.getContext("2d");
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = THREE.SRGBColorSpace;

    this.skinMat = new THREE.MeshStandardMaterial({ color: this.preset.skin, roughness: 0.72 });
    this.faceMat = new THREE.MeshStandardMaterial({ map: this.faceTex, roughness: 0.68 });
    this.shirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    this.shortsMat = new THREE.MeshStandardMaterial({ color: this.preset.shorts, roughness: 0.80 });
    this.accentMat = new THREE.MeshStandardMaterial({ color: this.preset.accent, roughness: 0.65 });
    this.shoeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68 });

    // Torso (tapered sporty Mii body)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.26, 0.50, 16), this.shirtMat);
    torso.position.y = 0.30;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.pelvisPivot.add(torso);

    // Shorts hip base
    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.23, 0.22, 16), this.shortsMat);
    shorts.position.y = 0.02;
    shorts.castShadow = true;
    this.pelvisPivot.add(shorts);

    // Rounded stylized Mii head
    this.headPivot.position.set(0, 0.62, 0);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), this.faceMat);
    headMesh.position.y = 0.16;
    headMesh.rotation.y = -Math.PI / 2; // Align canvas front to +Z local forward
    headMesh.castShadow = true;
    this.headPivot.add(headMesh);
    this.headMesh = headMesh;

    // 3D AWP Scope Glint (Hero: Hawkeye)
    this.scopeGlint = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    this.scopeGlint.position.set(0, 0.16, 0.28);
    this.scopeGlint.visible = false;
    this.headPivot.add(this.scopeGlint);

    // Arms & Spherical Stylized Hands (Character faces +Z => Right is -X, Left is +X)
    this.leftArmPivot.position.set(0.30, 0.48, 0);
    this.rightArmPivot.position.set(-0.30, 0.48, 0);

    const buildArm = (pivot, isRight) => {
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.12, 6, 10), this.shirtMat);
      sleeve.position.y = -0.07;
      sleeve.castShadow = true;
      pivot.add(sleeve);

      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.16, 6, 10), this.skinMat);
      forearm.position.y = -0.23;
      forearm.castShadow = true;
      pivot.add(forearm);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), this.skinMat);
      hand.position.y = -0.37;
      hand.castShadow = true;
      pivot.add(hand);

      if (isRight) {
        this.heldRockMat = new THREE.MeshStandardMaterial({
          color: this.constants.palette.rockColor,
          emissive: "#FF9F1C",
          emissiveIntensity: 0.0,
          roughness: 0.78,
          flatShading: true,
        });
        this.heldRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.135, 0), this.heldRockMat);
        this.heldRock.position.set(0, -0.44, 0.08);
        this.heldRock.castShadow = true;
        pivot.add(this.heldRock);

        // Universal Attack Empowerment Hand Aura
        this.empowerAura = new THREE.Group();
        this.empowerAura.position.set(0, -0.44, 0.08);
        this.empowerAura.visible = false;
        const auraRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.19, 0.028, 8, 20),
          new THREE.MeshBasicMaterial({ color: 0xff595e, transparent: true, opacity: 0.85 })
        );
        const auraCore = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.22, 0),
          new THREE.MeshBasicMaterial({ color: 0xffca3a, wireframe: true, transparent: true, opacity: 0.65 })
        );
        this.empowerAura.add(auraRing);
        this.empowerAura.add(auraCore);
        pivot.add(this.empowerAura);
      }
    };
    buildArm(this.leftArmPivot, false);
    buildArm(this.rightArmPivot, true);

    // Legs & Sneakers
    this.leftLegPivot.position.set(0.12, 0.48, 0);
    this.rightLegPivot.position.set(-0.12, 0.48, 0);

    const buildLeg = (pivot) => {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.24, 6, 10), this.shortsMat);
      leg.position.y = -0.18;
      leg.castShadow = true;
      pivot.add(leg);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), this.shoeMat);
      shoe.position.set(0, -0.40, 0.04);
      shoe.castShadow = true;
      pivot.add(shoe);

      const shoeStripe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.04, 0.22), this.accentMat);
      shoeStripe.position.set(0, -0.37, 0.04);
      pivot.add(shoeStripe);
    };
    buildLeg(this.leftLegPivot);
    buildLeg(this.rightLegPivot);
  }

  applyPreset(preset) {
    this.preset = { ...this.preset, ...preset };
    this.skinMat.color.set(this.preset.skin);
    this.shortsMat.color.set(this.preset.shorts || "#2B2D42");
    this.accentMat.color.set(this.preset.accent || "#FFCA3A");

    if (this.shirtMat.map) this.shirtMat.map.dispose();
    this.shirtMat.map = createJerseyTexture(this.preset.shirt, this.preset.accent || "#FFCA3A", this.numberLabel);
    this.shirtMat.needsUpdate = true;

    this._setExpression(this.currentExpression, true);
    this._rebuildHat(this.preset.hat || "headband");
  }

  equipGoalkeeperGloves(colorHex = "#FFFFFF", cuffHex = "#0F172A") {
    const gloveMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.14,
      roughness: 0.45,
    });
    const cuffMat = new THREE.MeshStandardMaterial({ color: cuffHex, roughness: 0.6 });
    for (const pivot of [this.leftArmPivot, this.rightArmPivot]) {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.09, 10), cuffMat);
      cuff.position.y = -0.31;
      pivot.add(cuff);
      const mitt = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), gloveMat);
      mitt.scale.set(1.08, 1.18, 0.85);
      mitt.position.y = -0.41;
      mitt.castShadow = true;
      pivot.add(mitt);
    }
  }

  _rebuildHat(hatType) {
    while (this.hatGroup.children.length > 0) {
      this.hatGroup.remove(this.hatGroup.children[0]);
    }
    const hatMat = new THREE.MeshStandardMaterial({ color: this.preset.accent || "#FFCA3A", roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: "#2B2D42", roughness: 0.78 });

    if (hatType === "headband") {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.248, 0.075, 18), hatMat);
      band.position.y = 0.25;
      band.castShadow = true;
      this.hatGroup.add(band);

      const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.02), hatMat);
      tailL.position.set(-0.04, 0.20, -0.26);
      tailL.rotation.set(0.35, 0, 0.2);
      this.hatGroup.add(tailL);

      const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.02), hatMat);
      tailR.position.set(0.04, 0.21, -0.26);
      tailR.rotation.set(0.45, 0, -0.25);
      this.hatGroup.add(tailR);

      // Cute top hair cap
      const topHair = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), hairMat);
      topHair.position.y = 0.175;
      this.hatGroup.add(topHair);
    } else if (hatType === "cap") {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.248, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), hatMat);
      dome.position.y = 0.18;
      dome.castShadow = true;
      this.hatGroup.add(dome);

      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.035, 0.20), hatMat);
      brim.position.set(0, 0.21, 0.22);
      brim.rotation.x = 0.12;
      brim.castShadow = true;
      this.hatGroup.add(brim);
    } else if (hatType === "spiky") {
      const base = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
      base.position.y = 0.18;
      this.hatGroup.add(base);
      const spikes = [
        [0, 0.43, 0.06, 0.22, 0],
        [-0.12, 0.40, 0.02, 0.15, 0.45],
        [0.12, 0.40, 0.02, 0.15, -0.45],
        [0, 0.40, -0.10, -0.35, 0],
      ];
      for (const [sx, sy, sz, rx, rz] of spikes) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 7), hairMat);
        cone.position.set(sx, sy, sz);
        cone.rotation.set(rx, 0, rz);
        cone.castShadow = true;
        this.hatGroup.add(cone);
      }
    } else if (hatType === "beanie") {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.252, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hatMat);
      dome.position.y = 0.19;
      dome.castShadow = true;
      this.hatGroup.add(dome);

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 20), hatMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = 0.22;
      this.hatGroup.add(cuff);

      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), this.shoeMat);
      pom.position.y = 0.46;
      this.hatGroup.add(pom);
    }
  }

  _setExpression(expr, force = false) {
    if (!force && this.currentExpression === expr) return;
    this.currentExpression = expr;
    drawFaceCanvas(this.faceCtx, this.preset.skin, expr);
    this.faceTex.needsUpdate = true;
  }

  getCurrentHeight() {
    return THREE.MathUtils.lerp(
      this.constants.player.standingHeightM,
      this.constants.player.crouchingHeightM,
      this.crouchAlpha
    );
  }

  getHeadWorldPosition() {
    const out = new THREE.Vector3();
    this.headMesh.getWorldPosition(out);
    return out;
  }

  getThrowMuzzleWorldPosition() {
    const out = new THREE.Vector3();
    this.heldRock.getWorldPosition(out);
    // Slightly project forward along facing so rocks don't clip behind tight cover edges
    out.x += Math.sin(this.yaw) * 0.24;
    out.z += Math.cos(this.yaw) * 0.24;
    return out;
  }

  triggerJump() {
    if (!this.alive || !this.onGround) return false;
    this.velocity.y = this.constants.player.jumpVelocityMps;
    this.onGround = false;
    this.squashZ = 1.24;
    this.squashVel = -1.6;
    return true;
  }

  triggerThrowImpulse() {
    this.throwReleasePulse = 1.0;
    this.squashZ = 1.13;
    this.squashVel = -1.2;
    this.throwCooldown = this.constants.rock.throwCooldownSec;
  }

  applyDamage(dmg, attacker, knockDir, isHeadshot, knockMult = 1.0) {
    if (!this.alive || this.spawnProtection > 0) return { hit: false, eliminated: false };
    if (this.shieldTimer > 0) {
      return { hit: false, eliminated: false, blockedByShield: true };
    }
    this.health = Math.max(0, this.health - dmg);
    this.hitFlashTimer = 0.18;
    this.hitFaceTimer = 0.45;
    this.squashZ = isHeadshot ? 0.72 : 0.84;
    this.squashVel = 1.5;

    // Knockback impulse
    const k = this.constants.rock.knockbackImpulseMps * knockMult;
    this.velocity.x += knockDir.x * k;
    this.velocity.z += knockDir.z * k;
    if (this.onGround) {
      this.velocity.y = Math.max(this.velocity.y, 2.6);
      this.onGround = false;
    }

    if (this.health <= 0) {
      this.alive = false;
      this.isCharging = false;
      this.chargeAlpha = 0;
      this.empowerTimer = 0;
      this.respawnTimer = this.constants.match.respawnDelaySec;
      this.deaths += 1;
      this.lastAttackerName = attacker ? attacker.name : "Arena";
      this._setExpression("ko");
      return { hit: true, eliminated: true };
    }
    return { hit: true, eliminated: false };
  }

  respawnAt(spawnPoint) {
    this.position.set(spawnPoint.x, spawnPoint.y || 0, spawnPoint.z);
    this.velocity.set(0, 0, 0);
    // Face arena center on spawn
    this.yaw = Math.atan2(-this.position.x, -this.position.z);
    this.pitch = 0;
    this.onGround = true;
    this.crouching = false;
    this.crouchAlpha = 0;
    this.peekInput = 0;
    this.peekAlpha = 0;
    this.health = this.maxHealth;
    this.rocks = this.constants.rock.startingRocks;
    this.alive = true;
    this.isCharging = false;
    this.chargeAlpha = 0;
    this.respawnTimer = 0;
    this.spawnProtection = this.constants.match.spawnProtectionSec;
    this.shieldTimer = 0;
    this.skillCooldown = 0;
    this.skillMaxCooldown = 0;
    this.scopeActive = false;
    this.scopeTimer = 0;
    this.markPos = null;
    this.markTimer = 0;
    this.empowerTimer = 0;
    this.empowerCooldown = 0;
    this.empowerMaxCooldown = 0;
    this._empowerActiveFlag = false;
    this.koTilt = 0;
    this.squashZ = 1.18;
    this.squashVel = -1.2;
    this._setExpression("normal");
  }

  updatePhysics(dt, moveDirWorld, arena) {
    if (this.throwCooldown > 0) this.throwCooldown = Math.max(0, this.throwCooldown - dt);
    if (this.spawnProtection > 0) this.spawnProtection = Math.max(0, this.spawnProtection - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.skillCooldown > 0) this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    if (this.scopeTimer > 0) this.scopeTimer = Math.max(0, this.scopeTimer - dt);
    if (this.markTimer > 0) this.markTimer = Math.max(0, this.markTimer - dt);
    if (this.empowerTimer > 0) this.empowerTimer = Math.max(0, this.empowerTimer - dt);
    if (this.empowerCooldown > 0) this.empowerCooldown = Math.max(0, this.empowerCooldown - dt);
    if (this.catchWindowTimer > 0) this.catchWindowTimer = Math.max(0, this.catchWindowTimer - dt);
    if (this.catchCooldown > 0) this.catchCooldown = Math.max(0, this.catchCooldown - dt);
    if (this.meleeTimer > 0) this.meleeTimer = Math.max(0, this.meleeTimer - dt);
    if (this.meleeCooldown > 0) this.meleeCooldown = Math.max(0, this.meleeCooldown - dt);
    if (this.meleeComboWindow > 0) {
      this.meleeComboWindow = Math.max(0, this.meleeComboWindow - dt);
      if (this.meleeComboWindow <= 0) this.meleeComboStep = 0;
    }
    if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);

    if (!this.alive) {
      this.respawnTimer = Math.max(0, this.respawnTimer - dt);
      return;
    }

    // Target speed respects crouch, scope & charging throw
    let maxSpeed = this.crouching
      ? this.constants.player.crouchSpeedMps
      : this.constants.player.walkSpeedMps;
    if (this.scopeActive) {
      maxSpeed *= 0.58;
    }
    if (this.isCharging) {
      maxSpeed *= this.constants.player.chargeMoveSpeedMultiplier;
    }
    if (this.stunTimer > 0) {
      maxSpeed *= 0.28;
    }

    const desiredVx = moveDirWorld.x * maxSpeed;
    const desiredVz = moveDirWorld.z * maxSpeed;
    const accelRate = this.onGround ? 18.0 : 6.5;
    const t = 1 - Math.exp(-accelRate * dt);
    this.velocity.x += (desiredVx - this.velocity.x) * t;
    this.velocity.z += (desiredVz - this.velocity.z) * t;

    // Gravity
    this.velocity.y -= this.constants.player.gravityMps2 * dt;

    // Integrate
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += this.velocity.y * dt;

    // Horizontal cover collision
    arena.resolveHorizontalCollision(
      this.position,
      this.constants.player.capsuleRadiusM,
      this.getCurrentHeight()
    );

    // Ground & step-platform collision
    const floorY = arena.getFloorHeightAt(
      this.position.x,
      this.position.z,
      this.position.y,
      this.constants.player.capsuleRadiusM
    );

    if (this.position.y <= floorY) {
      if (!this.onGround && this.velocity.y < -3.0) {
        // Snappy landing squash impulse
        this.squashZ = 0.78;
        this.squashVel = 1.9;
      }
      this.position.y = floorY;
      this.velocity.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }
  }

  updateProceduralAnimation(dt, showcaseOverride = null) {
    // 1. Elastic Squash & Stretch spring
    const springK = 165.0;
    const damping = 14.5;
    const springAcc = (1.0 - this.squashZ) * springK - this.squashVel * damping;
    this.squashVel += springAcc * dt;
    this.squashZ = THREE.MathUtils.clamp(this.squashZ + this.squashVel * dt, 0.68, 1.32);
    const invXZ = 1 / Math.sqrt(this.squashZ);
    this.scaleRoot.scale.set(invXZ, this.squashZ, invXZ);

    // Sync world root
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;

    // Ground contact shadow stays anchored near floor
    this.blobShadow.scale.setScalar(Math.max(0.55, 1.0 - this.position.y * 0.14));

    // Handle KO tumble
    if (!this.alive) {
      this.koTilt = THREE.MathUtils.lerp(this.koTilt, -Math.PI * 0.47, 1 - Math.exp(-12 * dt));
      this.scaleRoot.rotation.set(this.koTilt, 0, 0.2);
      this.pelvisPivot.position.y = 0.25;
      this.heldRock.visible = false;
      this.empowerAura.visible = false;
      this.shieldMesh.visible = false;
      this.scopeGlint.visible = false;
      if (this.catchAura) this.catchAura.visible = false;
      if (this.leaderCrown) this.leaderCrown.visible = false;
      if (this.meleeArcMesh) this.meleeArcMesh.visible = false;
      return;
    }

    // Goalkeeper full-stretch sideways dive roll animation
    if (this.gkDiveTimer > 0) {
      this.gkDiveTimer = Math.max(0, this.gkDiveTimer - dt);
    }
    const targetDiveRoll = this.gkDiveTimer > 0 ? this.gkDiveDir * 0.98 : 0;
    this.gkDiveRoll = THREE.MathUtils.lerp(this.gkDiveRoll, targetDiveRoll, 1 - Math.exp(-16 * dt));
    this.scaleRoot.rotation.set(0, 0, this.gkDiveRoll);

    // Shield dome & AWP scope glint visuals
    if (this.shieldTimer > 0) {
      this.shieldMesh.visible = true;
      this.shieldMesh.rotation.y += dt * 1.4;
      this.shieldMat.opacity = 0.22 + Math.sin(performance.now() * 0.01) * 0.07;
    } else {
      this.shieldMesh.visible = false;
    }
    this.scopeGlint.visible = !!this.scopeActive;
    if (this.catchAura) {
      this.catchAura.visible = this.catchWindowTimer > 0;
      if (this.catchAura.visible) {
        this.catchAura.rotation.z += dt * 10;
        const sc = 0.92 + Math.sin(performance.now() * 0.025) * 0.12;
        this.catchAura.scale.setScalar(sc);
      }
    }
    if (this.leaderCrown) {
      this.leaderCrown.visible = !!this.isMatchLeader;
      if (this.leaderCrown.visible) {
        this.leaderCrown.rotation.y += dt * 2.2;
        this.leaderCrown.position.y = 0.62 + Math.sin(performance.now() * 0.005) * 0.05;
      }
    }
    if (this.meleeArcMesh) {
      this.meleeArcMesh.visible = this.meleeTimer > 0.04;
      if (this.meleeArcMesh.visible) {
        const prog = 1 - this.meleeTimer / 0.22;
        this.meleeArcMesh.scale.setScalar(0.8 + prog * 0.95);
        this.meleeArcMesh.material.opacity = Math.max(0, 0.95 - prog * 0.9);
        this.meleeArcMesh.material.color.setHex(this.meleeComboStep === 3 ? 0xf97316 : 0xfde047);
      }
    }

    // Hit flash & spawn protection blink
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      this.shirtMat.emissive.setHex(0xffffff);
      this.shirtMat.emissiveIntensity = 0.65;
    } else if (this.spawnProtection > 0) {
      this.shirtMat.emissive.setHex(0x7fd3ff);
      this.shirtMat.emissiveIntensity = Math.sin(performance.now() * 0.025) > 0 ? 0.35 : 0.0;
    } else {
      this.shirtMat.emissiveIntensity = 0.0;
    }

    if (this.hitFaceTimer > 0) {
      this.hitFaceTimer = Math.max(0, this.hitFaceTimer - dt);
      this._setExpression("hit");
    } else if (this.isCharging || showcaseOverride === "charge") {
      this._setExpression("charging");
    } else {
      this._setExpression("normal");
    }

    // Smooth Crouch & Peek transitions
    const wantCrouch = this.crouching || showcaseOverride === "crouch";
    this.crouchAlpha = THREE.MathUtils.lerp(this.crouchAlpha, wantCrouch ? 1 : 0, 1 - Math.exp(-15 * dt));

    let targetPeek = this.peekInput;
    if (showcaseOverride === "peekL") targetPeek = -1;
    if (showcaseOverride === "peekR") targetPeek = 1;
    this.peekAlpha = THREE.MathUtils.lerp(this.peekAlpha, targetPeek, 1 - Math.exp(-14 * dt));

    // Acceleration-driven Lean (zero per-frame Vector3 allocation!)
    const hVel = this._tmpHVel.set(this.velocity.x, 0, this.velocity.z);
    let speed = hVel.length();
    if (showcaseOverride === "run") speed = this.constants.player.walkSpeedMps;
    const speedRatio = THREE.MathUtils.clamp(speed / this.constants.player.walkSpeedMps, 0, 1);

    const safeDt = Math.max(dt, 0.008);
    const accelWorld = this._tmpAccel.subVectors(hVel, this.prevHorizVel).divideScalar(safeDt);
    this.prevHorizVel.copy(hVel);

    // Transform accel into character local space (forward = +Z, right = -X in Three.js yaw)
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const localFwdAcc = accelWorld.x * sinY + accelWorld.z * cosY;
    const localRightAcc = accelWorld.x * cosY - accelWorld.z * sinY;

    const tgtLeanPitch = THREE.MathUtils.clamp(localFwdAcc * 0.011 + (showcaseOverride === "run" ? 0.14 : 0), -0.22, 0.22);
    const tgtLeanRoll = THREE.MathUtils.clamp(-localRightAcc * 0.013, -0.25, 0.25);
    this.moveLeanPitch = THREE.MathUtils.lerp(this.moveLeanPitch, tgtLeanPitch, 1 - Math.exp(-14 * dt));
    this.moveLeanRoll = THREE.MathUtils.lerp(this.moveLeanRoll, tgtLeanRoll, 1 - Math.exp(-14 * dt));

    // Snappy 60 FPS Gait Cycle
    if (speedRatio > 0.05 && this.onGround) {
      this.gaitPhase += dt * THREE.MathUtils.lerp(7.5, 14.5, speedRatio);
    } else {
      this.gaitPhase += dt * 2.8;
    }

    const runBounce = this.onGround && speedRatio > 0.05
      ? Math.abs(Math.sin(this.gaitPhase)) * 0.095 * speedRatio
      : Math.sin(this.gaitPhase) * 0.018;

    const basePelvisY = THREE.MathUtils.lerp(0.50, 0.23, this.crouchAlpha);
    // Peek shifts upper body laterally around cover edge
    // In local space (+Z is forward, -X is character right, +X is character left)
    const peekSideX = -this.peekAlpha * 0.34;
    const peekRoll = this.peekAlpha * THREE.MathUtils.degToRad(this.constants.player.peekLeanDeg);

    const effectiveCharge = showcaseOverride === "charge" ? 0.92 : this.chargeAlpha;
    if (this.throwReleasePulse > 0) {
      this.throwReleasePulse = Math.max(0, this.throwReleasePulse - dt * 5.2);
    }

    const meleeTwist =
      this.meleeTimer > 0
        ? (this.meleeComboStep === 1 ? -0.75 : this.meleeComboStep === 2 ? 0.85 : 1.15) * (this.meleeTimer / 0.22)
        : 0;
    const torsoTwistY = -effectiveCharge * 0.58 + this.throwReleasePulse * 0.68 + meleeTwist;
    const crouchPitch = this.crouchAlpha * 0.26;

    this.pelvisPivot.position.set(peekSideX, basePelvisY + runBounce, 0);
    this.pelvisPivot.rotation.set(this.moveLeanPitch + crouchPitch, torsoTwistY, this.moveLeanRoll + peekRoll);

    // Head Look-At (tracks aim pitch and counter-rotates torso twist so eyes stay locked on target!)
    this.headPivot.rotation.set(
      THREE.MathUtils.clamp(-this.pitch * 0.65, -0.5, 0.5),
      -torsoTwistY * 0.78,
      -peekRoll * 0.4
    );

    // Legs
    const legSwing = !this.onGround ? 0.55 : Math.sin(this.gaitPhase) * 0.72 * speedRatio;
    const legHipY = THREE.MathUtils.lerp(0.48, 0.28, this.crouchAlpha);
    this.leftLegPivot.position.y = legHipY;
    this.rightLegPivot.position.y = legHipY;
    this.leftLegPivot.rotation.set(legSwing - this.crouchAlpha * 0.55, 0, 0);
    this.rightLegPivot.rotation.set((!this.onGround ? -0.45 : -legSwing) - this.crouchAlpha * 0.55, 0, 0);

    // Procedural Arms (Melee Punch -> Catch Stance -> GK Dive/Spread -> Idle/Run swing -> Windup -> Throw)
    if (this.meleeTimer > 0) {
      const punch = Math.min(1, this.meleeTimer / 0.20);
      if (this.meleeComboStep === 1) {
        // Left Jab straight forward
        this.leftArmPivot.rotation.set(-1.75 * punch, 0, 0.12);
        this.rightArmPivot.rotation.set(0.45, 0, -0.32);
      } else if (this.meleeComboStep === 2) {
        // Right Cross straight forward
        this.leftArmPivot.rotation.set(0.45, 0, 0.32);
        this.rightArmPivot.rotation.set(-1.85 * punch, 0, -0.12);
      } else {
        // Combo 3: Explosive Double Uppercut!
        this.leftArmPivot.rotation.set(-2.45 * punch, 0, 0.25);
        this.rightArmPivot.rotation.set(-2.45 * punch, 0, -0.25);
      }
    } else if (this.catchWindowTimer > 0) {
      // Both hands snapped forward ready to catch incoming rock!
      this.leftArmPivot.rotation.set(-1.55, 0, -0.25);
      this.rightArmPivot.rotation.set(-1.55, 0, 0.25);
    } else if (this.gkDiveTimer > 0) {
      // Full-stretch diving arms reaching high & wide!
      this.leftArmPivot.rotation.set(-2.55, 0, 0.48);
      this.rightArmPivot.rotation.set(-2.55, 0, -0.48);
    } else if (this.gkReadyStance) {
      // Classic Handball Goalkeeper Star-Spread defensive stance!
      this.leftArmPivot.rotation.set(-0.55, 0, 1.15);
      this.rightArmPivot.rotation.set(-0.55, 0, -1.15);
    } else {
      const leftArmPitch = effectiveCharge > 0.04
        ? THREE.MathUtils.lerp(-0.2, -1.25, effectiveCharge)
        : -legSwing * 0.65;
      this.leftArmPivot.rotation.set(leftArmPitch, 0, 0.16 + effectiveCharge * 0.25);

      let rightArmPitch = legSwing * 0.65;
      let rightArmRoll = -0.16;
      if (this.throwReleasePulse > 0.04) {
        // Snappy forward whip follow-through toward +Z!
        rightArmPitch = THREE.MathUtils.lerp(-0.4, -1.85, this.throwReleasePulse);
        rightArmRoll = -0.22;
      } else if (effectiveCharge > 0.04) {
        // High over-the-shoulder windup toward -Z & +Y (super readable to opponents!)
        rightArmPitch = THREE.MathUtils.lerp(0.65, 2.45, effectiveCharge);
        rightArmRoll = -0.35;
      } else if (this.rocks > 0) {
        rightArmPitch = -0.45 + legSwing * 0.22;
      }
      this.rightArmPivot.rotation.set(rightArmPitch, 0, rightArmRoll);
    }

    // Held rock visual indicator, Full-Power glow & Universal Empower Aura
    const isEmpowered = this.empowerTimer > 0;
    this.empowerAura.visible = this.alive && isEmpowered;
    if (isEmpowered) {
      this.empowerAura.rotation.z += dt * 6.0;
      this.empowerAura.rotation.x += dt * 4.0;
      const pulse = 1.0 + Math.sin(performance.now() * 0.016) * 0.14;
      this.empowerAura.scale.setScalar(pulse);
    }

    this.heldRock.visible = this.alive && (this.rocks > 0 || showcaseOverride === "charge");
    const rockScale = THREE.MathUtils.lerp(1.0, 1.28, effectiveCharge) * (isEmpowered ? 1.22 : 1.0);
    this.heldRock.scale.setScalar(rockScale);
    const fullPower = effectiveCharge >= this.constants.rock.fullChargeThreshold;
    if (isEmpowered) {
      this.heldRockMat.emissive.set("#FF595E");
      this.heldRockMat.emissiveIntensity = 0.95;
    } else {
      this.heldRockMat.emissive.set("#FF9F1C");
      this.heldRockMat.emissiveIntensity = fullPower ? 0.65 : effectiveCharge * 0.25;
    }
  }
}
