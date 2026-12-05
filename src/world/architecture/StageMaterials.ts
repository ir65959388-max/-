import * as THREE from 'three';
import type { AreaLandmarkSpec } from '../../data';
import type { PhysicsAABB } from '../PhysicsAABB';
import type { ProceduralTextureSet } from '../ProceduralTextures';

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
