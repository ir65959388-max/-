import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildDomainClashRig, buildDomainVisualRig} from '../src/combat/DomainVisuals';
import {disposeObject3D} from '../src/core/ResourceDisposal';
import type {DomainTheme} from '../src/data';
import type {ProceduralTextureSet} from '../src/world/ProceduralTextures';

const THEMES: DomainTheme[] = ['shadow', 'void', 'shrine', 'innate_dark', 'volcano', 'flowers', 'hands'];

function mockTextures(): ProceduralTextureSet {
  const make = (): THREE.Texture => new THREE.Texture();
  return {
    voidFloor: make(),
    shadowSea: make(),
    lavaFloor: make(),
    flowerFloor: make(),
  } as unknown as ProceduralTextureSet;
}

function countMeshes(obj: THREE.Object3D): number {
  let n = 0;
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) n++;
  });
  return n;
}

for (const theme of THEMES) {
  for (const openBarrier of [false, true]) {
    test(`buildDomainVisualRig: ${theme} openBarrier=${openBarrier}`, () => {
      const rig = buildDomainVisualRig(theme, new THREE.Vector3(3, 0, -4), openBarrier, mockTextures());
      assert.ok(rig.group.children.length > 0);
      assert.ok(countMeshes(rig.group) > 0);
      assert.ok(rig.palette.bg.length > 0);
      for (const p of [0, 0.25, 0.5, 1]) {
        rig.update(0.016, p * 3, p);
      }
      const parent = new THREE.Group();
      parent.add(rig.group);
      disposeObject3D(rig.group);
      parent.remove(rig.group);
      assert.equal(parent.children.length, 0);
    });
  }
}

test('buildDomainVisualRig: dispose がジオメトリ・マテリアルを解放する', () => {
  const rig = buildDomainVisualRig('void', new THREE.Vector3(), false, mockTextures());
  let geoDisposed = 0;
  let matDisposed = 0;
  rig.group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.addEventListener('dispose', () => geoDisposed++);
      const mats: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) m.addEventListener('dispose', () => matDisposed++);
    }
  });
  rig.update(0.016, 0, 1);
  disposeObject3D(rig.group);
  assert.ok(geoDisposed > 0);
  assert.ok(matDisposed > 0);
});

test('buildDomainClashRig: update で座標が変化し dispose できる', () => {
  const center = new THREE.Vector3(5, 0, 7);
  const rig = buildDomainClashRig(center, '#60a5fa', '#f87171');
  assert.equal(rig.group.position.x, 5);
  assert.equal(rig.group.position.z, 7);
  const snapshot = (): string => {
    const parts: number[] = [];
    rig.group.traverse((o) => parts.push(o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.z, o.scale.x));
    return parts.join(',');
  };
  const before = snapshot();
  rig.update(0.016, 1.2, 0.2, new THREE.Vector3(0, 0, 0));
  const a = snapshot();
  rig.update(0.016, 1.3, 0.8, new THREE.Vector3(10, 0, 10));
  const b = snapshot();
  assert.notEqual(a, b);
  assert.ok(before.length > 0);
  let disposed = 0;
  rig.group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.addEventListener('dispose', () => disposed++);
  });
  disposeObject3D(rig.group);
  assert.ok(disposed > 0);
});
