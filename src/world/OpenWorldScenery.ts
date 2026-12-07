import * as THREE from 'three';
import { PhysicsAABB } from './PhysicsAABB';
import type { ProceduralTextureSet } from './ProceduralTextures';
import {
  buildElevatedSkybridge,
  buildUrbanCar,
  type StageMaterialPalette,
} from './StageArchitecture';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function isNearOpenDistrictOrRoad(x: number, z: number): boolean {
  // Main avenues
  if (Math.abs(x) < 28) return true;
  if (Math.abs(z - 18) < 26) return true;
  // South Jujutsu High Safe Zone
  if (Math.hypot(x, z - 212) < 52) return true;
  // Center Shibuya Scramble & Towers
  if (Math.hypot(x, z) < 68) return true;
  // West Sugisawa High
  if (Math.hypot(x + 175, z - 8) < 58) return true;
  // East Detention Center
  if (Math.hypot(x - 175, z - 8) < 58) return true;
  // North Shinjuku Ruins
  if (Math.hypot(x, z + 175) < 70) return true;
  // Crystal Nodes
  if (Math.hypot(x + 92, z - 42) < 16 || Math.hypot(x - 92, z - 42) < 16) return true;
  return false;
}

export function buildTokyoOpenWorldScenery(
  root: THREE.Group,
  physics: PhysicsAABB,
  mats: StageMaterialPalette,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): void {
  const cast = !isSoftwareGl;
  const rand = seededRand(20261207);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // ---------------------------------------------------------------------------
  // 1. Road Center-Line Dashed Markings & Curbs (InstancedMesh)
  // ---------------------------------------------------------------------------
  const stripeMat = new THREE.MeshBasicMaterial({
    color: '#cbd5e1',
    transparent: true,
    opacity: 0.48,
  });
  const nsStripes: number[] = [];
  for (let z = -230; z <= 170; z += 12) {
    if (Math.abs(z) < 30) continue; // skip scramble crossing
    nsStripes.push(z);
  }
  const nsStripeInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.45, 5.2), stripeMat, nsStripes.length);
  for (let i = 0; i < nsStripes.length; i++) {
    dummy.position.set(0, 0.05, nsStripes[i]);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    nsStripeInst.setMatrixAt(i, dummy.matrix);
  }
  nsStripeInst.instanceMatrix.needsUpdate = true;
  nsStripeInst.computeBoundingSphere();
  root.add(nsStripeInst);

  const ewStripes: number[] = [];
  for (let x = -215; x <= 215; x += 12) {
    if (Math.abs(x) < 30) continue;
    ewStripes.push(x);
  }
  const ewStripeInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.2, 0.45), stripeMat, ewStripes.length);
  for (let i = 0; i < ewStripes.length; i++) {
    dummy.position.set(ewStripes[i], 0.052, 18);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ewStripeInst.setMatrixAt(i, dummy.matrix);
  }
  ewStripeInst.instanceMatrix.needsUpdate = true;
  ewStripeInst.computeBoundingSphere();
  root.add(ewStripeInst);

  // ---------------------------------------------------------------------------
  // 2. Avenue Streetlights (48 lamps in 4 InstancedMeshes)
  // ---------------------------------------------------------------------------
  const lampPositions: { x: number; z: number; rotY: number }[] = [];
  for (let z = -210; z <= 165; z += 26) {
    if (Math.abs(z) < 32) continue;
    lampPositions.push({ x: -12.8, z, rotY: 0 });
    lampPositions.push({ x: 12.8, z, rotY: Math.PI });
  }
  for (let x = -205; x <= 205; x += 30) {
    if (Math.abs(x) < 36) continue;
    lampPositions.push({ x, z: 6.2, rotY: -Math.PI / 2 });
    lampPositions.push({ x, z: 29.8, rotY: Math.PI / 2 });
  }
  const poleInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.11, 0.15, 6.6, 6),
    mats.darkMetal,
    lampPositions.length,
  );
  const armInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.2, 0.14, 0.14),
    mats.darkMetal,
    lampPositions.length,
  );
  const bulbInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.75, 0.18, 0.34),
    new THREE.MeshBasicMaterial({ color: '#fde68a' }),
    lampPositions.length,
  );
  const poolInst = new THREE.InstancedMesh(
    new THREE.CircleGeometry(4.8, 12),
    new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.085,
      depthWrite: false,
    }),
    lampPositions.length,
  );
  for (let i = 0; i < lampPositions.length; i++) {
    const lp = lampPositions[i];
    const dirX = Math.cos(lp.rotY);
    const dirZ = -Math.sin(lp.rotY);
    dummy.position.set(lp.x, 3.3, lp.z);
    dummy.rotation.set(0, lp.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.x + dirX * 1.0, 6.45, lp.z + dirZ * 1.0);
    dummy.updateMatrix();
    armInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.x + dirX * 1.85, 6.32, lp.z + dirZ * 1.85);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.x + dirX * 1.85, 0.06, lp.z + dirZ * 1.85);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    poolInst.setMatrixAt(i, dummy.matrix);
  }
  for (const inst of [poleInst, armInst, bulbInst, poolInst]) {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  // ---------------------------------------------------------------------------
  // 3. District 1 (South): Jujutsu High Safe Zone — Courtyard, Torii, Lanterns & Grove
  // ---------------------------------------------------------------------------
  const courtyard = new THREE.Mesh(
    new THREE.BoxGeometry(42, 0.16, 48),
    new THREE.MeshStandardMaterial({
      map: textures.courtyardStone,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );
  courtyard.position.set(0, 0.08, 218);
  courtyard.receiveShadow = cast;
  root.add(courtyard);

  // Vermilion Torii Gate at Safe Zone Entrance (z = 178)
  const torii = new THREE.Group();
  torii.position.set(0, 0, 178);
  const toriiPillarGeo = new THREE.CylinderGeometry(0.42, 0.48, 8.6, 10);
  const leftPillar = new THREE.Mesh(toriiPillarGeo, mats.vermilion);
  leftPillar.position.set(-4.2, 4.3, 0);
  const rightPillar = new THREE.Mesh(toriiPillarGeo, mats.vermilion);
  rightPillar.position.set(4.2, 4.3, 0);
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.65, 0.85), mats.vermilion);
  topBeam.position.set(0, 8.5, 0);
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.35, 1.05), mats.darkMetal);
  topCap.position.set(0, 8.95, 0);
  const subBeam = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.45, 0.55), mats.vermilion);
  subBeam.position.set(0, 7.0, 0);
  torii.add(leftPillar, rightPillar, topBeam, topCap, subBeam);
  root.add(torii);

  // 6 Stone Lanterns flanking the approach
  const lanternCoords: [number, number][] = [
    [-7.5, 188],
    [7.5, 188],
    [-7.5, 204],
    [7.5, 204],
    [-7.5, 224],
    [7.5, 224],
  ];
  for (const [lx, lz] of lanternCoords) {
    const lg = new THREE.Group();
    lg.position.set(lx, 0, lz);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.2, 0.65), mats.stonePlinth);
    post.position.y = 1.1;
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.8), mats.amberEmissive);
    box.position.y = 2.55;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.65, 4), mats.stonePlinth);
    roof.position.y = 3.2;
    roof.rotation.y = Math.PI / 4;
    lg.add(post, box, roof);
    root.add(lg);
  }

  // Cedar & Sakura Trees framing Jujutsu High + West Sugisawa Campus
  const treeCoords: { x: number; z: number; isSakura: boolean; scale: number }[] = [];
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2;
    const r = 36 + (i % 3) * 8;
    const tx = Math.cos(ang) * r;
    const tz = 216 + Math.sin(ang) * r;
    if (Math.abs(tx) < 11 && tz < 210) continue; // keep south road open
    treeCoords.push({ x: tx, z: tz, isSakura: i % 3 === 0, scale: 0.9 + (i % 4) * 0.16 });
  }
  for (let i = 0; i < 18; i++) {
    const tx = -220 + (i % 6) * 18;
    const tz = i < 9 ? -42 : 48;
    treeCoords.push({ x: tx, z: tz, isSakura: i % 2 === 0, scale: 0.95 + (i % 3) * 0.14 });
  }
  // Roadside boulevard trees along NS avenue
  for (let z = -110; z <= 145; z += 22) {
    if (Math.abs(z) < 42) continue;
    treeCoords.push({ x: -16.5, z, isSakura: false, scale: 0.85 });
    treeCoords.push({ x: 16.5, z, isSakura: false, scale: 0.85 });
  }
  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.32, 0.52, 5.2, 6),
    new THREE.MeshStandardMaterial({ color: '#3b281d', roughness: 0.94 }),
    treeCoords.length,
  );
  const foliageInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(2.8, 1),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }),
    treeCoords.length,
  );
  for (let i = 0; i < treeCoords.length; i++) {
    const t = treeCoords[i];
    dummy.position.set(t.x, 2.6 * t.scale, t.z);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.set(t.scale, t.scale, t.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, 6.0 * t.scale, t.z);
    dummy.scale.set(t.scale * 1.15, t.scale * 0.92, t.scale * 1.15);
    dummy.updateMatrix();
    foliageInst.setMatrixAt(i, dummy.matrix);

    if (t.isSakura) {
      color.set('#f9a8d4');
    } else {
      color.setHSL(0.36, 0.28, 0.14 + (i % 4) * 0.03);
    }
    foliageInst.setColorAt(i, color);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  foliageInst.computeBoundingSphere();
  root.add(trunkInst, foliageInst);

  // ---------------------------------------------------------------------------
  // 4. District 2 (Center): Shibuya Sidewalks, Traffic Signals, Skybridge & Cars
  // ---------------------------------------------------------------------------
  const sidewalkCorners: [number, number][] = [
    [-42, -38],
    [42, -38],
    [-42, 34],
    [42, 34],
  ];
  for (const [cx, cz] of sidewalkCorners) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(34, 0.26, 36), mats.concrete);
    sw.position.set(cx, 0.13, cz);
    sw.receiveShadow = cast;
    root.add(sw);
  }

  const signalSpots: [number, number, number][] = [
    [-22, -22, 0],
    [22, -22, Math.PI / 2],
    [-22, 22, -Math.PI / 2],
    [22, 22, Math.PI],
  ];
  for (const [sx, sz, rot] of signalSpots) {
    const sig = new THREE.Group();
    sig.position.set(sx, 0, sz);
    sig.rotation.y = rot;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.8, 8), mats.darkMetal);
    pole.position.y = 3.4;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 0.16), mats.darkMetal);
    arm.position.set(2.2, 6.3, 0);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 0.36), mats.darkMetal);
    housing.position.set(3.4, 6.3, 0.18);
    const lightRed = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mats.crimsonEmissive);
    lightRed.position.set(2.95, 6.3, 0.38);
    const lightGreen = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mats.cyanEmissive);
    lightGreen.position.set(3.85, 6.3, 0.38);
    sig.add(pole, arm, housing, lightRed, lightGreen);
    root.add(sig);
  }

  // Skybridge between Shibuya West & East Towers
  root.add(
    buildElevatedSkybridge(
      { type: 'skybridge', x: 0, z: -38, w: 68, d: 5.5, h: 15.5, label: '渋谷連絡橋' },
      mats,
      physics,
      isSoftwareGl,
    ),
  );

  // Parked Urban Cars & Taxis along Shibuya & Avenues
  root.add(buildUrbanCar(-8, 66, 0.05, '#e2e8f0', mats, false));
  root.add(buildUrbanCar(8, 52, Math.PI, '#f59e0b', mats, false));
  root.add(buildUrbanCar(-9, -62, 0.12, '#334155', mats, false));
  root.add(buildUrbanCar(9, -76, Math.PI - 0.08, '#1e293b', mats, false));
  root.add(buildUrbanCar(-68, 12, Math.PI / 2, '#f59e0b', mats, false));
  root.add(buildUrbanCar(78, 24, -Math.PI / 2, '#cbd5e1', mats, false));

  // ---------------------------------------------------------------------------
  // 5. District 3 (West): Sugisawa High Schoolyard Track & Soccer Goals
  // ---------------------------------------------------------------------------
  const trackMat = new THREE.MeshBasicMaterial({
    color: '#cbd5e1',
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
  });
  const outerTrack = new THREE.Mesh(new THREE.RingGeometry(21, 21.45, 48), trackMat);
  outerTrack.rotation.x = -Math.PI / 2;
  outerTrack.scale.set(1.25, 0.85, 1);
  outerTrack.position.set(-175, 0.06, 18);
  root.add(outerTrack);

  for (const gx of [-198, -152]) {
    const goal = new THREE.Group();
    goal.position.set(gx, 0, 18);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 6.4), mats.concrete);
    bar.position.y = 2.4;
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), mats.concrete);
    p1.position.set(0, 1.2, -3.15);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), mats.concrete);
    p2.position.set(0, 1.2, 3.15);
    goal.add(bar, p1, p2);
    root.add(goal);
  }

  // ---------------------------------------------------------------------------
  // 6. District 4 (East): Detention Center Perimeter Walls & Shipping Containers
  // ---------------------------------------------------------------------------
  const wallPositions: { x: number; z: number; w: number; d: number }[] = [
    { x: 180, z: 54, w: 72, d: 1.6 },
    { x: 138, z: 12, w: 1.6, d: 62 },
    { x: 222, z: 12, w: 1.6, d: 62 },
  ];
  for (let i = 0; i < wallPositions.length; i++) {
    const wp = wallPositions[i];
    const wall = new THREE.Mesh(new THREE.BoxGeometry(wp.w, 4.4, wp.d), mats.concreteDark);
    wall.position.set(wp.x, 2.2, wp.z);
    wall.receiveShadow = cast;
    root.add(wall);
    physics.addBox({
      id: `ow_det_wall_${i}`,
      x: wp.x,
      z: wp.z,
      width: wp.w,
      depth: wp.d,
      height: 4.4,
    });
  }
  const containerCoords: [number, number, string][] = [
    [154, 38, '#334155'],
    [164, 38, '#7f1d1d'],
    [198, 40, '#1e3a5f'],
  ];
  for (let i = 0; i < containerCoords.length; i++) {
    const [cx, cz, col] = containerCoords[i];
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 3.2, 3.0),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, metalness: 0.18 }),
    );
    box.position.set(cx, 1.6, cz);
    root.add(box);
    physics.addBox({ id: `ow_cont_${i}`, x: cx, z: cz, width: 6.8, depth: 3.0, height: 3.2 });
  }

  // ---------------------------------------------------------------------------
  // 7. District 5 (North): Shinjuku Blast Craters, Wrecked Cars & Rubble
  // ---------------------------------------------------------------------------
  const craterSpots: [number, number, number][] = [
    [0, -135, 22],
    [-16, -162, 18],
    [18, -172, 20],
    [0, -195, 28],
  ];
  for (const [cx, cz, size] of craterSpots) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshStandardMaterial({
        map: textures.craterDecal,
        transparent: true,
        roughness: 0.92,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(cx, 0.055, cz);
    root.add(decal);
  }
  root.add(buildUrbanCar(-12, -132, 0.65, '#475569', mats, true));
  root.add(buildUrbanCar(14, -148, -1.1, '#7f1d1d', mats, true));
  root.add(buildUrbanCar(-14, -182, 2.2, '#334155', mats, true));

  const debCount = 68;
  const debInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mats.concreteDark, debCount);
  for (let i = 0; i < debCount; i++) {
    const dx = (rand() - 0.5) * 110;
    const dz = -125 - rand() * 95;
    const sx = 0.7 + rand() * 2.1;
    const sy = 0.4 + rand() * 1.1;
    const sz = 0.7 + rand() * 1.9;
    dummy.position.set(dx, sy * 0.4, dz);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    debInst.setMatrixAt(i, dummy.matrix);
  }
  debInst.instanceMatrix.needsUpdate = true;
  debInst.computeBoundingSphere();
  root.add(debInst);

  // ---------------------------------------------------------------------------
  // 8. Urban Cityscape Filler Blocks (96 Mid-Rise Buildings filling the 4 Quadrants)
  // ---------------------------------------------------------------------------
  const fillerCoords: { x: number; z: number; w: number; d: number; h: number }[] = [];
  for (let gx = -235; gx <= 235; gx += 32) {
    for (let gz = -225; gz <= 185; gz += 34) {
      const cx = gx + (rand() - 0.5) * 8;
      const cz = gz + (rand() - 0.5) * 8;
      if (isNearOpenDistrictOrRoad(cx, cz)) continue;
      if (rand() < 0.18) continue; // leave occasional small alleys/plazas
      const w = 13 + rand() * 9;
      const d = 13 + rand() * 9;
      // Taller skyscrapers closer to center/north, lower residential toward south/west
      const distCenter = Math.hypot(cx, cz);
      const baseH = distCenter < 120 ? 18 + rand() * 22 : 10 + rand() * 14;
      fillerCoords.push({ x: cx, z: cz, w, d, h: baseH });
    }
  }

  if (fillerCoords.length > 0) {
    const bldgMat = new THREE.MeshStandardMaterial({
      map: textures.buildingFacade,
      roughness: 0.85,
      metalness: 0.1,
    });
    const bldgInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bldgMat, fillerCoords.length);
    const roofInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.6, 1),
      mats.concreteDark,
      fillerCoords.length,
    );
    bldgInst.receiveShadow = cast;
    for (let i = 0; i < fillerCoords.length; i++) {
      const b = fillerCoords[i];
      dummy.position.set(b.x, b.h * 0.5, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      bldgInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x, b.h + 0.3, b.z);
      dummy.scale.set(b.w * 0.94, 1, b.d * 0.94);
      dummy.updateMatrix();
      roofInst.setMatrixAt(i, dummy.matrix);

      // Subtle dark slate/navy/charcoal variation
      color.setHSL(0.6 + (rand() - 0.5) * 0.08, 0.16, 0.22 + rand() * 0.14);
      bldgInst.setColorAt(i, color);

      physics.addBox({
        id: `ow_city_${i}`,
        x: b.x,
        z: b.z,
        width: b.w,
        depth: b.d,
        height: b.h,
      });
    }
    bldgInst.instanceMatrix.needsUpdate = true;
    if (bldgInst.instanceColor) bldgInst.instanceColor.needsUpdate = true;
    bldgInst.computeBoundingSphere();
    roofInst.instanceMatrix.needsUpdate = true;
    roofInst.computeBoundingSphere();
    root.add(bldgInst, roofInst);
  }
}
