import * as THREE from 'three';
import type { CharacterSpec, IrenaWeaponForm } from '../data';
import type { InputManager } from '../core/InputManager';
import type { AudioSynth } from '../core/AudioSynth';
import type { PhysicsAABB } from '../world/PhysicsAABB';
import { removeAndDispose } from '../core/ResourceDisposal';
import { buildPlayerModel, type PlayerVisualRig } from './CharacterModels';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _lookAtPt = new THREE.Vector3();
const _cWhite = new THREE.Color('#ffffff');
const _cWhiteEm = new THREE.Color('#dbeafe');
const _cBlack = new THREE.Color('#05060a');
const _cGoldEm = new THREE.Color('#f5d061');
const _cGoldPure = new THREE.Color('#f5d061');
const _cPearlGold = new THREE.Color('#fef3c7');
const _cBaseDark = new THREE.Color('#12151f');
const _cBaseGold = new THREE.Color('#d4af37');
const _cBaseDarkEm = new THREE.Color('#1e1b18');
const _cBaseGoldEm = new THREE.Color('#855c12');

export class PlayerController {
  public position = new THREE.Vector3(0, 0, 26);
  public velocity = new THREE.Vector3();
  public yaw = Math.PI; // facing -Z initially
  public camYaw = Math.PI;
  public camPitch = 0.24;
  public grounded = true;
  public airJumpsLeft = 2;
  public flightActive = false;
  public dashTimer = 0;
  public dodgeInvulnTimer = 0;
  public dashDir = new THREE.Vector3(0, 0, -1);
  public jumpCharge = 0;
  public swingAnimTimer = 0;
  public comboStep = 0;
  public irenaWeaponForm: IrenaWeaponForm = 'sword';
  public activeSwingForm: IrenaWeaponForm = 'sword';
  public airSuspendTimer = 0;
  public is3DBlink = false;
  public blinkJustTriggered = false;
  public blinkOrigin = new THREE.Vector3();
  public diveAttackActive = false;
  public diveImpactPending = false;
  public chaosVisualActive = false;
  public chaosActive = false;
  public chaosTransformProgress = 0; // 0 when inactive, 0..1 while transforming
  public speedMultiplier = 1.0;
  public dashDistanceMultiplier = 1.0;
  public worldCruiseMultiplier = 1.0;
  public airBoostTimer = 0;

  public rig: PlayerVisualRig;
  private charSpec: CharacterSpec;
  private shadowTex: THREE.CanvasTexture;
  private isSoftwareGl: boolean;
  private scene: THREE.Scene;
  private wingFlapCooldown = 0;
  private wallKickCooldown = 0;
  private parkourMomentumTimer = 0;
  private walkCycle = 0;
  private camShakeIntensity = 0;
  private camImpulse = new THREE.Vector2();
  private camArmDist = 8.2;
  private currentFov = 62;
  private fovBoostTimer = 0;
  private fovPunchDelta = 0;
  private fovPunchTimer = 0;
  private camZoomOutTimer = 0;
  private camZoomOutDuration = 0;
  private camZoomOutExtra = 0;
  private currentCamPos = new THREE.Vector3(0, 5, 34);

  constructor(
    scene: THREE.Scene,
    charSpec: CharacterSpec,
    shadowTex: THREE.CanvasTexture,
    isSoftwareGl: boolean,
  ) {
    this.scene = scene;
    this.charSpec = charSpec;
    this.shadowTex = shadowTex;
    this.isSoftwareGl = isSoftwareGl;
    this.rig = buildPlayerModel(charSpec.id, shadowTex, isSoftwareGl);
    this.scene.add(this.rig.root);
    this.airJumpsLeft = charSpec.maxAirJumps;
  }

  public triggerAirBoost(duration = 2.6, liftVy = 12): void {
    this.airBoostTimer = Math.max(this.airBoostTimer, duration);
    this.flightActive = true;
    this.grounded = false;
    this.velocity.y = Math.max(this.velocity.y, liftVy);
    this.fovBoostTimer = Math.max(this.fovBoostTimer, 0.9);
  }

  public isParkourBoostActive(): boolean {
    return this.parkourMomentumTimer > 0;
  }

  public setCharacter(charSpec: CharacterSpec): void {
    removeAndDispose(this.scene, this.rig.root);
    this.charSpec = charSpec;
    this.rig = buildPlayerModel(charSpec.id, this.shadowTex, this.isSoftwareGl);
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
    this.scene.add(this.rig.root);
    this.flightActive = false;
    this.diveAttackActive = false;
    this.diveImpactPending = false;
    this.is3DBlink = false;
    this.airSuspendTimer = 0;
    this.chaosVisualActive = false;
    this.chaosTransformProgress = 0;
    this.airJumpsLeft = charSpec.maxAirJumps;
    this.applyIrenaWeaponVisibility();
  }

  public dispose(): void {
    removeAndDispose(this.scene, this.rig.root);
  }

  public setSpawn(pos: [number, number, number]): void {
    this.position.set(pos[0], pos[1], pos[2]);
    this.velocity.set(0, 0, 0);
    this.yaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.22;
    this.camArmDist = 8.2;
    this.grounded = true;
    this.flightActive = false;
    this.diveAttackActive = false;
    this.diveImpactPending = false;
    this.is3DBlink = false;
    this.airSuspendTimer = 0;
    this.rig.root.position.copy(this.position);
    this.currentCamPos.set(pos[0], pos[1] + 4.8, pos[2] + 9.5);
  }

  public setIrenaWeaponForm(form: IrenaWeaponForm): void {
    this.irenaWeaponForm = form;
    this.applyIrenaWeaponVisibility();
  }

  private applyIrenaWeaponVisibility(): void {
    if (!this.rig.weaponModes) return;
    this.rig.weaponModes.sword.visible = this.irenaWeaponForm === 'sword';
    this.rig.weaponModes.hammer.visible = this.irenaWeaponForm === 'hammer';
    this.rig.weaponModes.spear.visible = this.irenaWeaponForm === 'spear';
  }

  public triggerCameraShake(amount: number): void {
    this.camShakeIntensity = Math.max(this.camShakeIntensity, amount);
  }

  public triggerCameraImpulse(dirX: number, dirY: number, strength = 0.35): void {
    this.camImpulse.set(dirX * strength, dirY * strength);
  }

  public triggerFovKick(duration = 0.28): void {
    this.fovBoostTimer = Math.max(this.fovBoostTimer, duration);
  }

  public triggerFovPunch(deltaFov: number, duration = 0.24): void {
    this.fovPunchDelta = deltaFov;
    this.fovPunchTimer = Math.max(this.fovPunchTimer, duration);
  }

  public triggerCameraZoomOut(extraDist: number, duration = 1.4): void {
    this.camZoomOutExtra = Math.max(this.camZoomOutExtra, extraDist);
    this.camZoomOutDuration = Math.max(this.camZoomOutDuration, duration);
    this.camZoomOutTimer = Math.max(this.camZoomOutTimer, duration);
  }

  public triggerAirSuspend(duration = 0.28): void {
    if (!this.grounded) {
      this.airSuspendTimer = Math.max(this.airSuspendTimer, duration);
      if (this.velocity.y < 1.5) {
        this.velocity.y = 1.5;
      }
    }
  }

  public triggerSwing(comboIdx: number, weaponOverride?: IrenaWeaponForm): void {
    this.swingAnimTimer = 0.26;
    this.comboStep = comboIdx;
    if (this.rig.weaponModes) {
      const activeForm = weaponOverride ?? this.irenaWeaponForm;
      this.activeSwingForm = activeForm;
      this.rig.weaponModes.sword.visible = activeForm === 'sword';
      this.rig.weaponModes.hammer.visible = activeForm === 'hammer';
      this.rig.weaponModes.spear.visible = activeForm === 'spear';
    }
  }

  public getForwardVector(out = new THREE.Vector3()): THREE.Vector3 {
    out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();
    return out;
  }

  public getCameraAimDirection(out = new THREE.Vector3()): THREE.Vector3 {
    const cosP = Math.cos(this.camPitch);
    out.set(
      Math.sin(this.camYaw) * cosP,
      -Math.sin(this.camPitch),
      Math.cos(this.camYaw) * cosP,
    ).normalize();
    return out;
  }

  public launchSkyward(upVelocity: number): void {
    this.velocity.y = upVelocity;
    this.grounded = false;
    this.diveAttackActive = false;
    if (this.charSpec.flightType === 'creation_wings') {
      this.flightActive = true;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    input: InputManager,
    physics: PhysicsAABB,
    audio: AudioSynth,
    camera: THREE.PerspectiveCamera,
    lockedTargetPos: THREE.Vector3 | null,
    canSpendCe: (cost: number) => boolean,
    spendCe: (cost: number) => void,
    isDomainClash: boolean,
  ): void {
    // 1. Camera Look
    const { dx, dy } = input.consumeLookDelta();
    this.camYaw -= dx * 0.0028;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0024, -0.58, 1.05);

    if (lockedTargetPos && Math.abs(dx) < 2) {
      const targetAngle = Math.atan2(
        lockedTargetPos.x - this.position.x,
        lockedTargetPos.z - this.position.z,
      );
      let diff = targetAngle - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * (1 - Math.exp(-7 * dt));
    }

    // 2. Movement Vector
    _forward.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw)).normalize();
    _right.set(-_forward.z, 0, _forward.x).normalize();

    const isTransforming = this.chaosTransformProgress > 0;
    const lockMovement = isDomainClash || isTransforming;

    let inX = 0;
    let inZ = 0;
    if (!lockMovement) {
      if (input.isDown('KeyW')) inZ += 1;
      if (input.isDown('KeyS')) inZ -= 1;
      if (input.isDown('KeyA')) inX -= 1;
      if (input.isDown('KeyD')) inX += 1;
    }

    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, inZ);
    _moveDir.addScaledVector(_right, inX);
    const hasMove = _moveDir.lengthSq() > 0.001;
    if (hasMove) _moveDir.normalize();

    // 3. Cursed Dash / Dodge / Irena 3D Spatial Blink (Shift)
    this.blinkJustTriggered = false;
    this.diveImpactPending = false;
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (this.dashTimer <= 0) this.is3DBlink = false;
    }
    if (this.dodgeInvulnTimer > 0) this.dodgeInvulnTimer = Math.max(0, this.dodgeInvulnTimer - dt);
    if (this.wallKickCooldown > 0) this.wallKickCooldown = Math.max(0, this.wallKickCooldown - dt);
    if (this.parkourMomentumTimer > 0) this.parkourMomentumTimer = Math.max(0, this.parkourMomentumTimer - dt);
    if (this.wingFlapCooldown > 0) this.wingFlapCooldown = Math.max(0, this.wingFlapCooldown - dt);
    if (this.airSuspendTimer > 0) this.airSuspendTimer = Math.max(0, this.airSuspendTimer - dt);
    if (this.fovBoostTimer > 0) this.fovBoostTimer = Math.max(0, this.fovBoostTimer - dt);

    const isIrena = this.charSpec.id === 'irena_oc';
    const dashReady = isIrena ? this.dashTimer <= 0.1 : this.dashTimer <= 0;
    if (!lockMovement && input.wasPressed('ShiftLeft') && dashReady) {
      const isAirDash = !this.grounded || this.flightActive;
      const dashCeCost =
        this.charSpec.maxCe > 0
          ? isIrena && this.chaosActive
            ? 0
            : isAirDash
              ? 16
              : isIrena
                ? 4
                : 6
          : 0;
      if (dashCeCost === 0 || canSpendCe(dashCeCost)) {
        if (dashCeCost > 0) spendCe(dashCeCost);
        this.dashTimer = isIrena ? 0.22 : 0.24;
        this.dodgeInvulnTimer = isIrena ? 0.36 : 0.34;
        if (this.charSpec.flightType === 'parkour_master') this.parkourMomentumTimer = 1.1;
        this.diveAttackActive = false;

        if (isIrena && (!this.grounded || this.flightActive || Math.abs(this.camPitch) > 0.22)) {
          // Irena 3D Spatial Blink along camera 3D aim direction (or toward locked airborne target!)
          this.is3DBlink = true;
          this.blinkJustTriggered = true;
          this.blinkOrigin.copy(this.position);
          const aim3D = this.getCameraAimDirection();
          if (lockedTargetPos && inZ >= 0 && inX === 0) {
            const toTarget = lockedTargetPos.clone().sub(this.position);
            if (toTarget.lengthSq() > 4) {
              this.dashDir.copy(toTarget.normalize());
            } else {
              this.dashDir.copy(aim3D);
            }
          } else if (hasMove) {
            // Combine horizontal WASD with vertical camera pitch for 3D aerial control
            this.dashDir.copy(_moveDir);
            this.dashDir.y = -Math.sin(this.camPitch) * 0.95;
            this.dashDir.normalize();
          } else {
            this.dashDir.copy(aim3D);
          }
          if (this.dashDir.y > 0.12) {
            this.grounded = false;
            this.flightActive = true;
          }
          this.yaw = Math.atan2(this.dashDir.x, this.dashDir.z);
          this.triggerFovKick(0.32);
        } else {
          this.is3DBlink = false;
          if (isIrena) {
            this.blinkJustTriggered = true;
            this.blinkOrigin.copy(this.position);
            this.triggerFovKick(0.22);
          }
          if (hasMove) {
            this.dashDir.copy(_moveDir);
          } else {
            this.dashDir.copy(_forward);
          }
        }
        audio.playDash();
      }
    }

    // 3B. Irena Airborne Meteor Dive Smash (Ctrl tap in mid-air!)
    if (
      !lockMovement &&
      isIrena &&
      !this.grounded &&
      this.position.y > 2.0 &&
      !this.diveAttackActive &&
      input.wasPressed('ControlLeft')
    ) {
      this.diveAttackActive = true;
      this.flightActive = false;
      this.dashTimer = 0;
      this.is3DBlink = false;
      this.airSuspendTimer = 0;
      this.velocity.y = -38;
      if (lockedTargetPos) {
        const toTarget = lockedTargetPos.clone().sub(this.position);
        const hDist = Math.hypot(toTarget.x, toTarget.z);
        if (hDist > 0.5 && hDist < 28) {
          this.velocity.x = (toTarget.x / hDist) * Math.min(20, hDist * 2.2);
          this.velocity.z = (toTarget.z / hDist) * Math.min(20, hDist * 2.2);
          this.yaw = Math.atan2(toTarget.x, toTarget.z);
        }
      } else {
        this.velocity.x = _forward.x * 10;
        this.velocity.z = _forward.z * 10;
      }
      this.triggerFovKick(0.4);
      audio.playSlash(0.8);
    }

    // 4. Jump Charge, Air Step, Wall Kick, and Irena Creation Wings Flight
    const spaceHeld = !lockMovement && input.isDown('Space');
    const spacePressed = !lockMovement && input.wasPressed('Space');
    const spaceReleased = !lockMovement && input.wasReleased('Space');

    if (this.grounded) {
      this.airJumpsLeft = this.charSpec.maxAirJumps;
      if (this.flightActive && !spaceHeld) {
        this.flightActive = false;
      }
      if (spaceHeld) {
        this.jumpCharge = Math.min(0.65, this.jumpCharge + dt);
      }
      if (spaceReleased || this.jumpCharge >= 0.65) {
        const superBoost = this.jumpCharge > 0.2 ? 1.0 + this.jumpCharge * 0.85 : 1.0;
        const ceCost = superBoost > 1.15 && this.charSpec.maxCe > 0 ? 8 : 0;
        if (ceCost > 0 && canSpendCe(ceCost)) {
          spendCe(ceCost);
        }
        this.velocity.y = this.charSpec.jumpPower * superBoost;
        this.grounded = false;
        audio.playJump(superBoost > 1.15);
        this.jumpCharge = 0;
      }
    } else {
      this.jumpCharge = 0;

      // Wall-kick check on Space press near a building wall
      if (spacePressed) {
        const wallNorm = this.wallKickCooldown <= 0 ? physics.findNearbyWallNormal(this.position, 1.35) : null;
        if (wallNorm) {
          const kickBoost = this.charSpec.flightType === 'parkour_master' ? 1.32 : 1.08;
          this.velocity.y = this.charSpec.jumpPower * 0.96 * kickBoost;
          this.velocity.x = wallNorm.x * 14 * kickBoost;
          this.velocity.z = wallNorm.z * 14 * kickBoost;
          this.wallKickCooldown = 0.28;
          if (this.charSpec.flightType === 'parkour_master') this.parkourMomentumTimer = 1.4;
          this.airJumpsLeft = Math.max(1, this.airJumpsLeft);
          audio.playJump(true);
        } else if (this.charSpec.flightType === 'creation_wings') {
          // Irena toggles Creation Wings flight in mid-air on Space press (also cancels Dive Smash!)
          if (this.diveAttackActive) {
            this.diveAttackActive = false;
            this.flightActive = true;
            this.velocity.y = 8.5;
            audio.playWingFlap();
          } else {
            this.flightActive = !this.flightActive;
            if (this.flightActive) {
              this.velocity.y = Math.max(this.velocity.y, 7.5);
              audio.playWingFlap();
            }
          }
        } else if (this.airJumpsLeft > 0) {
          this.airJumpsLeft--;
          this.velocity.y = this.charSpec.jumpPower * 0.88;
          if (hasMove) {
            this.velocity.x = _moveDir.x * this.charSpec.moveSpeed * 1.15;
            this.velocity.z = _moveDir.z * this.charSpec.moveSpeed * 1.15;
          }
          audio.playJump(false);
        }
      }

      // Irena Space hold in air also engages Creation Wings smoothly (requires CE outside Chaos Mode)
      if (
        this.charSpec.flightType === 'creation_wings' &&
        spaceHeld &&
        input.getHoldTime('Space') > 0.22 &&
        (this.chaosActive || canSpendCe(10))
      ) {
        this.flightActive = true;
      }
    }

    // 5. Horizontal & Vertical Integration
    const moveSpeed = this.charSpec.moveSpeed * this.speedMultiplier;
    const isSprinting = !lockMovement && input.isDown('ShiftLeft');
    const sprintMult = isSprinting ? 1.42 : 1.0;

    if (isTransforming) {
      // Dramatic mid-air levitation hover during Chaos Mode transformation
      this.velocity.x = THREE.MathUtils.damp(this.velocity.x, 0, 8, dt);
      this.velocity.z = THREE.MathUtils.damp(this.velocity.z, 0, 8, dt);
      const liftVy = this.chaosTransformProgress < 0.35 ? 2.6 : Math.sin(elapsed * 4.5) * 0.4;
      this.velocity.y = THREE.MathUtils.damp(this.velocity.y, liftVy, 6, dt);
      this.grounded = false;
    } else if (this.diveAttackActive) {
      // Meteor Dive Smash straight down!
      this.velocity.y = Math.min(this.velocity.y - 45 * dt, -36);
      this.velocity.x *= Math.exp(-2.5 * dt);
      this.velocity.z *= Math.exp(-2.5 * dt);
    } else if (this.dashTimer > 0) {
      const dashMult = this.is3DBlink ? 3.25 : 2.55;
      const dashSpd = moveSpeed * dashMult * this.dashDistanceMultiplier;
      this.velocity.x = this.dashDir.x * dashSpd;
      this.velocity.z = this.dashDir.z * dashSpd;
      if (this.is3DBlink) {
        this.velocity.y = this.dashDir.y * dashSpd;
      } else if (this.flightActive) {
        this.velocity.y *= 0.85;
      }
    } else if (this.flightActive && this.charSpec.flightType === 'creation_wings') {
      // Free 3D Creation Wings flight (Space ascends, air-suspend keeps crisp combat hover)
      if (this.airBoostTimer > 0) this.airBoostTimer = Math.max(0, this.airBoostTimer - dt);
      const boostMult = this.airBoostTimer > 0 ? 1.85 : 1.0;
      const flySpd = moveSpeed * (isSprinting ? 1.65 : 1.25) * this.worldCruiseMultiplier * boostMult;
      const targetVx = hasMove ? _moveDir.x * flySpd : 0;
      const targetVz = hasMove ? _moveDir.z * flySpd : 0;
      this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, 9, dt);
      this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, 9, dt);

      let targetVy = this.airSuspendTimer > 0 ? 0.25 : -0.35; // gentle hover glide
      if (spaceHeld) {
        targetVy = this.worldCruiseMultiplier > 1 ? 26.0 : 13.0;
        if (this.wingFlapCooldown <= 0) {
          audio.playWingFlap();
          this.wingFlapCooldown = 0.55;
        }
      }
      this.velocity.y = THREE.MathUtils.damp(this.velocity.y, targetVy, 8, dt);
      const maxFlyY = this.worldCruiseMultiplier > 1 ? 1200 : 68;
      if (this.position.y > maxFlyY) {
        this.position.y = maxFlyY;
        this.velocity.y = Math.min(0, this.velocity.y);
      }
    } else {
      const targetVx = hasMove ? _moveDir.x * moveSpeed * sprintMult : 0;
      const targetVz = hasMove ? _moveDir.z * moveSpeed * sprintMult : 0;
      const accel = this.grounded ? 14 : 7.5;
      this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, accel, dt);
      this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, accel, dt);

      // Gravity (with stylish air-suspend hang on mid-air melee hits!)
      let gravity = this.airSuspendTimer > 0 ? 6.5 : 40.0;
      if (spaceHeld && this.velocity.y < 0) {
        if (this.charSpec.flightType === 'nue_glide') {
          gravity = 9.0;
          this.velocity.y = Math.max(this.velocity.y, -4.5);
        } else if (this.charSpec.flightType === 'levitate') {
          gravity = 5.0;
          this.velocity.y = Math.max(this.velocity.y, -2.0);
        }
      }
      this.velocity.y -= gravity * dt;
    }

    const prevY = this.position.y;
    this.position.addScaledVector(this.velocity, dt);
    if (this.position.y > 68) {
      this.position.y = 68;
      this.velocity.y = Math.min(0, this.velocity.y);
    }

    const col = physics.resolveActor(this.position, this.velocity, prevY);
    this.grounded = col.grounded;
    if (this.diveAttackActive && this.grounded) {
      this.diveAttackActive = false;
      this.diveImpactPending = true;
    }
    if (this.grounded && this.flightActive && !spaceHeld) {
      this.flightActive = false;
    }

    // Character Facing Yaw
    if (lockedTargetPos && !isSprinting) {
      const lookYaw = Math.atan2(
        lockedTargetPos.x - this.position.x,
        lockedTargetPos.z - this.position.z,
      );
      let dYaw = lookYaw - this.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.yaw += dYaw * (1 - Math.exp(-14 * dt));
    } else if (hasMove) {
      const moveYaw = Math.atan2(_moveDir.x, _moveDir.z);
      let dYaw = moveYaw - this.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.yaw += dYaw * (1 - Math.exp(-12 * dt));
    }

    // 6. Animate Procedural Character Rig
    this.animateRig(dt, elapsed, col.groundY);

    // 7. Smooth Third-Person Chase Camera with Obstacle Collision & Lock-On Framing
    if (this.fovPunchTimer > 0) {
      this.fovPunchTimer = Math.max(0, this.fovPunchTimer - dt);
      if (this.fovPunchTimer <= 0) this.fovPunchDelta = 0;
    }
    let zoomOutOffset = 0;
    if (this.camZoomOutTimer > 0 && this.camZoomOutDuration > 0) {
      this.camZoomOutTimer = Math.max(0, this.camZoomOutTimer - dt);
      const ratio = this.camZoomOutTimer / this.camZoomOutDuration;
      zoomOutOffset = Math.pow(ratio, 0.55) * this.camZoomOutExtra;
      if (this.camZoomOutTimer <= 0) {
        this.camZoomOutExtra = 0;
        this.camZoomOutDuration = 0;
      }
    }

    const transformZoom = isTransforming ? Math.sin(this.chaosTransformProgress * Math.PI) * 1.4 : 0;
    const baseCamDist = (this.flightActive ? 10.6 : 8.2) - transformZoom + zoomOutOffset;
    const camHeight = this.flightActive ? 3.2 : 2.75;
    _camTarget.set(this.position.x, this.position.y + 1.85, this.position.z);

    // Subtle right-shoulder offset when locked on so the target isn't hidden directly behind the character
    if (lockedTargetPos) {
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);
      _camTarget.x += rightX * 0.52;
      _camTarget.z += rightZ * 0.52;
    }

    const horizDist = baseCamDist * Math.cos(this.camPitch);
    _desiredCamPos.set(
      _camTarget.x - Math.sin(this.camYaw) * horizDist,
      _camTarget.y + camHeight + Math.sin(this.camPitch) * baseCamDist,
      _camTarget.z - Math.cos(this.camYaw) * horizDist,
    );
    if (_desiredCamPos.y < col.groundY + 0.8) {
      _desiredCamPos.y = col.groundY + 0.8;
    }

    // Clip desired camera against buildings and bounds; pull in fast, recover smoothly
    const clippedCamPos = physics.clipCameraPosition(_camTarget, _desiredCamPos, 0.52);
    const targetArmDist = clippedCamPos.distanceTo(_camTarget);
    const armDamp = targetArmDist < this.camArmDist ? 26 : 8;
    this.camArmDist = THREE.MathUtils.damp(this.camArmDist, targetArmDist, armDamp, dt);

    const desiredLen = Math.max(0.01, clippedCamPos.distanceTo(_camTarget));
    const armScale = this.camArmDist / desiredLen;
    const targetCamX = THREE.MathUtils.lerp(_camTarget.x, clippedCamPos.x, armScale);
    const targetCamY = THREE.MathUtils.lerp(_camTarget.y, clippedCamPos.y, armScale);
    const targetCamZ = THREE.MathUtils.lerp(_camTarget.z, clippedCamPos.z, armScale);

    const posDamp = targetArmDist < desiredLen - 0.1 ? 24 : 13;
    this.currentCamPos.x = THREE.MathUtils.damp(this.currentCamPos.x, targetCamX, posDamp, dt);
    this.currentCamPos.y = THREE.MathUtils.damp(this.currentCamPos.y, targetCamY, posDamp, dt);
    this.currentCamPos.z = THREE.MathUtils.damp(this.currentCamPos.z, targetCamZ, posDamp, dt);

    camera.position.copy(this.currentCamPos);
    if (this.camShakeIntensity > 0.005 || this.camImpulse.lengthSq() > 0.0001) {
      camera.position.x += (Math.random() - 0.5) * this.camShakeIntensity + this.camImpulse.x;
      camera.position.y += (Math.random() - 0.5) * this.camShakeIntensity + this.camImpulse.y;
      this.camShakeIntensity = THREE.MathUtils.damp(this.camShakeIntensity, 0, 12, dt);
      this.camImpulse.multiplyScalar(Math.exp(-16 * dt));
    }

    // Dynamic FOV kick for 3D Blink, Meteor Dive, Black Flash zoom punch & flight
    const baseFov = this.diveAttackActive ? 74 : this.fovBoostTimer > 0 ? 71 : this.flightActive ? 65 : 62;
    const desiredFov = THREE.MathUtils.clamp(
      baseFov + (this.fovPunchTimer > 0 ? this.fovPunchDelta : 0),
      48,
      82,
    );
    if (Math.abs(this.currentFov - desiredFov) > 0.08) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, desiredFov, 11, dt);
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    if (lockedTargetPos) {
      _lookAtPt.copy(_camTarget).lerp(lockedTargetPos, 0.3);
      _lookAtPt.y = Math.max(_camTarget.y - 0.4, _lookAtPt.y);
      camera.lookAt(_lookAtPt);
    } else {
      camera.lookAt(_camTarget);
    }
  }

  private animateRig(dt: number, elapsed: number, groundY: number): void {
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;

    // Grounded contact shadow stays on surface below player
    this.rig.contactShadow.position.y = Math.max(0.04, groundY - this.position.y + 0.04);
    const heightAboveGround = Math.max(0, this.position.y - groundY);
    const shadowScale = THREE.MathUtils.clamp(1.0 - heightAboveGround * 0.045, 0.35, 1.0);
    this.rig.contactShadow.scale.setScalar(shadowScale);

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.grounded && horizSpeed > 0.8) {
      this.walkCycle += dt * horizSpeed * 0.85;
      const swing = Math.sin(this.walkCycle) * 0.65;
      this.rig.leftLeg.rotation.x = swing;
      this.rig.rightLeg.rotation.x = -swing;
      this.rig.leftArm.rotation.x = -swing * 0.7;
      if (this.swingAnimTimer <= 0) {
        this.rig.rightArm.rotation.x = swing * 0.7;
      }
      this.rig.bodyGroup.position.y = Math.abs(Math.cos(this.walkCycle)) * 0.06;
    } else if (!this.grounded) {
      this.rig.leftLeg.rotation.x = 0.25;
      this.rig.rightLeg.rotation.x = -0.35;
      this.rig.leftArm.rotation.x = -0.25;
      this.rig.bodyGroup.position.y = this.flightActive ? Math.sin(elapsed * 3.5) * 0.08 : 0;
    } else {
      this.rig.leftLeg.rotation.x = THREE.MathUtils.damp(this.rig.leftLeg.rotation.x, 0, 10, dt);
      this.rig.rightLeg.rotation.x = THREE.MathUtils.damp(this.rig.rightLeg.rotation.x, 0, 10, dt);
      this.rig.leftArm.rotation.x = THREE.MathUtils.damp(this.rig.leftArm.rotation.x, 0, 10, dt);
      if (this.swingAnimTimer <= 0) {
        this.rig.rightArm.rotation.x = THREE.MathUtils.damp(this.rig.rightArm.rotation.x, 0, 10, dt);
      }
      this.rig.bodyGroup.position.y = Math.sin(elapsed * 2.2) * 0.025;
    }

    // Attack swing animation (weapon-matched for Irena's Sword / Great Hammer / Spear)
    if (this.chaosTransformProgress > 0) {
      const p = this.chaosTransformProgress;
      // Heroic ascending transformation pose: arms spread outward & raised as Chaos awakens
      this.rig.leftArm.rotation.x = THREE.MathUtils.lerp(-0.4, -1.65, p);
      this.rig.leftArm.rotation.z = THREE.MathUtils.lerp(0.25, 1.05, p);
      this.rig.rightArm.rotation.x = THREE.MathUtils.lerp(-0.4, -1.65, p);
      this.rig.rightArm.rotation.z = THREE.MathUtils.lerp(-0.25, -1.05, p);
      this.rig.weaponAnchor.position.z = 0.08;
    } else if (this.diveAttackActive) {
      // Meteor Dive Smash pose: weapon raised overhead ready to slam!
      this.rig.rightArm.rotation.x = -2.55;
      this.rig.rightArm.rotation.z = -0.15;
      this.rig.leftArm.rotation.x = -0.8;
      this.rig.leftArm.rotation.z = 0.55;
      this.rig.weaponAnchor.position.z = 0.14;
    } else if (this.swingAnimTimer > 0) {
      this.swingAnimTimer = Math.max(0, this.swingAnimTimer - dt);
      const t = 1 - this.swingAnimTimer / 0.26;
      if (this.rig.weaponModes && this.activeSwingForm === 'hammer') {
        // Great Hammer: dramatic overhead slam straight down in front
        this.rig.rightArm.rotation.x = -2.65 + t * 2.8;
        this.rig.rightArm.rotation.z = 0;
        this.rig.weaponAnchor.position.z = 0.08 + Math.sin(t * Math.PI) * 0.22;
      } else if (this.rig.weaponModes && this.activeSwingForm === 'spear') {
        // Spear: horizontal forward piercing thrust
        this.rig.rightArm.rotation.x = -0.22;
        this.rig.rightArm.rotation.z = -0.1;
        this.rig.weaponAnchor.position.z = 0.08 + Math.sin(t * Math.PI) * 0.82;
      } else {
        // Sword & Standard Melee: crisp diagonal forward slash (alternates angle per combo hit!)
        const dirSign = this.comboStep % 2 === 1 ? -1 : 1;
        this.rig.rightArm.rotation.x = -1.85 + t * 2.25;
        this.rig.rightArm.rotation.z = (-0.4 + Math.sin(t * Math.PI) * 0.9) * dirSign;
        this.rig.weaponAnchor.position.z = 0.08 + Math.sin(t * Math.PI) * 0.2;
      }
      this.rig.leftArm.rotation.z = THREE.MathUtils.damp(this.rig.leftArm.rotation.z, 0, 10, dt);
    } else {
      this.rig.leftArm.rotation.z = THREE.MathUtils.damp(this.rig.leftArm.rotation.z, 0, 10, dt);
      this.rig.rightArm.rotation.z = THREE.MathUtils.damp(this.rig.rightArm.rotation.z, 0, 10, dt);
      this.rig.weaponAnchor.position.z = THREE.MathUtils.damp(this.rig.weaponAnchor.position.z, 0.08, 14, dt);
    }

    // Irena's Obsidian & Kintsugi Ring + Creation / Asymmetry Chaos Wings
    const transformP = this.chaosTransformProgress;
    if (this.rig.irenaRing) {
      const spinRate = transformP > 0 ? 1.5 + transformP * 5.5 : this.chaosVisualActive ? 2.4 : 0.75;
      this.rig.irenaRing.rotation.z += dt * spinRate;
      const ringScale = transformP > 0 ? 1.0 + Math.sin(transformP * Math.PI) * 0.42 : this.chaosVisualActive ? 1.15 : 1.0;
      this.rig.irenaRing.scale.setScalar(ringScale);
    }
    if (this.rig.irenaWings) {
      const wings = this.rig.irenaWings;
      const showWings = this.flightActive || this.chaosVisualActive || transformP > 0;
      wings.group.visible = showWings;
      if (showWings) {
        const wingScale = transformP > 0 ? THREE.MathUtils.lerp(0.28, 1.06, Math.pow(transformP, 0.72)) : 1.0;
        wings.group.scale.setScalar(wingScale);

        // Two-stage fluid seraphic wing kinematics: inner arm sweeps backward (-Z), outer pinion follows with wave lag
        const speed = this.flightActive ? 5.6 : 2.3;
        const innerSweep =
          transformP > 0
            ? THREE.MathUtils.lerp(1.05, 0.24, transformP) + Math.sin(elapsed * 4.5) * 0.06
            : (this.flightActive ? 0.34 : 0.28) + Math.sin(elapsed * speed) * (this.flightActive ? 0.26 : 0.08);
        const outerLag =
          transformP > 0
            ? THREE.MathUtils.lerp(0.95, 0.08, transformP)
            : 0.1 + Math.sin(elapsed * speed - 0.65) * (this.flightActive ? 0.28 : 0.09);
        const pitchLift =
          transformP > 0
            ? THREE.MathUtils.lerp(-0.42, 0.08, transformP)
            : Math.cos(elapsed * speed) * (this.flightActive ? 0.14 : 0.04);

        // Left wing (-X) sweeps backward with NEGATIVE Y rotation; Right wing (+X) sweeps backward with POSITIVE Y rotation
        wings.leftWing.rotation.set(0.08, -innerSweep, -pitchLift);
        wings.rightWing.rotation.set(0.08, innerSweep, pitchLift);
        wings.leftOuterWing.rotation.set(0, -outerLag, -pitchLift * 0.5);
        wings.rightOuterWing.rotation.set(0, outerLag, pitchLift * 0.5);

        // Smooth morph from Normal Creation Wings -> Chaos Asymmetry (Left: Radiant Pure White / Right: Obsidian Pitch Black + Molten Gold)
        const chaosBlend = this.chaosVisualActive ? 1.0 : transformP;
        wings.leftRibMat.color.copy(_cBaseGold).lerp(_cPearlGold, chaosBlend);
        wings.leftRibMat.emissive.copy(_cBaseGoldEm).lerp(_cWhiteEm, chaosBlend);
        wings.leftRibMat.emissiveIntensity = THREE.MathUtils.lerp(0.55, 0.95, chaosBlend);

        wings.rightRibMat.color.copy(_cBaseGold).lerp(_cGoldPure, chaosBlend);
        wings.rightRibMat.emissive.copy(_cBaseGoldEm).lerp(_cGoldEm, chaosBlend);
        wings.rightRibMat.emissiveIntensity = THREE.MathUtils.lerp(0.6, 1.25, chaosBlend);

        for (let i = 0; i < wings.leftFeatherMats.length; i++) {
          const lMat = wings.leftFeatherMats[i];
          const baseCol = i % 2 === 0 ? _cBaseDark : _cBaseGold;
          const baseEm = i % 2 === 0 ? _cBaseDarkEm : _cBaseGoldEm;
          if (chaosBlend > 0.001) {
            lMat.color.copy(baseCol).lerp(_cWhite, chaosBlend);
            lMat.emissive.copy(baseEm).lerp(_cWhiteEm, chaosBlend);
            lMat.emissiveIntensity = THREE.MathUtils.lerp(0.35, 0.78, chaosBlend);
          } else {
            lMat.color.copy(baseCol);
            lMat.emissive.copy(baseEm);
            lMat.emissiveIntensity = 0.35;
          }
        }
        for (let i = 0; i < wings.rightFeatherMats.length; i++) {
          const rMat = wings.rightFeatherMats[i];
          const baseCol = i % 2 === 0 ? _cBaseDark : _cBaseGold;
          const baseEm = i % 2 === 0 ? _cBaseDarkEm : _cBaseGoldEm;
          if (chaosBlend > 0.001) {
            rMat.color.copy(baseCol).lerp(_cBlack, chaosBlend);
            rMat.emissive.copy(baseEm).lerp(_cGoldEm, chaosBlend * 0.45);
            rMat.emissiveIntensity = THREE.MathUtils.lerp(0.35, 0.32, chaosBlend);
          } else {
            rMat.color.copy(baseCol);
            rMat.emissive.copy(baseEm);
            rMat.emissiveIntensity = 0.35;
          }
        }

        // Shimmering floating Chaos energy pinion plumes beyond wingtips
        const auraAlpha = chaosBlend > 0.15 ? (chaosBlend - 0.15) / 0.85 : 0;
        const pulse = 0.82 + Math.sin(elapsed * 5.2) * 0.18;
        wings.leftEnergyPlumes.visible = auraAlpha > 0.01;
        wings.rightEnergyPlumes.visible = auraAlpha > 0.01;
        if (auraAlpha > 0.01) {
          wings.leftEnergyPlumes.position.y = Math.sin(elapsed * 3.2) * 0.08;
          wings.rightEnergyPlumes.position.y = Math.cos(elapsed * 3.5) * 0.08;
          for (const m of wings.leftAuraMats) m.opacity = auraAlpha * 0.52 * pulse;
          for (const m of wings.rightAuraMats) m.opacity = auraAlpha * 0.46 * pulse;
        }

        const showHalo = this.chaosVisualActive || transformP > 0.3;
        wings.chaosHaloGroup.visible = showHalo;
        if (showHalo) {
          wings.chaosHaloGroup.rotation.z = -elapsed * (transformP > 0 ? 1.8 : 0.65);
          wings.chaosHaloGroup.scale.setScalar(transformP > 0 ? 0.55 + transformP * 0.55 : 1.0);
        }
      }
    }

    if (this.rig.gojoInfinitySphere) {
      this.rig.gojoInfinitySphere.rotation.y = elapsed * 0.5;
    }
    this.rig.auraRing.rotation.z = elapsed * 0.8;
  }
}
