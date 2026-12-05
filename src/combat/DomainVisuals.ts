import * as THREE from 'three';
import type { DomainTheme } from '../data';
import type { ProceduralTextureSet } from '../world/ProceduralTextures';

export interface DomainPaletteConfig {
  bg: string;
  fog: string;
  density: number;
  floorTex?: THREE.CanvasTexture;
  floorCol: string;
  skyZenith: string;
  skyHorizon: string;
  barrierRim: string;
}

export interface DomainVisualRig {
  group: THREE.Group;
  palette: DomainPaletteConfig;
  update: (dt: number, elapsed: number, expandProgress: number) => void;
}

export interface DomainClashRig {
  group: THREE.Group;
  update: (dt: number, elapsed: number, progress: number, playerPos: THREE.Vector3) => void;
}

const DOMAIN_PALETTES: Record<DomainTheme, Omit<DomainPaletteConfig, 'floorTex'>> = {
  void: {
    bg: '#030510',
    fog: '#081229',
    density: 0.009,
    floorCol: '#93c5fd',
    skyZenith: '#02040d',
    skyHorizon: '#0f2854',
    barrierRim: '#60a5fa',
  },
  shrine: {
    bg: '#160507',
    fog: '#24080b',
    density: 0.011,
    floorCol: '#240b0e',
    skyZenith: '#100305',
    skyHorizon: '#3f0d12',
    barrierRim: '#ef4444',
  },
  shadow: {
    bg: '#05070e',
    fog: '#0b1020',
    density: 0.014,
    floorCol: '#475569',
    skyZenith: '#03040a',
    skyHorizon: '#101d3b',
    barrierRim: '#3b82f6',
  },
  innate_dark: {
    bg: '#080510',
    fog: '#140b24',
    density: 0.018,
    floorCol: '#1b1128',
    skyZenith: '#05030b',
    skyHorizon: '#2e1065',
    barrierRim: '#a855f7',
  },
  volcano: {
    bg: '#1a0704',
    fog: '#2e0d06',
    density: 0.013,
    floorCol: '#fb923c',
    skyZenith: '#140402',
    skyHorizon: '#5c1908',
    barrierRim: '#ff5500',
  },
  flowers: {
    bg: '#112217',
    fog: '#1e3525',
    density: 0.012,
    floorCol: '#bbf7d0',
    skyZenith: '#0b1810',
    skyHorizon: '#2a4d34',
    barrierRim: '#f472b6',
  },
  hands: {
    bg: '#0a0b12',
    fog: '#151828',
    density: 0.016,
    floorCol: '#161b29',
    skyZenith: '#06070d',
    skyHorizon: '#172554',
    barrierRim: '#38bdf8',
  },
};

function createParticleField(
  count: number,
  radiusMin: number,
  radiusMax: number,
  heightMin: number,
  heightMax: number,
  color: string,
  size: number,
  opacity: number,
  center: THREE.Vector3,
): {
  points: THREE.Points;
  speeds: Float32Array;
  baseOffsets: Float32Array;
  minY: number;
  maxY: number;
} {
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const baseOffsets = new Float32Array(count * 2);

  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = radiusMin + Math.random() * (radiusMax - radiusMin);
    const ox = Math.cos(angle) * rad;
    const oz = Math.sin(angle) * rad;
    const py = heightMin + Math.random() * (heightMax - heightMin);
    positions[i * 3] = center.x + ox;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = center.z + oz;
    baseOffsets[i * 2] = ox;
    baseOffsets[i * 2 + 1] = oz;
    speeds[i] = 0.7 + Math.random() * 1.4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  return { points, speeds, baseOffsets, minY: heightMin, maxY: heightMax };
}

function createBarrierDomeShader(palette: DomainPaletteConfig): {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uExpand: { value: number };
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uRim: { value: THREE.Color };
  };
} {
  const uniforms = {
    uTime: { value: 0 },
    uExpand: { value: 0 },
    uZenith: { value: new THREE.Color(palette.skyZenith) },
    uHorizon: { value: new THREE.Color(palette.skyHorizon) },
    uRim: { value: new THREE.Color(palette.barrierRim) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uExpand;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uRim;
      varying vec3 vLocalPos;

      void main() {
        float h = clamp(vLocalPos.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 baseSky = mix(uHorizon, uZenith, smoothstep(0.18, 0.88, h));

        // Subtle meridian & latitude barrier lattice
        float phi = atan(vLocalPos.z, vLocalPos.x);
        float mer = abs(sin(phi * 12.0));
        float lat = abs(sin(vLocalPos.y * 18.0 - uTime * 0.35));
        float lattice = smoothstep(0.96, 1.0, mer) * 0.16 + smoothstep(0.97, 1.0, lat) * 0.14;

        // Expanding shell seam pulse during initial 0.65s unfold
        float seam = exp(-abs(vLocalPos.y + 0.45 - uExpand * 1.45) * 9.0) * (1.0 - smoothstep(0.82, 1.0, uExpand));
        float horizonGlow = pow(1.0 - abs(vLocalPos.y), 3.0) * 0.25;

        vec3 col = baseSky + uRim * (lattice + seam * 0.9 + horizonGlow);
        float alpha = mix(0.65, 0.92, clamp(uExpand * 1.25, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(86, 36, 20), mat);
  return { mesh, uniforms };
}

export function buildDomainVisualRig(
  theme: DomainTheme,
  center: THREE.Vector3,
  openBarrier: boolean,
  textures: ProceduralTextureSet,
): DomainVisualRig {
  const base = DOMAIN_PALETTES[theme];
  const floorTexMap: Partial<Record<DomainTheme, THREE.CanvasTexture>> = {
    void: textures.voidFloor,
    shadow: textures.shadowSea,
    volcano: textures.lavaFloor,
    flowers: textures.flowerFloor,
  };
  const palette: DomainPaletteConfig = {
    ...base,
    floorTex: floorTexMap[theme],
  };

  const group = new THREE.Group();
  const floorY = 0.06;

  // Domain Floor Overlay
  const floorMat = new THREE.MeshStandardMaterial({
    map: palette.floorTex ?? null,
    color: palette.floorCol,
    roughness: 0.78,
    metalness: 0.14,
    transparent: true,
    opacity: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(92, 48), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(center.x, floorY, center.z);
  group.add(floor);

  const updaters: ((dt: number, elapsed: number, easedExpand: number) => void)[] = [];

  // Barrier dome (closed barrier) vs concentric ritual seal sweep (open barrier)
  if (!openBarrier) {
    const dome = createBarrierDomeShader(palette);
    dome.mesh.position.set(center.x, 0, center.z);
    dome.mesh.scale.setScalar(0.08);
    group.add(dome.mesh);
    updaters.push((_dt, elapsed, eased) => {
      const s = 0.08 + eased * 0.92;
      dome.mesh.scale.setScalar(s);
      dome.uniforms.uTime.value = elapsed;
      dome.uniforms.uExpand.value = eased;
    });
  } else {
    const outerRitual = new THREE.Mesh(
      new THREE.RingGeometry(60, 65.5, 64),
      new THREE.MeshBasicMaterial({
        color: palette.barrierRim,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    outerRitual.rotation.x = -Math.PI / 2;
    outerRitual.position.set(center.x, 0.11, center.z);

    const innerSeal = new THREE.Mesh(
      new THREE.RingGeometry(28, 30.2, 8),
      new THREE.MeshBasicMaterial({
        color: '#fca5a5',
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    innerSeal.rotation.x = -Math.PI / 2;
    innerSeal.position.set(center.x, 0.12, center.z);

    const sweepWave = new THREE.Mesh(
      new THREE.RingGeometry(62, 66.5, 64),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    sweepWave.rotation.x = -Math.PI / 2;
    sweepWave.position.set(center.x, 0.14, center.z);

    group.add(outerRitual, innerSeal, sweepWave);
    updaters.push((dt, elapsed, eased) => {
      const ringScale = 0.08 + eased * 0.92;
      outerRitual.scale.setScalar(ringScale);
      innerSeal.scale.setScalar(ringScale);
      outerRitual.rotation.z += dt * 0.12;
      innerSeal.rotation.z -= dt * 0.24;
      sweepWave.scale.setScalar(0.1 + eased * 0.95);
      const waveMat = sweepWave.material as THREE.MeshBasicMaterial;
      waveMat.opacity = Math.max(0.08, (1 - eased) * 0.65 + 0.12 + Math.sin(elapsed * 4) * 0.05);
    });
  }

  // Theme-specific 3D landmarks & atmospheric particles
  if (theme === 'shrine') {
    const shrine = new THREE.Group();
    shrine.position.set(center.x, 0, center.z - 15);
    const boneMat = new THREE.MeshStandardMaterial({ color: '#d6cfc7', roughness: 0.72, metalness: 0.08 });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#2b0b0e', roughness: 0.62, metalness: 0.18 });
    const crimsonGlow = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#991b1b',
      emissiveIntensity: 0.68,
      roughness: 0.58,
    });

    // Two-stepped skull dais
    const daisLower = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 10.2, 2.0, 8), boneMat);
    daisLower.position.y = 1.0;
    const daisUpper = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.8, 1.8, 8), boneMat);
    daisUpper.position.y = 2.8;
    shrine.add(daisLower, daisUpper);

    // Corner columns & skull finials
    const pillarGeo = new THREE.CylinderGeometry(0.62, 0.78, 12.2, 8);
    for (const sx of [-4.4, 4.4]) {
      for (const sz of [-3.4, 3.4]) {
        const pillar = new THREE.Mesh(pillarGeo, darkWood);
        pillar.position.set(sx, 9.2, sz);
        shrine.add(pillar);
      }
    }
    const sanctum = new THREE.Mesh(new THREE.BoxGeometry(5.6, 6.2, 4.6), crimsonGlow);
    sanctum.position.y = 6.8;
    shrine.add(sanctum);

    // Pagoda roofs & flared ridge horns
    const roofLower = new THREE.Mesh(new THREE.ConeGeometry(12.8, 4.4, 4), darkWood);
    roofLower.rotation.y = Math.PI / 4;
    roofLower.position.y = 15.2;
    const roofUpper = new THREE.Mesh(new THREE.ConeGeometry(9.4, 5.2, 4), darkWood);
    roofUpper.rotation.y = Math.PI / 4;
    roofUpper.position.y = 19.2;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.4, 6), boneMat);
    spire.position.y = 22.8;
    shrine.add(roofLower, roofUpper, spire);

    const hornGeo = new THREE.ConeGeometry(0.42, 2.2, 5);
    for (const [hx, hz, rz] of [
      [-8.5, 0, 0.7],
      [8.5, 0, -0.7],
      [0, -8.5, -0.7],
      [0, 8.5, 0.7],
    ] as const) {
      const horn = new THREE.Mesh(hornGeo, boneMat);
      horn.position.set(hx, 14.3, hz);
      horn.rotation.z = hz === 0 ? rz : 0;
      horn.rotation.x = hx === 0 ? rz : 0;
      shrine.add(horn);
    }
    group.add(shrine);

    // Instanced ring of 18 pale bone obelisks
    const spikeGeo = new THREE.ConeGeometry(1.15, 9.5, 5);
    const spikeInstances = new THREE.InstancedMesh(spikeGeo, boneMat, 18);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 24 + (i % 3) * 8;
      const sc = 0.75 + (i % 4) * 0.25;
      dummy.position.set(center.x + Math.cos(a) * r, 4.2 * sc, center.z + Math.sin(a) * r);
      dummy.rotation.set((i % 2 === 0 ? 1 : -1) * 0.14, a, (i % 3 === 0 ? 1 : -1) * 0.12);
      dummy.scale.set(1, sc, 1);
      dummy.updateMatrix();
      spikeInstances.setMatrixAt(i, dummy.matrix);
    }
    spikeInstances.instanceMatrix.needsUpdate = true;
    group.add(spikeInstances);

    const ash = createParticleField(120, 6, 48, 0.5, 20, '#ef4444', 0.28, 0.7, center);
    group.add(ash.points);
    updaters.push((dt, elapsed) => {
      const posAttr = ash.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < ash.speeds.length; i++) {
        let y = posAttr.getY(i) + dt * ash.speeds[i] * 2.1;
        if (y > ash.maxY) y = ash.minY;
        posAttr.setY(i, y);
        posAttr.setX(i, center.x + ash.baseOffsets[i * 2] + Math.sin(elapsed * 1.4 + i) * 0.6);
      }
      posAttr.needsUpdate = true;
    });
  } else if (theme === 'void') {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 24, 16),
      new THREE.MeshBasicMaterial({ color: '#02040a' }),
    );
    core.position.set(center.x, 18, center.z - 20);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(5.6, 0.28, 8, 48),
      new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.72 }),
    );
    halo.position.copy(core.position);
    halo.rotation.x = Math.PI * 0.35;
    group.add(core, halo);

    const ringSpecs: { mesh: THREE.Mesh; speed: number }[] = [];
    const ringMatEven = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.42 });
    const ringMatOdd = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 });
    for (let i = 0; i < 9; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(8.5 + i * 4.6, 0.14, 8, 56),
        i % 2 === 0 ? ringMatEven : ringMatOdd,
      );
      ring.position.set(center.x, 8.5 + i * 2.3, center.z);
      ring.rotation.set(i * 0.45, i * 0.35, 0);
      group.add(ring);
      ringSpecs.push({ mesh: ring, speed: 0.16 + i * 0.04 });
    }

    const stars = createParticleField(160, 4, 58, 1.0, 28, '#bae6fd', 0.25, 0.8, center);
    group.add(stars.points);
    updaters.push((dt) => {
      halo.rotation.z += dt * 0.65;
      for (const r of ringSpecs) {
        r.mesh.rotation.y += dt * r.speed;
      }
      const posAttr = stars.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < stars.speeds.length; i++) {
        let y = posAttr.getY(i) + dt * stars.speeds[i] * 1.15;
        if (y > stars.maxY) y = stars.minY;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    });
  } else if (theme === 'shadow') {
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#0b0f1c',
      emissive: '#1e3a8a',
      emissiveIntensity: 0.3,
      roughness: 0.65,
      metalness: 0.2,
    });
    const spineGeo = new THREE.ConeGeometry(1.7, 14, 5);
    const spines = new THREE.InstancedMesh(spineGeo, darkMat, 22);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const r = 16 + (i % 4) * 6.5;
      const sc = 0.75 + (i % 4) * 0.24;
      dummy.position.set(center.x + Math.cos(a) * r, 6.2 * sc, center.z + Math.sin(a) * r);
      dummy.rotation.set(0, a, (i % 2 === 0 ? 1 : -1) * 0.22);
      dummy.scale.set(1, sc, 1);
      dummy.updateMatrix();
      spines.setMatrixAt(i, dummy.matrix);
    }
    spines.instanceMatrix.needsUpdate = true;
    group.add(spines);

    const shadowRipples = new THREE.Mesh(
      new THREE.RingGeometry(10, 11.4, 40),
      new THREE.MeshBasicMaterial({
        color: '#3b82f6',
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    shadowRipples.rotation.x = -Math.PI / 2;
    shadowRipples.position.set(center.x, 0.1, center.z);
    group.add(shadowRipples);

    const wisps = createParticleField(120, 6, 44, 0.4, 15, '#60a5fa', 0.3, 0.65, center);
    group.add(wisps.points);
    updaters.push((dt, elapsed) => {
      const pulse = 1 + Math.sin(elapsed * 2.5) * 0.15;
      shadowRipples.scale.setScalar(pulse);
      const posAttr = wisps.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < wisps.speeds.length; i++) {
        let y = posAttr.getY(i) + dt * wisps.speeds[i] * 1.4;
        if (y > wisps.maxY) y = wisps.minY;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    });
  } else if (theme === 'volcano') {
    const rockMat = new THREE.MeshStandardMaterial({ color: '#2b130c', roughness: 0.92, metalness: 0.05 });
    const magmaMat = new THREE.MeshBasicMaterial({ color: '#ff5500' });

    const spireGeo = new THREE.ConeGeometry(2.7, 17, 6);
    const spires = new THREE.InstancedMesh(spireGeo, rockMat, 18);
    const ventGeo = new THREE.CylinderGeometry(0.85, 1.25, 2.4, 6);
    const vents = new THREE.InstancedMesh(ventGeo, magmaMat, 18);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 18 + (i % 3) * 7.5;
      const sc = 0.78 + (i % 4) * 0.22;
      const px = center.x + Math.cos(a) * r;
      const pz = center.z + Math.sin(a) * r;

      dummy.position.set(px, 8.2 * sc, pz);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(1, sc, 1);
      dummy.updateMatrix();
      spires.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 1.2, pz);
      dummy.rotation.set(0, a, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      vents.setMatrixAt(i, dummy.matrix);
    }
    spires.instanceMatrix.needsUpdate = true;
    vents.instanceMatrix.needsUpdate = true;
    group.add(spires, vents);

    const embers = createParticleField(140, 5, 45, 0.6, 22, '#fb923c', 0.34, 0.78, center);
    group.add(embers.points);
    updaters.push((dt, elapsed) => {
      const posAttr = embers.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < embers.speeds.length; i++) {
        let y = posAttr.getY(i) + dt * embers.speeds[i] * 2.5;
        if (y > embers.maxY) y = embers.minY;
        posAttr.setY(i, y);
        posAttr.setX(i, center.x + embers.baseOffsets[i * 2] + Math.cos(elapsed * 2.1 + i) * 0.7);
      }
      posAttr.needsUpdate = true;
    });
  } else if (theme === 'flowers') {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#422c1d', roughness: 0.9, metalness: 0.05 });
    const bloomMat = new THREE.MeshStandardMaterial({
      color: '#f9a8d4',
      emissive: '#be185d',
      emissiveIntensity: 0.22,
      roughness: 0.7,
    });
    const stemGeo = new THREE.CylinderGeometry(0.42, 0.72, 9.2, 6);
    const blossomGeo = new THREE.DodecahedronGeometry(2.5, 0);
    const stems = new THREE.InstancedMesh(stemGeo, trunkMat, 20);
    const blossoms = new THREE.InstancedMesh(blossomGeo, bloomMat, 20);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const r = 15 + (i % 4) * 6.5;
      const px = center.x + Math.cos(a) * r;
      const pz = center.z + Math.sin(a) * r;
      const sc = 0.8 + (i % 3) * 0.22;

      dummy.position.set(px, 4.5 * sc, pz);
      dummy.rotation.set(0, a, (i % 2 === 0 ? 1 : -1) * 0.06);
      dummy.scale.set(1, sc, 1);
      dummy.updateMatrix();
      stems.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 9.4 * sc, pz);
      dummy.rotation.set(i * 0.3, a, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      blossoms.setMatrixAt(i, dummy.matrix);
    }
    stems.instanceMatrix.needsUpdate = true;
    blossoms.instanceMatrix.needsUpdate = true;
    group.add(stems, blossoms);

    const petals = createParticleField(140, 4, 44, 0.8, 16, '#f9a8d4', 0.3, 0.72, center);
    group.add(petals.points);
    updaters.push((dt, elapsed) => {
      const posAttr = petals.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < petals.speeds.length; i++) {
        let y = posAttr.getY(i) - dt * petals.speeds[i] * 0.9;
        if (y < petals.minY) y = petals.maxY;
        posAttr.setY(i, y);
        posAttr.setX(i, center.x + petals.baseOffsets[i * 2] + Math.sin(elapsed * 1.1 + i) * 1.2);
      }
      posAttr.needsUpdate = true;
    });
  } else if (theme === 'hands') {
    const handMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#38bdf8',
      emissiveIntensity: 0.2,
      roughness: 0.58,
      metalness: 0.14,
    });
    const palmGeo = new THREE.BoxGeometry(1.9, 2.3, 0.55);
    const fingerGeo = new THREE.CylinderGeometry(0.14, 0.17, 1.9, 5);
    const handGroups: { grp: THREE.Group; baseY: number; phase: number }[] = [];

    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = 14 + (i % 3) * 6.5;
      const hand = new THREE.Group();
      const palm = new THREE.Mesh(palmGeo, handMat);
      hand.add(palm);
      for (let f = -2; f <= 2; f++) {
        const finger = new THREE.Mesh(fingerGeo, handMat);
        finger.position.set(f * 0.36, 1.85, 0);
        finger.rotation.z = -f * 0.08;
        hand.add(finger);
      }
      const baseY = 4.6 + (i % 4) * 2.1;
      hand.position.set(center.x + Math.cos(a) * r, baseY, center.z + Math.sin(a) * r);
      hand.lookAt(center.x, 3.8, center.z);
      group.add(hand);
      handGroups.push({ grp: hand, baseY, phase: i * 0.65 });
    }

    const souls = createParticleField(120, 4, 38, 1.0, 15, '#38bdf8', 0.28, 0.68, center);
    group.add(souls.points);
    updaters.push((dt, elapsed) => {
      for (const h of handGroups) {
        h.grp.position.y = h.baseY + Math.sin(elapsed * 2.2 + h.phase) * 0.55;
        h.grp.rotation.z = Math.sin(elapsed * 1.5 + h.phase) * 0.12;
      }
      const posAttr = souls.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < souls.speeds.length; i++) {
        let y = posAttr.getY(i) + dt * souls.speeds[i] * 1.25;
        if (y > souls.maxY) y = souls.minY;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    });
  } else {
    // Incomplete innate domain floating cursed crystals
    const cryMat = new THREE.MeshStandardMaterial({
      color: '#581c87',
      emissive: '#9333ea',
      emissiveIntensity: 0.42,
      roughness: 0.55,
      metalness: 0.22,
    });
    const cryGeo = new THREE.OctahedronGeometry(1.55, 0);
    const crystals = new THREE.InstancedMesh(cryGeo, cryMat, 18);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 18 + (i % 3) * 6;
      const sc = 0.8 + (i % 3) * 0.35;
      dummy.position.set(center.x + Math.cos(a) * r, 5.5 + (i % 4) * 2.4, center.z + Math.sin(a) * r);
      dummy.rotation.set(i * 0.4, a, i * 0.25);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      crystals.setMatrixAt(i, dummy.matrix);
    }
    crystals.instanceMatrix.needsUpdate = true;
    group.add(crystals);

    const miasma = createParticleField(110, 5, 36, 0.8, 16, '#c084fc', 0.3, 0.65, center);
    group.add(miasma.points);
    updaters.push((dt) => {
      crystals.rotation.y += dt * 0.16;
      const posAttr = miasma.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < miasma.speeds.length; i++) {
        let y = posAttr.getY(i) + dt * miasma.speeds[i] * 1.3;
        if (y > miasma.maxY) y = miasma.minY;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    });
  }

  return {
    group,
    palette,
    update: (dt: number, elapsed: number, expandProgress: number) => {
      const t = THREE.MathUtils.clamp(expandProgress, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      for (const fn of updaters) {
        fn(dt, elapsed, eased);
      }
    },
  };
}

export function buildDomainClashRig(
  center: THREE.Vector3,
  playerColor: string,
  enemyColor: string,
): DomainClashRig {
  const group = new THREE.Group();
  group.position.set(center.x, 4.2, center.z);

  const playerArc = new THREE.Mesh(
    new THREE.TorusGeometry(6.8, 0.22, 10, 48, Math.PI * 1.15),
    new THREE.MeshBasicMaterial({
      color: playerColor,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  playerArc.rotation.x = Math.PI * 0.42;

  const enemyArc = new THREE.Mesh(
    new THREE.TorusGeometry(7.1, 0.24, 10, 48, Math.PI * 1.15),
    new THREE.MeshBasicMaterial({
      color: enemyColor,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  enemyArc.rotation.x = -Math.PI * 0.42;
  enemyArc.rotation.z = Math.PI;

  const seamRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.6, 0.16, 8, 42),
    new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  seamRing.rotation.x = Math.PI / 2;

  const sparkCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.1, 1),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  group.add(playerArc, enemyArc, seamRing, sparkCore);

  return {
    group,
    update: (dt: number, elapsed: number, progress: number, playerPos: THREE.Vector3) => {
      group.position.lerp(new THREE.Vector3(playerPos.x, playerPos.y + 4.2, playerPos.z), Math.min(1, dt * 8));
      const bias = THREE.MathUtils.clamp((progress - 50) / 50, -1, 1);

      playerArc.rotation.z += dt * 3.8;
      enemyArc.rotation.z -= dt * 4.1;
      seamRing.rotation.z += dt * 6.0;
      seamRing.position.y = bias * 1.8;

      const pulse = 1 + Math.sin(elapsed * 22) * 0.12;
      seamRing.scale.setScalar(pulse);
      sparkCore.scale.setScalar(0.85 + Math.sin(elapsed * 26) * 0.28);
      sparkCore.rotation.y += dt * 5.0;

      const pScale = 0.85 + Math.max(0, bias) * 0.35;
      const eScale = 0.85 + Math.max(0, -bias) * 0.35;
      playerArc.scale.setScalar(pScale);
      enemyArc.scale.setScalar(eScale);

      const seamMat = seamRing.material as THREE.MeshBasicMaterial;
      seamMat.opacity = 0.68 + Math.sin(elapsed * 22) * 0.22;
    },
  };
}
