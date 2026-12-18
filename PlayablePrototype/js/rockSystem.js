import * as THREE from "../vendor/three.module.min.js";

export class RockSystem {
  constructor(scene, constants, arena) {
    this.scene = scene;
    this.constants = constants;
    this.arena = arena;
    this.projectiles = [];
    this.particles = [];
    this.shockwaves = [];

    // Pre-allocated shared geometries & material cache (eliminates per-hit GC/GPU spikes!)
    this._particleGeo = new THREE.DodecahedronGeometry(0.065, 0);
    this._particleMats = new Map();
    this._swRingGeo = new THREE.RingGeometry(0.15, 0.32, 24);
    this._swDomeGeo = new THREE.SphereGeometry(0.25, 12, 10);
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();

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

  getThrowSpeed(chargeAlpha, scoped = false, empowered = false) {
    const base = THREE.MathUtils.lerp(
      this.constants.rock.minThrowSpeedMps,
      this.constants.rock.maxThrowSpeedMps,
      THREE.MathUtils.clamp(chargeAlpha, 0, 1)
    );
    let speed = scoped ? base * 1.38 : base;
    if (empowered) speed *= 1.22;
    return speed;
  }

  hideTrajectory() {
    this.arcGroup.visible = false;
  }

  updateTrajectoryPreview(origin, direction, chargeAlpha, characters, owner, scoped = false, empowered = false, curveVec = null) {
    this.arcGroup.visible = true;
    const speed = this.getThrowSpeed(chargeAlpha, scoped, empowered);
    const gravity = this.constants.rock.throwGravityMps2 * (scoped ? 0.55 : 1.0);
    const dtStep = 0.055;

    let pos = origin.clone();
    let vel = direction.clone().normalize().multiplyScalar(speed);

    let hitEnemy = false;
    let hitPoint = null;
    let hitNormal = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < this.arcDots.length; i++) {
      const nextVel = vel.clone();
      nextVel.y -= gravity * dtStep;
      if (curveVec) nextVel.addScaledVector(curveVec, dtStep);
      const nextPos = pos.clone().addScaledVector(vel, dtStep);
      nextPos.y -= 0.5 * gravity * dtStep * dtStep;
      if (curveVec) nextPos.addScaledVector(curveVec, 0.5 * dtStep * dtStep);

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
    const hasCurve = !!(curveVec && curveVec.lengthSq() > 1);
    const arcHex = hitEnemy
      ? this.constants.palette.arcTargetHit
      : empowered
      ? "#FF595E"
      : hasCurve
      ? "#22D3EE"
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

  spawnRock(owner, origin, direction, chargeAlpha, scoped = false, empowered = false, curveVec = null) {
    const speed = this.getThrowSpeed(chargeAlpha, scoped, empowered);
    const fullCharge = chargeAlpha >= this.constants.rock.fullChargeThreshold;
    const rockGravity = this.constants.rock.throwGravityMps2 * (scoped ? 0.55 : 1.0);
    const hasCurve = !!(curveVec && curveVec.lengthSq() > 1);

    const radiusMult = empowered ? 1.32 : fullCharge ? 1.24 : 1.0;
    const geo = new THREE.DodecahedronGeometry(this.constants.rock.rockRadiusM * radiusMult, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: empowered ? 0xffd166 : hasCurve ? 0x67e8f9 : scoped ? 0xfef08a : this.constants.palette.rockColor,
      emissive: empowered ? "#FF595E" : hasCurve ? "#22D3EE" : scoped ? "#38BDF8" : fullCharge ? this.constants.palette.arcFullCharge : owner.preset.shirt,
      emissiveIntensity: empowered ? 0.95 : hasCurve ? 0.72 : scoped ? 0.72 : fullCharge ? 0.55 : 0.16,
      roughness: empowered ? 0.45 : 0.72,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.castShadow = true;
    this.scene.add(mesh);

    // Crisp ribbon trail
    const trailMax = empowered ? 20 : hasCurve || scoped ? 18 : 14;
    const trailPositions = new Float32Array(trailMax * 3);
    for (let i = 0; i < trailMax; i++) {
      trailPositions[i * 3] = origin.x;
      trailPositions[i * 3 + 1] = origin.y;
      trailPositions[i * 3 + 2] = origin.z;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: empowered ? "#FF595E" : hasCurve ? "#22D3EE" : scoped ? "#38BDF8" : fullCharge ? this.constants.palette.arcFullCharge : 0xffffff,
      transparent: true,
      opacity: empowered ? 0.96 : hasCurve || scoped || fullCharge ? 0.92 : 0.62,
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
      curveAccel: curveVec ? curveVec.clone() : null,
      gravity: rockGravity,
      scoped: !!scoped,
      empowered: !!empowered,
      splashTriggered: false,
      chargeAlpha,
      fullCharge,
      bounces: 0,
      age: 0,
      spin: new THREE.Vector3(10 + Math.random() * 6, 8 + Math.random() * 5, 6),
    });
  }

  /**
   * Returns true if an enemy rock is heading directly toward `targetChar` within danger range
   * so HUD can show a crisp "⚠️ ĐỠ ĐÁ! (RMB)" prompt!
   */
  hasIncomingThreat(targetChar) {
    if (!targetChar || !targetChar.alive) return false;
    const center = new THREE.Vector3(targetChar.position.x, targetChar.position.y + 1.0, targetChar.position.z);
    for (const p of this.projectiles) {
      if (p.owner === targetChar) continue;
      const toMe = new THREE.Vector3().subVectors(center, p.position);
      const dist = toMe.length();
      if (dist > 8.5 || dist < 0.2) continue;
      const speed = p.velocity.length();
      if (speed < 6.0) continue;
      const dot = toMe.divideScalar(dist).dot(p.velocity.clone().divideScalar(speed));
      if (dot > 0.86) return true;
    }
    return false;
  }

  spawnShockwave(position, radius = 2.3, colorHex = "#FF595E") {
    if (this.shockwaves.length >= 10) this._removeShockwave(0);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this._swRingGeo, ringMat);
    ringMesh.position.set(position.x, Math.max(0.08, position.y), position.z);
    ringMesh.rotation.x = -Math.PI / 2;
    this.scene.add(ringMesh);

    const domeMat = new THREE.MeshBasicMaterial({
      color: "#FF9F1C",
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const domeMesh = new THREE.Mesh(this._swDomeGeo, domeMat);
    domeMesh.position.copy(position);
    this.scene.add(domeMesh);

    this.shockwaves.push({
      ringMesh,
      domeMesh,
      life: 0.32,
      maxLife: 0.32,
      targetRadius: radius,
    });
  }

  _triggerEmpowerSplash(impactPoint, owner, directVictim, characters, callbacks) {
    const radius = 2.3;
    this.spawnShockwave(impactPoint, radius, "#FF595E");
    this.spawnBurst(impactPoint, "#FF9F1C", 16, 6.2);
    if (callbacks.onEmpowerImpact) {
      callbacks.onEmpowerImpact(impactPoint);
    }

    for (const c of characters) {
      if (!c.alive || c === owner || c === directVictim) continue;
      const center = new THREE.Vector3(c.position.x, c.position.y + c.getCurrentHeight() * 0.5, c.position.z);
      const dist = center.distanceTo(impactPoint);
      if (dist > radius) continue;

      const knockDir = new THREE.Vector3(c.position.x - impactPoint.x, 0, c.position.z - impactPoint.z);
      if (knockDir.lengthSq() > 1e-5) knockDir.normalize();
      else knockDir.set(0, 0, 1);

      const res = c.applyDamage(1, owner, knockDir, false, 1.15);
      if (res.blockedByShield) {
        this.spawnBurst(center, "#38BDF8", 12, 4.8);
        if (callbacks.onShieldBlock) {
          callbacks.onShieldBlock({ attacker: owner, victim: c, point: center });
        }
      } else if (res.hit) {
        this.spawnBurst(center, "#FF9F1C", 10, 4.4);
        if (callbacks.onCharacterHit) {
          callbacks.onCharacterHit({
            attacker: owner,
            victim: c,
            damage: 1,
            isHeadshot: false,
            isFullCharge: false,
            isEmpowered: true,
            isSplash: true,
            eliminated: res.eliminated,
            point: impactPoint,
          });
        }
      }
    }
  }

  _getParticleMat(colorHex) {
    let mat = this._particleMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this._particleMats.set(colorHex, mat);
    }
    return mat;
  }

  spawnBurst(position, colorHex, count = 10, speed = 4.2) {
    // Cap particle pool cleanly so rapid brawls never drop FPS
    const maxParticles = 56;
    const spawnN = Math.min(count, 14);
    while (this.particles.length + spawnN > maxParticles && this.particles.length > 0) {
      const old = this.particles.shift();
      this.scene.remove(old.mesh);
    }
    const mat = this._getParticleMat(colorHex);
    for (let i = 0; i < spawnN; i++) {
      const mesh = new THREE.Mesh(this._particleGeo, mat);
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
        life: 0.32 + Math.random() * 0.16,
        maxLife: 0.48,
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
      p.velocity.y -= (p.gravity || gravity) * dt;
      if (p.curveAccel && p.bounces === 0) {
        p.velocity.addScaledVector(p.curveAccel, dt);
      }
      p.position.addScaledVector(p.velocity, dt);

      const segDelta = new THREE.Vector3().subVectors(p.position, prevPos);
      const segLen = segDelta.length();
      const segDir = segLen > 1e-5 ? segDelta.clone().divideScalar(segLen) : new THREE.Vector3(0, -1, 0);

      // Check character hit first
      const charHit = this._checkSegmentCharacters(prevPos, p.position, p.owner, characters);
      const obsHit = this.arena.raycastObstacles(prevPos, segDir, segLen + this.constants.rock.rockRadiusM);

      if (charHit && (!obsHit || charHit.distance <= obsHit.distance)) {
        const victim = charHit.character;

        // PERFECT CATCH / DEFLECT (Knockout City-inspired parry!)
        if (victim.catchWindowTimer > 0) {
          victim.catchWindowTimer = 0;
          victim.rocks = Math.min(victim.maxRocks, victim.rocks + 1);
          victim.empowerTimer = 4.2;
          victim._empowerActiveFlag = true;
          victim.squashZ = 1.22;
          victim.squashVel = -1.8;
          this.spawnShockwave(charHit.point, 2.2, "#22D3EE");
          this.spawnBurst(charHit.point, "#22D3EE", 16, 5.8);
          if (callbacks.onPerfectCatch) {
            callbacks.onPerfectCatch({ catcher: victim, attacker: p.owner, point: charHit.point });
          }
          this._removeProjectile(i);
          continue;
        }

        const isDirect = p.bounces === 0;
        const isHeadshot = charHit.isHeadshot;
        const isFull = isDirect && p.fullCharge;
        const isEmpowered = isDirect && p.empowered;

        let dmg = this.constants.rock.baseDamage;
        if (isDirect) {
          if (isFull) dmg += this.constants.rock.fullChargeBonusDamage;
          if (isHeadshot) dmg += this.constants.rock.headshotBonusDamage;
          if (isEmpowered) dmg += 1;
          dmg = Math.min(3, dmg);
        }

        const knockDir = new THREE.Vector3(p.velocity.x, 0, p.velocity.z).normalize();
        const res = victim.applyDamage(dmg, p.owner, knockDir, isHeadshot, isEmpowered ? 1.65 : 1.0);
        if (res.blockedByShield) {
          this.spawnBurst(charHit.point, "#38BDF8", 14, 5.2);
          if (callbacks.onShieldBlock) {
            callbacks.onShieldBlock({ attacker: p.owner, victim, point: charHit.point });
          }
          if (isEmpowered && !p.splashTriggered) {
            p.splashTriggered = true;
            this._triggerEmpowerSplash(charHit.point, p.owner, victim, characters, callbacks);
          }
          this._removeProjectile(i);
          continue;
        }
        if (res.hit) {
          this.spawnBurst(
            charHit.point,
            isHeadshot ? "#FFCA3A" : isEmpowered ? "#FF9F1C" : "#FF595E",
            isHeadshot || isEmpowered ? 16 : 10,
            isHeadshot || isEmpowered ? 6.0 : 4.2
          );
          if (callbacks.onCharacterHit) {
            callbacks.onCharacterHit({
              attacker: p.owner,
              victim,
              damage: dmg,
              isHeadshot,
              isFullCharge: isFull,
              isEmpowered,
              isSplash: false,
              eliminated: res.eliminated,
              point: charHit.point,
            });
          }
        }
        if (isEmpowered && !p.splashTriggered) {
          p.splashTriggered = true;
          this._triggerEmpowerSplash(charHit.point, p.owner, victim, characters, callbacks);
        }
        this._removeProjectile(i);
        continue;
      }

      if (obsHit) {
        p.bounces += 1;
        this.spawnBurst(obsHit.point, "#F2DFC4", 7, 3.2);
        if (p.empowered && !p.splashTriggered) {
          p.splashTriggered = true;
          this._triggerEmpowerSplash(obsHit.point, p.owner, null, characters, callbacks);
        }
        if (callbacks.onBounce) callbacks.onBounce(obsHit.point);

        if (p.bounces > this.constants.rock.maxBounces) {
          this._removeProjectile(i);
          continue;
        }

        // Reflect with arcade restitution
        p.position.copy(obsHit.point).addScaledVector(obsHit.normal, this.constants.rock.rockRadiusM + 0.02);
        p.velocity.reflect(obsHit.normal).multiplyScalar(this.constants.rock.bounceRestitution);
        p.fullCharge = false;
        p.empowered = false;
      }

      // Sync visual rock & spin
      p.mesh.position.copy(p.position);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;

      // Update trail (reuse popped Vector3 — ZERO allocation per frame!)
      const reusedPt = p.trailHistory.pop();
      reusedPt.copy(p.position);
      p.trailHistory.unshift(reusedPt);
      const posAttr = p.trailLine.geometry.getAttribute("position");
      for (let t = 0; t < p.trailHistory.length; t++) {
        const pt = p.trailHistory[t];
        posAttr.setXYZ(t, pt.x, pt.y, pt.z);
      }
      posAttr.needsUpdate = true;
    }

    // Update impact particles (shared geo & cached material — zero GC!)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.velocity.y -= 14.0 * dt;
      pt.mesh.position.addScaledVector(pt.velocity, dt);
      const frac = pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(Math.max(0.05, frac));
    }

    // Update shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this._removeShockwave(i);
        continue;
      }
      const prog = 1 - sw.life / sw.maxLife;
      const ringScale = 1 + (sw.targetRadius / 0.32 - 1) * prog;
      sw.ringMesh.scale.setScalar(ringScale);
      sw.ringMesh.material.opacity = 0.92 * (1 - prog);
      const domeScale = 1 + (sw.targetRadius / 0.25 - 1) * prog * 0.65;
      sw.domeMesh.scale.setScalar(domeScale);
      sw.domeMesh.material.opacity = 0.45 * (1 - prog);
    }
  }

  _removeShockwave(index) {
    const sw = this.shockwaves[index];
    this.scene.remove(sw.ringMesh);
    sw.ringMesh.material.dispose();
    this.scene.remove(sw.domeMesh);
    sw.domeMesh.material.dispose();
    this.shockwaves.splice(index, 1);
  }

  clearAll() {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this._removeProjectile(i);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this._removeShockwave(i);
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

    const playerAssistBonus = owner && !owner.isBot ? 0.16 : 0.0;

    for (const c of characters) {
      if (!c.alive || c === owner) continue;

      // 1. Headshot sphere check (follows Crouch & Q/E Peek!)
      const headCenter = c.getHeadWorldPosition();
      const headR = this.constants.player.headHitboxRadiusM + rockR + playerAssistBonus * 0.7;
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
      const bodyR = this.constants.player.capsuleRadiusM + rockR + playerAssistBonus;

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
