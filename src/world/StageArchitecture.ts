import * as THREE from 'three';
import type { AreaLandmarkSpec } from '../data';
import type { PhysicsAABB } from './PhysicsAABB';
import type { ProceduralTextureSet } from './ProceduralTextures';

export interface StageMaterialPalette {
  wood: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  roofTile: THREE.MeshStandardMaterial;
  vermilion: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  steelRust: THREE.MeshStandardMaterial;
  stonePlinth: THREE.MeshStandardMaterial;
  shojiLit: THREE.MeshStandardMaterial;
  goldTrim: THREE.MeshStandardMaterial;
  schoolWall: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  cityGlass: THREE.MeshStandardMaterial;
  cityGlassDark: THREE.MeshStandardMaterial;
  ruinFacade: THREE.MeshStandardMaterial;
  fencePanel: THREE.MeshStandardMaterial;
  amberEmissive: THREE.MeshStandardMaterial;
  cyanEmissive: THREE.MeshStandardMaterial;
  crimsonEmissive: THREE.MeshStandardMaterial;
  coolWhiteEmissive: THREE.MeshStandardMaterial;
  neonSignA: THREE.MeshStandardMaterial;
  neonSignB: THREE.MeshStandardMaterial;
  neonSignC: THREE.MeshStandardMaterial;
  guardrail: THREE.MeshStandardMaterial;
  cable: THREE.MeshStandardMaterial;
  vendingBody: THREE.MeshStandardMaterial;
  vendingFront: THREE.MeshStandardMaterial;
  verticalSignA: THREE.MeshStandardMaterial;
  verticalSignB: THREE.MeshStandardMaterial;
}

export function createStageMaterials(
  textures: ProceduralTextureSet,
  isShinjuku: boolean,
): StageMaterialPalette {
  return {
    wood: new THREE.MeshStandardMaterial({
      map: textures.woodPlank,
      color: '#b89b8d',
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.2,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      color: '#2c1e19',
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.2,
    }),
    plaster: new THREE.MeshStandardMaterial({
      color: '#ded7cf',
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.15,
    }),
    roofTile: new THREE.MeshStandardMaterial({
      map: textures.roofTile,
      color: '#8f98aa',
      roughness: 0.82,
      metalness: 0.08,
      envMapIntensity: 0.3,
    }),
    vermilion: new THREE.MeshStandardMaterial({
      color: '#c22f27',
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.25,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: '#1b1f29',
      roughness: 0.64,
      metalness: 0.42,
      envMapIntensity: 0.45,
    }),
    steelRust: new THREE.MeshStandardMaterial({
      color: '#3a2d2b',
      roughness: 0.86,
      metalness: 0.28,
      envMapIntensity: 0.3,
    }),
    stonePlinth: new THREE.MeshStandardMaterial({
      map: textures.courtyardStone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      color: '#8e8488',
      roughness: 0.95,
      metalness: 0.02,
      envMapIntensity: 0.18,
    }),
    shojiLit: new THREE.MeshStandardMaterial({
      map: textures.shojiGrid,
      color: '#ffe4be',
      emissive: '#d97736',
      emissiveIntensity: 0.62,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.1,
    }),
    goldTrim: new THREE.MeshStandardMaterial({
      color: '#d4af37',
      roughness: 0.34,
      metalness: 0.82,
      envMapIntensity: 0.8,
    }),
    schoolWall: new THREE.MeshStandardMaterial({
      map: textures.schoolWall,
      color: '#b8c3d4',
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.2,
    }),
    concrete: new THREE.MeshStandardMaterial({
      map: textures.concreteWall,
      bumpMap: textures.concreteBump,
      bumpScale: 0.12,
      color: isShinjuku ? '#8a828c' : '#8b93a1',
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.18,
    }),
    concreteDark: new THREE.MeshStandardMaterial({
      map: textures.concreteWall,
      bumpMap: textures.concreteBump,
      bumpScale: 0.1,
      color: '#4e5463',
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.2,
    }),
    cityGlass: new THREE.MeshStandardMaterial({
      map: textures.buildingFacade,
      bumpMap: textures.buildingBump,
      bumpScale: 0.15,
      color: '#bfd0e8',
      roughness: 0.62,
      metalness: 0.24,
      envMapIntensity: 0.4,
    }),
    cityGlassDark: new THREE.MeshStandardMaterial({
      color: '#121a28',
      roughness: 0.48,
      metalness: 0.35,
      envMapIntensity: 0.45,
    }),
    ruinFacade: new THREE.MeshStandardMaterial({
      map: textures.buildingFacade,
      bumpMap: textures.buildingBump,
      bumpScale: 0.18,
      color: '#7a707e',
      roughness: 0.92,
      metalness: 0.05,
      envMapIntensity: 0.2,
    }),
    fencePanel: new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.72,
      metalness: 0.32,
      envMapIntensity: 0.3,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    }),
    amberEmissive: new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.3,
      roughness: 0.55,
    }),
    cyanEmissive: new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 1.2,
      roughness: 0.55,
    }),
    crimsonEmissive: new THREE.MeshStandardMaterial({
      color: '#fecaca',
      emissive: '#ef4444',
      emissiveIntensity: 1.45,
      roughness: 0.55,
    }),
    coolWhiteEmissive: new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: '#93c5fd',
      emissiveIntensity: 1.15,
      roughness: 0.6,
    }),
    neonSignA: new THREE.MeshStandardMaterial({
      map: textures.neonSignA,
      emissiveMap: textures.neonSignA,
      emissive: '#ffffff',
      emissiveIntensity: 0.92,
      roughness: 0.55,
      envMapIntensity: 0.2,
    }),
    neonSignB: new THREE.MeshStandardMaterial({
      map: textures.neonSignB,
      emissiveMap: textures.neonSignB,
      emissive: '#ffffff',
      emissiveIntensity: 0.92,
      roughness: 0.55,
      envMapIntensity: 0.2,
    }),
    neonSignC: new THREE.MeshStandardMaterial({
      map: textures.neonSignC,
      emissiveMap: textures.neonSignC,
      emissive: '#ffffff',
      emissiveIntensity: 0.82,
      roughness: 0.65,
      envMapIntensity: 0.2,
    }),
    guardrail: new THREE.MeshStandardMaterial({
      color: isShinjuku ? '#8a919c' : '#bfc7d4',
      roughness: 0.8,
      metalness: 0.16,
      envMapIntensity: 0.24,
    }),
    cable: new THREE.MeshStandardMaterial({
      color: '#10141c',
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.12,
    }),
    vendingBody: new THREE.MeshStandardMaterial({
      color: '#c4cbd6',
      roughness: 0.78,
      metalness: 0.15,
      envMapIntensity: 0.24,
    }),
    vendingFront: new THREE.MeshStandardMaterial({
      map: textures.vendingFront,
      emissiveMap: textures.vendingFront,
      emissive: '#dbeafe',
      emissiveIntensity: isShinjuku ? 0.52 : 0.92,
      roughness: 0.62,
      metalness: 0.06,
      envMapIntensity: 0.18,
    }),
    verticalSignA: new THREE.MeshStandardMaterial({
      map: textures.verticalSignA,
      emissiveMap: textures.verticalSignA,
      emissive: '#e0f2fe',
      emissiveIntensity: isShinjuku ? 0.48 : 0.86,
      roughness: 0.68,
      metalness: 0.04,
      envMapIntensity: 0.16,
    }),
    verticalSignB: new THREE.MeshStandardMaterial({
      map: textures.verticalSignB,
      emissiveMap: textures.verticalSignB,
      emissive: '#fde68a',
      emissiveIntensity: isShinjuku ? 0.44 : 0.82,
      roughness: 0.68,
      metalness: 0.04,
      envMapIntensity: 0.16,
    }),
  };
}

/**
 * Traditional Japanese Irimoya Pavilion (Jujutsu High Main Hall & Wings)
 * Built with stone ishigaki plinth, timber engawa veranda, shoji screens,
 * plaster frieze, exposed eaves rafters, double-tiered curved hip-and-gable roof, and gold ridge finials.
 */
export function buildTraditionalSchoolPavilion(
  lm: AreaLandmarkSpec,
  mats: StageMaterialPalette,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  const cast = !isSoftwareGl;
  const isMain = lm.type === 'school_main';

  // 1. Stepped stone foundation plinth (ishigaki)
  const plinthH = 1.2;
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 2.2, plinthH, lm.d + 2.4),
    mats.stonePlinth,
  );
  plinth.position.y = plinthH * 0.5;
  plinth.receiveShadow = cast;
  plinth.castShadow = cast;
  g.add(plinth);

  // 2. Wooden Engawa Veranda deck wrapping the building
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 1.8, 0.26, lm.d + 2.0),
    mats.darkWood,
  );
  deck.position.y = plinthH + 0.13;
  deck.receiveShadow = cast;
  g.add(deck);

  // 3. Lower dark timber wall core
  const bodyH = lm.h - 2.6;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w - 0.6, bodyH, lm.d - 0.6),
    mats.wood,
  );
  body.position.y = plinthH + bodyH * 0.5;
  body.castShadow = cast;
  body.receiveShadow = cast;
  g.add(body);

  // 4. Shoji sliding screen band on front/back or inward-facing side
  const shojiW = isMain ? lm.w * 0.78 : lm.w - 0.3;
  const shojiD = isMain ? lm.d - 0.3 : lm.d * 0.78;
  const shoji = new THREE.Mesh(
    new THREE.BoxGeometry(shojiW, 2.5, shojiD),
    mats.shojiLit,
  );
  shoji.position.y = plinthH + 1.75;
  g.add(shoji);

  // 5. White Shikkui plaster frieze band under eaves
  const plaster = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w - 0.35, 1.45, lm.d - 0.35),
    mats.plaster,
  );
  plaster.position.y = lm.h - 2.15;
  g.add(plaster);

  // 6. Exposed perimeter wooden veranda pillars & lintel beam
  const pillarGeo = new THREE.BoxGeometry(0.32, bodyH + 0.2, 0.32);
  const longAlongX = lm.w >= lm.d;
  if (longAlongX) {
    const count = Math.max(4, Math.floor(lm.w / 4.8));
    for (let i = 0; i <= count; i++) {
      const px = -lm.w * 0.48 + (i / count) * lm.w * 0.96;
      for (const sz of [-1, 1]) {
        const col = new THREE.Mesh(pillarGeo, mats.darkWood);
        col.position.set(px, plinthH + bodyH * 0.5, sz * (lm.d * 0.5 + 0.55));
        col.castShadow = cast;
        g.add(col);
      }
    }
  } else {
    const count = Math.max(4, Math.floor(lm.d / 4.4));
    for (let i = 0; i <= count; i++) {
      const pz = -lm.d * 0.48 + (i / count) * lm.d * 0.96;
      for (const sx of [-1, 1]) {
        const col = new THREE.Mesh(pillarGeo, mats.darkWood);
        col.position.set(sx * (lm.w * 0.5 + 0.55), plinthH + bodyH * 0.5, pz);
        col.castShadow = cast;
        g.add(col);
      }
    }
  }

  // Timber eave fascia collar beam
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 1.5, 0.4, lm.d + 1.5),
    mats.darkWood,
  );
  beam.position.y = lm.h - 1.3;
  g.add(beam);

  // 7. Flared Lower Eaves (Tier 1 Kawara Roof Skirt)
  const skirtGeo = new THREE.CylinderGeometry(
    Math.SQRT1_2 * 0.88,
    Math.SQRT1_2 * 1.15,
    1.5,
    4,
  );
  skirtGeo.rotateY(Math.PI / 4);
  const skirt = new THREE.Mesh(skirtGeo, mats.roofTile);
  skirt.scale.set(lm.w + 3.2, 1, lm.d + 3.2);
  skirt.position.y = lm.h - 0.55;
  skirt.castShadow = cast;
  skirt.receiveShadow = cast;
  g.add(skirt);

  // 8. Upper Pitched Irimoya Gable Roof (Extruded triangular prism along long axis)
  const ridgeLen = longAlongX ? lm.w * 0.88 : lm.d * 0.88;
  const roofSpan = longAlongX ? lm.d + 2.2 : lm.w + 2.2;
  const roofPeak = isMain ? 4.2 : 3.2;

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-roofSpan * 0.5, 0);
  gableShape.quadraticCurveTo(-roofSpan * 0.22, roofPeak * 0.45, 0, roofPeak);
  gableShape.quadraticCurveTo(roofSpan * 0.22, roofPeak * 0.45, roofSpan * 0.5, 0);
  gableShape.closePath();

  const upperGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: ridgeLen,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.14,
    bevelSegments: 2,
  });
  upperGeo.translate(0, 0, -ridgeLen * 0.5);
  if (longAlongX) {
    upperGeo.rotateY(Math.PI / 2);
  }
  const upperRoof = new THREE.Mesh(upperGeo, mats.roofTile);
  upperRoof.position.y = lm.h + 0.1;
  upperRoof.castShadow = cast;
  g.add(upperRoof);

  // 9. Prominent Ornate Roof Ridge Beam (Mune) + Gold End Finials (Onigawara)
  const ridgeBeam = new THREE.Mesh(
    new THREE.BoxGeometry(
      longAlongX ? ridgeLen + 1.2 : 0.72,
      0.62,
      longAlongX ? 0.72 : ridgeLen + 1.2,
    ),
    mats.darkMetal,
  );
  ridgeBeam.position.y = lm.h + roofPeak + 0.22;
  g.add(ridgeBeam);

  for (const dir of [-1, 1]) {
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mats.goldTrim);
    finial.scale.set(0.7, 1.5, 0.7);
    if (longAlongX) {
      finial.position.set(dir * (ridgeLen * 0.5 + 0.55), lm.h + roofPeak + 0.58, 0);
    } else {
      finial.position.set(0, lm.h + roofPeak + 0.58, dir * (ridgeLen * 0.5 + 0.55));
    }
    g.add(finial);
  }

  // 10. Grand Entry Porch & Stone Steps (Main Hall Front)
  if (isMain) {
    const porchZ = lm.d * 0.5 + 2.4;
    // Entry stone steps
    for (let s = 0; s < 4; s++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(8.6 - s * 0.3, 0.3, 3.2 - s * 0.65),
        mats.stonePlinth,
      );
      step.position.set(0, 0.15 + s * 0.3, porchZ + 1.2 - s * 0.32);
      step.receiveShadow = cast;
      g.add(step);
    }
    // Karahafu-style protruding entry gable canopy
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.55, 4.4), mats.roofTile);
    porchRoof.position.set(0, 5.4, porchZ);
    porchRoof.castShadow = cast;
    g.add(porchRoof);
    const porchRidge = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.9, 4), mats.roofTile);
    porchRidge.rotation.y = Math.PI / 4;
    porchRidge.scale.set(1.4, 1, 0.72);
    porchRidge.position.set(0, 6.45, porchZ);
    g.add(porchRidge);

    for (const sx of [-3.6, 3.6]) {
      const pCol = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 4.2, 10),
        mats.vermilion,
      );
      pCol.position.set(sx, 3.3, porchZ + 1.4);
      pCol.castShadow = cast;
      g.add(pCol);
      // Hanging warm eave lantern
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.65, 8), mats.amberEmissive);
      lantern.position.set(sx * 0.72, 4.55, porchZ + 1.35);
      g.add(lantern);
    }
  }

  return g;
}

/**
 * Sugisawa 3-Story High School Building:
 * Recessed classroom bays, projecting horizontal floor balconies with metal handrails,
 * concrete pilasters, rooftop chain-link fence, stair penthouse, water tower, and glowing school clock.
 */
export function buildJapaneseSchool3F(
  lm: AreaLandmarkSpec,
  index: number,
  mats: StageMaterialPalette,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  const cast = !isSoftwareGl;
  const isMain = index === 0;
  const floors = Math.max(2, Math.round(lm.h / 4.2));

  // 1. Concrete foundation plinth
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 0.8, 0.9, lm.d + 0.8),
    mats.concreteDark,
  );
  base.position.y = 0.45;
  base.receiveShadow = cast;
  g.add(base);

  // 2. Main Recessed Classroom Core
  const core = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w - 0.8, lm.h - 0.6, lm.d - 0.8),
    mats.schoolWall,
  );
  core.position.y = (lm.h - 0.6) * 0.5 + 0.3;
  core.castShadow = cast;
  core.receiveShadow = cast;
  g.add(core);

  // 3. Projecting Concrete Floor Slabs & Balcony Handrails on each story
  const floorH = (lm.h - 0.8) / floors;
  const longX = lm.w >= lm.d;
  for (let f = 1; f <= floors; f++) {
    const y = 0.8 + f * floorH;
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(lm.w + 0.6, 0.42, lm.d + 0.6),
      mats.concrete,
    );
    slab.position.y = y;
    slab.castShadow = cast;
    slab.receiveShadow = cast;
    g.add(slab);

    // Courtyard-facing exterior balcony handrail on intermediate floors
    if (f < floors) {
      if (longX) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(lm.w + 0.4, 0.08, 0.08),
          mats.darkMetal,
        );
        rail.position.set(0, y + 1.05, lm.d * 0.5 + 0.25);
        g.add(rail);
        const midRail = new THREE.Mesh(
          new THREE.BoxGeometry(lm.w + 0.4, 0.05, 0.05),
          mats.darkMetal,
        );
        midRail.position.set(0, y + 0.58, lm.d * 0.5 + 0.25);
        g.add(midRail);
      } else {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.08, lm.d + 0.4),
          mats.darkMetal,
        );
        rail.position.set(lm.w * 0.5 + 0.25, y + 1.05, 0);
        g.add(rail);
      }
    }
  }

  // 4. Vertical Concrete Structural Pilasters dividing classroom bays
  const pilasterGeo = new THREE.BoxGeometry(0.55, lm.h, 0.55);
  if (longX) {
    const bays = Math.max(4, Math.floor(lm.w / 6.5));
    for (let b = 0; b <= bays; b++) {
      const px = -lm.w * 0.5 + (b / bays) * lm.w;
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(pilasterGeo, mats.concrete);
        p.position.set(px, lm.h * 0.5, sz * (lm.d * 0.5 - 0.1));
        g.add(p);
      }
    }
  } else {
    const bays = Math.max(4, Math.floor(lm.d / 6.5));
    for (let b = 0; b <= bays; b++) {
      const pz = -lm.d * 0.5 + (b / bays) * lm.d;
      for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(pilasterGeo, mats.concrete);
        p.position.set(sx * (lm.w * 0.5 - 0.1), lm.h * 0.5, pz);
        g.add(p);
      }
    }
  }

  // 5. Iconic Rooftop Concrete Parapet + Tall Chain-Link Safety Fence
  const parapetH = 0.65;
  const fenceH = 2.3;
  const walls: [number, number, number, number][] = [
    [0, lm.d * 0.5 - 0.15, lm.w, 0.32],
    [0, -lm.d * 0.5 + 0.15, lm.w, 0.32],
    [lm.w * 0.5 - 0.15, 0, 0.32, lm.d],
    [-lm.w * 0.5 + 0.15, 0, 0.32, lm.d],
  ];
  for (const [wx, wz, ww, wd] of walls) {
    const para = new THREE.Mesh(new THREE.BoxGeometry(ww, parapetH, wd), mats.concreteDark);
    para.position.set(wx, lm.h + parapetH * 0.5, wz);
    g.add(para);

    // Translucent chain-link fence sheet
    const fPanel = new THREE.Mesh(
      new THREE.BoxGeometry(ww > wd ? ww : 0.06, fenceH, wd > ww ? wd : 0.06),
      mats.fencePanel,
    );
    fPanel.position.set(wx, lm.h + parapetH + fenceH * 0.5, wz);
    g.add(fPanel);

    // Top metal rail
    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(ww > wd ? ww : 0.1, 0.1, wd > ww ? wd : 0.1),
      mats.darkMetal,
    );
    topRail.position.set(wx, lm.h + parapetH + fenceH, wz);
    g.add(topRail);
  }

  // 6. Rooftop Access Penthouse (Tōya) & Elevated Water Tank
  const pent = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.2, 5.2), mats.concrete);
  pent.position.set(-lm.w * 0.28, lm.h + 1.6, -lm.d * 0.15);
  pent.castShadow = cast;
  g.add(pent);
  const pentDoor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 0.18), mats.darkMetal);
  pentDoor.position.set(-lm.w * 0.28, lm.h + 1.1, -lm.d * 0.15 + 2.62);
  g.add(pentDoor);

  // Elevated water tank on 4 legs
  const tankX = lm.w * 0.26;
  const tankZ = -lm.d * 0.18;
  for (const lx of [-1.0, 1.0]) {
    for (const lz of [-1.0, 1.0]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.6, 6), mats.darkMetal);
      leg.position.set(tankX + lx, lm.h + 0.8, tankZ + lz);
      g.add(leg);
    }
  }
  const tank = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.1, 3.0), mats.concreteDark);
  tank.position.set(tankX, lm.h + 2.55, tankZ);
  g.add(tank);

  // 7. Main School Entrance Canopy & Glowing Circular School Clock
  if (isMain) {
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.45, 3.8), mats.concreteDark);
    canopy.position.set(0, 4.1, lm.d * 0.5 + 1.9);
    canopy.castShadow = cast;
    g.add(canopy);
    for (const sx of [-4.2, 4.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 4.1, 8), mats.concrete);
      col.position.set(sx, 2.05, lm.d * 0.5 + 3.2);
      g.add(col);
    }
    const clockRim = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.35, 0.24, 24),
      mats.darkMetal,
    );
    clockRim.rotation.x = Math.PI / 2;
    clockRim.position.set(0, lm.h - 1.5, lm.d * 0.5 + 0.32);
    g.add(clockRim);
    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.12, 0.28, 24),
      mats.coolWhiteEmissive,
    );
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(0, lm.h - 1.5, lm.d * 0.5 + 0.34);
    g.add(clockFace);
    // Clock hands (set to ominous midnight 11:55)
    const hHand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.08), mats.darkMetal);
    hHand.position.set(-0.14, lm.h - 1.25, lm.d * 0.5 + 0.52);
    hHand.rotation.z = 0.35;
    g.add(hHand);
    const mHand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.08), mats.darkMetal);
    mHand.position.set(-0.22, lm.h - 1.12, lm.d * 0.5 + 0.54);
    mHand.rotation.z = 0.52;
    g.add(mHand);
  }

  return g;
}

/**
 * Elevated School Skybridge (渡り廊下) — open underneath so players can run below OR fight on top!
 */
export function buildElevatedSkybridge(
  lm: AreaLandmarkSpec,
  mats: StageMaterialPalette,
  physics: PhysicsAABB,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  const cast = !isSoftwareGl;
  const clearanceY = lm.h - 3.2;

  // Elevated corridor floor & roof slabs
  const floor = new THREE.Mesh(new THREE.BoxGeometry(lm.w, 0.48, lm.d), mats.concreteDark);
  floor.position.y = clearanceY + 0.24;
  floor.castShadow = cast;
  g.add(floor);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(lm.w + 0.6, 0.42, lm.d + 0.6), mats.concrete);
  roof.position.y = lm.h - 0.21;
  roof.castShadow = cast;
  roof.receiveShadow = cast;
  g.add(roof);

  // Glazed corridor sides + dark structural truss mullions
  const glassCore = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w - 0.3, 2.4, lm.d - 0.5),
    mats.cityGlass,
  );
  glassCore.position.y = clearanceY + 1.65;
  g.add(glassCore);

  const ribCount = 6;
  for (let i = 0; i <= ribCount; i++) {
    const rx = -lm.w * 0.46 + (i / ribCount) * lm.w * 0.92;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.0, lm.d + 0.18), mats.darkMetal);
    rib.position.set(rx, clearanceY + 1.65, 0);
    g.add(rib);
  }

  // Two supporting concrete piers (leaving center wide open to run underneath)
  for (const px of [-lm.w * 0.34, lm.w * 0.34]) {
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, clearanceY + 0.2, lm.d * 0.72),
      mats.concrete,
    );
    pier.position.set(px, clearanceY * 0.5, 0);
    pier.castShadow = cast;
    g.add(pier);

    physics.addBox({
      id: `skybridge_pier_${px}`,
      x: lm.x + px,
      z: lm.z,
      width: 1.2,
      depth: lm.d * 0.72,
      height: clearanceY,
    });
  }

  // Register elevated bridge deck AABB (open below clearanceY!)
  physics.addBox({
    id: `lm_skybridge`,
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
 * Japanese School Gymnasium (体育館):
 * Concrete lower hall, exterior structural buttresses, high clerestory window strip,
 * barrel-vaulted arched metal roof, and covered front entrance.
 */
export function buildSchoolGym(
  lm: AreaLandmarkSpec,
  mats: StageMaterialPalette,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  const cast = !isSoftwareGl;
  const wallH = lm.h * 0.72;
  const archH = lm.h - wallH;

  // Main concrete box hull
  const body = new THREE.Mesh(new THREE.BoxGeometry(lm.w, wallH, lm.d), mats.concrete);
  body.position.y = wallH * 0.5;
  body.castShadow = cast;
  body.receiveShadow = cast;
  g.add(body);

  // High clerestory window ribbon
  const clerestory = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 0.16, 1.5, lm.d * 0.86),
    mats.cityGlass,
  );
  clerestory.position.y = wallH - 1.3;
  g.add(clerestory);

  // Exterior structural buttress ribs along long sides
  const ribs = 6;
  for (let i = 0; i <= ribs; i++) {
    const rz = -lm.d * 0.45 + (i / ribs) * lm.d * 0.9;
    for (const sx of [-1, 1]) {
      const but = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, wallH + 0.2, 0.65),
        mats.concreteDark,
      );
      but.position.set(sx * (lm.w * 0.5 + 0.35), wallH * 0.5, rz);
      g.add(but);
    }
  }

  // Barrel-vaulted corrugated metal roof (half-cylinder stretched to match width)
  const vaultGeo = new THREE.CylinderGeometry(
    lm.w * 0.52,
    lm.w * 0.52,
    lm.d + 1.4,
    18,
    1,
    false,
    0,
    Math.PI,
  );
  vaultGeo.rotateZ(Math.PI / 2);
  vaultGeo.rotateY(Math.PI / 2);
  const vault = new THREE.Mesh(vaultGeo, mats.roofTile);
  vault.scale.set(1, archH / (lm.w * 0.52), 1);
  vault.position.y = wallH;
  vault.castShadow = cast;
  vault.receiveShadow = cast;
  g.add(vault);

  // Front entrance double doors & steel awning facing courtyard (-X)
  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 8.2), mats.darkMetal);
  awning.position.set(-lm.w * 0.5 - 1.6, 3.8, 0);
  g.add(awning);
  const entryLight = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 5.0), mats.coolWhiteEmissive);
  entryLight.position.set(-lm.w * 0.5 - 0.3, 3.55, 0);
  g.add(entryLight);

  return g;
}

/**
 * Detention Center Brutalist Concrete Block & Wings (霧の少年院):
 * Ribbed fortress buttress fins, deep recessed barred cell slits, heavy cornice,
 * blast entrance overhang, roof vents, and ominous crimson beacons.
 */
export function buildDetentionBlock(
  lm: AreaLandmarkSpec,
  mats: StageMaterialPalette,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  const cast = !isSoftwareGl;
  const isMain = lm.type === 'detention_block';

  // Stepped brutalist base bunker plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 1.6, 1.8, lm.d + 1.6),
    mats.concreteDark,
  );
  plinth.position.y = 0.9;
  plinth.receiveShadow = cast;
  g.add(plinth);

  // Main monolithic reinforced concrete core
  const body = new THREE.Mesh(new THREE.BoxGeometry(lm.w, lm.h, lm.d), mats.concrete);
  body.position.y = lm.h * 0.5;
  body.castShadow = cast;
  body.receiveShadow = cast;
  g.add(body);

  // Deep rhythmic vertical concrete buttress fins + recessed cell window slits
  const longX = lm.w >= lm.d;
  const finCount = Math.max(6, Math.floor((longX ? lm.w : lm.d) / 5.2));
  for (let i = 0; i <= finCount; i++) {
    const t = -0.47 + (i / finCount) * 0.94;
    if (longX) {
      const fx = t * lm.w;
      for (const sz of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.85, lm.h - 0.6, 1.35), mats.concreteDark);
        fin.position.set(fx, lm.h * 0.5, sz * (lm.d * 0.5 + 0.35));
        fin.castShadow = cast;
        g.add(fin);
      }
      // Barred cell window slits between fins
      if (i < finCount) {
        const wx = fx + (lm.w * 0.94) / (finCount * 2);
        for (let row = 0; row < 2; row++) {
          const lit = (i + row * 3) % 5 === 0;
          const slit = new THREE.Mesh(
            new THREE.BoxGeometry(2.1, 1.05, 0.25),
            lit ? mats.cyanEmissive : mats.darkMetal,
          );
          slit.position.set(wx, 4.4 + row * 4.2, lm.d * 0.5 + 0.06);
          g.add(slit);
        }
      }
    } else {
      const fz = t * lm.d;
      for (const sx of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(1.35, lm.h - 0.6, 0.85), mats.concreteDark);
        fin.position.set(sx * (lm.w * 0.5 + 0.35), lm.h * 0.5, fz);
        fin.castShadow = cast;
        g.add(fin);
      }
    }
  }

  // Heavy overhanging concrete roof parapet cornice + razor-wire rail
  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 1.5, 1.1, lm.d + 1.5),
    mats.concreteDark,
  );
  cornice.position.y = lm.h - 0.35;
  g.add(cornice);

  // Rooftop industrial exhaust stacks & AC housing
  const ventBox = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.4, 5.0), mats.concreteDark);
  ventBox.position.set(lm.w * 0.2, lm.h + 1.2, 0);
  g.add(ventBox);
  for (const sx of [-1.5, 1.5]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 3.4, 8), mats.darkMetal);
    stack.position.set(lm.w * 0.2 + sx, lm.h + 2.8, 0);
    g.add(stack);
  }

  // Main block heavy blast gate entrance + red alarm beacons
  if (isMain) {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(13.0, 1.4, 4.6), mats.concreteDark);
    hood.position.set(0, 5.4, lm.d * 0.5 + 2.0);
    hood.castShadow = cast;
    g.add(hood);
    const blastDoor = new THREE.Mesh(new THREE.BoxGeometry(7.6, 4.6, 0.45), mats.darkMetal);
    blastDoor.position.set(0, 2.3, lm.d * 0.5 + 0.15);
    g.add(blastDoor);
    for (const bx of [-4.6, 4.6]) {
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mats.crimsonEmissive);
      beacon.position.set(bx, 5.2, lm.d * 0.5 + 4.3);
      g.add(beacon);
    }
  }

  return g;
}

/**
 * Detention Center Elevated Watchtower (監視塔):
 * 4-legged cross-braced lattice tower, elevated cantilevered guard cabin with dark glazing,
 * perimeter catwalk railing, radio mast, and an animated sweeping volumetric searchlight!
 */
export function buildWatchtower(
  lm: AreaLandmarkSpec,
  mats: StageMaterialPalette,
  isSoftwareGl: boolean,
): { group: THREE.Group; searchlightPivot: THREE.Group } {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  const cast = !isSoftwareGl;
  const deckY = lm.h - 4.2;

  // Concrete foundation pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(lm.w + 1.2, 1.0, lm.d + 1.2), mats.concreteDark);
  pad.position.y = 0.5;
  g.add(pad);

  // 4 tapered corner concrete/steel legs
  const legSpread = lm.w * 0.38;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, deckY, 0.75),
        mats.concrete,
      );
      leg.position.set(sx * legSpread, deckY * 0.5, sz * legSpread);
      leg.castShadow = cast;
      g.add(leg);
    }
  }

  // Horizontal steel truss tie rings every 4.2m
  for (let y = 4.0; y < deckY - 0.5; y += 4.2) {
    const ring = new THREE.Mesh(
      new THREE.BoxGeometry(legSpread * 2 + 0.6, 0.35, legSpread * 2 + 0.6),
      mats.darkMetal,
    );
    ring.position.y = y;
    g.add(ring);
  }

  // Cantilevered guard deck & perimeter safety railing
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 1.8, 0.65, lm.d + 1.8),
    mats.concreteDark,
  );
  deck.position.y = deckY;
  deck.castShadow = cast;
  g.add(deck);

  // Guardhouse booth with wrap-around dark glass & warm interior glow
  const boothLower = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w * 0.82, 1.3, lm.d * 0.82),
    mats.concrete,
  );
  boothLower.position.y = deckY + 0.95;
  g.add(boothLower);

  const boothGlass = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w * 0.8, 1.8, lm.d * 0.8),
    mats.cityGlassDark,
  );
  boothGlass.position.y = deckY + 2.45;
  g.add(boothGlass);

  // Overhanging angled roof cap + warning beacon & antenna
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(lm.w + 2.2, 0.55, lm.d + 2.2),
    mats.darkMetal,
  );
  roof.position.y = lm.h - 0.28;
  roof.castShadow = cast;
  g.add(roof);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 5.2, 6), mats.darkMetal);
  mast.position.y = lm.h + 2.6;
  g.add(mast);

  const redTip = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), mats.crimsonEmissive);
  redTip.position.y = lm.h + 5.3;
  g.add(redTip);

  // Sweeping Searchlight Pivot + Volumetric Light Cone
  const searchlightPivot = new THREE.Group();
  searchlightPivot.position.set(0, deckY + 0.2, 0);
  const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.8, 10), mats.darkMetal);
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 0, -lm.d * 0.52);
  searchlightPivot.add(lampHousing);

  const coneLen = 36;
  const coneGeo = new THREE.ConeGeometry(8.5, coneLen, 16, 1, true);
  coneGeo.translate(0, -coneLen * 0.5, 0);
  coneGeo.rotateX(Math.PI / 2 + 0.34);
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.085,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.set(0, 0, -lm.d * 0.55);
  searchlightPivot.add(cone);
  g.add(searchlightPivot);

  return { group: g, searchlightPivot };
}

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

export interface UtilityPoleNode {
  x: number;
  z: number;
  rotY?: number;
  tiltZ?: number;
  hasTransformer?: boolean;
}

export interface GuardrailRun {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  yOffset?: number;
}

export interface TrafficSignalPlacement {
  x: number;
  z: number;
  rotY: number;
  tiltZ?: number;
  greenActive?: boolean;
}

export interface VendingMachinePlacement {
  x: number;
  z: number;
  rotY: number;
  bodyTint?: string;
  yOffset?: number;
}

export interface VerticalSignPlacement {
  x: number;
  z: number;
  y: number;
  rotY: number;
  variant: 'A' | 'B';
  tiltZ?: number;
  withPole?: boolean;
}

export interface StreetDetailsConfig {
  poleChains: UtilityPoleNode[][];
  guardrails: GuardrailRun[];
  signals: TrafficSignalPlacement[];
  vendingMachines: VendingMachinePlacement[];
  verticalSigns: VerticalSignPlacement[];
  isRuined?: boolean;
}

function mergeTubeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    const pos = g.getAttribute('position');
    if (!pos) continue;
    totalVerts += pos.count;
    totalIndices += g.index ? g.index.count : pos.count;
  }
  if (totalVerts === 0) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vertOffset = 0;
  let idxOffset = 0;
  for (const g of geos) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    if (!pos) continue;
    positions.set(pos.array as Float32Array, vertOffset * 3);
    if (norm) {
      normals.set(norm.array as Float32Array, vertOffset * 3);
    }
    if (g.index) {
      const idxArr = g.index.array;
      for (let i = 0; i < idxArr.length; i++) {
        indices[idxOffset + i] = idxArr[i] + vertOffset;
      }
      idxOffset += idxArr.length;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[idxOffset + i] = vertOffset + i;
      }
      idxOffset += pos.count;
    }
    vertOffset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Eye-level Japanese urban street dressing (non-colliding decorative layer):
 * Utility poles with sagging overhead cables, steel guardrails, traffic signals,
 * softly glowing vending machines, and restrained vertical projecting shop signs.
 * Batched via InstancedMesh and merged cable geometry to keep draw calls low.
 */
export function buildJapaneseStreetDetails(
  cfg: StreetDetailsConfig,
  mats: StageMaterialPalette,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'japanese_street_details';
  const dummy = new THREE.Object3D();
  const cast = !isSoftwareGl;
  const ruined = Boolean(cfg.isRuined);

  // 1. Utility Poles (電柱) + Crossarms + Pole Transformers + Merged Sagging Cables (電線)
  const allPoles: UtilityPoleNode[] = [];
  for (const chain of cfg.poleChains) {
    for (const node of chain) allPoles.push(node);
  }

  if (allPoles.length > 0) {
    const poleH = 9.6;
    const poleGeo = new THREE.CylinderGeometry(0.13, 0.21, poleH, 8);
    const armGeo = new THREE.BoxGeometry(1.78, 0.11, 0.11);
    const transGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.84, 8);

    const poleInst = new THREE.InstancedMesh(poleGeo, mats.concrete, allPoles.length);
    const armInst = new THREE.InstancedMesh(armGeo, mats.darkMetal, allPoles.length * 2);
    const transNodes = allPoles.filter((p) => p.hasTransformer);
    const transInst =
      transNodes.length > 0
        ? new THREE.InstancedMesh(transGeo, mats.concreteDark, transNodes.length)
        : null;

    let armIdx = 0;
    let transIdx = 0;
    for (let i = 0; i < allPoles.length; i++) {
      const p = allPoles[i];
      const ry = p.rotY ?? 0;
      const tz = p.tiltZ ?? 0;

      dummy.position.set(p.x, poleH * 0.5, p.z);
      dummy.rotation.set(0, ry, tz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      // Upper and lower steel crossarms
      for (const armY of [8.55, 7.65]) {
        const shiftX = -Math.sin(tz) * (armY - poleH * 0.5);
        dummy.position.set(p.x + shiftX, armY, p.z);
        dummy.rotation.set(0, ry, tz);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        armInst.setMatrixAt(armIdx++, dummy.matrix);
      }

      if (p.hasTransformer && transInst) {
        const offsetX = Math.cos(ry) * 0.36;
        const offsetZ = -Math.sin(ry) * 0.36;
        dummy.position.set(p.x + offsetX, 6.65, p.z + offsetZ);
        dummy.rotation.set(0, ry, tz);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        transInst.setMatrixAt(transIdx++, dummy.matrix);
      }
    }

    poleInst.castShadow = cast;
    poleInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    armInst.instanceMatrix.needsUpdate = true;
    armInst.computeBoundingSphere();
    g.add(poleInst, armInst);
    if (transInst) {
      transInst.instanceMatrix.needsUpdate = true;
      transInst.computeBoundingSphere();
      g.add(transInst);
    }

    // Build sagging overhead cables across each chain into a single merged mesh
    const cableGeos: THREE.BufferGeometry[] = [];
    const wireOffsets: [number, number][] = [
      [-0.72, 8.55],
      [0.72, 8.55],
      [0.0, 7.65],
    ];
    for (const chain of cfg.poleChains) {
      for (let i = 0; i < chain.length - 1; i++) {
        const a = chain[i];
        const b = chain[i + 1];
        const ryA = a.rotY ?? 0;
        const ryB = b.rotY ?? 0;
        const tzA = a.tiltZ ?? 0;
        const tzB = b.tiltZ ?? 0;
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        const sagBase = Math.min(1.6, Math.max(0.45, dist * 0.048));

        for (let w = 0; w < wireOffsets.length; w++) {
          const [lat, wy] = wireOffsets[w];
          const ax = a.x + Math.cos(ryA) * lat - Math.sin(tzA) * (wy - poleH * 0.5);
          const az = a.z - Math.sin(ryA) * lat;
          const bx = b.x + Math.cos(ryB) * lat - Math.sin(tzB) * (wy - poleH * 0.5);
          const bz = b.z - Math.sin(ryB) * lat;

          const extraSag = ruined && (i + w) % 3 === 0 ? 1.15 : 0;
          const sag = sagBase + (w === 2 ? 0.16 : 0) + extraSag;
          const p0 = new THREE.Vector3(ax, wy, az);
          const p1 = new THREE.Vector3(
            THREE.MathUtils.lerp(ax, bx, 0.25),
            wy - sag * 0.72,
            THREE.MathUtils.lerp(az, bz, 0.25),
          );
          const p2 = new THREE.Vector3((ax + bx) * 0.5, wy - sag, (az + bz) * 0.5);
          const p3 = new THREE.Vector3(
            THREE.MathUtils.lerp(ax, bx, 0.75),
            wy - sag * 0.72,
            THREE.MathUtils.lerp(az, bz, 0.75),
          );
          const p4 = new THREE.Vector3(bx, wy, bz);

          const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4]);
          cableGeos.push(new THREE.TubeGeometry(curve, 8, 0.028, 4, false));
        }
      }
    }
    const mergedCables = mergeTubeGeometries(cableGeos);
    if (mergedCables) {
      const cableMesh = new THREE.Mesh(mergedCables, mats.cable);
      g.add(cableMesh);
    }
  }

  // 2. Japanese Steel Guardrails (ガードレール)
  interface RailSeg {
    cx: number;
    cz: number;
    y: number;
    len: number;
    rotY: number;
    tiltZ: number;
  }
  const railSegs: RailSeg[] = [];
  const railPosts: { x: number; y: number; z: number; tiltZ: number }[] = [];
  const segLen = 3.8;
  for (let r = 0; r < cfg.guardrails.length; r++) {
    const run = cfg.guardrails[r];
    const dx = run.x2 - run.x1;
    const dz = run.z2 - run.z1;
    const totalLen = Math.hypot(dx, dz);
    if (totalLen < 1.2) continue;
    const count = Math.max(1, Math.round(totalLen / segLen));
    const stepLen = totalLen / count;
    const rotY = Math.atan2(-dz, dx);
    const baseY = run.yOffset ?? 0;

    for (let s = 0; s < count; s++) {
      // Leave occasional blown-out gaps in ruined Shinjuku
      if (ruined && (r + s) % 5 === 2) continue;
      const t0 = s / count;
      const t1 = (s + 1) / count;
      const tm = (t0 + t1) * 0.5;
      const tilt = ruined && (r + s) % 3 === 0 ? ((s % 2 === 0 ? 1 : -1) * 0.14) : 0;
      railSegs.push({
        cx: run.x1 + dx * tm,
        cz: run.z1 + dz * tm,
        y: baseY,
        len: stepLen * 0.98,
        rotY,
        tiltZ: tilt,
      });
      railPosts.push({
        x: run.x1 + dx * t0,
        y: baseY,
        z: run.z1 + dz * t0,
        tiltZ: tilt * 0.7,
      });
      if (s === count - 1) {
        railPosts.push({
          x: run.x1 + dx * t1,
          y: baseY,
          z: run.z1 + dz * t1,
          tiltZ: tilt * 0.7,
        });
      }
    }
  }

  if (railSegs.length > 0) {
    const beamGeo = new THREE.BoxGeometry(1, 0.32, 0.1);
    const postGeo = new THREE.CylinderGeometry(0.05, 0.055, 0.8, 6);
    const beamInst = new THREE.InstancedMesh(beamGeo, mats.guardrail, railSegs.length);
    const postInst = new THREE.InstancedMesh(postGeo, mats.guardrail, railPosts.length);

    for (let i = 0; i < railSegs.length; i++) {
      const seg = railSegs[i];
      dummy.position.set(seg.cx, seg.y + 0.62, seg.cz);
      dummy.rotation.set(0, seg.rotY, seg.tiltZ);
      dummy.scale.set(seg.len, 1, 1);
      dummy.updateMatrix();
      beamInst.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < railPosts.length; i++) {
      const p = railPosts[i];
      dummy.position.set(p.x, p.y + 0.4, p.z);
      dummy.rotation.set(0, 0, p.tiltZ);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }
    beamInst.instanceMatrix.needsUpdate = true;
    beamInst.computeBoundingSphere();
    postInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere();
    g.add(beamInst, postInst);
  }

  // 3. Japanese Traffic Signals (信号機 — vehicle gantry + pedestrian box)
  if (cfg.signals.length > 0) {
    const n = cfg.signals.length;
    const sPoleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.13, 0.17, 6.6, 8),
      mats.darkMetal,
      n,
    );
    const sArmInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(3.8, 0.14, 0.14),
      mats.darkMetal,
      n,
    );
    const sHeadInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.42, 0.48, 0.34),
      mats.darkMetal,
      n,
    );
    const sPedInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.32, 0.72, 0.24),
      mats.darkMetal,
      n,
    );
    const sRedInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.125, 8, 8),
      mats.crimsonEmissive,
      n,
    );
    const sCyanInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.125, 8, 8),
      mats.cyanEmissive,
      n,
    );

    const localPos = new THREE.Vector3();
    const rotQuat = new THREE.Quaternion();
    const euler = new THREE.Euler();

    for (let i = 0; i < n; i++) {
      const s = cfg.signals[i];
      const tilt = s.tiltZ ?? 0;
      euler.set(0, s.rotY, tilt);
      rotQuat.setFromEuler(euler);

      const place = (inst: THREE.InstancedMesh, lx: number, ly: number, lz: number) => {
        localPos.set(lx, ly, lz).applyQuaternion(rotQuat);
        dummy.position.set(s.x + localPos.x, localPos.y, s.z + localPos.z);
        dummy.quaternion.copy(rotQuat);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      };

      place(sPoleInst, 0, 3.3, 0);
      place(sArmInst, 1.85, 6.1, 0);
      place(sHeadInst, 2.95, 6.1, 0.16);
      place(sPedInst, 0.28, 3.1, 0.18);

      const isGreen = Boolean(s.greenActive);
      // Vehicle light + pedestrian light glow
      place(sRedInst, isGreen ? 0.28 : 2.52, isGreen ? 3.26 : 6.1, isGreen ? 0.32 : 0.35);
      place(sCyanInst, isGreen ? 3.38 : 0.28, isGreen ? 6.1 : 2.94, isGreen ? 0.35 : 0.32);
    }

    for (const inst of [sPoleInst, sArmInst, sHeadInst, sPedInst, sRedInst, sCyanInst]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      g.add(inst);
    }
  }

  // 4. Softly Glowing Japanese Vending Machines (自動販売機) + Ground Glow Pools
  if (cfg.vendingMachines.length > 0) {
    const n = cfg.vendingMachines.length;
    const bodyInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.18, 1.9, 0.72),
      mats.vendingBody,
      n,
    );
    const frontInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.08, 1.8),
      mats.vendingFront,
      n,
    );
    const poolMat = new THREE.MeshBasicMaterial({
      map: textures.lightPool,
      color: ruined ? '#93c5fd' : '#bae6fd',
      transparent: true,
      opacity: ruined ? 0.14 : 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const poolInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.4, 2.8), poolMat, n);

    const tint = new THREE.Color();
    const fwd = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const vm = cfg.vendingMachines[i];
      const baseY = vm.yOffset ?? 0;

      dummy.position.set(vm.x, baseY + 0.95, vm.z);
      dummy.rotation.set(0, vm.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);
      tint.set(vm.bodyTint ?? (i % 3 === 0 ? '#cbd5e1' : i % 3 === 1 ? '#94a3b8' : '#7f2d2d'));
      bodyInst.setColorAt(i, tint);

      fwd.set(Math.sin(vm.rotY), 0, Math.cos(vm.rotY));
      dummy.position.set(vm.x + fwd.x * 0.368, baseY + 0.95, vm.z + fwd.z * 0.368);
      dummy.rotation.set(0, vm.rotY, 0);
      dummy.updateMatrix();
      frontInst.setMatrixAt(i, dummy.matrix);

      // Soft ground glow pool right in front of the vending machine
      dummy.position.set(vm.x + fwd.x * 1.15, baseY + 0.045, vm.z + fwd.z * 1.15);
      dummy.rotation.set(-Math.PI / 2, 0, vm.rotY);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poolInst.setMatrixAt(i, dummy.matrix);
    }

    bodyInst.castShadow = cast;
    bodyInst.instanceMatrix.needsUpdate = true;
    if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
    bodyInst.computeBoundingSphere();
    frontInst.instanceMatrix.needsUpdate = true;
    frontInst.computeBoundingSphere();
    poolInst.instanceMatrix.needsUpdate = true;
    poolInst.computeBoundingSphere();
    g.add(bodyInst, frontInst, poolInst);
  }

  // 5. Restrained Japanese Vertical Projecting Shop Signs (店舗縦看板・袖看板)
  if (cfg.verticalSigns.length > 0) {
    const signsA = cfg.verticalSigns.filter((s) => s.variant === 'A');
    const signsB = cfg.verticalSigns.filter((s) => s.variant === 'B');
    const allSigns = cfg.verticalSigns;
    const poleSigns = allSigns.filter((s) => s.withPole);

    const frameInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.16, 2.75, 0.82),
      mats.darkMetal,
      allSigns.length,
    );
    const bracketInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.14, 0.1, 0.72),
      mats.darkMetal,
      allSigns.length * 2,
    );
    const signPoleInst =
      poleSigns.length > 0
        ? new THREE.InstancedMesh(
            new THREE.CylinderGeometry(0.08, 0.11, 1, 6),
            mats.darkMetal,
            poleSigns.length,
          )
        : null;

    let bIdx = 0;
    let spIdx = 0;
    const rotQ = new THREE.Quaternion();
    const eul = new THREE.Euler();
    const localV = new THREE.Vector3();

    for (let i = 0; i < allSigns.length; i++) {
      const sg = allSigns[i];
      const tilt = sg.tiltZ ?? 0;
      eul.set(0, sg.rotY, tilt);
      rotQ.setFromEuler(eul);

      dummy.position.set(sg.x, sg.y, sg.z);
      dummy.quaternion.copy(rotQ);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      frameInst.setMatrixAt(i, dummy.matrix);

      // Upper and lower steel mounting brackets behind the sign
      for (const by of [-0.92, 0.92]) {
        localV.set(0, by, -0.58).applyQuaternion(rotQ);
        dummy.position.set(sg.x + localV.x, sg.y + localV.y, sg.z + localV.z);
        dummy.quaternion.copy(rotQ);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bracketInst.setMatrixAt(bIdx++, dummy.matrix);
      }

      if (sg.withPole && signPoleInst) {
        const poleH = sg.y + 1.45;
        localV.set(0, 0, -0.62).applyQuaternion(rotQ);
        dummy.position.set(sg.x + localV.x, poleH * 0.5, sg.z + localV.z);
        dummy.rotation.set(0, sg.rotY, tilt * 0.5);
        dummy.scale.set(1, poleH, 1);
        dummy.updateMatrix();
        signPoleInst.setMatrixAt(spIdx++, dummy.matrix);
      }
    }

    frameInst.instanceMatrix.needsUpdate = true;
    frameInst.computeBoundingSphere();
    bracketInst.instanceMatrix.needsUpdate = true;
    bracketInst.computeBoundingSphere();
    g.add(frameInst, bracketInst);
    if (signPoleInst) {
      signPoleInst.instanceMatrix.needsUpdate = true;
      signPoleInst.computeBoundingSphere();
      g.add(signPoleInst);
    }

    // Double-sided illuminated faces (left & right faces of each vertical blade sign)
    const addSignFaces = (list: VerticalSignPlacement[], mat: THREE.MeshStandardMaterial) => {
      if (list.length === 0) return;
      const faceInst = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(0.74, 2.62),
        mat,
        list.length * 2,
      );
      let idx = 0;
      const sideRot = new THREE.Quaternion();
      const faceQuat = new THREE.Quaternion();
      for (const sg of list) {
        eul.set(0, sg.rotY, sg.tiltZ ?? 0);
        rotQ.setFromEuler(eul);
        for (const side of [-1, 1]) {
          localV.set(side * 0.088, 0, 0).applyQuaternion(rotQ);
          sideRot.setFromAxisAngle(new THREE.Vector3(0, 1, 0), side > 0 ? Math.PI / 2 : -Math.PI / 2);
          faceQuat.copy(rotQ).multiply(sideRot);
          dummy.position.set(sg.x + localV.x, sg.y + localV.y, sg.z + localV.z);
          dummy.quaternion.copy(faceQuat);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          faceInst.setMatrixAt(idx++, dummy.matrix);
        }
      }
      faceInst.instanceMatrix.needsUpdate = true;
      faceInst.computeBoundingSphere();
      g.add(faceInst);
    };

    addSignFaces(signsA, mats.verticalSignA);
    addSignFaces(signsB, mats.verticalSignB);
  }

  return g;
}

