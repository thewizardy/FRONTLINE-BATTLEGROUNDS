import * as THREE from 'three';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wishDir = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

/**
 * First-person tactical movement controller supporting:
 * - Pointer Lock mouse look (separate hipfire / ADS sensitivity)
 * - WASD acceleration & ground friction
 * - Sprint & double-tap Tactical Sprint
 * - Momentum Slide (crouch while sprinting with velocity decay & camera roll)
 * - Leaning (Q / E lateral camera offset + roll with wall-clip raycast check)
 * - Jump with coyote time, jump buffering, and automatic low-obstacle mantle
 */
export class PlayerController {
  constructor(camera, arenaMap, audioEngine, getSettings) {
    this.camera = camera;
    this.arenaMap = arenaMap;
    this.audio = audioEngine;
    this.getSettings = getSettings;

    this.position = new THREE.Vector3(0, 0, 3.8);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;

    this.radius = 0.42;
    this.standingHeight = 1.72;
    this.crouchHeight = 1.05;
    this.slideHeight = 0.72;
    this.eyeHeight = this.standingHeight;

    this.grounded = true;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;

    this.isCrouching = false;
    this.isSprinting = false;
    this.isTacSprinting = false;
    this.tacSprintTimer = 0;
    this.lastSprintTap = 0;

    this.isSliding = false;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.slideDir = new THREE.Vector3();

    this.leanAmount = 0; // -1 left, +1 right
    this.leanOffset = 0;
    this.slideRoll = 0;

    this.isADS = false;
    this.adsProgress = 0;
    this.currentFov = 82;
    this.moveSpeedMult = 1.0;

    this.bobDistance = 0;
    this.lastFootstepPhase = 0;
    this.landingDip = 0;
    this.wasGrounded = true;
    this.currentFloorMetal = false;

    this.keys = new Set();
    this.pointerLocked = false;
    this.enabled = false;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 0.9;

    // Reusable recoil camera kick
    this.recoilPitchOffset = 0;
    this.recoilYawOffset = 0;
  }

  reset(spawnPoint) {
    this.position.set(spawnPoint.x, spawnPoint.y || 0, spawnPoint.z);
    this.velocity.set(0, 0, 0);
    this.yaw = spawnPoint.yaw || 0;
    this.pitch = 0;
    this.eyeHeight = this.standingHeight;
    this.grounded = true;
    this.isCrouching = false;
    this.isSprinting = false;
    this.isTacSprinting = false;
    this.isSliding = false;
    this.slideTimer = 0;
    this.leanAmount = 0;
    this.leanOffset = 0;
    this.slideRoll = 0;
    this.recoilPitchOffset = 0;
    this.recoilYawOffset = 0;
    this.keys.clear();
    this.updateCameraTransform(0.016, 0, 0);
  }

  clearInputs() {
    this.keys.clear();
    this.isADS = false;
    this.isSprinting = false;
    this.isTacSprinting = false;
  }

  handleKeyDown(code) {
    const kb = this.getSettings().keybinds;
    const isRepeat = this.keys.has(code);
    this.keys.add(code);

    if (!this.enabled) return;

    if (code === kb.jump && !isRepeat) {
      this.jumpBufferTimer = 0.13;
    }

    // Double-tap Shift for Tactical Sprint
    if (code === kb.sprint && !isRepeat) {
      const now = performance.now();
      if (now - this.lastSprintTap < 340) {
        this.isTacSprinting = true;
        this.tacSprintTimer = 3.2;
      }
      this.lastSprintTap = now;
    }

    // Crouch while sprinting -> Momentum Slide!
    if (code === kb.crouch && !isRepeat) {
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (this.grounded && !this.isSliding && this.slideCooldown <= 0 && (this.isSprinting || this.isTacSprinting) && horizSpeed > 5.2) {
        this.isSliding = true;
        this.slideTimer = 0.68;
        this.slideCooldown = 0.45;
        this.isTacSprinting = false;
        this.slideDir.set(this.velocity.x, 0, this.velocity.z).normalize();
        const boost = Math.max(horizSpeed * 1.18, 10.6);
        this.velocity.x = this.slideDir.x * boost;
        this.velocity.z = this.slideDir.z * boost;
        this.audio.playSlide();
      }
    }
  }

  handleKeyUp(code) {
    this.keys.delete(code);
    const kb = this.getSettings().keybinds;
    if (code === kb.sprint) {
      this.isTacSprinting = false;
    }
  }

  handleMouseMove(movementX, movementY) {
    if (!this.enabled || !this.pointerLocked) return;
    if (!Number.isFinite(movementX) || !Number.isFinite(movementY)) return;
    const settings = this.getSettings();
    const baseSens = 0.0021;
    const fovRatio = Number.isFinite(this.currentFov) && settings.fov > 0 ? this.currentFov / settings.fov : 1;
    const sens = this.isADS
      ? baseSens * settings.hipSensitivity * settings.adsSensitivity * fovRatio
      : baseSens * settings.hipSensitivity;

    this.yaw -= movementX * sens;
    this.pitch -= movementY * sens;
    const maxPitch = Math.PI * 0.485;
    this.pitch = THREE.MathUtils.clamp(Number.isFinite(this.pitch) ? this.pitch : 0, -maxPitch, maxPitch);
    if (!Number.isFinite(this.yaw)) this.yaw = 0;
  }

  applyRecoilKick(pitchRad, yawRad) {
    const safePitch = Number.isFinite(pitchRad) ? pitchRad : 0;
    const safeYaw = Number.isFinite(yawRad) ? yawRad : 0;
    const curPitch = Number.isFinite(this.pitch) ? this.pitch : 0;
    const curYaw = Number.isFinite(this.yaw) ? this.yaw : 0;
    this.pitch = THREE.MathUtils.clamp(curPitch + safePitch * 0.42, -Math.PI * 0.485, Math.PI * 0.485);
    this.yaw = curYaw + safeYaw * 0.42;
    this.recoilPitchOffset = THREE.MathUtils.clamp(
      (Number.isFinite(this.recoilPitchOffset) ? this.recoilPitchOffset : 0) + safePitch * 0.58,
      -0.45,
      0.45
    );
    this.recoilYawOffset = THREE.MathUtils.clamp(
      (Number.isFinite(this.recoilYawOffset) ? this.recoilYawOffset : 0) + safeYaw * 0.58,
      -0.45,
      0.45
    );
  }

  ensureFiniteState() {
    if (!Number.isFinite(this.position.x)) this.position.x = 0;
    if (!Number.isFinite(this.position.y)) this.position.y = 0;
    if (!Number.isFinite(this.position.z)) this.position.z = 0;
    if (!Number.isFinite(this.velocity.x)) this.velocity.x = 0;
    if (!Number.isFinite(this.velocity.y)) this.velocity.y = 0;
    if (!Number.isFinite(this.velocity.z)) this.velocity.z = 0;
    if (!Number.isFinite(this.yaw)) this.yaw = 0;
    if (!Number.isFinite(this.pitch)) this.pitch = 0;
    if (!Number.isFinite(this.recoilPitchOffset)) this.recoilPitchOffset = 0;
    if (!Number.isFinite(this.recoilYawOffset)) this.recoilYawOffset = 0;
    if (!Number.isFinite(this.currentFov) || this.currentFov < 15 || this.currentFov > 130) {
      this.currentFov = this.getSettings().fov || 82;
    }
  }

  update(dt, adsTargetFov, adsTime, weaponFiring, onLandingShove) {
    if (!this.enabled) return;

    const settings = this.getSettings();
    const kb = settings.keybinds;

    // Input movement axes
    const moveFwd = (this.keys.has(kb.forward) || this.keys.has('ArrowUp') ? 1 : 0) -
                    (this.keys.has(kb.backward) || this.keys.has('ArrowDown') ? 1 : 0);
    const moveSide = (this.keys.has(kb.right) || this.keys.has('ArrowRight') ? 1 : 0) -
                     (this.keys.has(kb.left) || this.keys.has('ArrowLeft') ? 1 : 0);

    // Compute planar forward/right vectors from yaw
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    _wishDir.set(0, 0, 0);
    _wishDir.addScaledVector(_forward, moveFwd);
    _wishDir.addScaledVector(_right, moveSide);
    const hasMove = _wishDir.lengthSq() > 0.001;
    if (hasMove) _wishDir.normalize();

    // Crouch / Slide state
    const wantsCrouch = this.keys.has(kb.crouch) || this.keys.has('ControlLeft');
    if (this.slideCooldown > 0) this.slideCooldown -= dt;

    if (this.isSliding) {
      this.slideTimer -= dt;
      // Exponential velocity decay during momentum slide
      const decay = Math.exp(-2.6 * dt);
      this.velocity.x *= decay;
      this.velocity.z *= decay;
      if (this.slideTimer <= 0 || Math.hypot(this.velocity.x, this.velocity.z) < 2.6 || !this.grounded) {
        this.isSliding = false;
      }
      this.isCrouching = true;
    } else {
      this.isCrouching = wantsCrouch;
    }

    // Sprint & Tactical Sprint
    const wantsSprint = this.keys.has(kb.sprint) && moveFwd > 0 && !this.isADS && !this.isCrouching && !weaponFiring;
    this.isSprinting = wantsSprint && !this.isSliding;
    if (this.isTacSprinting) {
      this.tacSprintTimer -= dt;
      if (!this.isSprinting || this.tacSprintTimer <= 0 || this.isADS || weaponFiring) {
        this.isTacSprinting = false;
      }
    }

    // Speed targets
    const baseWalk = 5.6 * this.moveSpeedMult;
    const targetSpeed = this.isCrouching
      ? baseWalk * 0.56
      : this.isTacSprinting
        ? baseWalk * 1.56
        : this.isSprinting
          ? baseWalk * 1.32
          : this.isADS
            ? baseWalk * 0.72
            : baseWalk;

    if (!this.isSliding) {
      const accel = this.grounded ? 14.5 : 4.2;
      const targetVx = hasMove ? _wishDir.x * targetSpeed : 0;
      const targetVz = hasMove ? _wishDir.z * targetSpeed : 0;
      const factor = 1 - Math.exp(-accel * dt);
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, factor);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, factor);
    }

    // Coyote time & Jump buffer
    if (this.grounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
    }

    // Jump & Mantle check
    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        this.velocity.y = this.isSliding ? 7.6 : 6.9;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.isSliding = false;
      } else if (hasMove && this._tryMantle(_wishDir)) {
        this.velocity.y = 6.2;
        this.jumpBufferTimer = 0;
        this.audio.playFootstep(false, false);
      }
    }

    // Gravity
    this.velocity.y -= 18.5 * dt;

    // Move & resolve collisions on X then Z for clean wall sliding
    this.position.x += this.velocity.x * dt;
    this._resolveHorizontalCollisions('x');
    this.position.z += this.velocity.z * dt;
    this._resolveHorizontalCollisions('z');

    // Clamp to playable arena bounds
    if (this.arenaMap.mapId === 'firing_range') {
      this.position.x = THREE.MathUtils.clamp(this.position.x, -14.2, 14.2);
      this.position.z = THREE.MathUtils.clamp(this.position.z, -10, 10.6);
    } else {
      this.position.x = THREE.MathUtils.clamp(this.position.x, -35.4, 35.4);
      this.position.z = THREE.MathUtils.clamp(this.position.z, -26.2, 26.2);
    }

    // Vertical integration & ground height
    const prevVy = this.velocity.y;
    this.position.y += this.velocity.y * dt;
    const groundY = this.arenaMap.getGroundHeight(this.position.x, this.position.z, this.position.y);

    if (this.position.y <= groundY) {
      this.position.y = groundY;
      if (!this.wasGrounded && prevVy < -4.2) {
        const impact = THREE.MathUtils.clamp(Math.abs(prevVy) / 14, 0.25, 1);
        this.landingDip = Math.max(this.landingDip, impact * 0.14);
        this.audio.playLand(impact);
        if (onLandingShove) onLandingShove(impact);
      }
      this.velocity.y = 0;
      this.grounded = true;
      this.currentFloorMetal = groundY > 1.0;
    } else {
      this.grounded = false;
    }
    this.wasGrounded = this.grounded;

    // Leaning (Q / E) with wall-clip raycast check
    const leanTarget = (this.keys.has(kb.leanRight) ? 1 : 0) - (this.keys.has(kb.leanLeft) ? 1 : 0);
    this.leanAmount = THREE.MathUtils.damp(this.leanAmount, leanTarget, 12, dt);

    let desiredOffset = this.leanAmount * 0.42;
    if (Math.abs(desiredOffset) > 0.02) {
      _rayOrigin.set(this.position.x, this.position.y + this.eyeHeight, this.position.z);
      _rayDir.copy(_right).multiplyScalar(Math.sign(desiredOffset));
      this.raycaster.set(_rayOrigin, _rayDir);
      this.raycaster.far = Math.abs(desiredOffset) + 0.28;
      const hits = this.raycaster.intersectObjects(this.arenaMap.raycastMeshes, false);
      if (hits.length > 0) {
        const allowed = Math.max(0, hits[0].distance - 0.28);
        desiredOffset = Math.sign(desiredOffset) * Math.min(Math.abs(desiredOffset), allowed);
      }
    }
    this.leanOffset = THREE.MathUtils.damp(this.leanOffset, desiredOffset, 15, dt);

    // Eye height smoothing
    const targetEye = this.isSliding ? this.slideHeight : this.isCrouching ? this.crouchHeight : this.standingHeight;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 14, dt);
    this.landingDip = THREE.MathUtils.damp(this.landingDip, 0, 12, dt);

    // Slide roll tilt
    const targetSlideRoll = this.isSliding ? -0.095 : 0;
    this.slideRoll = THREE.MathUtils.damp(this.slideRoll, targetSlideRoll, 10, dt);

    // ADS progress & FOV
    const adsRate = 1 / Math.max(0.06, adsTime);
    this.adsProgress = THREE.MathUtils.clamp(
      this.adsProgress + (this.isADS && !this.isTacSprinting ? adsRate : -adsRate * 1.15) * dt,
      0,
      1
    );
    const sprintFovBonus = this.isTacSprinting ? 8 : this.isSprinting ? 4 : this.isSliding ? 6 : 0;
    const baseFov = settings.fov + sprintFovBonus;
    const targetFov = THREE.MathUtils.lerp(baseFov, adsTargetFov, this.adsProgress);
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 16, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.02) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Distance-synced walk bob & footsteps
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.grounded && !this.isSliding && horizSpeed > 0.6) {
      this.bobDistance += horizSpeed * dt * (this.isTacSprinting ? 1.55 : this.isSprinting ? 1.35 : 1.1);
      const stepPhase = Math.floor(this.bobDistance / 2.25);
      if (stepPhase > this.lastFootstepPhase) {
        this.lastFootstepPhase = stepPhase;
        this.audio.playFootstep(this.isSprinting || this.isTacSprinting, this.currentFloorMetal);
      }
    }

    // Recoil recovery
    this.recoilPitchOffset = THREE.MathUtils.damp(this.recoilPitchOffset, 0, 14, dt);
    this.recoilYawOffset = THREE.MathUtils.damp(this.recoilYawOffset, 0, 14, dt);

    this.updateCameraTransform(dt, 0, 0);
  }

  _tryMantle(dir) {
    // Check if there is a climbable waist-high crate/barrier just ahead
    const probeX = this.position.x + dir.x * (this.radius + 0.55);
    const probeZ = this.position.z + dir.z * (this.radius + 0.55);
    for (let i = 0; i < this.arenaMap.colliders.length; i++) {
      const c = this.arenaMap.colliders[i];
      if (probeX >= c.minX && probeX <= c.maxX && probeZ >= c.minZ && probeZ <= c.maxZ) {
        const ledgeDiff = c.maxY - this.position.y;
        if (ledgeDiff > 0.4 && ledgeDiff < 1.65) {
          return true;
        }
      }
    }
    return false;
  }

  _resolveHorizontalCollisions(axis) {
    const r = this.radius;
    const playerMinY = this.position.y + 0.42; // allow smooth stepping onto ramps/low curbs
    const playerMaxY = this.position.y + this.eyeHeight + 0.12;

    for (let i = 0; i < this.arenaMap.colliders.length; i++) {
      const c = this.arenaMap.colliders[i];
      if (c.maxY <= playerMinY || c.minY >= playerMaxY) continue;

      if (
        this.position.x + r > c.minX &&
        this.position.x - r < c.maxX &&
        this.position.z + r > c.minZ &&
        this.position.z - r < c.maxZ
      ) {
        if (axis === 'x') {
          if (this.velocity.x > 0) this.position.x = c.minX - r;
          else if (this.velocity.x < 0) this.position.x = c.maxX + r;
          this.velocity.x = 0;
        } else {
          if (this.velocity.z > 0) this.position.z = c.minZ - r;
          else if (this.velocity.z < 0) this.position.z = c.maxZ + r;
          this.velocity.z = 0;
        }
      }
    }
  }

  updateCameraTransform(_dt, shakeX = 0, shakeY = 0) {
    this.ensureFiniteState();
    const sx = Number.isFinite(shakeX) ? shakeX : 0;
    const sy = Number.isFinite(shakeY) ? shakeY : 0;
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const bobAmp = this.grounded && !this.isSliding ? Math.min(0.055, Math.hypot(this.velocity.x, this.velocity.z) * 0.0065) * (1 - this.adsProgress * 0.75) : 0;
    const bobY = Math.sin(this.bobDistance * Math.PI * 0.88) * bobAmp;

    this.camera.position.set(
      this.position.x + _right.x * this.leanOffset,
      this.position.y + this.eyeHeight - this.landingDip + bobY,
      this.position.z + _right.z * this.leanOffset
    );

    const leanRoll = -this.leanAmount * 0.14;
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(
      THREE.MathUtils.clamp(this.pitch + this.recoilPitchOffset + sy, -Math.PI * 0.49, Math.PI * 0.49),
      this.yaw + this.recoilYawOffset + sx,
      Number.isFinite(leanRoll + this.slideRoll) ? leanRoll + this.slideRoll : 0
    );
  }

  getSpeedRatio() {
    return THREE.MathUtils.clamp(Math.hypot(this.velocity.x, this.velocity.z) / 7.4, 0, 1.5);
  }
}
