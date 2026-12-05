import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  disposeObject3D,
  disposeTextureRecord,
  removeAndDispose,
} from '../src/core/ResourceDisposal';

function trackDisposals(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  tex?: THREE.Texture,
): { geoCount: () => number; matCount: () => number; texCount: () => number } {
  let g = 0;
  let m = 0;
  let t = 0;
  const origGeo = geo.dispose.bind(geo);
  geo.dispose = () => {
    g++;
    origGeo();
  };
  const origMat = mat.dispose.bind(mat);
  mat.dispose = () => {
    m++;
    origMat();
  };
  if (tex) {
    const origTex = tex.dispose.bind(tex);
    tex.dispose = () => {
      t++;
      origTex();
    };
  }
  return {
    geoCount: () => g,
    matCount: () => m,
    texCount: () => t,
  };
}

test('disposeObject3D disposes Mesh/InstancedMesh/Points/Line/Sprite once each without disposing shared textures by default', () => {
  const root = new THREE.Group();
  const sharedTex = new THREE.Texture();
  const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
  const matA = new THREE.MeshStandardMaterial({ map: sharedTex });
  const matB = new THREE.MeshBasicMaterial();
  const matArr = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()];
  const pointsGeo = new THREE.BufferGeometry();
  const pointsMat = new THREE.PointsMaterial({ map: sharedTex });
  const lineGeo = new THREE.BufferGeometry();
  const lineMat = new THREE.LineBasicMaterial();
  const spriteMat = new THREE.SpriteMaterial({ map: sharedTex });

  const mesh1 = new THREE.Mesh(sharedGeo, matA);
  const mesh2 = new THREE.Mesh(sharedGeo, matA); // shares both geo and matA
  const inst = new THREE.InstancedMesh(sharedGeo, matArr, 2);
  const pts = new THREE.Points(pointsGeo, pointsMat);
  const line = new THREE.Line(lineGeo, lineMat);
  const sprite = new THREE.Sprite(spriteMat);

  root.add(mesh1, mesh2, inst, pts, line, sprite);

  const tA = trackDisposals(sharedGeo, matA, sharedTex);
  const tB = trackDisposals(pointsGeo, pointsMat);
  const tArr0 = trackDisposals(lineGeo, matArr[0]);
  const tArr1 = trackDisposals(new THREE.BufferGeometry(), matArr[1]);
  const tLine = trackDisposals(new THREE.BufferGeometry(), lineMat);
  const tSprite = trackDisposals(sprite.geometry, spriteMat);
  const origMatB = matB.dispose.bind(matB);
  matB.dispose = () => origMatB();

  const stats = disposeObject3D(root);

  assert.equal(tA.geoCount(), 1);
  assert.equal(tA.matCount(), 1);
  assert.equal(tA.texCount(), 0);
  assert.equal(tB.geoCount(), 1);
  assert.equal(tB.matCount(), 1);
  assert.equal(tArr0.matCount(), 1);
  assert.equal(tArr1.matCount(), 1);
  assert.equal(tLine.matCount(), 1);
  assert.equal(tSprite.geoCount(), 1);
  assert.equal(tSprite.matCount(), 1);
  assert.equal(stats.textures, 0);
  assert.ok(stats.geometries >= 4);
  assert.ok(stats.materials >= 6);
});

test('disposeObject3D respects disposeTextures and protectedTextures', () => {
  const root = new THREE.Group();
  const ownedTex = new THREE.Texture();
  const protectedTex = new THREE.Texture();

  let ownedDisposed = 0;
  let protectedDisposed = 0;
  ownedTex.dispose = () => {
    ownedDisposed++;
  };
  protectedTex.dispose = () => {
    protectedDisposed++;
  };

  const mat = new THREE.MeshStandardMaterial({
    map: ownedTex,
    bumpMap: protectedTex,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  root.add(mesh);

  const stats = disposeObject3D(root, {
    disposeTextures: true,
    protectedTextures: new Set([protectedTex]),
  });

  assert.equal(ownedDisposed, 1);
  assert.equal(protectedDisposed, 0);
  assert.equal(stats.textures, 1);
});

test('removeAndDispose detaches child from parent and disposes resources', () => {
  const parent = new THREE.Group();
  const child = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  parent.add(child);
  assert.equal(parent.children.length, 1);

  const stats = removeAndDispose(parent, child);
  assert.equal(parent.children.length, 0);
  assert.equal(stats.geometries, 1);
  assert.equal(stats.materials, 1);
});

test('disposeTextureRecord disposes unique textures once', () => {
  const tex1 = new THREE.Texture();
  const tex2 = new THREE.Texture();
  let c1 = 0;
  let c2 = 0;
  tex1.dispose = () => {
    c1++;
  };
  tex2.dispose = () => {
    c2++;
  };

  const disposedCount = disposeTextureRecord({ a: tex1, b: tex1, c: tex2 });
  assert.equal(c1, 1);
  assert.equal(c2, 1);
  assert.equal(disposedCount, 2);
});
