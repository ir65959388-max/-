import * as THREE from 'three';
import { EnemyVisualRig, makeContactShadow } from './ModelPrimitives';

export function buildCurseMiasmaAura(accentHex: string, scaleRadius = 1.0): THREE.Group {
  const aura = new THREE.Group();
  const darkWispMat = new THREE.MeshBasicMaterial({
    color: '#090611',
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glowWispMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // Swirling dark miasma ground ring + orbiting cursed embers
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55 * scaleRadius, 1.05 * scaleRadius, 16),
    darkWispMat,
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.09;
  aura.add(ring);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = (0.72 + (i % 2) * 0.25) * scaleRadius;
    const wisp = new THREE.Mesh(
      new THREE.ConeGeometry(0.11 * scaleRadius, 0.55 * scaleRadius, 4),
      i % 2 === 0 ? glowWispMat : darkWispMat,
    );
    wisp.position.set(Math.cos(a) * r, 0.45 + (i % 3) * 0.48, Math.sin(a) * r);
    wisp.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.28;
    aura.add(wisp);
  }
  return aura;
}

export function addFangedMaw(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  fangCount = 5,
): void {
  const mawGroup = new THREE.Group();
  mawGroup.position.set(x, y, z);

  const cavityMat = new THREE.MeshStandardMaterial({
    color: '#1a040a',
    emissive: '#3b0712',
    emissiveIntensity: 0.4,
    roughness: 0.9,
  });
  const fangMat = new THREE.MeshStandardMaterial({
    color: '#ede9d5',
    roughness: 0.42,
    metalness: 0.08,
  });

  const cavity = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.14), cavityMat);
  mawGroup.add(cavity);

  const fangH = height * 0.56;
  const fangR = Math.min(0.045, width / (fangCount * 2.2));
  for (let i = 0; i < fangCount; i++) {
    const u = fangCount === 1 ? 0 : (i / (fangCount - 1)) * 2 - 1;
    const tx = u * width * 0.42;
    const topFang = new THREE.Mesh(new THREE.ConeGeometry(fangR, fangH, 4), fangMat);
    topFang.rotation.x = Math.PI;
    topFang.position.set(tx, height * 0.28, 0.055);
    mawGroup.add(topFang);

    if (i < fangCount - 1) {
      const bx = tx + (width * 0.42) / Math.max(1, fangCount - 1);
      const botFang = new THREE.Mesh(new THREE.ConeGeometry(fangR * 0.9, fangH * 0.85, 4), fangMat);
      botFang.position.set(bx, -height * 0.28, 0.055);
      mawGroup.add(botFang);
    }
  }
  parent.add(mawGroup);
}

export function addClawedHand(parent: THREE.Group, tipY: number, clawMat: THREE.Material, clawLen = 0.24): void {
  for (const dx of [-0.065, 0, 0.065]) {
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.025, clawLen, 4), clawMat);
    claw.position.set(dx, tipY - clawLen * 0.45, 0.05);
    claw.rotation.x = Math.PI - 0.35;
    parent.add(claw);
  }
}

export function buildEnemyModel(
  enemyId: string,
  colorHex: string,
  accentHex: string,
  scale: number,
  shadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): EnemyVisualRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hitFlashMats: THREE.MeshStandardMaterial[] = [];
  const mainMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.86,
    metalness: 0.04,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.55,
    roughness: 0.58,
    metalness: 0.08,
  });
  const darkFleshMat = new THREE.MeshStandardMaterial({
    color: '#17111e',
    roughness: 0.92,
    metalness: 0.03,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: '#dfd8c8',
    roughness: 0.78,
    metalness: 0.02,
  });
  const blackInkMat = new THREE.MeshStandardMaterial({
    color: '#0b0c10',
    roughness: 0.88,
    metalness: 0.04,
  });
  const scleraMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: '#fef3c7',
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });
  hitFlashMats.push(mainMat, accentMat);

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  let extraLeftArm: THREE.Group | undefined;
  let extraRightArm: THREE.Group | undefined;
  let shellMesh: THREE.Object3D | undefined;
  let phase2ArmorGroup: THREE.Group | undefined;
  let curseAuraGroup: THREE.Group | undefined;
  let wingPair: [THREE.Group, THREE.Group] | undefined;
  let hoverHeight = 0;
  let animStyle: EnemyVisualRig['animStyle'] = 'humanoid';

  if (enemyId === 'training_dummy') {
    animStyle = 'dummy';
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 }),
    );
    post.position.y = 1.1;
    const strawBody = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.34, 1.0, 10), mainMat);
    strawBody.position.y = 1.35;
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.14), mainMat);
    crossbar.position.y = 1.65;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), mainMat);
    head.position.y = 2.08;
    const talisman = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.5, 0.04),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#f59e0b', emissiveIntensity: 0.35 }),
    );
    talisman.position.set(0, 1.38, 0.38);
    bodyGroup.add(post, strawBody, crossbar, head, talisman);
  } else if (enemyId === 'minor_curse_g4') {
    // 1. 蠅頭・低級呪霊 (Fly Head) — Floating grotesque winged imp with giant fanged maw & asymmetrical eyes
    animStyle = 'flyhead';
    hoverHeight = 1.15;

    const bloatedBody = new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 1), mainMat);
    bloatedBody.scale.set(1.05, 1.18, 1.22);
    bloatedBody.position.set(0, 0.95, 0);
    bloatedBody.castShadow = !isSoftwareGl;
    bodyGroup.add(bloatedBody);

    // Hunched dorsal lumps & curled grub tail
    const hump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), darkFleshMat);
    hump.position.set(0, 1.28, -0.34);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 6), darkFleshMat);
    tail.position.set(0, 0.45, -0.42);
    tail.rotation.x = -0.65;
    bodyGroup.add(hump, tail);

    // Giant grinning fanged mouth across the bloated body-face
    addFangedMaw(bodyGroup, 0, 0.88, 0.56, 0.62, 0.24, 6);

    // 3 asymmetrical bulging glowing cursed eyes
    const eyeSpecs: [number, number, number, number][] = [
      [-0.22, 1.18, 0.52, 0.11],
      [0.2, 1.24, 0.48, 0.13],
      [0.02, 1.38, 0.45, 0.075],
    ];
    for (const [ex, ey, ez, er] of eyeSpecs) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 8, 8), accentMat);
      eye.position.set(ex, ey, ez);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(er * 0.45, 6, 6), blackInkMat);
      pupil.position.set(ex, ey, ez + er * 0.78);
      bodyGroup.add(eye, pupil);
    }

    // Translucent buzzing insect/moth wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.45, 0.38, 0.92, 0.14);
    wingShape.quadraticCurveTo(0.62, -0.26, 0, 0);
    const wingGeo = new THREE.ShapeGeometry(wingShape, 6);
    const bugWingMat = new THREE.MeshBasicMaterial({
      color: '#c4b5fd',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const lWing = new THREE.Group();
    lWing.position.set(-0.34, 1.22, -0.22);
    const lMesh = new THREE.Mesh(wingGeo, bugWingMat);
    lMesh.scale.x = -1;
    lWing.add(lMesh);
    const rWing = new THREE.Group();
    rWing.position.set(0.34, 1.22, -0.22);
    rWing.add(new THREE.Mesh(wingGeo, bugWingMat));
    bodyGroup.add(lWing, rWing);
    wingPair = [lWing, rWing];

    // Spindly hooked grasping arms
    leftArm.position.set(-0.48, 0.96, 0.25);
    rightArm.position.set(0.48, 0.96, 0.25);
    const spindlyGeo = new THREE.CylinderGeometry(0.055, 0.04, 0.56, 6);
    for (const [arm, sx] of [[leftArm, -1], [rightArm, 1]] as const) {
      const seg = new THREE.Mesh(spindlyGeo, darkFleshMat);
      seg.position.set(0, -0.22, 0.14);
      seg.rotation.x = -0.65;
      seg.rotation.z = sx * 0.2;
      arm.add(seg);
      addClawedHand(arm, -0.42, boneMat, 0.18);
      bodyGroup.add(arm);
    }
    curseAuraGroup = buildCurseMiasmaAura(accentHex, 0.85);
    bodyGroup.add(curseAuraGroup);
  } else if (enemyId === 'minor_curse_g2') {
    // 2. 中級怨呪霊 (Grade 2 Vengeful Wraith Curse) — Floating ribcage phantom with horned skull mask, 5 eyes & scythe claws
    animStyle = 'wraith';
    hoverHeight = 0.45;

    // Spectral tattered lower veil + writhing tendrils (no ordinary human legs!)
    const veil = new THREE.Mesh(
      new THREE.ConeGeometry(0.56, 1.25, 7, 1, true),
      new THREE.MeshStandardMaterial({ color: '#131026', roughness: 0.9, side: THREE.DoubleSide }),
    );
    veil.position.y = 0.62;
    bodyGroup.add(veil);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const tendril = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.88, 5), darkFleshMat);
      tendril.rotation.x = Math.PI;
      tendril.position.set(Math.cos(a) * 0.28, 0.35, Math.sin(a) * 0.28);
      bodyGroup.add(tendril);
    }

    // Hunched gaunt chest + exposed bone ribcage
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.92, 8), mainMat);
    chest.position.set(0, 1.48, 0.08);
    chest.rotation.x = 0.22;
    chest.castShadow = !isSoftwareGl;
    bodyGroup.add(chest);

    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.32 - r * 0.04, 0.032, 5, 10, Math.PI * 1.35), boneMat);
      rib.position.set(0, 1.66 - r * 0.2, 0.14);
      rib.rotation.set(Math.PI / 2 + 0.18, 0, -Math.PI * 0.18);
      bodyGroup.add(rib);
    }

    // Elongated cursed skull-mask head with jagged horns & 5 eerie violet eyes
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 6), boneMat);
    head.rotation.x = Math.PI + 0.24;
    head.position.set(0, 2.15, 0.25);
    bodyGroup.add(head);

    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.56, 5), darkFleshMat);
      horn.position.set(sx * 0.24, 2.48, 0.15);
      horn.rotation.set(-0.25, 0, -sx * 0.52);
      bodyGroup.add(horn);
    }
    const wraithEyes: [number, number, number, number][] = [
      [-0.14, 2.24, 0.44, 0.055],
      [0.14, 2.24, 0.44, 0.055],
      [0, 2.34, 0.46, 0.068],
      [-0.18, 2.1, 0.4, 0.04],
      [0.18, 2.1, 0.4, 0.04],
    ];
    for (const [ex, ey, ez, er] of wraithEyes) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 6, 6), accentMat);
      eye.position.set(ex, ey, ez);
      bodyGroup.add(eye);
    }
    addFangedMaw(bodyGroup, 0, 1.98, 0.42, 0.28, 0.16, 4);

    // Long predatory jointed scythe-clawed arms
    leftArm.position.set(-0.48, 1.82, 0.1);
    rightArm.position.set(0.48, 1.82, 0.1);
    for (const [arm, sx] of [[leftArm, -1], [rightArm, 1]] as const) {
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.68, 6), mainMat);
      upper.position.set(sx * 0.08, -0.3, 0.08);
      upper.rotation.x = -0.35;
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.72, 6), darkFleshMat);
      fore.position.set(sx * 0.06, -0.82, 0.34);
      fore.rotation.x = -0.78;
      const scythe = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.62, 4), accentMat);
      scythe.position.set(sx * 0.05, -1.16, 0.68);
      scythe.rotation.x = Math.PI * 0.62;
      arm.add(upper, fore, scythe);
      bodyGroup.add(arm);
    }
    curseAuraGroup = buildCurseMiasmaAura(accentHex, 1.05);
    bodyGroup.add(curseAuraGroup);
  } else if (enemyId === 'large_curse_midboss') {
    // 3. 校舎の大型呪霊 (Semi-Grade 1 Grotesque Multi-Limbed Abomination) — Hulking hunchback with belly maw, dorsal spines & 4 arms
    animStyle = 'abomination';

    // Thick digitigrade monstrous legs
    for (const sx of [-0.36, 0.36]) {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.72, 7), darkFleshMat);
      thigh.position.set(sx, 0.68, -0.05);
      thigh.rotation.x = -0.25;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.56, 7), mainMat);
      shin.position.set(sx, 0.28, 0.08);
      bodyGroup.add(thigh, shin);
    }

    // Massive hunched grotesque torso + dorsal bone ridge spines
    const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.74, 1), mainMat);
    torso.scale.set(1.18, 1.15, 1.08);
    torso.position.set(0, 1.48, 0.08);
    torso.castShadow = !isSoftwareGl;
    bodyGroup.add(torso);

    const hump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), darkFleshMat);
    hump.position.set(0, 1.88, -0.32);
    bodyGroup.add(hump);

    for (let s = 0; s < 5; s++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.52, 5), boneMat);
      spine.position.set((s % 2 === 0 ? -0.14 : 0.14), 2.15 - s * 0.2, -0.45 - s * 0.08);
      spine.rotation.x = -0.85;
      bodyGroup.add(spine);
    }

    // Giant gaping fanged belly-mouth + cluster of eerie crimson eyes across shoulders/chest
    addFangedMaw(bodyGroup, 0, 1.24, 0.76, 0.72, 0.28, 7);
    const bodyEyes: [number, number, number, number][] = [
      [-0.42, 1.72, 0.62, 0.09],
      [0.44, 1.66, 0.6, 0.1],
      [-0.22, 1.88, 0.64, 0.075],
      [0.24, 1.92, 0.62, 0.08],
      [0.0, 1.62, 0.74, 0.11],
    ];
    for (const [ex, ey, ez, er] of bodyEyes) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 7, 7), accentMat);
      eye.position.set(ex, ey, ez);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(er * 0.45, 5, 5), blackInkMat);
      pupil.position.set(ex, ey, ez + er * 0.76);
      bodyGroup.add(eye, pupil);
    }

    // Sunk-in monstrous jawed head between hulking shoulders
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), mainMat);
    head.scale.set(1.15, 0.88, 1.15);
    head.position.set(0, 2.08, 0.46);
    bodyGroup.add(head);
    addFangedMaw(bodyGroup, 0, 1.98, 0.78, 0.42, 0.18, 5);
    for (const sx of [-0.15, 0.15]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), accentMat);
      eye.position.set(sx, 2.18, 0.74);
      bodyGroup.add(eye);
    }

    // Massive gorilla-like primary arms + secondary ribcage grasping hands
    leftArm.position.set(-0.88, 1.78, 0.12);
    rightArm.position.set(0.88, 1.78, 0.12);
    for (const [arm, sx] of [[leftArm, -1], [rightArm, 1]] as const) {
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.86, 7), mainMat);
      upper.position.set(sx * 0.08, -0.38, 0.08);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.88, 7), darkFleshMat);
      fore.position.set(sx * 0.1, -1.08, 0.24);
      fore.rotation.x = -0.35;
      arm.add(upper, fore);
      addClawedHand(arm, -1.48, boneMat, 0.34);
      bodyGroup.add(arm);
    }

    extraLeftArm = new THREE.Group();
    extraRightArm = new THREE.Group();
    extraLeftArm.position.set(-0.62, 1.28, 0.42);
    extraRightArm.position.set(0.62, 1.28, 0.42);
    for (const [arm, sx] of [[extraLeftArm, -1], [extraRightArm, 1]] as const) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.62, 6), darkFleshMat);
      seg.position.set(sx * 0.08, -0.25, 0.22);
      seg.rotation.x = -0.75;
      arm.add(seg);
      addClawedHand(arm, -0.48, boneMat, 0.22);
      bodyGroup.add(arm);
    }
    curseAuraGroup = buildCurseMiasmaAura(accentHex, 1.35);
    bodyGroup.add(curseAuraGroup);
  } else if (enemyId === 'transfigured_human') {
    // 4. 改造人間 (Transfigured Human) — Distorted asymmetrical Idle-Transfiguration horror
    animStyle = 'transfigured';

    for (const [sx, len] of [[-0.2, 0.86], [0.24, 0.74]] as const) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, len, 7), darkFleshMat);
      leg.position.set(sx, len * 0.5, 0);
      leg.rotation.z = sx * 0.35;
      bodyGroup.add(leg);
    }

    // Lopsided twisted pale torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.92, 7), mainMat);
    torso.position.set(0.08, 1.24, 0.06);
    torso.rotation.set(0.28, 0.12, -0.26);
    bodyGroup.add(torso);

    // Oversized distorted tilted head with vertical screaming maw & uneven eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mainMat);
    head.scale.set(0.86, 1.32, 0.95);
    head.position.set(0.22, 1.88, 0.24);
    head.rotation.z = -0.38;
    bodyGroup.add(head);

    addFangedMaw(bodyGroup, 0.24, 1.72, 0.48, 0.16, 0.3, 4);
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), scleraMat);
    e1.position.set(0.08, 1.98, 0.46);
    const e2 = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), accentMat);
    e2.position.set(0.3, 1.92, 0.46);
    bodyGroup.add(e1, e2);

    // Asymmetrical limbs: left arm mutated into giant jagged bone-flesh blade, right arm thin & twitching
    leftArm.position.set(-0.34, 1.56, 0.08);
    const swollen = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.35, 5), mainMat);
    swollen.rotation.x = Math.PI - 0.35;
    swollen.position.set(-0.08, -0.58, 0.22);
    const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.65, 4), accentMat);
    bladeTip.rotation.x = Math.PI - 0.35;
    bladeTip.position.set(-0.08, -1.22, 0.45);
    leftArm.add(swollen, bladeTip);

    rightArm.position.set(0.46, 1.38, 0.06);
    const thinArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.72, 6), mainMat);
    thinArm.position.y = -0.34;
    rightArm.add(thinArm);
    addClawedHand(rightArm, -0.7, boneMat, 0.16);
    bodyGroup.add(leftArm, rightArm);
  } else {
    // Special Grade Iconic Cursed Spirits & King of Curses (Finger Bearer, Jogo, Hanami, Mahito, Sukuna)
    animStyle = 'humanoid';

    // Sculpted athletic / monstrous lower body
    const legColor =
      enemyId === 'finger_bearer'
        ? colorHex
        : enemyId === 'hanami'
          ? '#d6d3d1'
          : '#14171f';
    const legMat = new THREE.MeshStandardMaterial({ color: legColor, roughness: 0.78 });
    for (const sx of [-0.23, 0.23]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.94, 8), legMat);
      leg.position.set(sx, 0.47, 0);
      leg.castShadow = !isSoftwareGl;
      bodyGroup.add(leg);
    }

    // Tapered muscular/organic torso (NOT a plain box!)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.27, 0.96, 8), mainMat);
    torso.scale.set(1.08, 1.0, 0.74);
    torso.position.y = 1.38;
    torso.castShadow = !isSoftwareGl;
    bodyGroup.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), mainMat);
    head.position.y = 2.1;
    head.castShadow = !isSoftwareGl;
    bodyGroup.add(head);

    const eyeGeo = new THREE.SphereGeometry(0.052, 6, 6);

    if (enemyId === 'finger_bearer') {
      // 特級呪霊・指の呪胎 (Special Grade Finger Bearer) — Pale womb-curse with jagged tribal veins, hollow eye sockets, Cheshire grin, glowing finger core
      const loincloth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.42, 0.62, 8, 1, true),
        new THREE.MeshStandardMaterial({ color: '#27202e', roughness: 0.9, side: THREE.DoubleSide }),
      );
      loincloth.position.y = 0.92;
      bodyGroup.add(loincloth);

      // Glowing amber Sukuna-finger curse core embedded in chest
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), accentMat);
      core.position.set(0, 1.48, 0.26);
      bodyGroup.add(core);

      // Dark violet curse markings across chest & shoulders
      for (const yMark of [1.62, 1.34]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.025, 5, 12), darkFleshMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = yMark;
        bodyGroup.add(band);
      }

      // Hollow black eye sockets with fierce glowing orange eyes + wide toothy Cheshire grin
      for (const sx of [-0.1, 0.1]) {
        const socket = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 7), blackInkMat);
        socket.position.set(sx, 2.13, 0.21);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), accentMat);
        eye.position.set(sx, 2.13, 0.265);
        bodyGroup.add(socket, eye);
      }
      addFangedMaw(bodyGroup, 0, 1.98, 0.23, 0.28, 0.11, 5);
      curseAuraGroup = buildCurseMiasmaAura(accentHex, 1.15);
      bodyGroup.add(curseAuraGroup);
    } else if (enemyId === 'jogo') {
      // 特級呪霊・漏瑚 (Jogo) — Iconic giant cyclops eye, Mt. Fuji volcano crater head, lava vents, tattered tan cloak
      const cloakMat = new THREE.MeshStandardMaterial({ color: '#6b5b47', roughness: 0.88, side: THREE.DoubleSide });
      const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.32, 9, 1, true), cloakMat);
      cloak.position.y = 1.16;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.28, 9, 1, true), blackInkMat);
      collar.position.y = 1.82;
      bodyGroup.add(cloak, collar);

      // Flat-topped Mt. Fuji volcanic head + glowing molten lava crater + ear-plug vents!
      const volcano = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 0.56, 9), mainMat);
      volcano.position.y = 2.48;
      const lavaRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 6, 12), accentMat);
      lavaRim.rotation.x = Math.PI / 2;
      lavaRim.position.y = 2.75;
      const lavaCore = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.08, 9), accentMat);
      lavaCore.position.y = 2.74;
      bodyGroup.add(volcano, lavaRim, lavaCore);

      for (const sx of [-0.28, 0.28]) {
        const earVent = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.16, 6), blackInkMat);
        earVent.rotation.z = Math.PI / 2;
        earVent.position.set(sx, 2.12, 0.0);
        bodyGroup.add(earVent);
      }

      // Giant Cyclops Eye (white sclera + fiery iris + slit pupil + brow ridge)
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), scleraMat);
      sclera.position.set(0, 2.1, 0.22);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 8), accentMat);
      iris.position.set(0, 2.1, 0.295);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), blackInkMat);
      pupil.position.set(0, 2.1, 0.35);
      bodyGroup.add(sclera, iris, pupil);

      addFangedMaw(bodyGroup, 0, 1.92, 0.22, 0.24, 0.1, 5);
      curseAuraGroup = buildCurseMiasmaAura('#ff5500', 1.15);
      bodyGroup.add(curseAuraGroup);
    } else if (enemyId === 'hanami') {
      // 特級呪霊・花御 (Hanami) — White bark torso, forked eye-socket tree antlers, crimson shoulder shroud, thorny carapace shell
      const barkBrownMat = new THREE.MeshStandardMaterial({ color: '#452c1b', roughness: 0.92 });
      const shroudMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.85, side: THREE.DoubleSide });

      // Crimson cloth sash draped diagonally over left shoulder + waist skirt
      const shoulderWrap = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.12, 6, 12), shroudMat);
      shoulderWrap.position.set(-0.08, 1.48, 0.02);
      shoulderWrap.rotation.set(0.25, 0.2, 0.72);
      const waistCloth = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.48, 0.68, 8, 1, true), shroudMat);
      waistCloth.position.y = 0.86;
      // Glowing eerie curse-flower bud on left shoulder
      const flowerBud = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.2, 0),
        new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#be185d', emissiveIntensity: 0.55, roughness: 0.4 }),
      );
      flowerBud.position.set(-0.42, 1.76, 0.08);
      bodyGroup.add(shoulderWrap, waistCloth, flowerBud);

      // Slatted wooden jaw-plate face + iconic forked branches bursting out of both eye sockets!
      addFangedMaw(bodyGroup, 0, 1.95, 0.24, 0.26, 0.14, 6);
      for (const sx of [-1, 1]) {
        const mainBranch = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.085, 0.74, 6), barkBrownMat);
        mainBranch.position.set(sx * 0.22, 2.34, 0.22);
        mainBranch.rotation.set(0.45, 0, -sx * 0.42);
        const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.045, 0.42, 5), barkBrownMat);
        twig.position.set(sx * 0.38, 2.58, 0.34);
        twig.rotation.set(0.2, 0, -sx * 0.95);
        bodyGroup.add(mainBranch, twig);
      }

      // Layered thorny cursed-wood Hard Shell carapace (shatters visually on break!)
      const shellGroup = new THREE.Group();
      shellGroup.position.y = 1.44;
      const barkArmorMat = new THREE.MeshStandardMaterial({
        color: '#a8a29e',
        emissive: '#14532d',
        emissiveIntensity: 0.28,
        roughness: 0.85,
        transparent: true,
        opacity: 0.62,
      });
      const outerCage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), barkArmorMat);
      outerCage.material = barkArmorMat.clone();
      (outerCage.material as THREE.MeshStandardMaterial).wireframe = true;
      shellGroup.add(outerCage);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const vine = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 5, 12, Math.PI * 0.9), barkBrownMat);
        vine.rotation.set(i * 0.65, a, 0.4);
        shellGroup.add(vine);
      }
      shellMesh = shellGroup;
      bodyGroup.add(shellGroup);

      curseAuraGroup = buildCurseMiasmaAura('#22c55e', 1.25);
      bodyGroup.add(curseAuraGroup);
    } else if (enemyId === 'mahito') {
      // 特級呪霊・真人 (Mahito) — Stitched patchwork face, spiky slate-blue hair, tattered tunic, morphed blade hand + Phase 2 遍殺即霊体!
      const tunic = new THREE.Mesh(
        new THREE.ConeGeometry(0.56, 1.05, 8, 1, true),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85, side: THREE.DoubleSide }),
      );
      tunic.position.y = 1.02;
      bodyGroup.add(tunic);

      // Spiky long slate-blue/gray hair
      const mahitoHairMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.55 });
      const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.68), mahitoHairMat);
      hairCrown.position.y = 2.13;
      const backHair = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 6), mahitoHairMat);
      backHair.rotation.x = Math.PI + 0.18;
      backHair.position.set(0, 1.84, -0.22);
      bodyGroup.add(hairCrown, backHair);

      // Patchwork stitch lines across face & neck + heterochromia eerie eyes
      const stitchHoriz = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.28), blackInkMat);
      stitchHoriz.position.set(0, 2.08, 0.08);
      const stitchVert = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.38, 0.28), blackInkMat);
      stitchVert.position.set(0.05, 2.08, 0.08);
      bodyGroup.add(stitchHoriz, stitchVert);

      const leftEye = new THREE.Mesh(eyeGeo, accentMat);
      leftEye.position.set(-0.09, 2.12, 0.23);
      const rightEye = new THREE.Mesh(eyeGeo, scleraMat);
      rightEye.position.set(0.09, 2.12, 0.23);
      bodyGroup.add(leftEye, rightEye);

      // Phase 2: 遍殺即霊体 (Instant Spirit Body of Distorted Killing) — Obsidian skeletal armor + twin elbow scythes + bladed tail!
      phase2ArmorGroup = new THREE.Group();
      const armorMat = new THREE.MeshStandardMaterial({
        color: '#0f172a',
        metalness: 0.88,
        roughness: 0.2,
        emissive: '#0284c7',
        emissiveIntensity: 0.45,
      });
      const skullHelm = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), armorMat);
      skullHelm.scale.set(0.92, 1.18, 1.05);
      skullHelm.position.y = 2.12;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.28), accentMat);
      visor.position.set(0, 2.14, 0.14);
      const ribArmor = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.34, 0.85, 6), armorMat);
      ribArmor.position.y = 1.42;
      phase2ArmorGroup.add(skullHelm, visor, ribArmor);
      for (const sx of [-0.62, 0.62]) {
        const scythe = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.75, 4), armorMat);
        scythe.position.set(sx, 1.78, -0.18);
        scythe.rotation.set(-0.25, 0, sx > 0 ? -0.52 : 0.52);
        phase2ArmorGroup.add(scythe);
      }
      // Segmented bladed whip tail
      for (let t = 0; t < 4; t++) {
        const seg = new THREE.Mesh(new THREE.ConeGeometry(0.1 - t * 0.015, 0.42, 4), armorMat);
        seg.position.set(0, 0.92 - t * 0.12, -0.45 - t * 0.34);
        seg.rotation.x = -Math.PI * 0.42;
        phase2ArmorGroup.add(seg);
      }
      phase2ArmorGroup.visible = false;
      bodyGroup.add(phase2ArmorGroup);

      curseAuraGroup = buildCurseMiasmaAura('#38bdf8', 1.15);
      bodyGroup.add(curseAuraGroup);
    } else if (enemyId === 'sukuna_15f' || enemyId === 'sukuna_true') {
      // 両面宿儺 (King of Curses — 15F & Heian 4-Armed True Form)
      const obi = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.26, 0.48), blackInkMat);
      obi.position.y = 1.02;
      const hakama = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.56, 0.86, 8, 1, true),
        new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.78, side: THREE.DoubleSide }),
      );
      hakama.position.y = 0.58;
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.36), blackInkMat);
      lapel.position.y = 1.42;
      bodyGroup.add(obi, hakama, lapel);

      // Spiky rose-crimson hair
      const sukunaHairMat = new THREE.MeshStandardMaterial({ color: '#dc6871', roughness: 0.52 });
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), sukunaHairMat);
      crown.position.y = 2.15;
      bodyGroup.add(crown);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spk = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 4), sukunaHairMat);
        spk.position.set(Math.cos(a) * 0.14, 2.38, Math.sin(a) * 0.14);
        spk.rotation.z = -Math.cos(a) * 0.45;
        spk.rotation.x = Math.sin(a) * 0.45;
        bodyGroup.add(spk);
      }

      // 4 glowing crimson eyes (2 main + 2 lower slit eyes) + black curse tattoos
      for (const sx of [-0.095, 0.095]) {
        const mainEye = new THREE.Mesh(eyeGeo, accentMat);
        mainEye.position.set(sx, 2.13, 0.235);
        const lowerEye = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.025, 0.04), accentMat);
        lowerEye.position.set(sx * 1.1, 2.04, 0.24);
        bodyGroup.add(mainEye, lowerEye);
      }

      if (enemyId === 'sukuna_true') {
        // Heian True Form: grotesque bone-mask half-face over right side + SECOND FANGED MOUTH ON ABDOMEN!
        const faceMask = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), boneMat);
        faceMask.scale.set(0.8, 1.15, 0.85);
        faceMask.position.set(0.14, 2.12, 0.12);
        bodyGroup.add(faceMask);
        addFangedMaw(bodyGroup, 0, 1.24, 0.34, 0.46, 0.18, 6);
      }
      curseAuraGroup = buildCurseMiasmaAura('#dc2626', 1.28);
      bodyGroup.add(curseAuraGroup);
    } else if (enemyId === 'boss_yuji') {
      const hoodMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.72 });
      const hairMat = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.58 });
      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.085, 6, 14), hoodMat);
      hood.rotation.x = Math.PI * 0.44;
      hood.position.set(0, 1.84, -0.05);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
      hair.position.y = 2.16;
      bodyGroup.add(hood, hair);
      for (const sx of [-0.095, 0.095]) {
        const eye = new THREE.Mesh(eyeGeo, accentMat);
        eye.position.set(sx, 2.1, 0.23);
        bodyGroup.add(eye);
      }
      curseAuraGroup = buildCurseMiasmaAura('#ef4444', 1.05);
      bodyGroup.add(curseAuraGroup);
    } else if (enemyId === 'boss_megumi') {
      const hairMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.65 });
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
      crown.position.y = 2.15;
      bodyGroup.add(crown);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spk = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.3, 4), hairMat);
        spk.position.set(Math.cos(a) * 0.16, 2.34, Math.sin(a) * 0.16);
        spk.rotation.z = -Math.cos(a) * 0.55;
        spk.rotation.x = Math.sin(a) * 0.55;
        bodyGroup.add(spk);
      }
      for (const sx of [-0.095, 0.095]) {
        const eye = new THREE.Mesh(eyeGeo, accentMat);
        eye.position.set(sx, 2.1, 0.23);
        bodyGroup.add(eye);
      }
      curseAuraGroup = buildCurseMiasmaAura('#3b82f6', 1.08);
      bodyGroup.add(curseAuraGroup);
    } else if (enemyId === 'boss_toji') {
      const hairMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.6 });
      const wormMat = new THREE.MeshStandardMaterial({ color: '#a78bfa', roughness: 0.65 });
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
      hair.position.y = 2.15;
      const worm = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 7, 16), wormMat);
      worm.rotation.set(0.4, 0, 0.55);
      worm.position.set(0.04, 1.54, 0.02);
      bodyGroup.add(hair, worm);
      for (const sx of [-0.095, 0.095]) {
        const eye = new THREE.Mesh(eyeGeo, accentMat);
        eye.position.set(sx, 2.1, 0.23);
        bodyGroup.add(eye);
      }
      curseAuraGroup = buildCurseMiasmaAura('#a855f7', 1.12);
      bodyGroup.add(curseAuraGroup);
    } else if (enemyId === 'boss_gojo') {
      const whiteHairMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
      const blindfoldMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.8 });
      const blindfold = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.14, 12), blindfoldMat);
      blindfold.position.y = 2.11;
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.265, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), whiteHairMat);
      crown.position.y = 2.22;
      bodyGroup.add(blindfold, crown);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const spk = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 4), whiteHairMat);
        spk.position.set(Math.cos(a) * 0.14, 2.42, Math.sin(a) * 0.14);
        spk.rotation.z = -Math.cos(a) * 0.42;
        spk.rotation.x = Math.sin(a) * 0.42;
        bodyGroup.add(spk);
      }
      const infinityRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.92, 0.03, 6, 24),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 }),
      );
      infinityRing.rotation.x = Math.PI / 2;
      infinityRing.position.y = 1.25;
      bodyGroup.add(infinityRing);
      curseAuraGroup = buildCurseMiasmaAura('#38bdf8', 1.24);
      bodyGroup.add(curseAuraGroup);
    } else {
      for (const sx of [-0.1, 0.1]) {
        const eye = new THREE.Mesh(eyeGeo, accentMat);
        eye.position.set(sx, 2.1, 0.23);
        bodyGroup.add(eye);
      }
      curseAuraGroup = buildCurseMiasmaAura(accentHex, 1.0);
      bodyGroup.add(curseAuraGroup);
    }

    // Arms for humanoid bosses (with claws/tattoos/morphed blades!)
    leftArm.position.set(-0.48, 1.72, 0);
    rightArm.position.set(0.48, 1.72, 0);
    const armGeo = new THREE.CylinderGeometry(0.115, 0.095, 0.82, 8);
    const lArmMesh = new THREE.Mesh(armGeo, mainMat);
    lArmMesh.position.y = -0.36;
    const rArmMesh = new THREE.Mesh(armGeo, mainMat);
    rArmMesh.position.y = -0.36;
    leftArm.add(lArmMesh);
    rightArm.add(rArmMesh);

    if (enemyId === 'finger_bearer' || enemyId === 'hanami' || enemyId === 'jogo') {
      addClawedHand(leftArm, -0.76, enemyId === 'jogo' ? accentMat : boneMat, 0.22);
      addClawedHand(rightArm, -0.76, enemyId === 'jogo' ? accentMat : boneMat, 0.22);
    } else if (enemyId === 'mahito') {
      // Mahito's right hand morphed into a sleek jagged cursed-flesh blade
      const morphBlade = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.78, 4), accentMat);
      morphBlade.rotation.x = Math.PI;
      morphBlade.position.y = -1.08;
      rightArm.add(morphBlade);
    } else if (enemyId === 'sukuna_15f' || enemyId === 'sukuna_true') {
      // Iconic black double-band Sukuna curse tattoos on wrists & biceps
      for (const arm of [leftArm, rightArm]) {
        for (const ty of [-0.24, -0.58]) {
          const tat = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.022, 5, 10), blackInkMat);
          tat.rotation.x = Math.PI / 2;
          tat.position.y = ty;
          arm.add(tat);
        }
      }
    }
    bodyGroup.add(leftArm, rightArm);

    // True Form Sukuna: 4 Tattooed Arms + Kamutoke Vajra + Hiten Cursed Trident!
    if (enemyId === 'sukuna_true') {
      extraLeftArm = new THREE.Group();
      extraRightArm = new THREE.Group();
      extraLeftArm.position.set(-0.56, 1.26, 0.08);
      extraRightArm.position.set(0.56, 1.26, 0.08);
      const elMesh = new THREE.Mesh(armGeo, mainMat);
      elMesh.position.y = -0.36;
      const erMesh = new THREE.Mesh(armGeo, mainMat);
      erMesh.position.y = -0.36;
      extraLeftArm.add(elMesh);
      extraRightArm.add(erMesh);
      // Kamutoke (神武解) cursed vajra in upper right hand
      const vajra = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), accentMat);
      vajra.position.y = -0.84;
      rightArm.add(vajra);
      // Hiten (飛天) cursed trident spear in upper left hand
      const spearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6), blackInkMat);
      spearShaft.position.set(0, -0.85, 0.28);
      spearShaft.rotation.x = 0.55;
      const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.44, 4), accentMat);
      spearTip.position.set(0, -1.62, 0.78);
      spearTip.rotation.x = Math.PI + 0.55;
      leftArm.add(spearShaft, spearTip);
      bodyGroup.add(extraLeftArm, extraRightArm);
    }
  }

  bodyGroup.scale.setScalar(scale);

  // Zanei focus highlight aura ring
  const zaneiHighlight = new THREE.Mesh(
    new THREE.RingGeometry(0.9 * scale, 1.25 * scale, 24),
    new THREE.MeshBasicMaterial({
      color: '#c084fc',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  zaneiHighlight.rotation.x = -Math.PI / 2;
  zaneiHighlight.position.y = 0.08;
  root.add(zaneiHighlight);

  const contactShadow = makeContactShadow(shadowTex, 1.05 * scale);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    extraLeftArm,
    extraRightArm,
    shellMesh,
    phase2ArmorGroup,
    curseAuraGroup,
    wingPair,
    hoverHeight,
    animStyle,
    zaneiHighlight,
    contactShadow,
    hitFlashMats,
  };
}
