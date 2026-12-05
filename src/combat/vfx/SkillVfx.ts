import * as THREE from 'three';
import type { VfxHostContext } from './VfxTypes';

/**
 * Reverse Cursed Technique (反転術式): Rising glowing white/ice-cyan steam wisps + twinkling 4-point star sparkles
 * enveloping the sorcerer's entire body (authentic anime & Minecraft Jujutsu Craft RCT visual).
 */
export function spawnRctBodySparkles(ctx: VfxHostContext, playerPos: THREE.Vector3, intense = false): void {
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
      map: ctx.starTex,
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
      map: ctx.mistTex,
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

  ctx.scene.add(group);
  const dur = 0.72;
  ctx.effects.push({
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
export function spawnRctPositiveBurst(ctx: VfxHostContext, playerPos: THREE.Vector3): void {
  const center = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
  ctx.spawnShockwave(center, '#ffffff', 0.4, 5.4, 0.48, false);
  ctx.spawnShockwave(center, '#bae6fd', 0.35, 4.6, 0.42, true);
  spawnRctBodySparkles(ctx, playerPos, true);
  ctx.spawnSparkBurst(center, 26, '#ffffff', '#bae6fd', 11, 3.8, 0.72);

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
  ctx.scene.add(col);
  ctx.effects.push({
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
export function spawnCleaveWeb(ctx: VfxHostContext, center: THREE.Vector3, scale = 1.0): void {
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

  ctx.scene.add(group);
  ctx.spawnSparkBurst(group.position, 22, '#ef4444', '#ffffff', 13, 3.0, 0.45);
  ctx.spawnShockwave(center.clone().add(new THREE.Vector3(0, 0.12, 0)), '#dc2626', 0.6, 6.2 * scale, 0.36);

  ctx.effects.push({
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
export function spawnLightningStrike(ctx: VfxHostContext, targetPos: THREE.Vector3, skyHeight = 24): void {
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

  ctx.scene.add(group);
  ctx.spawnShockwave(targetPos.clone().add(new THREE.Vector3(0, 0.14, 0)), '#fde047', 0.5, 5.2, 0.36);
  ctx.spawnSparkBurst(targetPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 18, '#fde047', '#38bdf8', 11, 5.0, 0.52);

  ctx.effects.push({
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
export function spawnCraterSlam(ctx: VfxHostContext, pos: THREE.Vector3, primaryHex: string, secondaryHex: string, radius: number): void {
  ctx.spawnShockwave(pos.clone().add(new THREE.Vector3(0, 0.12, 0)), primaryHex, 0.6, radius * 1.45, 0.52);
  ctx.spawnShockwave(pos.clone().add(new THREE.Vector3(0, 0.25, 0)), secondaryHex, 0.4, radius * 1.05, 0.42);
  ctx.spawnDebrisBurst(pos, 16, '#2b303a', primaryHex, 13, 1.05);
  ctx.spawnSparkBurst(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 26, primaryHex, secondaryHex, 14, 7.5, 0.65);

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

  ctx.scene.add(group);
  ctx.effects.push({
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
export function spawnSonicThrust(ctx: VfxHostContext, origin: THREE.Vector3, dir: THREE.Vector3, length: number): void {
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

  ctx.scene.add(group);
  const tip = origin.clone().addScaledVector(dir, length * 0.78);
  ctx.spawnSpatialCrack(tip, 2.2, '#c084fc');
  ctx.spawnSparkBurst(tip, 24, '#c084fc', '#ffffff', 13, 3.0, 0.52);

  ctx.effects.push({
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
export function buildReversalRedMesh(ctx: VfxHostContext, ): THREE.Group {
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
 * Sukuna R (竈「開」) Roaring Flame Pillar Tornado Explosion
 */
export function spawnFlamePillar(ctx: VfxHostContext, pos: THREE.Vector3, radius: number): void {
  ctx.spawnExplosion(pos, '#f97316', radius, 0.85);
  ctx.spawnSparkBurst(pos.clone().add(new THREE.Vector3(0, 2, 0)), 32, '#fb923c', '#fef08a', 15, 11, 0.95);
  ctx.spawnDebrisBurst(pos, 14, '#1c1917', '#f97316', 14, 1.1);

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

  ctx.scene.add(g);
  ctx.effects.push({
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
export function spawnHollowPurpleCannon(ctx: VfxHostContext, origin: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number): void {
  ctx.spawnBeam(origin, dir, length, radius * 0.88, '#f3e8ff', '#7e22ce', 0.95);
  ctx.spawnSparkBurst(origin.clone().addScaledVector(dir, 3), 30, '#c084fc', '#ffffff', 15, 2.5, 0.85);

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
  ctx.scene.add(sphereGroup);

  const dur = 0.85;
  ctx.effects.push({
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

export function spawnBlackFlash(ctx: VfxHostContext, pos: THREE.Vector3): void {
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

  ctx.scene.add(group);
  ctx.spawnShockwave(pos, '#ef4444', 0.6, 6.2, 0.45, true);
  ctx.spawnShockwave(pos, '#09090b', 0.5, 4.8, 0.38, false);
  ctx.spawnSparkBurst(pos, 24, '#ef4444', '#ffffff', 15, 3.5, 0.52);

  ctx.effects.push({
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

export function spawnSpatialCrack(ctx: VfxHostContext, pos: THREE.Vector3, scale = 1.6, colorHex = '#f5d061'): void {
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
  ctx.scene.add(group);
  ctx.spawnShockwave(pos, colorHex, 0.45 * scale, 4.2 * scale, 0.38, true);
  ctx.spawnSparkBurst(pos, 14, colorHex, '#ffffff', 10, 2.5, 0.48);

  ctx.effects.push({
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
