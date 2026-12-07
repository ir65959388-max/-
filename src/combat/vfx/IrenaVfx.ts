import * as THREE from 'three';
import type { VfxHostContext } from './VfxTypes';
import { spawnCraterSlam } from './SkillVfx';

/**
 * Irena Chaos E (完全解放・リリース) Convergence Tethers + Multi-layered Gold-Black Spiral Chaos Cannon
 */
export function spawnChaosReleaseBeam(
  ctx: VfxHostContext,
  origin: THREE.Vector3,
  direction: THREE.Vector3,
  length: number,
  radius: number,
  absorbedPositions: THREE.Vector3[],
): void {
  // 1. Visual absorption tethers rushing from consumed objects into Irena's core (capped for clarity & perf)
  const visualTethers = absorbedPositions.slice(0, 6);
  for (const p of visualTethers) {
    const dist = p.distanceTo(origin);
    if (dist > 0.5) {
      const d = origin.clone().sub(p).normalize();
      ctx.spawnBeam(p, d, dist, 0.16, '#ffffff', '#f5d061', 0.24);
    }
    ctx.spawnSparkBurst(p, 5, '#f5d061', '#ffffff', 7, 2.0, 0.32);
  }

  // 2. Crisp Golden-Black Multi-Layered Spiral Beam (semi-transparent so targets remain visible)
  const group = new THREE.Group();
  group.position.copy(origin);
  group.lookAt(origin.clone().add(direction));

  const coreMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const goldMat = new THREE.MeshBasicMaterial({
    color: '#f5d061',
    transparent: true,
    opacity: 0.46,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const darkSheathMat = new THREE.MeshBasicMaterial({
    color: '#07080d',
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const r = radius * 0.78;
  const core = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.42, length, 14), coreMat);
  core.rotation.x = Math.PI / 2;
  core.position.z = length * 0.5;

  const goldMid = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 1.05, length, 16, 1, true), goldMat);
  goldMid.rotation.x = Math.PI / 2;
  goldMid.position.z = length * 0.5;

  const darkOuter = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.4, length, 16, 1, true), darkSheathMat);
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
  ctx.scene.add(group);

  ctx.spawnMagicSigil(origin.clone().addScaledVector(direction, 1.5), radius * 2.2, '#f5d061', 0.9, true);
  ctx.spawnSparkBurst(origin.clone().addScaledVector(direction, 4), 34, '#f5d061', '#ffffff', 16, 3.0, 0.85);

  const duration = 1.15;
  ctx.effects.push({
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
 * Irena Great Hammer (創壊・大槌) Overhead Vertical Smash Arc + Localized Front Impact Shockwave
 */
export function spawnHammerSlamVfx(
  ctx: VfxHostContext,
  origin: THREE.Vector3,
  forward: THREE.Vector3,
  colorHex: string,
  scale = 1.0,
  grounded = true,
): void {
  const yaw = Math.atan2(forward.x, forward.z);
  // Vertical overhead crescent directly ahead in the weapon's swing plane
  ctx.spawnSlashArc(origin, yaw, colorHex, 2.35 * scale, 0.95 * scale, Math.PI / 2);

  const impactPos = origin
    .clone()
    .addScaledVector(forward, 2.25 * scale)
    .add(new THREE.Vector3(0, grounded ? 0.14 : 0.95, 0));

  ctx.spawnShockwave(impactPos, colorHex, 0.35, 3.2 * scale, 0.34, !grounded);
  ctx.spawnShockwave(impactPos.clone().add(new THREE.Vector3(0, 0.12, 0)), '#ffffff', 0.25, 2.2 * scale, 0.26, !grounded);
  ctx.spawnSparkBurst(impactPos.clone().add(new THREE.Vector3(0, 0.45, 0)), 14, colorHex, '#ffffff', 10, 4.2, 0.42);
}

/**
 * Irena Spear (創壊・槍) Forward Piercing Lance + Twin Mach Rings straight from the spear tip
 */
export function spawnSpearThrustVfx(
  ctx: VfxHostContext,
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
  ctx.scene.add(group);

  const tipPos = start.clone().addScaledVector(forward, length * 0.85);
  ctx.spawnSparkBurst(tipPos, 12, colorHex, '#ffffff', 9, 1.8, 0.36);

  ctx.effects.push({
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
export function spawnChaosTransformPulse(ctx: VfxHostContext, pos: THREE.Vector3, progress: number): void {
  const center = pos.clone().add(new THREE.Vector3(0, 1.4, 0));
  const sigilRadius = 2.4 + progress * 4.2;

  // Ground & mid-air rotating golden/white kintsugi sigils
  ctx.spawnMagicSigil(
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
      map: ctx.starTex,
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
  ctx.scene.add(group);
  ctx.effects.push({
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
  ctx.spawnShockwave(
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
    ctx.spawnSpatialCrack(pos.clone().add(crackOffset), 1.1 + progress * 1.4, '#f5d061');
  }
}

/**
 * Irena Chaos Mode Transformation Climax Burst (liberation explosion + sky light pillar)
 */
export function spawnChaosTransformFinish(ctx: VfxHostContext, pos: THREE.Vector3): void {
  const center = pos.clone().add(new THREE.Vector3(0, 1.8, 0));
  ctx.spawnSpatialCrack(center, 4.4, '#f5d061');
  ctx.spawnShockwave(pos.clone().add(new THREE.Vector3(0, 0.2, 0)), '#f8fafc', 0.8, 22, 0.82, false);
  ctx.spawnShockwave(center, '#f5d061', 0.6, 17, 0.72, true);
  ctx.spawnShockwave(center, '#090b10', 0.5, 14, 0.62, true);
  ctx.spawnMagicSigil(pos.clone().add(new THREE.Vector3(0, 0.15, 0)), 11.5, '#f5d061', 1.25, false);
  ctx.spawnSparkBurst(center, 38, '#f5d061', '#ffffff', 18, 6.5, 1.05);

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
  ctx.scene.add(colGroup);

  ctx.effects.push({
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
export function spawnChaosFeatherTrail(ctx: VfxHostContext, playerPos: THREE.Vector3, yaw: number): void {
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

  ctx.scene.add(group);
  const dur = 1.15;
  ctx.effects.push({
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

/**
 * Irena's Chaos Mode R: Chaos Eater (混沌喰い) — Polyhedral Obsidian Black Dragon with Kintsugi Gold Cracks
 */
export function spawnChaosEaterDragon(ctx: VfxHostContext, origin: THREE.Vector3): void {
  const dragon = new THREE.Group();
  dragon.position.set(origin.x, origin.y - 3.6, origin.z);

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#07080d',
    roughness: 0.22,
    metalness: 0.85,
    flatShading: true,
  });
  const scalePlateMat = new THREE.MeshStandardMaterial({
    color: '#111524',
    roughness: 0.3,
    metalness: 0.78,
    flatShading: true,
  });
  const goldRibMat = new THREE.MeshStandardMaterial({
    color: '#f5d061',
    emissive: '#d97706',
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.9,
    transparent: true,
    opacity: 0.96,
  });
  const mawGlowMat = new THREE.MeshBasicMaterial({
    color: '#fde047',
    transparent: true,
    opacity: 0.94,
  });
  const abyssMat = new THREE.MeshBasicMaterial({
    color: '#020306',
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
  });
  const fangMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: '#fef08a',
    emissiveIntensity: 0.25,
    roughness: 0.18,
    metalness: 0.35,
    transparent: true,
    opacity: 0.98,
  });

  const headGroup = new THREE.Group();

  // Abyssal throat disc, double counter-rotating chaos rings & blazing maw core
  const abyssDisc = new THREE.Mesh(new THREE.CircleGeometry(5.8, 24), abyssMat);
  abyssDisc.rotation.x = -Math.PI / 2;
  abyssDisc.position.y = -0.35;
  const throatRingOuter = new THREE.Mesh(new THREE.TorusGeometry(5.9, 0.28, 8, 28), goldRibMat);
  throatRingOuter.rotation.x = Math.PI / 2;
  throatRingOuter.position.y = -0.15;
  const throatRingInner = new THREE.Mesh(new THREE.TorusGeometry(4.1, 0.18, 6, 20), mawGlowMat);
  throatRingInner.rotation.x = Math.PI / 2;
  throatRingInner.position.y = -0.25;
  const mawCore = new THREE.Mesh(new THREE.OctahedronGeometry(2.8, 1), mawGlowMat);
  mawCore.position.set(0, -1.1, 0);
  headGroup.add(abyssDisc, throatRingOuter, throatRingInner, mawCore);

  // Surrounding ring of alternating large/small ground fangs framing the maw
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 5.55;
    const isMajor = i % 2 === 0;
    const ringFang = new THREE.Mesh(
      new THREE.ConeGeometry(isMajor ? 0.42 : 0.28, isMajor ? 2.7 : 1.7, 5),
      fangMat,
    );
    ringFang.position.set(Math.cos(a) * r, isMajor ? 0.95 : 0.55, Math.sin(a) * r);
    ringFang.rotation.z = Math.cos(a) * 0.24;
    ringFang.rotation.x = -Math.sin(a) * 0.24;
    headGroup.add(ringFang);
  }

  // ==================== SCULPTED UPPER JAW & CRANIUM ====================
  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, -0.35, -4.6);

  // Main cranium & layered snout bridge
  const cranium = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.8, 4.4), obsidianMat);
  cranium.position.set(0, 1.9, 0.4);
  const snoutBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.2, 3.2), obsidianMat);
  snoutBase.position.set(0, 5.4, 1.4);
  snoutBase.rotation.x = 0.16;
  const snoutTip = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4.4, 5), scalePlateMat);
  snoutTip.position.set(0, 9.2, 2.3);
  snoutTip.scale.set(1.1, 1.0, 0.68);

  // Raised nasal ridge & golden chaos fissure ribs
  const nasalRidge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 8.2, 1.3), scalePlateMat);
  nasalRidge.position.set(0, 5.4, 0.2);
  nasalRidge.rotation.x = 0.18;
  const nasalGoldSeam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 8.4, 1.42), goldRibMat);
  nasalGoldSeam.position.copy(nasalRidge.position);
  nasalGoldSeam.rotation.copy(nasalRidge.rotation);

  // Cheekbone armor plates, brow ridges & glowing slit eyes
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(2.1, 5.6, 2.4), scalePlateMat);
    cheek.position.set(sx * 3.1, 3.6, 1.1);
    cheek.rotation.z = sx * -0.18;
    cheek.rotation.y = sx * 0.25;
    upperPivot.add(cheek);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 2.4), obsidianMat);
    brow.position.set(sx * 3.2, 2.8, -0.3);
    brow.rotation.z = sx * -0.28;
    upperPivot.add(brow);

    // Slit dragon eye (outer amber glow + sharp inner core)
    const eyeGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), mawGlowMat);
    eyeGlow.position.set(sx * 3.55, 2.55, 0.65);
    eyeGlow.scale.set(0.45, 1.7, 0.7);
    eyeGlow.rotation.z = sx * -0.22;
    upperPivot.add(eyeGlow);

    // Multi-segment curved main horn + secondary side horn
    let prevHornPos = new THREE.Vector3(sx * 2.8, 1.6, -1.2);
    for (let seg = 0; seg < 3; seg++) {
      const segW = 0.72 - seg * 0.18;
      const segH = 3.2 - seg * 0.35;
      const hornSeg = new THREE.Mesh(
        new THREE.ConeGeometry(segW, segH, 5),
        seg === 2 ? goldRibMat : obsidianMat,
      );
      hornSeg.position.set(
        prevHornPos.x + sx * (0.9 + seg * 0.35),
        prevHornPos.y + 1.9 - seg * 0.25,
        prevHornPos.z - 0.9 - seg * 0.45,
      );
      hornSeg.rotation.z = sx * (-0.38 - seg * 0.16);
      hornSeg.rotation.x = -0.35 - seg * 0.14;
      upperPivot.add(hornSeg);
      prevHornPos = hornSeg.position;
    }

    const subHorn = new THREE.Mesh(new THREE.ConeGeometry(0.42, 4.0, 5), scalePlateMat);
    subHorn.position.set(sx * 4.1, 1.3, -0.9);
    subHorn.rotation.z = sx * -0.82;
    subHorn.rotation.x = -0.22;
    upperPivot.add(subHorn);

    // Upper palate golden rib strips
    const palateRib = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.2, 0.28), goldRibMat);
    palateRib.position.set(sx * 1.4, 4.8, 2.8);
    palateRib.rotation.x = 0.12;
    upperPivot.add(palateRib);
  }

  // Two-row upper fangs (large canines + inner fang row)
  for (let i = -3; i <= 3; i++) {
    const isCanine = Math.abs(i) === 2;
    const fang = new THREE.Mesh(
      new THREE.ConeGeometry(isCanine ? 0.48 : 0.32, isCanine ? 2.9 : 1.9, 5),
      fangMat,
    );
    fang.position.set(i * 1.25, isCanine ? 4.4 : 4.8, 3.6 - Math.abs(i) * 0.45);
    fang.rotation.x = Math.PI * 0.88;
    upperPivot.add(fang);
  }

  upperPivot.add(cranium, snoutBase, snoutTip, nasalRidge, nasalGoldSeam);

  // ==================== SCULPTED LOWER JAW ====================
  const lowerPivot = new THREE.Group();
  lowerPivot.position.set(0, -0.35, 4.6);

  const lowerJawBase = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.8, 2.8), obsidianMat);
  lowerJawBase.position.set(0, 2.5, -0.6);
  lowerJawBase.rotation.x = -0.14;
  const lowerJawTip = new THREE.Mesh(new THREE.ConeGeometry(2.5, 4.8, 5), scalePlateMat);
  lowerJawTip.position.set(0, 7.2, -1.8);
  lowerJawTip.scale.set(1.08, 1.0, 0.62);

  // Chin spike & golden keel along underside of lower jaw
  const chinSpike = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.8, 5), scalePlateMat);
  chinSpike.position.set(0, 5.2, -0.3);
  chinSpike.rotation.x = Math.PI * 0.72;
  const lowerGoldKeel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.6, 0.8), goldRibMat);
  lowerGoldKeel.position.set(0, 4.2, -0.1);
  lowerGoldKeel.rotation.x = -0.14;

  for (const sx of [-1, 1]) {
    const jawPlate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.2, 1.9), scalePlateMat);
    jawPlate.position.set(sx * 2.6, 3.4, -1.0);
    jawPlate.rotation.z = sx * 0.16;
    jawPlate.rotation.y = sx * -0.22;
    lowerPivot.add(jawPlate);
  }

  for (let i = -3; i <= 3; i++) {
    const isCanine = Math.abs(i) === 2;
    const fang = new THREE.Mesh(
      new THREE.ConeGeometry(isCanine ? 0.44 : 0.28, isCanine ? 2.6 : 1.75, 5),
      fangMat,
    );
    fang.position.set(i * 1.15, isCanine ? 4.2 : 4.5, -3.2 + Math.abs(i) * 0.4);
    fang.rotation.x = -Math.PI * 0.88;
    lowerPivot.add(fang);
  }

  lowerPivot.add(lowerJawBase, lowerJawTip, chinSpike, lowerGoldKeel);

  // ==================== ARMORED NECK, SCALES & WING FINS ====================
  const neckGroup = new THREE.Group();
  const neckCore = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.1, 8.5, 8), obsidianMat);
  neckCore.position.set(0, -4.6, 0);
  neckGroup.add(neckCore);

  // Layered scale plates & golden rings wrapping the neck
  for (let row = 0; row < 3; row++) {
    const y = -2.0 - row * 2.1;
    const rad = 3.9 + row * 0.45;
    const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.18, 6, 16), goldRibMat);
    neckCollar.rotation.x = Math.PI / 2;
    neckCollar.position.y = y;
    neckGroup.add(neckCollar);

    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2 + row * 0.45;
      const scaleArmor = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.7, 0.55), scalePlateMat);
      scaleArmor.position.set(Math.cos(a) * rad, y - 0.5, Math.sin(a) * rad);
      scaleArmor.rotation.y = -a + Math.PI / 2;
      scaleArmor.rotation.x = 0.22;
      neckGroup.add(scaleArmor);
    }
  }

  // Extended lower serpentine dragon torso & dorsal spines emerging from deep below
  for (let seg = 0; seg < 4; seg++) {
    const segY = -10.5 - seg * 4.2;
    const segRadTop = 4.9 - seg * 0.45;
    const segRadBot = 4.6 - seg * 0.55;
    const offsetX = Math.sin(seg * 0.85) * 1.1;
    const offsetZ = Math.cos(seg * 0.85) * 1.1;
    const bodySeg = new THREE.Mesh(
      new THREE.CylinderGeometry(segRadTop, segRadBot, 4.8, 8),
      seg % 2 === 0 ? obsidianMat : scalePlateMat,
    );
    bodySeg.position.set(offsetX, segY, offsetZ);
    const bodyRing = new THREE.Mesh(new THREE.TorusGeometry(segRadTop + 0.12, 0.16, 6, 14), goldRibMat);
    bodyRing.rotation.x = Math.PI / 2;
    bodyRing.position.set(offsetX, segY + 1.4, offsetZ);
    const dorsalFin = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.0, 4), scalePlateMat);
    dorsalFin.position.set(offsetX, segY, offsetZ - segRadTop - 0.6);
    dorsalFin.rotation.x = -Math.PI * 0.42;
    neckGroup.add(bodySeg, bodyRing, dorsalFin);
  }

  // Flared dragon shoulder wing-fins
  for (const sx of [-1, 1]) {
    const wingSpire = new THREE.Mesh(new THREE.ConeGeometry(1.4, 8.8, 4), scalePlateMat);
    wingSpire.position.set(sx * 4.8, -3.2, 0);
    wingSpire.rotation.z = sx * -1.05;
    wingSpire.scale.set(0.32, 1.0, 1.35);
    const wingTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 7.6, 0.32), goldRibMat);
    wingTrim.position.copy(wingSpire.position);
    wingTrim.rotation.copy(wingSpire.rotation);
    neckGroup.add(wingSpire, wingTrim);
  }

  // Start jaws wide open (~1.05 rad)
  upperPivot.rotation.x = -1.02;
  lowerPivot.rotation.x = 1.02;

  headGroup.add(upperPivot, lowerPivot, neckGroup);
  dragon.add(headGroup);
  ctx.scene.add(dragon);

  ctx.spawnMagicSigil(origin, 12.5, '#f5d061', 1.45, false);
  ctx.spawnShockwave(origin, '#f5d061', 1.8, 21.0, 0.95, false);
  ctx.spawnSpatialCrack(origin.clone().add(new THREE.Vector3(0, 1.2, 0)), 5.2, '#f5d061');
  ctx.spawnSparkBurst(origin.clone().add(new THREE.Vector3(0, 1.0, 0)), 40, '#f5d061', '#ffffff', 16, 11.0, 0.95);

  let chompTriggered = false;

  // 1.85s total (~0.5s shorter open-jaw hold than 2.35s)
  ctx.effects.push({
    obj: dragon,
    life: 1.85,
    maxLife: 1.85,
    update: (dt, t) => {
      if (t < 0.24) {
        const p = t / 0.24;
        dragon.position.y = THREE.MathUtils.lerp(origin.y - 4.2, origin.y + 0.35, p);
        const open = THREE.MathUtils.lerp(0.95, 1.12, p);
        upperPivot.rotation.x = -open;
        lowerPivot.rotation.x = open;
        dragon.rotation.y += dt * 0.65;
      } else if (t < 0.48) {
        const holdP = (t - 0.24) / 0.24;
        dragon.position.y = origin.y + 0.35 + Math.sin(holdP * Math.PI * 2) * 0.28;
        const pulseOpen = 1.12 + Math.sin(holdP * Math.PI * 2) * 0.05;
        upperPivot.rotation.x = -pulseOpen;
        lowerPivot.rotation.x = pulseOpen;
        throatRingOuter.rotation.z += dt * 2.4;
        throatRingInner.rotation.z -= dt * 3.6;
        mawCore.scale.setScalar(1.0 + Math.sin(holdP * Math.PI * 3) * 0.18);
        dragon.rotation.y += dt * 0.5;
      } else if (t < 0.68) {
        const snapP = (t - 0.48) / 0.2;
        dragon.position.y = THREE.MathUtils.lerp(origin.y + 0.35, origin.y + 11.5, snapP);
        const shut = THREE.MathUtils.lerp(1.12, 0.04, Math.min(1, snapP * 1.4));
        upperPivot.rotation.x = -shut;
        lowerPivot.rotation.x = shut;
        dragon.rotation.y += dt * 0.55;
        if (!chompTriggered && snapP >= 0.32) {
          chompTriggered = true;
          ctx.spawnShockwave(dragon.position.clone(), '#fde047', 1.6, 20.0, 0.65, true);
          ctx.spawnSparkBurst(dragon.position.clone(), 34, '#fde047', '#ffffff', 20, 10.5, 0.75);
        }
      } else {
        const soarP = (t - 0.68) / 0.32;
        dragon.position.y += dt * 34.0;
        dragon.rotation.y += dt * 0.9;
        const fade = Math.max(0, 1 - soarP);
        dragon.scale.setScalar(Math.max(0.08, fade));
        goldRibMat.opacity = fade * 0.96;
        mawGlowMat.opacity = fade * 0.94;
        fangMat.opacity = fade * 0.98;
        abyssMat.opacity = fade * 0.96;
      }
    },
  });
}

export function spawnBlinkAfterimage(ctx: VfxHostContext, origin: THREE.Vector3, dest: THREE.Vector3, isChaos: boolean): void {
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
  ctx.scene.add(ghost);

  ctx.effects.push({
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
    ctx.spawnBeam(
      origin.clone().add(new THREE.Vector3(0, 1.2, 0)),
      delta.normalize(),
      Math.min(18, dist + 2.5),
      0.26,
      primary,
      secondary,
      0.24,
    );
  }
  ctx.spawnSpatialCrack(origin.clone().add(new THREE.Vector3(0, 1.2, 0)), 1.35, primary);
  ctx.spawnSparkBurst(origin.clone().add(new THREE.Vector3(0, 1.2, 0)), 14, primary, '#ffffff', 10, 1.2, 0.34);
}

export function spawnWeaponMorphVfx(ctx: VfxHostContext, pos: THREE.Vector3, colorHex: string): void {
  const center = pos.clone().add(new THREE.Vector3(0, 1.35, 0));
  ctx.spawnShockwave(center, colorHex, 0.35, 2.2, 0.22, true);
  ctx.spawnSparkBurst(center, 12, colorHex, '#ffffff', 8, 1.5, 0.28);
}

export function spawnChainResonanceArc(ctx: VfxHostContext, from: THREE.Vector3, to: THREE.Vector3, colorHex = '#f5d061'): void {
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
  ctx.scene.add(line);
  ctx.effects.push({
    obj: line,
    life: 0.36,
    maxLife: 0.36,
    update: (_dt, t) => {
      mat.opacity = 1 - t;
    },
  });
}

export function spawnDiveSmashVfx(ctx: VfxHostContext, pos: THREE.Vector3, colorHex = '#f5d061'): void {
  spawnCraterSlam(ctx, pos, colorHex, '#ffffff', 9.2);
  ctx.spawnSpatialCrack(pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 3.2, colorHex);
  ctx.spawnMagicSigil(pos.clone().add(new THREE.Vector3(0, 0.12, 0)), 7.2, colorHex, 0.65, false);
  ctx.spawnBeam(pos.clone(), new THREE.Vector3(0, 1, 0), 16, 1.35, '#ffffff', colorHex, 0.35);
  ctx.spawnDebrisBurst(pos, 18, '#11131a', colorHex, 15, 0.95);
}

/** 生成された剣のメッシュを構築してシーンへ追加する（登録は VfxSystem 側） */
export function buildCreatedSwordMesh(ctx: VfxHostContext, pos: THREE.Vector3, yaw: number): THREE.Group {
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
    ctx.scene.add(g);
  return g;
}

export interface CreatedMonolithBuild {
  mesh: THREE.Group;
  width: number;
  height: number;
  depth: number;
}

/** モノリスのメッシュ・出現演出を構築する（物理AABB登録と createdObjects 登録は VfxSystem 側） */
export function buildCreatedMonolith(
  ctx: VfxHostContext,
  pos: THREE.Vector3,
  groundedPlatform: boolean,
  skyDrop = false,
): CreatedMonolithBuild {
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
    ctx.scene.add(g);
  
    // Dramatic entrance animation (erupt from below OR slam down from the sky!)
    const startY = skyDrop ? pos.y + 22 : pos.y - h;
    const targetY = pos.y;
    g.position.y = startY;
    const animDur = skyDrop ? 0.24 : 0.26;
    const animMarker = new THREE.Object3D();
    ctx.effects.push({
      obj: animMarker,
      life: animDur,
      maxLife: animDur,
      update: (_dt, t) => {
        const ease = skyDrop ? t * t : 1 - Math.pow(1 - t, 3);
        g.position.y = THREE.MathUtils.lerp(startY, targetY, ease);
      },
    });
  
    if (skyDrop) {
      ctx.spawnMagicSigil(pos.clone().add(new THREE.Vector3(0, 22, 0)), 5.8, '#f5d061', 0.7, false);
      ctx.spawnBeam(pos.clone().add(new THREE.Vector3(0, 22, 0)), new THREE.Vector3(0, -1, 0), 22, 1.8, '#fef08a', '#d4af37', 0.38);
      ctx.spawnMagicSigil(pos, 6.2, '#f5d061', 0.9, false);
      ctx.spawnDebrisBurst(pos, 18, '#11131a', '#f5d061', 15, 1.1);
      ctx.spawnSparkBurst(pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 28, '#f5d061', '#ffffff', 14, 7.0, 0.72);
    } else {
      ctx.spawnMagicSigil(pos, 4.4, '#f5d061', 0.8, false);
      ctx.spawnDebrisBurst(pos, 12, '#141720', '#f5d061', 10, 0.9);
      ctx.spawnSparkBurst(pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 20, '#f5d061', '#ffffff', 10, 6.5, 0.6);
    }
  return { mesh: g, width: w, height: h, depth: d };
}

/** 生成された羽根のメッシュを構築してシーンへ追加する（登録は VfxSystem 側） */
export function buildCreatedFeatherMesh(ctx: VfxHostContext, pos: THREE.Vector3): THREE.Mesh {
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
    ctx.scene.add(mesh);
  return mesh;
}
