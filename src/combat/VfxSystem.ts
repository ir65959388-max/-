import * as THREE from 'three';
import { removeAndDispose } from '../core/ResourceDisposal';
import type { PhysicsAABB } from '../world/PhysicsAABB';

interface TransientEffect {
  obj: THREE.Object3D;
  life: number;
  maxLife: number;
  update?: (dt: number, t: number) => void;
}

export interface ProjectileEntity {
  id: number;
  owner: 'player' | 'enemy';
  kind: string;
  mesh: THREE.Object3D;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  radius: number;
  damage: number;
  life: number;
  piercing?: boolean;
  homingTargetPos?: () => THREE.Vector3 | null;
  hitIds: Set<number>;
  color: string;
  label?: string;
  isEnemySkill?: boolean;
  leavesCreatedObject?: 'sword' | 'feather';
  trailColor?: string;
  trailTimer?: number;
  onExpire?: (pos: THREE.Vector3) => void;
}

export interface CreatedObjectEntity {
  id: number;
  kind: 'sword' | 'monolith' | 'feather';
  mode: 'orbit' | 'planted';
  mesh: THREE.Object3D;
  position: THREE.Vector3;
  life: number;
  aabbId?: string;
}

export interface TelegraphHazard {
  id: number;
  kind: 'volcano' | 'meteor' | 'flower_field' | 'world_slash' | 'roots' | 'gravity_blue';
  mesh: THREE.Object3D;
  position: THREE.Vector3;
  direction?: THREE.Vector3;
  radius: number;
  delay: number;
  duration: number;
  elapsed: number;
  triggered: boolean;
  damage: number;
  owner: 'player' | 'enemy';
  meteorMesh?: THREE.Mesh;
  tickTimer: number;
  onDetonate?: () => void;
}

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
  public hazards: TelegraphHazard[] = [];
  private nextId = 1;

  private starTex: THREE.CanvasTexture;
  private mistTex: THREE.CanvasTexture;

  constructor(scene: THREE.Scene, physics: PhysicsAABB) {
    this.scene = scene;
    this.physics = physics;
    this.starTex = createStarGlintTexture();
    this.mistTex = createSoftMistTexture();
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
      opacity: 0.92,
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
        mat.opacity = (1 - t) * 0.92;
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

    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.starTex,
        color: i % 2 === 0 ? colorA : colorB,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      const baseScale = 0.45 + Math.random() * 0.7;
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

  /**
   * Reverse Cursed Technique (反転術式): Rising glowing white/ice-cyan steam wisps + twinkling 4-point star sparkles
   * enveloping the sorcerer's entire body (authentic anime & Minecraft Jujutsu Craft RCT visual).
   */
  public spawnRctBodySparkles(playerPos: THREE.Vector3, intense = false): void {
    const group = new THREE.Group();
    group.position.copy(playerPos);

    const starCount = intense ? 10 : 5;
    const mistCount = intense ? 5 : 2;
    const particles: {
      sprite: THREE.Sprite;
      mat: THREE.SpriteMaterial;
      vy: number;
      driftX: number;
      driftZ: number;
      baseScale: number;
      phase: number;
      isMist: boolean;
    }[] = [];

    // Crisp twinkling 4-point positive-energy star glints radiating from torso/arms/head
    for (let i = 0; i < starCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.25 + Math.random() * 0.72;
      const mat = new THREE.SpriteMaterial({
        map: this.starTex,
        color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#bae6fd' : '#fef9c3',
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      const baseScale = 0.34 + Math.random() * 0.42;
      sp.position.set(Math.cos(ang) * rad, 0.35 + Math.random() * 1.65, Math.sin(ang) * rad);
      sp.scale.setScalar(baseScale);
      group.add(sp);
      particles.push({
        sprite: sp,
        mat,
        vy: 1.5 + Math.random() * 1.8,
        driftX: Math.cos(ang) * (0.4 + Math.random() * 0.6),
        driftZ: Math.sin(ang) * (0.4 + Math.random() * 0.6),
        baseScale,
        phase: Math.random() * 12,
        isMist: false,
      });
    }

    // Soft white luminous positive-energy steam / mist rising off the body
    for (let i = 0; i < mistCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.15 + Math.random() * 0.55;
      const mat = new THREE.SpriteMaterial({
        map: this.mistTex,
        color: i % 2 === 0 ? '#f8fafc' : '#e0f2fe',
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      const baseScale = 0.85 + Math.random() * 0.75;
      sp.position.set(Math.cos(ang) * rad, 0.5 + Math.random() * 1.25, Math.sin(ang) * rad);
      sp.scale.setScalar(baseScale);
      group.add(sp);
      particles.push({
        sprite: sp,
        mat,
        vy: 1.9 + Math.random() * 1.2,
        driftX: (Math.random() - 0.5) * 0.5,
        driftZ: (Math.random() - 0.5) * 0.5,
        baseScale,
        phase: Math.random() * 6,
        isMist: true,
      });
    }

    this.scene.add(group);
    const dur = 0.72;
    this.effects.push({
      obj: group,
      life: dur,
      maxLife: dur,
      update: (dt, t) => {
        for (const p of particles) {
          p.sprite.position.y += p.vy * dt;
          p.sprite.position.x += p.driftX * dt;
          p.sprite.position.z += p.driftZ * dt;
          if (p.isMist) {
            p.sprite.scale.setScalar(p.baseScale * (1 + t * 0.85));
            p.mat.opacity = Math.sin(t * Math.PI) * 0.46;
          } else {
            const glint = 0.65 + Math.abs(Math.sin(t * 16 + p.phase)) * 0.75;
            p.sprite.scale.setScalar(p.baseScale * glint * (1 - t * 0.45));
            p.mat.opacity = (1 - t) * 0.98;
          }
        }
      },
    });
  }

  /**
   * Radiant Positive Energy Burst (H tap — Burnout heal & Anti-Curse burst)
   */
  public spawnRctPositiveBurst(playerPos: THREE.Vector3): void {
    const center = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
    this.spawnShockwave(center, '#ffffff', 0.4, 5.4, 0.48, false);
    this.spawnShockwave(center, '#bae6fd', 0.35, 4.6, 0.42, true);
    this.spawnRctBodySparkles(playerPos, true);
    this.spawnSparkBurst(center, 26, '#ffffff', '#bae6fd', 11, 3.8, 0.72);

    // Translucent rising white positive-energy light column around player
    const colMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.65, 4.6, 20, 1, true), colMat);
    col.position.set(playerPos.x, playerPos.y + 2.2, playerPos.z);
    this.scene.add(col);
    this.effects.push({
      obj: col,
      life: 0.5,
      maxLife: 0.5,
      update: (_dt, t) => {
        col.scale.set(1 + t * 0.9, 1 + t * 0.5, 1 + t * 0.9);
        colMat.opacity = (1 - t) * 0.48;
      },
    });
  }

  /**
   * Sukuna E (捌) Iconic 3D Spiderweb Slash Lattice + intersecting razor blades
   */
  public spawnCleaveWeb(center: THREE.Vector3, scale = 1.0): void {
    const group = new THREE.Group();
    group.position.copy(center).add(new THREE.Vector3(0, 1.4, 0));

    // Radial spiderweb cut lines in 3D space
    const lineMatCrimson = new THREE.LineBasicMaterial({ color: '#ef4444', transparent: true, opacity: 1 });
    const lineMatWhite = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 1 });

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = (3.4 + (i % 3) * 1.1) * scale;
      const tilt = ((i % 5) - 2) * 0.55;
      const pts = [
        new THREE.Vector3(-Math.cos(a) * r, -tilt, -Math.sin(a) * r),
        new THREE.Vector3(Math.cos(a) * r, tilt, Math.sin(a) * r),
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      group.add(new THREE.Line(geo, i % 2 === 0 ? lineMatWhite : lineMatCrimson));
    }
    // Concentric spiderweb rings
    for (let ring = 1; ring <= 3; ring++) {
      const ringGeo = new THREE.RingGeometry(ring * 1.15 * scale, (ring * 1.15 + 0.08) * scale, 10);
      const ringMat = new THREE.MeshBasicMaterial({
        color: ring === 2 ? '#ffffff' : '#dc2626',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const rMesh = new THREE.Mesh(ringGeo, ringMat);
      rMesh.rotation.set(ring * 0.65, ring * 0.9, 0);
      group.add(rMesh);
    }

    this.scene.add(group);
    this.spawnSparkBurst(group.position, 22, '#ef4444', '#ffffff', 13, 3.0, 0.45);
    this.spawnShockwave(center.clone().add(new THREE.Vector3(0, 0.12, 0)), '#dc2626', 0.6, 6.2 * scale, 0.36);

    this.effects.push({
      obj: group,
      life: 0.42,
      maxLife: 0.42,
      update: (dt, t) => {
        group.rotation.y += dt * 4.2;
        group.scale.setScalar(1 + t * 0.45);
        lineMatCrimson.opacity = 1 - t;
        lineMatWhite.opacity = 1 - t;
      },
    });
  }

  /**
   * Megumi E (鵺) Sky-to-ground branching golden-white Lightning Bolts + electric ground scorch
   */
  public spawnLightningStrike(targetPos: THREE.Vector3, skyHeight = 24): void {
    const group = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Main jagged lightning column
    const segs = 9;
    let prev = new THREE.Vector3(targetPos.x + (Math.random() - 0.5) * 3, targetPos.y + skyHeight, targetPos.z + (Math.random() - 0.5) * 3);
    for (let s = 1; s <= segs; s++) {
      const frac = s / segs;
      const jitter = s === segs ? 0 : 1.65;
      const next = new THREE.Vector3(
        THREE.MathUtils.lerp(prev.x, targetPos.x, frac) + (Math.random() - 0.5) * jitter,
        THREE.MathUtils.lerp(targetPos.y + skyHeight, targetPos.y, frac),
        THREE.MathUtils.lerp(prev.z, targetPos.z, frac) + (Math.random() - 0.5) * jitter,
      );
      const diff = next.clone().sub(prev);
      const len = diff.length();
      const mid = prev.clone().add(next).multiplyScalar(0.5);

      const segMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, len, 5), coreMat);
      segMesh.position.copy(mid);
      segMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.clone().normalize());

      const glowMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, len, 6), outerMat);
      glowMesh.position.copy(mid);
      glowMesh.quaternion.copy(segMesh.quaternion);

      group.add(segMesh, glowMesh);
      prev = next;
    }

    this.scene.add(group);
    this.spawnShockwave(targetPos.clone().add(new THREE.Vector3(0, 0.14, 0)), '#fde047', 0.5, 5.2, 0.36);
    this.spawnSparkBurst(targetPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 18, '#fde047', '#38bdf8', 11, 5.0, 0.52);

    this.effects.push({
      obj: group,
      life: 0.34,
      maxLife: 0.34,
      update: (_dt, t) => {
        const flicker = Math.sin(t * 50) > -0.3 ? 1 : 0.4;
        coreMat.opacity = (1 - t) * flicker;
        outerMat.opacity = (1 - t) * 0.72 * flicker;
      },
    });
  }

  /**
   * Yuji E (呪力跳躍撃) Shattering Ground Crater + Twin Cursed Energy Pillars + Flying Debris
   */
  public spawnCraterSlam(pos: THREE.Vector3, primaryHex: string, secondaryHex: string, radius: number): void {
    this.spawnShockwave(pos.clone().add(new THREE.Vector3(0, 0.12, 0)), primaryHex, 0.6, radius * 1.45, 0.52);
    this.spawnShockwave(pos.clone().add(new THREE.Vector3(0, 0.25, 0)), secondaryHex, 0.4, radius * 1.05, 0.42);
    this.spawnDebrisBurst(pos, 16, '#2b303a', primaryHex, 13, 1.05);
    this.spawnSparkBurst(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 26, primaryHex, secondaryHex, 14, 7.5, 0.65);

    // Rising vertical cursed-energy impact column
    const group = new THREE.Group();
    group.position.copy(pos);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outerPillar = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.82, 10.5, 16, 1, true), pillarMat);
    outerPillar.position.y = 5.2;
    const innerPillar = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.45, 13.0, 12, 1, true), innerMat);
    innerPillar.position.y = 6.4;
    group.add(outerPillar, innerPillar);

    // Radial fracture spikes along ground
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const crack = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.08, radius * 1.15),
        innerMat,
      );
      crack.position.set(Math.cos(a) * radius * 0.55, 0.08, Math.sin(a) * radius * 0.55);
      crack.rotation.y = -a + Math.PI / 2;
      group.add(crack);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      life: 0.55,
      maxLife: 0.55,
      update: (_dt, t) => {
        outerPillar.scale.set(1 + t * 0.65, 1 - t * 0.25, 1 + t * 0.65);
        innerPillar.scale.set(1 + t * 0.4, 1 + t * 0.3, 1 + t * 0.4);
        pillarMat.opacity = (1 - t) * 0.72;
        innerMat.opacity = (1 - t) * 0.85;
      },
    });
  }

  /**
   * Toji E (天逆鉾・突き) Supersonic Mach Cones + Technique-Nullification Shatter Burst
   */
  public spawnSonicThrust(origin: THREE.Vector3, dir: THREE.Vector3, length: number): void {
    const group = new THREE.Group();
    group.position.copy(origin);
    group.lookAt(origin.clone().add(dir));

    const lanceMat = new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coneMat = new THREE.MeshBasicMaterial({
      color: '#c084fc',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const spearCore = new THREE.Mesh(new THREE.ConeGeometry(0.45, length, 8), lanceMat);
    spearCore.rotation.x = Math.PI / 2;
    spearCore.position.z = length * 0.5;
    group.add(spearCore);

    const cones: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.95 + i * 0.45, 2.2, 16, 1, true), coneMat);
      c.rotation.x = -Math.PI / 2;
      c.position.z = 1.6 + i * (length * 0.22);
      group.add(c);
      cones.push(c);
    }

    this.scene.add(group);
    const tip = origin.clone().addScaledVector(dir, length * 0.78);
    this.spawnSpatialCrack(tip, 2.2, '#c084fc');
    this.spawnSparkBurst(tip, 24, '#c084fc', '#ffffff', 13, 3.0, 0.52);

    this.effects.push({
      obj: group,
      life: 0.4,
      maxLife: 0.4,
      update: (_dt, t) => {
        for (let i = 0; i < cones.length; i++) {
          cones[i].scale.setScalar(1 + t * (1.2 + i * 0.25));
        }
        lanceMat.opacity = 1 - t;
        coneMat.opacity = (1 - t) * 0.65;
      },
    });
  }

  /**
   * Gojo E (術式反転「赫」) Multi-layered Repulsion Orb + Mach Shock Cones
   */
  public buildReversalRedMesh(): THREE.Group {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 14, 14),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    );
    const mid = new THREE.Mesh(
      new THREE.SphereGeometry(1.02, 16, 14),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color: '#fca5a5', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.9 }),
    );
    const ring2 = ring1.clone();
    ring2.rotation.x = Math.PI / 2;
    const machCone = new THREE.Mesh(
      new THREE.ConeGeometry(1.85, 3.6, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#dc2626',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    machCone.rotation.x = -Math.PI / 2;
    machCone.position.z = -1.6;
    g.add(core, mid, ring1, ring2, machCone);
    return g;
  }

  /**
   * Irena Chaos E (完全解放・リリース) Convergence Tethers + Multi-layered Gold-Black Spiral Chaos Cannon
   */
  public spawnChaosReleaseBeam(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    length: number,
    radius: number,
    absorbedPositions: THREE.Vector3[],
  ): void {
    // 1. Visual absorption tethers rushing from every consumed object into Irena's core!
    for (const p of absorbedPositions) {
      const dist = p.distanceTo(origin);
      if (dist > 0.5) {
        const d = origin.clone().sub(p).normalize();
        this.spawnBeam(p, d, dist, 0.22, '#ffffff', '#f5d061', 0.32);
      }
      this.spawnSparkBurst(p, 8, '#f5d061', '#ffffff', 8, 2.5, 0.42);
    }

    // 2. Massive Golden-Black Multi-Layered Spiral Beam
    const group = new THREE.Group();
    group.position.copy(origin);
    group.lookAt(origin.clone().add(direction));

    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const goldMat = new THREE.MeshBasicMaterial({
      color: '#f5d061',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const darkSheathMat = new THREE.MeshBasicMaterial({
      color: '#07080d',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const core = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, length, 14), coreMat);
    core.rotation.x = Math.PI / 2;
    core.position.z = length * 0.5;

    const goldMid = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius * 1.05, length, 16, 1, true), goldMat);
    goldMid.rotation.x = Math.PI / 2;
    goldMid.position.z = length * 0.5;

    const darkOuter = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.18, radius * 1.4, length, 16, 1, true), darkSheathMat);
    darkOuter.rotation.x = Math.PI / 2;
    darkOuter.position.z = length * 0.5;

    // Singularity muzzle flash orb
    const muzzle = new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 1.45, 1), goldMat);
    muzzle.position.z = 1.2;

    // Spiraling shockwave rings firing down the barrel
    const barrelRings: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(radius * (1.2 + (i % 2) * 0.35), 0.14, 8, 24),
        i % 2 === 0 ? goldMat : coreMat,
      );
      rMesh.position.z = 2.0 + i * (length / 6);
      group.add(rMesh);
      barrelRings.push(rMesh);
    }

    // Twin helical ribbons wrapping around the beam
    const helixGroup = new THREE.Group();
    for (let h = 0; h < 2; h++) {
      const pts: THREE.Vector3[] = [];
      const steps = 28;
      for (let s = 0; s <= steps; s++) {
        const z = (s / steps) * length;
        const ang = s * 0.65 + h * Math.PI;
        pts.push(new THREE.Vector3(Math.cos(ang) * radius * 1.28, Math.sin(ang) * radius * 1.28, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.15, 6, false), h === 0 ? goldMat : coreMat);
      helixGroup.add(tube);
    }

    group.add(core, goldMid, darkOuter, muzzle, helixGroup);
    this.scene.add(group);

    this.spawnMagicSigil(origin.clone().addScaledVector(direction, 1.5), radius * 2.2, '#f5d061', 0.9, true);
    this.spawnSparkBurst(origin.clone().addScaledVector(direction, 4), 34, '#f5d061', '#ffffff', 16, 3.0, 0.85);

    const duration = 1.15;
    this.effects.push({
      obj: group,
      life: duration,
      maxLife: duration,
      update: (dt, t) => {
        helixGroup.rotation.z += dt * 9.0;
        muzzle.rotation.y += dt * 6.0;
        for (const r of barrelRings) {
          r.position.z = (r.position.z + dt * 36) % length;
          r.scale.setScalar(1 + Math.sin(t * 20) * 0.15);
        }
        const shrink = t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1;
        const pulse = 1 + Math.sin(t * 36) * 0.09;
        group.scale.set(pulse * shrink, pulse * shrink, 1);
        coreMat.opacity = shrink * 0.98;
        goldMat.opacity = shrink * 0.78;
        darkSheathMat.opacity = shrink * 0.65;
      },
    });
  }

  /**
   * Sukuna R (竈「開」) Roaring Flame Pillar Tornado Explosion
   */
  public spawnFlamePillar(pos: THREE.Vector3, radius: number): void {
    this.spawnExplosion(pos, '#f97316', radius, 0.85);
    this.spawnSparkBurst(pos.clone().add(new THREE.Vector3(0, 2, 0)), 32, '#fb923c', '#fef08a', 15, 11, 0.95);
    this.spawnDebrisBurst(pos, 14, '#1c1917', '#f97316', 14, 1.1);

    const g = new THREE.Group();
    g.position.copy(pos);
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#ea580c',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const colOuter = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.75, radius * 0.95, 28, 18, 1, true), outerMat);
    colOuter.position.y = 14;
    const colCore = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.35, radius * 0.55, 32, 14, 1, true), coreMat);
    colCore.position.y = 16;
    g.add(colOuter, colCore);

    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * (0.85 + i * 0.12), 0.25, 8, 24), outerMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 2 + i * 5.5;
      g.add(ring);
    }

    this.scene.add(g);
    this.effects.push({
      obj: g,
      life: 1.05,
      maxLife: 1.05,
      update: (dt, t) => {
        g.rotation.y += dt * 4.5;
        const grow = t < 0.2 ? t / 0.2 : 1;
        const fade = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
        g.scale.set(grow * (1 + t * 0.25), grow, grow * (1 + t * 0.25));
        outerMat.opacity = fade * 0.72;
        coreMat.opacity = fade * 0.88;
      },
    });
  }

  /**
   * Gojo R (虚式「茈」) Traveling Void Sphere + Twin Blue/Red Helix Aura + Shockwave Rings
   */
  public spawnHollowPurpleCannon(origin: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number): void {
    this.spawnBeam(origin, dir, length, radius * 0.88, '#f3e8ff', '#7e22ce', 0.95);
    this.spawnSparkBurst(origin.clone().addScaledVector(dir, 3), 30, '#c084fc', '#ffffff', 15, 2.5, 0.85);

    const sphereGroup = new THREE.Group();
    sphereGroup.position.copy(origin);
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius * 1.15, 2),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    );
    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius * 1.55, 2),
      new THREE.MeshBasicMaterial({
        color: '#9333ea',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const blueRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.85, 0.14, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.9 }),
    );
    const redRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.85, 0.14, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#ef4444', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.9 }),
    );
    redRing.rotation.x = Math.PI / 2;
    sphereGroup.add(core, shell, blueRing, redRing);
    this.scene.add(sphereGroup);

    const dur = 0.85;
    this.effects.push({
      obj: sphereGroup,
      life: dur,
      maxLife: dur,
      update: (dt, t) => {
        sphereGroup.position.copy(origin).addScaledVector(dir, length * t);
        blueRing.rotation.y += dt * 10;
        redRing.rotation.z += dt * 10;
        sphereGroup.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.35);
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
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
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
        outerMat.opacity = (1 - t) * 0.92;
        innerMat.opacity = (1 - t) * 0.85;
      },
    });
  }

  /**
   * Irena Great Hammer (創壊・大槌) Overhead Vertical Smash Arc + Localized Front Impact Shockwave
   */
  public spawnHammerSlamVfx(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    colorHex: string,
    scale = 1.0,
    grounded = true,
  ): void {
    const yaw = Math.atan2(forward.x, forward.z);
    // Vertical overhead crescent directly ahead in the weapon's swing plane
    this.spawnSlashArc(origin, yaw, colorHex, 2.35 * scale, 0.95 * scale, Math.PI / 2);

    const impactPos = origin
      .clone()
      .addScaledVector(forward, 2.25 * scale)
      .add(new THREE.Vector3(0, grounded ? 0.14 : 0.95, 0));

    this.spawnShockwave(impactPos, colorHex, 0.35, 3.2 * scale, 0.34, !grounded);
    this.spawnShockwave(impactPos.clone().add(new THREE.Vector3(0, 0.12, 0)), '#ffffff', 0.25, 2.2 * scale, 0.26, !grounded);
    this.spawnSparkBurst(impactPos.clone().add(new THREE.Vector3(0, 0.45, 0)), 14, colorHex, '#ffffff', 10, 4.2, 0.42);
  }

  /**
   * Irena Spear (創壊・槍) Forward Piercing Lance + Twin Mach Rings straight from the spear tip
   */
  public spawnSpearThrustVfx(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    colorHex: string,
    length = 4.6,
  ): void {
    const start = origin
      .clone()
      .add(new THREE.Vector3(0, 1.25, 0))
      .addScaledVector(forward, 0.75);

    const group = new THREE.Group();
    group.position.copy(start);
    group.lookAt(start.clone().add(forward));

    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.24, length, 8), coreMat);
    needle.rotation.x = Math.PI / 2;
    needle.position.z = length * 0.5;

    const sheath = new THREE.Mesh(new THREE.ConeGeometry(0.55, length * 0.92, 10, 1, true), outerMat);
    sheath.rotation.x = Math.PI / 2;
    sheath.position.z = length * 0.46;

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.055, 6, 20), outerMat);
    ring1.position.z = length * 0.25;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 6, 20), coreMat);
    ring2.position.z = length * 0.58;

    group.add(needle, sheath, ring1, ring2);
    this.scene.add(group);

    const tipPos = start.clone().addScaledVector(forward, length * 0.85);
    this.spawnSparkBurst(tipPos, 12, colorHex, '#ffffff', 9, 1.8, 0.36);

    this.effects.push({
      obj: group,
      life: 0.24,
      maxLife: 0.24,
      update: (_dt, t) => {
        ring1.scale.setScalar(1 + t * 1.1);
        ring2.scale.setScalar(1 + t * 1.35);
        needle.scale.set(1 - t * 0.35, 1 - t * 0.35, 1 + t * 0.2);
        coreMat.opacity = (1 - t) * 0.96;
        outerMat.opacity = (1 - t) * 0.78;
      },
    });
  }

  /**
   * Irena Chaos Mode Transformation Buildup Pulse (runs periodically across the ~3.2s sequence)
   */
  public spawnChaosTransformPulse(pos: THREE.Vector3, progress: number): void {
    const center = pos.clone().add(new THREE.Vector3(0, 1.4, 0));
    const sigilRadius = 2.4 + progress * 4.2;

    // Ground & mid-air rotating golden/white kintsugi sigils
    this.spawnMagicSigil(
      pos.clone().add(new THREE.Vector3(0, 0.1 + progress * 0.5, 0)),
      sigilRadius,
      progress > 0.5 ? '#f5d061' : '#f8fafc',
      0.85,
      false,
    );

    // Converging star glints pulled inward toward Irena's core
    const group = new THREE.Group();
    group.position.copy(center);
    const items: { sp: THREE.Sprite; startOffset: THREE.Vector3; mat: THREE.SpriteMaterial; baseScale: number }[] = [];
    const count = 10 + Math.floor(progress * 8);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 3.2 + Math.random() * 4.5;
      const yOff = (Math.random() - 0.35) * 4.2;
      const col = i % 3 === 0 ? '#f5d061' : i % 3 === 1 ? '#ffffff' : '#94a3b8';
      const mat = new THREE.SpriteMaterial({
        map: this.starTex,
        color: col,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      const baseScale = 0.45 + Math.random() * 0.55;
      const startOffset = new THREE.Vector3(Math.cos(ang) * dist, yOff, Math.sin(ang) * dist);
      sp.position.copy(startOffset);
      sp.scale.setScalar(baseScale);
      group.add(sp);
      items.push({ sp, startOffset, mat, baseScale });
    }
    this.scene.add(group);
    this.effects.push({
      obj: group,
      life: 0.55,
      maxLife: 0.55,
      update: (_dt, t) => {
        const ease = t * t;
        for (const it of items) {
          const rot = t * 2.4;
          const x = it.startOffset.x * Math.cos(rot) - it.startOffset.z * Math.sin(rot);
          const z = it.startOffset.x * Math.sin(rot) + it.startOffset.z * Math.cos(rot);
          it.sp.position.set(x * (1 - ease), it.startOffset.y * (1 - ease), z * (1 - ease));
          it.sp.scale.setScalar(it.baseScale * (1 - t * 0.4));
          it.mat.opacity = Math.sin(t * Math.PI) * 0.95;
        }
      },
    });

    // Twin rising white/obsidian vortex rings around her body
    const ringColor = progress > 0.65 ? '#f5d061' : progress > 0.3 ? '#ffffff' : '#18181b';
    this.spawnShockwave(
      pos.clone().add(new THREE.Vector3(0, 0.35 + progress * 1.8, 0)),
      ringColor,
      0.5,
      3.5 + progress * 4.5,
      0.48,
      progress > 0.45,
    );

    if (progress > 0.45) {
      const crackOffset = new THREE.Vector3(
        (Math.random() - 0.5) * 3.2,
        1.0 + Math.random() * 2.2,
        (Math.random() - 0.5) * 3.2,
      );
      this.spawnSpatialCrack(pos.clone().add(crackOffset), 1.1 + progress * 1.4, '#f5d061');
    }
  }

  /**
   * Irena Chaos Mode Transformation Climax Burst (liberation explosion + sky light pillar)
   */
  public spawnChaosTransformFinish(pos: THREE.Vector3): void {
    const center = pos.clone().add(new THREE.Vector3(0, 1.8, 0));
    this.spawnSpatialCrack(center, 4.4, '#f5d061');
    this.spawnShockwave(pos.clone().add(new THREE.Vector3(0, 0.2, 0)), '#f8fafc', 0.8, 22, 0.82, false);
    this.spawnShockwave(center, '#f5d061', 0.6, 17, 0.72, true);
    this.spawnShockwave(center, '#090b10', 0.5, 14, 0.62, true);
    this.spawnMagicSigil(pos.clone().add(new THREE.Vector3(0, 0.15, 0)), 11.5, '#f5d061', 1.25, false);
    this.spawnSparkBurst(center, 38, '#f5d061', '#ffffff', 18, 6.5, 1.05);

    // Towering gold-white chaos liberation light column
    const colGroup = new THREE.Group();
    colGroup.position.copy(pos);
    const whiteMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const goldMat = new THREE.MeshBasicMaterial({
      color: '#f5d061',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerCol = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 42, 16, 1, true), whiteMat);
    innerCol.position.y = 21;
    const outerCol = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.8, 38, 18, 1, true), goldMat);
    outerCol.position.y = 19;
    colGroup.add(innerCol, outerCol);
    this.scene.add(colGroup);

    this.effects.push({
      obj: colGroup,
      life: 1.05,
      maxLife: 1.05,
      update: (dt, t) => {
        colGroup.rotation.y += dt * 3.5;
        const spread = 1 + t * 1.1;
        colGroup.scale.set(spread, 1, spread);
        whiteMat.opacity = (1 - t) * 0.75;
        goldMat.opacity = (1 - t) * 0.55;
      },
    });
  }

  /**
   * Drifting Asymmetry Feathers trailing behind Irena during Chaos Mode (Pure White from Left, Pitch Black + Gold from Right)
   */
  public spawnChaosFeatherTrail(playerPos: THREE.Vector3, yaw: number): void {
    const group = new THREE.Group();
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const backX = -Math.sin(yaw);
    const backZ = -Math.cos(yaw);

    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.14, 0.08, 0.42, 0.0);
    shape.quadraticCurveTo(0.14, -0.08, 0, 0);
    const featherGeo = new THREE.ShapeGeometry(shape, 5);

    const items: {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      vel: THREE.Vector3;
      rotSpd: THREE.Vector3;
      phase: number;
    }[] = [];

    for (const side of [-1, 1] as const) {
      const isWhite = side === -1;
      const mat = new THREE.MeshBasicMaterial({
        color: isWhite ? '#ffffff' : '#090b10',
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(featherGeo, mat);
      const lateral = side * (0.85 + Math.random() * 1.25);
      mesh.position.set(
        playerPos.x + rightX * lateral + backX * (0.45 + Math.random() * 0.55),
        playerPos.y + 1.1 + Math.random() * 1.35,
        playerPos.z + rightZ * lateral + backZ * (0.45 + Math.random() * 0.55),
      );
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      mesh.scale.setScalar(0.85 + Math.random() * 0.55);

      if (!isWhite) {
        // Golden kintsugi rim highlight on drifting black feathers
        const rim = new THREE.Mesh(
          featherGeo,
          new THREE.MeshBasicMaterial({
            color: '#f5d061',
            wireframe: true,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          }),
        );
        rim.scale.setScalar(1.06);
        mesh.add(rim);
      }

      group.add(mesh);
      items.push({
        mesh,
        mat,
        vel: new THREE.Vector3(
          backX * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.9,
          -0.35 + Math.random() * 0.65,
          backZ * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.9,
        ),
        rotSpd: new THREE.Vector3(
          (Math.random() - 0.5) * 3.5,
          (Math.random() - 0.5) * 4.2,
          (Math.random() - 0.5) * 3.5,
        ),
        phase: Math.random() * 10,
      });
    }

    this.scene.add(group);
    const dur = 1.15;
    this.effects.push({
      obj: group,
      life: dur,
      maxLife: dur,
      update: (dt, t) => {
        for (const it of items) {
          it.mesh.position.addScaledVector(it.vel, dt);
          it.mesh.position.x += Math.sin(t * 7 + it.phase) * 0.55 * dt;
          it.mesh.rotation.x += it.rotSpd.x * dt;
          it.mesh.rotation.y += it.rotSpd.y * dt;
          it.mesh.rotation.z += it.rotSpd.z * dt;
          it.mat.opacity = (1 - t) * 0.92;
        }
      },
    });
  }

  public spawnBlackFlash(pos: THREE.Vector3): void {
    const group = new THREE.Group();
    group.position.copy(pos);

    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.95, 1),
      new THREE.MeshBasicMaterial({ color: '#050507', transparent: true, opacity: 0.96 }),
    );
    const rim = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.32, 1),
      new THREE.MeshBasicMaterial({ color: '#dc2626', wireframe: true, transparent: true, opacity: 0.98 }),
    );
    group.add(core, rim);

    for (let i = 0; i < 14; i++) {
      const pts: THREE.Vector3[] = [new THREE.Vector3(0, 0, 0)];
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      for (let s = 1; s <= 4; s++) {
        pts.push(
          dir
            .clone()
            .multiplyScalar(s * 1.35)
            .add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8)),
        );
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: i % 2 === 0 ? '#ef4444' : '#09090b',
        transparent: true,
        opacity: 1,
      });
      group.add(new THREE.Line(lineGeo, lineMat));
    }

    this.scene.add(group);
    this.spawnShockwave(pos, '#ef4444', 0.6, 6.2, 0.45, true);
    this.spawnShockwave(pos, '#09090b', 0.5, 4.8, 0.38, false);
    this.spawnSparkBurst(pos, 24, '#ef4444', '#ffffff', 15, 3.5, 0.52);

    this.effects.push({
      obj: group,
      life: 0.48,
      maxLife: 0.48,
      update: (_dt, t) => {
        group.scale.setScalar(1 + t * 1.55);
        group.rotation.y += 0.25;
        group.traverse((child) => {
          if ((child as THREE.Mesh).material) {
            const m = (child as THREE.Mesh).material as THREE.Material & { opacity?: number };
            if (typeof m.opacity === 'number') m.opacity = 1 - t;
          }
        });
      },
    });
  }

  public spawnSpatialCrack(pos: THREE.Vector3, scale = 1.6, colorHex = '#f5d061'): void {
    const group = new THREE.Group();
    group.position.copy(pos);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const darkMat = new THREE.MeshBasicMaterial({
      color: '#090b10',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < 12; i++) {
      const shard = new THREE.Mesh(
        new THREE.ConeGeometry(0.15 * scale, 1.55 * scale, 3),
        i % 3 === 0 ? darkMat : mat,
      );
      const a = (i / 12) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 0.52 * scale, Math.sin(a) * 0.52 * scale, (Math.random() - 0.5) * 0.45);
      shard.rotation.z = a - Math.PI / 2;
      group.add(shard);
    }
    this.scene.add(group);
    this.spawnShockwave(pos, colorHex, 0.45 * scale, 4.2 * scale, 0.38, true);
    this.spawnSparkBurst(pos, 14, colorHex, '#ffffff', 10, 2.5, 0.48);

    this.effects.push({
      obj: group,
      life: 0.52,
      maxLife: 0.52,
      update: (_dt, t) => {
        group.scale.setScalar(1 + t * 0.85);
        mat.opacity = (1 - t) * 0.96;
        darkMat.opacity = (1 - t) * 0.88;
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
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), mat);
    sphere.position.copy(pos);
    this.scene.add(sphere);
    this.spawnShockwave(pos, colorHex, 0.5, radius * 1.4, duration, false);
    this.spawnShockwave(pos, '#ffffff', 0.3, radius * 0.95, duration * 0.78, true);

    this.effects.push({
      obj: sphere,
      life: duration,
      maxLife: duration,
      update: (_dt, t) => {
        const s = THREE.MathUtils.lerp(0.6, radius, Math.pow(t, 0.55));
        sphere.scale.setScalar(s);
        mat.opacity = (1 - t) * 0.82;
      },
    });
  }

  /**
   * Irena's Chaos Mode R: Chaos Eater (混沌喰い) — Polyhedral Obsidian Black Dragon with Kintsugi Gold Cracks
   */
  public spawnChaosEaterDragon(origin: THREE.Vector3): void {
    const dragon = new THREE.Group();
    dragon.position.set(origin.x, origin.y - 6.5, origin.z);

    const obsidianMat = new THREE.MeshStandardMaterial({
      color: '#0a0b10',
      roughness: 0.25,
      metalness: 0.85,
      flatShading: true,
    });
    const goldCrackMat = new THREE.MeshBasicMaterial({
      color: '#f5d061',
      wireframe: true,
      transparent: true,
      opacity: 0.95,
    });
    const mawGlowMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.92,
    });

    for (let i = 0; i < 8; i++) {
      const segRadius = 2.2 - i * 0.14;
      const seg = new THREE.Mesh(new THREE.DodecahedronGeometry(segRadius, 0), obsidianMat);
      seg.position.set(Math.sin(i * 0.65) * 1.25, i * 1.95, Math.cos(i * 0.65) * 1.25);
      const wire = new THREE.Mesh(new THREE.DodecahedronGeometry(segRadius * 1.05, 0), goldCrackMat);
      seg.add(wire);
      dragon.add(seg);
    }

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 16.0, 0);
    const upperJaw = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.8, 5), obsidianMat);
    upperJaw.position.set(0, 1.8, -0.95);
    upperJaw.rotation.x = -0.35;
    const upperWire = new THREE.Mesh(new THREE.ConeGeometry(2.5, 4.9, 5), goldCrackMat);
    upperJaw.add(upperWire);

    const lowerJaw = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.2, 5), obsidianMat);
    lowerJaw.position.set(0, 1.5, 1.15);
    lowerJaw.rotation.x = 0.42;

    const mawCore = new THREE.Mesh(new THREE.OctahedronGeometry(1.55, 0), mawGlowMat);
    mawCore.position.set(0, 1.4, 0.1);

    for (const sx of [-1.5, 1.5]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.34, 3.4, 4), obsidianMat);
      horn.position.set(sx, 0.6, -1.5);
      horn.rotation.z = sx > 0 ? -0.55 : 0.55;
      headGroup.add(horn);
    }

    headGroup.add(upperJaw, lowerJaw, mawCore);
    dragon.add(headGroup);
    this.scene.add(dragon);

    this.spawnMagicSigil(origin, 7.5, '#f5d061', 1.1, false);
    this.spawnShockwave(origin, '#f5d061', 1.2, 15.5, 0.85, false);
    this.spawnSpatialCrack(origin.clone().add(new THREE.Vector3(0, 2.5, 0)), 3.6, '#f5d061');
    this.spawnSparkBurst(origin.clone().add(new THREE.Vector3(0, 2.0, 0)), 32, '#f5d061', '#ffffff', 14, 9.0, 0.9);

    this.effects.push({
      obj: dragon,
      life: 1.55,
      maxLife: 1.55,
      update: (dt, t) => {
        dragon.position.y += dt * (t < 0.45 ? 16.5 : 4.2);
        dragon.rotation.y += dt * 1.5;
        if (t > 0.68) {
          const fade = 1 - (t - 0.68) / 0.32;
          dragon.scale.setScalar(Math.max(0.05, fade));
          goldCrackMat.opacity = fade;
          mawGlowMat.opacity = fade;
        }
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

  public spawnCreatedSword(
    pos: THREE.Vector3,
    yaw: number,
    mode: 'orbit' | 'planted' = 'planted',
  ): CreatedObjectEntity {
    const g = new THREE.Group();
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 2.1, 0.06),
      new THREE.MeshStandardMaterial({ color: '#11131a', metalness: 0.85, roughness: 0.2 }),
    );
    const goldEdge = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 2.05, 0.08),
      new THREE.MeshStandardMaterial({
        color: '#f5d061',
        emissive: '#d4af37',
        emissiveIntensity: 0.95,
      }),
    );
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 6),
      new THREE.MeshBasicMaterial({ color: '#f5d061', side: THREE.DoubleSide, transparent: true, opacity: 0.82 }),
    );
    halo.position.y = -0.8;
    g.add(blade, goldEdge, halo);
    g.position.copy(pos);
    g.rotation.set(0.18, yaw, (Math.random() - 0.5) * 0.25);
    this.scene.add(g);

    const ent: CreatedObjectEntity = {
      id: this.nextId++,
      kind: 'sword',
      mode,
      mesh: g,
      position: g.position,
      life: 35,
    };
    this.createdObjects.push(ent);
    this.trimCreatedObjects();
    return ent;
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

  public spawnBlinkAfterimage(origin: THREE.Vector3, dest: THREE.Vector3, isChaos: boolean): void {
    const primary = isChaos ? '#f8fafc' : '#f5d061';
    const secondary = isChaos ? '#f5d061' : '#d4af37';

    // Luminous crystal silhouette ghost at origin
    const ghost = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({
      color: primary,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const torso = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), coreMat);
    torso.scale.set(0.75, 1.85, 0.55);
    torso.position.y = 1.2;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.05, 6),
      new THREE.MeshBasicMaterial({
        color: secondary,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ring.position.y = 1.25;
    ghost.add(torso, ring);
    ghost.position.copy(origin);
    this.scene.add(ghost);

    this.effects.push({
      obj: ghost,
      life: 0.34,
      maxLife: 0.34,
      update: (_dt, t) => {
        coreMat.opacity = (1 - t) * 0.72;
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
        ring.scale.setScalar(1 + t * 1.4);
        ghost.position.y += 0.015;
      },
    });

    const delta = dest.clone().sub(origin);
    const dist = delta.length();
    if (dist > 0.4) {
      this.spawnBeam(
        origin.clone().add(new THREE.Vector3(0, 1.2, 0)),
        delta.normalize(),
        Math.min(18, dist + 2.5),
        0.26,
        primary,
        secondary,
        0.24,
      );
    }
    this.spawnSpatialCrack(origin.clone().add(new THREE.Vector3(0, 1.2, 0)), 1.35, primary);
    this.spawnSparkBurst(origin.clone().add(new THREE.Vector3(0, 1.2, 0)), 14, primary, '#ffffff', 10, 1.2, 0.34);
  }

  public spawnWeaponMorphVfx(pos: THREE.Vector3, colorHex: string): void {
    const center = pos.clone().add(new THREE.Vector3(0, 1.35, 0));
    this.spawnShockwave(center, colorHex, 0.35, 2.2, 0.22, true);
    this.spawnSparkBurst(center, 12, colorHex, '#ffffff', 8, 1.5, 0.28);
  }

  public spawnChainResonanceArc(from: THREE.Vector3, to: THREE.Vector3, colorHex = '#f5d061'): void {
    const pts: THREE.Vector3[] = [];
    const segs = 7;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const p = new THREE.Vector3().lerpVectors(from, to, f);
      if (i > 0 && i < segs) {
        p.x += (Math.random() - 0.5) * 1.15;
        p.y += (Math.random() - 0.5) * 1.15 + 0.6;
        p.z += (Math.random() - 0.5) * 1.15;
      } else {
        p.y += 0.9;
      }
      pts.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.effects.push({
      obj: line,
      life: 0.36,
      maxLife: 0.36,
      update: (_dt, t) => {
        mat.opacity = 1 - t;
      },
    });
  }

  public spawnDiveSmashVfx(pos: THREE.Vector3, colorHex = '#f5d061'): void {
    this.spawnCraterSlam(pos, colorHex, '#ffffff', 9.2);
    this.spawnSpatialCrack(pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 3.2, colorHex);
    this.spawnMagicSigil(pos.clone().add(new THREE.Vector3(0, 0.12, 0)), 7.2, colorHex, 0.65, false);
    this.spawnBeam(pos.clone(), new THREE.Vector3(0, 1, 0), 16, 1.35, '#ffffff', colorHex, 0.35);
    this.spawnDebrisBurst(pos, 18, '#11131a', colorHex, 15, 0.95);
  }

  /**
   * Irena E (創造：黒碑) Dramatic Eruption / Sky-Drop Monolith with golden kintsugi sigils, cracks, and debris
   */
  public spawnCreatedMonolith(pos: THREE.Vector3, groundedPlatform: boolean, skyDrop = false): CreatedObjectEntity {
    const g = new THREE.Group();
    const w = groundedPlatform ? 3.4 : 3.2;
    const h = groundedPlatform ? 4.8 : 4.6;
    const d = groundedPlatform ? 2.4 : 3.2;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: '#0c0e14',
        roughness: 0.24,
        metalness: 0.78,
      }),
    );
    body.position.y = h * 0.5;

    // Beveled obsidian crown cap + glowing golden kintsugi veins
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.65, 1.35, 4),
      new THREE.MeshStandardMaterial({ color: '#11131a', roughness: 0.2, metalness: 0.85 }),
    );
    cap.rotation.y = Math.PI / 4;
    cap.position.y = h + 0.65;

    const veinMat = new THREE.MeshBasicMaterial({ color: '#f5d061' });
    const vein1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.16, d + 0.1), veinMat);
    vein1.position.y = h * 0.72;
    const vein2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.12, d + 0.1), veinMat);
    vein2.position.y = h * 0.34;
    const verticalVein = new THREE.Mesh(new THREE.BoxGeometry(0.14, h * 0.92, d + 0.12), veinMat);
    verticalVein.position.y = h * 0.5;
    const wireEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.06, h + 0.06, d + 0.06)),
      new THREE.LineBasicMaterial({ color: '#f5d061', transparent: true, opacity: 0.8 }),
    );
    wireEdge.position.y = h * 0.5;

    g.add(body, cap, vein1, vein2, verticalVein, wireEdge);
    g.position.copy(pos);
    this.scene.add(g);

    // Dramatic entrance animation (erupt from below OR slam down from the sky!)
    const startY = skyDrop ? pos.y + 22 : pos.y - h;
    const targetY = pos.y;
    g.position.y = startY;
    const animDur = skyDrop ? 0.24 : 0.26;
    const animMarker = new THREE.Object3D();
    this.effects.push({
      obj: animMarker,
      life: animDur,
      maxLife: animDur,
      update: (_dt, t) => {
        const ease = skyDrop ? t * t : 1 - Math.pow(1 - t, 3);
        g.position.y = THREE.MathUtils.lerp(startY, targetY, ease);
      },
    });

    if (skyDrop) {
      this.spawnMagicSigil(pos.clone().add(new THREE.Vector3(0, 22, 0)), 5.8, '#f5d061', 0.7, false);
      this.spawnBeam(pos.clone().add(new THREE.Vector3(0, 22, 0)), new THREE.Vector3(0, -1, 0), 22, 1.8, '#fef08a', '#d4af37', 0.38);
      this.spawnMagicSigil(pos, 6.2, '#f5d061', 0.9, false);
      this.spawnDebrisBurst(pos, 18, '#11131a', '#f5d061', 15, 1.1);
      this.spawnSparkBurst(pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 28, '#f5d061', '#ffffff', 14, 7.0, 0.72);
    } else {
      this.spawnMagicSigil(pos, 4.4, '#f5d061', 0.8, false);
      this.spawnDebrisBurst(pos, 12, '#141720', '#f5d061', 10, 0.9);
      this.spawnSparkBurst(pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 20, '#f5d061', '#ffffff', 10, 6.5, 0.6);
    }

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
      life: 35,
      aabbId,
    };
    this.createdObjects.push(ent);
    this.trimCreatedObjects();
    return ent;
  }

  public spawnCreatedFeather(pos: THREE.Vector3): CreatedObjectEntity {
    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 1.05, 4),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#f5d061',
        emissiveIntensity: 0.7,
      }),
    );
    mesh.position.copy(pos);
    mesh.rotation.x = Math.PI * 0.5;
    this.scene.add(mesh);

    const ent: CreatedObjectEntity = {
      id: this.nextId++,
      kind: 'feather',
      mode: 'planted',
      mesh,
      position: mesh.position,
      life: 28,
    };
    this.createdObjects.push(ent);
    this.trimCreatedObjects();
    return ent;
  }

  private trimCreatedObjects(): void {
    while (this.createdObjects.length > 24) {
      const oldest = this.createdObjects.shift()!;
      this.disposeCreatedObject(oldest);
    }
  }

  private disposeCreatedObject(obj: CreatedObjectEntity): void {
    removeAndDispose(this.scene, obj.mesh);
    if (obj.aabbId) {
      this.physics.removeBoxById(obj.aabbId);
    }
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
    for (const e of this.effects) removeAndDispose(this.scene, e.obj);
    for (const p of this.projectiles) removeAndDispose(this.scene, p.mesh);
    for (const c of this.createdObjects) this.disposeCreatedObject(c);
    for (const h of this.hazards) {
      removeAndDispose(this.scene, h.mesh);
      if (h.meteorMesh) removeAndDispose(this.scene, h.meteorMesh);
    }
    this.effects = [];
    this.projectiles = [];
    this.createdObjects = [];
    this.hazards = [];
  }

  public dispose(): void {
    this.clearAll();
    this.starTex.dispose();
    this.mistTex.dispose();
  }
}
