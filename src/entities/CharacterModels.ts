import * as THREE from 'three';
import { PlayerVisualRig, EnemyVisualRig, makeContactShadow } from './models/ModelPrimitives';
import { buildIrenaMorphWeapons, buildIrenaCharacterRig, buildIrenaSculptedWings } from './models/IrenaModel';
import { buildEnemyModel } from './models/EnemyModels';

export type { PlayerVisualRig, EnemyVisualRig };
export { buildEnemyModel };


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
