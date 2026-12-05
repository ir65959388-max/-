import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PhysicsAABB } from '../src/world/PhysicsAABB';

test('PhysicsAABB clamps actor within area halfBound and floor', () => {
  const physics = new PhysicsAABB();
  physics.reset(100); // halfBound = 47

  const pos = new THREE.Vector3(60, -2, -70);
  const vel = new THREE.Vector3(5, -10, -5);
  const res = physics.resolveActor(pos, vel, 0, 0.58, 1.85);

  assert.equal(pos.x, 47);
  assert.equal(pos.z, -47);
  assert.equal(pos.y, 0);
  assert.equal(vel.y, 0);
  assert.equal(res.grounded, true);
  assert.equal(res.hitWall, true);
});

test('PhysicsAABB resolves side pushout along shallowest penetration axis', () => {
  const physics = new PhysicsAABB();
  physics.reset(120);
  physics.addBox({
    id: 'wall',
    x: 0,
    z: 0,
    width: 10,
    depth: 10,
    height: 12,
  });

  // Slightly inside +X face (hw = 5 + 0.5 = 5.5)
  const pos = new THREE.Vector3(5.2, 0, 0);
  const vel = new THREE.Vector3(-4, 0, 0);
  const res = physics.resolveActor(pos, vel, 0, 0.5, 1.85);

  assert.equal(res.hitWall, true);
  assert.equal(res.wallNormalX, 1);
  assert.equal(res.wallNormalZ, 0);
  assert.ok(Math.abs(pos.x - 5.5) < 1e-6);
  assert.equal(vel.x, 0);
});

test('PhysicsAABB supports rooftop landing and ground height queries', () => {
  const physics = new PhysicsAABB();
  physics.reset(120);
  physics.addBox({
    id: 'roof',
    x: 0,
    z: 0,
    width: 12,
    depth: 12,
    height: 8,
  });

  const pos = new THREE.Vector3(0, 7.9, 0);
  const vel = new THREE.Vector3(0, -3, 0);
  const res = physics.resolveActor(pos, vel, 8.2, 0.55, 1.85);

  assert.equal(res.grounded, true);
  assert.equal(res.groundY, 8);
  assert.equal(pos.y, 8);
  assert.equal(vel.y, 0);
  assert.equal(physics.getGroundHeightAt(0, 0, 8.1), 8);
  assert.equal(physics.getGroundHeightAt(0, 0, 3.0), 0);
});

test('PhysicsAABB.findNearbyWallNormal returns outward normal near building wall', () => {
  const physics = new PhysicsAABB();
  physics.reset(120);
  physics.addBox({
    id: 'tower',
    x: 10,
    z: 0,
    width: 8,
    depth: 8,
    height: 15,
  });

  // Left wall is at x = 6; actor at x = 5.2 is within 1.25
  const norm = physics.findNearbyWallNormal(new THREE.Vector3(5.2, 3, 0), 1.25);
  assert.ok(norm);
  assert.equal(norm.x, -1);
  assert.equal(norm.z, 0);
  assert.equal(physics.findNearbyWallNormal(new THREE.Vector3(0, 3, 0), 1.25), null);
});

test('PhysicsAABB.clipCameraPosition pulls camera forward when blocked by building or bounds', () => {
  const physics = new PhysicsAABB();
  physics.reset(100); // halfBound = 47
  physics.addBox({
    id: 'pillar',
    x: 0,
    z: 6,
    width: 4,
    depth: 4,
    height: 14,
  });

  // Unobstructed ray returns desired position untouched
  const clear = physics.clipCameraPosition(
    new THREE.Vector3(0, 2, 0),
    new THREE.Vector3(-10, 4, 0),
    0.5,
  );
  assert.equal(clear.x, -10);
  assert.equal(clear.y, 4);
  assert.equal(clear.z, 0);

  // Ray through pillar at z=6 (near face z=4, minus padding 0.5 => z=3.5) clips before entering box
  const blocked = physics.clipCameraPosition(
    new THREE.Vector3(0, 2, 0),
    new THREE.Vector3(0, 2, 12),
    0.5,
  );
  assert.ok(blocked.z <= 3.55, `Expected clipped z <= 3.55, got ${blocked.z}`);
  assert.ok(blocked.z >= 2.0, `Expected clipped z >= 2.0, got ${blocked.z}`);

  // Ray outside arena halfBound clamps within boundary and above ground
  const clamped = physics.clipCameraPosition(
    new THREE.Vector3(44, 2, 0),
    new THREE.Vector3(55, -3, 0),
    0.5,
  );
  assert.ok(clamped.x <= 46.6);
  assert.ok(clamped.y >= 0.65);
});
