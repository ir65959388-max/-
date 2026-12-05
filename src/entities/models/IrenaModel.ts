import * as THREE from 'three';
import { PlayerVisualRig, makeContactShadow, createTaperedBladeGeometry, createSculptedFeatherGeometry, createHairStrandGeometry } from './ModelPrimitives';

export function buildIrenaMorphWeapons(): {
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

export function buildIrenaSculptedWings(): NonNullable<PlayerVisualRig['irenaWings']> {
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
 * Dedicated slender, graceful feminine 3D character rig for Irena ("いれーな / irena_oc"),
 * inspired by Elaina (魔女の旅々) fused with Jujutsu obsidian & kintsugi craft.
 */
export function buildIrenaCharacterRig(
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
