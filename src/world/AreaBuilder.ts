import * as THREE from 'three';
import type { AreaSpec, TimeOfDay } from '../data';
import { PhysicsAABB } from './PhysicsAABB';
import type { ProceduralTextureSet } from './ProceduralTextures';
import {
  buildDetentionBlock,
  buildElevatedSkybridge,
  buildJapaneseSchool3F,
  buildJapaneseStreetDetails,
  buildRubblePlatform,
  buildSchoolGym,
  buildShibuyaOverpass,
  buildShibuyaSkyscraper,
  buildShinjukuRuinTower,
  buildTraditionalSchoolPavilion,
  buildUrbanCar,
  buildWatchtower,
  createStageMaterials,
  type StageMaterialPalette,
  type StreetDetailsConfig,
} from './StageArchitecture';
import { buildTokyoOpenWorldScenery } from './OpenWorldScenery';
import { buildWorldTourScenery } from './WorldTourScenery';
import { buildWorldTourTerrainAndSky, worldTourHeightAt } from './WorldTourTerrain';

export interface HubStation {
  id: 'mission_board' | 'tool_shrine' | 'training_area';
  label: string;
  position: THREE.Vector3;
  radius: number;
}

export interface BuiltAreaResult {
  root: THREE.Group;
  hubStations: HubStation[];
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  skyMesh: THREE.Mesh;
  update: (dt: number, elapsed: number) => void;
}

export function applyTimeOfDayToArea(
  scene: THREE.Scene,
  built: BuiltAreaResult,
  mode: TimeOfDay,
): void {
  const skyMat = built.skyMesh.material;
  const uniforms =
    skyMat instanceof THREE.ShaderMaterial ? skyMat.uniforms : null;

  if (mode === 'day') {
    scene.background = new THREE.Color('#7ec8ff');
    scene.fog = new THREE.FogExp2('#b8dcff', 0.0022);
    built.hemiLight.color.set('#e0f2fe');
    built.hemiLight.groundColor.set('#64748b');
    built.hemiLight.intensity = 1.25;
    built.keyLight.color.set('#fffbeb');
    built.keyLight.intensity = 2.4;
    built.keyLight.position.set(36, 75, 42);
    if (uniforms) {
      uniforms.uTop?.value.set('#2563eb');
      uniforms.uHorizon?.value.set('#bae6fd');
      uniforms.uFog?.value.set('#b8dcff');
      if (uniforms.uIsDay) uniforms.uIsDay.value = 1.0;
      if (uniforms.uIsTwilight) uniforms.uIsTwilight.value = 0.0;
    }
  } else if (mode === 'dusk') {
    scene.background = new THREE.Color('#1a1226');
    scene.fog = new THREE.FogExp2('#2c1e2e', 0.0065);
    built.hemiLight.color.set('#6c5887');
    built.hemiLight.groundColor.set('#241818');
    built.hemiLight.intensity = 0.72;
    built.keyLight.color.set('#ff9d62');
    built.keyLight.intensity = 1.9;
    built.keyLight.position.set(-56, 17, -76);
    if (uniforms) {
      uniforms.uTop?.value.set('#1a1226');
      uniforms.uHorizon?.value.set('#78353c');
      uniforms.uFog?.value.set('#2c1e2e');
      if (uniforms.uIsDay) uniforms.uIsDay.value = 0.0;
      if (uniforms.uIsTwilight) uniforms.uIsTwilight.value = 1.0;
    }
  } else {
    scene.background = new THREE.Color('#0c1220');
    scene.fog = new THREE.FogExp2('#10192b', 0.0048);
    built.hemiLight.color.set('#64748b');
    built.hemiLight.groundColor.set('#1e293b');
    built.hemiLight.intensity = 0.92;
    built.keyLight.color.set('#a8d0ff');
    built.keyLight.intensity = 1.75;
    built.keyLight.position.set(44, 48, -74);
    if (uniforms) {
      uniforms.uTop?.value.set('#070b14');
      uniforms.uHorizon?.value.set('#0f172a');
      uniforms.uFog?.value.set('#0b1120');
      if (uniforms.uIsDay) uniforms.uIsDay.value = 0.0;
      if (uniforms.uIsTwilight) uniforms.uIsTwilight.value = 0.0;
    }
  }
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class AreaBuilder {
  private textures: ProceduralTextureSet;

  constructor(textures: ProceduralTextureSet) {
    this.textures = textures;
  }

  public build(
    area: AreaSpec,
    scene: THREE.Scene,
    physics: PhysicsAABB,
    isSoftwareGl: boolean,
  ): BuiltAreaResult {
    physics.reset(area.size);
    const root = new THREE.Group();
    root.name = `area_${area.id}`;
    const hubStations: HubStation[] = [];
    const updaters: ((dt: number, elapsed: number) => void)[] = [];

    if (area.id === 'void_arena') {
      scene.background = new THREE.Color(area.skyColor);
      scene.fog = new THREE.FogExp2(area.fogColor, 0);

      const hemiLight = new THREE.HemisphereLight(area.hemiSkyColor, area.hemiGroundColor, 1.15);
      root.add(hemiLight);
      const keyLight = new THREE.DirectionalLight(area.keyLightColor, area.keyLightIntensity);
      keyLight.position.set(24, 48, 24);
      root.add(keyLight);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(area.size, area.size),
        new THREE.MeshLambertMaterial({ color: area.groundColor }),
      );
      floor.rotation.x = -Math.PI / 2;
      root.add(floor);

      const grid = new THREE.GridHelper(area.size, 32, '#334155', '#1e293b');
      grid.position.y = 0.02;
      root.add(grid);

      const skyMesh = new THREE.Mesh(
        new THREE.SphereGeometry(240, 12, 8),
        new THREE.MeshBasicMaterial({ color: area.skyColor, side: THREE.BackSide }),
      );
      root.add(skyMesh);
      scene.add(root);

      return {
        root,
        hubStations,
        keyLight,
        hemiLight,
        skyMesh,
        update: () => {},
      };
    }

    const isShinjuku = area.id === 'shinjuku_showdown';
    const mats = createStageMaterials(this.textures, isShinjuku);

    // Sky & Fog
    scene.background = new THREE.Color(area.skyColor);
    scene.fog = new THREE.FogExp2(area.fogColor, area.fogDensity);

    // Rich Procedural Sky Dome (layered twilight sunset + mountain haze / crisp night moon + deep urban horizon glow)
    const skyGeo = new THREE.SphereGeometry(Math.max(300, area.size * 1.55), 36, 24);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(area.skyColor) },
        uHorizon: { value: new THREE.Color(area.horizonColor) },
        uFog: { value: new THREE.Color(area.fogColor) },
        uIsDay: { value: 0.0 },
        uIsTwilight: { value: area.isHub ? 1.0 : 0.0 },
        uIsShinjuku: { value: isShinjuku ? 1.0 : 0.0 },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uFog;
        uniform float uIsDay;
        uniform float uIsTwilight;
        uniform float uIsShinjuku;
        varying vec3 vWorld;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec3 dir = normalize(vWorld);
          float h = clamp(dir.y, 0.0, 1.0);

          vec3 col;
          if (uIsDay > 0.5) {
            col = mix(uHorizon, uTop, pow(h, 0.55));
            vec3 sunDir = normalize(vec3(0.38, 0.76, 0.52));
            float sunDot = max(dot(dir, sunDir), 0.0);
            col += vec3(1.0, 0.96, 0.85) * pow(sunDot, 14.0) * 0.35;
            col += vec3(1.0, 0.99, 0.92) * smoothstep(0.995, 0.999, sunDot) * 0.9;

            float cloudA = sin(dir.x * 5.0 + dir.z * 3.5) * cos(dir.z * 6.0 - dir.x * 3.0);
            float cloudShape = clamp(cloudA * 0.5 + 0.5, 0.0, 1.0);
            float cloudBand = smoothstep(0.08, 0.28, h) * (1.0 - smoothstep(0.35, 0.72, h));
            col = mix(col, vec3(0.96, 0.98, 1.0), cloudShape * cloudBand * 0.28);
            col = mix(col, uFog, exp(-h * 8.5) * 0.45);
          } else if (uIsTwilight > 0.5) {
            // 3-stop dusk gradient: warm amber-crimson horizon -> violet mid-sky -> deep twilight indigo zenith
            vec3 sunsetBand = vec3(0.76, 0.34, 0.24);
            vec3 midViolet = mix(uHorizon, vec3(0.24, 0.16, 0.30), 0.45);
            vec3 lowGrad = mix(sunsetBand, midViolet, smoothstep(0.0, 0.22, h));
            col = mix(lowGrad, uTop, smoothstep(0.18, 0.78, h));

            vec3 sunDir = normalize(vec3(-0.56, 0.14, -0.81));
            float sunDot = max(dot(dir, sunDir), 0.0);

            // Warm directional sunset spread across western horizon
            col += vec3(0.88, 0.36, 0.18) * pow(sunDot, 4.5) * exp(-h * 3.8) * 0.58;
            col += vec3(1.0, 0.62, 0.34) * pow(sunDot, 16.0) * 0.48;
            col += vec3(1.0, 0.88, 0.70) * smoothstep(0.9965, 0.9993, sunDot) * 0.95;

            // Layered dusk clouds lit from below along the sun azimuth
            float cloudA = sin(dir.x * 6.5 + dir.z * 4.2) * cos(dir.z * 7.5 - dir.x * 3.8);
            float cloudB = sin(dir.x * 13.0 - dir.z * 9.0) * 0.5;
            float cloudShape = clamp((cloudA * 0.65 + cloudB * 0.35) * 0.5 + 0.5, 0.0, 1.0);
            float cloudBand = smoothstep(0.04, 0.24, h) * (1.0 - smoothstep(0.26, 0.58, h));
            vec3 cloudLit = mix(vec3(0.28, 0.16, 0.26), vec3(0.92, 0.46, 0.26), pow(sunDot, 2.2));
            col = mix(col, cloudLit, cloudShape * cloudBand * 0.36);

            // Soft horizon valley mist blending smoothly into FogExp2
            float haze = exp(-h * 9.5);
            col = mix(col, mix(uFog, vec3(0.56, 0.30, 0.28), 0.38), haze * 0.68);
          } else {
            // Deep cold night sky with low fog veil
            col = mix(uHorizon, uTop, pow(h, 0.48));

            // Subtle dark night cloud wisps
            float cloudWave = sin(dir.x * 7.0 + dir.z * 5.0) * cos(dir.z * 8.0 - dir.x * 4.0);
            float cloudMask = smoothstep(0.05, 0.3, h) * (1.0 - smoothstep(0.32, 0.68, h));
            vec3 nightCloudTint = uIsShinjuku > 0.5 ? vec3(0.14, 0.07, 0.11) : vec3(0.07, 0.11, 0.20);
            col += nightCloudTint * (cloudWave * 0.5 + 0.5) * cloudMask * 0.26;

            // Crisp cold moon disc & atmospheric halo aligned with directional moonlight
            vec3 moonDir = normalize(vec3(0.42, 0.42, -0.80));
            float moonDot = max(dot(dir, moonDir), 0.0);
            vec3 moonTint = uIsShinjuku > 0.5 ? vec3(0.88, 0.46, 0.44) : vec3(0.42, 0.64, 0.94);
            col += moonTint * pow(moonDot, 10.0) * 0.36;
            col += mix(vec3(0.92, 0.96, 1.0), vec3(1.0, 0.74, 0.68), uIsShinjuku) * smoothstep(0.9975, 0.9993, moonDot) * 1.05;

            // High-altitude crisp starfield
            if (h > 0.18) {
              vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 95.0);
              float s = hash21(starUv);
              if (s > 0.992) {
                col += vec3(0.75, 0.86, 1.0) * smoothstep(0.18, 0.55, h) * 0.62;
              }
            }

            // Distant urban night horizon haze & Shinjuku ember reflection
            float horizonMist = exp(-h * 7.5);
            vec3 cityGlow = uIsShinjuku > 0.5 ? vec3(0.32, 0.09, 0.09) : vec3(0.06, 0.10, 0.19);
            col = mix(col, mix(uFog, cityGlow, 0.5), horizonMist * 0.72);
            if (uIsShinjuku > 0.5) {
              float fireGlow = exp(-h * 6.0) * (0.45 + 0.35 * sin(dir.x * 5.0 + 1.2));
              col += vec3(0.48, 0.11, 0.07) * fireGlow * 0.45;
            }
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    root.add(skyMesh);

    // High-contrast outdoor lighting: low warm twilight sun (Hub) vs crisp cold moonlight + cool rim (Night)
    const hemiLight = new THREE.HemisphereLight(
      area.isHub ? '#6c5887' : area.hemiSkyColor,
      area.isHub ? '#241818' : area.hemiGroundColor,
      area.isHub ? 0.66 : isShinjuku ? 0.85 : 0.92,
    );
    hemiLight.position.set(0, 60, 0);
    root.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      area.isHub ? '#ff9d62' : area.keyLightColor,
      area.isHub ? 1.88 : area.keyLightIntensity * 1.65,
    );
    // Hub uses low-angle sunset light aligned with sky sunDir to cast long dramatic courtyard shadows
    keyLight.position.set(area.isHub ? -56 : 44, area.isHub ? 17 : 48, area.isHub ? -76 : -74);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      const d = area.isHub ? 62 : 92;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 250;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
    }
    root.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      area.isHub ? '#6d63a8' : isShinjuku ? '#93c5fd' : '#7dd3fc',
      area.isHub ? 0.48 : isShinjuku ? 0.92 : 1.05,
    );
    rimLight.position.set(area.isHub ? 42 : -44, area.isHub ? 24 : 30, area.isHub ? 52 : 56);
    root.add(rimLight);

    // Secondary low crimson horizon bounce light exclusively for Shinjuku's burning ruins
    if (isShinjuku) {
      const emberBounce = new THREE.DirectionalLight('#dc2626', 0.34);
      emberBounce.position.set(28, 12, 62);
      root.add(emberBounce);
    }

    if (area.id !== 'world_tour') {
      // Extended Textured + Bump-Mapped Ground Plane
      const groundSize = area.size * 2.5;
      const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize);
      const groundMat = new THREE.MeshStandardMaterial({
        map: area.isHub ? this.textures.courtyardStone : this.textures.nightAsphalt,
        bumpMap: area.isHub ? this.textures.stoneBump : this.textures.asphaltBump,
        bumpScale: area.isHub ? 0.16 : 0.08,
        color: new THREE.Color(area.isHub ? '#cbbcc0' : isShinjuku ? '#9b919d' : '#9aa9bf'),
        roughness: area.isHub ? 0.94 : 0.92,
        metalness: 0.02,
        envMapIntensity: 0.2,
      });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = !isSoftwareGl;
      root.add(ground);
    }

    if (area.isHub) {
      this.buildHubJujutsuHigh(area, root, physics, hubStations, mats, updaters, isSoftwareGl);
    } else if (area.id === 'tokyo_open_world') {
      this.buildTokyoOpenWorld(area, root, physics, mats, isSoftwareGl);
    } else if (area.id === 'world_tour') {
      physics.setTerrainHeightFn(worldTourHeightAt);
      buildWorldTourTerrainAndSky(root, updaters, isSoftwareGl);
      buildWorldTourScenery(root, physics, mats, this.textures, isSoftwareGl);
      this.addHorizonHazeRing(root, 490, 72, '#93c5fd', 0.22);
    } else {
      this.buildNightMissionArea(area, root, physics, mats, updaters, isSoftwareGl);
    }

    scene.add(root);
    return {
      root,
      hubStations,
      keyLight,
      hemiLight,
      skyMesh,
      update: (dt: number, elapsed: number) => {
        for (let i = 0; i < updaters.length; i++) {
          updaters[i](dt, elapsed);
        }
      },
    };
  }

  /**
   * Distant mountain ridge ring for natural mountain/suburban horizons (no floating flat void)
   */
  private addMountainRidgeRing(
    root: THREE.Group,
    radius: number,
    colorHex: string,
    seed: number,
    heightScale = 1.0,
    peakCount = 26,
  ): void {
    const rand = seededRandom(seed + 777);
    const peakGeo = new THREE.ConeGeometry(1, 1, 5);
    const peakMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.96,
      metalness: 0.02,
      flatShading: true,
    });
    const inst = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2 + (rand() - 0.5) * 0.12;
      const dist = radius + rand() * 34;
      const h = (34 + rand() * 44) * heightScale;
      const w = (32 + rand() * 36) * Math.max(0.85, heightScale * 0.95);
      dummy.position.set(Math.cos(ang) * dist, h * 0.44 - 3, Math.sin(ang) * dist);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(w, h, w * (0.7 + rand() * 0.5));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  /**
   * Soft low-altitude atmospheric valley mist cylinder for twilight mountain haze
   */
  private addHorizonHazeRing(
    root: THREE.Group,
    radius: number,
    height: number,
    colorHex: string,
    opacity: number,
  ): void {
    const hazeGeo = new THREE.CylinderGeometry(radius, radius, height, 40, 1, true);
    const hazeMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float fade = sin(vUv.y * 3.14159265) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
          gl_FragColor = vec4(uColor, fade * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
    });
    const hazeMesh = new THREE.Mesh(hazeGeo, hazeMat);
    hazeMesh.position.y = height * 0.45;
    root.add(hazeMesh);
  }

  /**
   * Ambient floating particle field (golden twilight petals / Shinjuku glowing embers / Detention mist)
   */
  private addAmbientParticles(
    root: THREE.Group,
    updaters: ((dt: number, elapsed: number) => void)[],
    opts: {
      count: number;
      spread: number;
      maxHeight: number;
      color: string;
      size: number;
      riseSpeed: number;
      swayAmp: number;
    },
  ): void {
    const positions = new Float32Array(opts.count * 3);
    const phases = new Float32Array(opts.count);
    for (let i = 0; i < opts.count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * opts.spread;
      positions[i * 3 + 1] = Math.random() * opts.maxHeight + 0.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * opts.spread;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: opts.color,
      size: opts.size,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    root.add(points);

    updaters.push((dt: number, elapsed: number) => {
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < opts.count; i++) {
        const idx = i * 3;
        arr[idx] += Math.sin(elapsed * 0.7 + phases[i]) * opts.swayAmp * dt;
        arr[idx + 1] += opts.riseSpeed * dt;
        arr[idx + 2] += Math.cos(elapsed * 0.55 + phases[i]) * opts.swayAmp * dt;
        if (opts.riseSpeed > 0 && arr[idx + 1] > opts.maxHeight) {
          arr[idx + 1] = 0.4;
        } else if (opts.riseSpeed < 0 && arr[idx + 1] < 0.3) {
          arr[idx + 1] = opts.maxHeight;
        }
      }
      posAttr.needsUpdate = true;
    });
  }

  private buildHubJujutsuHigh(
    area: AreaSpec,
    root: THREE.Group,
    physics: PhysicsAABB,
    hubStations: HubStation[],
    mats: StageMaterialPalette,
    updaters: ((dt: number, elapsed: number) => void)[],
    isSoftwareGl: boolean,
  ): void {
    const cast = !isSoftwareGl;

    // 1. Main Wooden School Pavilion & Wings (multi-part Irimoya architecture)
    for (const lm of area.landmarks) {
      const pavilion = buildTraditionalSchoolPavilion(lm, mats, isSoftwareGl);
      root.add(pavilion);
      physics.addBox({
        id: `hub_${lm.label}`,
        x: lm.x,
        z: lm.z,
        width: lm.w,
        depth: lm.d,
        height: lm.h,
      });
    }

    // 2. Grand Curved Vermilion Torii Gate with Shimenawa & Paper Shide
    const torii = new THREE.Group();
    torii.position.set(0, 0, 14);
    const pillarGeo = new THREE.CylinderGeometry(0.42, 0.52, 9.6, 14);
    const baseGeo = new THREE.CylinderGeometry(0.68, 0.82, 1.2, 8);
    for (const sx of [-4.4, 4.4]) {
      const pBase = new THREE.Mesh(baseGeo, mats.stonePlinth);
      pBase.position.set(sx, 0.6, 0);
      pBase.castShadow = cast;
      torii.add(pBase);
      const ironRing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.45, 12), mats.darkMetal);
      ironRing.position.set(sx, 1.35, 0);
      torii.add(ironRing);
      const pillar = new THREE.Mesh(pillarGeo, mats.vermilion);
      pillar.position.set(sx, 5.1, 0);
      pillar.castShadow = cast;
      torii.add(pillar);
    }
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.62, 0.54), mats.vermilion);
    nuki.position.y = 7.7;
    torii.add(nuki);
    // Curved upturned Kasagi crossbeam (center + 2 angled outer wing tips)
    const kasagiCenter = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.72, 1.08), mats.darkMetal);
    kasagiCenter.position.y = 9.7;
    kasagiCenter.castShadow = cast;
    torii.add(kasagiCenter);
    const shimakiCenter = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.44, 0.8), mats.vermilion);
    shimakiCenter.position.y = 9.2;
    torii.add(shimakiCenter);
    for (const dir of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 1.04), mats.darkMetal);
      wing.position.set(dir * 6.3, 10.05, 0);
      wing.rotation.z = dir * 0.24;
      wing.castShadow = cast;
      torii.add(wing);
      const wingRed = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.38, 0.76), mats.vermilion);
      wingRed.position.set(dir * 6.15, 9.58, 0);
      wingRed.rotation.z = dir * 0.22;
      torii.add(wingRed);
    }
    // Gilded tablet (Gakuzuka)
    const gakuzuka = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.65, 0.36), mats.darkMetal);
    gakuzuka.position.y = 8.45;
    torii.add(gakuzuka);
    const goldPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.25, 0.4), mats.goldTrim);
    goldPlaque.position.y = 8.45;
    torii.add(goldPlaque);

    // Hanging Shimenawa rope curve & white paper Shide
    const ropeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.1, 7.45, 0.25),
      new THREE.Vector3(-2.0, 6.95, 0.3),
      new THREE.Vector3(0, 6.72, 0.32),
      new THREE.Vector3(2.0, 6.95, 0.3),
      new THREE.Vector3(4.1, 7.45, 0.25),
    ]);
    const shimenawa = new THREE.Mesh(
      new THREE.TubeGeometry(ropeCurve, 20, 0.16, 8, false),
      new THREE.MeshStandardMaterial({ color: '#d6c192', roughness: 0.88 }),
    );
    torii.add(shimenawa);
    for (const sx of [-2.4, -0.8, 0.8, 2.4]) {
      const shide = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.04), mats.plaster);
      shide.position.set(sx, 6.55 + Math.abs(sx) * 0.12, 0.34);
      shide.rotation.z = 0.18;
      torii.add(shide);
    }
    root.add(torii);

    // 3. Sacred Great Tree (御神木) with roots, branching limbs, shimenawa & layered foliage
    const tree = new THREE.Group();
    tree.position.set(-16, 0, -10);
    const barkMat = new THREE.MeshStandardMaterial({ color: '#3b2920', roughness: 0.94 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.85, 9.8, 12), barkMat);
    trunk.position.y = 4.9;
    trunk.castShadow = cast;
    tree.add(trunk);
    // Flared surface roots
    for (let r = 0; r < 5; r++) {
      const ang = (r / 5) * Math.PI * 2;
      const rootMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.65, 3.2, 6), barkMat);
      rootMesh.position.set(Math.cos(ang) * 1.45, 0.75, Math.sin(ang) * 1.45);
      rootMesh.rotation.set(Math.sin(ang) * 0.85, 0, -Math.cos(ang) * 0.85);
      tree.add(rootMesh);
    }
    // Stone ring border around sacred tree
    const treeCurb = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.28, 6, 16), mats.stonePlinth);
    treeCurb.rotation.x = Math.PI / 2;
    treeCurb.position.y = 0.22;
    tree.add(treeCurb);

    const rope = new THREE.Mesh(
      new THREE.TorusGeometry(1.58, 0.2, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#d8c394', roughness: 0.86 }),
    );
    rope.rotation.x = Math.PI / 2;
    rope.position.y = 2.8;
    tree.add(rope);

    const foliageMat = new THREE.MeshStandardMaterial({ color: '#213929', roughness: 0.86 });
    const foliageHiMat = new THREE.MeshStandardMaterial({ color: '#2d4b34', roughness: 0.84 });
    const canopyOffsets: [number, number, number, number][] = [
      [0, 10.8, 0, 4.8],
      [-3.1, 9.4, 1.5, 3.4],
      [2.9, 9.7, -1.6, 3.6],
      [-1.4, 11.4, -2.5, 3.1],
      [1.8, 11.6, 2.2, 2.9],
      [0.3, 13.1, -0.4, 3.2],
    ];
    canopyOffsets.forEach(([cx, cy, cz, cr], idx) => {
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry(cr, 1),
        idx % 2 === 0 ? foliageMat : foliageHiMat,
      );
      crown.scale.set(1.15, 0.82, 1.1);
      crown.position.set(cx, cy, cz);
      crown.castShadow = cast;
      tree.add(crown);
    });
    root.add(tree);
    physics.addBox({ id: 'sacred_tree', x: -16, z: -10, width: 3.4, depth: 3.4, height: 9.5 });

    // 4. Upgraded Mission Board (任務掲示板) with stone base, pitched tiled roof & talismans
    const board = new THREE.Group();
    board.position.set(11, 0, -6);
    const bBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 1.4), mats.stonePlinth);
    bBase.position.y = 0.175;
    board.add(bBase);
    for (const sx of [-1.75, 1.75]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.5, 0.28), mats.darkWood);
      post.position.set(sx, 1.9, 0);
      post.castShadow = cast;
      board.add(post);
    }
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 0.22), mats.wood);
    panel.position.y = 2.15;
    board.add(panel);
    const boardRoof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 0.95, 4), mats.roofTile);
    boardRoof.rotation.y = Math.PI / 4;
    boardRoof.scale.set(1.25, 1, 0.45);
    boardRoof.position.y = 3.85;
    board.add(boardRoof);
    const noticeMat = new THREE.MeshStandardMaterial({
      color: '#f2e8cf',
      emissive: '#f59e0b',
      emissiveIntensity: 0.28,
    });
    for (const nx of [-1.0, 0, 1.0]) {
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.9, 0.04), noticeMat);
      paper.position.set(nx, 2.15, 0.13);
      board.add(paper);
    }
    root.add(board);
    hubStations.push({
      id: 'mission_board',
      label: '任務掲示板（Mキーで任務受注）',
      position: new THREE.Vector3(11, 0, -6),
      radius: 4.5,
    });

    // 5. Cursed Tool & Refinement Shrine (呪具庫＆強化の社) with floating rotating cursed crystal
    const shrine = new THREE.Group();
    shrine.position.set(-11, 0, 4);
    const sBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.8, 3.6), mats.stonePlinth);
    sBase.position.y = 0.4;
    shrine.add(sBase);
    const sStep = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 0.9), mats.stonePlinth);
    sStep.position.set(0, 0.175, 2.1);
    shrine.add(sStep);
    const sBody = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.8, 2.4), mats.wood);
    sBody.position.y = 2.2;
    sBody.castShadow = cast;
    shrine.add(sBody);
    const sEave = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 3.8), mats.roofTile);
    sEave.position.y = 3.6;
    shrine.add(sEave);
    const sRoof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.8, 4), mats.roofTile);
    sRoof.rotation.y = Math.PI / 4;
    sRoof.position.y = 4.65;
    shrine.add(sRoof);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mats.amberEmissive);
    orb.position.set(0, 2.2, 1.55);
    shrine.add(orb);
    const shrineLight = !isSoftwareGl ? new THREE.PointLight('#f59e0b', 2.4, 11, 1.85) : null;
    if (shrineLight) {
      shrineLight.position.set(0, 2.35, 1.75);
      shrine.add(shrineLight);
    }
    updaters.push((_dt, elapsed) => {
      orb.rotation.y = elapsed * 1.4;
      orb.position.y = 2.2 + Math.sin(elapsed * 2.4) * 0.14;
      if (shrineLight) {
        shrineLight.intensity = 2.25 + Math.sin(elapsed * 3.1) * 0.22;
      }
    });
    root.add(shrine);
    hubStations.push({
      id: 'tool_shrine',
      label: '呪具庫・洗練の社（Mキーでショップ＆編成）',
      position: new THREE.Vector3(-11, 0, 4),
      radius: 4.5,
    });

    // 6. Raised Stone Courtyard Pathway, Curbs & Central Ritual Training Circle
    const pathSlab = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.12, 46), mats.stonePlinth);
    pathSlab.position.set(0, 0.06, 6);
    pathSlab.receiveShadow = cast;
    root.add(pathSlab);
    for (const sx of [-4.05, 4.05]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 46), mats.darkMetal);
      curb.position.set(sx, 0.12, 6);
      root.add(curb);
    }

    // Central circular training arena ring around dummy at (0, 0, -4)
    const ringOuter = new THREE.Mesh(new THREE.RingGeometry(6.8, 7.6, 36), mats.goldTrim);
    ringOuter.rotation.x = -Math.PI / 2;
    ringOuter.position.set(0, 0.13, -4);
    root.add(ringOuter);

    // 7. Traditional Tsuijibei Perimeter Courtyard Walls framing the school grounds
    const wallSegments: [number, number, number, number][] = [
      [-23, 28, 32, 1.2],
      [23, 28, 32, 1.2],
      [-40, 12, 1.2, 34],
      [40, 12, 1.2, 34],
    ];
    for (const [wx, wz, ww, wd] of wallSegments) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0, wz);
      const wBase = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.3, 0.9, wd + 0.3), mats.stonePlinth);
      wBase.position.y = 0.45;
      wGroup.add(wBase);
      const wBody = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.3, wd), mats.plaster);
      wBody.position.y = 2.05;
      wBody.castShadow = cast;
      wGroup.add(wBody);
      const wCap = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.85, 0.42, wd + 0.85), mats.roofTile);
      wCap.position.y = 3.35;
      wGroup.add(wCap);
      root.add(wGroup);
    }

    // 8. Detailed Stone Lanterns (Tōrō) with warm flickering point lights & stone ground glow pools
    const lanternPositions: [number, number][] = [
      [-5.6, 18],
      [5.6, 18],
      [-5.6, 9],
      [5.6, 9],
      [-5.6, -1],
      [5.6, -1],
    ];
    const lanternLights: THREE.PointLight[] = [];
    const lanternPoolMat = new THREE.MeshBasicMaterial({
      map: this.textures.lightPool,
      color: '#ffab5e',
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const lanternPools = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(6.8, 6.8),
      lanternPoolMat,
      lanternPositions.length,
    );
    const poolDummy = new THREE.Object3D();

    lanternPositions.forEach(([lx, lz], idx) => {
      const lGroup = new THREE.Group();
      lGroup.position.set(lx, 0, lz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 0.45, 6), mats.stonePlinth);
      base.position.y = 0.225;
      lGroup.add(base);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.75, 6), mats.stonePlinth);
      post.position.y = 1.3;
      post.castShadow = cast;
      lGroup.add(post);
      const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.36, 0.26, 6), mats.stonePlinth);
      shelf.position.y = 2.25;
      lGroup.add(shelf);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.62, 6), mats.amberEmissive);
      lamp.position.y = 2.68;
      lGroup.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.52, 6), mats.roofTile);
      cap.position.y = 3.22;
      lGroup.add(cap);

      if (!isSoftwareGl && (idx === 1 || idx === 4)) {
        const pt = new THREE.PointLight('#ff9a44', 3.6, 22, 1.75);
        pt.position.set(0, 2.75, 0);
        lGroup.add(pt);
        lanternLights.push(pt);
      }

      poolDummy.position.set(lx, 0.05, lz);
      poolDummy.rotation.set(-Math.PI / 2, 0, 0);
      poolDummy.scale.set(1, 1, 1);
      poolDummy.updateMatrix();
      lanternPools.setMatrixAt(idx, poolDummy.matrix);

      root.add(lGroup);
    });
    lanternPools.instanceMatrix.needsUpdate = true;
    lanternPools.computeBoundingSphere();
    root.add(lanternPools);

    if (lanternLights.length > 0) {
      updaters.push((_dt, elapsed) => {
        for (let i = 0; i < lanternLights.length; i++) {
          lanternLights[i].intensity =
            3.35 + Math.sin(elapsed * 4.4 + i * 1.9) * 0.24 + Math.cos(elapsed * 7.3 + i) * 0.1;
        }
      });
    }

    // 9. Multi-part Surrounding Cedar Forest Ring (InstancedMesh trunks + 2-tier crowns)
    const treeCount = 64;
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.45, 0.72, 6.5, 6),
      new THREE.MeshStandardMaterial({ color: '#2b1f18', roughness: 0.94 }),
      treeCount,
    );
    const lowCrownInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(3.8, 9.5, 7),
      new THREE.MeshStandardMaterial({ color: '#1b2d22', roughness: 0.9 }),
      treeCount,
    );
    const hiCrownInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(2.6, 8.2, 7),
      new THREE.MeshStandardMaterial({ color: '#243a2b', roughness: 0.88 }),
      treeCount,
    );
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2;
      const dist = 46 + (i % 5) * 8;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const sc = 0.85 + (i % 5) * 0.16;

      dummy.position.set(tx, 3.2 * sc, tz);
      dummy.scale.set(sc, sc, sc);
      dummy.rotation.y = i * 1.1;
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 7.6 * sc, tz);
      dummy.updateMatrix();
      lowCrownInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 12.2 * sc, tz);
      dummy.updateMatrix();
      hiCrownInst.setMatrixAt(i, dummy.matrix);

      color.setHSL(0.37, 0.25, 0.11 + (i % 4) * 0.028);
      lowCrownInst.setColorAt(i, color);
      color.setHSL(0.36, 0.28, 0.15 + (i % 3) * 0.03);
      hiCrownInst.setColorAt(i, color);
    }
    for (const inst of [trunkInst, lowCrownInst, hiCrownInst]) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      root.add(inst);
    }

    // 10. Layered Mountain Ridge Rings with Twilight Valley Haze & Drifting Petals
    this.addMountainRidgeRing(root, 98, '#251c2f', area.seed, 0.92, 26);
    this.addHorizonHazeRing(root, 124, 34, '#7d444d', 0.24);
    this.addMountainRidgeRing(root, 148, '#4a2f43', area.seed + 91, 1.38, 30);
    this.addHorizonHazeRing(root, 178, 46, '#9c544e', 0.2);
  }

  private buildTokyoOpenWorld(
    _area: AreaSpec,
    root: THREE.Group,
    physics: PhysicsAABB,
    mats: StageMaterialPalette,
    isSoftwareGl: boolean,
  ): void {
    const cast = !isSoftwareGl;

    // 1. Connecting Cross-City Avenue Markings (North-South & East-West)
    const roadNS = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 520),
      new THREE.MeshStandardMaterial({ color: '#1b212d', roughness: 0.92 }),
    );
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(0, 0.03, 0);
    roadNS.receiveShadow = cast;
    root.add(roadNS);

    const roadEW = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 22),
      new THREE.MeshStandardMaterial({ color: '#1b212d', roughness: 0.92 }),
    );
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.position.set(0, 0.032, 18);
    roadEW.receiveShadow = cast;
    root.add(roadEW);

    // Central Shibuya Scramble Crossing
    const cross = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 54),
      new THREE.MeshStandardMaterial({
        map: this.textures.shibuyaCrosswalk,
        bumpMap: this.textures.asphaltBump,
        bumpScale: 0.06,
        roughness: 0.88,
        metalness: 0.04,
        envMapIntensity: 0.25,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    cross.rotation.x = -Math.PI / 2;
    cross.position.set(0, 0.04, 0);
    cross.receiveShadow = cast;
    root.add(cross);

    // 2. Five Seamless Districts
    const districts: {
      type:
        | 'school_main'
        | 'school_3f'
        | 'gym'
        | 'detention_block'
        | 'watchtower'
        | 'tower'
        | 'mid_building'
        | 'ruin_tower'
        | 'rubble_platform'
        | 'overpass';
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      label: string;
    }[] = [
      // South: Jujutsu High Safe Zone
      { type: 'school_main', x: 0, z: 248, w: 36, d: 12, h: 9.5, label: '呪術高専・本館' },
      // Center: Shibuya
      { type: 'overpass', x: 0, z: 34, w: 46, d: 6, h: 6.2, label: '渋谷歩道橋' },
      { type: 'tower', x: -46, z: -38, w: 24, d: 24, h: 34, label: '渋谷タワー西' },
      { type: 'tower', x: 46, z: -38, w: 22, d: 22, h: 28, label: '渋谷タワー東' },
      { type: 'mid_building', x: -44, z: 16, w: 20, d: 22, h: 16, label: '渋谷ビル西' },
      { type: 'mid_building', x: 44, z: 16, w: 20, d: 22, h: 19, label: '渋谷ビル東' },
      // West: Sugisawa High
      { type: 'school_3f', x: -185, z: -18, w: 50, d: 16, h: 13.5, label: '杉沢本校舎' },
      { type: 'gym', x: -145, z: 16, w: 22, d: 28, h: 10.5, label: '杉沢体育館' },
      // East: Detention Center
      { type: 'detention_block', x: 180, z: -26, w: 52, d: 18, h: 14, label: '少年院本棟' },
      { type: 'watchtower', x: 145, z: 26, w: 8, d: 8, h: 18, label: '監視塔西' },
      { type: 'watchtower', x: 215, z: 26, w: 8, d: 8, h: 18, label: '監視塔東' },
      // North: Shinjuku Ruins
      { type: 'ruin_tower', x: -50, z: -195, w: 24, d: 24, h: 38, label: '新宿廃墟ビル西' },
      { type: 'ruin_tower', x: 50, z: -195, w: 24, d: 24, h: 36, label: '新宿廃墟ビル東' },
      { type: 'rubble_platform', x: -20, z: -155, w: 12, d: 10, h: 4.5, label: '新宿瓦礫西' },
      { type: 'rubble_platform', x: 22, z: -165, w: 12, d: 10, h: 5.5, label: '新宿瓦礫東' },
    ];

    for (let i = 0; i < districts.length; i++) {
      const lm = districts[i];
      if (lm.type === 'overpass') {
        root.add(buildShibuyaOverpass(lm, mats, physics, isSoftwareGl));
        continue;
      }
      let group: THREE.Group;
      if (lm.type === 'school_main') {
        group = buildTraditionalSchoolPavilion(lm, mats, isSoftwareGl);
      } else if (lm.type === 'school_3f') {
        group = buildJapaneseSchool3F(lm, i, mats, isSoftwareGl);
      } else if (lm.type === 'gym') {
        group = buildSchoolGym(lm, mats, isSoftwareGl);
      } else if (lm.type === 'detention_block') {
        group = buildDetentionBlock(lm, mats, isSoftwareGl);
      } else if (lm.type === 'watchtower') {
        group = buildWatchtower(lm, mats, isSoftwareGl).group;
      } else if (lm.type === 'ruin_tower') {
        group = buildShinjukuRuinTower(lm, i, mats, isSoftwareGl);
      } else if (lm.type === 'rubble_platform') {
        group = buildRubblePlatform(lm, i, mats, isSoftwareGl);
      } else {
        group = buildShibuyaSkyscraper(lm, i, mats, isSoftwareGl);
      }
      root.add(group);
      physics.addBox({
        id: `ow_${i}`,
        x: lm.x,
        z: lm.z,
        width: lm.w,
        depth: lm.d,
        height: lm.h,
      });
    }

    // 3. Dense Urban Cityscape, Avenue Streetlights, District Props & Horizon Framing
    buildTokyoOpenWorldScenery(root, physics, mats, this.textures, isSoftwareGl);
    this.addMountainRidgeRing(root, 345, '#191d2b', _area.seed + 17, 1.5, 42);
    this.addHorizonHazeRing(root, 395, 58, '#2b3248', 0.28);
  }

  private buildNightMissionArea(
    area: AreaSpec,
    root: THREE.Group,
    physics: PhysicsAABB,
    mats: StageMaterialPalette,
    updaters: ((dt: number, elapsed: number) => void)[],
    isSoftwareGl: boolean,
  ): void {
    const rand = seededRandom(area.seed);
    const isShibuya = area.id === 'shibuya_night';
    const isShinjuku = area.id === 'shinjuku_showdown';
    const isSchool = area.id === 'sugisawa_high';
    const isDetention = area.id === 'detention_center';
    const cast = !isSoftwareGl;

    // 1. Area-Specific Ground Dressing & Road Infrastructure
    if (isShibuya) {
      // Iconic Scramble Crossing Center
      const cross = new THREE.Mesh(
        new THREE.PlaneGeometry(54, 54),
        new THREE.MeshStandardMaterial({
          map: this.textures.shibuyaCrosswalk,
          bumpMap: this.textures.asphaltBump,
          bumpScale: 0.06,
          roughness: 0.88,
          metalness: 0.04,
          envMapIntensity: 0.25,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      );
      cross.rotation.x = -Math.PI / 2;
      cross.position.set(0, 0.04, 0);
      cross.receiveShadow = cast;
      root.add(cross);

      // Raised Concrete Sidewalks at the 4 Scramble Corners + Traffic Light Gantries
      const sidewalkCorners: [number, number][] = [
        [-42, -38],
        [42, -38],
        [-42, 34],
        [42, 34],
      ];
      for (const [cx, cz] of sidewalkCorners) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(34, 0.26, 36), mats.concrete);
        sw.position.set(cx, 0.13, cz);
        sw.receiveShadow = cast;
        root.add(sw);
      }

      // 4 Scramble Traffic Signal Poles with Glowing Red/Cyan Signals
      const signalSpots: [number, number, number][] = [
        [-22, -22, 0],
        [22, -22, Math.PI / 2],
        [-22, 22, -Math.PI / 2],
        [22, 22, Math.PI],
      ];
      for (const [sx, sz, rot] of signalSpots) {
        const sig = new THREE.Group();
        sig.position.set(sx, 0, sz);
        sig.rotation.y = rot;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.8, 8), mats.darkMetal);
        pole.position.y = 3.4;
        sig.add(pole);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 0.16), mats.darkMetal);
        arm.position.set(2.2, 6.3, 0);
        sig.add(arm);
        const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 0.36), mats.darkMetal);
        housing.position.set(3.4, 6.3, 0.18);
        sig.add(housing);
        const lightRed = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mats.crimsonEmissive);
        lightRed.position.set(2.95, 6.3, 0.38);
        sig.add(lightRed);
        const lightGreen = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mats.cyanEmissive);
        lightGreen.position.set(3.85, 6.3, 0.38);
        sig.add(lightGreen);
        root.add(sig);
      }

      // Parked Urban Cars & Taxis lining the curbs
      root.add(buildUrbanCar(-18, 52, 0, '#e2e8f0', mats, false));
      root.add(buildUrbanCar(18, 48, Math.PI, '#f59e0b', mats, false));
      root.add(buildUrbanCar(-20, -48, 0.08, '#334155', mats, false));
      root.add(buildUrbanCar(21, -52, Math.PI - 0.05, '#1e293b', mats, false));
    } else if (isShinjuku) {
      // Scorched Blast Craters along the Shinjuku Battle Avenue
      const craterSpots: [number, number, number][] = [
        [0, 12, 26],
        [-14, -22, 20],
        [16, -34, 22],
        [0, -56, 30],
      ];
      for (const [cx, cz, size] of craterSpots) {
        const decal = new THREE.Mesh(
          new THREE.PlaneGeometry(size, size),
          new THREE.MeshStandardMaterial({
            map: this.textures.craterDecal,
            transparent: true,
            roughness: 0.9,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          }),
        );
        decal.rotation.x = -Math.PI / 2;
        decal.position.set(cx, 0.05, cz);
        root.add(decal);
      }

      // Wrecked overturned cars along the ruined boulevard
      root.add(buildUrbanCar(-14, 42, 0.65, '#475569', mats, true));
      root.add(buildUrbanCar(17, 26, -1.1, '#7f1d1d', mats, true));
      root.add(buildUrbanCar(-19, -8, 2.2, '#334155', mats, true));

      // Instanced Scattered Concrete Rubble & Crushed Slabs (adds huge ground depth!)
      const debCount = 54;
      const debGeo = new THREE.DodecahedronGeometry(1, 0);
      const debInst = new THREE.InstancedMesh(debGeo, mats.concreteDark, debCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < debCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const dx = side * (12 + rand() * 34);
        const dz = 74 - rand() * 145;
        const sx = 0.8 + rand() * 2.2;
        const sy = 0.4 + rand() * 1.1;
        const sz = 0.8 + rand() * 2.0;
        dummy.position.set(dx, sy * 0.4, dz);
        dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        debInst.setMatrixAt(i, dummy.matrix);
      }
      debInst.instanceMatrix.needsUpdate = true;
      debInst.computeBoundingSphere();
      root.add(debInst);

      // Rising Glowing Battle Embers / Ash
      this.addAmbientParticles(root, updaters, {
        count: 110,
        spread: 110,
        maxHeight: 34,
        color: '#fb923c',
        size: 0.34,
        riseSpeed: 1.85,
        swayAmp: 1.4,
      });
    } else if (isSchool) {
      // Schoolyard Oval Track & Sports Pitch Markings
      const trackMat = new THREE.MeshBasicMaterial({
        color: '#cbd5e1',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
      });
      const outerTrack = new THREE.Mesh(new THREE.RingGeometry(24, 24.4, 48), trackMat);
      outerTrack.rotation.x = -Math.PI / 2;
      outerTrack.scale.set(1.2, 0.82, 1);
      outerTrack.position.set(4, 0.05, 22);
      root.add(outerTrack);
      const innerTrack = new THREE.Mesh(new THREE.RingGeometry(19.6, 20.0, 48), trackMat);
      innerTrack.rotation.x = -Math.PI / 2;
      innerTrack.scale.set(1.2, 0.82, 1);
      innerTrack.position.set(4, 0.05, 22);
      root.add(innerTrack);

      // Iconic Schoolyard Soccer Goal
      const goal = new THREE.Group();
      goal.position.set(16, 0, 38);
      goal.rotation.y = Math.PI * 0.78;
      const postMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4, metalness: 0.5 });
      for (const gx of [-3.4, 3.4]) {
        const gPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.5, 8), postMat);
        gPost.position.set(gx, 1.25, 0);
        goal.add(gPost);
      }
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.14, 0.14), postMat);
      crossbar.position.set(0, 2.5, 0);
      goal.add(crossbar);
      const net = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.4, 1.8), mats.fencePanel);
      net.position.set(0, 1.2, -0.95);
      goal.add(net);
      root.add(goal);

      // School Concrete Perimeter Gate Pillars at Spawn Entrance
      for (const gx of [-8.5, 8.5]) {
        const gatePost = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.2, 1.4), mats.concrete);
        gatePost.position.set(gx, 1.6, 54);
        gatePost.castShadow = cast;
        root.add(gatePost);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.25, 1.7), mats.concreteDark);
        cap.position.set(gx, 3.3, 54);
        root.add(cap);
      }
    } else if (isDetention) {
      // Detention Yard Concrete Jersey Barriers & High Security Fence Line
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const barrier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.15, 0.85), mats.concreteDark);
        barrier.position.set(i * 6.5, 0.575, 44);
        barrier.castShadow = cast;
        root.add(barrier);
      }
    }

    // 2. Specialized Multi-Part Composite Landmark Buildings
    for (let i = 0; i < area.landmarks.length; i++) {
      const lm = area.landmarks[i];

      if (lm.type === 'skybridge') {
        const bridge = buildElevatedSkybridge(lm, mats, physics, isSoftwareGl);
        root.add(bridge);
        continue;
      }

      if (lm.type === 'overpass') {
        const overpass = buildShibuyaOverpass(lm, mats, physics, isSoftwareGl);
        root.add(overpass);
        continue;
      }

      let group: THREE.Group;
      if (lm.type === 'school_3f') {
        group = buildJapaneseSchool3F(lm, i, mats, isSoftwareGl);
        // External steel/concrete staircase up to main school roof (exact walkable step AABBs)
        if (i === 0) {
          const steps = 6;
          for (let s = 0; s < steps; s++) {
            const stepH = ((s + 1) / steps) * lm.h;
            const sx = lm.x + lm.w * 0.5 + 3.2;
            const sz = lm.z + lm.d * 0.5 - s * 2.6;
            const stepMesh = new THREE.Mesh(
              new THREE.BoxGeometry(5.5, stepH, 2.5),
              mats.concreteDark,
            );
            stepMesh.position.set(sx, stepH * 0.5, sz);
            stepMesh.castShadow = cast;
            stepMesh.receiveShadow = cast;
            root.add(stepMesh);
            // Stair outer metal handrail
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 2.5), mats.darkMetal);
            rail.position.set(sx + 2.65, stepH + 0.55, sz);
            root.add(rail);
            physics.addBox({
              id: `school_step_${s}`,
              x: sx,
              z: sz,
              width: 5.5,
              depth: 2.5,
              height: stepH,
            });
          }
        }
      } else if (lm.type === 'gym') {
        group = buildSchoolGym(lm, mats, isSoftwareGl);
      } else if (lm.type === 'detention_block' || lm.type === 'detention_wing') {
        group = buildDetentionBlock(lm, mats, isSoftwareGl);
      } else if (lm.type === 'watchtower') {
        const wt = buildWatchtower(lm, mats, isSoftwareGl);
        group = wt.group;
        const phase = i * 1.9;
        const baseYaw = lm.x < 0 ? -0.55 : 0.55;
        updaters.push((_dt, elapsed) => {
          wt.searchlightPivot.rotation.y = baseYaw + Math.sin(elapsed * 0.52 + phase) * 0.65;
        });
      } else if (lm.type === 'tower' || lm.type === 'mid_building') {
        group = buildShibuyaSkyscraper(lm, i, mats, isSoftwareGl);
      } else if (lm.type === 'ruin_tower') {
        group = buildShinjukuRuinTower(lm, i, mats, isSoftwareGl);
      } else if (lm.type === 'rubble_platform') {
        group = buildRubblePlatform(lm, i, mats, isSoftwareGl);
      } else {
        // Fallback composite building
        group = buildShibuyaSkyscraper(lm, i, mats, isSoftwareGl);
      }

      root.add(group);
      physics.addBox({
        id: `lm_${area.id}_${i}`,
        x: lm.x,
        z: lm.z,
        width: lm.w,
        depth: lm.d,
        height: lm.h,
      });
    }

    // 3. Multi-Tiered Perimeter Skyline + Distant Horizon Silhouette Ring (InstancedMesh)
    const ringCount = isShibuya || isShinjuku ? 64 : 42;
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const perimeterMat = isShinjuku ? mats.ruinFacade : mats.cityGlass;
    const instBuildings = new THREE.InstancedMesh(bGeo, perimeterMat, ringCount);
    const instCrowns = new THREE.InstancedMesh(bGeo, mats.concreteDark, ringCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const half = area.size * 0.45;

    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const dist = half * (0.78 + rand() * 0.34);
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;
      const bw = 12 + rand() * 14;
      const bd = 12 + rand() * 14;
      const bh = isShibuya || isShinjuku ? 18 + rand() * 44 : 10 + rand() * 18;

      // Keep spawn corridor clear
      if (Math.abs(bx) < 24 && bz > 32) {
        dummy.scale.set(0.01, 0.01, 0.01);
        dummy.position.set(0, -20, 0);
        dummy.updateMatrix();
        instBuildings.setMatrixAt(i, dummy.matrix);
        instCrowns.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const tiltZ = isShinjuku && rand() < 0.28 ? (rand() - 0.5) * 0.16 : 0;
      const rotY = isShinjuku ? (rand() - 0.5) * 0.22 : 0;

      dummy.position.set(bx, bh * 0.5, bz);
      dummy.rotation.set(0, rotY, tiltZ);
      dummy.scale.set(bw, bh, bd);
      dummy.updateMatrix();
      instBuildings.setMatrixAt(i, dummy.matrix);

      // Stepped architectural crown / rooftop penthouse on every skyline building so none look like bare cubes
      dummy.position.set(bx, bh + 1.8, bz);
      dummy.scale.set(bw * 0.58, 3.6, bd * 0.58);
      dummy.updateMatrix();
      instCrowns.setMatrixAt(i, dummy.matrix);

      const shade = 0.68 + rand() * 0.34;
      tint.setRGB(shade, shade * 1.02, shade * 1.1);
      instBuildings.setColorAt(i, tint);

      if (dist < half * 0.96) {
        physics.addBox({
          id: `city_inst_${i}`,
          x: bx,
          z: bz,
          width: bw,
          depth: bd,
          height: bh,
        });
      }
    }
    instBuildings.instanceMatrix.needsUpdate = true;
    instCrowns.instanceMatrix.needsUpdate = true;
    if (instBuildings.instanceColor) instBuildings.instanceColor.needsUpdate = true;
    instBuildings.computeBoundingSphere();
    instCrowns.computeBoundingSphere();
    root.add(instBuildings);
    root.add(instCrowns);

    // Distant horizon silhouette layers (dark skyline + mountains so the arena edge never ends in an empty void)
    if (isSchool || isDetention) {
      this.addMountainRidgeRing(root, area.size * 0.68, '#0b101d', area.seed, 0.9, 26);
      this.addMountainRidgeRing(root, area.size * 0.96, '#121b2d', area.seed + 53, 1.25, 28);
      this.addHorizonHazeRing(root, area.size * 0.88, 36, '#0d1526', 0.3);

      // Distant dark suburban/city skyline silhouettes beyond the perimeter
      const subSkyCount = 44;
      const subSkyMat = new THREE.MeshStandardMaterial({
        color: '#090e1a',
        roughness: 0.95,
        metalness: 0.04,
        envMapIntensity: 0.12,
      });
      const subSkyInst = new THREE.InstancedMesh(bGeo, subSkyMat, subSkyCount);
      for (let i = 0; i < subSkyCount; i++) {
        const ang = (i / subSkyCount) * Math.PI * 2 + (rand() - 0.5) * 0.06;
        const dist = area.size * 0.64 + rand() * 34;
        const fw = 12 + rand() * 18;
        const fh = 22 + rand() * 44;
        dummy.position.set(Math.cos(ang) * dist, fh * 0.5, Math.sin(ang) * dist);
        dummy.rotation.set(0, rand() * 0.35, 0);
        dummy.scale.set(fw, fh, fw * 0.85);
        dummy.updateMatrix();
        subSkyInst.setMatrixAt(i, dummy.matrix);
      }
      subSkyInst.instanceMatrix.needsUpdate = true;
      subSkyInst.computeBoundingSphere();
      root.add(subSkyInst);
    } else {
      // Multi-layered dark metropolitan skyscraper skyline with stepped crowns & aviation warning beacons
      const farCount = 58;
      const farMat = new THREE.MeshStandardMaterial({
        color: isShinjuku ? '#140d17' : '#0a101e',
        roughness: 0.94,
        metalness: 0.06,
        envMapIntensity: 0.15,
      });
      const farInst = new THREE.InstancedMesh(bGeo, farMat, farCount);
      const farCrownInst = new THREE.InstancedMesh(bGeo, farMat, farCount);
      const beaconPositions: THREE.Vector3[] = [];

      for (let i = 0; i < farCount; i++) {
        const ang = (i / farCount) * Math.PI * 2 + (rand() - 0.5) * 0.05;
        const dist = area.size * 0.68 + rand() * 46;
        const fw = 18 + rand() * 24;
        const fh = 46 + rand() * 72;
        const fx = Math.cos(ang) * dist;
        const fz = Math.sin(ang) * dist;
        const ry = rand() * 0.35;

        dummy.position.set(fx, fh * 0.5, fz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.set(fw, fh, fw * 0.85);
        dummy.updateMatrix();
        farInst.setMatrixAt(i, dummy.matrix);

        const crownH = 8 + rand() * 14;
        dummy.position.set(fx, fh + crownH * 0.5, fz);
        dummy.scale.set(fw * 0.62, crownH, fw * 0.56);
        dummy.updateMatrix();
        farCrownInst.setMatrixAt(i, dummy.matrix);

        if (i % 3 === 0) {
          beaconPositions.push(new THREE.Vector3(fx, fh + crownH + 0.8, fz));
        }
      }
      farInst.instanceMatrix.needsUpdate = true;
      farInst.computeBoundingSphere();
      farCrownInst.instanceMatrix.needsUpdate = true;
      farCrownInst.computeBoundingSphere();
      root.add(farInst, farCrownInst);

      // Outer mega-silhouette skyline melting into deep night fog
      const megaCount = 42;
      const megaMat = new THREE.MeshStandardMaterial({
        color: isShinjuku ? '#100a13' : '#070b16',
        roughness: 0.96,
        metalness: 0.04,
        envMapIntensity: 0.1,
      });
      const megaInst = new THREE.InstancedMesh(bGeo, megaMat, megaCount);
      for (let i = 0; i < megaCount; i++) {
        const ang = ((i + 0.5) / megaCount) * Math.PI * 2;
        const dist = area.size * 0.92 + rand() * 44;
        const mw = 24 + rand() * 32;
        const mh = 76 + rand() * 88;
        dummy.position.set(Math.cos(ang) * dist, mh * 0.5, Math.sin(ang) * dist);
        dummy.rotation.set(0, rand() * 0.3, 0);
        dummy.scale.set(mw, mh, mw * 0.8);
        dummy.updateMatrix();
        megaInst.setMatrixAt(i, dummy.matrix);
      }
      megaInst.instanceMatrix.needsUpdate = true;
      megaInst.computeBoundingSphere();
      root.add(megaInst);

      if (beaconPositions.length > 0) {
        const beaconInst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.65, 6, 6),
          mats.crimsonEmissive,
          beaconPositions.length,
        );
        for (let i = 0; i < beaconPositions.length; i++) {
          dummy.position.copy(beaconPositions[i]);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          beaconInst.setMatrixAt(i, dummy.matrix);
        }
        beaconInst.instanceMatrix.needsUpdate = true;
        beaconInst.computeBoundingSphere();
        root.add(beaconInst);
      }

      this.addHorizonHazeRing(
        root,
        area.size * 0.86,
        52,
        isShinjuku ? '#241218' : '#0b1224',
        0.34,
      );
    }

    // 4. Japanese Streetlamps with Soft Fresnel Volumetric Light Cones & Asphalt Light Pools
    const lampCount = 24;
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.18, 7.6, 8);
    const armGeo = new THREE.BoxGeometry(1.7, 0.14, 0.14);
    const headGeo = new THREE.BoxGeometry(0.85, 0.22, 0.42);
    const haloGeo = new THREE.ConeGeometry(3.15, 7.35, 14, 1, true);
    const haloMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(isShinjuku ? '#fca5a5' : '#93c5fd') },
        uOpacity: { value: isShinjuku ? 0.16 : 0.19 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 localPos = vec4(position, 1.0);
          vec3 localNorm = normal;
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
            localNorm = mat3(instanceMatrix) * localNorm;
          #endif
          vec4 mvPos = modelViewMatrix * localPos;
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * localNorm);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vec3 viewDir = normalize(vViewPos);
          float edgeFade = pow(abs(dot(normalize(vNormalView), viewDir)), 1.65);
          float vertFade = smoothstep(0.0, 0.88, vUv.y) * (1.0 - smoothstep(0.93, 1.0, vUv.y));
          float alpha = edgeFade * vertFade * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const poolGeo = new THREE.PlaneGeometry(8.8, 8.8);
    const poolMat = new THREE.MeshBasicMaterial({
      map: this.textures.lightPool,
      color: isShinjuku ? '#fca5a5' : '#93c5fd',
      transparent: true,
      opacity: isShinjuku ? 0.2 : 0.26,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    const instPoles = new THREE.InstancedMesh(poleGeo, mats.darkMetal, lampCount);
    const instArms = new THREE.InstancedMesh(armGeo, mats.darkMetal, lampCount);
    const instHeads = new THREE.InstancedMesh(
      headGeo,
      isShinjuku ? mats.crimsonEmissive : mats.coolWhiteEmissive,
      lampCount,
    );
    const instHalos = new THREE.InstancedMesh(haloGeo, haloMat, lampCount);
    const instPools = new THREE.InstancedMesh(poolGeo, poolMat, lampCount);

    for (let i = 0; i < lampCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const idx = Math.floor(i / 2);
      const lx = side * (isShibuya ? 22 : isShinjuku ? 20 : 16);
      const lz = 68 - idx * 12;
      const brokenTilt = isShinjuku && i % 3 === 0 ? side * 0.24 : 0;
      const headX = lx - side * 1.55 - Math.sin(brokenTilt) * 3.4;
      const headY = 7.45 - Math.abs(brokenTilt) * 1.6;

      dummy.position.set(lx, 3.8, lz);
      dummy.rotation.set(0, 0, brokenTilt);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      instPoles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx - side * 0.85, 7.55 - Math.abs(brokenTilt) * 1.4, lz);
      dummy.rotation.set(0, 0, brokenTilt);
      dummy.updateMatrix();
      instArms.setMatrixAt(i, dummy.matrix);

      dummy.position.set(headX, headY, lz);
      dummy.rotation.set(0, 0, brokenTilt);
      dummy.updateMatrix();
      instHeads.setMatrixAt(i, dummy.matrix);

      dummy.position.set(headX, headY * 0.5, lz);
      dummy.rotation.set(0, 0, brokenTilt * 0.35);
      dummy.scale.set(1, headY / 7.35, 1);
      dummy.updateMatrix();
      instHalos.setMatrixAt(i, dummy.matrix);

      dummy.position.set(headX, 0.045, lz);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      instPools.setMatrixAt(i, dummy.matrix);
    }
    for (const inst of [instPoles, instArms, instHeads, instHalos, instPools]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      root.add(inst);
    }

    // 5. Eye-level Japanese Urban Street Details (Shibuya / Shinjuku / Sugisawa roadside)
    const streetCfg = this.createStreetDetailsConfig(area.id);
    if (streetCfg) {
      root.add(buildJapaneseStreetDetails(streetCfg, mats, this.textures, isSoftwareGl));
    }
  }

  /**
   * Non-colliding roadside layout for Japanese street details tailored to each urban/school area
   * so none interfere with PhysicsAABB colliders, landmarks, spawn corridors, or battle arenas.
   */
  private createStreetDetailsConfig(areaId: string): StreetDetailsConfig | null {
    if (areaId === 'shibuya_night') {
      return {
        poleChains: [
          [
            { x: -26.5, z: 74, rotY: 0, hasTransformer: true },
            { x: -26.5, z: 58, rotY: 0 },
            { x: -26.5, z: 42, rotY: 0, hasTransformer: true },
          ],
          [
            { x: 26.5, z: 74, rotY: 0 },
            { x: 26.5, z: 58, rotY: 0, hasTransformer: true },
            { x: 26.5, z: 42, rotY: 0 },
          ],
          [
            { x: -26.5, z: -28, rotY: 0, hasTransformer: true },
            { x: -26.5, z: -44, rotY: 0 },
            { x: -26.5, z: -60, rotY: 0, hasTransformer: true },
          ],
          [
            { x: 26.5, z: -28, rotY: 0 },
            { x: 26.5, z: -44, rotY: 0, hasTransformer: true },
            { x: 26.5, z: -60, rotY: 0 },
          ],
        ],
        guardrails: [
          { x1: -23.8, z1: 40, x2: -23.8, z2: 74 },
          { x1: 23.8, z1: 40, x2: 23.8, z2: 74 },
          { x1: -23.8, z1: -56, x2: -23.8, z2: -26 },
          { x1: 23.8, z1: -56, x2: 23.8, z2: -26 },
        ],
        signals: [
          { x: -23.5, z: 58, rotY: 0, greenActive: true },
          { x: 23.5, z: 58, rotY: Math.PI, greenActive: false },
          { x: -23.5, z: -52, rotY: 0, greenActive: false },
          { x: 23.5, z: -52, rotY: Math.PI, greenActive: true },
        ],
        vendingMachines: [
          { x: -31.4, z: 24, rotY: Math.PI / 2, yOffset: 0.26, bodyTint: '#cbd5e1' },
          { x: 31.4, z: 22, rotY: -Math.PI / 2, yOffset: 0.26, bodyTint: '#94a3b8' },
          { x: -28.6, z: 46, rotY: Math.PI / 2, yOffset: 0.26, bodyTint: '#883232' },
          { x: 28.6, z: 44, rotY: -Math.PI / 2, yOffset: 0.26, bodyTint: '#cbd5e1' },
          { x: -32.2, z: -24, rotY: Math.PI / 2, yOffset: 0.26, bodyTint: '#283d59' },
          { x: 32.2, z: -24, rotY: -Math.PI / 2, yOffset: 0.26, bodyTint: '#cbd5e1' },
        ],
        verticalSigns: [
          { x: -33.0, z: 10, y: 4.8, rotY: Math.PI / 2, variant: 'A' },
          { x: -33.0, z: 22, y: 6.2, rotY: Math.PI / 2, variant: 'B' },
          { x: 33.0, z: 10, y: 5.2, rotY: -Math.PI / 2, variant: 'B' },
          { x: 33.0, z: 22, y: 4.4, rotY: -Math.PI / 2, variant: 'A' },
          { x: -33.2, z: -32, y: 5.8, rotY: Math.PI / 2, variant: 'A' },
          { x: -33.2, z: -44, y: 4.6, rotY: Math.PI / 2, variant: 'B' },
          { x: 34.0, z: -32, y: 5.5, rotY: -Math.PI / 2, variant: 'B' },
          { x: 34.0, z: -44, y: 6.4, rotY: -Math.PI / 2, variant: 'A' },
          { x: -27.5, z: 50, y: 4.2, rotY: Math.PI / 2, variant: 'A', withPole: true },
          { x: 27.5, z: -48, y: 4.2, rotY: -Math.PI / 2, variant: 'B', withPole: true },
        ],
      };
    }

    if (areaId === 'shinjuku_showdown') {
      return {
        isRuined: true,
        poleChains: [
          [
            { x: -25.5, z: 82, rotY: 0, tiltZ: -0.06, hasTransformer: true },
            { x: -25.5, z: 64, rotY: 0, tiltZ: 0.11 },
            { x: -25.5, z: 46, rotY: 0, tiltZ: -0.14, hasTransformer: true },
          ],
          [
            { x: 25.5, z: 82, rotY: 0, tiltZ: 0.08 },
            { x: 25.5, z: 64, rotY: 0, tiltZ: -0.09, hasTransformer: true },
            { x: 25.5, z: 46, rotY: 0, tiltZ: 0.12 },
            { x: 25.5, z: 26, rotY: 0, tiltZ: -0.16 },
          ],
          [
            { x: -32.0, z: -12, rotY: 0, tiltZ: 0.14, hasTransformer: true },
            { x: -32.0, z: -32, rotY: 0, tiltZ: -0.08 },
            { x: -32.0, z: -52, rotY: 0, tiltZ: 0.18 },
          ],
          [
            { x: 32.0, z: -12, rotY: 0, tiltZ: -0.1 },
            { x: 32.0, z: -32, rotY: 0, tiltZ: 0.15, hasTransformer: true },
            { x: 32.0, z: -52, rotY: 0, tiltZ: -0.12 },
          ],
        ],
        guardrails: [
          { x1: -23.6, z1: 42, x2: -23.6, z2: 84 },
          { x1: 23.6, z1: 40, x2: 23.6, z2: 84 },
          { x1: -23.6, z1: -26, x2: -23.6, z2: -4 },
          { x1: 23.6, z1: -32, x2: 23.6, z2: -10 },
        ],
        signals: [
          { x: -23.5, z: 56, rotY: 0, tiltZ: -0.12, greenActive: false },
          { x: 23.5, z: 56, rotY: Math.PI, tiltZ: 0.08, greenActive: false },
          { x: -23.5, z: -18, rotY: 0, tiltZ: 0.15, greenActive: false },
          { x: 23.5, z: -18, rotY: Math.PI, tiltZ: -0.11, greenActive: true },
        ],
        vendingMachines: [
          { x: -27.5, z: 66, rotY: Math.PI / 2, bodyTint: '#94a3b8' },
          { x: 27.5, z: 54, rotY: -Math.PI / 2, bodyTint: '#7f2d2d' },
          { x: 28.5, z: -14, rotY: -Math.PI / 2, bodyTint: '#64748b' },
          { x: -29.5, z: -24, rotY: Math.PI / 2, bodyTint: '#94a3b8' },
        ],
        verticalSigns: [
          { x: -37.8, z: -20, y: 5.4, rotY: Math.PI / 2, variant: 'A', tiltZ: 0.14 },
          { x: -37.8, z: -36, y: 6.2, rotY: Math.PI / 2, variant: 'B', tiltZ: -0.18 },
          { x: 37.8, z: -20, y: 5.0, rotY: -Math.PI / 2, variant: 'B', tiltZ: -0.12 },
          { x: 37.8, z: -36, y: 6.0, rotY: -Math.PI / 2, variant: 'A', tiltZ: 0.16 },
          { x: -27.2, z: 60, y: 4.2, rotY: Math.PI / 2, variant: 'A', tiltZ: 0.1, withPole: true },
          { x: 27.2, z: 48, y: 4.0, rotY: -Math.PI / 2, variant: 'B', tiltZ: -0.14, withPole: true },
        ],
      };
    }

    if (areaId === 'sugisawa_high') {
      return {
        poleChains: [
          // East-west roadside utility pole line in front of the school gate
          [
            { x: -46, z: 59.5, rotY: Math.PI / 2, hasTransformer: true },
            { x: -30, z: 59.5, rotY: Math.PI / 2 },
            { x: -14, z: 59.5, rotY: Math.PI / 2, hasTransformer: true },
            { x: 14, z: 59.5, rotY: Math.PI / 2 },
            { x: 30, z: 59.5, rotY: Math.PI / 2, hasTransformer: true },
            { x: 46, z: 59.5, rotY: Math.PI / 2 },
          ],
          // Opposite curb east-west utility line along south edge of commuter road
          [
            { x: -38, z: 73.5, rotY: Math.PI / 2 },
            { x: -16, z: 73.5, rotY: Math.PI / 2, hasTransformer: true },
            { x: 16, z: 73.5, rotY: Math.PI / 2 },
            { x: 38, z: 73.5, rotY: Math.PI / 2 },
          ],
        ],
        guardrails: [
          { x1: -46, z1: 56.8, x2: -11.5, z2: 56.8 },
          { x1: 11.5, z1: 56.8, x2: 46, z2: 56.8 },
          { x1: -46, z1: 71.2, x2: -14, z2: 71.2 },
          { x1: 14, z1: 71.2, x2: 46, z2: 71.2 },
        ],
        signals: [
          { x: -12.8, z: 59.0, rotY: 0, greenActive: true },
          { x: 12.8, z: 70.5, rotY: Math.PI, greenActive: false },
        ],
        vendingMachines: [
          { x: -11.8, z: 52.8, rotY: 0, bodyTint: '#cbd5e1' },
          { x: 11.8, z: 52.8, rotY: 0, bodyTint: '#883232' },
          { x: 31.2, z: 24.0, rotY: -Math.PI / 2, bodyTint: '#cbd5e1' },
        ],
        verticalSigns: [
          { x: -24, z: 72.8, y: 4.1, rotY: Math.PI, variant: 'A', withPole: true },
          { x: 24, z: 72.8, y: 4.1, rotY: Math.PI, variant: 'B', withPole: true },
          { x: -42, z: 72.8, y: 4.3, rotY: Math.PI, variant: 'B', withPole: true },
          { x: 42, z: 72.8, y: 4.3, rotY: Math.PI, variant: 'A', withPole: true },
        ],
      };
    }

    return null;
  }
}
