import * as THREE from 'three';
import { PhysicsAABB } from './PhysicsAABB';

interface HaizoraPoi {
  id: string;
  name: string;
  region: string;
  x: number;
  z: number;
  h?: number;
}

interface HaizoraRegion {
  id: string;
  name: string;
  sub: string;
  cx: number;
  cz: number;
}

interface HaizoraOldCapital {
  ensureMesh: () => void;
  update: (x: number, z: number) => void;
  isInside: (x: number, z: number) => boolean;
  surfaceYAt: (x: number, z: number, maxY?: number) => number;
}

interface HaizoraGfx {
  scene: THREE.Scene;
  sky?: THREE.Mesh;
  skyU?: {
    sunDir?: { value: THREE.Vector3 };
  };
  init: (opts: { headless?: boolean; aspect?: number }) => void;
  setQuality?: (q: string) => void;
  updateChunks: (
    fx: number,
    fz: number,
    sx: number,
    sz: number,
    budgetMs: number,
    flying: boolean,
  ) => void;
  updateEnvironment: (
    env: {
      hour: number;
      fogMul: number;
      dark: number;
      tint: number[] | null;
      tintK: number;
      regionFog: [number, number, number];
      waterCol: [number, number, number];
      viewDist: number;
      alt: number;
      haze: number;
    },
    camPos: THREE.Vector3,
  ) => { dayK: number; sun: number } | undefined;
  updateClouds: (camPos: THREE.Vector3, t: number) => void;
  updateParticles?: (
    dt: number,
    cam: THREE.Vector3,
    type: string | null,
    strength: number,
    windDir: number,
  ) => void;
  updateScenery?: (
    dt: number,
    camPos: THREE.Vector3,
    regionId: string,
    weatherId: string,
    sunY: number,
    groundY: number,
  ) => void;
}

export interface HaizoraSkyApi {
  POIS: HaizoraPoi[];
  REGIONS: HaizoraRegion[];
  groundAt: (x: number, z: number) => number;
  regionAt: (x: number, z: number) => HaizoraRegion;
  oldCapital?: HaizoraOldCapital;
  gfx: HaizoraGfx;
  state?: {
    hour: number;
    player: { x: number; y: number; z: number; yaw: number; pitch: number; mode: string; light: boolean };
  };
}

interface HaizoraWindow {
  THREE?: typeof THREE;
  SKY?: HaizoraSkyApi;
}

/** 世界全体の縮尺（ゲーム座標 = Haizora座標 × この値） */
export const WORLD_TOUR_SCALE = 0.7;

let loadPromise: Promise<HaizoraSkyApi> | null = null;

function ensureHaizoraLoaded(): Promise<HaizoraSkyApi> {
  const win = window as unknown as HaizoraWindow;
  if (win.SKY) return Promise.resolve(win.SKY);
  if (loadPromise) return loadPromise;

  win.THREE = THREE;
  loadPromise = new Promise<HaizoraSkyApi>((resolve, reject) => {
    const script = document.createElement('script');
    const base = import.meta.env.BASE_URL || '/';
    script.src = `${base.endsWith('/') ? base : `${base}/`}haizora_world_only.js`;
    script.async = true;
    script.onload = () => {
      if (win.SKY) {
        resolve(win.SKY);
      } else {
        reject(new Error('SKY global not initialized by haizora_world_only.js'));
      }
    };
    script.onerror = () => reject(new Error('Failed to load haizora_world_only.js'));
    document.head.appendChild(script);
  });
  return loadPromise;
}

export class HaizoraWorldBridge {
  public active = false;
  private sky: HaizoraSkyApi | null = null;
  private mainScene: THREE.Scene | null = null;
  private localPlayer = new THREE.Vector3();
  private localCam = new THREE.Vector3();
  private initialized = false;
  private mounted = false;
  private savedFog: THREE.Scene['fog'] = null;
  private savedBg: THREE.Color | THREE.Texture | null = null;

  public async mount(
    mainScene: THREE.Scene,
    physics: PhysicsAABB,
    isSoftwareGl: boolean,
  ): Promise<void> {
    this.mainScene = mainScene;
    this.active = true;
    const sky = await ensureHaizoraLoaded();
    if (!this.active) return; // unmounted while loading

    this.sky = sky;
    if (!this.initialized) {
      sky.gfx.init({ headless: true, aspect: 16 / 9 });
      if (sky.gfx.setQuality) {
        sky.gfx.setQuality(isSoftwareGl ? 'low' : 'mid');
      }
      // Pre-warm center chunks around origin so starting plateau renders immediately
      for (let i = 0; i < 4; i++) {
        sky.gfx.updateChunks(0, 0, 0, 0, 12, false);
      }
      this.initialized = true;
    }

    this.savedFog = mainScene.fog;
    this.savedBg = mainScene.background;

    if (!this.mounted) {
      sky.gfx.scene.scale.setScalar(WORLD_TOUR_SCALE);
      mainScene.add(sky.gfx.scene);
      this.mounted = true;
    }

    physics.setTerrainHeightFn((x, z) => this.groundAt(x, z));
  }

  public groundAt(x: number, z: number, playerY = 0): number {
    if (!this.sky) return 0;
    const k = WORLD_TOUR_SCALE;
    const lx = x / k;
    const lz = z / k;
    let h = this.sky.groundAt(lx, lz);
    if (this.sky.oldCapital && this.sky.oldCapital.isInside(lx, lz)) {
      const capY = this.sky.oldCapital.surfaceYAt(lx, lz, Math.max(playerY / k + 2, 120));
      if (capY > h) h = capY;
    }
    return h * k;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    camPos: THREE.Vector3,
    isFlying: boolean,
  ): void {
    if (!this.active || !this.sky || !this.mainScene) return;
    const sky = this.sky;
    const inv = 1 / WORLD_TOUR_SCALE;
    this.localPlayer.copy(playerPos).multiplyScalar(inv);
    this.localCam.copy(camPos).multiplyScalar(inv);
    playerPos = this.localPlayer;
    camPos = this.localCam;

    if (sky.state) {
      // Gentle time-of-day progression starting at crisp morning (10:00)
      sky.state.hour = (10.0 + elapsed * 0.015) % 24;
      sky.state.player.x = playerPos.x;
      sky.state.player.y = playerPos.y;
      sky.state.player.z = playerPos.z;
    }

    sky.gfx.updateChunks(playerPos.x, playerPos.z, playerPos.x, playerPos.z, 5, isFlying);
    if (sky.oldCapital) {
      sky.oldCapital.update(playerPos.x, playerPos.z);
    }

    const hour = sky.state ? sky.state.hour : 10.0;
    sky.gfx.updateEnvironment(
      {
        hour,
        fogMul: 1.0,
        dark: 0,
        tint: null,
        tintK: 0,
        regionFog: [0.6, 0.56, 0.52],
        waterCol: [0.18, 0.34, 0.42],
        viewDist: 950,
        alt: camPos.y,
        haze: 0,
      },
      camPos,
    );
    sky.gfx.updateClouds(camPos, elapsed);
    if (sky.gfx.updateParticles) {
      sky.gfx.updateParticles(dt, camPos, null, 0, 0.2);
    }
    if (sky.gfx.updateScenery) {
      const reg = sky.regionAt(camPos.x, camPos.z);
      const sunY = sky.gfx.skyU?.sunDir?.value.y ?? 0.65;
      sky.gfx.updateScenery(dt, camPos, reg.id, 'clear', sunY, this.groundAt(camPos.x, camPos.z));
    }
    if (sky.gfx.sky) {
      sky.gfx.sky.position.copy(camPos);
    }

    // Mirror Haizora's atmospheric fog onto main scene; sky dome renders background
    this.mainScene.fog = sky.gfx.scene.fog;
    this.mainScene.background = null;
  }

  public unmount(): void {
    this.active = false;
    if (this.mainScene && this.sky && this.mounted) {
      this.mainScene.remove(this.sky.gfx.scene);
      this.mainScene.fog = this.savedFog;
      this.mainScene.background = this.savedBg;
      this.mounted = false;
    }
    this.mainScene = null;
  }
}
