import * as THREE from 'three';

export interface PlayerVisualRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponAnchor: THREE.Group;
  weaponModes?: {
    sword: THREE.Group;
    hammer: THREE.Group;
    spear: THREE.Group;
  };
  irenaRing?: THREE.Group;
  irenaWings?: {
    group: THREE.Group;
    leftWing: THREE.Group;
    rightWing: THREE.Group;
    leftOuterWing: THREE.Group;
    rightOuterWing: THREE.Group;
    leftFeatherMats: THREE.MeshStandardMaterial[];
    rightFeatherMats: THREE.MeshStandardMaterial[];
    leftRibMat: THREE.MeshStandardMaterial;
    rightRibMat: THREE.MeshStandardMaterial;
    leftAuraMats: THREE.MeshBasicMaterial[];
    rightAuraMats: THREE.MeshBasicMaterial[];
    leftEnergyPlumes: THREE.Group;
    rightEnergyPlumes: THREE.Group;
    chaosHaloGroup: THREE.Group;
  };
  gojoInfinitySphere?: THREE.Mesh;
  auraRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
}

export interface EnemyVisualRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  extraLeftArm?: THREE.Group;
  extraRightArm?: THREE.Group;
  shellMesh?: THREE.Object3D;
  phase2ArmorGroup?: THREE.Group;
  curseAuraGroup?: THREE.Group;
  wingPair?: [THREE.Group, THREE.Group];
  hoverHeight: number;
  animStyle: 'dummy' | 'flyhead' | 'wraith' | 'abomination' | 'transfigured' | 'humanoid';
  zaneiHighlight: THREE.Mesh;
  contactShadow: THREE.Mesh;
  hitFlashMats: THREE.MeshStandardMaterial[];
}

function makeContactShadow(tex: THREE.CanvasTexture, radius = 1.0): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  return m;
}

/**
 * Builds a tapered, double-edged diamond-section blade geometry pointing along +Y
 * from y = 0 to y = length, with crisp central ridge and razor tip.
 */
function createTaperedBladeGeometry(
  baseHalfWidth: number,
  midHalfWidth: number,
  length: number,
  thickness: number,
  tipStartRatio = 0.72,
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const y0 = 0;
  const y1 = length * 0.16;
  const y2 = length * tipStartRatio;
  const y3 = length;

  const t0 = thickness * 0.55;
  const t1 = thickness * 0.5;
  const t2 = thickness * 0.36;

  // Cross-section rings: [leftEdge, frontRidge, rightEdge, backRidge]
  const rings: [number, number, number][][] = [
    [
      [-baseHalfWidth, y0, 0],
      [0, y0, t0],
      [baseHalfWidth, y0, 0],
      [0, y0, -t0],
    ],
    [
      [-midHalfWidth * 1.06, y1, 0],
      [0, y1, t1],
      [midHalfWidth * 1.06, y1, 0],
      [0, y1, -t1],
    ],
    [
      [-midHalfWidth * 0.82, y2, 0],
      [0, y2, t2],
      [midHalfWidth * 0.82, y2, 0],
      [0, y2, -t2],
    ],
  ];

  const positions: number[] = [];
  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  // Connect cross-section segments
  for (let r = 0; r < rings.length - 1; r++) {
    const lower = rings[r];
    const upper = rings[r + 1];
    for (let s = 0; s < 4; s++) {
      const next = (s + 1) % 4;
      pushTri(lower[s], lower[next], upper[next]);
      pushTri(lower[s], upper[next], upper[s]);
    }
  }

  // Tapered needle tip cap
  const topRing = rings[rings.length - 1];
  const tip: [number, number, number] = [0, y3, 0];
  for (let s = 0; s < 4; s++) {
    const next = (s + 1) % 4;
    pushTri(topRing[s], topRing[next], tip);
  }

  // Base cap
  const baseRing = rings[0];
  pushTri(baseRing[0], baseRing[2], baseRing[1]);
  pushTri(baseRing[0], baseRing[3], baseRing[2]);

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildIrenaMorphWeapons(): {
  sword: THREE.Group;
  hammer: THREE.Group;
  spear: THREE.Group;
} {
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#11131c',
    roughness: 0.24,
    metalness: 0.78,
  });
  const obsidianEdgeMat = new THREE.MeshStandardMaterial({
    color: '#1f2436',
    roughness: 0.18,
    metalness: 0.88,
  });
  const gripWrapMat = new THREE.MeshStandardMaterial({
    color: '#181822',
    roughness: 0.86,
    metalness: 0.06,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#dcb64b',
    emissive: '#8f6714',
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.92,
  });
  const kintsugiGlowMat = new THREE.MeshStandardMaterial({
    color: '#fde68a',
    emissive: '#f59e0b',
    emissiveIntensity: 1.05,
    roughness: 0.25,
    metalness: 0.65,
  });

  // =========================================================================
  // 1. SWORD — 黒曜金継ぎの細身魔剣 (Tapered Obsidian Witchblade)
  // =========================================================================
  const sword = new THREE.Group();

  // Sculpted wrapped grip + pommel jewel
  const sGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.3, 10), gripWrapMat);
  sGrip.position.y = 0.02;
  sword.add(sGrip);

  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.005, 6, 12), goldMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = -0.09 + i * 0.07;
    sword.add(band);
  }

  const sPommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), goldMat);
  sPommel.scale.set(0.85, 1.35, 0.85);
  sPommel.position.y = -0.16;
  sword.add(sPommel);

  // Ornate swept gothic-kintsugi winged crossguard (ExtrudeGeometry)
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.26, 0.055);
  guardShape.quadraticCurveTo(-0.14, -0.035, 0, -0.025);
  guardShape.quadraticCurveTo(0.14, -0.035, 0.26, 0.055);
  guardShape.lineTo(0.21, 0.08);
  guardShape.quadraticCurveTo(0.09, 0.02, 0, 0.045);
  guardShape.quadraticCurveTo(-0.09, 0.02, -0.21, 0.08);
  guardShape.closePath();

  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.046,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  guardGeo.translate(0, 0, -0.023);
  const sGuard = new THREE.Mesh(guardGeo, goldMat);
  sGuard.position.y = 0.19;
  sword.add(sGuard);

  // Central gold-framed obsidian core gem at guard center
  const sCoreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), kintsugiGlowMat);
  sCoreGem.scale.set(0.85, 1.3, 0.65);
  sCoreGem.position.set(0, 0.21, 0);
  sword.add(sCoreGem);

  // Tapered diamond-section obsidian blade
  const sBladeGeo = createTaperedBladeGeometry(0.068, 0.082, 1.36, 0.052, 0.74);
  const sBlade = new THREE.Mesh(sBladeGeo, obsidianMat);
  sBlade.position.y = 0.21;
  sword.add(sBlade);

  // Subtle fuller inner spine + jagged golden kintsugi seam running along the blade
  const sFuller = new THREE.Mesh(
    createTaperedBladeGeometry(0.022, 0.026, 1.04, 0.058, 0.8),
    obsidianEdgeMat,
  );
  sFuller.position.y = 0.23;
  sword.add(sFuller);

  const kintsugiCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.25, 0.027),
    new THREE.Vector3(0.014, 0.52, 0.027),
    new THREE.Vector3(-0.016, 0.78, 0.025),
    new THREE.Vector3(0.012, 1.06, 0.022),
    new THREE.Vector3(0, 1.34, 0.012),
  ]);
  const veinFront = new THREE.Mesh(new THREE.TubeGeometry(kintsugiCurve, 18, 0.0075, 5, false), kintsugiGlowMat);
  const veinBack = veinFront.clone();
  veinBack.scale.z = -1;
  sword.add(veinFront, veinBack);

  sword.rotation.x = Math.PI * 0.42;

  // =========================================================================
  // 2. GREAT HAMMER — 黒曜金継ぎの破砕戦槌 (Sculpted Octagonal War Maul)
  // =========================================================================
  const hammer = new THREE.Group();

  // Tapered pole shaft with wrapped grip, gold collars & butt spike
  const hShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 1.56, 10), obsidianMat);
  hShaft.position.y = 0.72;
  hammer.add(hShaft);

  const hGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.031, 0.48, 10), gripWrapMat);
  hGrip.position.y = 0.16;
  hammer.add(hGrip);

  for (const cy of [-0.08, 0.42, 1.16, 1.34]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.055, 8), goldMat);
    collar.position.y = cy;
    hammer.add(collar);
  }
  const hButt = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.18, 6), goldMat);
  hButt.rotation.x = Math.PI;
  hButt.position.y = -0.17;
  hammer.add(hButt);

  // Sculpted beveled octagonal war maul head (ExtrudeGeometry)
  const hexShape = new THREE.Shape();
  const hw = 0.24;
  const hh = 0.21;
  const cut = 0.075;
  hexShape.moveTo(-hw + cut, -hh);
  hexShape.lineTo(hw - cut, -hh);
  hexShape.lineTo(hw, -hh + cut);
  hexShape.lineTo(hw, hh - cut);
  hexShape.lineTo(hw - cut, hh);
  hexShape.lineTo(-hw + cut, hh);
  hexShape.lineTo(-hw, hh - cut);
  hexShape.lineTo(-hw, -hh + cut);
  hexShape.closePath();

  const maulCoreGeo = new THREE.ExtrudeGeometry(hexShape, {
    depth: 0.76,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  maulCoreGeo.translate(0, 0, -0.38);

  const hHeadGroup = new THREE.Group();
  hHeadGroup.position.y = 1.54;
  hammer.add(hHeadGroup);

  const hCore = new THREE.Mesh(maulCoreGeo, obsidianMat);
  hHeadGroup.add(hCore);

  // Flared twin anvil striking faces (front +Z and back -Z) with gold rim collars
  const faceGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.11, 8);
  faceGeo.rotateX(Math.PI / 2);
  for (const sz of [-1, 1]) {
    const face = new THREE.Mesh(faceGeo, obsidianEdgeMat);
    face.position.z = sz * 0.42;
    face.rotation.z = Math.PI / 8;
    hHeadGroup.add(face);

    const goldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.06, 8), goldMat);
    goldBand.rotation.x = Math.PI / 2;
    goldBand.rotation.z = Math.PI / 8;
    goldBand.position.z = sz * 0.32;
    hHeadGroup.add(goldBand);

    // Subtle impact studs on striking face
    const stud = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), kintsugiGlowMat);
    stud.scale.set(1, 1, 0.5);
    stud.position.z = sz * 0.48;
    hHeadGroup.add(stud);
  }

  // Luminous golden kintsugi fracture belt wrapping the center of the maul head
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.09, 8), goldMat);
  belt.rotation.x = Math.PI / 2;
  belt.rotation.z = Math.PI / 8;
  hHeadGroup.add(belt);

  const coreSlit = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.055, 0.56), kintsugiGlowMat);
  hHeadGroup.add(coreSlit);

  // Sharp top finial spike on hammer crown
  const crownSpike = new THREE.Mesh(createTaperedBladeGeometry(0.05, 0.06, 0.28, 0.05, 0.5), goldMat);
  crownSpike.position.y = 0.21;
  hHeadGroup.add(crownSpike);

  hammer.rotation.x = Math.PI * 0.42;
  hammer.visible = false;

  // =========================================================================
  // 3. SPEAR — 黒曜金継ぎの穿空長槍 (Winged Obsidian Astral Lance)
  // =========================================================================
  const spear = new THREE.Group();

  // Long slender tapered shaft
  const pShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.022, 1.98, 10), obsidianMat);
  pShaft.position.y = 0.88;
  spear.add(pShaft);

  const pGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.027, 0.52, 10), gripWrapMat);
  pGrip.position.y = 0.35;
  spear.add(pGrip);

  // Tail counterweight ferrule
  const pFerrule = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24, 6), goldMat);
  pFerrule.rotation.x = Math.PI;
  pFerrule.position.y = -0.22;
  spear.add(pFerrule);

  // Decorative gold shaft rings
  for (const ry of [0.08, 0.62, 1.48, 1.78]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    spear.add(ring);
  }

  // Ornate crescent-winged spear cross-lug & miniature cursed-seal halo collar
  const wingLugShape = new THREE.Shape();
  wingLugShape.moveTo(-0.22, 0.14);
  wingLugShape.quadraticCurveTo(-0.11, -0.02, 0, -0.04);
  wingLugShape.quadraticCurveTo(0.11, -0.02, 0.22, 0.14);
  wingLugShape.lineTo(0.16, 0.16);
  wingLugShape.quadraticCurveTo(0.07, 0.04, 0, 0.06);
  wingLugShape.quadraticCurveTo(-0.07, 0.04, -0.16, 0.16);
  wingLugShape.closePath();

  const lugGeo = new THREE.ExtrudeGeometry(wingLugShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  lugGeo.translate(0, 0, -0.018);
  const pWingLug = new THREE.Mesh(lugGeo, goldMat);
  pWingLug.position.y = 1.82;
  spear.add(pWingLug);

  const pHalo = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.011, 6, 18), kintsugiGlowMat);
  pHalo.position.set(0, 1.88, 0);
  spear.add(pHalo);

  // Long razor-tapered obsidian leaf spearhead with golden kintsugi center spine
  const pBlade = new THREE.Mesh(
    createTaperedBladeGeometry(0.052, 0.115, 0.78, 0.056, 0.36),
    obsidianMat,
  );
  pBlade.position.y = 1.84;
  spear.add(pBlade);

  const pGoldSpine = new THREE.Mesh(
    createTaperedBladeGeometry(0.018, 0.032, 0.64, 0.064, 0.42),
    kintsugiGlowMat,
  );
  pGoldSpine.position.y = 1.85;
  spear.add(pGoldSpine);

  spear.rotation.x = Math.PI * 0.46;
  spear.visible = false;

  return { sword, hammer, spear };
}

/**
 * Builds a single sculpted, tapered, cambered 3D feather blade pointing along +X (length = 1.0, width = 1.0).
 * Uses ExtrudeGeometry with subtle bevels and a 3D concave camber curve so it catches IBL highlights cleanly.
 */
function createSculptedFeatherGeometry(jagged = false): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  if (jagged) {
    // Sleek razor-edged fallen/destruction pinion blade
    shape.quadraticCurveTo(0.24, 0.14, 0.52, 0.11);
    shape.lineTo(0.76, 0.055);
    shape.lineTo(1.0, 0.0);
    shape.lineTo(0.72, -0.09);
    shape.lineTo(0.64, -0.055); // subtle aerodynamic feather notch
    shape.quadraticCurveTo(0.32, -0.15, 0.0, 0.0);
  } else {
    // Graceful seraphic curved lancet feather
    shape.bezierCurveTo(0.2, 0.14, 0.56, 0.13, 1.0, 0.0);
    shape.bezierCurveTo(0.76, -0.075, 0.68, -0.055, 0.62, -0.08);
    shape.bezierCurveTo(0.36, -0.15, 0.14, -0.1, 0.0, 0.0);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 8,
  });

  // Center thickness & apply graceful 3D camber arch along +X -> curves slightly backward (-Z)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i) - 0.009;
    const archBack = -x * x * 0.18;
    const cup = -Math.abs(y) * 0.15;
    pos.setXYZ(i, x, y, z + archBack + cup);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildIrenaSculptedWings(): NonNullable<PlayerVisualRig['irenaWings']> {
  const wingsGroup = new THREE.Group();
  wingsGroup.position.set(0, 1.54, -0.22);

  const seraphFeatherGeo = createSculptedFeatherGeometry(false);
  const chaosBladeFeatherGeo = createSculptedFeatherGeometry(true);

  const leftFeatherMats: THREE.MeshStandardMaterial[] = [];
  const rightFeatherMats: THREE.MeshStandardMaterial[] = [];
  const leftAuraMats: THREE.MeshBasicMaterial[] = [];
  const rightAuraMats: THREE.MeshBasicMaterial[] = [];

  const leftRibMat = new THREE.MeshStandardMaterial({
    color: '#d4af37',
    emissive: '#926b17',
    emissiveIntensity: 0.55,
    metalness: 0.92,
    roughness: 0.18,
  });
  const rightRibMat = new THREE.MeshStandardMaterial({
    color: '#d4af37',
    emissive: '#b4861e',
    emissiveIntensity: 0.65,
    metalness: 0.94,
    roughness: 0.16,
  });

  const buildHalfWing = (side: -1 | 1) => {
    const isLeft = side === -1;
    const innerPivot = new THREE.Group();
    innerPivot.position.set(side * 0.14, 0.02, 0);

    const ribMat = isLeft ? leftRibMat : rightRibMat;
    const featherMats = isLeft ? leftFeatherMats : rightFeatherMats;
    const auraMats = isLeft ? leftAuraMats : rightAuraMats;
    const baseGeo = isLeft ? seraphFeatherGeo : chaosBladeFeatherGeo;

    // 1. Sculpted Arched Wing-Arm Bone (rises gracefully above shoulder, arches out to pinion apex)
    const innerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.34, 0.34, -0.14),
      new THREE.Vector3(side * 0.78, 0.74, -0.32),
      new THREE.Vector3(side * 1.12, 0.86, -0.44),
    ]);
    const innerArch = new THREE.Mesh(new THREE.TubeGeometry(innerCurve, 14, 0.042, 6, false), ribMat);
    innerPivot.add(innerArch);

    // Ornate geometric shoulder crest
    const shoulderCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), ribMat);
    shoulderCrest.scale.set(1.4, 0.75, 0.55);
    shoulderCrest.position.set(side * 0.2, 0.18, -0.08);
    innerPivot.add(shoulderCrest);

    // 2. Inner Wing Secondary Covert Feathers (2 overlapping tiers fanning down & outward)
    const secondaryCount = 7;
    for (let i = 0; i < secondaryCount; i++) {
      const u = i / (secondaryCount - 1); // 0 = near shoulder, 1 = near apex
      const pt = innerCurve.getPoint(0.18 + u * 0.8);
      const len = THREE.MathUtils.lerp(0.68, 1.38, Math.pow(u, 0.75));
      const width = THREE.MathUtils.lerp(0.85, 1.15, u);

      const fMat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? '#12151f' : '#d4af37',
        emissive: i % 2 === 0 ? '#1e1b18' : '#855c12',
        emissiveIntensity: 0.35,
        metalness: isLeft ? 0.35 : 0.78,
        roughness: isLeft ? 0.32 : 0.22,
      });
      featherMats.push(fMat);

      const fHolder = new THREE.Group();
      fHolder.position.copy(pt);
      // Mirror geometry horizontally for left wing (-1) while keeping smooth face winding via holder scale
      const fMesh = new THREE.Mesh(baseGeo, fMat);
      fMesh.scale.set(side * len, width, 1.0);
      if (isLeft) {
        fMat.side = THREE.DoubleSide;
      } else {
        // Right destruction wing gets glowing golden kintsugi quill spine rib down each feather!
        const quill = new THREE.Mesh(new THREE.BoxGeometry(len * 0.86, 0.018, 0.036), ribMat);
        quill.position.set(len * 0.44, 0, 0.005);
        fHolder.add(quill);
      }
      fHolder.add(fMesh);

      // Fan downward and gracefully backward (-Z) from the inner arch
      const fanAngle = THREE.MathUtils.lerp(-1.28, -0.42, u);
      fHolder.rotation.set(0.12 + u * 0.08, side * (0.24 + u * 0.14), side * fanAngle);
      innerPivot.add(fHolder);

      // Upper overlapping shorter mantle covert feather for lush 3D volume
      if (i % 2 === 0 || i === secondaryCount - 1) {
        const covMesh = new THREE.Mesh(baseGeo, fMat);
        covMesh.scale.set(side * len * 0.56, width * 0.9, 1.0);
        const covHolder = new THREE.Group();
        covHolder.position.copy(pt).add(new THREE.Vector3(0, 0.05, 0.055));
        covHolder.add(covMesh);
        covHolder.rotation.set(0.06, side * 0.18, side * (fanAngle + 0.18));
        innerPivot.add(covHolder);
      }
    }

    // 3. Outer Articulated Pinion Pivot (attached at apex of wing arch for fluid wave-flap!)
    const outerPivot = new THREE.Group();
    outerPivot.position.set(side * 1.12, 0.86, -0.44);
    innerPivot.add(outerPivot);

    const outerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.55, 0.12, -0.22),
      new THREE.Vector3(side * 1.12, -0.18, -0.46),
    ]);
    const outerArch = new THREE.Mesh(new THREE.TubeGeometry(outerCurve, 10, 0.032, 6, false), ribMat);
    outerPivot.add(outerArch);

    // 10 Dramatic Sweeping Primary Flight Feathers (soaring longest pinions at top, tapering smoothly downward)
    const primaryCount = 10;
    for (let i = 0; i < primaryCount; i++) {
      const u = i / (primaryCount - 1); // 0 = top soaring wingtip blade, 1 = lower trailing plume
      const anchorPt = outerCurve.getPoint(THREE.MathUtils.clamp(1.0 - u * 0.92, 0, 1));
      // Bell-curved dramatic length profile: top-outermost pinions are massive (~1.95m), sweeping smoothly
      const len = THREE.MathUtils.lerp(1.92, 1.05, Math.pow(u, 1.15)) + (i === 0 ? 0.25 : 0);
      const width = THREE.MathUtils.lerp(1.22, 0.85, u);

      const fMat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? '#12151f' : '#d4af37',
        emissive: i % 2 === 0 ? '#1e1b18' : '#855c12',
        emissiveIntensity: 0.35,
        metalness: isLeft ? 0.32 : 0.82,
        roughness: isLeft ? 0.28 : 0.2,
        side: isLeft ? THREE.DoubleSide : THREE.FrontSide,
      });
      featherMats.push(fMat);

      const fHolder = new THREE.Group();
      fHolder.position.copy(anchorPt).add(new THREE.Vector3(0, 0, -i * 0.015));

      const fMesh = new THREE.Mesh(baseGeo, fMat);
      fMesh.scale.set(side * len, width, 1.1);
      fHolder.add(fMesh);

      // Glowing golden kintsugi spine rib along primary blades
      const quill = new THREE.Mesh(new THREE.BoxGeometry(len * 0.88, 0.02, 0.038), ribMat);
      quill.position.set(side * len * 0.45, 0, 0.008);
      fHolder.add(quill);

      // Sweeping fan from upward-outward (+0.36 rad) down to graceful trailing (-1.16 rad), cupped backward (-Z)
      const fanAngle = THREE.MathUtils.lerp(0.36, -1.16, Math.pow(u, 0.88));
      const sweepBack = side * THREE.MathUtils.lerp(0.18, 0.44, u);
      fHolder.rotation.set(0.08 + u * 0.12, sweepBack, side * fanAngle);
      outerPivot.add(fHolder);
    }

    // 4. Floating Detached Chaos Energy Pinion Plumes (pure luminous celestial light on Left, gold-cracked void on Right)
    const energyPlumes = new THREE.Group();
    const plumeCount = 6;
    for (let i = 0; i < plumeCount; i++) {
      const u = i / (plumeCount - 1);
      const aMat = new THREE.MeshBasicMaterial({
        color: isLeft ? '#ffffff' : i % 2 === 0 ? '#f5d061' : '#38bdf8',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      auraMats.push(aMat);

      const pHolder = new THREE.Group();
      const angle = THREE.MathUtils.lerp(0.45, -0.95, u);
      const dist = THREE.MathUtils.lerp(1.45, 1.15, u);
      pHolder.position.set(
        side * (0.7 + Math.cos(angle) * dist),
        0.15 + Math.sin(angle) * dist,
        -0.38 - u * 0.32,
      );
      const pMesh = new THREE.Mesh(baseGeo, aMat);
      const pLen = THREE.MathUtils.lerp(1.35, 0.78, u);
      pMesh.scale.set(side * pLen, 1.35, 1.0);
      pHolder.add(pMesh);
      pHolder.rotation.set(0.1, side * 0.28, side * angle);
      energyPlumes.add(pHolder);
    }
    outerPivot.add(energyPlumes);

    return { innerPivot, outerPivot, energyPlumes };
  };

  const left = buildHalfWing(-1);
  const right = buildHalfWing(1);

  // 5. Chaos Asymmetry Halo & Kintsugi Spatial Fracture Arcs (replaces old rectangular crack planes)
  const chaosHaloGroup = new THREE.Group();
  chaosHaloGroup.position.set(0, 0.35, -0.35);

  const haloGoldMat = new THREE.MeshBasicMaterial({
    color: '#f5d061',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const haloWhiteMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // Broken asymmetrical twin divine halo arcs behind shoulders
  const leftArc = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.24, 24, 1, Math.PI * 0.55, Math.PI * 0.85),
    haloWhiteMat,
  );
  const rightArc = new THREE.Mesh(
    new THREE.RingGeometry(1.26, 1.33, 24, 1, -Math.PI * 0.42, Math.PI * 0.85),
    haloGoldMat,
  );
  chaosHaloGroup.add(leftArc, rightArc);

  // Jagged branching kintsugi spatial fracture lines radiating subtly behind the wing roots
  const crackLineMat = new THREE.LineBasicMaterial({
    color: '#fde047',
    transparent: true,
    opacity: 0.78,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const r0 = 0.85;
    const pts = [
      new THREE.Vector3(Math.cos(a) * r0, Math.sin(a) * r0, 0),
      new THREE.Vector3(Math.cos(a + 0.08) * (r0 + 0.45), Math.sin(a + 0.08) * (r0 + 0.45), -0.1),
      new THREE.Vector3(Math.cos(a - 0.05) * (r0 + 0.95), Math.sin(a - 0.05) * (r0 + 0.95), -0.18),
    ];
    chaosHaloGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), crackLineMat));
  }
  chaosHaloGroup.visible = false;

  wingsGroup.add(left.innerPivot, right.innerPivot, chaosHaloGroup);
  wingsGroup.visible = false;

  return {
    group: wingsGroup,
    leftWing: left.innerPivot,
    rightWing: right.innerPivot,
    leftOuterWing: left.outerPivot,
    rightOuterWing: right.outerPivot,
    leftFeatherMats,
    rightFeatherMats,
    leftRibMat,
    rightRibMat,
    leftAuraMats,
    rightAuraMats,
    leftEnergyPlumes: left.energyPlumes,
    rightEnergyPlumes: right.energyPlumes,
    chaosHaloGroup,
  };
}

/**
 * Generates a smooth, lenticular (curved diamond-ribbon) tapered 3D hair lock along a 3D curve.
 * Looks like real layered anime hair strands rather than boxes or cylindrical tubes.
 */
function createHairStrandGeometry(
  points: THREE.Vector3[],
  baseWidth: number,
  baseThickness: number,
  radialUpHint: THREE.Vector3,
  segments = 14,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const center = curve.getPoint(u);
    curve.getTangent(u, tangent).normalize();

    // Build stable ribbon frame facing outward along radialUpHint
    side.crossVectors(radialUpHint, tangent);
    if (side.lengthSq() < 1e-4) {
      side.set(1, 0, 0);
    } else {
      side.normalize();
    }
    normal.crossVectors(tangent, side).normalize();

    // Full near root/mid, then gracefully tapering to a fine hair tip
    const widthProfile =
      u < 0.15
        ? THREE.MathUtils.lerp(0.55, 1.0, u / 0.15)
        : Math.pow(1.0 - (u - 0.15) / 0.85, 0.72);
    const w = Math.max(0.002, baseWidth * widthProfile);
    const t = Math.max(0.0015, baseThickness * widthProfile);

    // 4-point lenticular cross-section: left edge, outer ridge, right edge, inner ridge
    const pLeft = center.clone().addScaledVector(side, -w);
    const pOuter = center.clone().addScaledVector(normal, t);
    const pRight = center.clone().addScaledVector(side, w);
    const pInner = center.clone().addScaledVector(normal, -t * 0.7);

    positions.push(
      pLeft.x, pLeft.y, pLeft.z,
      pOuter.x, pOuter.y, pOuter.z,
      pRight.x, pRight.y, pRight.z,
      pInner.x, pInner.y, pInner.z,
    );

    if (i < segments) {
      const base = i * 4;
      const next = (i + 1) * 4;
      for (let s = 0; s < 4; s++) {
        const sn = (s + 1) % 4;
        indices.push(base + s, base + sn, next + sn);
        indices.push(base + s, next + sn, next + s);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Dedicated slender, graceful feminine 3D character rig for Irena ("いれーな / irena_oc"),
 * inspired by Elaina (魔女の旅々) fused with Jujutsu obsidian & kintsugi craft.
 */
function buildIrenaCharacterRig(
  shadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): PlayerVisualRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const cast = !isSoftwareGl;

  // Matte-biased natural cloth/hair/skin materials + restrained crisp gold & obsidian accents
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#f2d8c5',
    roughness: 0.86,
    metalness: 0.0,
  });
  const coatMat = new THREE.MeshStandardMaterial({
    color: '#11131b',
    roughness: 0.88,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const innerCoatMat = new THREE.MeshStandardMaterial({
    color: '#1d2130',
    roughness: 0.88,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const whiteCollarMat = new THREE.MeshStandardMaterial({
    color: '#f1f3f8',
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: '#1e1b2e',
    roughness: 0.84,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const stockingMat = new THREE.MeshStandardMaterial({
    color: '#151722',
    roughness: 0.86,
    metalness: 0.03,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: '#12131a',
    roughness: 0.62,
    metalness: 0.14,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: '#cfd4e0', // Ash-silver (シルバーアッシュ)
    roughness: 0.78,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const hairInnerMat = new THREE.MeshStandardMaterial({
    color: '#b5bccb', // Slightly deeper ash-silver for layered depth
    roughness: 0.82,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#d9b44a',
    emissive: '#7d5a12',
    emissiveIntensity: 0.28,
    roughness: 0.24,
    metalness: 0.9,
  });
  const obsidianJewelMat = new THREE.MeshStandardMaterial({
    color: '#10131e',
    roughness: 0.18,
    metalness: 0.85,
  });
  const eyeIrisMat = new THREE.MeshStandardMaterial({
    color: '#6b72d6',
    emissive: '#4338ca',
    emissiveIntensity: 0.3,
    roughness: 0.35,
    metalness: 0.08,
  });
  const lashMat = new THREE.MeshStandardMaterial({
    color: '#181822',
    roughness: 0.9,
    metalness: 0.0,
  });

  // =========================================================================
  // 1. SLENDER FEMININE LEGS & HEELED ANKLE BOOTS (Hip Pivot at y = 0.96)
  // =========================================================================
  const makeIrenaLeg = (sx: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(sx, 0.96, 0);

    // Tapered thigh & calf in black tights
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.064, 0.44, 12), stockingMat);
    thigh.position.y = -0.22;
    thigh.castShadow = cast;
    g.add(thigh);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.061, 0.044, 0.38, 12), stockingMat);
    calf.position.y = -0.61;
    calf.castShadow = cast;
    g.add(calf);

    // Sleek dark leather mid-ankle boot with dainty heel & gold buckle ring
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.18, 12), bootMat);
    bootShaft.position.y = -0.82;
    g.add(bootShaft);

    const bootGoldRing = new THREE.Mesh(new THREE.TorusGeometry(0.053, 0.007, 6, 14), goldMat);
    bootGoldRing.rotation.x = Math.PI / 2;
    bootGoldRing.position.y = -0.74;
    g.add(bootGoldRing);

    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), bootMat);
    foot.scale.set(0.82, 0.62, 1.85);
    foot.position.set(0, -0.92, 0.048);
    g.add(foot);

    const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.065, 8), bootMat);
    heel.position.set(0, -0.925, -0.04);
    g.add(heel);

    return g;
  };
  const leftLeg = makeIrenaLeg(-0.112);
  const rightLeg = makeIrenaLeg(0.112);
  bodyGroup.add(leftLeg, rightLeg);

  // =========================================================================
  // 2. SCULPTED SLENDER TORSO, CINCHED WAIST & A-LINE LONG BLACK COAT
  // =========================================================================
  // Continuous LatheGeometry profile from calf hem (y=0.30) through cinched waist (y=1.18) to delicate shoulders (y=1.60)
  const coatProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.41, 0.30),  // Flared A-line coat hem
    new THREE.Vector2(0.36, 0.48),
    new THREE.Vector2(0.29, 0.70),
    new THREE.Vector2(0.22, 0.90),
    new THREE.Vector2(0.17, 1.03),  // Graceful hip curve
    new THREE.Vector2(0.116, 1.18), // Cinched slender waist
    new THREE.Vector2(0.145, 1.32),
    new THREE.Vector2(0.172, 1.44), // Subtle feminine bust/chest contour
    new THREE.Vector2(0.158, 1.54),
    new THREE.Vector2(0.115, 1.60), // Delicate upper neckline shoulder slope
  ];
  const coatLatheGeo = new THREE.LatheGeometry(coatProfile, 24);
  const coatMesh = new THREE.Mesh(coatLatheGeo, coatMat);
  coatMesh.scale.set(1.06, 1.0, 0.78);
  coatMesh.castShadow = cast;
  coatMesh.receiveShadow = cast;
  bodyGroup.add(coatMesh);

  // Inner subtle charcoal skirt lining peek slightly below hem for layered dress volume
  const liningGeo = new THREE.CylinderGeometry(0.18, 0.37, 0.68, 20, 1, true);
  const lining = new THREE.Mesh(liningGeo, innerCoatMat);
  lining.scale.set(1.02, 1.0, 0.76);
  lining.position.y = 0.62;
  bodyGroup.add(lining);

  // Delicate Golden Kintsugi Hem Trim encircling the A-line coat bottom
  const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.412, 0.0085, 8, 32), goldMat);
  hemTrim.rotation.x = Math.PI / 2;
  hemTrim.scale.set(1.06, 0.78, 1.0);
  hemTrim.position.y = 0.305;
  bodyGroup.add(hemTrim);

  // Fine asymmetrical golden kintsugi seam line running up the front coat panel
  const coatSeamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 1.46, 0.138),
    new THREE.Vector3(0.006, 1.18, 0.095),
    new THREE.Vector3(-0.012, 0.88, 0.178),
    new THREE.Vector3(0.018, 0.56, 0.265),
    new THREE.Vector3(0.0, 0.31, 0.322),
  ]);
  const coatSeam = new THREE.Mesh(
    new THREE.TubeGeometry(coatSeamCurve, 22, 0.0065, 6, false),
    goldMat,
  );
  bodyGroup.add(coatSeam);

  // Secondary diagonal kintsugi crack accent on lower right coat skirt
  const skirtCrackCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.12, 0.72, 0.185),
    new THREE.Vector3(0.21, 0.56, 0.20),
    new THREE.Vector3(0.29, 0.39, 0.21),
    new THREE.Vector3(0.34, 0.31, 0.20),
  ]);
  const skirtCrack = new THREE.Mesh(
    new THREE.TubeGeometry(skirtCrackCurve, 12, 0.0055, 5, false),
    goldMat,
  );
  bodyGroup.add(skirtCrack);

  // Cinched Waist Belt + Ornate Gold Buckle + Flowing Side Ribbon Sash
  const waistBelt = new THREE.Mesh(new THREE.TorusGeometry(0.123, 0.016, 8, 24), ribbonMat);
  waistBelt.rotation.x = Math.PI / 2;
  waistBelt.scale.set(1.06, 0.82, 1.0);
  waistBelt.position.y = 1.18;
  bodyGroup.add(waistBelt);

  const beltBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), goldMat);
  beltBuckle.scale.set(1.25, 0.9, 0.45);
  beltBuckle.position.set(0, 1.18, 0.106);
  bodyGroup.add(beltBuckle);

  // Crisp White Witch Collar (白襟 — sculpted pointed shoulder capelet + upturned neck collar)
  const collarGroup = new THREE.Group();
  collarGroup.position.set(0, 1.56, 0);

  // Upturned white neck collar ring
  const neckCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.115, 0.09, 18, 1, true),
    whiteCollarMat,
  );
  neckCollar.position.y = 0.045;
  collarGroup.add(neckCollar);

  // Wide pointed white witch lapel shawl draping gracefully over shoulders & chest V
  const lapelGeo = new THREE.ConeGeometry(0.26, 0.15, 18, 1, true);
  const lapel = new THREE.Mesh(lapelGeo, whiteCollarMat);
  lapel.scale.set(1.12, 1.0, 0.88);
  lapel.position.set(0, -0.025, 0.01);
  collarGroup.add(lapel);

  // Subtle gold hairline edging around the white collar hem
  const collarGoldEdge = new THREE.Mesh(new THREE.TorusGeometry(0.258, 0.0055, 6, 26), goldMat);
  collarGoldEdge.rotation.x = Math.PI / 2;
  collarGoldEdge.scale.set(1.12, 0.88, 1.0);
  collarGoldEdge.position.set(0, -0.098, 0.01);
  collarGroup.add(collarGoldEdge);

  // Crisp white V-front jabot placket peeking beneath the chest brooch
  const jabotShape = new THREE.Shape();
  jabotShape.moveTo(0, -0.18);
  jabotShape.lineTo(-0.068, 0.02);
  jabotShape.lineTo(0.068, 0.02);
  jabotShape.closePath();
  const jabot = new THREE.Mesh(
    new THREE.ExtrudeGeometry(jabotShape, { depth: 0.014, bevelEnabled: false }),
    whiteCollarMat,
  );
  jabot.position.set(0, -0.01, 0.125);
  jabot.rotation.x = -0.14;
  collarGroup.add(jabot);

  bodyGroup.add(collarGroup);

  // Ornate Chest Gold Brooch (胸元の金ブローチ) + Twin Short Ribbon Tails (Elaina homage)
  const broochGroup = new THREE.Group();
  broochGroup.position.set(0, 1.495, 0.152);
  const broochFrame = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), goldMat);
  broochFrame.scale.set(0.88, 1.22, 0.38);
  broochGroup.add(broochFrame);
  const broochGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), obsidianJewelMat);
  broochGem.scale.set(0.85, 1.15, 0.52);
  broochGem.position.z = 0.008;
  broochGroup.add(broochGem);

  // Twin petite dark bow wings & hanging ribbon tails under brooch
  for (const dir of [-1, 1]) {
    const bowLoop = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.078, 5), ribbonMat);
    bowLoop.rotation.z = dir * Math.PI * 0.44;
    bowLoop.scale.set(1.0, 1.0, 0.35);
    bowLoop.position.set(dir * 0.042, -0.012, -0.006);
    broochGroup.add(bowLoop);

    const ribbonTail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.12, 0.008), ribbonMat);
    ribbonTail.position.set(dir * 0.025, -0.075, -0.006);
    ribbonTail.rotation.z = dir * 0.24;
    broochGroup.add(ribbonTail);
  }
  bodyGroup.add(broochGroup);

  // =========================================================================
  // 3. DELICATE SLENDER ARMS WITH FLARED BELL WITCH SLEEVES & KINTSUGI CUFFS
  // =========================================================================
  const makeIrenaArm = (sx: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(sx, 1.54, 0);

    // Softly sculpted narrow shoulder cap
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), coatMat);
    shoulder.scale.set(0.95, 0.9, 0.92);
    g.add(shoulder);

    // Slender upper arm sleeve
    const upperSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.046, 0.28, 10), coatMat);
    upperSleeve.position.y = -0.15;
    upperSleeve.castShadow = cast;
    g.add(upperSleeve);

    // Gracefully flared witch bell-sleeve forearm
    const bellSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.088, 0.28, 12, 1, true), coatMat);
    bellSleeve.position.y = -0.41;
    bellSleeve.castShadow = cast;
    g.add(bellSleeve);

    // Crisp white inner blouse cuff peeking beneath the bell sleeve
    const whiteCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.068, 0.07, 12), whiteCollarMat);
    whiteCuff.position.y = -0.535;
    g.add(whiteCuff);

    // Fine gold kintsugi cuff trim ring around sleeve hem
    const cuffGold = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.0065, 6, 16), goldMat);
    cuffGold.rotation.x = Math.PI / 2;
    cuffGold.position.y = -0.548;
    g.add(cuffGold);

    // Delicate slender wrist & small sculpted hand
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.06, 8), skinMat);
    wrist.position.y = -0.56;
    g.add(wrist);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
    hand.scale.set(0.82, 1.15, 0.72);
    hand.position.y = -0.605;
    g.add(hand);

    return g;
  };
  const leftArm = makeIrenaArm(-0.228);
  const rightArm = makeIrenaArm(0.228);
  bodyGroup.add(leftArm, rightArm);

  // Weapon Anchor on Right Hand (exact z = 0.08 baseline for PlayerController animations)
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0, -0.60, 0.08);
  rightArm.add(weaponAnchor);

  const weaponModes = buildIrenaMorphWeapons();
  weaponAnchor.add(weaponModes.sword, weaponModes.hammer, weaponModes.spear);

  // =========================================================================
  // 4. REFINED ANIME HEAD & MULTI-LAYERED ASH-SILVER LONG HAIR (灰銀のロングヘア)
  // =========================================================================
  // Slender neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.056, 0.16, 10), skinMat);
  neck.position.y = 1.66;
  bodyGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.835, 0.01);
  bodyGroup.add(headGroup);

  // Sculpted feminine oval head with gentle anime chin taper
  const headGeo = new THREE.SphereGeometry(0.172, 20, 16);
  const hPos = headGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    let x = hPos.getX(i);
    let y = hPos.getY(i);
    let z = hPos.getZ(i);
    if (y < 0) {
      const chinT = Math.min(1, -y / 0.172);
      // Taper jaw gently toward delicate chin
      const pinch = 1.0 - chinT * 0.24;
      x *= pinch;
      z *= 1.0 - chinT * 0.12;
      y *= 1.06;
    }
    hPos.setXYZ(i, x * 0.94, y, z * 0.96);
  }
  headGeo.computeVertexNormals();
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = cast;
  headGroup.add(headMesh);

  // Delicate Anime Eyes (violet-blue irises + dark lashes + white catchlights)
  for (const ex of [-0.056, 0.056]) {
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeIrisMat);
    iris.scale.set(0.88, 1.15, 0.35);
    iris.position.set(ex, -0.012, 0.156);
    iris.rotation.y = ex * 1.4;
    headGroup.add(iris);

    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.008, 0.012), lashMat);
    lash.position.set(ex, 0.012, 0.162);
    lash.rotation.y = ex * 1.4;
    lash.rotation.z = -Math.sign(ex) * 0.08;
    headGroup.add(lash);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), whiteCollarMat);
    glint.position.set(ex + 0.008, -0.003, 0.166);
    headGroup.add(glint);
  }

  // Sculpted Ash-Silver Hair Crown Cap
  const crownGeo = new THREE.SphereGeometry(0.184, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const crown = new THREE.Mesh(crownGeo, hairMat);
  crown.scale.set(0.99, 1.04, 1.03);
  crown.position.set(0, 0.018, -0.012);
  crown.castShadow = cast;
  headGroup.add(crown);

  // Subtle decorative tiny gold hair clip on her left temple
  const hairClip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.012, 0.015), goldMat);
  hairClip.position.set(-0.145, 0.055, 0.095);
  hairClip.rotation.set(0, -0.65, 0.25);
  headGroup.add(hairClip);

  // A. Front Bangs (7 sculpted curved tapered strands sweeping across forehead)
  const bangConfigs: { x0: number; xEnd: number; len: number; w: number; zOut: number }[] = [
    { x0: 0.0, xEnd: -0.018, len: 0.185, w: 0.032, zOut: 0.182 },
    { x0: -0.038, xEnd: -0.062, len: 0.195, w: 0.034, zOut: 0.176 },
    { x0: 0.038, xEnd: 0.062, len: 0.195, w: 0.034, zOut: 0.176 },
    { x0: -0.082, xEnd: -0.115, len: 0.215, w: 0.036, zOut: 0.156 },
    { x0: 0.082, xEnd: 0.115, len: 0.215, w: 0.036, zOut: 0.156 },
    { x0: -0.12, xEnd: -0.148, len: 0.24, w: 0.035, zOut: 0.12 },
    { x0: 0.12, xEnd: 0.148, len: 0.24, w: 0.035, zOut: 0.12 },
  ];
  for (let i = 0; i < bangConfigs.length; i++) {
    const b = bangConfigs[i];
    const pts = [
      new THREE.Vector3(b.x0 * 0.45, 0.175, 0.05),
      new THREE.Vector3(b.x0, 0.12, b.zOut * 0.94),
      new THREE.Vector3(THREE.MathUtils.lerp(b.x0, b.xEnd, 0.6), 0.04, b.zOut + 0.01),
      new THREE.Vector3(b.xEnd, 0.175 - b.len, b.zOut * 0.92),
    ];
    const bGeo = createHairStrandGeometry(pts, b.w, 0.016, new THREE.Vector3(b.x0, 0.2, 1).normalize(), 10);
    const bMesh = new THREE.Mesh(bGeo, i % 2 === 0 ? hairMat : hairInnerMat);
    headGroup.add(bMesh);
  }

  // B. Face-Framing Side Locks (サイドの垂れ髪 — 2 graceful S-curved locks per side)
  for (const side of [-1, 1]) {
    // Inner cheek-hugging lock draping over collar/chest
    const innerPts = [
      new THREE.Vector3(side * 0.12, 0.14, 0.03),
      new THREE.Vector3(side * 0.175, 0.01, 0.095),
      new THREE.Vector3(side * 0.165, -0.18, 0.125),
      new THREE.Vector3(side * 0.14, -0.38, 0.145),
      new THREE.Vector3(side * 0.125, -0.56, 0.14),
    ];
    const innerGeo = createHairStrandGeometry(
      innerPts,
      0.044,
      0.02,
      new THREE.Vector3(side * 0.7, 0, 0.7).normalize(),
      14,
    );
    const innerLock = new THREE.Mesh(innerGeo, hairMat);
    innerLock.castShadow = cast;
    headGroup.add(innerLock);

    // Outer temple lock curving gracefully past shoulder
    const outerPts = [
      new THREE.Vector3(side * 0.14, 0.12, -0.02),
      new THREE.Vector3(side * 0.205, -0.04, 0.02),
      new THREE.Vector3(side * 0.215, -0.26, 0.045),
      new THREE.Vector3(side * 0.23, -0.50, 0.03),
      new THREE.Vector3(side * 0.245, -0.70, -0.02),
    ];
    const outerGeo = createHairStrandGeometry(
      outerPts,
      0.048,
      0.022,
      new THREE.Vector3(side, 0, 0.25).normalize(),
      14,
    );
    const outerLock = new THREE.Mesh(outerGeo, hairInnerMat);
    outerLock.castShadow = cast;
    headGroup.add(outerLock);
  }

  // C. Flowing Multi-Layered Back Long Hair (背中に流れる複数の毛束 — 11 layered ash-silver strands!)
  // Carefully routed at z = -0.17..-0.24 so it drapes cleanly over her coat while staying clear of irenaRing (-0.50) & irenaWings
  const backOuterCount = 7;
  for (let i = 0; i < backOuterCount; i++) {
    const u = (i / (backOuterCount - 1)) * 2 - 1; // -1 (left) to +1 (right)
    const archLen = 1.06 - Math.abs(u) * 0.18; // Graceful V/U-shaped long hair silhouette
    const sway = Math.sin(u * 2.4) * 0.03;
    const xTop = u * 0.135;
    const xMid = u * 0.21 + sway;
    const xBot = u * 0.30 + sway * 1.4;
    const zCurve = -0.155 - (1 - Math.abs(u) * 0.35) * 0.045;

    const pts = [
      new THREE.Vector3(xTop * 0.65, 0.145, -0.07),
      new THREE.Vector3(xTop, 0.02, zCurve),
      new THREE.Vector3(xMid * 0.85, -archLen * 0.32, zCurve - 0.025),
      new THREE.Vector3(xMid, -archLen * 0.68, zCurve - 0.055),
      new THREE.Vector3(xBot, -archLen, zCurve - 0.09),
    ];
    const strandGeo = createHairStrandGeometry(
      pts,
      0.068 - Math.abs(u) * 0.012,
      0.024,
      new THREE.Vector3(u * 0.45, 0.1, -1).normalize(),
      16,
    );
    const strand = new THREE.Mesh(strandGeo, i % 2 === 0 ? hairMat : hairInnerMat);
    strand.castShadow = cast;
    headGroup.add(strand);
  }

  // Secondary upper-back overlapping feathered hair layer for rich silky volume
  const backInnerCount = 4;
  for (let i = 0; i < backInnerCount; i++) {
    const u = ((i + 0.5) / backInnerCount) * 2 - 1;
    const len = 0.72 - Math.abs(u) * 0.1;
    const pts = [
      new THREE.Vector3(u * 0.08, 0.16, -0.08),
      new THREE.Vector3(u * 0.14, 0.02, -0.195),
      new THREE.Vector3(u * 0.19, -len * 0.52, -0.225),
      new THREE.Vector3(u * 0.24, -len, -0.255),
    ];
    const layerGeo = createHairStrandGeometry(
      pts,
      0.058,
      0.02,
      new THREE.Vector3(u * 0.35, 0.1, -1).normalize(),
      12,
    );
    const layerMesh = new THREE.Mesh(layerGeo, hairMat);
    headGroup.add(layerMesh);
  }

  // =========================================================================
  // 5. EXISTING BACK RING (irenaRing) & SCULPTED WINGS (buildIrenaSculptedWings)
  // =========================================================================
  // Positioned cleanly behind her flowing long hair with zero clipping
  const irenaRing = new THREE.Group();
  irenaRing.position.set(0, 1.48, -0.50);
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.036, 8, 28),
    new THREE.MeshStandardMaterial({ color: '#11131a', roughness: 0.26, metalness: 0.82 }),
  );
  const goldInner = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.02, 6, 6),
    new THREE.MeshStandardMaterial({
      color: '#f5d061',
      emissive: '#b4861e',
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.92,
    }),
  );
  irenaRing.add(outerRing, goldInner);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const shard = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? '#11131a' : '#d4af37',
        emissive: i % 2 === 0 ? '#000000' : '#a16207',
        emissiveIntensity: 0.5,
        metalness: 0.86,
        roughness: 0.22,
      }),
    );
    shard.position.set(Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0);
    irenaRing.add(shard);
  }
  bodyGroup.add(irenaRing);

  // Attach existing sculpted multi-layered creation/chaos wings (untouched geometry & animation)
  const irenaWings = buildIrenaSculptedWings();
  irenaWings.group.position.set(0, 1.48, -0.25);
  bodyGroup.add(irenaWings.group);

  // Ground Cursed Energy Aura Ring & Contact Shadow
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.8, 28),
    new THREE.MeshBasicMaterial({
      color: '#d4af37',
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.07;
  root.add(auraRing);

  const contactShadow = makeContactShadow(shadowTex, 0.88);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponAnchor,
    weaponModes,
    irenaRing,
    irenaWings,
    auraRing,
    contactShadow,
  };
}

export function buildPlayerModel(
  charId: string,
  shadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): PlayerVisualRig {
  if (charId === 'irena_oc') {
    return buildIrenaCharacterRig(shadowTex, isSoftwareGl);
  }

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: '#e6c3a8', roughness: 0.86, metalness: 0.0 });
  const darkBootMat = new THREE.MeshStandardMaterial({ color: '#13151b', roughness: 0.78, metalness: 0.06 });

  // Palette per character
  const palettes: Record<
    string,
    { coat: string; accent: string; pants: string; hair: string; aura: string }
  > = {
    yuji: { coat: '#192238', accent: '#c82333', pants: '#151c2e', hair: '#e89ba0', aura: '#38bdf8' },
    megumi: { coat: '#141a2b', accent: '#2563eb', pants: '#111624', hair: '#0f131a', aura: '#3b82f6' },
    gojo: { coat: '#121622', accent: '#1e293b', pants: '#0f121b', hair: '#e2e8f0', aura: '#60a5fa' },
    sukuna: { coat: '#e6e2dc', accent: '#18181b', pants: '#18181b', hair: '#d97b7f', aura: '#ef4444' },
    toji: { coat: '#18181c', accent: '#7e22ce', pants: '#e5e7eb', hair: '#111318', aura: '#a855f7' },
    irena_oc: { coat: '#0e1017', accent: '#f8fafc', pants: '#0b0d13', hair: '#e5e7eb', aura: '#d4af37' },
  };
  const pal = palettes[charId] ?? palettes.yuji;

  const coatMat = new THREE.MeshStandardMaterial({
    color: pal.coat,
    roughness: charId === 'irena_oc' ? 0.78 : 0.86,
    metalness: charId === 'irena_oc' ? 0.08 : 0.03,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: pal.accent,
    roughness: 0.8,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pal.pants,
    roughness: 0.88,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: pal.hair,
    roughness: 0.82,
    metalness: 0.04,
  });

  // Legs (articulated from hip)
  const makeLeg = (sx: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(sx, 0.92, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.72, 10), pantsMat);
    thigh.position.y = -0.36;
    thigh.castShadow = !isSoftwareGl;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.34), darkBootMat);
    boot.position.set(0, -0.8, 0.05);
    g.add(thigh, boot);
    return g;
  };
  const leftLeg = makeLeg(-0.19);
  const rightLeg = makeLeg(0.19);
  bodyGroup.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.76, 0.32), coatMat);
  torso.position.y = 1.32;
  torso.castShadow = !isSoftwareGl;
  bodyGroup.add(torso);

  // Coat tail / kimono sash / hoodie / white collar accents
  if (charId === 'irena_oc') {
    // Long obsidian coat tail + crisp white collar + gold clasp
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.85, 8, 1, true), coatMat);
    tail.material = coatMat.clone();
    tail.material.side = THREE.DoubleSide;
    tail.position.y = 0.72;
    bodyGroup.add(tail);

    const whiteCollar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.065, 8, 16), accentMat);
    whiteCollar.rotation.x = Math.PI / 2;
    whiteCollar.position.y = 1.7;
    bodyGroup.add(whiteCollar);

    const goldTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.66, 0.35),
      new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.9, roughness: 0.2 }),
    );
    goldTrim.position.y = 1.32;
    bodyGroup.add(goldTrim);
  } else if (charId === 'yuji') {
    const hoodie = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.08, 8, 14), accentMat);
    hoodie.rotation.x = Math.PI / 2;
    hoodie.position.set(0, 1.69, -0.02);
    bodyGroup.add(hoodie);
  } else if (charId === 'sukuna') {
    const obi = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.36), accentMat);
    obi.position.y = 1.02;
    bodyGroup.add(obi);
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.65, 0.35), accentMat);
    lapel.position.y = 1.38;
    bodyGroup.add(lapel);
  } else if (charId === 'toji') {
    // Purple Inventory Curse coiled over torso
    const wormMat = new THREE.MeshStandardMaterial({ color: '#7e22ce', roughness: 0.45, metalness: 0.15 });
    const worm = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.11, 8, 18), wormMat);
    worm.position.set(0.02, 1.34, 0);
    worm.rotation.set(0.65, 0.3, 0.6);
    bodyGroup.add(worm);
  }

  // Head + Hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skinMat);
  head.position.y = 1.94;
  head.castShadow = !isSoftwareGl;
  bodyGroup.add(head);

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), hairMat);
  hairCrown.position.y = 1.97;
  bodyGroup.add(hairCrown);

  if (charId === 'gojo') {
    // Black blindfold + spiky silver hair
    const blindfold = new THREE.Mesh(
      new THREE.CylinderGeometry(0.232, 0.232, 0.11, 16),
      new THREE.MeshStandardMaterial({ color: '#090b10', roughness: 0.8 }),
    );
    blindfold.position.y = 1.96;
    bodyGroup.add(blindfold);
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 5), hairMat);
      const a = (i / 6) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.11, 2.22, Math.sin(a) * 0.11);
      spike.rotation.z = -Math.cos(a) * 0.28;
      spike.rotation.x = Math.sin(a) * 0.28;
      bodyGroup.add(spike);
    }
  } else if (charId === 'megumi') {
    for (let i = 0; i < 7; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 5), hairMat);
      const a = (i / 7) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.16, 2.15, Math.sin(a) * 0.16);
      spike.rotation.z = -Math.cos(a) * 0.6;
      spike.rotation.x = Math.sin(a) * 0.6;
      bodyGroup.add(spike);
    }
  } else if (charId === 'irena_oc') {
    // Flowing long silver-white back hair silhouette
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.72, 0.12), hairMat);
    backHair.position.set(0, 1.65, -0.2);
    bodyGroup.add(backHair);
  }

  // Arms
  const makeArm = (sx: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(sx, 1.6, 0);
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.085, 0.58, 8),
      charId === 'toji' ? skinMat : coatMat,
    );
    sleeve.position.y = -0.28;
    sleeve.castShadow = !isSoftwareGl;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), skinMat);
    hand.position.y = -0.62;
    g.add(sleeve, hand);
    return g;
  };
  const leftArm = makeArm(-0.37);
  const rightArm = makeArm(0.37);
  bodyGroup.add(leftArm, rightArm);

  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0, -0.62, 0.08);
  rightArm.add(weaponAnchor);

  // Character-specific special attachments
  let weaponModes: PlayerVisualRig['weaponModes'];
  let irenaRing: THREE.Group | undefined;
  let irenaWings: PlayerVisualRig['irenaWings'];
  let gojoInfinitySphere: THREE.Mesh | undefined;

  if (charId === 'irena_oc') {
    weaponModes = buildIrenaMorphWeapons();
    weaponAnchor.add(weaponModes.sword, weaponModes.hammer, weaponModes.spear);

    // Obsidian & Kintsugi Gold rotating geometric ring behind back
    irenaRing = new THREE.Group();
    irenaRing.position.set(0, 1.48, -0.45);
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.04, 6, 24),
      new THREE.MeshStandardMaterial({ color: '#11131a', roughness: 0.25, metalness: 0.8 }),
    );
    const goldInner = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.022, 6, 6),
      new THREE.MeshStandardMaterial({
        color: '#f5d061',
        emissive: '#b4861e',
        emissiveIntensity: 0.7,
        roughness: 0.2,
        metalness: 0.92,
      }),
    );
    irenaRing.add(outerRing, goldInner);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.09, 0),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? '#11131a' : '#d4af37',
          emissive: i % 2 === 0 ? '#000000' : '#a16207',
          emissiveIntensity: 0.5,
          metalness: 0.85,
          roughness: 0.2,
        }),
      );
      shard.position.set(Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0);
      irenaRing.add(shard);
    }
    bodyGroup.add(irenaRing);

    // Sculpted Multi-Layered Seraphic Creation / Chaos Asymmetry Wings
    irenaWings = buildIrenaSculptedWings();
    bodyGroup.add(irenaWings.group);
  } else if (charId === 'toji') {
    // Inverted Spear of Heaven / Playful Cloud style weapon in hand
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.92, 0.04),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.18 }),
    );
    blade.position.y = 0.48;
    blade.rotation.x = Math.PI * 0.45;
    weaponAnchor.add(blade);
  } else if (charId === 'gojo') {
    gojoInfinitySphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 20, 14),
      new THREE.MeshBasicMaterial({
        color: '#60a5fa',
        transparent: true,
        opacity: 0.08,
        wireframe: true,
        depthWrite: false,
      }),
    );
    gojoInfinitySphere.position.y = 1.15;
    bodyGroup.add(gojoInfinitySphere);
  }

  // Ground Cursed Energy Aura Ring
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 0.85, 24),
    new THREE.MeshBasicMaterial({
      color: pal.aura,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.07;
  root.add(auraRing);

  const contactShadow = makeContactShadow(shadowTex, 0.95);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponAnchor,
    weaponModes,
    irenaRing,
    irenaWings,
    gojoInfinitySphere,
    auraRing,
    contactShadow,
  };
}

function buildCurseMiasmaAura(accentHex: string, scaleRadius = 1.0): THREE.Group {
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

function addFangedMaw(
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

function addClawedHand(parent: THREE.Group, tipY: number, clawMat: THREE.Material, clawLen = 0.24): void {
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
