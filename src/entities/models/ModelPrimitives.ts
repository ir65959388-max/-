import * as THREE from 'three';

export interface PlayerVisualRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponAnchor: THREE.Group;
  weaponModes?: {
    sword: THREE.Group;
    hammer: THREE.Group;
    spear: THREE.Group;
  };
  irenaRing?: THREE.Group;
  irenaWings?: {
    group: THREE.Group;
    leftWing: THREE.Group;
    rightWing: THREE.Group;
    leftOuterWing: THREE.Group;
    rightOuterWing: THREE.Group;
    leftFeatherMats: THREE.MeshStandardMaterial[];
    rightFeatherMats: THREE.MeshStandardMaterial[];
    leftRibMat: THREE.MeshStandardMaterial;
    rightRibMat: THREE.MeshStandardMaterial;
    leftAuraMats: THREE.MeshBasicMaterial[];
    rightAuraMats: THREE.MeshBasicMaterial[];
    leftEnergyPlumes: THREE.Group;
    rightEnergyPlumes: THREE.Group;
    chaosHaloGroup: THREE.Group;
  };
  gojoInfinitySphere?: THREE.Mesh;
  auraRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
}

export interface EnemyVisualRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  extraLeftArm?: THREE.Group;
  extraRightArm?: THREE.Group;
  shellMesh?: THREE.Object3D;
  phase2ArmorGroup?: THREE.Group;
  curseAuraGroup?: THREE.Group;
  wingPair?: [THREE.Group, THREE.Group];
  hoverHeight: number;
  animStyle: 'dummy' | 'flyhead' | 'wraith' | 'abomination' | 'transfigured' | 'humanoid';
  zaneiHighlight: THREE.Mesh;
  contactShadow: THREE.Mesh;
  hitFlashMats: THREE.MeshStandardMaterial[];
}

export function makeContactShadow(tex: THREE.CanvasTexture, radius = 1.0): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  return m;
}

/**
 * Builds a tapered, double-edged diamond-section blade geometry pointing along +Y
 * from y = 0 to y = length, with crisp central ridge and razor tip.
 */
export function createTaperedBladeGeometry(
  baseHalfWidth: number,
  midHalfWidth: number,
  length: number,
  thickness: number,
  tipStartRatio = 0.72,
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const y0 = 0;
  const y1 = length * 0.16;
  const y2 = length * tipStartRatio;
  const y3 = length;

  const t0 = thickness * 0.55;
  const t1 = thickness * 0.5;
  const t2 = thickness * 0.36;

  // Cross-section rings: [leftEdge, frontRidge, rightEdge, backRidge]
  const rings: [number, number, number][][] = [
    [
      [-baseHalfWidth, y0, 0],
      [0, y0, t0],
      [baseHalfWidth, y0, 0],
      [0, y0, -t0],
    ],
    [
      [-midHalfWidth * 1.06, y1, 0],
      [0, y1, t1],
      [midHalfWidth * 1.06, y1, 0],
      [0, y1, -t1],
    ],
    [
      [-midHalfWidth * 0.82, y2, 0],
      [0, y2, t2],
      [midHalfWidth * 0.82, y2, 0],
      [0, y2, -t2],
    ],
  ];

  const positions: number[] = [];
  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  // Connect cross-section segments
  for (let r = 0; r < rings.length - 1; r++) {
    const lower = rings[r];
    const upper = rings[r + 1];
    for (let s = 0; s < 4; s++) {
      const next = (s + 1) % 4;
      pushTri(lower[s], lower[next], upper[next]);
      pushTri(lower[s], upper[next], upper[s]);
    }
  }

  // Tapered needle tip cap
  const topRing = rings[rings.length - 1];
  const tip: [number, number, number] = [0, y3, 0];
  for (let s = 0; s < 4; s++) {
    const next = (s + 1) % 4;
    pushTri(topRing[s], topRing[next], tip);
  }

  // Base cap
  const baseRing = rings[0];
  pushTri(baseRing[0], baseRing[2], baseRing[1]);
  pushTri(baseRing[0], baseRing[3], baseRing[2]);

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single sculpted, tapered, cambered 3D feather blade pointing along +X (length = 1.0, width = 1.0).
 * Uses ExtrudeGeometry with subtle bevels and a 3D concave camber curve so it catches IBL highlights cleanly.
 */
export function createSculptedFeatherGeometry(jagged = false): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  if (jagged) {
    // Sleek razor-edged fallen/destruction pinion blade
    shape.quadraticCurveTo(0.24, 0.14, 0.52, 0.11);
    shape.lineTo(0.76, 0.055);
    shape.lineTo(1.0, 0.0);
    shape.lineTo(0.72, -0.09);
    shape.lineTo(0.64, -0.055); // subtle aerodynamic feather notch
    shape.quadraticCurveTo(0.32, -0.15, 0.0, 0.0);
  } else {
    // Graceful seraphic curved lancet feather
    shape.bezierCurveTo(0.2, 0.14, 0.56, 0.13, 1.0, 0.0);
    shape.bezierCurveTo(0.76, -0.075, 0.68, -0.055, 0.62, -0.08);
    shape.bezierCurveTo(0.36, -0.15, 0.14, -0.1, 0.0, 0.0);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 8,
  });

  // Center thickness & apply graceful 3D camber arch along +X -> curves slightly backward (-Z)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i) - 0.009;
    const archBack = -x * x * 0.18;
    const cup = -Math.abs(y) * 0.15;
    pos.setXYZ(i, x, y, z + archBack + cup);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a smooth, lenticular (curved diamond-ribbon) tapered 3D hair lock along a 3D curve.
 * Looks like real layered anime hair strands rather than boxes or cylindrical tubes.
 */
export function createHairStrandGeometry(
  points: THREE.Vector3[],
  baseWidth: number,
  baseThickness: number,
  radialUpHint: THREE.Vector3,
  segments = 14,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const center = curve.getPoint(u);
    curve.getTangent(u, tangent).normalize();

    // Build stable ribbon frame facing outward along radialUpHint
    side.crossVectors(radialUpHint, tangent);
    if (side.lengthSq() < 1e-4) {
      side.set(1, 0, 0);
    } else {
      side.normalize();
    }
    normal.crossVectors(tangent, side).normalize();

    // Full near root/mid, then gracefully tapering to a fine hair tip
    const widthProfile =
      u < 0.15
        ? THREE.MathUtils.lerp(0.55, 1.0, u / 0.15)
        : Math.pow(1.0 - (u - 0.15) / 0.85, 0.72);
    const w = Math.max(0.002, baseWidth * widthProfile);
    const t = Math.max(0.0015, baseThickness * widthProfile);

    // 4-point lenticular cross-section: left edge, outer ridge, right edge, inner ridge
    const pLeft = center.clone().addScaledVector(side, -w);
    const pOuter = center.clone().addScaledVector(normal, t);
    const pRight = center.clone().addScaledVector(side, w);
    const pInner = center.clone().addScaledVector(normal, -t * 0.7);

    positions.push(
      pLeft.x, pLeft.y, pLeft.z,
      pOuter.x, pOuter.y, pOuter.z,
      pRight.x, pRight.y, pRight.z,
      pInner.x, pInner.y, pInner.z,
    );

    if (i < segments) {
      const base = i * 4;
      const next = (i + 1) * 4;
      for (let s = 0; s < 4; s++) {
        const sn = (s + 1) % 4;
        indices.push(base + s, base + sn, next + sn);
        indices.push(base + s, next + sn, next + s);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
