import * as THREE from "../vendor/three.module.min.js";

const DIFFICULTY_PRESETS = {
  chill: { spreadDeg: 5.5, reactionDelay: 0.72, chargeMin: 0.25, chargeMax: 0.65, leadFactor: 0.45 },
  normal: { spreadDeg: 3.1, reactionDelay: 0.42, chargeMin: 0.35, chargeMax: 0.85, leadFactor: 0.72 },
  sharp: { spreadDeg: 1.6, reactionDelay: 0.22, chargeMin: 0.55, chargeMax: 0.98, leadFactor: 0.90 },
};

export class AIBotController {
  constructor(character, arena, rockSystem, constants, difficulty = "normal") {
    this.char = character;
    this.arena = arena;
    this.rockSystem = rockSystem;
    this.constants = constants;
    this.difficulty = difficulty;

    this.state = "seekRocks";
    this.stateTimer = 0.2 + Math.random() * 0.4;
    this.moveTarget = new THREE.Vector3();
    this.activeCover = null;
    this.desiredCharge = 0.55;
    this.peekDir = 1;
    this.strafeSign = Math.random() < 0.5 ? -1 : 1;
  }

  setDifficulty(diff) {
    if (DIFFICULTY_PRESETS[diff]) this.difficulty = diff;
  }

  update(dt, allCharacters, soundFx, onSkillAction = null) {
    if (!this.char.alive) return new THREE.Vector3();

    const cfg = DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.normal;
    this.stateTimer -= dt;

    const enemy = this._findBestEnemy(allCharacters);

    // Hero AI Skill Usage
    if (onSkillAction && this.char.skillCooldown <= 0) {
      if (this.char.heroId === "aegis" && this.char.shieldTimer <= 0 && this.char.health <= 2 && enemy) {
        const dist = this.char.position.distanceTo(enemy.position);
        if (dist < 16) onSkillAction(this.char, "shield");
      } else if (this.char.heroId === "blink" && this.char.markPos && this.char.markTimer > 0) {
        if (this.char.health <= 1 || (this.char.rocks <= 0 && enemy && this.char.position.distanceTo(enemy.position) < 9)) {
          onSkillAction(this.char, "teleport");
        }
      }
    }

    // Priority 1: Restock rocks when empty
    if (this.char.rocks <= 0) {
      this.char.isCharging = false;
      this.char.chargeAlpha = 0;
      this.char.crouching = false;
      this.char.peekInput = 0;
      this.state = "seekRocks";

      const pile = this._findBestRockPile(enemy);
      if (pile) {
        this.moveTarget.set(pile.x, 0, pile.z);
        return this._steerToward(this.moveTarget, dt, true);
      }
      return new THREE.Vector3();
    }

    if (!enemy) {
      this.char.isCharging = false;
      this.char.peekInput = 0;
      return new THREE.Vector3();
    }

    const myEye = new THREE.Vector3(this.char.position.x, this.char.position.y + 1.38, this.char.position.z);
    const enemyCenter = new THREE.Vector3(enemy.position.x, enemy.position.y + enemy.getCurrentHeight() * 0.65, enemy.position.z);
    const canSee = this.arena.hasLineOfSight(myEye, enemyCenter);
    const distToEnemy = this.char.position.distanceTo(enemy.position);

    // Smoothly turn yaw toward opponent when engaging
    const desiredYaw = Math.atan2(enemy.position.x - this.char.position.x, enemy.position.z - this.char.position.z);
    this._rotateYawToward(desiredYaw, dt, 8.5);

    if (this.state === "seekRocks") {
      this.state = canSee && distToEnemy < 16 ? "peekAndThrow" : "moveToCover";
      this.stateTimer = 0.2;
    }

    if (this.state === "moveToCover") {
      this.char.isCharging = false;
      this.char.chargeAlpha = Math.max(0, this.char.chargeAlpha - dt * 6);
      this.char.crouching = false;
      this.char.peekInput = 0;

      if (!this.activeCover || this.stateTimer <= 0) {
        this.activeCover = this._findBestCoverAnchor(enemy);
        this.stateTimer = 1.6 + Math.random() * 1.1;
        if (this.activeCover) {
          this.moveTarget.set(this.activeCover.x, 0, this.activeCover.z);
        }
      }

      const distToGoal = Math.hypot(this.moveTarget.x - this.char.position.x, this.moveTarget.z - this.char.position.z);
      if (distToGoal < 0.75) {
        this.state = "hideBeat";
        this.stateTimer = cfg.reactionDelay + Math.random() * 0.45;
        this.char.crouching = this.activeCover && this.activeCover.coverType === "low";
        return new THREE.Vector3();
      }

      // Opportunistic throw if enemy runs right into open mid-range
      if (canSee && distToEnemy < 11.5 && this.char.throwCooldown <= 0 && Math.random() < 0.04) {
        this._enterPeekThrow(cfg);
      }

      return this._steerToward(this.moveTarget, dt, false);
    }

    if (this.state === "hideBeat") {
      // Brief crouch-hide behind cover so bots genuinely play hide-and-throw!
      this.char.isCharging = false;
      this.char.peekInput = 0;
      if (onSkillAction && this.char.heroId === "blink" && !this.char.markPos && this.char.skillCooldown <= 0) {
        onSkillAction(this.char, "mark_place");
      }
      if (this.stateTimer <= 0) {
        this._enterPeekThrow(cfg);
      }
      return new THREE.Vector3();
    }

    if (this.state === "peekAndThrow") {
      this.char.crouching = false;
      this.char.peekInput = this.peekDir;

      // Gently sidestep out from cover if LOS is still blocked
      let moveVec = new THREE.Vector3();
      if (!canSee) {
        const rightX = -Math.cos(this.char.yaw);
        const rightZ = Math.sin(this.char.yaw);
        moveVec.set(rightX * this.peekDir, 0, rightZ * this.peekDir);
        if (this.stateTimer < -0.6) {
          this.char.isCharging = false;
          this.char.peekInput = 0;
          this.state = "moveToCover";
          this.activeCover = null;
          return new THREE.Vector3();
        }
      } else {
        if (
          onSkillAction &&
          this.char.heroId === "hawkeye" &&
          !this.char.scopeActive &&
          this.char.skillCooldown <= 0 &&
          distToEnemy >= 10
        ) {
          onSkillAction(this.char, "scope_enter");
        }
        if (
          onSkillAction &&
          this.char.empowerCooldown <= 0 &&
          this.char.empowerTimer <= 0 &&
          distToEnemy < 18 &&
          this.desiredCharge >= 0.45 &&
          Math.random() < 0.06
        ) {
          onSkillAction(this.char, "empower");
        }
        this.char.isCharging = true;
        this.char.chargeAlpha = Math.min(1, this.char.chargeAlpha + dt / this.constants.rock.maxChargeTimeSec);

        if (this.char.chargeAlpha >= this.desiredCharge && this.char.throwCooldown <= 0) {
          const isScoped = !!(this.char.scopeActive && this.char.heroId === "hawkeye");
          const isEmpowered = this.char.empowerTimer > 0;
          const throwDir = this._computeBallisticAim(enemy, this.char.chargeAlpha, cfg, isScoped, isEmpowered);
          if (throwDir) {
            const muzzle = this.char.getThrowMuzzleWorldPosition();
            this.char.rocks -= 1;
            this.char.isCharging = false;
            this.char.triggerThrowImpulse();
            this.rockSystem.spawnRock(this.char, muzzle, throwDir, this.char.chargeAlpha, isScoped, isEmpowered);
            this.char.chargeAlpha = 0;
            if (isEmpowered && onSkillAction) {
              onSkillAction(this.char, "empower_consumed");
            }
            if (isScoped && onSkillAction) {
              onSkillAction(this.char, "scope_exit_fired");
            }
            if (soundFx && distToEnemy < 16) soundFx.playThrow(this.desiredCharge * 0.7);
          }
          // Immediately duck/reposition after throwing!
          this.char.peekInput = 0;
          this.activeCover = null;
          this.state = "moveToCover";
          this.stateTimer = 0.05;
          return new THREE.Vector3();
        }
      }

      return moveVec;
    }

    return new THREE.Vector3();
  }

  _enterPeekThrow(cfg) {
    this.state = "peekAndThrow";
    this.stateTimer = 1.2;
    this.peekDir = Math.random() < 0.5 ? -1 : 1;
    this.desiredCharge = THREE.MathUtils.lerp(cfg.chargeMin, cfg.chargeMax, Math.random());
  }

  _findBestEnemy(allCharacters) {
    let best = null;
    let bestScore = Infinity;
    const myEye = new THREE.Vector3(this.char.position.x, this.char.position.y + 1.35, this.char.position.z);

    for (const other of allCharacters) {
      if (other === this.char || !other.alive) continue;
      let score = this.char.position.distanceTo(other.position);
      const otherCenter = new THREE.Vector3(other.position.x, other.position.y + 1.0, other.position.z);
      if (this.arena.hasLineOfSight(myEye, otherCenter)) {
        score *= 0.65;
      }
      if (score < bestScore) {
        bestScore = score;
        best = other;
      }
    }
    return best;
  }

  _findBestRockPile(enemy) {
    let best = null;
    let bestScore = Infinity;
    for (const pile of this.arena.rockPiles) {
      if (!pile.available) continue;
      let score = Math.hypot(pile.x - this.char.position.x, pile.z - this.char.position.z);
      if (enemy) {
        const enemyDist = Math.hypot(pile.x - enemy.position.x, pile.z - enemy.position.z);
        if (enemyDist < 4.0) score += 6.0; // Avoid diving straight into an enemy's lap
      }
      if (score < bestScore) {
        bestScore = score;
        best = pile;
      }
    }
    return best;
  }

  _findBestCoverAnchor(enemy) {
    let best = null;
    let bestScore = -Infinity;
    const enemyEye = new THREE.Vector3(enemy.position.x, enemy.position.y + 1.35, enemy.position.z);

    for (const anchor of this.arena.coverAnchors) {
      const distFromSelf = Math.hypot(anchor.x - this.char.position.x, anchor.z - this.char.position.z);
      const distFromEnemy = Math.hypot(anchor.x - enemy.position.x, anchor.z - enemy.position.z);

      // Prefer cover 6m-15m from enemy and not too far from bot
      let score = -Math.abs(distFromEnemy - 10.0) * 1.4 - distFromSelf * 0.75 + Math.random() * 2.2;

      const anchorCrouchPoint = new THREE.Vector3(anchor.x, 0.85, anchor.z);
      const blocksLOS = !this.arena.hasLineOfSight(anchorCrouchPoint, enemyEye);
      if (blocksLOS) score += 9.0;

      if (score > bestScore) {
        bestScore = score;
        best = anchor;
      }
    }
    return best;
  }

  _steerToward(target, dt, faceTravel) {
    const dx = target.x - this.char.position.x;
    const dz = target.z - this.char.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return new THREE.Vector3();

    const dir = new THREE.Vector3(dx / dist, 0, dz / dist);
    const probeOrigin = new THREE.Vector3(this.char.position.x, this.char.position.y + 0.6, this.char.position.z);
    const hitAhead = this.arena.raycastObstacles(probeOrigin, dir, 1.35);

    if (hitAhead) {
      // Slide cleanly around crate corner
      const perpL = new THREE.Vector3(dir.z, 0, -dir.x);
      const perpR = new THREE.Vector3(-dir.z, 0, dir.x);
      const hitL = this.arena.raycastObstacles(probeOrigin, perpL, 1.5);
      const hitR = this.arena.raycastObstacles(probeOrigin, perpR, 1.5);

      if (!hitL && hitR) dir.addScaledVector(perpL, 1.35).normalize();
      else if (hitL && !hitR) dir.addScaledVector(perpR, 1.35).normalize();
      else dir.addScaledVector(this.strafeSign > 0 ? perpR : perpL, 1.35).normalize();
    }

    if (faceTravel) {
      this._rotateYawToward(Math.atan2(dir.x, dir.z), dt, 10.0);
    }
    return dir;
  }

  _computeBallisticAim(enemy, chargeAlpha, cfg, scoped = false, empowered = false) {
    const start = this.char.getThrowMuzzleWorldPosition();
    const speed = this.rockSystem.getThrowSpeed(chargeAlpha, scoped, empowered);
    const gravity = this.constants.rock.throwGravityMps2 * (scoped ? 0.55 : 1.0);

    const targetPos = new THREE.Vector3(
      enemy.position.x,
      enemy.position.y + enemy.getCurrentHeight() * 0.78,
      enemy.position.z
    );
    const dist = start.distanceTo(targetPos);
    const estT = THREE.MathUtils.clamp(dist / Math.max(speed, 6.0), 0.1, 1.45);

    // Lead moving target + compensate ballistic gravity drop
    const leadPos = targetPos.clone().addScaledVector(enemy.velocity, estT * cfg.leadFactor);
    const aimVec = new THREE.Vector3().subVectors(leadPos, start);
    aimVec.y += 0.5 * gravity * estT * estT;
    aimVec.normalize();

    // Add fair human-like angular variance
    const spreadRad = THREE.MathUtils.degToRad(cfg.spreadDeg);
    aimVec.x += (Math.random() - 0.5) * spreadRad * 2;
    aimVec.y += (Math.random() - 0.5) * spreadRad * 1.4;
    aimVec.z += (Math.random() - 0.5) * spreadRad * 2;
    aimVec.normalize();

    return aimVec;
  }

  _rotateYawToward(targetYaw, dt, speed) {
    let diff = targetYaw - this.char.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.char.yaw += diff * (1 - Math.exp(-speed * dt));
  }
}
