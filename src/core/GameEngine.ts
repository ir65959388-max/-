import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  getAreaById,
  getCharacterById,
  getEnemyById,
  getMissionById,
  type AreaSpec,
  type AssistHudState,
  type CharacterSpec,
  type CompassBlip,
  type CutinEvent,
  type EnemyScreenMarker,
  type FloatingDamageEvent,
  type GraphicsQuality,
  type HudSnapshot,
  type IrenaWeaponForm,
  type MissionResultState,
  type MissionSpec,
  type MissionWaveSpec,
  type SandboxState,
  type SaveData,
} from '../data';
import { AudioSynth } from './AudioSynth';
import { InputManager } from './InputManager';
import { SaveManager } from './SaveManager';
import { createProceduralTextures, type ProceduralTextureSet } from '../world/ProceduralTextures';
import { PhysicsAABB } from '../world/PhysicsAABB';
import {
  applyTimeOfDayToArea,
  AreaBuilder,
  type BuiltAreaResult,
  type HubStation,
} from '../world/AreaBuilder';
import { PostProcessPipeline } from '../world/PostProcessPipeline';
import { disposeObject3D, disposeTextureRecord } from './ResourceDisposal';
import { TobariSystem } from '../world/TobariSystem';
import { ZaneiSystem } from '../world/ZaneiSystem';
import { EnvironmentFx } from '../world/EnvironmentFx';
import { OpenWorldManager } from '../world/OpenWorldManager';
import { WorldTourManager } from '../world/WorldTourManager';
import { HaizoraWorldBridge } from '../world/HaizoraWorldBridge';
import { PlayerController } from '../entities/PlayerController';
import { ShikigamiManager } from '../entities/ShikigamiManager';
import { EnemyAIManager, type EnemyInstance } from '../entities/EnemyAI';
import { VfxSystem } from '../combat/VfxSystem';
import { DomainSystem } from '../combat/DomainSystem';
import { CombatSystem } from '../combat/CombatSystem';
import { AssistSystem, getAssistMeta } from '../combat/AssistSystem';
import { DpsTracker } from '../combat/DpsTracker';

export interface EngineListeners {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onSaveUpdate: (save: SaveData) => void;
  onFloatingDamage: (ev: FloatingDamageEvent) => void;
  onCutin: (ev: CutinEvent) => void;
  onToggleMenu: () => void;
  onToggleSandbox: () => void;
  onCloseOverlays: () => void;
}

const _projVec = new THREE.Vector3();
const _markerVec = new THREE.Vector3();
const _camForward = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private listeners: EngineListeners;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private postProcess: PostProcessPipeline;
  private clock = new THREE.Clock();

  private audio = new AudioSynth();
  private input = new InputManager();
  private saveManager = new SaveManager();
  private textures: ProceduralTextureSet;
  private physics = new PhysicsAABB();
  private areaBuilder: AreaBuilder;
  private tobari = new TobariSystem();
  private zanei = new ZaneiSystem();
  private environmentFx = new EnvironmentFx();
  private openWorld: OpenWorldManager;
  private worldTour: WorldTourManager;
  private haizoraWorld = new HaizoraWorldBridge();
  private vfx: VfxSystem;
  private domain: DomainSystem;
  private player: PlayerController;
  private shikigami: ShikigamiManager;
  private enemies: EnemyAIManager;
  private combat: CombatSystem;
  private assist = new AssistSystem();

  private currentAreaRoot: THREE.Group | null = null;
  private currentAreaUpdate: ((dt: number, elapsed: number) => void) | null = null;
  private currentBuiltArea: BuiltAreaResult | null = null;
  private currentArea: AreaSpec;
  private hubStations: HubStation[] = [];
  private activeMission: MissionSpec | null = null;
  private missionTimer = 0;
  private missionResult: MissionResultState | null = null;
  private mode: 'hub' | 'mission' = 'hub';

  private lockedEnemyId: number | null = null;
  private hudThrottle = 0;
  private tobariProgress = 0;
  private nextEventId = 1;
  private frameId = 0;
  private destroyed = false;
  private menuOpen = false;
  private elapsed = 0;
  private activeWaveIndex = 0;
  private readonly dpsTracker = new DpsTracker();
  private slowMoTimer = 0;
  private slowMoScale = 1.0;
  private damageFlashAlpha = 0;
  private parryBanner: { id: number; label: string; sublabel?: string; color: string } | null = null;
  private parryBannerTimer = 0;
  private envTexture: THREE.Texture | null = null;

  constructor(container: HTMLElement, listeners: EngineListeners) {
    this.container = container;
    this.listeners = listeners;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // Restrained IBL reflection (applied on High quality)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = null;
    this.scene.environmentIntensity = 0.22;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.15, 520);
    this.postProcess = new PostProcessPipeline(
      this.renderer,
      this.scene,
      this.camera,
      width,
      height,
      this.isSoftwareGl,
    );
    this.applyGraphicsSettings();

    this.textures = createProceduralTextures(this.renderer);
    this.areaBuilder = new AreaBuilder(this.textures);
    this.openWorld = new OpenWorldManager(this.scene);
    this.worldTour = new WorldTourManager(this.scene);
    this.vfx = new VfxSystem(this.scene, this.physics);
    this.domain = new DomainSystem(this.scene, this.textures);
    this.shikigami = new ShikigamiManager(this.scene);
    this.enemies = new EnemyAIManager(this.scene, this.textures.contactShadow, this.isSoftwareGl);
    this.hookDummyDamage();

    const saveData = this.saveManager.getData();
    this.audio.setVolume(saveData.sfxVolume);
    const charSpec = getCharacterById(saveData.selectedCharId);

    this.player = new PlayerController(
      this.scene,
      charSpec,
      this.textures.contactShadow,
      this.isSoftwareGl,
    );
    this.combat = new CombatSystem(
      charSpec,
      saveData.equippedToolId,
      saveData.equippedVowIds,
      this.saveManager.getRefinementLv(charSpec.id),
      saveData.gradeIndex,
    );

    this.currentArea = getAreaById('hub_jujutsu_high');
    this.loadHub();

    this.input.bind(this.renderer.domElement, () => {
      this.audio.unlock();
      this.emitHudSnapshot();
    });
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.listeners.onSaveUpdate(this.saveManager.getData());
    this.emitHudSnapshot();
    this.startLoop();
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postProcess.setSize(w, h);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private clearCurrentArea(): void {
    this.domain.clearDomain();
    this.tobari.clear(this.scene);
    this.zanei.clear(this.scene);
    this.environmentFx.clear(this.scene);
    this.vfx.clearAll();
    this.shikigami.clear();
    this.enemies.clear();
    this.assist.reset();
    this.openWorld.clear();
    this.worldTour.clear();
    this.haizoraWorld.unmount();
    if (this.camera.far !== 520) {
      this.camera.far = 520;
      this.camera.updateProjectionMatrix();
    }
    this.player.worldCruiseMultiplier = 1.0;
    this.activeWaveIndex = 0;
    this.dpsTracker.reset();
    this.lockedEnemyId = null;
    this.currentAreaUpdate = null;
    this.currentBuiltArea = null;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;
    this.damageFlashAlpha = 0;
    this.parryBanner = null;
    this.parryBannerTimer = 0;
    if (this.currentAreaRoot) {
      disposeObject3D(this.currentAreaRoot);
      this.scene.remove(this.currentAreaRoot);
      this.currentAreaRoot = null;
    }
  }

  public loadHub(): void {
    this.clearCurrentArea();
    this.mode = 'hub';
    this.activeMission = null;
    this.missionResult = null;
    this.missionTimer = 0;
    this.tobariProgress = 0;

    const hubArea = getAreaById('hub_jujutsu_high');
    this.currentArea = hubArea;
    const built = this.areaBuilder.build(hubArea, this.scene, this.physics, this.isSoftwareGl);
    this.currentBuiltArea = built;
    this.currentAreaRoot = built.root;
    this.currentAreaUpdate = built.update;
    this.hubStations = built.hubStations;
    if (this.combat.sandbox.timeOfDay) {
      applyTimeOfDayToArea(this.scene, built, this.combat.sandbox.timeOfDay);
    }
    this.domain.captureBaseEnvironment();
    this.postProcess.setAreaMood(true, false);
    this.environmentFx.setup(
      this.scene,
      hubArea.id,
      hubArea.size,
      this.saveManager.getData().graphicsQuality,
    );

    this.player.setSpawn(hubArea.spawnPoint);
    this.syncLoadoutToSystems(true);

    // Immortal Training Dummy in courtyard for testing combos, Black Flash, RCT, Skills, Domain / Chaos Mode
    this.enemies.spawn('training_dummy', [0, 0, -4]);
    this.emitHudSnapshot();
  }

  public startMission(missionId: string): void {
    this.audio.unlock();
    const mission = getMissionById(missionId);
    const area = getAreaById(mission.areaId);

    this.clearCurrentArea();
    this.mode = 'mission';
    this.activeMission = mission;
    this.missionResult = null;
    this.missionTimer = 0;
    this.tobariProgress = 0;
    this.currentArea = area;
    this.hubStations = [];

    const built = this.areaBuilder.build(area, this.scene, this.physics, this.isSoftwareGl);
    this.currentBuiltArea = built;
    this.currentAreaRoot = built.root;
    this.currentAreaUpdate = built.update;
    this.domain.captureBaseEnvironment();
    this.postProcess.setAreaMood(area.isHub, area.id === 'shinjuku_showdown');
    this.environmentFx.setup(
      this.scene,
      area.id,
      area.size,
      this.saveManager.getData().graphicsQuality,
    );

    this.player.setSpawn(area.spawnPoint);
    this.syncLoadoutToSystems(true);

    // Drop the black Tobari dome & build Zanei trail
    this.tobari.start(this.scene, area.size, area.fogDensity, area.tobariFogDensity);
    this.zanei.setup(this.scene, area.zaneiWaypoints);
    this.audio.playTobariDrop();

    // Spawn mission curses & Special Grade Boss
    const firstWave = mission.waves && mission.waves.length > 0 ? mission.waves[0] : null;
    if (firstWave) {
      this.spawnWave(firstWave);
    } else {
      for (const sp of mission.enemies) {
        this.enemies.spawn(sp.enemyId, sp.pos);
      }
      this.enemies.spawn(mission.boss.enemyId, mission.boss.pos);
    }

    this.setMenuOpen(false);
    this.combat.sandbox.enabled = false;
    this.emitCutin('闇より出でて闇より黒く', `帳降下 — ${area.name}`, '#a855f7');
    if (firstWave && mission.waves) {
      this.emitCutin(`WAVE 1 / ${mission.waves.length}`, firstWave.label, '#f5d061');
    }
    this.emitHudSnapshot();
  }

  private spawnWave(wave: MissionWaveSpec): void {
    for (const sp of wave.enemies) {
      this.enemies.spawn(sp.enemyId, sp.pos);
    }
    if (wave.boss) {
      this.enemies.spawn(wave.boss.enemyId, wave.boss.pos);
    }
  }

  /** Observe damage dealt to the immortal training dummy (its HP never changes) and feed the DPS tracker. */
  private hookDummyDamage(): void {
    const original = this.enemies.applyDamage.bind(this.enemies);
    this.enemies.applyDamage = (enemy, rawDamage, options, audio, vfx, onCutin) => {
      const res = original(enemy, rawDamage, options, audio, vfx, onCutin);
      if (enemy.spec.isDummy) {
        this.dpsTracker.recordHit(res.dealt, this.elapsed);
      }
      return res;
    };
  }

  public resetDummyDps(): void {
    this.dpsTracker.reset();
    this.audio.playUiClick();
    this.emitHudSnapshot();
  }

  public spawnBossRushPresetSandbox(): void {
    this.audio.unlock();
    this.combat.sandbox.enabled = true;
    const fwd = this.player.getForwardVector();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const offsets: { id: string; forward: number; side: number }[] = [
      { id: 'hanami', forward: 13, side: -10 },
      { id: 'jogo', forward: 16, side: 0 },
      { id: 'mahito', forward: 13, side: 10 },
    ];
    const groundY = Math.max(0, this.player.position.y);
    for (const o of offsets) {
      const spec = getEnemyById(o.id);
      const pos = this.player.position.clone().addScaledVector(fwd, o.forward).addScaledVector(right, o.side);
      const inst = this.enemies.spawn(o.id, [pos.x, groundY, pos.z]);
      this.vfx.spawnMagicSigil(inst.position.clone(), 4.8, spec.accentColor, 0.75, false);
    }
    this.audio.playSkillCast(0.72);
    this.emitCutin('フリーバトル召喚', '特級三連 — 花御・漏瑚・真人', '#ef4444');
    this.emitHudSnapshot();
  }

  public spawnVirtualCreationsMax(): void {
    if (this.currentArea.id !== 'void_arena') return;
    this.audio.unlock();
    this.vfx.virtualCreatedCount += 1e68;
    this.audio.playRctBurst();
    this.emitCutin(
      '虚無・創造極限',
      `透明創造物 +1無量大数（計${Math.round(this.vfx.virtualCreatedCount / 1e68)}無量大数）`,
      '#38bdf8',
    );
    this.emitHudSnapshot();
  }

  public loadFreeBattleArea(areaId: string): void {
    this.audio.unlock();
    const area = getAreaById(areaId);
    this.clearCurrentArea();
    this.mode = 'hub';
    this.activeMission = null;
    this.missionResult = null;
    this.missionTimer = 0;
    this.tobariProgress = 0;
    this.currentArea = area;
    this.combat.sandbox.enabled = true;

    const built = this.areaBuilder.build(area, this.scene, this.physics, this.isSoftwareGl);
    this.currentBuiltArea = built;
    this.currentAreaRoot = built.root;
    this.currentAreaUpdate = built.update;
    this.hubStations = area.isHub ? built.hubStations : [];
    if (this.combat.sandbox.timeOfDay) {
      applyTimeOfDayToArea(this.scene, built, this.combat.sandbox.timeOfDay);
    }
    this.domain.captureBaseEnvironment();
    this.postProcess.setAreaMood(area.isHub, area.id === 'shinjuku_showdown');
    this.environmentFx.setup(
      this.scene,
      area.id,
      area.size,
      this.saveManager.getData().graphicsQuality,
    );

    this.player.setSpawn(area.spawnPoint);
    this.syncLoadoutToSystems(true);
    this.combat.domainGauge = 100;

    if (area.id === 'tokyo_open_world') {
      this.openWorld.setup();
      this.enemies.spawn('training_dummy', [0, 0, 196]);
      this.audio.playUiClick();
      this.emitCutin('オープンワールド', '東京呪術圏 — 全域シームレス開放', '#f5d061');
    } else if (area.id === 'world_tour') {
      this.camera.far = 10000;
      this.camera.updateProjectionMatrix();
      this.player.worldCruiseMultiplier = 4.2;
      this.worldTour.setup((x, z) => this.haizoraWorld.groundAt(x, z));
      this.audio.playUiClick();
      this.emitCutin('いれーなの世界旅', '灰空の航路 — 世界を構築中...', '#38bdf8');
      void this.haizoraWorld.mount(this.scene, this.physics, this.isSoftwareGl).then(() => {
        if (!this.worldTour.active) return;
        this.worldTour.refreshHeights();
        const sy = this.haizoraWorld.groundAt(0, 0) + 14;
        this.player.setSpawn([0, sy, 0]);
        this.enemies.spawn('training_dummy', [14, this.haizoraWorld.groundAt(14, -10), -10]);
        this.emitCutin('灰空の航路 × いれーな', '8地域・全31POI・旧王都 開放！', '#38bdf8');
        this.emitHudSnapshot();
      });
    } else {
      // Place a training dummy ahead of spawn so players can test combos immediately
      const dummyPos: [number, number, number] = [
        area.spawnPoint[0],
        area.spawnPoint[1],
        area.spawnPoint[2] - 12,
      ];
      this.enemies.spawn('training_dummy', dummyPos);
      this.audio.playUiClick();
      this.emitCutin('フリーバトル舞台切替', area.name, '#f5d061');
    }
    this.emitHudSnapshot();
  }

  public launchOpenWorld(): void {
    this.loadFreeBattleArea('tokyo_open_world');
  }

  public launchWorldTour(): void {
    if (this.saveManager.getData().selectedCharId !== 'irena_oc') {
      this.selectCharacter('irena_oc');
    }
    this.loadFreeBattleArea('world_tour');
  }

  public fastTravelOpenWorld(pos: [number, number, number], label: string): void {
    if (!this.openWorld.active) return;
    this.player.setSpawn(pos);
    this.audio.playUiClick();
    this.emitCutin('ファストトラベル', label, '#38bdf8');
    this.emitHudSnapshot();
  }

  public fastTravelWorldTour(pos: [number, number, number], label: string): void {
    if (!this.worldTour.active) return;
    const gy = this.haizoraWorld.groundAt(pos[0], pos[2]) + 10;
    this.player.setSpawn([pos[0], Math.max(pos[1], gy), pos[2]]);
    this.audio.playUiClick();
    this.emitCutin('転移魔法', label, '#38bdf8');
    this.emitHudSnapshot();
  }

  private syncLoadoutToSystems(resetVitals: boolean): void {
    const save = this.saveManager.getData();
    const charSpec = getCharacterById(save.selectedCharId);
    this.player.setCharacter(charSpec);
    this.player.speedMultiplier = save.equippedRemnantIds.includes('remnant_toji') ? 1.15 : 1.0;
    this.combat.reconfigure(
      charSpec,
      save.equippedToolId,
      save.equippedVowIds,
      this.saveManager.getRefinementLv(charSpec.id),
      save.gradeIndex,
      resetVitals,
      save.equippedRemnantIds,
      save.limitBreakLv,
    );
    this.combat.allowHoldRapidSkill = this.currentArea.id === 'void_arena';
  }

  // ===== Public UI Control Actions =====
  public setMenuOpen(open: boolean): void {
    this.menuOpen = open;
    this.input.setMenuOpen(open);
    this.emitHudSnapshot();
  }

  public requestPointerLock(): void {
    this.audio.unlock();
    this.input.requestPointerLock();
  }

  public selectCharacter(charId: string): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.saveManager.selectCharacter(charId);
    this.syncLoadoutToSystems(true);
    this.listeners.onSaveUpdate(this.saveManager.getData());
    this.emitHudSnapshot();
  }

  public selectAssistCharacter(charId: string): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.saveManager.selectAssistCharacter(charId);
    this.assist.reset();
    this.listeners.onSaveUpdate(this.saveManager.getData());
    this.emitHudSnapshot();
  }

  public equipTool(toolId: string): void {
    this.audio.unlock();
    if (this.saveManager.equipTool(toolId)) {
      this.audio.playUiClick();
      this.syncLoadoutToSystems(false);
      this.listeners.onSaveUpdate(this.saveManager.getData());
      this.emitHudSnapshot();
    }
  }

  public buyTool(toolId: string): { ok: boolean; reason?: string } {
    this.audio.unlock();
    const res = this.saveManager.buyTool(toolId);
    if (res.ok) {
      this.audio.playRctBurst();
      this.syncLoadoutToSystems(false);
      this.listeners.onSaveUpdate(this.saveManager.getData());
      this.emitHudSnapshot();
    }
    return res;
  }

  public upgradeRefinement(charId: string): { ok: boolean; newLv?: number; reason?: string } {
    this.audio.unlock();
    const res = this.saveManager.upgradeRefinement(charId);
    if (res.ok) {
      this.audio.playRctBurst();
      this.syncLoadoutToSystems(false);
      this.listeners.onSaveUpdate(this.saveManager.getData());
      this.emitHudSnapshot();
    }
    return res;
  }

  public toggleVow(vowId: string): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.saveManager.toggleVow(vowId);
    this.syncLoadoutToSystems(false);
    this.listeners.onSaveUpdate(this.saveManager.getData());
    this.emitHudSnapshot();
  }

  public toggleRemnant(remnantId: string): { ok: boolean; reason?: string } {
    this.audio.unlock();
    const res = this.saveManager.toggleRemnant(remnantId);
    if (res.ok) {
      this.audio.playUiClick();
      this.syncLoadoutToSystems(false);
      this.listeners.onSaveUpdate(this.saveManager.getData());
      this.emitHudSnapshot();
    }
    return res;
  }

  public upgradeLimitBreak(): { ok: boolean; newLv?: number; reason?: string } {
    this.audio.unlock();
    const res = this.saveManager.upgradeLimitBreak();
    if (res.ok) {
      this.audio.playRctBurst();
      this.syncLoadoutToSystems(false);
      this.listeners.onSaveUpdate(this.saveManager.getData());
      this.emitHudSnapshot();
    }
    return res;
  }

  public isRemnantUnlocked(remnantId: string): boolean {
    return this.saveManager.isRemnantUnlocked(remnantId);
  }

  public getLimitBreakCost(): number {
    return this.saveManager.getLimitBreakCost();
  }

  public addTestCrystals(): void {
    this.audio.unlock();
    this.audio.playRctBurst();
    this.saveManager.addTestCrystals(1000);
    this.listeners.onSaveUpdate(this.saveManager.getData());
    this.emitHudSnapshot();
  }

  public setUnlockAllMissionsDebug(enabled: boolean): void {
    this.saveManager.setUnlockAllMissionsDebug(enabled);
    this.listeners.onSaveUpdate(this.saveManager.getData());
  }

  public setSfxVolume(vol: number): void {
    this.audio.setVolume(vol);
    this.saveManager.setSfxVolume(vol);
    this.listeners.onSaveUpdate(this.saveManager.getData());
  }

  private applyGraphicsSettings(): void {
    const save = this.saveManager.getData();
    const q = save.graphicsQuality;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    let pixelRatio = 1;
    let shadows = false;
    let enableIbl = false;
    if (q === 'low') {
      pixelRatio = 1;
      shadows = false;
      enableIbl = false;
    } else if (q === 'medium') {
      pixelRatio = 1;
      shadows = false;
      enableIbl = false;
    } else {
      pixelRatio = this.isSoftwareGl ? 1 : Math.min(dpr, 1.5);
      shadows = !this.isSoftwareGl;
      enableIbl = !this.isSoftwareGl;
    }
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.shadowMap.enabled = shadows;
    this.renderer.shadowMap.needsUpdate = true;
    this.scene.environment = enableIbl ? this.envTexture : null;
    this.handleResize();
    this.environmentFx.setQuality(this.scene, q);
    this.postProcess.setUserEnabled(save.postProcessEnabled);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.saveManager.setGraphicsQuality(quality);
    this.applyGraphicsSettings();
    this.listeners.onSaveUpdate(this.saveManager.getData());
    this.emitHudSnapshot();
  }

  public setPostProcessEnabled(enabled: boolean): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.saveManager.setPostProcessEnabled(enabled);
    this.applyGraphicsSettings();
    this.listeners.onSaveUpdate(this.saveManager.getData());
    this.emitHudSnapshot();
  }

  public resetSave(): void {
    this.saveManager.resetAll();
    this.applyGraphicsSettings();
    this.loadHub();
    this.listeners.onSaveUpdate(this.saveManager.getData());
  }

  public fillDomainGaugeHub(): void {
    this.combat.domainGauge = 100;
    this.combat.ce = this.combat.maxCe;
    this.combat.burnoutTimer = 0;
    this.audio.playUiClick();
    this.emitHudSnapshot();
  }

  public setIrenaWeaponForm(form: IrenaWeaponForm): void {
    this.audio.unlock();
    this.combat.switchIrenaWeaponForm(form, this.player, this.vfx, this.audio);
    this.emitHudSnapshot();
  }

  public setSandboxOption(patch: Partial<SandboxState>): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.combat.sandbox = {
      ...this.combat.sandbox,
      ...patch,
      enabled: true,
    };
    if (patch.infiniteCe) {
      this.combat.ce = this.combat.maxCe;
    }
    if (patch.godMode) {
      this.combat.hp = this.combat.maxHp;
    }
    if (patch.infiniteChaos) {
      this.combat.domainGauge = 100;
      this.combat.burnoutTimer = 0;
    }
    if (patch.timeOfDay && this.currentBuiltArea) {
      applyTimeOfDayToArea(this.scene, this.currentBuiltArea, patch.timeOfDay);
      this.domain.captureBaseEnvironment();
    }
    this.emitHudSnapshot();
  }

  public restorePlayerVitalsSandbox(): void {
    this.audio.unlock();
    this.combat.sandbox.enabled = true;
    this.combat.hp = this.combat.maxHp;
    this.combat.ce = this.combat.maxCe;
    this.combat.domainGauge = 100;
    this.combat.burnoutTimer = 0;
    this.audio.playRctBurst();
    this.vfx.spawnRctPositiveBurst(this.player.position);
    this.emitHudSnapshot();
  }

  public spawnSandboxEnemy(enemyId: string): void {
    this.audio.unlock();
    this.combat.sandbox.enabled = true;
    const spec = getEnemyById(enemyId);
    const fwd = this.player.getForwardVector();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const dist = spec.isBoss ? 11.5 : 8.5;
    const scatter = (Math.random() - 0.5) * 6.0;
    const spawnPos = this.player.position
      .clone()
      .addScaledVector(fwd, dist)
      .addScaledVector(right, scatter);
    const groundY = Math.max(0, this.player.position.y);
    const inst = this.enemies.spawn(enemyId, [spawnPos.x, groundY, spawnPos.z]);
    this.vfx.spawnMagicSigil(inst.position.clone(), spec.isBoss ? 4.8 : 2.6, spec.accentColor, 0.75, false);
    this.vfx.spawnSparkBurst(
      inst.position.clone().add(new THREE.Vector3(0, 1.4, 0)),
      18,
      spec.accentColor,
      '#ffffff',
      10,
      3.0,
      0.45,
    );
    this.audio.playSkillCast(spec.isBoss ? 0.72 : 1.1);
    if (spec.isBoss) {
      this.emitCutin('フリーバトル召喚', `${spec.name} 顕現`, spec.accentColor);
    }
    this.emitHudSnapshot();
  }

  public clearSandboxEnemies(): void {
    this.audio.unlock();
    this.enemies.clearNonDummyEnemies();
    if (this.domain.activeDomain?.owner === 'enemy') {
      this.domain.clearDomain();
    }
    this.lockedEnemyId = null;
    this.audio.playGlassShatter();
    this.emitHudSnapshot();
  }

  // ===== Internal Events & Loop =====
  private emitCutin(subtitle: string, title: string, accent: string): void {
    this.listeners.onCutin({
      id: this.nextEventId++,
      subtitle,
      title,
      accent,
    });
  }

  private emitFloatingDamage(
    worldPos: THREE.Vector3,
    value: number,
    color: string,
    label?: string,
    isCritical?: boolean,
  ): void {
    _projVec.copy(worldPos).project(this.camera);
    if (_projVec.z > 1) return;
    const x = (_projVec.x * 0.5 + 0.5) * 100;
    const y = (-_projVec.y * 0.5 + 0.5) * 100;
    if (x < 2 || x > 98 || y < 2 || y > 98) return;
    this.listeners.onFloatingDamage({
      id: this.nextEventId++,
      value,
      label,
      color,
      x,
      y,
      isCritical,
    });
  }

  private getLockedEnemy(): EnemyInstance | null {
    if (this.lockedEnemyId === null) return null;
    const found = this.enemies.enemies.find((e) => e.id === this.lockedEnemyId && e.alive);
    if (!found) {
      this.lockedEnemyId = null;
      return null;
    }
    return found;
  }

  private cycleLockOn(): void {
    const candidates = this.enemies
      .getAllTargets()
      .filter((e) => e.position.distanceTo(this.player.position) < 65)
      .sort(
        (a, b) =>
          a.position.distanceToSquared(this.player.position) -
          b.position.distanceToSquared(this.player.position),
      );
    if (candidates.length === 0) {
      this.lockedEnemyId = null;
      return;
    }
    if (this.lockedEnemyId === null) {
      this.lockedEnemyId = candidates[0].id;
    } else {
      const idx = candidates.findIndex((c) => c.id === this.lockedEnemyId);
      if (idx === -1 || idx === candidates.length - 1) {
        this.lockedEnemyId = null;
      } else {
        this.lockedEnemyId = candidates[idx + 1].id;
      }
    }
    this.audio.playUiClick();
  }

  private completeMission(victory: boolean): void {
    if (this.missionResult || !this.activeMission) return;

    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;

    const metrics = this.combat.metrics.getSnapshot();
    const evalRank = this.combat.metrics.evaluateRank(
      victory,
      this.missionTimer,
      this.combat.getMissionTimeLimit(),
    );

    if (victory) {
      if (this.combat.sandbox.enabled) {
        this.missionResult = {
          victory: true,
          missionTitle: `${this.activeMission.title}（フリーバトル）`,
          rewardCrystals: 0,
          rewardXp: 0,
          elapsedSec: this.missionTimer,
          rank: evalRank.rank,
          rankComment: evalRank.comment,
          metrics,
        };
        this.audio.playRctBurst();
        this.emitCutin('フリーバトル完了', this.activeMission.title, '#f5d061');
      } else {
        const mult = this.combat.getCrystalMultiplier();
        const crystals = Math.round(this.activeMission.rewardCrystals * mult);
        const xp = this.activeMission.rewardXp;
        const rec = this.saveManager.recordMissionVictory({
          missionId: this.activeMission.id,
          crystals,
          xp,
          dropToolId: this.activeMission.dropToolId,
          unlocksGradeIndex: this.activeMission.unlocksGradeIndex,
          rank: evalRank.rank,
          elapsedSec: this.missionTimer,
        });
        this.missionResult = {
          victory: true,
          missionTitle: this.activeMission.title,
          rewardCrystals: crystals,
          rewardXp: xp,
          droppedToolName: rec.droppedToolName,
          promotedGrade: rec.promotedGrade,
          elapsedSec: this.missionTimer,
          rank: evalRank.rank,
          rankComment: evalRank.comment,
          metrics,
        };
        this.audio.playRctBurst();
        this.emitCutin('任務完了・祓除成功', this.activeMission.title, '#22c55e');
        this.listeners.onSaveUpdate(this.saveManager.getData());
      }
    } else {
      this.missionResult = {
        victory: false,
        missionTitle: this.activeMission.title,
        rewardCrystals: 0,
        rewardXp: 0,
        elapsedSec: this.missionTimer,
        rank: evalRank.rank,
        rankComment: evalRank.comment,
        metrics,
      };
      this.emitCutin('任務失敗', '呪術高専へ緊急撤退', '#ef4444');
    }

    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
    this.emitHudSnapshot();
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.destroyed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } else {
        this.frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (this.destroyed) return;
      try {
        const rawDt = Math.min(0.05, this.clock.getDelta());
        this.stepSimulation(rawDt);
        this.postProcess.render();
      } catch (err) {
        console.error('[GameEngine] Frame error:', err);
      }

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private triggerSlowMo(scale: number, duration: number): void {
    const activeScale = this.slowMoTimer > 0 ? this.slowMoScale : 1.0;
    this.slowMoScale = Math.min(activeScale, scale);
    this.slowMoTimer = Math.max(this.slowMoTimer, duration);
  }

  private updatePostProcessFx(rawDt: number): void {
    const maxHp = Math.max(1, this.combat.maxHp);
    const lowHpRatio = Math.max(0, 1 - this.combat.hp / (maxHp * 0.35));
    const slowMoRatio =
      this.slowMoTimer > 0 ? Math.min(1, Math.max(0, (1 - this.slowMoScale) / 0.72)) : 0;
    this.postProcess.updateCombatFx(rawDt, {
      lowHpRatio,
      inZone: this.combat.zoneTimer > 0,
      chaosActive: this.combat.chaosTimer > 0,
      burnoutActive: this.combat.burnoutTimer > 0,
      slowMoRatio,
      domainTheme: this.domain.activeDomain?.theme ?? null,
      zaneiActive: this.input.isDown('KeyV'),
    });
  }

  private stepSimulation(rawDt: number): void {
    this.input.updateHoldTimers(rawDt);

    if (this.damageFlashAlpha > 0) {
      this.damageFlashAlpha = Math.max(0, this.damageFlashAlpha - rawDt * 2.6);
    }
    if (this.parryBannerTimer > 0) {
      this.parryBannerTimer = Math.max(0, this.parryBannerTimer - rawDt);
      if (this.parryBannerTimer === 0) {
        this.parryBanner = null;
      }
    }

    // M key toggles Hub Menu, B key toggles Free Battle Sandbox Drawer, Escape closes overlays
    if (this.input.wasPressed('KeyM') && this.mode === 'hub') {
      this.listeners.onToggleMenu();
    } else if (this.input.wasPressed('KeyB') && !this.missionResult) {
      this.listeners.onToggleSandbox();
    } else if (this.menuOpen && this.input.wasPressed('Escape')) {
      this.listeners.onCloseOverlays();
    }

    if (this.missionResult) {
      this.audio.setBgmMood('silent');
    } else if (!this.menuOpen) {
      const activeEnemies = this.enemies.getAllTargets();
      const hasBossPhase2 = activeEnemies.some(
        (e) => e.spec.isBoss && (e.phase2 || e.hp <= e.maxHp * 0.5),
      );
      const hasLiveFoe = activeEnemies.some((e) => !e.spec.isDummy);
      if (this.combat.chaosTimer > 0 || hasBossPhase2) {
        this.audio.setBgmMood('intense');
      } else if (this.mode === 'mission' || hasLiveFoe) {
        this.audio.setBgmMood('mission');
      } else {
        this.audio.setBgmMood('hub');
      }
    }

    if (!this.menuOpen && !this.missionResult) {
      // Hitstop freeze frame (Black Flash 90ms impact!)
      if (this.combat.hitstopTimer > 0) {
        this.combat.hitstopTimer = Math.max(0, this.combat.hitstopTimer - rawDt);
        this.updatePostProcessFx(rawDt);
        this.input.endFrame();
        return;
      }

      let timeScale = 1.0;
      if (this.slowMoTimer > 0) {
        this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
        timeScale = this.slowMoScale;
        if (this.slowMoTimer === 0) {
          this.slowMoScale = 1.0;
        }
      }
      const dt = rawDt * timeScale;

      this.elapsed += dt;
      this.currentAreaUpdate?.(dt, this.elapsed);

      if (this.mode === 'mission') {
        this.missionTimer += dt;
        const limit = this.combat.getMissionTimeLimit();
        if (limit !== null && this.missionTimer >= limit) {
          this.completeMission(false);
        }
      }

      if (this.input.wasPressed('Tab')) {
        this.cycleLockOn();
      }

      const lockedEnemy = this.getLockedEnemy();
      const lockedPos = lockedEnemy
        ? lockedEnemy.position.clone().add(new THREE.Vector3(0, 1.3 * lockedEnemy.spec.scale, 0))
        : null;

      // Update Player
      this.player.update(
        dt,
        this.elapsed,
        this.input,
        this.physics,
        this.audio,
        this.camera,
        lockedPos,
        (c) => this.combat.canSpendCe(c),
        (c) => this.combat.spendCe(c),
        Boolean(this.domain.clash?.active),
      );

      // Keep Irena's orbiting floating swords smoothly arrayed behind her shoulders
      this.vfx.updateOrbitObjects(dt, this.elapsed, this.player.position, this.player.yaw);

      // Update Tobari & Zanei
      this.tobariProgress = this.tobari.update(
        dt,
        this.elapsed,
        this.scene,
        Boolean(this.domain.activeDomain),
      );
      const zaneiActive = this.input.isDown('KeyV');
      const bossOrNearest = this.enemies.getBoss() ?? this.enemies.getAliveCombatEnemies()[0] ?? null;
      this.zanei.update(
        dt,
        this.elapsed,
        zaneiActive,
        this.player.position,
        bossOrNearest ? bossOrNearest.position : null,
      );
      this.environmentFx.update(dt, this.elapsed, this.player.position);

      const combatCbs = {
        onFloatingDamage: (pos: THREE.Vector3, val: number, col: string, label?: string, crit?: boolean) =>
          this.emitFloatingDamage(pos, val, col, label, crit),
        onCutin: (sub: string, title: string, accent: string) => this.emitCutin(sub, title, accent),
        onCombatEvent: (ev: {
          kind: 'black_flash' | 'parry' | 'dodge' | 'damage' | 'domain' | 'chaos';
          label?: string;
          sublabel?: string;
          color?: string;
        }) => {
          this.postProcess.triggerImpactFlash(ev.kind);
          if (ev.kind === 'dodge') {
            this.triggerSlowMo(0.32, 0.24);
          } else if (ev.kind === 'parry') {
            this.triggerSlowMo(0.24, 0.28);
          } else if (ev.kind === 'black_flash') {
            this.triggerSlowMo(0.28, 0.3);
          } else if (ev.kind === 'damage') {
            this.damageFlashAlpha = Math.max(this.damageFlashAlpha, 0.85);
          }
          if (ev.label && (ev.kind === 'dodge' || ev.kind === 'parry' || ev.kind === 'black_flash')) {
            this.parryBanner = {
              id: this.nextEventId++,
              label: ev.label,
              sublabel: ev.sublabel,
              color: ev.color ?? '#f8fafc',
            };
            this.parryBannerTimer = ev.kind === 'parry' ? 1.35 : 1.15;
          }
        },
        onPlayerDefeated: () => {
          if (this.mode === 'mission') {
            this.completeMission(false);
          } else {
            this.combat.hp = this.combat.maxHp;
          }
        },
      };

      // Update Combat & Skills
      this.combat.update(
        dt,
        this.missionTimer,
        this.mode === 'hub',
        this.input,
        this.player,
        this.enemies,
        this.shikigami,
        this.vfx,
        this.domain,
        this.audio,
        lockedEnemy,
        combatCbs,
      );

      // Update & Trigger Assist Partner (G key)
      this.assist.update(dt);
      if (this.input.wasPressed('KeyG')) {
        const assistSave = this.saveManager.getData();
        const assistId = assistSave.assistCharId;
        if (assistId && assistId !== assistSave.selectedCharId) {
          const refLv = assistSave.charRefinement[assistId] ?? 1;
          this.assist.trigger(assistId, refLv, {
            player: this.player,
            enemies: this.enemies,
            shikigami: this.shikigami,
            vfx: this.vfx,
            domain: this.domain,
            audio: this.audio,
            lockedEnemy,
            onFloatingDamage: (worldPos, value, color, label, isCritical) => {
              this.emitFloatingDamage(worldPos, value, color, label, isCritical);
            },
            onCutin: combatCbs.onCutin,
            onDomainGaugeGain: (amount) => {
              this.combat.domainGauge = Math.max(0, Math.min(100, this.combat.domainGauge + amount));
            },
            onPlayerHeal: (amount) => {
              this.combat.hp = Math.max(0, Math.min(this.combat.maxHp, this.combat.hp + amount));
            },
            onHitRecorded: (dealt) => {
              this.combat.metrics.recordDamageDealt(dealt);
              this.combat.registerHitChain();
            },
          });
        }
      }

      // Update Shikigami (Megumi)
      this.shikigami.update(
        dt,
        this.elapsed,
        this.enemies.getAllTargets().map((e) => ({
          id: e.id,
          position: e.position,
          alive: e.alive,
          isDummy: e.spec.isDummy,
        })),
        (targetId, dmg, hitPos, label, color) => {
          const target = this.enemies.enemies.find((e) => e.id === targetId && e.alive);
          if (!target) return;
          const res = this.enemies.applyDamage(target, dmg, {}, this.audio, this.vfx, combatCbs.onCutin);
          this.combat.metrics.recordDamageDealt(res.dealt);
          this.combat.registerHitChain();
          this.emitFloatingDamage(hitPos, res.dealt, color, label);
          this.vfx.spawnSlashArc(target.position, Math.random() * 6, color, 1.8);
        },
      );

      // Update Enemies & 6 Special Grade Bosses
      this.enemies.update(
        dt,
        this.elapsed,
        this.player.position,
        this.shikigami.getTauntPosition(),
        zaneiActive,
        this.combat.getEnemyAggroMultiplier(),
        this.physics,
        this.vfx,
        this.domain,
        this.audio,
        {
          onEnemyMeleeHit: (dmg, label, isSkill) => {
            this.combat.receivePlayerDamage(
              dmg,
              label,
              { isEnemySkill: isSkill },
              this.player,
              this.enemies,
              this.vfx,
              this.domain,
              this.audio,
              combatCbs,
            );
          },
          onCutin: combatCbs.onCutin,
        },
        this.combat.sandbox.freezeAi,
      );

      // Update Domain System & Sure-Hit Effects
      this.domain.update(dt, this.elapsed, this.player.position, this.audio, this.vfx, {
        onClashWin: (domainName) => {
          this.combat.metrics.recordDomainShattered();
          this.postProcess.triggerImpactFlash('domain');
          this.emitCutin('領域の押し合い勝利！', `${domainName} が敵領域を粉砕！`, '#38bdf8');
          const boss = this.enemies.getBoss();
          if (boss) boss.stunTimer = Math.max(boss.stunTimer, 4.0);
        },
        onClashLose: () => {
          this.combat.burnoutTimer = 6.5;
          this.emitCutin('押し合い敗北', '術式焼き切れ発生（Hキーで治癒可）', '#ef4444');
        },
        onPlayerDomainTick: (dom) => {
          if (dom.id === 'malevolent_shrine') {
            for (const e of this.enemies.getAllTargets()) {
              if (e.position.distanceTo(dom.center) < 62) {
                const res = this.enemies.applyDamage(
                  e,
                  dom.tickDamage * (1 + (this.saveManager.getRefinementLv('sukuna') - 1) * 0.12),
                  { ignoreDefense: true, breaksShell: true },
                  this.audio,
                  this.vfx,
                  combatCbs.onCutin,
                );
                this.combat.metrics.recordDamageDealt(res.dealt);
                this.vfx.spawnSlashArc(e.position, Math.random() * Math.PI * 2, '#dc2626', 2.4);
                this.emitFloatingDamage(
                  e.position.clone().add(new THREE.Vector3(0, 2.1, 0)),
                  res.dealt,
                  '#ef4444',
                  '伏魔御廚子',
                );
              }
            }
          } else if (dom.id === 'chimera_shadow_garden') {
            const target = this.enemies.getAllTargets()[0];
            if (target) {
              const offset = new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6);
              this.shikigami.spawnShadowClone(target.position.clone().add(offset), 135);
            }
          } else if (dom.id === 'unlimited_void') {
            for (const e of this.enemies.getAllTargets()) {
              e.stunTimer = Math.max(e.stunTimer, 1.5);
            }
          }
        },
        onEnemyDomainTick: (dom) => {
          let tickDmg = dom.tickDamage;
          // Mahito's Self-Embodiment of Perfection inflicts massive Idle Transfiguration if player stays close!
          if (dom.id === 'self_embodiment_perfection') {
            const boss = this.enemies.getBoss();
            if (boss && boss.position.distanceTo(this.player.position) < 12) {
              tickDmg *= 1.85;
            }
          }
          // Visual sure-hit cue per boss domain
          if (dom.theme === 'volcano') {
            this.vfx.spawnExplosion(this.player.position.clone(), '#ff5500', 2.6, 0.35);
          } else if (dom.theme === 'shrine') {
            this.vfx.spawnSlashArc(this.player.position, Math.random() * 6, '#dc2626', 2.4);
          } else if (dom.theme === 'flowers') {
            this.combat.flowerDebuffTimer = 1.2;
            this.vfx.spawnBeam(
              dom.center.clone().add(new THREE.Vector3(0, 8, 0)),
              this.player.position.clone().sub(dom.center.clone().add(new THREE.Vector3(0, 8, 0))).normalize(),
              32,
              0.7,
              '#ffffff',
              '#22c55e',
              0.3,
            );
          }
          this.combat.receivePlayerDamage(
            tickDmg,
            dom.name,
            { isDomain: true },
            this.player,
            this.enemies,
            this.vfx,
            this.domain,
            this.audio,
            combatCbs,
          );
        },
        onDomainEnded: (wasPlayer) => {
          if (wasPlayer) {
            this.combat.burnoutTimer = 5.5;
          }
        },
      });

      // Update VFX
      this.vfx.update(dt);

      // Update Open World encounters, crystal nodes, and Hyakki Yakou ambushes
      if (this.openWorld.active) {
        this.openWorld.update(dt, this.elapsed, this.player.position, this.enemies, this.vfx, this.audio, {
          onGrantReward: (crystals, xp, healPct) => {
            this.saveManager.addOpenWorldReward(crystals, xp);
            this.combat.hp = Math.min(
              this.combat.maxHp,
              this.combat.hp + Math.round(this.combat.maxHp * healPct),
            );
            this.listeners.onSaveUpdate(this.saveManager.getData());
          },
          onCutin: (subtitle, title, accent) => this.emitCutin(subtitle, title, accent),
          onFloatingText: (pos, color, label) => this.emitFloatingDamage(pos, 0, color, label, true),
        });
      }
      if (this.worldTour.active) {
        this.haizoraWorld.update(
          dt,
          this.elapsed,
          this.player.position,
          this.camera.position,
          this.player.flightActive,
        );
        this.worldTour.update(dt, this.elapsed, this.player.position, this.enemies, this.vfx, this.audio, {
          onAirBoost: () => this.player.triggerAirBoost(2.8, 13),
          onGrantReward: (crystals, xp, healPct, relicName) => {
            const unlocked = this.saveManager.unlockWorldTourRelicReward(
              crystals,
              xp,
              Boolean(relicName),
            );
            this.combat.hp = Math.min(
              this.combat.maxHp,
              this.combat.hp + Math.round(this.combat.maxHp * healPct),
            );
            this.listeners.onSaveUpdate(this.saveManager.getData());
            if (unlocked) {
              this.emitCutin('秘宝コレクション解放！', unlocked, '#fde047');
            }
          },
          onCutin: (subtitle, title, accent) => this.emitCutin(subtitle, title, accent),
          onFloatingText: (pos, color, label) => this.emitFloatingDamage(pos, 0, color, label, true),
        });
      }

      // Check Mission Victory (all combat enemies including boss defeated)
      if (this.mode === 'mission' && this.enemies.getAliveCombatEnemies().length === 0) {
        const mission = this.activeMission;
        if (mission && mission.waves && this.activeWaveIndex + 1 < mission.waves.length) {
          this.activeWaveIndex += 1;
          const wave = mission.waves[this.activeWaveIndex];
          this.combat.hp = Math.min(this.combat.maxHp, this.combat.hp + this.combat.maxHp * 0.25);
          this.combat.ce = Math.min(this.combat.maxCe, this.combat.ce + this.combat.maxCe * 0.4);
          this.spawnWave(wave);
          this.audio.playRctBurst();
          this.emitCutin(`WAVE ${this.activeWaveIndex + 1} / ${mission.waves.length}`, wave.label, '#f5d061');
        } else {
          this.completeMission(true);
        }
      }
      this.dpsTracker.update(this.elapsed);
    }

    this.updatePostProcessFx(rawDt);
    this.input.endFrame();

    // Throttled HUD snapshot push (~10fps to keep React lightweight)
    this.hudThrottle += rawDt;
    if (this.hudThrottle >= 0.1) {
      this.hudThrottle = 0;
      this.emitHudSnapshot();
    }
  }

  private emitHudSnapshot(): void {
    const save = this.saveManager.getData();
    const charSpec: CharacterSpec = getCharacterById(save.selectedCharId);
    const activeSkills = this.combat.getActiveSkills();
    const cds = this.combat.getSkillCooldowns();
    const keys = ['Q', 'E', 'R'];

    const boss = this.enemies.getBoss();
    const locked = this.getLockedEnemy();
    let lockedScreen = { x: 50, y: 50, visible: false };
    if (locked) {
      _projVec.copy(locked.position);
      _projVec.y += 1.5 * locked.spec.scale;
      _projVec.project(this.camera);
      if (_projVec.z < 1) {
        lockedScreen = {
          x: (_projVec.x * 0.5 + 0.5) * 100,
          y: (-_projVec.y * 0.5 + 0.5) * 100,
          visible: true,
        };
      }
    }

    this.camera.getWorldDirection(_camForward);
    let fx = _camForward.x;
    let fz = _camForward.z;
    const horizLen = Math.hypot(fx, fz);
    if (horizLen < 1e-4) {
      fx = 0;
      fz = -1;
    } else {
      fx /= horizLen;
      fz /= horizLen;
    }
    const rx = -fz;
    const rz = fx;
    const camYawDeg = ((THREE.MathUtils.radToDeg(Math.atan2(fx, -fz)) % 360) + 360) % 360;
    const bearingAngleDeg = (tx: number, tz: number): number => {
      const dx = tx - this.player.position.x;
      const dz = tz - this.player.position.z;
      const fwdDot = dx * fx + dz * fz;
      const rightDot = dx * rx + dz * rz;
      return THREE.MathUtils.radToDeg(Math.atan2(rightDot, fwdDot));
    };

    const combatEnemies = this.enemies.getAliveCombatEnemies();
    const markerCandidates = combatEnemies
      .filter((e) => !e.spec.isBoss && e.position.distanceToSquared(this.player.position) <= 48 * 48)
      .map((e) => ({ e, distSq: e.position.distanceToSquared(this.player.position) }))
      .sort((a, b) => a.distSq - b.distSq)
      .slice(0, 8);

    const enemyMarkers: EnemyScreenMarker[] = [];
    for (const { e, distSq } of markerCandidates) {
      _markerVec.copy(e.position);
      _markerVec.y += 2.15 * e.spec.scale;
      _markerVec.project(this.camera);
      if (_markerVec.z < 1) {
        const sx = (_markerVec.x * 0.5 + 0.5) * 100;
        const sy = (-_markerVec.y * 0.5 + 0.5) * 100;
        if (sx >= 4 && sx <= 96 && sy >= 4 && sy <= 96) {
          enemyMarkers.push({
            id: e.id,
            name: e.displayName,
            hp: Math.round(e.hp),
            maxHp: e.maxHp,
            x: sx,
            y: sy,
            stunned: e.stunTimer > 0,
            telegraphing: e.telegraphTimer > 0 || e.windupFlashTimer > 0,
            isLocked: locked?.id === e.id,
            distance: Math.round(Math.sqrt(distSq)),
          });
        }
      }
    }

    const zaneiActive = this.input.isDown('KeyV');
    const compassTargets: CompassBlip[] = [];
    if (boss) {
      compassTargets.push({
        id: `boss_${boss.id}`,
        kind: 'boss',
        label: boss.displayName,
        angleDeg: bearingAngleDeg(boss.position.x, boss.position.z),
        distance: Math.round(boss.position.distanceTo(this.player.position)),
      });
    }
    const nearestCompassEnemies = combatEnemies
      .filter((e) => !e.spec.isBoss)
      .map((e) => ({ e, distSq: e.position.distanceToSquared(this.player.position) }))
      .sort((a, b) => a.distSq - b.distSq)
      .slice(0, 6);
    for (const { e, distSq } of nearestCompassEnemies) {
      compassTargets.push({
        id: `enemy_${e.id}`,
        kind: 'enemy',
        label: e.displayName,
        angleDeg: bearingAngleDeg(e.position.x, e.position.z),
        distance: Math.round(Math.sqrt(distSq)),
      });
    }
    if (this.mode === 'hub') {
      for (let i = 0; i < this.hubStations.length; i++) {
        const st = this.hubStations[i];
        compassTargets.push({
          id: `hub_${i}`,
          kind: 'hub',
          label: st.label,
          angleDeg: bearingAngleDeg(st.position.x, st.position.z),
          distance: Math.round(st.position.distanceTo(this.player.position)),
        });
      }
    } else if (this.mode === 'mission' && zaneiActive) {
      const zTarget = boss ?? nearestCompassEnemies[0]?.e ?? null;
      if (zTarget) {
        compassTargets.push({
          id: `zanei_${zTarget.id}`,
          kind: 'zanei',
          label: '残穢',
          angleDeg: bearingAngleDeg(zTarget.position.x, zTarget.position.z),
          distance: Math.round(zTarget.position.distanceTo(this.player.position)),
        });
      }
    }
    if (this.openWorld.active) {
      for (const t of this.openWorld.getCompassTargets(this.player.position)) {
        compassTargets.push({
          id: `ow_${t.id}`,
          kind: t.kind === 'crystal' ? 'hub' : t.kind,
          label: t.label,
          angleDeg: bearingAngleDeg(t.x, t.z),
          distance: Math.round(Math.hypot(t.x - this.player.position.x, t.z - this.player.position.z)),
        });
      }
    }
    if (this.worldTour.active) {
      for (const t of this.worldTour.getCompassTargets(this.player.position)) {
        compassTargets.push({
          id: `wt_${t.id}`,
          kind: t.kind === 'crystal' ? 'hub' : t.kind,
          label: t.label,
          angleDeg: bearingAngleDeg(t.x, t.z),
          distance: Math.round(Math.hypot(t.x - this.player.position.x, t.z - this.player.position.z)),
        });
      }
    }

    let hubInteractHint: string | null = null;
    if (this.mode === 'hub') {
      for (const st of this.hubStations) {
        if (this.player.position.distanceTo(st.position) <= st.radius) {
          hubInteractHint = st.label;
          break;
        }
      }
    }

    const ultimateName = charSpec.domain
      ? charSpec.domain.name
      : charSpec.chaosMode
        ? charSpec.chaosMode.name
        : charSpec.awakening
          ? charSpec.awakening.name
          : '切り札';

    const snapshot: HudSnapshot = {
      mode: this.mode,
      areaId: this.currentArea.id,
      areaName: this.currentArea.name,
      areaSubtitle: this.currentArea.subtitle,
      charId: charSpec.id,
      charName: charSpec.name,
      charTitle: charSpec.title,
      charAccent: charSpec.accentColor,
      gradeName: this.saveManager.getGradeName(),
      crystals: save.crystals,
      refinementLv: this.saveManager.getRefinementLv(charSpec.id),
      hp: Math.round(this.combat.hp),
      maxHp: this.combat.maxHp,
      ce: Math.round(this.combat.ce),
      maxCe: this.combat.maxCe,
      domainGauge: Math.round(this.combat.domainGauge),
      zoneTimer: Number(this.combat.zoneTimer.toFixed(1)),
      burnoutTimer: Number(this.combat.burnoutTimer.toFixed(1)),
      awakeningTimer: Number(this.combat.awakeningTimer.toFixed(1)),
      awakeningName: charSpec.awakening?.name ?? '',
      chaosActive: this.combat.chaosTimer > 0,
      chaosTimer: Number(this.combat.chaosTimer.toFixed(1)),
      chaosMaxDuration: charSpec.chaosMode?.duration ?? 45,
      chaosTransforming: this.combat.chaosTransformTimer > 0,
      chaosTransformProgress:
        this.combat.chaosTransformTimer > 0
          ? Number(
              Math.min(
                1,
                Math.max(0, 1 - this.combat.chaosTransformTimer / this.combat.chaosTransformDuration),
              ).toFixed(2),
            )
          : 0,
      createdObjectsCount: this.vfx.getTotalCreatedCount(),
      orbitObjectsCount: this.vfx.getOrbitObjects().length,
      plantedObjectsCount: this.vfx.getPlantedObjects().length,
      destructionMass: this.combat.destructionMass,
      destructionMaxMass: this.combat.getDestructionMaxMass(),
      irenaDrainPerSec: Number(this.combat.getIrenaMaintenanceDrain(this.vfx.createdObjects.length).toFixed(1)),
      irenaWeaponForm: this.player.irenaWeaponForm,
      charGimmickBadge: this.combat.getCharGimmickBadge(),
      chainCount: this.combat.chainCount,
      flightActive: this.player.flightActive,
      simpleDomainActive: this.domain.simpleDomainActive,
      destroyParryActive: this.combat.destroyParryActiveTimer > 0,
      destroyParryCooldown: Number(this.combat.destroyParryCooldown.toFixed(1)),
      rctAvailable: this.combat.isRctUnlocked(),
      rctActive: this.combat.rctActive,
      rctDisabledByVow: this.combat.isRctDisabledByVow(),
      blackFlashReady: this.combat.getBlackFlashReady(),
      blackFlashWindowPct: Number(this.combat.getBlackFlashWindowPct().toFixed(2)),
      vowRevealAvailable: save.equippedVowIds.includes('reveal_hand') && !this.combat.vowRevealActive,
      vowRevealActive: this.combat.vowRevealActive,
      overtimeState: this.combat.getOvertimeState(this.missionTimer),
      equippedToolName: this.combat.getEquippedToolName(),
      activeVows: this.combat.getVowStatuses(this.missionTimer),
      skills: activeSkills.map((sk, idx) => {
        const isFreeResonance =
          save.selectedCharId === 'irena_oc' &&
          this.combat.chaosTimer <= 0 &&
          sk.id === 'destroy_resonance';
        const hasMass = !isFreeResonance || this.combat.destructionMass >= 2;
        const cdOk = isFreeResonance || cds[idx] <= 0;
        return {
          slot: sk.slot,
          key: keys[idx],
          name: sk.name,
          ceCost: this.combat.sandbox.infiniteCe || this.combat.isLastStandActive() ? 0 : sk.ceCost,
          cooldown: isFreeResonance ? 0 : Number(cds[idx].toFixed(1)),
          maxCooldown: isFreeResonance ? 0 : sk.cooldown,
          canCast:
            this.combat.chaosTransformTimer <= 0 &&
            this.combat.burnoutTimer <= 0 &&
            cdOk &&
            hasMass &&
            this.combat.canSpendCe(sk.ceCost),
        };
      }),
      assist: (() => {
        if (!save.assistCharId || save.assistCharId === save.selectedCharId) return null;
        const assistChar = getCharacterById(save.assistCharId);
        const meta = getAssistMeta(assistChar.id);
        const cd = this.assist.getCooldown();
        const assistState: AssistHudState = {
          charId: assistChar.id,
          name: assistChar.name,
          accent: assistChar.accentColor,
          skillName: meta.skillName,
          cooldown: Number(cd.toFixed(1)),
          maxCooldown: meta.maxCooldown,
          ready: cd <= 0,
        };
        return assistState;
      })(),
      ultimateName:
        this.combat.chaosTimer > 0 && this.combat.chaosTransformTimer <= 0
          ? '終焉ノ翼'
          : ultimateName,
      ultimateReady:
        this.combat.chaosTransformTimer <= 0 &&
        this.combat.burnoutTimer <= 0 &&
        (this.combat.chaosTimer > 0 || this.combat.domainGauge >= 100),
      boss: boss
        ? {
            name: boss.displayName,
            grade: boss.spec.grade,
            hp: Math.round(boss.hp),
            maxHp: boss.maxHp,
            shellIntact: boss.shellIntact,
            phase2: boss.phase2,
            domainActiveName:
              this.domain.activeDomain?.owner === 'enemy' ? this.domain.activeDomain.name : null,
            telegraphWarning: boss.telegraphWarning,
          }
        : null,
      activeDomainBanner: this.domain.activeDomain
        ? {
            owner: this.domain.activeDomain.owner,
            name: this.domain.activeDomain.name,
            remaining: Number(this.domain.activeDomain.remaining.toFixed(1)),
          }
        : null,
      clash: this.domain.clash ? { ...this.domain.clash } : null,
      missionTimer: Math.floor(this.missionTimer),
      missionTimeLimit: this.combat.getMissionTimeLimit(),
      remainingEnemies: combatEnemies.length,
      waveInfo:
        this.mode === 'mission' && this.activeMission?.waves && this.activeMission.waves.length > 0
          ? {
              current: this.activeWaveIndex + 1,
              total: this.activeMission.waves.length,
              label: this.activeMission.waves[this.activeWaveIndex]?.label ?? '',
            }
          : null,
      dummyDps: this.dpsTracker.getSnapshot(),
      lockedTargetName: locked ? locked.displayName : null,
      lockedTargetScreen: lockedScreen,
      enemyMarkers,
      compassTargets,
      parryBanner: this.parryBanner,
      damageFlashAlpha: Number(this.damageFlashAlpha.toFixed(2)),
      camYawDeg: Math.round(camYawDeg),
      postProcessActive: this.postProcess.isEnabled(),
      pointerLocked: this.input.pointerLocked,
      zaneiActive,
      tobariProgress: this.tobariProgress,
      hubInteractHint,
      missionResult: this.missionResult,
      sandbox: { ...this.combat.sandbox },
    };

    this.listeners.onHudUpdate(snapshot);
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.input.unbind();
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.clearCurrentArea();
    this.audio.dispose();
    this.player.dispose();
    this.vfx.dispose();
    this.domain.dispose();
    this.enemies.clear();
    this.shikigami.clear();
    disposeTextureRecord(this.textures as unknown as Record<string, THREE.Texture>);
    this.postProcess.dispose();
    if (this.envTexture) {
      this.envTexture.dispose();
      this.envTexture = null;
    }
    this.scene.environment = null;
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
