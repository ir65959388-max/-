import * as THREE from 'three';
import { removeAndDispose } from '../core/ResourceDisposal';
import type { PhysicsAABB } from '../world/PhysicsAABB';
import type { ProjectileEntity, CreatedObjectEntity, TelegraphHazard, TransientEffect, VfxHostContext } from './vfx/VfxTypes';
import * as skillVfx from './vfx/SkillVfx';
import * as irenaVfx from './vfx/IrenaVfx';
import { ImpactDecalManager } from './vfx/ImpactDecals';

export type { ProjectileEntity, CreatedObjectEntity, TelegraphHazard };

function createStarGlintTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Soft radiant center halo
  const halo = ctx.createRadialGradient(64, 64, 2, 64, 64, 52);
  halo.addColorStop(0, 'rgba(255,255,255,1)');
  halo.addColorStop(0.28, 'rgba(224,242,254,0.85)');
  halo.addColorStop(0.65, 'rgba(186,230,253,0.22)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);

  // Sharp anime 4-point cross star sparkle
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(64, 4);
  ctx.quadraticCurveTo(68, 56, 124, 64);
  ctx.quadraticCurveTo(68, 72, 64, 124);
  ctx.quadraticCurveTo(60, 72, 4, 64);
  ctx.quadraticCurveTo(60, 56, 64, 4);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftMistTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.45, 'rgba(224,242,254,0.48)');
  grad.addColorStop(0.8, 'rgba(186,230,253,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class VfxSystem {
  private scene: THREE.Scene;
  private physics: PhysicsAABB;
  private effects: TransientEffect[] = [];
  public projectiles: ProjectileEntity[] = [];
  public createdObjects: CreatedObjectEntity[] = [];
  public virtualCreatedCount = 0;
  public hazards: TelegraphHazard[] = [];
  private nextId = 1;

  private starTex: THREE.CanvasTexture;
  private mistTex: THREE.CanvasTexture;
  private ctx: VfxHostContext;
  private decals: ImpactDecalManager;

  constructor(scene: THREE.Scene, physics: PhysicsAABB) {
    this.scene = scene;
    this.physics = physics;
    this.decals = new ImpactDecalManager(scene);
    this.starTex = createStarGlintTexture();
    this.mistTex = createSoftMistTexture();
    this.ctx = {
      scene: this.scene,
      starTex: this.starTex,
      mistTex: this.mistTex,
      effects: this.effects,
      spawnShockwave: (...args) => this.spawnShockwave(...args),
      spawnSparkBurst: (...args) => this.spawnSparkBurst(...args),
      spawnDebrisBurst: (...args) => this.spawnDebrisBurst(...args),
      spawnMagicSigil: (...args) => this.spawnMagicSigil(...args),
      spawnSpatialCrack: (...args) => this.spawnSpatialCrack(...args),
      spawnBeam: (...args) => this.spawnBeam(...args),
      spawnExplosion: (...args) => this.spawnExplosion(...args),
      spawnSlashArc: (...args) => this.spawnSlashArc(...args),
    };
  }

  public spawnShockwave(
    pos: THREE.Vector3,
    colorHex: string,
    startRadius: number,
    endRadius: number,
    duration = 0.42,
    tiltRandom = false,
  ): void {
    const geo = new THREE.RingGeometry(0.68, 1.0, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    mesh.rotation.x = tiltRandom ? (Math.random() - 0.5) * 2 : -Math.PI / 2;
    if (tiltRandom) mesh.rotation.y = Math.random() * Math.PI;
    mesh.scale.setScalar(startRadius);
    this.scene.add(mesh);

    this.effects.push({
      obj: mesh,
      life: duration,
      maxLife: duration,
      update: (_dt, t) => {
        const ease = 1 - Math.pow(1 - t, 2.2);
        const s = THREE.MathUtils.lerp(startRadius, endRadius, ease);
        mesh.scale.setScalar(s);
        mat.opacity = (1 - t) * 0.56;
      },
    });
  }

  public spawnSparkBurst(
    pos: THREE.Vector3,
    count: number,
    colorA: string,
    colorB = '#ffffff',
    speed = 10,
    upBias = 4.5,
    duration = 0.58,
  ): void {
    const group = new THREE.Group();
    group.position.copy(pos);
    const items: { sprite: THREE.Sprite; vel: THREE.Vector3; baseScale: number; mat: THREE.SpriteMaterial }[] = [];
    const safeCount = Math.min(12, count);

    for (let i = 0; i < safeCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.starTex,
        color: i % 2 === 0 ? colorA : colorB,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      const baseScale = 0.3 + Math.random() * 0.42;
      sp.scale.setScalar(baseScale);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.75);
      const vel = new THREE.Vector3(
        Math.cos(ang) * spd,
        (Math.random() - 0.15) * speed * 0.65 + upBias,
        Math.sin(ang) * spd,
      );
      group.add(sp);
      items.push({ sprite: sp, vel, baseScale, mat });
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      life: duration,
      maxLife: duration,
      update: (dt, t) => {
        for (const it of items) {
          it.sprite.position.addScaledVector(it.vel, dt);
          it.vel.multiplyScalar(0.94);
          const twinkle = 0.7 + Math.sin(t * 24 + it.baseScale * 10) * 0.35;
          it.sprite.scale.setScalar(it.baseScale * (1 - t * 0.7) * twinkle);
          it.mat.opacity = 1 - t;
        }
      },
    });
  }

  public spawnDebrisBurst(
    pos: THREE.Vector3,
    count: number,
    colorHex: string,
    accentHex: string,
    speed = 11,
    duration = 0.95,
  ): void {
    const group = new THREE.Group();
    group.position.copy(pos);
    const rocks: { mesh: THREE.Mesh; vel: THREE.Vector3; rot: THREE.Vector3 }[] = [];
    const baseMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.75, metalness: 0.25 });
    const accMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.7,
    });

    for (let i = 0; i < count; i++) {
      const sz = 0.24 + Math.random() * 0.45;
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(sz, 0),
        i % 3 === 0 ? accMat : baseMat,
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.7);
      const vel = new THREE.Vector3(
        Math.cos(ang) * spd,
        6 + Math.random() * speed * 0.9,
        Math.sin(ang) * spd,
      );
      const rot = new THREE.Vector3(Math.random() * 7, Math.random() * 7, Math.random() * 7);
      m.position.set((Math.random() - 0.5) * 1.4, 0.35, (Math.random() - 0.5) * 1.4);
      group.add(m);
      rocks.push({ mesh: m, vel, rot });
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      life: duration,
      maxLife: duration,
      update: (dt, t) => {
        for (const r of rocks) {
          r.vel.y -= 28 * dt;
          r.mesh.position.addScaledVector(r.vel, dt);
          if (r.mesh.position.y < 0.15) {
            r.mesh.position.y = 0.15;
            r.vel.y *= -0.35;
            r.vel.x *= 0.72;
            r.vel.z *= 0.72;
          }
          r.mesh.rotation.x += r.rot.x * dt;
          r.mesh.rotation.y += r.rot.y * dt;
          if (t > 0.65) {
            r.mesh.scale.setScalar(Math.max(0.01, 1 - (t - 0.65) / 0.35));
          }
        }
      },
    });
  }

  public spawnMagicSigil(
    pos: THREE.Vector3,
    radius: number,
    colorHex: string,
    duration = 0.75,
    vertical = false,
  ): void {
    const g = new THREE.Group();
    g.position.copy(pos);
    if (!vertical) {
      g.position.y += 0.12;
    }

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outer = new THREE.Mesh(new THREE.RingGeometry(radius * 0.88, radius, 36), mat);
    const hex = new THREE.Mesh(new THREE.RingGeometry(radius * 0.62, radius * 0.7, 6), mat);
    const tri = new THREE.Mesh(new THREE.RingGeometry(radius * 0.32, radius * 0.4, 3), mat);
    if (!vertical) {
      outer.rotation.x = -Math.PI / 2;
      hex.rotation.x = -Math.PI / 2;
      tri.rotation.x = -Math.PI / 2;
    }
    g.add(outer, hex, tri);
    this.scene.add(g);

    this.effects.push({
      obj: g,
      life: duration,
      maxLife: duration,
      update: (dt, t) => {
        if (vertical) {
          hex.rotation.z += dt * 3.8;
          tri.rotation.z -= dt * 5.2;
        } else {
          hex.rotation.z += dt * 3.8;
          tri.rotation.z -= dt * 5.2;
        }
        const pop = t < 0.18 ? THREE.MathUtils.lerp(0.25, 1.05, t / 0.18) : 1.0 + (t - 0.18) * 0.18;
        g.scale.setScalar(pop);
        mat.opacity = t > 0.55 ? (1 - (t - 0.55) / 0.45) * 0.92 : 0.92;
      },
    });
  }

  /**
   * Crisp enemy attack windup flash (4-point star glint + converging ring)
   * signaling dodge / manual Destroy Parry (C) timing windows.
   */
  public spawnTelegraphGlint(pos: THREE.Vector3, colorHex = '#ef4444', scale = 1.0): void {
    const g = new THREE.Group();
    g.position.copy(pos);

    const starMat = new THREE.SpriteMaterial({
      map: this.starTex,
      color: colorHex,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const star = new THREE.Sprite(starMat);
    star.scale.setScalar(1.35 * scale);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75 * scale, 0.94 * scale, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;

    g.add(star, ring);
    this.scene.add(g);

    const duration = 0.36;
    this.effects.push({
      obj: g,
      life: duration,
      maxLife: duration,
      update: (dt, t) => {
        const sPulse = t < 0.35 ? THREE.MathUtils.lerp(0.4, 1.65 * scale, t / 0.35) : THREE.MathUtils.lerp(1.65 * scale, 0.25 * scale, (t - 0.35) / 0.65);
        star.scale.setScalar(Math.max(0.05, sPulse));
        starMat.opacity = (1 - t) * 0.96;

        ring.scale.setScalar(Math.max(0.1, 1.45 - t * 1.15));
        ring.rotation.z += dt * 7;
        ringMat.opacity = (1 - t) * 0.85;
      },
    });
  }

  public spawnSlashArc(
    pos: THREE.Vector3,
    yaw: number,
    colorHex: string,
    scale = 2.4,
    forwardOffset = 0.65,
    tiltAngle?: number,
  ): void {
    const group = new THREE.Group();
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    group.position.set(
      pos.x + fwdX * forwardOffset,
      pos.y + 1.25,
      pos.z + fwdZ * forwardOffset,
    );
    group.rotation.y = yaw;

    // Build crescent arc in local XZ plane with its center-of-arc pointing strictly along +Z (exact world forward)
    const outerGeo = new THREE.RingGeometry(0.56 * scale, 1.0 * scale, 22, 1, -Math.PI * 0.44, Math.PI * 0.88);
    outerGeo.rotateX(-Math.PI / 2);
    outerGeo.rotateY(-Math.PI / 2);

    const innerGeo = new THREE.RingGeometry(0.84 * scale, 1.02 * scale, 22, 1, -Math.PI * 0.4, Math.PI * 0.8);
    innerGeo.rotateX(-Math.PI / 2);
    innerGeo.rotateY(-Math.PI / 2);

    const outerMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const arcPivot = new THREE.Group();
    arcPivot.rotation.z = tiltAngle ?? (Math.random() - 0.5) * 0.7;
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.position.y = 0.015;
    arcPivot.add(outerMesh, innerMesh);
    group.add(arcPivot);
    this.scene.add(group);

    this.effects.push({
      obj: group,
      life: 0.24,
      maxLife: 0.24,
      update: (_dt, t) => {
        arcPivot.scale.setScalar(1 + t * 0.42);
        outerMat.opacity = (1 - t) * 0.58;
        innerMat.opacity = (1 - t) * 0.62;
      },
    });
  }

  public spawnBeam(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    length: number,
    radius: number,
    coreColor: string,
    outerColor: string,
    duration = 0.65,
  ): void {
    const group = new THREE.Group();
    group.position.copy(origin);
    const target = origin.clone().add(direction);
    group.lookAt(target);

    const coreMat = new THREE.MeshBasicMaterial({
      color: coreColor,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: outerColor,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const core = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, length, 14), coreMat);
    core.rotation.x = Math.PI / 2;
    core.position.z = length * 0.5;
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.15, length, 16), outerMat);
    outer.rotation.x = Math.PI / 2;
    outer.position.z = length * 0.5;

    group.add(core, outer);
    this.scene.add(group);

    this.effects.push({
      obj: group,
      life: duration,
      maxLife: duration,
      update: (_dt, t) => {
        const pulse = 1 + Math.sin(t * 28) * 0.08;
        const shrink = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
        group.scale.set(pulse * shrink, pulse * shrink, 1);
        coreMat.opacity = shrink * 0.96;
        outerMat.opacity = shrink * 0.58;
      },
    });
  }

  public spawnExplosion(pos: THREE.Vector3, colorHex: string, radius: number, duration = 0.55): void {
    const safeRadius = radius * 0.72;
    if (radius >= 3.2) {
      const groundY = this.physics.getGroundHeightAt(pos.x, pos.z, pos.y + 0.8);
      this.decals.spawnCrater(new THREE.Vector3(pos.x, groundY, pos.z), safeRadius * 0.8, colorHex);
    }
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), mat);
    sphere.position.copy(pos);
    this.scene.add(sphere);
    this.spawnShockwave(pos, colorHex, 0.5, safeRadius * 1.45, duration, false);

    this.effects.push({
      obj: sphere,
      life: duration,
      maxLife: duration,
      update: (_dt, t) => {
        const s = THREE.MathUtils.lerp(0.5, safeRadius, Math.pow(t, 0.55));
        sphere.scale.setScalar(s);
        mat.opacity = (1 - t) * 0.44;
      },
    });
  }

  public spawnProjectile(spec: Omit<ProjectileEntity, 'id' | 'hitIds'>): ProjectileEntity {
    const proj: ProjectileEntity = {
      ...spec,
      id: this.nextId++,
      hitIds: new Set<number>(),
      trailTimer: 0,
    };
    this.scene.add(proj.mesh);
    this.projectiles.push(proj);
    return proj;
  }

  public getOrbitObjects(): CreatedObjectEntity[] {
    return this.createdObjects.filter((c) => c.mode === 'orbit');
  }

  public getPlantedObjects(): CreatedObjectEntity[] {
    return this.createdObjects.filter((c) => c.mode === 'planted');
  }

  public popOrbitSword(): CreatedObjectEntity | null {
    const idx = this.createdObjects.findIndex((c) => c.mode === 'orbit');
    if (idx < 0) return null;
    const [ent] = this.createdObjects.splice(idx, 1);
    this.disposeCreatedObject(ent);
    return ent;
  }

  public updateOrbitObjects(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerYaw: number,
  ): void {
    const orbits = this.createdObjects.filter((c) => c.mode === 'orbit');
    if (orbits.length === 0) return;
    const fwdX = Math.sin(playerYaw);
    const fwdZ = Math.cos(playerYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const count = orbits.length;

    for (let i = 0; i < count; i++) {
      const obj = orbits[i];
      // Fan halo arc behind Irena's shoulders
      const spread = count === 1 ? 0 : (i / (count - 1) - 0.5) * Math.min(2.3, 0.55 * count);
      const fanAngle = spread * 0.95;
      const radius = 1.65 + (i % 2) * 0.35;
      const sideOff = Math.sin(fanAngle) * radius;
      const backOff = -0.85 - Math.cos(fanAngle) * 0.45;
      const heightOff = 1.75 + Math.cos(fanAngle) * 0.72 + Math.sin(elapsed * 3.8 + i * 1.1) * 0.14;

      const tx = playerPos.x + fwdX * backOff + rightX * sideOff;
      const ty = playerPos.y + heightOff;
      const tz = playerPos.z + fwdZ * backOff + rightZ * sideOff;

      const lerpAlpha = 1 - Math.exp(-15 * dt);
      obj.position.x = THREE.MathUtils.lerp(obj.position.x, tx, lerpAlpha);
      obj.position.y = THREE.MathUtils.lerp(obj.position.y, ty, lerpAlpha);
      obj.position.z = THREE.MathUtils.lerp(obj.position.z, tz, lerpAlpha);

      // Point blade slightly forward & outward like winged golden blades
      obj.mesh.rotation.set(Math.PI * 0.36, playerYaw, -fanAngle * 0.55);
    }
  }

  public spawnRctBodySparkles(playerPos: THREE.Vector3, intense = false): void {
    skillVfx.spawnRctBodySparkles(this.ctx, playerPos, intense);
  }

  public spawnRctPositiveBurst(playerPos: THREE.Vector3): void {
    skillVfx.spawnRctPositiveBurst(this.ctx, playerPos);
  }

  public spawnCleaveWeb(center: THREE.Vector3, scale = 1.0): void {
    skillVfx.spawnCleaveWeb(this.ctx, center, scale);
  }

  public spawnLightningStrike(targetPos: THREE.Vector3, skyHeight = 24): void {
    skillVfx.spawnLightningStrike(this.ctx, targetPos, skyHeight);
  }

  public spawnCraterSlam(pos: THREE.Vector3, primaryHex: string, secondaryHex: string, radius: number): void {
    skillVfx.spawnCraterSlam(this.ctx, pos, primaryHex, secondaryHex, radius);
    const groundY = this.physics.getGroundHeightAt(pos.x, pos.z, pos.y + 0.8);
    this.decals.spawnCrater(new THREE.Vector3(pos.x, groundY, pos.z), radius * 0.78, primaryHex);
  }

  public spawnSonicThrust(origin: THREE.Vector3, dir: THREE.Vector3, length: number): void {
    skillVfx.spawnSonicThrust(this.ctx, origin, dir, length);
    const yaw = Math.atan2(dir.x, dir.z);
    const mid = origin.clone().addScaledVector(dir, Math.min(length * 0.45, 4.5));
    mid.y = this.physics.getGroundHeightAt(mid.x, mid.z, origin.y + 0.8);
    this.decals.spawnSlashMark(mid, yaw, Math.min(length * 0.75, 10), '#e2e8f0');
  }

  public buildReversalRedMesh(): THREE.Group {
    return skillVfx.buildReversalRedMesh(this.ctx);
  }

  public spawnFlamePillar(pos: THREE.Vector3, radius: number): void {
    skillVfx.spawnFlamePillar(this.ctx, pos, radius);
    const groundY = this.physics.getGroundHeightAt(pos.x, pos.z, pos.y + 0.8);
    this.decals.spawnCrater(new THREE.Vector3(pos.x, groundY, pos.z), radius * 0.75, '#f97316');
  }

  public spawnHollowPurpleCannon(origin: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number): void {
    skillVfx.spawnHollowPurpleCannon(this.ctx, origin, dir, length, radius);
    const yaw = Math.atan2(dir.x, dir.z);
    const gougePos = origin.clone().addScaledVector(dir, Math.min(length * 0.32, 11));
    gougePos.y = this.physics.getGroundHeightAt(gougePos.x, gougePos.z, origin.y + 0.8);
    this.decals.spawnSlashMark(gougePos, yaw, Math.min(length * 0.48, 18), '#a855f7');
  }

  public spawnBlackFlash(pos: THREE.Vector3): void {
    skillVfx.spawnBlackFlash(this.ctx, pos);
  }

  public spawnSpatialCrack(pos: THREE.Vector3, scale = 1.6, colorHex = '#f5d061'): void {
    skillVfx.spawnSpatialCrack(this.ctx, pos, scale, colorHex);
  }

  public spawnChaosReleaseBeam(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    length: number,
    radius: number,
    absorbedPositions: THREE.Vector3[],
  ): void {
    irenaVfx.spawnChaosReleaseBeam(this.ctx, origin, direction, length, radius, absorbedPositions);
  }

  public spawnHammerSlamVfx(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    colorHex: string,
    scale = 1.0,
    grounded = true,
  ): void {
    irenaVfx.spawnHammerSlamVfx(this.ctx, origin, forward, colorHex, scale, grounded);
  }

  public spawnSpearThrustVfx(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    colorHex: string,
    length = 4.6,
  ): void {
    irenaVfx.spawnSpearThrustVfx(this.ctx, origin, forward, colorHex, length);
  }

  public spawnChaosTransformPulse(pos: THREE.Vector3, progress: number): void {
    irenaVfx.spawnChaosTransformPulse(this.ctx, pos, progress);
  }

  public spawnChaosTransformFinish(pos: THREE.Vector3): void {
    irenaVfx.spawnChaosTransformFinish(this.ctx, pos);
  }

  public spawnChaosFeatherTrail(playerPos: THREE.Vector3, yaw: number): void {
    irenaVfx.spawnChaosFeatherTrail(this.ctx, playerPos, yaw);
  }

  public spawnChaosEaterDragon(origin: THREE.Vector3): void {
    irenaVfx.spawnChaosEaterDragon(this.ctx, origin);
  }

  public spawnBlinkAfterimage(origin: THREE.Vector3, dest: THREE.Vector3, isChaos: boolean): void {
    irenaVfx.spawnBlinkAfterimage(this.ctx, origin, dest, isChaos);
  }

  public spawnWeaponMorphVfx(pos: THREE.Vector3, colorHex: string): void {
    irenaVfx.spawnWeaponMorphVfx(this.ctx, pos, colorHex);
  }

  public spawnChainResonanceArc(from: THREE.Vector3, to: THREE.Vector3, colorHex = '#f5d061'): void {
    irenaVfx.spawnChainResonanceArc(this.ctx, from, to, colorHex);
  }

  public spawnDiveSmashVfx(pos: THREE.Vector3, colorHex = '#f5d061'): void {
    irenaVfx.spawnDiveSmashVfx(this.ctx, pos, colorHex);
    const groundY = this.physics.getGroundHeightAt(pos.x, pos.z, pos.y + 0.8);
    this.decals.spawnCrater(new THREE.Vector3(pos.x, groundY, pos.z), 3.6, colorHex);
  }

  public spawnCreatedSword(
    pos: THREE.Vector3,
    yaw: number,
    mode: 'orbit' | 'planted' = 'planted',
  ): CreatedObjectEntity {
    const g = irenaVfx.buildCreatedSwordMesh(this.ctx, pos, yaw);
    const ent: CreatedObjectEntity = {
      id: this.nextId++,
      kind: 'sword',
      mode,
      mesh: g,
      position: g.position,
      life: 90,
    };
    this.createdObjects.push(ent);
    this.trimCreatedObjects();
    return ent;
  }

  public spawnCreatedMonolith(pos: THREE.Vector3, groundedPlatform: boolean, skyDrop = false): CreatedObjectEntity {
    const { mesh: g, width: w, height: h, depth: d } = irenaVfx.buildCreatedMonolith(
      this.ctx,
      pos,
      groundedPlatform,
      skyDrop,
    );
    let aabbId: string | undefined;
    if (groundedPlatform) {
      aabbId = `monolith_${this.nextId}`;
      this.physics.addBox({
        id: aabbId,
        x: pos.x,
        z: pos.z,
        width: w,
        depth: d,
        height: pos.y + h,
        baseY: pos.y,
        isTemporary: true,
      });
    }
    const ent: CreatedObjectEntity = {
      id: this.nextId++,
      kind: 'monolith',
      mode: 'planted',
      mesh: g,
      position: g.position,
      life: 90,
      aabbId,
    };
    this.createdObjects.push(ent);
    this.trimCreatedObjects();
    return ent;
  }

  public spawnCreatedFeather(pos: THREE.Vector3): CreatedObjectEntity {
    const mesh = irenaVfx.buildCreatedFeatherMesh(this.ctx, pos);
    const ent: CreatedObjectEntity = {
      id: this.nextId++,
      kind: 'feather',
      mode: 'planted',
      mesh,
      position: mesh.position,
      life: 60,
    };
    this.createdObjects.push(ent);
    this.trimCreatedObjects();
    return ent;
  }



  private trimCreatedObjects(): void {
    // Unlimited created objects; natural lifetime expiration handles cleanup
  }

  private disposeCreatedObject(obj: CreatedObjectEntity): void {
    removeAndDispose(this.scene, obj.mesh);
    if (obj.aabbId) {
      this.physics.removeBoxById(obj.aabbId);
    }
  }

  public getTotalCreatedCount(): number {
    return this.createdObjects.length + this.virtualCreatedCount;
  }

  public consumeVirtualCreatedCount(): number {
    const count = this.virtualCreatedCount;
    this.virtualCreatedCount = 0;
    return count;
  }

  public consumeAllCreatedObjects(visualPullTarget?: THREE.Vector3): CreatedObjectEntity[] {
    const items = [...this.createdObjects];
    for (const item of items) {
      if (visualPullTarget) {
        this.spawnShockwave(item.position, '#f5d061', 0.35, 2.8, 0.34, true);
      }
      this.disposeCreatedObject(item);
    }
    this.createdObjects = [];
    return items;
  }

  public spawnHazard(spec: Omit<TelegraphHazard, 'id' | 'elapsed' | 'triggered' | 'tickTimer'>): TelegraphHazard {
    const haz: TelegraphHazard = {
      ...spec,
      id: this.nextId++,
      elapsed: 0,
      triggered: false,
      tickTimer: 0,
    };
    this.scene.add(haz.mesh);
    if (haz.meteorMesh) this.scene.add(haz.meteorMesh);
    this.hazards.push(haz);
    return haz;
  }

  public update(dt: number): void {
    this.decals.update(dt);
    // 1. Transient visual effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const ef = this.effects[i];
      ef.life -= dt;
      if (ef.life <= 0) {
        removeAndDispose(this.scene, ef.obj);
        this.effects.splice(i, 1);
      } else {
        const t = 1 - ef.life / ef.maxLife;
        ef.update?.(dt, t);
      }
    }

    // 2. Projectiles (with dynamic trail rings/sparks!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.homingTargetPos) {
        const target = p.homingTargetPos();
        if (target) {
          const desired = target.clone().sub(p.position).normalize();
          const speed = p.velocity.length();
          p.velocity.lerp(desired.multiplyScalar(speed), Math.min(1, dt * 4.5));
        }
      }
      p.position.addScaledVector(p.velocity, dt);
      p.mesh.position.copy(p.position);
      if (p.velocity.lengthSq() > 0.1) {
        p.mesh.lookAt(p.position.clone().add(p.velocity));
      }

      // Dynamic projectile trail VFX
      if (p.trailColor) {
        p.trailTimer = (p.trailTimer ?? 0) - dt;
        if (p.trailTimer <= 0) {
          p.trailTimer = 0.055;
          this.spawnShockwave(p.position.clone(), p.trailColor, 0.25, p.radius * 0.95, 0.22, true);
        }
      }

      if (p.life <= 0 || p.position.y < -2) {
        p.onExpire?.(p.position);
        removeAndDispose(this.scene, p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 3. Created objects (Irena)
    for (let i = this.createdObjects.length - 1; i >= 0; i--) {
      const c = this.createdObjects[i];
      c.life -= dt;
      if (c.mode === 'planted' && (c.kind === 'sword' || c.kind === 'feather')) {
        c.mesh.rotation.y += dt * 1.4;
      }
      if (c.life <= 0) {
        this.disposeCreatedObject(c);
        this.createdObjects.splice(i, 1);
      }
    }

    // 4. Hazards
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.elapsed += dt;
      if (!h.triggered) {
        const ratio = Math.min(1, h.elapsed / Math.max(0.01, h.delay));
        const rem = Math.max(0, h.delay - h.elapsed);
        const freq = rem < 0.38 ? 26 : 10;
        const pulse = 0.94 + Math.sin(h.elapsed * freq) * (rem < 0.38 ? 0.08 : 0.04);
        if (h.kind === 'meteor' || h.kind === 'volcano' || h.kind === 'world_slash') {
          h.mesh.scale.setScalar(pulse);
          const meshObj = h.mesh as THREE.Mesh;
          const mat = meshObj.material;
          if (mat && !Array.isArray(mat) && 'opacity' in mat) {
            const basicMat = mat as THREE.MeshBasicMaterial;
            if (typeof h.mesh.userData.baseOpacity !== 'number') {
              h.mesh.userData.baseOpacity = basicMat.opacity;
            }
            basicMat.opacity = THREE.MathUtils.clamp(
              (h.mesh.userData.baseOpacity as number) * (0.72 + ratio * 0.42 + (rem < 0.35 ? 0.22 : 0)),
              0.2,
              0.96,
            );
          }
        }
      }
      if (h.meteorMesh && !h.triggered) {
        const ratio = Math.min(1, h.elapsed / Math.max(0.01, h.delay));
        h.meteorMesh.position.y = THREE.MathUtils.lerp(56, h.position.y + 3.2, ratio * ratio);
        h.meteorMesh.rotation.x += dt * 2.2;
        h.meteorMesh.rotation.z += dt * 1.5;
      }
      if (h.elapsed >= h.delay + h.duration) {
        removeAndDispose(this.scene, h.mesh);
        if (h.meteorMesh) removeAndDispose(this.scene, h.meteorMesh);
        this.hazards.splice(i, 1);
      }
    }
  }

  public removeProjectileById(id: number): void {
    const idx = this.projectiles.findIndex((p) => p.id === id);
    if (idx >= 0) {
      removeAndDispose(this.scene, this.projectiles[idx].mesh);
      this.projectiles.splice(idx, 1);
    }
  }

  public removeHazardById(id: number): void {
    const idx = this.hazards.findIndex((h) => h.id === id);
    if (idx >= 0) {
      removeAndDispose(this.scene, this.hazards[idx].mesh);
      if (this.hazards[idx].meteorMesh) {
        removeAndDispose(this.scene, this.hazards[idx].meteorMesh);
      }
      this.hazards.splice(idx, 1);
    }
  }

  public clearAll(): void {
    this.decals.clear();
    for (const e of this.effects) removeAndDispose(this.scene, e.obj);
    for (const p of this.projectiles) removeAndDispose(this.scene, p.mesh);
    for (const c of this.createdObjects) this.disposeCreatedObject(c);
    for (const h of this.hazards) {
      removeAndDispose(this.scene, h.mesh);
      if (h.meteorMesh) removeAndDispose(this.scene, h.meteorMesh);
    }
    this.effects.length = 0;
    this.projectiles = [];
    this.createdObjects = [];
    this.virtualCreatedCount = 0;
    this.hazards = [];
  }

  public dispose(): void {
    this.clearAll();
    this.starTex.dispose();
    this.mistTex.dispose();
  }
}
