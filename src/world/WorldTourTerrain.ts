import * as THREE from 'three';

export const WORLD_TOUR_WATER_LEVEL = -1.8;

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSimplex2D(seed: number): (xin: number, yin: number) => number {
  const rnd = mulberry32(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  const perm = new Uint8Array(512);
  const pm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255];
    pm[i] = (perm[i] % 12) * 2;
  }
  const G = [1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 1, 0, -1, 0, 0, 1, 0, -1, 0, 1, 0, -1];
  const F2 = 0.5 * (Math.sqrt(3) - 1);
  const G2 = (3 - Math.sqrt(3)) / 6;

  return (xin: number, yin: number): number => {
    let n0 = 0;
    let n1 = 0;
    let n2 = 0;
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t);
    const y0 = yin - (j - t);
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const ii = i & 255;
    const jj = j & 255;

    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      const g = pm[ii + perm[jj]];
      t0 *= t0;
      n0 = t0 * t0 * (G[g] * x0 + G[g + 1] * y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      const g = pm[ii + i1 + perm[jj + j1]];
      t1 *= t1;
      n1 = t1 * t1 * (G[g] * x1 + G[g + 1] * y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      const g = pm[ii + 1 + perm[jj + 1]];
      t2 *= t2;
      n2 = t2 * t2 * (G[g] * x2 + G[g + 1] * y2);
    }
    return 70 * (n0 + n1 + n2);
  };
}

function fbm(noise: (x: number, z: number) => number, x: number, z: number, oct: number): number {
  let a = 1;
  let f = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < oct; o++) {
    sum += a * noise(x * f, z * f);
    norm += a;
    a *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

function ridged(noise: (x: number, z: number) => number, x: number, z: number, oct: number): number {
  let a = 1;
  let f = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < oct; o++) {
    const n = 1 - Math.abs(noise(x * f, z * f));
    sum += a * n * n;
    norm += a;
    a *= 0.5;
    f *= 2.1;
  }
  return sum / norm;
}

const nA = makeSimplex2D(101);
const nB = makeSimplex2D(202);
const nC = makeSimplex2D(303);
const nD = makeSimplex2D(404);
const nF = makeSimplex2D(505);

interface BiomeWeights {
  sakura: number;
  city: number;
  desert: number;
  snow: number;
  sea: number;
}

function computeBiomeWeights(x: number, z: number): BiomeWeights {
  const warpX = x + nF(x / 180, z / 180) * 28;
  const warpZ = z + nF(x / 180 + 19, z / 180 - 11) * 28;

  const sakura = smoothstep(130, 240, warpZ);
  const desert = smoothstep(-95, -205, warpX) * (1 - sakura * 0.7);
  const snow = smoothstep(95, 205, warpX) * (1 - sakura * 0.7);
  const sea = smoothstep(-95, -210, warpZ) * (1 - desert * 0.5) * (1 - snow * 0.5);
  const city = Math.max(0.05, 1 - Math.min(1, sakura + desert + snow + sea));
  const sum = sakura + city + desert + snow + sea;
  return {
    sakura: sakura / sum,
    city: city / sum,
    desert: desert / sum,
    snow: snow / sum,
    sea: sea / sum,
  };
}

interface FlatZone {
  x: number;
  z: number;
  flatR: number;
  blendR: number;
  targetY: number;
}

const FLAT_ZONES: FlatZone[] = [
  { x: 0, z: 290, flatR: 52, blendR: 42, targetY: 0 }, // Sakura Japan
  { x: 0, z: 0, flatR: 66, blendR: 46, targetY: 0 }, // Clocktower City
  { x: -255, z: 0, flatR: 64, blendR: 45, targetY: 0 }, // Golden Desert Pyramid
  { x: 255, z: 0, flatR: 64, blendR: 45, targetY: 0 }, // Silver Snow Castle
];

export function worldTourHeightAt(x: number, z: number): number {
  const w = computeBiomeWeights(x, z);
  const n1 = fbm(nA, x / 170, z / 170, 4);
  const n2 = fbm(nB, x / 55, z / 55, 3);
  const dunes = w.desert > 0.01 ? ridged(nD, x / 72 + n1 * 0.35, z / 110, 2) : 0;
  const peaks = w.snow > 0.01 ? ridged(nC, x / 115, z / 115, 4) : 0;

  // Base elevation per biome
  const hSakura = 1.8 + n1 * 4.2 + n2 * 1.6;
  const hCity = 0.6 + n1 * 2.4 + n2 * 0.9;
  const hDesert = 1.2 + dunes * 11.5 + n2 * 1.4;
  const hSnow = 2.5 + peaks * 24.0 + n2 * 2.2;
  const hSea = -5.4 + n1 * 2.4;

  let h =
    w.sakura * hSakura +
    w.city * hCity +
    w.desert * hDesert +
    w.snow * hSnow +
    w.sea * hSea;

  // Outer mountain rim (r > 340m)
  const rad = Math.hypot(x, z);
  if (rad > 335) {
    const rim = smoothstep(335, 435, rad);
    h += rim * (14 + ridged(nC, x / 90, z / 90, 3) * 26);
  }

  // Smooth travel roads along x=0 (z=-135..290) and z=0 (x=-255..255)
  const onNS = z >= -135 && z <= 310 ? 1 - smoothstep(10, 26, Math.abs(x)) : 0;
  const onEW = x >= -270 && x <= 270 ? 1 - smoothstep(10, 26, Math.abs(z)) : 0;
  const roadK = Math.max(onNS, onEW);
  if (roadK > 0) {
    h = lerp(h, 0.0, roadK * 0.94);
  }

  // Flatten country plateaus so buildings sit cleanly
  for (let i = 0; i < FLAT_ZONES.length; i++) {
    const fz = FLAT_ZONES[i];
    const d = Math.hypot(x - fz.x, z - fz.z);
    if (d < fz.flatR + fz.blendR) {
      const k = 1 - smoothstep(fz.flatR, fz.flatR + fz.blendR, d);
      h = lerp(h, fz.targetY, k);
    }
  }

  return h;
}

function vertexColorAt(x: number, z: number, h: number, slope: number): [number, number, number] {
  const w = computeBiomeWeights(x, z);
  const v = nF(x / 40, z / 40) * 0.5 + 0.5;
  const v2 = nF(x / 14 + 23, z / 14 - 11) * 0.5 + 0.5;

  // Biome base palettes
  let r =
    w.sakura * lerp(0.24, 0.34, v) +
    w.city * lerp(0.22, 0.30, v) +
    w.desert * lerp(0.76, 0.86, v) +
    w.snow * lerp(0.72, 0.86, v) +
    w.sea * lerp(0.18, 0.28, v);
  let g =
    w.sakura * lerp(0.42, 0.54, v) +
    w.city * lerp(0.36, 0.45, v) +
    w.desert * lerp(0.58, 0.68, v) +
    w.snow * lerp(0.78, 0.90, v) +
    w.sea * lerp(0.28, 0.36, v);
  let b =
    w.sakura * lerp(0.22, 0.30, v) +
    w.city * lerp(0.22, 0.29, v) +
    w.desert * lerp(0.30, 0.38, v) +
    w.snow * lerp(0.86, 0.96, v) +
    w.sea * lerp(0.32, 0.42, v);

  // Micro variation
  const lum = 0.92 + v2 * 0.16;
  r *= lum;
  g *= lum;
  b *= lum;

  // Steep slope rock cliff shading
  const rockK = smoothstep(0.38, 0.85, slope);
  if (rockK > 0) {
    r = lerp(r, 0.34, rockK * 0.85);
    g = lerp(g, 0.34, rockK * 0.85);
    b = lerp(b, 0.38, rockK * 0.85);
  }

  // High altitude snow caps
  if (h > 13) {
    const capK = smoothstep(13, 22, h) * (1 - smoothstep(0.65, 1.1, slope) * 0.65);
    r = lerp(r, 0.92, capK);
    g = lerp(g, 0.95, capK);
    b = lerp(b, 0.99, capK);
  }

  // Shoreline wet sand near water level
  if (h < WORLD_TOUR_WATER_LEVEL + 1.4) {
    const shoreK = 1 - smoothstep(WORLD_TOUR_WATER_LEVEL - 0.8, WORLD_TOUR_WATER_LEVEL + 1.4, h);
    r = lerp(r, 0.58, shoreK * 0.72);
    g = lerp(g, 0.54, shoreK * 0.72);
    b = lerp(b, 0.44, shoreK * 0.72);
  }

  return [clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1)];
}

export function buildWorldTourTerrainAndSky(
  root: THREE.Group,
  updaters: ((dt: number, elapsed: number) => void)[],
  isSoftwareGl: boolean,
): void {
  const segs = isSoftwareGl ? 96 : 144;
  const size = 920;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const h = worldTourHeightAt(vx, vz);
    pos.setY(i, h);
  }
  geo.computeVertexNormals();

  const norm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ny = norm.getY(i);
    const slope = 1 - clamp(ny, 0, 1);
    const [r, g, b] = vertexColorAt(vx, vz, vy, slope);
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
  });
  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = !isSoftwareGl;
  root.add(terrainMesh);

  // Shimmering Water Plane (Northern Sea & Lowland Basins)
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#0c6b94',
    roughness: 0.22,
    metalness: 0.18,
    transparent: true,
    opacity: 0.82,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(size, size), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = WORLD_TOUR_WATER_LEVEL;
  root.add(water);

  // Volumetric Low-Poly Cloud Clusters (Haizora-style)
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshLambertMaterial({
    color: '#f1f5f9',
    flatShading: true,
    transparent: true,
    opacity: 0.84,
  });
  const cloudGeo = new THREE.IcosahedronGeometry(1, 0);
  const rnd = mulberry32(771);
  const clouds: { grp: THREE.Group; speed: number }[] = [];
  const cloudCount = isSoftwareGl ? 18 : 34;

  for (let i = 0; i < cloudCount; i++) {
    const cg = new THREE.Group();
    const parts = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < parts; k++) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set((rnd() - 0.5) * 28, (rnd() - 0.5) * 4.5, (rnd() - 0.5) * 18);
      m.scale.set(10 + rnd() * 14, 4 + rnd() * 4.5, 8 + rnd() * 11);
      m.rotation.y = rnd() * 6;
      cg.add(m);
    }
    cg.position.set((rnd() - 0.5) * 820, 68 + rnd() * 48, (rnd() - 0.5) * 820);
    cloudGroup.add(cg);
    clouds.push({ grp: cg, speed: 2.4 + rnd() * 2.6 });
  }
  root.add(cloudGroup);

  updaters.push((dt, elapsed) => {
    water.position.y = WORLD_TOUR_WATER_LEVEL + Math.sin(elapsed * 1.1) * 0.08;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.grp.position.x += c.speed * dt;
      if (c.grp.position.x > 460) c.grp.position.x = -460;
    }
  });
}
