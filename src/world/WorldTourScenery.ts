import * as THREE from 'three';
import { PhysicsAABB } from './PhysicsAABB';
import type { ProceduralTextureSet } from './ProceduralTextures';
import {
  buildTraditionalSchoolPavilion,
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

export function buildWorldTourScenery(
  root: THREE.Group,
  physics: PhysicsAABB,
  mats: StageMaterialPalette,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): void {
  const cast = !isSoftwareGl;
  const rand = seededRand(20261208);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // ---------------------------------------------------------------------------
  // 0. Connecting Cobblestone Travel Roads (South <-> Center <-> West/East/North)
  // ---------------------------------------------------------------------------
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.courtyardStone,
    roughness: 0.88,
    metalness: 0.04,
  });
  const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(18, 590), roadMat);
  roadNS.rotation.x = -Math.PI / 2;
  roadNS.position.set(0, 0.03, 15);
  roadNS.receiveShadow = cast;
  root.add(roadNS);

  const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(510, 18), roadMat);
  roadEW.rotation.x = -Math.PI / 2;
  roadEW.position.set(0, 0.035, 0);
  roadEW.receiveShadow = cast;
  root.add(roadEW);

  // ---------------------------------------------------------------------------
  // 1. SOUTH (0, 290): 始まりの桜の都・日本 (Sakura Capital)
  // ---------------------------------------------------------------------------
  const jpPlaza = new THREE.Mesh(
    new THREE.BoxGeometry(58, 0.18, 62),
    new THREE.MeshStandardMaterial({ map: textures.courtyardStone, roughness: 0.88 }),
  );
  jpPlaza.position.set(0, 0.09, 296);
  jpPlaza.receiveShadow = cast;
  root.add(jpPlaza);

  const jpPavilion = buildTraditionalSchoolPavilion(
    { type: 'school_main', x: 0, z: 326, w: 36, d: 12, h: 9.5, label: '桜の社殿' },
    mats,
    isSoftwareGl,
  );
  root.add(jpPavilion);
  physics.addBox({ id: 'wt_jp_pav', x: 0, z: 326, width: 36, depth: 12, height: 9.5 });

  // Vermilion Torii Gate at z = 256
  const torii = new THREE.Group();
  torii.position.set(0, 0, 256);
  const tPillarGeo = new THREE.CylinderGeometry(0.45, 0.52, 9.2, 10);
  const tLeft = new THREE.Mesh(tPillarGeo, mats.vermilion);
  tLeft.position.set(-4.6, 4.6, 0);
  const tRight = new THREE.Mesh(tPillarGeo, mats.vermilion);
  tRight.position.set(4.6, 4.6, 0);
  const tTop = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.7, 0.9), mats.vermilion);
  tTop.position.set(0, 9.1, 0);
  const tSub = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.45, 0.6), mats.vermilion);
  tSub.position.set(0, 7.4, 0);
  torii.add(tLeft, tRight, tTop, tSub);
  root.add(torii);

  // Sakura Grove (InstancedMesh)
  const sakuraCount = 34;
  const sakuraTrunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.32, 0.5, 5.0, 6),
    mats.darkWood,
    sakuraCount,
  );
  const sakuraCrowns = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(3.2, 1),
    new THREE.MeshStandardMaterial({ color: '#fbcfe8', roughness: 0.85 }),
    sakuraCount,
  );
  for (let i = 0; i < sakuraCount; i++) {
    const ang = (i / sakuraCount) * Math.PI * 2;
    const rad = 38 + (i % 4) * 9;
    const tx = Math.cos(ang) * rad;
    const tz = 292 + Math.sin(ang) * rad;
    const sc = 0.85 + (i % 4) * 0.18;
    dummy.position.set(tx, 2.5 * sc, tz);
    dummy.rotation.set(0, i * 0.8, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    sakuraTrunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 5.9 * sc, tz);
    dummy.scale.set(sc * 1.18, sc * 0.88, sc * 1.18);
    dummy.updateMatrix();
    sakuraCrowns.setMatrixAt(i, dummy.matrix);
  }
  sakuraTrunks.instanceMatrix.needsUpdate = true;
  sakuraCrowns.instanceMatrix.needsUpdate = true;
  sakuraTrunks.computeBoundingSphere();
  sakuraCrowns.computeBoundingSphere();
  root.add(sakuraTrunks, sakuraCrowns);

  // ---------------------------------------------------------------------------
  // 2. CENTER (0, 0): 魔法学院都市・ロベリア (Gothic Clock Tower & European Town)
  // ---------------------------------------------------------------------------
  const plazaRing = new THREE.Mesh(
    new THREE.CylinderGeometry(44, 44, 0.22, 32),
    new THREE.MeshStandardMaterial({ map: textures.courtyardStone, roughness: 0.86 }),
  );
  plazaRing.position.set(0, 0.11, 0);
  plazaRing.receiveShadow = cast;
  root.add(plazaRing);

  // Grand Clock Tower at (0, -34)
  const tower = new THREE.Group();
  tower.position.set(0, 0, -34);
  const towerBody = new THREE.Mesh(
    new THREE.BoxGeometry(14, 34, 14),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.82 }),
  );
  towerBody.position.y = 17;
  const clockFaceMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(3.8, 24), clockFaceMat);
  clockFace.position.set(0, 27, 7.08);
  const spire = new THREE.Mesh(
    new THREE.ConeGeometry(9.5, 16, 4),
    new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.72 }),
  );
  spire.position.y = 42;
  spire.rotation.y = Math.PI / 4;
  tower.add(towerBody, clockFace, spire);
  root.add(tower);
  physics.addBox({ id: 'wt_clock_tower', x: 0, z: -34, width: 14, depth: 14, height: 34 });

  // European Gabled Townhouses surrounding Center Plaza (InstancedMesh)
  const houseCoords: { x: number; z: number; rotY: number; w: number; h: number; d: number }[] = [];
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const rad = 58 + (i % 2) * 18;
    const hx = Math.cos(ang) * rad;
    const hz = Math.sin(ang) * rad;
    if (Math.abs(hx) < 16 || Math.abs(hz) < 16) continue; // keep roads clear
    houseCoords.push({
      x: hx,
      z: hz,
      rotY: -ang + Math.PI / 2,
      w: 11 + (i % 3) * 2,
      h: 9 + (i % 4) * 3,
      d: 10 + (i % 2) * 2,
    });
  }
  if (houseCoords.length > 0) {
    const wallInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#e2d9c8', roughness: 0.88 }),
      houseCoords.length,
    );
    const roofInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.78, 0.55, 4),
      new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.82 }),
      houseCoords.length,
    );
    for (let i = 0; i < houseCoords.length; i++) {
      const hc = houseCoords[i];
      dummy.position.set(hc.x, hc.h * 0.5, hc.z);
      dummy.rotation.set(0, hc.rotY, 0);
      dummy.scale.set(hc.w, hc.h, hc.d);
      dummy.updateMatrix();
      wallInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(hc.x, hc.h + hc.h * 0.24, hc.z);
      dummy.rotation.set(0, hc.rotY + Math.PI / 4, 0);
      dummy.scale.set(hc.w * 1.12, hc.h * 0.9, hc.d * 1.12);
      dummy.updateMatrix();
      roofInst.setMatrixAt(i, dummy.matrix);

      physics.addBox({
        id: `wt_town_${i}`,
        x: hc.x,
        z: hc.z,
        width: hc.w,
        depth: hc.d,
        height: hc.h,
      });
    }
    wallInst.instanceMatrix.needsUpdate = true;
    roofInst.instanceMatrix.needsUpdate = true;
    wallInst.computeBoundingSphere();
    roofInst.computeBoundingSphere();
    root.add(wallInst, roofInst);
  }

  // ---------------------------------------------------------------------------
  // 3. WEST (-245, 0): 黄金砂漠と太陽のピラミッド (Golden Desert & Pyramid)
  // ---------------------------------------------------------------------------
  const sandPatch = new THREE.Mesh(
    new THREE.CircleGeometry(145, 40),
    new THREE.MeshStandardMaterial({ color: '#d4a359', roughness: 0.94 }),
  );
  sandPatch.rotation.x = -Math.PI / 2;
  sandPatch.position.set(-255, 0.04, 0);
  sandPatch.receiveShadow = cast;
  root.add(sandPatch);

  // Great Stepped Pyramid at (-295, 0)
  const sandMat = new THREE.MeshStandardMaterial({ color: '#c28b40', roughness: 0.9 });
  const pyramidTiers = [
    { w: 54, h: 9, y: 4.5 },
    { w: 40, h: 9, y: 13.5 },
    { w: 26, h: 9, y: 22.5 },
    { w: 12, h: 8, y: 31.0 },
  ];
  for (let i = 0; i < pyramidTiers.length; i++) {
    const t = pyramidTiers[i];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.w), sandMat);
    mesh.position.set(-295, t.y, 0);
    mesh.receiveShadow = cast;
    root.add(mesh);
    physics.addBox({
      id: `wt_pyr_${i}`,
      x: -295,
      z: 0,
      width: t.w,
      depth: t.w,
      height: t.y + t.h * 0.5,
    });
  }

  // 4 Desert Obelisks
  const obeliskCoords: [number, number][] = [
    [-225, -24],
    [-225, 24],
    [-260, -34],
    [-260, 34],
  ];
  for (let i = 0; i < obeliskCoords.length; i++) {
    const [ox, oz] = obeliskCoords[i];
    const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.8, 16, 4), sandMat);
    ob.position.set(ox, 8, oz);
    ob.rotation.y = Math.PI / 4;
    root.add(ob);
    physics.addBox({ id: `wt_ob_${i}`, x: ox, z: oz, width: 3.2, depth: 3.2, height: 16 });
  }

  // Oasis Pool & Date Palms
  const oasis = new THREE.Mesh(
    new THREE.CircleGeometry(16, 24),
    new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.25, metalness: 0.1 }),
  );
  oasis.rotation.x = -Math.PI / 2;
  oasis.position.set(-232, 0.08, 46);
  root.add(oasis);

  // ---------------------------------------------------------------------------
  // 4. EAST (+245, 0): 白銀の氷都とオーロラの城 (Silver Snowfield & Ice Castle)
  // ---------------------------------------------------------------------------
  const snowPatch = new THREE.Mesh(
    new THREE.CircleGeometry(145, 40),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85 }),
  );
  snowPatch.rotation.x = -Math.PI / 2;
  snowPatch.position.set(255, 0.04, 0);
  snowPatch.receiveShadow = cast;
  root.add(snowPatch);

  // Ice Spire Castle at (295, 0)
  const iceMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    roughness: 0.32,
    metalness: 0.12,
    transparent: true,
    opacity: 0.92,
  });
  const castleKeep = new THREE.Mesh(new THREE.BoxGeometry(28, 20, 28), iceMat);
  castleKeep.position.set(295, 10, 0);
  root.add(castleKeep);
  physics.addBox({ id: 'wt_ice_keep', x: 295, z: 0, width: 28, depth: 28, height: 20 });

  const spireOffsets: [number, number, number][] = [
    [295, 0, 28],
    [281, -14, 18],
    [309, -14, 18],
    [281, 14, 18],
    [309, 14, 18],
  ];
  for (const [sx, sz, sh] of spireOffsets) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(4.2, sh, 6), iceMat);
    sp.position.set(sx, 14 + sh * 0.5, sz);
    root.add(sp);
  }

  // Instanced Ice Crystal Clusters around East Snowfield
  const crystalCount = 28;
  const iceCrystalInst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1.8, 0), iceMat, crystalCount);
  for (let i = 0; i < crystalCount; i++) {
    const ix = 185 + rand() * 140;
    const iz = (rand() - 0.5) * 140;
    if (Math.hypot(ix - 295, iz) < 26 || Math.abs(iz) < 14) continue;
    const sc = 0.8 + rand() * 1.9;
    dummy.position.set(ix, sc * 1.5, iz);
    dummy.rotation.set(rand() * 0.4, rand() * 3, rand() * 0.4);
    dummy.scale.set(sc * 0.7, sc * 1.8, sc * 0.7);
    dummy.updateMatrix();
    iceCrystalInst.setMatrixAt(i, dummy.matrix);
  }
  iceCrystalInst.instanceMatrix.needsUpdate = true;
  iceCrystalInst.computeBoundingSphere();
  root.add(iceCrystalInst);

  // ---------------------------------------------------------------------------
  // 5. NORTH (0, -255): 雲上の天空神殿・エルドラド (Floating Sky Temple at y=26)
  // ---------------------------------------------------------------------------
  const marbleMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.45, metalness: 0.4 });

  // Stepping-stone floating islands leading up to the Sky Temple
  const stepIslands: { x: number; y: number; z: number; r: number }[] = [
    { x: -16, y: 7, z: -155, r: 10 },
    { x: 16, y: 14, z: -185, r: 11 },
    { x: 0, y: 20, z: -212, r: 12 },
  ];
  for (let i = 0; i < stepIslands.length; i++) {
    const isl = stepIslands[i];
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(isl.r, isl.r * 0.65, 3.2, 8), marbleMat);
    plat.position.set(isl.x, isl.y - 1.6, isl.z);
    root.add(plat);
    physics.addBox({
      id: `wt_step_${i}`,
      x: isl.x,
      z: isl.z,
      width: isl.r * 1.7,
      depth: isl.r * 1.7,
      height: isl.y,
    });
  }

  // Main Sky Temple Deck (y = 26)
  const templeDeck = new THREE.Mesh(new THREE.BoxGeometry(64, 3.5, 64), marbleMat);
  templeDeck.position.set(0, 24.25, -265);
  templeDeck.receiveShadow = cast;
  root.add(templeDeck);
  physics.addBox({ id: 'wt_sky_temple', x: 0, z: -265, width: 64, depth: 64, height: 26 });

  // Temple Colonnade Pillars & Golden Altar
  const colGeo = new THREE.CylinderGeometry(0.9, 1.05, 12, 10);
  for (const cx of [-22, -11, 11, 22]) {
    for (const cz of [-242, -288]) {
      const col = new THREE.Mesh(colGeo, marbleMat);
      col.position.set(cx, 32, cz);
      root.add(col);
    }
  }
  const roofPediment = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 52), goldMat);
  roofPediment.position.set(0, 39, -265);
  root.add(roofPediment);

  // ---------------------------------------------------------------------------
  // 6. Wild Countryside Pine & Meadow Trees across outer plains (InstancedMesh)
  // ---------------------------------------------------------------------------
  const wildCount = 90;
  const wildTrunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.35, 0.55, 5.5, 6),
    mats.darkWood,
    wildCount,
  );
  const wildCrowns = new THREE.InstancedMesh(
    new THREE.ConeGeometry(3.2, 9.0, 6),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }),
    wildCount,
  );
  let placed = 0;
  for (let i = 0; i < 180 && placed < wildCount; i++) {
    const tx = (rand() - 0.5) * 680;
    const tz = (rand() - 0.5) * 680;
    if (Math.abs(tx) < 28 || Math.abs(tz) < 28) continue;
    if (Math.hypot(tx, tz - 292) < 62) continue;
    if (Math.hypot(tx, tz) < 82) continue;
    if (Math.hypot(tx + 255, tz) < 145) continue; // skip desert
    if (Math.hypot(tx, tz + 265) < 60) continue; // skip sky temple shadow
    const isSnow = tx > 140;
    const sc = 0.85 + rand() * 0.7;
    dummy.position.set(tx, 2.7 * sc, tz);
    dummy.rotation.set(0, rand() * 3, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    wildTrunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(tx, 7.6 * sc, tz);
    dummy.updateMatrix();
    wildCrowns.setMatrixAt(placed, dummy.matrix);

    color.set(isSnow ? '#dbeafe' : '#2d5a3c');
    wildCrowns.setColorAt(placed, color);
    placed++;
  }
  wildTrunks.count = placed;
  wildCrowns.count = placed;
  wildTrunks.instanceMatrix.needsUpdate = true;
  wildCrowns.instanceMatrix.needsUpdate = true;
  if (wildCrowns.instanceColor) wildCrowns.instanceColor.needsUpdate = true;
  wildTrunks.computeBoundingSphere();
  wildCrowns.computeBoundingSphere();
  root.add(wildTrunks, wildCrowns);
}
