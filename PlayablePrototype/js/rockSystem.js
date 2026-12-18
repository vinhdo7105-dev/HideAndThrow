import * as THREE from "../vendor/three.module.min.js";

export class RockSystem {
  constructor(scene, constants, arena) {
    this.scene = scene;
    this.constants = constants;
    this.arena = arena;
    this.projectiles = [];
    this.particles = [];

    // Pre-allocated 3D Trajectory Arc Preview (26 dots + landing ring)
    this.arcGroup = new THREE.Group();
    this.arcGroup.visible = false;
    this.scene.add(this.arcGroup);

    this.arcDots = [];
    const dotGeo = new THREE.SphereGeometry(0.065, 8, 8);
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
      });
      const dot = new THREE.Mesh(dotGeo, mat);
      dot.visible = false;
      this.arcGroup.add(dot);
      this.arcDots.push(dot);
    }

    this.landingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.36, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.landingRing.visible = false;
    this.arcGroup.add(this.landingRing);
  }

  getThrowSpeed(chargeAlpha) {
    return THREE.MathUtils.lerp(
      this.constants.rock.minThrowSpeedMps,
      this.constants.rock.maxThrowSpeedMps,
      THREE.MathUtils.clamp(chargeAlpha, 0, 1)
    );
  }

  hideTrajectory() {
    this.arcGroup.visible = false;
  }

  updateTrajectoryPreview(origin, direction, chargeAlpha, characters, owner) {
    this.arcGroup.visible = true;
    const speed = this.getThrowSpeed(chargeAlpha);
    const gravity = this.constants.rock.throwGravityMps2;
    const dtStep = 0.055;

    let pos = origin.clone();
    let vel = direction.clone().normalize().multiplyScalar(speed);

    let hitEnemy = false;
    let hitPoint = null;
    let hitNormal = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < this.arcDots.length; i++) {
      const nextVel = vel.clone();
      nextVel.y -= gravity * dtStep;
      const nextPos = pos.clone().addScaledVector(vel, dtStep);
      nextPos.y -= 0.5 * gravity * dtStep * dtStep;

      const segDelta = new THREE.Vector3().subVectors(nextPos, pos);
      const segLen = segDelta.length();
      const segDir = segLen > 1e-5 ? segDelta.clone().divideScalar(segLen) : new THREE.Vector3(0, -1, 0);

      // Check opponent hit first along segment
      const charHit = this._checkSegmentCharacters(pos, nextPos, owner, characters);
      const obsHit = this.arena.raycastObstacles(pos, segDir, segLen);

      let chosenHit = null;
      if (charHit && (!obsHit || charHit.distance <= obsHit.distance)) {
        chosenHit = charHit;
        hitEnemy = true;
      } else if (obsHit) {
        chosenHit = obsHit;
      }

      if (chosenHit) {
        hitPoint = chosenHit.point;
        hitNormal = chosenHit.normal || new THREE.Vector3(0, 1, 0);
        for (let j = i; j < this.arcDots.length; j++) {
          this.arcDots[j].visible = false;
        }
        break;
      }

      const dot = this.arcDots[i];
      dot.visible = true;
      dot.position.copy(nextPos);
      const fade = 1 - i / this.arcDots.length;
      dot.scale.setScalar(0.55 + fade * 0.65);
      dot.material.opacity = 0.35 + fade * 0.60;

      pos = nextPos;
      vel = nextVel;
    }

    const fullPower = chargeAlpha >= this.constants.rock.fullChargeThreshold;
    const arcHex = hitEnemy
      ? this.constants.palette.arcTargetHit
      : fullPower
      ? this.constants.palette.arcFullCharge
      : this.constants.palette.arcNormal;

    for (const dot of this.arcDots) {
      if (dot.visible) dot.material.color.set(arcHex);
    }

    if (hitPoint) {
      this.landingRing.visible = true;
      this.landingRing.material.color.set(arcHex);
      this.landingRing.position.copy(hitPoint).addScaledVector(hitNormal, 0.04);
      const lookTarget = this.landingRing.position.clone().add(hitNormal);
      this.landingRing.lookAt(lookTarget);
    } else {
      this.landingRing.visible = false;
    }

    return { hitEnemy, fullPower };
  }

  spawnRock(owner, origin, direction, chargeAlpha) {
    const speed = this.getThrowSpeed(chargeAlpha);
    const fullCharge = chargeAlpha >= this.constants.rock.fullChargeThreshold;

    const geo = new THREE.DodecahedronGeometry(this.constants.rock.rockRadiusM * (fullCharge ? 1.24 : 1.0), 0);
    const mat = new THREE.MeshStandardMaterial({
      color: this.constants.palette.rockColor,
      emissive: fullCharge ? this.constants.palette.arcFullCharge : owner.preset.shirt,
      emissiveIntensity: fullCharge ? 0.55 : 0.16,
      roughness: 0.72,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.castShadow = true;
    this.scene.add(mesh);

    // Crisp ribbon trail
    const trailMax = 14;
    const trailPositions = new Float32Array(trailMax * 3);
    for (let i = 0; i < trailMax; i++) {
      trailPositions[i * 3] = origin.x;
      trailPositions[i * 3 + 1] = origin.y;
      trailPositions[i * 3 + 2] = origin.z;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: fullCharge ? this.constants.palette.arcFullCharge : 0xffffff,
      transparent: true,
      opacity: fullCharge ? 0.92 : 0.62,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    this.scene.add(trailLine);

    this.projectiles.push({
      owner,
      mesh,
      trailLine,
      trailHistory: Array.from({ length: trailMax }, () => origin.clone()),
      position: origin.clone(),
      velocity: direction.clone().normalize().multiplyScalar(speed),
      chargeAlpha,
      fullCharge,
      bounces: 0,
      age: 0,
      spin: new THREE.Vector3(10 + Math.random() * 6, 8 + Math.random() * 5, 6),
    });
  }

  spawnBurst(position, colorHex, count = 10, speed = 4.2) {
    const geo = new THREE.DodecahedronGeometry(0.065, 0);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(position);
      this.scene.add(mesh);
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        Math.random() * 1.4 + 0.2,
        (Math.random() - 0.5) * 2
      ).normalize();
      this.particles.push({
        mesh,
        velocity: dir.multiplyScalar(speed * (0.5 + Math.random() * 0.8)),
        life: 0.34 + Math.random() * 0.18,
        maxLife: 0.52,
      });
    }
  }

  update(dt, characters, callbacks) {
    const gravity = this.constants.rock.throwGravityMps2;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.age > 4.2) {
        this._removeProjectile(i);
        continue;
      }

      const prevPos = p.position.clone();
      p.velocity.y -= gravity * dt;
      p.position.addScaledVector(p.velocity, dt);

      const segDelta = new THREE.Vector3().subVectors(p.position, prevPos);
      const segLen = segDelta.length();
      const segDir = segLen > 1e-5 ? segDelta.clone().divideScalar(segLen) : new THREE.Vector3(0, -1, 0);

      // Check character hit first
      const charHit = this._checkSegmentCharacters(prevPos, p.position, p.owner, characters);
      const obsHit = this.arena.raycastObstacles(prevPos, segDir, segLen + this.constants.rock.rockRadiusM);

      if (charHit && (!obsHit || charHit.distance <= obsHit.distance)) {
        const victim = charHit.character;
        const isDirect = p.bounces === 0;
        const isHeadshot = charHit.isHeadshot;
        const isFull = isDirect && p.fullCharge;

        let dmg = this.constants.rock.baseDamage;
        if (isDirect) {
          if (isFull) dmg += this.constants.rock.fullChargeBonusDamage;
          if (isHeadshot) dmg += this.constants.rock.headshotBonusDamage;
        }

        const knockDir = new THREE.Vector3(p.velocity.x, 0, p.velocity.z).normalize();
        const res = victim.applyDamage(dmg, p.owner, knockDir, isHeadshot);
        if (res.hit) {
          this.spawnBurst(
            charHit.point,
            isHeadshot ? "#FFCA3A" : "#FF595E",
            isHeadshot ? 16 : 10,
            isHeadshot ? 6.0 : 4.2
          );
          if (callbacks.onCharacterHit) {
            callbacks.onCharacterHit({
              attacker: p.owner,
              victim,
              damage: dmg,
              isHeadshot,
              isFullCharge: isFull,
              eliminated: res.eliminated,
              point: charHit.point,
            });
          }
        }
        this._removeProjectile(i);
        continue;
      }

      if (obsHit) {
        p.bounces += 1;
        this.spawnBurst(obsHit.point, "#F2DFC4", 7, 3.2);
        if (callbacks.onBounce) callbacks.onBounce(obsHit.point);

        if (p.bounces > this.constants.rock.maxBounces) {
          this._removeProjectile(i);
          continue;
        }

        // Reflect with arcade restitution
        p.position.copy(obsHit.point).addScaledVector(obsHit.normal, this.constants.rock.rockRadiusM + 0.02);
        p.velocity.reflect(obsHit.normal).multiplyScalar(this.constants.rock.bounceRestitution);
        p.fullCharge = false;
      }

      // Sync visual rock & spin
      p.mesh.position.copy(p.position);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;

      // Update trail
      p.trailHistory.pop();
      p.trailHistory.unshift(p.position.clone());
      const posAttr = p.trailLine.geometry.getAttribute("position");
      for (let t = 0; t < p.trailHistory.length; t++) {
        const pt = p.trailHistory[t];
        posAttr.setXYZ(t, pt.x, pt.y, pt.z);
      }
      posAttr.needsUpdate = true;
    }

    // Update impact particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        pt.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.velocity.y -= 14.0 * dt;
      pt.mesh.position.addScaledVector(pt.velocity, dt);
      const frac = pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(Math.max(0.05, frac));
      pt.mesh.material.opacity = frac;
    }
  }

  clearAll() {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this._removeProjectile(i);
    }
    this.hideTrajectory();
  }

  _removeProjectile(index) {
    const p = this.projectiles[index];
    this.scene.remove(p.mesh);
    p.mesh.geometry.dispose();
    p.mesh.material.dispose();
    this.scene.remove(p.trailLine);
    p.trailLine.geometry.dispose();
    p.trailLine.material.dispose();
    this.projectiles.splice(index, 1);
  }

  _checkSegmentCharacters(p0, p1, owner, characters) {
    let bestHit = null;
    const rockR = this.constants.rock.rockRadiusM;
    const seg = new THREE.Vector3().subVectors(p1, p0);
    const segLen = seg.length();
    if (segLen < 1e-5) return null;

    for (const c of characters) {
      if (!c.alive || c === owner) continue;

      // 1. Headshot sphere check (follows Crouch & Q/E Peek!)
      const headCenter = c.getHeadWorldPosition();
      const headR = this.constants.player.headHitboxRadiusM + rockR;
      const headDist = this._closestPointOnSegment(p0, p1, headCenter);
      if (headDist.distSq <= headR * headR) {
        const travel = headDist.t * segLen;
        if (!bestHit || travel < bestHit.distance) {
          bestHit = {
            character: c,
            isHeadshot: true,
            distance: travel,
            point: headDist.closest,
            normal: new THREE.Vector3().subVectors(headDist.closest, headCenter).normalize(),
          };
          continue;
        }
      }

      // 2. Body cylinder/capsule check
      const bodyHeight = c.getCurrentHeight();
      const midPoint = new THREE.Vector3(c.position.x, c.position.y + bodyHeight * 0.45, c.position.z);
      const bodyCheck = this._closestPointOnSegment(p0, p1, midPoint);
      const pt = bodyCheck.closest;
      const dx = pt.x - c.position.x;
      const dz = pt.z - c.position.z;
      const bodyR = this.constants.player.capsuleRadiusM + rockR;

      if (
        pt.y >= c.position.y - 0.05 &&
        pt.y <= c.position.y + bodyHeight + 0.05 &&
        dx * dx + dz * dz <= bodyR * bodyR
      ) {
        const travel = bodyCheck.t * segLen;
        if (!bestHit || travel < bestHit.distance) {
          bestHit = {
            character: c,
            isHeadshot: false,
            distance: travel,
            point: pt,
            normal: new THREE.Vector3(dx, 0.2, dz).normalize(),
          };
        }
      }
    }

    return bestHit;
  }

  _closestPointOnSegment(a, b, point) {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ap = new THREE.Vector3().subVectors(point, a);
    const abLenSq = ab.lengthSq();
    const t = abLenSq > 1e-7 ? THREE.MathUtils.clamp(ap.dot(ab) / abLenSq, 0, 1) : 0;
    const closest = a.clone().addScaledVector(ab, t);
    return { t, closest, distSq: closest.distanceToSquared(point) };
  }
}
