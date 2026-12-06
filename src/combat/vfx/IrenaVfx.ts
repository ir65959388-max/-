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
  // 1. Visual absorption tethers rushing from every consumed object into Irena's core!
  for (const p of absorbedPositions) {
    const dist = p.distanceTo(origin);
    if (dist > 0.5) {
      const d = origin.clone().sub(p).normalize();
      ctx.spawnBeam(p, d, dist, 0.22, '#ffffff', '#f5d061', 0.32);
    }
    ctx.spawnSparkBurst(p, 8, '#f5d061', '#ffffff', 8, 2.5, 0.42);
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
  dragon.position.set(origin.x, origin.y - 4.5, origin.z);

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#090a0f',
    roughness: 0.22,
    metalness: 0.86,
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
    opacity: 0.95,
  });
  const fangMat = new THREE.MeshBasicMaterial({
    color: '#f8fafc',
    transparent: true,
    opacity: 0.96,
  });

  // Massive dragon head (oriented upward so the jaws swallow the player from below)
  const headGroup = new THREE.Group();

  // Upper jaw pivot (hinged at back/base, opens toward -Z)
  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, -0.5, -0.8);
  const upperSnout = new THREE.Mesh(new THREE.ConeGeometry(3.4, 7.6, 6), obsidianMat);
  upperSnout.position.set(0, 3.8, 0.2);
  upperSnout.scale.set(1.15, 1.0, 0.72);
  const upperWire = new THREE.Mesh(new THREE.ConeGeometry(3.52, 7.75, 6), goldCrackMat);
  upperSnout.add(upperWire);
  upperPivot.add(upperSnout);

  // Upper fangs & glowing dragon eyes + massive horns
  for (let i = -2; i <= 2; i++) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.45, 4), fangMat);
    fang.position.set(i * 0.95, 2.6, 1.45 - Math.abs(i) * 0.28);
    fang.rotation.x = Math.PI * 0.92;
    upperPivot.add(fang);
  }
  for (const sx of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.65, 6.2, 5), obsidianMat);
    horn.position.set(sx * 2.4, 1.8, -1.6);
    horn.rotation.z = sx > 0 ? -0.45 : 0.45;
    horn.rotation.x = -0.35;
    const hornWire = new THREE.Mesh(new THREE.ConeGeometry(0.7, 6.3, 5), goldCrackMat);
    horn.add(hornWire);
    upperPivot.add(horn);

    const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mawGlowMat);
    eye.position.set(sx * 2.1, 2.2, -0.3);
    eye.scale.set(0.7, 1.4, 0.7);
    upperPivot.add(eye);
  }

  // Lower jaw pivot (hinged at +Z, opens wide)
  const lowerPivot = new THREE.Group();
  lowerPivot.position.set(0, -0.5, 0.8);
  const lowerSnout = new THREE.Mesh(new THREE.ConeGeometry(3.0, 6.8, 6), obsidianMat);
  lowerSnout.position.set(0, 3.4, -0.15);
  lowerSnout.scale.set(1.1, 1.0, 0.68);
  const lowerWire = new THREE.Mesh(new THREE.ConeGeometry(3.12, 6.95, 6), goldCrackMat);
  lowerSnout.add(lowerWire);
  lowerPivot.add(lowerSnout);

  for (let i = -2; i <= 2; i++) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.3, 4), fangMat);
    fang.position.set(i * 0.85, 2.3, -1.25 + Math.abs(i) * 0.24);
    fang.rotation.x = -Math.PI * 0.92;
    lowerPivot.add(fang);
  }

  // Blazing golden-chaos maw core inside the throat
  const mawCore = new THREE.Mesh(new THREE.OctahedronGeometry(2.3, 1), mawGlowMat);
  mawCore.position.set(0, 0.4, 0);

  // Heavy dragon neck & flared wing-fins below the head (not a thin snake!)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.6, 7.5, 7), obsidianMat);
  neck.position.set(0, -4.2, 0);
  const neckWire = new THREE.Mesh(new THREE.CylinderGeometry(3.32, 4.72, 7.6, 7), goldCrackMat);
  neck.add(neckWire);

  for (const sx of [-1, 1]) {
    const wingFin = new THREE.Mesh(new THREE.ConeGeometry(2.8, 8.5, 4), obsidianMat);
    wingFin.position.set(sx * 4.4, -3.5, 0);
    wingFin.rotation.z = sx > 0 ? -0.95 : 0.95;
    wingFin.scale.set(0.35, 1.0, 1.35);
    const wingWire = new THREE.Mesh(new THREE.ConeGeometry(2.9, 8.65, 4), goldCrackMat);
    wingFin.add(wingWire);
    headGroup.add(wingFin);
  }

  // Start with jaws wide open!
  upperPivot.rotation.x = -0.68;
  lowerPivot.rotation.x = 0.68;

  headGroup.add(upperPivot, lowerPivot, mawCore, neck);
  dragon.add(headGroup);
  ctx.scene.add(dragon);

  ctx.spawnMagicSigil(origin, 9.5, '#f5d061', 1.25, false);
  ctx.spawnShockwave(origin, '#f5d061', 1.4, 17.5, 0.85, false);
  ctx.spawnSpatialCrack(origin.clone().add(new THREE.Vector3(0, 1.5, 0)), 4.2, '#f5d061');
  ctx.spawnSparkBurst(origin.clone().add(new THREE.Vector3(0, 1.2, 0)), 36, '#f5d061', '#ffffff', 16, 10.0, 0.95);

  let chompTriggered = false;

  ctx.effects.push({
    obj: dragon,
    life: 1.55,
    maxLife: 1.55,
    update: (dt, t) => {
      // Phase 1 (0..0.34): Surge upward from beneath the player with jaws wide open
      // Phase 2 (0.34..0.54): Snap jaws shut around the player & burst upward
      // Phase 3 (0.54..1.0): Soar skyward and dissolve
      if (t < 0.34) {
        const riseP = t / 0.34;
        dragon.position.y = THREE.MathUtils.lerp(origin.y - 5.2, origin.y + 0.6, riseP);
        const openAngle = THREE.MathUtils.lerp(0.68, 0.78, riseP);
        upperPivot.rotation.x = -openAngle;
        lowerPivot.rotation.x = openAngle;
        dragon.rotation.y += dt * 0.9;
      } else if (t < 0.56) {
        const snapP = (t - 0.34) / 0.22;
        dragon.position.y = THREE.MathUtils.lerp(origin.y + 0.6, origin.y + 4.8, snapP);
        const shutAngle = THREE.MathUtils.lerp(0.78, 0.06, Math.min(1, snapP * 1.45));
        upperPivot.rotation.x = -shutAngle;
        lowerPivot.rotation.x = shutAngle;
        dragon.rotation.y += dt * 0.6;
        if (!chompTriggered && snapP >= 0.45) {
          chompTriggered = true;
          ctx.spawnShockwave(dragon.position.clone(), '#fde047', 1.2, 16.0, 0.55, true);
          ctx.spawnSparkBurst(dragon.position.clone(), 28, '#fde047', '#ffffff', 18, 9.0, 0.65);
        }
      } else {
        const soarP = (t - 0.56) / 0.44;
        dragon.position.y += dt * 20.0;
        dragon.rotation.y += dt * 1.1;
        const fade = Math.max(0, 1 - Math.max(0, (soarP - 0.35) / 0.65));
        dragon.scale.setScalar(Math.max(0.08, fade));
        goldCrackMat.opacity = fade * 0.95;
        mawGlowMat.opacity = fade * 0.95;
        fangMat.opacity = fade * 0.96;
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
