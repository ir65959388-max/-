import * as THREE from 'three';
import type { AreaSpec } from '../data';
import { PhysicsAABB } from './PhysicsAABB';
import type { ProceduralTextureSet } from './ProceduralTextures';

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

    // Sky & Fog
    scene.background = new THREE.Color(area.skyColor);
    scene.fog = new THREE.FogExp2(area.fogColor, area.fogDensity);

    // Gradient sky dome (twilight warmth for Hub, dark urban horizon for Night areas)
    const skyGeo = new THREE.SphereGeometry(Math.max(260, area.size * 1.4), 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(area.skyColor) },
        uHorizon: { value: new THREE.Color(area.horizonColor) },
        uIsTwilight: { value: area.isHub ? 1.0 : 0.0 },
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
        uniform float uIsTwilight;
        varying vec3 vWorld;
        void main() {
          float h = clamp(normalize(vWorld).y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(h, 0.58));
          if (uIsTwilight > 0.5) {
            float sunGlow = exp(-length(normalize(vWorld) - normalize(vec3(-0.45, 0.14, -0.85))) * 5.2);
            col += vec3(0.82, 0.36, 0.22) * sunGlow * 0.55;
          } else {
            // Subtle cool moonlight haze
            float moonGlow = exp(-length(normalize(vWorld) - normalize(vec3(0.4, 0.45, -0.7))) * 8.5);
            col += vec3(0.32, 0.44, 0.68) * moonGlow * 0.22;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    root.add(skyMesh);

    // Balanced 3-point outdoor lighting (warm/cool contrast)
    const hemiLight = new THREE.HemisphereLight(
      area.hemiSkyColor,
      area.hemiGroundColor,
      area.isHub ? 0.85 : 0.62,
    );
    hemiLight.position.set(0, 60, 0);
    root.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(area.keyLightColor, area.keyLightIntensity);
    keyLight.position.set(area.isHub ? -40 : 35, area.isHub ? 28 : 55, area.isHub ? -52 : 25);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      const d = area.isHub ? 55 : 85;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 190;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
    }
    root.add(keyLight);

    const rimLight = new THREE.DirectionalLight(area.isHub ? '#7c6ba6' : '#3b82f6', 0.35);
    rimLight.position.set(-30, 24, 45);
    root.add(rimLight);

    // Extended Ground Plane (extends beyond playable perimeter so no floating box void)
    const groundSize = area.size * 2.4;
    const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize);
    const groundMat = new THREE.MeshStandardMaterial({
      map: area.isHub ? this.textures.courtyardStone : this.textures.nightAsphalt,
      color: new THREE.Color(area.isHub ? '#c4b8bc' : '#94a3b8'),
      roughness: area.isHub ? 0.88 : 0.78,
      metalness: area.isHub ? 0.05 : 0.14,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = !isSoftwareGl;
    root.add(ground);

    if (area.isHub) {
      this.buildHubJujutsuHigh(area, root, physics, hubStations, isSoftwareGl);
    } else {
      this.buildNightMissionArea(area, root, physics, isSoftwareGl);
    }

    scene.add(root);
    return { root, hubStations, keyLight, hemiLight, skyMesh };
  }

  private buildHubJujutsuHigh(
    area: AreaSpec,
    root: THREE.Group,
    physics: PhysicsAABB,
    hubStations: HubStation[],
    isSoftwareGl: boolean,
  ): void {
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodPlank,
      color: '#b89f93',
      roughness: 0.78,
      metalness: 0.06,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: '#22262e',
      roughness: 0.55,
      metalness: 0.28,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#d6cfc7',
      roughness: 0.82,
      metalness: 0.04,
    });
    const vermilionMat = new THREE.MeshStandardMaterial({
      color: '#b92b27',
      roughness: 0.42,
      metalness: 0.18,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#181a20',
      roughness: 0.35,
      metalness: 0.78,
    });

    // Main Wooden School Pavilion & Wings (multi-part composite buildings with eaves)
    for (const lm of area.landmarks) {
      const bGroup = new THREE.Group();
      bGroup.position.set(lm.x, 0, lm.z);

      // Stone foundation plinth
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(lm.w + 1.2, 1.0, lm.d + 1.2),
        new THREE.MeshStandardMaterial({ color: '#444042', roughness: 0.9, metalness: 0.05 }),
      );
      plinth.position.y = 0.5;
      plinth.receiveShadow = !isSoftwareGl;
      bGroup.add(plinth);

      // Main timber wall
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(lm.w, lm.h - 2.2, lm.d),
        woodMat,
      );
      body.position.y = 1.0 + (lm.h - 2.2) * 0.5;
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = !isSoftwareGl;
      bGroup.add(body);

      // Shoji / white plaster upper band
      const plaster = new THREE.Mesh(
        new THREE.BoxGeometry(lm.w + 0.16, 1.2, lm.d + 0.16),
        trimMat,
      );
      plaster.position.y = lm.h - 2.0;
      bGroup.add(plaster);

      // Warm lit interior window strip
      const winMat = new THREE.MeshStandardMaterial({
        color: '#f5cfa0',
        emissive: '#d98a4e',
        emissiveIntensity: 0.65,
        roughness: 0.4,
      });
      const winStrip = new THREE.Mesh(new THREE.BoxGeometry(lm.w * 0.76, 1.6, lm.d + 0.2), winMat);
      winStrip.position.y = 3.6;
      bGroup.add(winStrip);

      // Pitched traditional tiled roof (2 tiers)
      const lowerEave = new THREE.Mesh(
        new THREE.BoxGeometry(lm.w + 3.4, 0.7, lm.d + 3.4),
        roofMat,
      );
      lowerEave.position.y = lm.h - 1.1;
      lowerEave.castShadow = !isSoftwareGl;
      bGroup.add(lowerEave);

      const upperRoof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(lm.w, lm.d) * 0.66, 3.2, 4),
        roofMat,
      );
      upperRoof.rotation.y = Math.PI / 4;
      upperRoof.scale.set(lm.w / Math.max(lm.w, lm.d), 1, lm.d / Math.max(lm.w, lm.d));
      upperRoof.position.y = lm.h + 0.8;
      upperRoof.castShadow = !isSoftwareGl;
      bGroup.add(upperRoof);

      root.add(bGroup);
      physics.addBox({
        id: `hub_${lm.label}`,
        x: lm.x,
        z: lm.z,
        width: lm.w,
        depth: lm.d,
        height: lm.h,
      });
    }

    // Grand Vermilion Torii Gate at Courtyard Entrance (8-part composite)
    const torii = new THREE.Group();
    torii.position.set(0, 0, 14);
    const pillarGeo = new THREE.CylinderGeometry(0.42, 0.5, 9.2, 12);
    const baseGeo = new THREE.CylinderGeometry(0.65, 0.72, 1.1, 12);
    for (const sx of [-4.2, 4.2]) {
      const pBase = new THREE.Mesh(baseGeo, darkMetalMat);
      pBase.position.set(sx, 0.55, 0);
      torii.add(pBase);
      const pillar = new THREE.Mesh(pillarGeo, vermilionMat);
      pillar.position.set(sx, 4.6, 0);
      pillar.castShadow = !isSoftwareGl;
      torii.add(pillar);
    }
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.62, 0.52), vermilionMat);
    nuki.position.y = 7.4;
    torii.add(nuki);
    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.75, 1.05), darkMetalMat);
    kasagi.position.y = 9.35;
    kasagi.castShadow = !isSoftwareGl;
    torii.add(kasagi);
    const kasagiLower = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.45, 0.78), vermilionMat);
    kasagiLower.position.y = 8.85;
    torii.add(kasagiLower);
    const gakuzuka = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.4, 0.35), darkMetalMat);
    gakuzuka.position.y = 8.15;
    torii.add(gakuzuka);
    root.add(torii);

    // Sacred Great Tree (御神木) with Shimenawa rope
    const tree = new THREE.Group();
    tree.position.set(-16, 0, -10);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.65, 9.5, 10),
      new THREE.MeshStandardMaterial({ color: '#3b2b23', roughness: 0.92 }),
    );
    trunk.position.y = 4.75;
    trunk.castShadow = !isSoftwareGl;
    tree.add(trunk);
    const rope = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.16, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#d6c192', roughness: 0.85 }),
    );
    rope.rotation.x = Math.PI / 2;
    rope.position.y = 2.6;
    tree.add(rope);
    const foliageMat = new THREE.MeshStandardMaterial({ color: '#243a2b', roughness: 0.85 });
    const canopyOffsets: [number, number, number, number][] = [
      [0, 10.6, 0, 4.4],
      [-2.8, 9.3, 1.4, 3.1],
      [2.6, 9.6, -1.6, 3.3],
      [0.4, 12.6, -0.5, 2.9],
    ];
    for (const [cx, cy, cz, cr] of canopyOffsets) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(cr, 1), foliageMat);
      crown.position.set(cx, cy, cz);
      crown.castShadow = !isSoftwareGl;
      tree.add(crown);
    }
    root.add(tree);
    physics.addBox({ id: 'sacred_tree', x: -16, z: -10, width: 3.0, depth: 3.0, height: 9.5 });

    // Mission Board (任務掲示板) — Right Courtyard
    const board = new THREE.Group();
    board.position.set(11, 0, -6);
    const bPostGeo = new THREE.BoxGeometry(0.24, 3.2, 0.24);
    for (const sx of [-1.7, 1.7]) {
      const post = new THREE.Mesh(bPostGeo, woodMat);
      post.position.set(sx, 1.6, 0);
      board.add(post);
    }
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(3.3, 1.9, 0.18),
      new THREE.MeshStandardMaterial({ color: '#2b2421', roughness: 0.8 }),
    );
    panel.position.y = 2.0;
    board.add(panel);
    const boardRoof = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.25, 1.1), roofMat);
    boardRoof.position.y = 3.2;
    board.add(boardRoof);
    const noticeMat = new THREE.MeshStandardMaterial({
      color: '#f2e8cf',
      emissive: '#f59e0b',
      emissiveIntensity: 0.25,
    });
    for (const nx of [-0.95, 0, 0.95]) {
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.85, 0.04), noticeMat);
      paper.position.set(nx, 2.0, 0.11);
      board.add(paper);
    }
    root.add(board);
    hubStations.push({
      id: 'mission_board',
      label: '任務掲示板（Mキーで任務受注）',
      position: new THREE.Vector3(11, 0, -6),
      radius: 4.5,
    });

    // Cursed Tool & Refinement Shrine (呪具庫＆強化の社) — Left-Front Courtyard
    const shrine = new THREE.Group();
    shrine.position.set(-11, 0, 4);
    const sBase = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.7, 3.2),
      new THREE.MeshStandardMaterial({ color: '#453e42', roughness: 0.88 }),
    );
    sBase.position.y = 0.35;
    shrine.add(sBase);
    const sBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 2.2), woodMat);
    sBody.position.y = 2.0;
    shrine.add(sBody);
    const sRoof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.6, 4), roofMat);
    sRoof.rotation.y = Math.PI / 4;
    sRoof.position.y = 4.0;
    shrine.add(sRoof);
    const lanternOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 1.1,
      }),
    );
    lanternOrb.position.set(0, 2.1, 1.25);
    shrine.add(lanternOrb);
    root.add(shrine);
    hubStations.push({
      id: 'tool_shrine',
      label: '呪具庫・洗練の社（Mキーでショップ＆編成）',
      position: new THREE.Vector3(-11, 0, 4),
      radius: 4.5,
    });

    // Stone Courtyard Pathway & Twilight Lanterns
    const pathMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 44),
      new THREE.MeshStandardMaterial({
        color: '#52494d',
        roughness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    pathMesh.rotation.x = -Math.PI / 2;
    pathMesh.position.set(0, 0.03, 5);
    root.add(pathMesh);

    // Surrounding mountain forest treeline ring (InstancedMesh) so outdoor perimeter feels natural
    const treeCount = 46;
    const crownGeo = new THREE.ConeGeometry(3.2, 10.5, 6);
    const crownMat = new THREE.MeshStandardMaterial({ color: '#1b2b22', roughness: 0.9 });
    const forestInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2;
      const dist = 46 + (i % 4) * 7;
      dummy.position.set(Math.cos(ang) * dist, 5.2, Math.sin(ang) * dist);
      const sc = 0.85 + (i % 5) * 0.14;
      dummy.scale.set(sc, sc * 1.15, sc);
      dummy.rotation.y = i * 1.1;
      dummy.updateMatrix();
      forestInst.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.38, 0.24, 0.12 + (i % 4) * 0.025);
      forestInst.setColorAt(i, color);
    }
    forestInst.instanceMatrix.needsUpdate = true;
    if (forestInst.instanceColor) forestInst.instanceColor.needsUpdate = true;
    forestInst.computeBoundingSphere();
    root.add(forestInst);

    // Warm Japanese lanterns along path
    const lanternPositions: [number, number][] = [
      [-5.2, 10],
      [5.2, 10],
      [-5.2, -2],
      [5.2, -2],
    ];
    for (const [lx, lz] of lanternPositions) {
      const lGroup = new THREE.Group();
      lGroup.position.set(lx, 0, lz);
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.26, 2.2, 6),
        new THREE.MeshStandardMaterial({ color: '#5c5558', roughness: 0.9 }),
      );
      post.position.y = 1.1;
      lGroup.add(post);
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.6, 0.5),
        new THREE.MeshStandardMaterial({
          color: '#fde68a',
          emissive: '#f59e0b',
          emissiveIntensity: 1.0,
        }),
      );
      lamp.position.y = 2.4;
      lGroup.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.4, 4), roofMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.y = 2.9;
      lGroup.add(cap);
      root.add(lGroup);
    }
  }

  private buildNightMissionArea(
    area: AreaSpec,
    root: THREE.Group,
    physics: PhysicsAABB,
    isSoftwareGl: boolean,
  ): void {
    const rand = seededRandom(area.seed);
    const isShibuya = area.id === 'shibuya_night';
    const isShinjuku = area.id === 'shinjuku_showdown';
    const isSchool = area.id === 'sugisawa_high';

    // Shibuya Scramble Crosswalk Center Decal
    if (isShibuya) {
      const cross = new THREE.Mesh(
        new THREE.PlaneGeometry(48, 48),
        new THREE.MeshStandardMaterial({
          map: this.textures.shibuyaCrosswalk,
          roughness: 0.72,
          metalness: 0.12,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      );
      cross.rotation.x = -Math.PI / 2;
      cross.position.set(0, 0.04, 0);
      root.add(cross);
    }

    const schoolMat = new THREE.MeshStandardMaterial({
      map: this.textures.schoolWall,
      color: '#aeb8c9',
      roughness: 0.8,
      metalness: 0.12,
    });
    const cityMat = new THREE.MeshStandardMaterial({
      map: this.textures.buildingFacade,
      color: isShinjuku ? '#9d95a6' : '#b2c2db',
      roughness: 0.56,
      metalness: 0.34,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#282d38',
      roughness: 0.88,
      metalness: 0.08,
    });
    const roofParapetMat = new THREE.MeshStandardMaterial({
      color: '#1b202b',
      roughness: 0.74,
      metalness: 0.25,
    });
    const accentTrimMat = new THREE.MeshStandardMaterial({
      color: isShinjuku ? '#7f1d1d' : '#1e3a5f',
      emissive: isShinjuku ? '#991b1b' : '#2563eb',
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.4,
    });

    // Landmark buildings (walkable rooftops + rooftop props + AABB registration)
    for (let i = 0; i < area.landmarks.length; i++) {
      const lm = area.landmarks[i];
      const mat = isSchool ? schoolMat : lm.type === 'rubble_platform' ? concreteMat : cityMat;

      const group = new THREE.Group();
      group.position.set(lm.x, 0, lm.z);

      const mainMesh = new THREE.Mesh(new THREE.BoxGeometry(lm.w, lm.h, lm.d), mat);
      mainMesh.position.y = lm.h * 0.5;
      mainMesh.castShadow = !isSoftwareGl;
      mainMesh.receiveShadow = !isSoftwareGl;
      group.add(mainMesh);

      // Rooftop ledge / parapet trim
      const ledge = new THREE.Mesh(
        new THREE.BoxGeometry(lm.w + 0.5, 0.55, lm.d + 0.5),
        roofParapetMat,
      );
      ledge.position.y = lm.h - 0.15;
      group.add(ledge);

      // Rooftop HVAC unit / antenna accent
      if (lm.h >= 10 && lm.type !== 'overpass' && lm.type !== 'skybridge') {
        const hvac = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(5, lm.w * 0.28), 2.2, Math.min(4, lm.d * 0.26)),
          concreteMat,
        );
        hvac.position.set(lm.w * 0.22, lm.h + 1.1, -lm.d * 0.18);
        group.add(hvac);

        if (lm.h >= 24) {
          const neonBand = new THREE.Mesh(
            new THREE.BoxGeometry(lm.w + 0.25, 0.65, lm.d + 0.25),
            accentTrimMat,
          );
          neonBand.position.y = lm.h * 0.72;
          group.add(neonBand);
        }
      }

      // School external staircase ramp steps up to roof
      if (isSchool && lm.type === 'school_3f' && i === 0) {
        const steps = 6;
        for (let s = 0; s < steps; s++) {
          const stepH = ((s + 1) / steps) * lm.h;
          const sx = lm.x + lm.w * 0.5 + 3.2;
          const sz = lm.z + lm.d * 0.5 - s * 2.6;
          const stepMesh = new THREE.Mesh(
            new THREE.BoxGeometry(5.5, stepH, 2.5),
            concreteMat,
          );
          stepMesh.position.set(sx, stepH * 0.5, sz);
          root.add(stepMesh);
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

    // Procedural perimeter skyline buildings via InstancedMesh (high FPS, zero draw-call bloat)
    const ringCount = isShibuya || isShinjuku ? 54 : 36;
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const instBuildings = new THREE.InstancedMesh(bGeo, cityMat, ringCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const half = area.size * 0.44;

    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const dist = half * (0.76 + rand() * 0.36);
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;
      const bw = 12 + rand() * 14;
      const bd = 12 + rand() * 14;
      const bh = isShibuya || isShinjuku ? 14 + rand() * 34 : 9 + rand() * 16;

      // Avoid overlapping center spawn lane
      if (Math.abs(bx) < 22 && bz > 30) {
        dummy.scale.set(0.01, 0.01, 0.01);
        dummy.position.set(0, -10, 0);
        dummy.updateMatrix();
        instBuildings.setMatrixAt(i, dummy.matrix);
        continue;
      }

      dummy.position.set(bx, bh * 0.5, bz);
      dummy.rotation.set(0, isShinjuku && rand() < 0.22 ? (rand() - 0.5) * 0.14 : 0, 0);
      dummy.scale.set(bw, bh, bd);
      dummy.updateMatrix();
      instBuildings.setMatrixAt(i, dummy.matrix);

      const shade = 0.72 + rand() * 0.32;
      tint.setRGB(shade, shade * 1.02, shade * 1.08);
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
    if (instBuildings.instanceColor) instBuildings.instanceColor.needsUpdate = true;
    instBuildings.computeBoundingSphere();
    root.add(instBuildings);

    // Cold Japanese night streetlamps (InstancedMesh poles + emissive lamp heads)
    const lampCount = 24;
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 7.2, 6);
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#2c3340',
      roughness: 0.45,
      metalness: 0.72,
    });
    const headGeo = new THREE.BoxGeometry(0.9, 0.24, 0.45);
    const headMat = new THREE.MeshStandardMaterial({
      color: isShinjuku ? '#fca5a5' : '#dbeafe',
      emissive: isShinjuku ? '#ef4444' : '#93c5fd',
      emissiveIntensity: 1.2,
    });
    const instPoles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
    const instHeads = new THREE.InstancedMesh(headGeo, headMat, lampCount);

    for (let i = 0; i < lampCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const idx = Math.floor(i / 2);
      const lx = side * (isShibuya ? 22 : 16);
      const lz = 68 - idx * 12;
      dummy.position.set(lx, 3.6, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      instPoles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx - side * 0.45, 7.1, lz);
      dummy.updateMatrix();
      instHeads.setMatrixAt(i, dummy.matrix);
    }
    instPoles.instanceMatrix.needsUpdate = true;
    instHeads.instanceMatrix.needsUpdate = true;
    instPoles.computeBoundingSphere();
    instHeads.computeBoundingSphere();
    root.add(instPoles);
    root.add(instHeads);
  }
}
