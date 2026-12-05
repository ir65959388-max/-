import * as THREE from 'three';
import type { AreaLandmarkSpec } from '../../data';
import type { PhysicsAABB } from '../PhysicsAABB';
import type { ProceduralTextureSet } from '../ProceduralTextures';
import type { StageMaterialPalette } from './StageMaterials';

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

export function mergeTubeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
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
