import * as THREE from 'three';
import type { DomainClashState, DomainTheme, EnemyDomainSpec, PlayerDomainSpec } from '../data';
import type { ProceduralTextureSet } from '../world/ProceduralTextures';
import type { AudioSynth } from '../core/AudioSynth';
import { removeAndDispose } from '../core/ResourceDisposal';
import {
  buildDomainClashRig,
  buildDomainVisualRig,
  type DomainClashRig,
  type DomainVisualRig,
} from './DomainVisuals';
import type { VfxSystem } from './VfxSystem';

export interface ActiveDomain {
  owner: 'player' | 'enemy';
  id: string;
  name: string;
  theme: DomainTheme;
  remaining: number;
  duration: number;
  clashPower: number;
  openBarrier: boolean;
  tickDamage: number;
  center: THREE.Vector3;
  casterEnemyId?: number;
}

export interface InitialClashCalc {
  playerPower: number;
  enemyPower: number;
  playerClashRate: number;
  enemyClashRate: number;
  initialProgress: number;
}

export function computeInitialClashState(
  playerSpec: Pick<PlayerDomainSpec, 'clashPower' | 'openBarrier'>,
  enemyDomain: Pick<ActiveDomain, 'clashPower' | 'openBarrier'>,
  refinementLv: number,
  inZone: boolean,
): InitialClashCalc {
  const playerPower =
    playerSpec.clashPower +
    refinementLv * 3.5 +
    (inZone ? 14 : 0) +
    (playerSpec.openBarrier ? 15 : 0);
  const enemyPower = enemyDomain.clashPower + (enemyDomain.openBarrier ? 12 : 0);
  const playerClashRate = 18 + (playerPower - enemyPower) * 0.25;
  const enemyClashRate = 18;
  const initialProgress = THREE.MathUtils.clamp(50 + (playerPower - enemyPower) * 0.35, 30, 70);
  return {
    playerPower,
    enemyPower,
    playerClashRate,
    enemyClashRate,
    initialProgress,
  };
}

export class DomainSystem {
  public activeDomain: ActiveDomain | null = null;
  public clash: DomainClashState | null = null;
  public simpleDomainActive = false;

  private scene: THREE.Scene;
  private textures: ProceduralTextureSet;
  private domainRig: DomainVisualRig | null = null;
  private clashRig: DomainClashRig | null = null;
  private simpleDomainMesh: THREE.Group;
  private originalBg: THREE.Color | null = null;
  private originalFogColor: THREE.Color | null = null;
  private originalFogDensity = 0.01;
  private pendingPlayerDomain: PlayerDomainSpec | null = null;
  private pendingPlayerCenter = new THREE.Vector3();
  private playerClashRate = 0;
  private enemyClashRate = 0;
  private sureHitTickTimer = 0;
  private expandElapsed = 0;
  private readonly expandDuration = 0.65;

  constructor(scene: THREE.Scene, textures: ProceduralTextureSet) {
    this.scene = scene;
    this.textures = textures;
    this.simpleDomainMesh = this.buildSimpleDomainRing();
    this.simpleDomainMesh.visible = false;
    this.scene.add(this.simpleDomainMesh);
  }

  private buildSimpleDomainRing(): THREE.Group {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.32, 32),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    outer.rotation.x = -Math.PI / 2;
    const inner = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 1.42, 6),
      new THREE.MeshBasicMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    inner.rotation.x = -Math.PI / 2;
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 32),
      new THREE.MeshBasicMaterial({
        color: '#0ea5e9',
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    fill.rotation.x = -Math.PI / 2;
    g.add(outer, inner, fill);
    g.position.y = 0.09;
    return g;
  }

  public captureBaseEnvironment(): void {
    this.originalBg =
      this.scene.background instanceof THREE.Color
        ? this.scene.background.clone()
        : new THREE.Color('#090d16');
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.originalFogColor = this.scene.fog.color.clone();
      this.originalFogDensity = this.scene.fog.density;
    } else {
      this.originalFogColor = new THREE.Color('#090d16');
      this.originalFogDensity = 0.01;
    }
  }

  public activateEnemyDomain(
    spec: EnemyDomainSpec,
    casterEnemyId: number,
    center: THREE.Vector3,
    audio: AudioSynth,
  ): void {
    this.clearVisuals();
    this.activeDomain = {
      owner: 'enemy',
      id: spec.id,
      name: spec.name,
      theme: spec.theme,
      remaining: spec.duration,
      duration: spec.duration,
      clashPower: spec.clashPower,
      openBarrier: spec.openBarrier,
      tickDamage: spec.tickDamage,
      center: center.clone(),
      casterEnemyId,
    };
    this.sureHitTickTimer = 0.8;
    this.applyDomainVisuals(spec.theme, center, spec.openBarrier);
    audio.playDomainExpand(true);
  }

  public activatePlayerDomain(
    spec: PlayerDomainSpec,
    center: THREE.Vector3,
    refinementLv: number,
    inZone: boolean,
    audio: AudioSynth,
  ): 'activated' | 'clash_started' {
    // If an enemy domain is already active -> 3-second Domain Clash!
    if (this.activeDomain && this.activeDomain.owner === 'enemy') {
      const calc = computeInitialClashState(spec, this.activeDomain, refinementLv, inZone);

      this.pendingPlayerDomain = spec;
      this.pendingPlayerCenter.copy(center);
      this.playerClashRate = calc.playerClashRate;
      this.enemyClashRate = calc.enemyClashRate;
      this.clash = {
        active: true,
        playerDomainName: spec.name,
        enemyDomainName: this.activeDomain.name,
        progress: calc.initialProgress,
        timeRemaining: 3.0,
        maxTime: 3.0,
      };
      this.clearClashRig();
      this.clashRig = buildDomainClashRig(center, '#38bdf8', '#ef4444');
      this.scene.add(this.clashRig.group);
      audio.playDomainExpand(false);
      return 'clash_started';
    }

    this.applyPlayerDomainDirectly(spec, center, audio);
    return 'activated';
  }

  private applyPlayerDomainDirectly(
    spec: PlayerDomainSpec,
    center: THREE.Vector3,
    audio: AudioSynth,
  ): void {
    this.clearVisuals();
    this.activeDomain = {
      owner: 'player',
      id: spec.id,
      name: spec.name,
      theme: spec.theme,
      remaining: spec.duration,
      duration: spec.duration,
      clashPower: spec.clashPower,
      openBarrier: spec.openBarrier,
      tickDamage: spec.id === 'malevolent_shrine' ? 145 : 75,
      center: center.clone(),
    };
    this.sureHitTickTimer = 0.35;
    this.applyDomainVisuals(spec.theme, center, spec.openBarrier);
    audio.playDomainExpand(false);
  }

  public pushClashInput(amount = 6.2): void {
    if (!this.clash || !this.clash.active) return;
    this.clash.progress = Math.min(100, this.clash.progress + amount);
  }

  public shatterEnemyDomain(
    pos: THREE.Vector3,
    audio: AudioSynth,
    vfx: VfxSystem,
  ): boolean {
    if (!this.activeDomain || this.activeDomain.owner !== 'enemy') return false;
    vfx.spawnSpatialCrack(pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 3.8, '#f5d061');
    vfx.spawnShockwave(pos, '#ffffff', 1.2, 24, 0.75, true);
    audio.playGlassShatter();
    this.clearDomain();
    return true;
  }

  public clearDomain(): void {
    this.activeDomain = null;
    this.clash = null;
    this.pendingPlayerDomain = null;
    this.clearVisuals();
    this.clearClashRig();
    if (this.originalBg) {
      this.scene.background = this.originalBg.clone();
    }
    if (this.scene.fog instanceof THREE.FogExp2 && this.originalFogColor) {
      this.scene.fog.color.copy(this.originalFogColor);
      this.scene.fog.density = this.originalFogDensity;
    }
  }

  private clearVisuals(): void {
    if (this.domainRig) {
      removeAndDispose(this.scene, this.domainRig.group);
      this.domainRig = null;
    }
  }

  private clearClashRig(): void {
    if (this.clashRig) {
      removeAndDispose(this.scene, this.clashRig.group);
      this.clashRig = null;
    }
  }

  private applyDomainVisuals(
    theme: DomainTheme,
    center: THREE.Vector3,
    openBarrier: boolean,
  ): void {
    this.expandElapsed = 0;
    const rig = buildDomainVisualRig(theme, center, openBarrier, this.textures);
    this.domainRig = rig;
    this.scene.background = new THREE.Color(rig.palette.bg);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(rig.palette.fog);
      this.scene.fog.density = rig.palette.density;
    }
    this.scene.add(rig.group);
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    audio: AudioSynth,
    vfx: VfxSystem,
    callbacks: {
      onClashWin: (domainName: string) => void;
      onClashLose: () => void;
      onPlayerDomainTick: (domain: ActiveDomain) => void;
      onEnemyDomainTick: (domain: ActiveDomain) => void;
      onDomainEnded: (wasPlayer: boolean) => void;
    },
  ): void {
    // Simple Domain ring follows player feet
    this.simpleDomainMesh.visible = this.simpleDomainActive;
    if (this.simpleDomainActive) {
      this.simpleDomainMesh.position.set(playerPos.x, playerPos.y + 0.09, playerPos.z);
      this.simpleDomainMesh.rotation.y = elapsed * 1.8;
    }

    // Animate domain expansion (0.65s unfold) and theme landmarks
    if (this.domainRig) {
      this.expandElapsed += dt;
      const expandProgress = Math.min(1, this.expandElapsed / this.expandDuration);
      this.domainRig.update(dt, elapsed, expandProgress);
    }

    // Domain Clash 3-second tug-of-war
    if (this.clash && this.clash.active) {
      this.clash.timeRemaining -= dt;
      // Enemy pushes back continuously
      this.clash.progress = THREE.MathUtils.clamp(
        this.clash.progress - this.enemyClashRate * dt + (this.playerClashRate - 18) * 0.4 * dt,
        0,
        100,
      );
      this.clashRig?.update(dt, elapsed, this.clash.progress, playerPos);

      if (this.clash.timeRemaining <= 0 || this.clash.progress >= 99 || this.clash.progress <= 1) {
        const won = this.clash.progress >= 50;
        const pending = this.pendingPlayerDomain;
        this.clash = null;
        this.pendingPlayerDomain = null;
        this.clearClashRig();

        if (won && pending) {
          audio.playGlassShatter();
          vfx.spawnShockwave(playerPos, '#38bdf8', 1, 28, 0.75, true);
          this.applyPlayerDomainDirectly(pending, this.pendingPlayerCenter, audio);
          callbacks.onClashWin(pending.name);
        } else {
          audio.playGlassShatter();
          callbacks.onClashLose();
        }
      }
      return;
    }

    // Active Domain timer & sure-hit ticks
    if (this.activeDomain) {
      this.activeDomain.remaining -= dt;
      this.sureHitTickTimer -= dt;
      if (this.sureHitTickTimer <= 0) {
        this.sureHitTickTimer = this.activeDomain.owner === 'player' ? 0.65 : 1.05;
        if (this.activeDomain.owner === 'player') {
          callbacks.onPlayerDomainTick(this.activeDomain);
        } else {
          callbacks.onEnemyDomainTick(this.activeDomain);
        }
      }

      if (this.activeDomain.remaining <= 0) {
        const wasPlayer = this.activeDomain.owner === 'player';
        this.clearDomain();
        callbacks.onDomainEnded(wasPlayer);
      }
    }
  }

  public dispose(): void {
    this.clearDomain();
    removeAndDispose(this.scene, this.simpleDomainMesh);
  }
}
