import * as THREE from 'three';
import type { AreaLandmarkSpec } from '../../data';
import type { PhysicsAABB } from '../PhysicsAABB';
import type { ProceduralTextureSet } from '../ProceduralTextures';
import type { StageMaterialPalette } from './StageMaterials';

/**
 * Shibuya Elevated Pedestrian Overpass (駅前歩道橋):
 * Open underneath (baseY = lm.h - 1.5), supported by twin T-piers, steel railings,
 * overhead highway sign gantry, glowing deck trim, and side access stairways.
 */
export function buildShibuyaOverpass(
  lm: AreaLandmarkSpec,
  mats: StageMaterialPalette,
  physics: PhysicsAABB,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  const cast = !isSoftwareGl;
  const deckThick = 1.15;
  const clearanceY = lm.h - deckThick;

  // Main elevated steel-girder bridge deck
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w, deckThick, lm.d),
    mats.concreteDark,
  );
  deck.position.y = lm.h - deckThick * 0.5;
  deck.castShadow = cast;
  deck.receiveShadow = cast;
  g.add(deck);

  // Illuminated urban trim strips along outer bridge fascia
  for (const sz of [-1, 1]) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(lm.w + 0.12, 0.16, 0.14),
      mats.cyanEmissive,
    );
    strip.position.set(0, lm.h - 0.55, sz * (lm.d * 0.5 + 0.04));
    g.add(strip);

    // Tubular safety railings along bridge top
    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(lm.w, 0.1, 0.1),
      mats.darkMetal,
    );
    topRail.position.set(0, lm.h + 1.15, sz * (lm.d * 0.5 - 0.12));
    g.add(topRail);

    const glassGuard = new THREE.Mesh(
      new THREE.BoxGeometry(lm.w - 0.4, 1.0, 0.06),
      mats.fencePanel,
    );
    glassGuard.position.set(0, lm.h + 0.55, sz * (lm.d * 0.5 - 0.12));
    g.add(glassGuard);
  }

  // Twin T-shaped Concrete Piers (wide open boulevard beneath center!)
  for (const px of [-lm.w * 0.42, lm.w * 0.42]) {
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.15, clearanceY, 12),
      mats.concrete,
    );
    col.position.set(px, clearanceY * 0.5, 0);
    col.castShadow = cast;
    g.add(col);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.7, lm.d + 0.4),
      mats.concreteDark,
    );
    cap.position.set(px, clearanceY - 0.35, 0);
    g.add(cap);

    physics.addBox({
      id: `overpass_pier_${px}`,
      x: lm.x + px,
      z: lm.z,
      width: 2.3,
      depth: 2.3,
      height: clearanceY,
    });
  }

  // Overhead Shibuya directional gantry & neon billboard mounted on bridge center
  for (const sx of [-5.5, 5.5]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 4.4, 8), mats.darkMetal);
    post.position.set(sx, lm.h + 2.2, -lm.d * 0.44);
    g.add(post);
  }
  const gantrySign = new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.2, 0.32), mats.neonSignA);
  gantrySign.position.set(0, lm.h + 3.6, -lm.d * 0.44);
  g.add(gantrySign);

  // Side stair ramps descending from both ends so players can easily run up onto the overpass
  for (const side of [-1, 1]) {
    const steps = 5;
    for (let s = 0; s < steps; s++) {
      const sh = ((s + 1) / steps) * lm.h;
      const sx = lm.x + side * (lm.w * 0.5 + 1.8);
      const sz = lm.z + lm.d * 0.5 + (steps - s) * 2.1;
      const step = new THREE.Mesh(new THREE.BoxGeometry(3.4, sh, 2.0), mats.concreteDark);
      step.position.set(sx - lm.x, sh * 0.5, sz - lm.z);
      g.add(step);
      physics.addBox({
        id: `overpass_step_${side}_${s}`,
        x: sx,
        z: sz,
        width: 3.4,
        depth: 2.0,
        height: sh,
      });
    }
  }

  // Elevated walkable bridge deck AABB (open underneath!)
  physics.addBox({
    id: `lm_overpass`,
    x: lm.x,
    z: lm.z,
    width: lm.w,
    depth: lm.d,
    height: lm.h,
    baseY: clearanceY,
  });

  return g;
}

/**
 * Shibuya Commercial High-Rise / Scramble Tower (スクランブルタワー / 商業ビル):
 * Glazed retail podium with glowing storefronts & entrance canopy, stepped tower shaft with
 * protruding architectural fins, vibrant 3D neon Japanese billboards, mechanical penthouse,
 * rooftop helipad/spire, and crimson aviation beacons.
 */
export function buildShibuyaSkyscraper(
  lm: AreaLandmarkSpec,
  index: number,
  mats: StageMaterialPalette,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  const cast = !isSoftwareGl;
  const isTall = lm.h >= 24;

  // 1. Ground-floor retail podium + glowing storefront ribbon
  const podiumH = 5.4;
  const podium = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 0.8, podiumH, lm.d + 0.8),
    mats.cityGlassDark,
  );
  podium.position.y = podiumH * 0.5;
  podium.castShadow = cast;
  podium.receiveShadow = cast;
  g.add(podium);

  const storefrontGlow = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 0.96, 2.2, lm.d + 0.96),
    index % 2 === 0 ? mats.amberEmissive : mats.cyanEmissive,
  );
  storefrontGlow.position.y = 2.0;
  g.add(storefrontGlow);

  // Projecting podium entrance awning
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 2.2, 0.45, lm.d + 2.2),
    mats.darkMetal,
  );
  canopy.position.y = podiumH + 0.1;
  g.add(canopy);

  // 2. Main curtain-wall shaft
  const shaftH = lm.h - podiumH;
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w - 0.4, shaftH, lm.d - 0.4),
    mats.cityGlass,
  );
  shaft.position.y = podiumH + shaftH * 0.5;
  shaft.castShadow = cast;
  shaft.receiveShadow = cast;
  g.add(shaft);

  // 3. Protruding corner structural fins & horizontal mechanical setback bands
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cornerFin = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, lm.h, 1.4),
        mats.concreteDark,
      );
      cornerFin.position.set(sx * (lm.w * 0.5 - 0.35), lm.h * 0.5, sz * (lm.d * 0.5 - 0.35));
      g.add(cornerFin);
    }
  }

  const midBand = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 0.4, 1.1, lm.d + 0.4),
    mats.darkMetal,
  );
  midBand.position.y = lm.h * 0.62;
  g.add(midBand);

  const neonAccent = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 0.55, 0.36, lm.d + 0.55),
    index % 2 === 0 ? mats.cyanEmissive : mats.amberEmissive,
  );
  neonAccent.position.y = lm.h * 0.62;
  g.add(neonAccent);

  // 4. Giant 3D Shibuya Glowing Billboards facing the Scramble Intersection (0, 0)
  const dirToCenterX = lm.x === 0 ? 0 : -Math.sign(lm.x);
  const dirToCenterZ = lm.z === 0 ? 1 : -Math.sign(lm.z);

  // Horizontal screen billboard on Z-facing facade
  const screenW = Math.min(lm.w * 0.78, 16);
  const screenH = Math.min(lm.h * 0.28, 7.6);
  const screenFrame = new THREE.Mesh(
    new THREE.BoxGeometry(screenW + 0.8, screenH + 0.8, 0.6),
    mats.darkMetal,
  );
  screenFrame.position.set(0, Math.min(lm.h - 5.2, 13.5), dirToCenterZ * (lm.d * 0.5 + 0.32));
  g.add(screenFrame);

  const screenFace = new THREE.Mesh(
    new THREE.BoxGeometry(screenW, screenH, 0.72),
    index % 2 === 0 ? mats.neonSignA : mats.neonSignC,
  );
  screenFace.position.copy(screenFrame.position);
  g.add(screenFace);

  // Vertical protruding Japanese neon blade sign on side facing intersection
  if (dirToCenterX !== 0) {
    const bladeH = Math.min(lm.h * 0.52, 13.5);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, bladeH, 4.2),
      mats.neonSignB,
    );
    blade.position.set(dirToCenterX * (lm.w * 0.5 + 1.3), podiumH + bladeH * 0.5 + 1.5, dirToCenterZ * lm.d * 0.22);
    g.add(blade);
    // Steel mounting brackets
    for (const by of [-bladeH * 0.32, bladeH * 0.32]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.26, 0.26), mats.darkMetal);
      strut.position.set(
        dirToCenterX * (lm.w * 0.5 + 0.5),
        podiumH + bladeH * 0.5 + 1.5 + by,
        dirToCenterZ * lm.d * 0.22,
      );
      g.add(strut);
    }
  }

  // 5. Rooftop Parapet, Penthouse Crown, HVAC Chillers & Aviation Spire
  const roofParapet = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 0.5, 1.0, lm.d + 0.5),
    mats.darkMetal,
  );
  roofParapet.position.y = lm.h + 0.1;
  g.add(roofParapet);

  const crown = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w * 0.52, isTall ? 4.4 : 2.6, lm.d * 0.48),
    mats.concreteDark,
  );
  crown.position.set(-dirToCenterX * lm.w * 0.12, lm.h + (isTall ? 2.2 : 1.3), -dirToCenterZ * lm.d * 0.12);
  g.add(crown);

  if (isTall) {
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.42, 12, 8), mats.darkMetal);
    spire.position.set(crown.position.x, lm.h + 9.5, crown.position.z);
    g.add(spire);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), mats.crimsonEmissive);
    beacon.position.set(crown.position.x, lm.h + 15.6, crown.position.z);
    g.add(beacon);
  }

  return g;
}

/**
 * Shinjuku Shattered Skyscraper Ruin (崩壊高層ビル):
 * Jagged asymmetric broken tower tiers, sheared cantilevered concrete slabs,
 * exposed dark steel I-beam structural skeletons, dangling damaged sign frames,
 * and smoldering crimson fire cracks deep inside the wreckage.
 */
export function buildShinjukuRuinTower(
  lm: AreaLandmarkSpec,
  index: number,
  mats: StageMaterialPalette,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  const cast = !isSoftwareGl;

  // 1. Massive cracked concrete podium base
  const lowerH = lm.h * 0.58;
  const lowerBody = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w, lowerH, lm.d),
    mats.ruinFacade,
  );
  lowerBody.position.y = lowerH * 0.5;
  lowerBody.castShadow = cast;
  lowerBody.receiveShadow = cast;
  g.add(lowerBody);

  // 2. Asymmetric jagged upper half (sheared off diagonally on one side!)
  const upperH = lm.h - lowerH;
  const sideBias = index % 2 === 0 ? -1 : 1;
  const upperTower = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w * 0.62, upperH, lm.d * 0.72),
    mats.ruinFacade,
  );
  upperTower.position.set(sideBias * lm.w * 0.18, lowerH + upperH * 0.5, -lm.d * 0.1);
  upperTower.castShadow = cast;
  g.add(upperTower);

  // Secondary broken corner spire
  const shardH = upperH * 0.58;
  const shard = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w * 0.34, shardH, lm.d * 0.42),
    mats.concreteDark,
  );
  shard.position.set(-sideBias * lm.w * 0.28, lowerH + shardH * 0.5, lm.d * 0.24);
  shard.rotation.z = sideBias * 0.04;
  g.add(shard);

  // 3. Exposed Steel I-Beam Structural Skeleton protruding from the sheared ruin!
  const beamPositions: [number, number, number][] = [
    [-sideBias * lm.w * 0.35, lowerH + upperH * 0.45, -lm.d * 0.3],
    [-sideBias * lm.w * 0.15, lowerH + upperH * 0.65, -lm.d * 0.35],
    [-sideBias * lm.w * 0.32, lowerH + upperH * 0.38, lm.d * 0.12],
    [sideBias * lm.w * 0.38, lm.h + 3.2, -lm.d * 0.28],
    [sideBias * lm.w * 0.12, lm.h + 4.4, lm.d * 0.14],
    [0, lowerH + upperH * 0.8, 0],
  ];
  for (const [bx, by, bz] of beamPositions) {
    const colH = Math.max(6, by - lowerH + 5);
    const steelCol = new THREE.Mesh(new THREE.BoxGeometry(0.55, colH, 0.55), mats.steelRust);
    steelCol.position.set(bx, lowerH + colH * 0.5 - 2, bz);
    g.add(steelCol);
  }
  // Horizontal exposed steel floor girders across sheared void
  for (let fl = 0; fl < 3; fl++) {
    const fy = lowerH + 3.2 + fl * 4.2;
    const girder = new THREE.Mesh(new THREE.BoxGeometry(lm.w * 0.92, 0.45, 0.5), mats.steelRust);
    girder.position.set(0, fy, -lm.d * 0.32);
    girder.rotation.z = (fl % 2 === 0 ? 1 : -1) * 0.05;
    g.add(girder);
  }

  // 4. Tilted Collapsed Floor Slab hanging from mid-building
  const hangingSlab = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w * 0.56, 0.85, lm.d * 0.52),
    mats.concrete,
  );
  hangingSlab.position.set(-sideBias * lm.w * 0.2, lowerH + 1.4, lm.d * 0.22);
  hangingSlab.rotation.set(0.24, 0.08, -sideBias * 0.34);
  hangingSlab.castShadow = cast;
  g.add(hangingSlab);

  // 5. Base Skirt of Fallen Concrete Rubble piled against the lower walls
  for (let r = 0; r < 6; r++) {
    const ang = (r / 6) * Math.PI * 2 + index;
    const rx = Math.cos(ang) * (lm.w * 0.54);
    const rz = Math.sin(ang) * (lm.d * 0.54);
    const chunk = new THREE.Mesh(
      new THREE.DodecahedronGeometry(2.6 + (r % 3) * 0.9, 0),
      mats.concreteDark,
    );
    chunk.scale.set(1.4, 0.72, 1.2);
    chunk.position.set(rx, 1.2, rz);
    chunk.rotation.set(r * 0.4, r * 0.9, r * 0.2);
    g.add(chunk);
  }

  // 6. Smoldering Crimson Firelight Core & Askew Shattered Billboard
  const emberCore = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w * 0.38, 2.2, lm.d * 0.38),
    mats.crimsonEmissive,
  );
  emberCore.position.set(-sideBias * lm.w * 0.16, lowerH - 0.5, lm.d * 0.18);
  g.add(emberCore);

  const brokenSign = new THREE.Mesh(new THREE.BoxGeometry(9.5, 4.2, 0.42), mats.neonSignC);
  brokenSign.position.set(0, Math.min(13, lowerH * 0.65), lm.d * 0.5 + 0.6);
  brokenSign.rotation.z = sideBias * 0.18;
  g.add(brokenSign);

  return g;
}

/**
 * Shinjuku Layered Rubble Platform (瓦礫足場 / 崩落高架残骸):
 * Stacked fractured concrete viaduct decks, crushed support columns, jagged rubble boulders,
 * and jutting steel rebar rods — cleanly matching the walkable top height `lm.h`.
 */
export function buildRubblePlatform(
  lm: AreaLandmarkSpec,
  index: number,
  mats: StageMaterialPalette,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  const cast = !isSoftwareGl;

  // Lower mound of crushed concrete blocks
  const baseMound = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w * 1.06, lm.h * 0.55, lm.d * 1.06),
    mats.concreteDark,
  );
  baseMound.position.y = lm.h * 0.275;
  baseMound.rotation.y = (index % 2 === 0 ? 1 : -1) * 0.08;
  baseMound.castShadow = cast;
  baseMound.receiveShadow = cast;
  g.add(baseMound);

  // Upper sheared highway viaduct concrete slab (flat walkable top at y = lm.h)
  const topSlabH = Math.min(1.6, lm.h * 0.38);
  const topSlab = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w, topSlabH, lm.d),
    mats.concrete,
  );
  topSlab.position.y = lm.h - topSlabH * 0.5;
  topSlab.castShadow = cast;
  topSlab.receiveShadow = cast;
  g.add(topSlab);

  // Broken highway concrete guardrail along one edge
  const barrier = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w * 0.72, 0.75, 0.42),
    mats.concreteDark,
  );
  barrier.position.set(-lm.w * 0.08, lm.h + 0.35, -lm.d * 0.44);
  g.add(barrier);

  // Jagged flanking concrete boulders & broken column drums
  for (let k = 0; k < 5; k++) {
    const ang = (k / 5) * Math.PI * 2 + index * 1.3;
    const radX = lm.w * 0.48;
    const radZ = lm.d * 0.48;
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.5 + (k % 3) * 0.55, 0),
      k % 2 === 0 ? mats.concrete : mats.concreteDark,
    );
    rock.scale.set(1.3, 0.8, 1.1);
    rock.position.set(Math.cos(ang) * radX, 0.9 + (k % 2) * 0.6, Math.sin(ang) * radZ);
    rock.rotation.set(k * 0.6, k * 1.1, k * 0.3);
    rock.castShadow = cast;
    g.add(rock);
  }

  // Protruding twisted steel rebar rods sticking out of broken concrete edges
  for (let r = 0; r < 6; r++) {
    const rebar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 2.8, 5),
      mats.steelRust,
    );
    const side = r % 2 === 0 ? 1 : -1;
    rebar.position.set(
      side * (lm.w * 0.5 + 0.5),
      lm.h - 0.6 - (r % 3) * 0.5,
      -lm.d * 0.35 + (r / 5) * lm.d * 0.7,
    );
    rebar.rotation.z = side * (Math.PI * 0.42 + (r % 3) * 0.09);
    rebar.rotation.y = (r - 2.5) * 0.15;
    g.add(rebar);
  }

  return g;
}

/**
 * Low-poly stylized parked urban vehicle / taxi for Shibuya & smashed car for Shinjuku
 */
export function buildUrbanCar(
  x: number,
  z: number,
  rotY: number,
  bodyColor: string,
  mats: StageMaterialPalette,
  wrecked = false,
): THREE.Group {
  const car = new THREE.Group();
  car.position.set(x, 0, z);
  car.rotation.y = rotY;
  if (wrecked) {
    car.rotation.z = 0.22;
    car.rotation.x = -0.08;
  }

  const paintMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: wrecked ? 0.9 : 0.54,
    metalness: wrecked ? 0.14 : 0.28,
    envMapIntensity: 0.4,
  });

  // Lower chassis
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.68, 4.2), paintMat);
  hull.position.y = 0.62;
  car.add(hull);

  // Cabin greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.58, 2.1), mats.cityGlassDark);
  cabin.position.set(0, 1.22, -0.18);
  car.add(cabin);

  // 4 wheels
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const wx of [-0.92, 0.92]) {
    for (const wz of [-1.28, 1.28]) {
      const w = new THREE.Mesh(wheelGeo, mats.darkMetal);
      w.position.set(wx, 0.34, wz);
      car.add(w);
    }
  }

  // Headlights & Taillights
  if (!wrecked) {
    for (const lx of [-0.62, 0.62]) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), mats.coolWhiteEmissive);
      head.position.set(lx, 0.68, 2.11);
      car.add(head);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), mats.crimsonEmissive);
      tail.position.set(lx, 0.68, -2.11);
      car.add(tail);
    }
  }

  return car;
}
