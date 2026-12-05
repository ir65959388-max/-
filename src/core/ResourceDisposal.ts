import * as THREE from 'three';

export interface DisposeOptions {
  disposeTextures?: boolean;
  protectedGeometries?: ReadonlySet<THREE.BufferGeometry>;
  protectedMaterials?: ReadonlySet<THREE.Material>;
  protectedTextures?: ReadonlySet<THREE.Texture>;
}

export interface DisposeStats {
  geometries: number;
  materials: number;
  textures: number;
}

const TEXTURE_SLOTS = [
  'map',
  'emissiveMap',
  'bumpMap',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'alphaMap',
  'aoMap',
  'lightMap',
  'envMap',
] as const;

function disposeMaterialTextures(
  material: THREE.Material,
  disposedTex: Set<THREE.Texture>,
  protectedTex?: ReadonlySet<THREE.Texture>,
): number {
  let count = 0;
  const matRecord = material as unknown as Record<string, unknown>;
  for (const slot of TEXTURE_SLOTS) {
    const candidate = matRecord[slot];
    if (
      candidate instanceof THREE.Texture &&
      !disposedTex.has(candidate) &&
      !protectedTex?.has(candidate)
    ) {
      disposedTex.add(candidate);
      candidate.dispose();
      count++;
    }
  }
  return count;
}

/**
 * Traverses an Object3D hierarchy and disposes geometries and materials once each.
 * Textures are NOT disposed by default so shared ProceduralTextureSet / contact shadows remain safe.
 */
export function disposeObject3D(
  root: THREE.Object3D | null | undefined,
  options: DisposeOptions = {},
): DisposeStats {
  const stats: DisposeStats = { geometries: 0, materials: 0, textures: 0 };
  if (!root) return stats;

  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTex = new Set<THREE.Texture>();
  const shouldDisposeTextures = Boolean(options.disposeTextures);

  root.traverse((obj) => {
    const renderable = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };

    const geo = renderable.geometry;
    if (
      geo &&
      !disposedGeos.has(geo) &&
      !options.protectedGeometries?.has(geo)
    ) {
      disposedGeos.add(geo);
      geo.dispose();
      stats.geometries++;
    }

    const matOrList = renderable.material;
    if (!matOrList) return;

    if (Array.isArray(matOrList)) {
      for (const m of matOrList) {
        if (m && !disposedMats.has(m) && !options.protectedMaterials?.has(m)) {
          disposedMats.add(m);
          if (shouldDisposeTextures) {
            stats.textures += disposeMaterialTextures(m, disposedTex, options.protectedTextures);
          }
          m.dispose();
          stats.materials++;
        }
      }
    } else if (!disposedMats.has(matOrList) && !options.protectedMaterials?.has(matOrList)) {
      disposedMats.add(matOrList);
      if (shouldDisposeTextures) {
        stats.textures += disposeMaterialTextures(matOrList, disposedTex, options.protectedTextures);
      }
      matOrList.dispose();
      stats.materials++;
    }
  });

  return stats;
}

/**
 * Removes child from parent (if present) and disposes all GPU geometries and materials under child.
 */
export function removeAndDispose(
  parent: THREE.Object3D | null | undefined,
  child: THREE.Object3D | null | undefined,
  options: DisposeOptions = {},
): DisposeStats {
  if (!child) return { geometries: 0, materials: 0, textures: 0 };
  if (parent && child.parent === parent) {
    parent.remove(child);
  } else if (parent) {
    parent.remove(child);
  }
  return disposeObject3D(child, options);
}

/**
 * Disposes all textures stored in a dictionary/record (such as ProceduralTextureSet) during engine teardown.
 */
export function disposeTextureRecord(record: Record<string, THREE.Texture>): number {
  const disposed = new Set<THREE.Texture>();
  let count = 0;
  for (const tex of Object.values(record)) {
    if (tex && !disposed.has(tex)) {
      disposed.add(tex);
      tex.dispose();
      count++;
    }
  }
  return count;
}
