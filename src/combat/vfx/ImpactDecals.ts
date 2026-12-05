import * as THREE from 'three';
import { removeAndDispose } from '../../core/ResourceDisposal';

const MAX_ACTIVE_DECALS = 18;
const DECAL_LIFETIME_SEC = 12.0;

interface DecalLayer {
  material: THREE.MeshBasicMaterial;
  baseOpacity: number;
}

interface ActiveDecal {
  group: THREE.Group;
  layers: DecalLayer[];
  life: number;
  maxLife: number;
}

function createDecalMaterial(colorHex: string, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });
}

export class ImpactDecalManager {
  private scene: THREE.Scene;
  private decals: ActiveDecal[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  private evictIfFull(): void {
    while (this.decals.length >= MAX_ACTIVE_DECALS) {
      const oldest = this.decals.shift();
      if (oldest) {
        removeAndDispose(this.scene, oldest.group);
      }
    }
  }

  public spawnCrater(pos: THREE.Vector3, radius: number, tintHex?: string): void {
    this.evictIfFull();

    const safeRadius = THREE.MathUtils.clamp(radius, 1.0, 12.0);
    const groundY = Math.max(0.05, pos.y + 0.04);
    const group = new THREE.Group();
    group.position.set(pos.x, groundY, pos.z);
    group.rotation.y = Math.random() * Math.PI * 2;

    const layers: DecalLayer[] = [];

    // Outer scorch ring
    const outerMat = createDecalMaterial('#111318', 0.44);
    const outerMesh = new THREE.Mesh(
      new THREE.RingGeometry(safeRadius * 0.46, safeRadius * 0.94, 24),
      outerMat,
    );
    outerMesh.rotation.x = -Math.PI / 2;
    group.add(outerMesh);
    layers.push({ material: outerMat, baseOpacity: 0.44 });

    // Inner dark pit
    const innerMat = createDecalMaterial('#090a0d', 0.52);
    const innerMesh = new THREE.Mesh(
      new THREE.CircleGeometry(safeRadius * 0.46, 20),
      innerMat,
    );
    innerMesh.rotation.x = -Math.PI / 2;
    innerMesh.position.y = 0.002;
    group.add(innerMesh);
    layers.push({ material: innerMat, baseOpacity: 0.52 });

    // Radial fissure cracks
    const crackCount = 6;
    const crackMat = createDecalMaterial('#07080b', 0.48);
    layers.push({ material: crackMat, baseOpacity: 0.48 });

    for (let i = 0; i < crackCount; i++) {
      const angle = (i / crackCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const crackLen = safeRadius * (0.68 + Math.random() * 0.36);
      const crackWidth = Math.max(0.08, safeRadius * 0.045);
      const crack = new THREE.Mesh(
        new THREE.PlaneGeometry(crackWidth, crackLen),
        crackMat,
      );
      crack.rotation.x = -Math.PI / 2;
      crack.rotation.z = angle;
      crack.position.set(
        Math.sin(angle) * crackLen * 0.32,
        0.004,
        Math.cos(angle) * crackLen * 0.32,
      );
      group.add(crack);
    }

    if (tintHex) {
      const tintMat = createDecalMaterial(tintHex, 0.22);
      const tintRing = new THREE.Mesh(
        new THREE.RingGeometry(safeRadius * 0.72, safeRadius * 0.82, 24),
        tintMat,
      );
      tintRing.rotation.x = -Math.PI / 2;
      tintRing.position.y = 0.006;
      group.add(tintRing);
      layers.push({ material: tintMat, baseOpacity: 0.22 });
    }

    this.scene.add(group);
    this.decals.push({
      group,
      layers,
      life: DECAL_LIFETIME_SEC,
      maxLife: DECAL_LIFETIME_SEC,
    });
  }

  public spawnSlashMark(
    pos: THREE.Vector3,
    yaw: number,
    length = 6.0,
    tintHex?: string,
  ): void {
    this.evictIfFull();

    const safeLen = THREE.MathUtils.clamp(length, 1.5, 22.0);
    const groundY = Math.max(0.05, pos.y + 0.04);
    const group = new THREE.Group();
    group.position.set(pos.x, groundY, pos.z);
    group.rotation.y = yaw;

    const layers: DecalLayer[] = [];

    // Primary gouge scar
    const mainWidth = Math.max(0.28, safeLen * 0.065);
    const mainMat = createDecalMaterial('#090a0d', 0.52);
    const mainSlash = new THREE.Mesh(
      new THREE.PlaneGeometry(mainWidth, safeLen),
      mainMat,
    );
    mainSlash.rotation.x = -Math.PI / 2;
    group.add(mainSlash);
    layers.push({ material: mainMat, baseOpacity: 0.52 });

    // Secondary offset fissure
    const subWidth = Math.max(0.12, safeLen * 0.028);
    const subMat = createDecalMaterial('#151821', 0.38);
    const subSlash = new THREE.Mesh(
      new THREE.PlaneGeometry(subWidth, safeLen * 0.84),
      subMat,
    );
    subSlash.rotation.x = -Math.PI / 2;
    subSlash.rotation.z = 0.05;
    subSlash.position.set(mainWidth * 0.85, 0.002, safeLen * 0.04);
    group.add(subSlash);
    layers.push({ material: subMat, baseOpacity: 0.38 });

    if (tintHex) {
      const tintMat = createDecalMaterial(tintHex, 0.2);
      const tintStrip = new THREE.Mesh(
        new THREE.PlaneGeometry(mainWidth * 1.45, safeLen * 0.94),
        tintMat,
      );
      tintStrip.rotation.x = -Math.PI / 2;
      tintStrip.position.y = 0.004;
      group.add(tintStrip);
      layers.push({ material: tintMat, baseOpacity: 0.2 });
    }

    this.scene.add(group);
    this.decals.push({
      group,
      layers,
      life: DECAL_LIFETIME_SEC,
      maxLife: DECAL_LIFETIME_SEC,
    });
  }

  public update(dt: number): void {
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const decal = this.decals[i];
      decal.life -= dt;
      if (decal.life <= 0) {
        removeAndDispose(this.scene, decal.group);
        this.decals.splice(i, 1);
      } else {
        const remainingRatio = decal.life / decal.maxLife;
        const fade = remainingRatio > 0.6
          ? 1.0
          : Math.pow(remainingRatio / 0.6, 0.9);
        for (const layer of decal.layers) {
          layer.material.opacity = layer.baseOpacity * fade;
        }
      }
    }
  }

  public clear(): void {
    for (const decal of this.decals) {
      removeAndDispose(this.scene, decal.group);
    }
    this.decals.length = 0;
  }
}
