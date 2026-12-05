import * as THREE from 'three';
import type { DomainClashState, DomainTheme, EnemyDomainSpec, PlayerDomainSpec } from '../data';
import type { ProceduralTextureSet } from '../world/ProceduralTextures';
import type { AudioSynth } from '../core/AudioSynth';
import { removeAndDispose } from '../core/ResourceDisposal';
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

export class DomainSystem {
  public activeDomain: ActiveDomain | null = null;
  public clash: DomainClashState | null = null;
  public simpleDomainActive = false;

  private scene: THREE.Scene;
  private textures: ProceduralTextureSet;
  private domainGroup: THREE.Group | null = null;
  private simpleDomainMesh: THREE.Group;
  private originalBg: THREE.Color | null = null;
  private originalFogColor: THREE.Color | null = null;
  private originalFogDensity = 0.01;
  private pendingPlayerDomain: PlayerDomainSpec | null = null;
  private pendingPlayerCenter = new THREE.Vector3();
  private playerClashRate = 0;
  private enemyClashRate = 0;
  private sureHitTickTimer = 0;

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
    this.applyDomainVisuals(spec.theme, center);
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
      const playerPower =
        spec.clashPower +
        refinementLv * 3.5 +
        (inZone ? 14 : 0) +
        (spec.openBarrier ? 15 : 0);
      const enemyPower =
        this.activeDomain.clashPower + (this.activeDomain.openBarrier ? 12 : 0);

      this.pendingPlayerDomain = spec;
      this.pendingPlayerCenter.copy(center);
      this.playerClashRate = 18 + (playerPower - enemyPower) * 0.25;
      this.enemyClashRate = 18;
      this.clash = {
        active: true,
        playerDomainName: spec.name,
        enemyDomainName: this.activeDomain.name,
        progress: THREE.MathUtils.clamp(50 + (playerPower - enemyPower) * 0.35, 30, 70),
        timeRemaining: 3.0,
        maxTime: 3.0,
      };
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
    this.applyDomainVisuals(spec.theme, center);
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
    if (this.originalBg) {
      this.scene.background = this.originalBg.clone();
    }
    if (this.scene.fog instanceof THREE.FogExp2 && this.originalFogColor) {
      this.scene.fog.color.copy(this.originalFogColor);
      this.scene.fog.density = this.originalFogDensity;
    }
  }

  private clearVisuals(): void {
    if (this.domainGroup) {
      removeAndDispose(this.scene, this.domainGroup);
      this.domainGroup = null;
    }
  }

  private applyDomainVisuals(theme: DomainTheme, center: THREE.Vector3): void {
    this.domainGroup = new THREE.Group();
    const floorY = 0.06;

    const palette: Record<
      DomainTheme,
      { bg: string; fog: string; density: number; floorTex?: THREE.CanvasTexture; floorCol: string }
    > = {
      void: { bg: '#030510', fog: '#081229', density: 0.009, floorTex: this.textures.voidFloor, floorCol: '#93c5fd' },
      shrine: { bg: '#160507', fog: '#24080b', density: 0.011, floorCol: '#240b0e' },
      shadow: { bg: '#05070e', fog: '#0b1020', density: 0.014, floorTex: this.textures.shadowSea, floorCol: '#475569' },
      innate_dark: { bg: '#080510', fog: '#140b24', density: 0.018, floorCol: '#1b1128' },
      volcano: { bg: '#1a0704', fog: '#2e0d06', density: 0.013, floorTex: this.textures.lavaFloor, floorCol: '#fb923c' },
      flowers: { bg: '#112217', fog: '#1e3525', density: 0.012, floorTex: this.textures.flowerFloor, floorCol: '#bbf7d0' },
      hands: { bg: '#0a0b12', fog: '#151828', density: 0.016, floorCol: '#161b29' },
    };

    const cfg = palette[theme];
    this.scene.background = new THREE.Color(cfg.bg);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(cfg.fog);
      this.scene.fog.density = cfg.density;
    }

    // Domain Floor Overlay
    const floorMat = new THREE.MeshStandardMaterial({
      map: cfg.floorTex ?? null,
      color: cfg.floorCol,
      roughness: 0.72,
      metalness: 0.18,
      transparent: true,
      opacity: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(92, 48), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(center.x, floorY, center.z);
    this.domainGroup.add(floor);

    // Theme-specific 3D landmarks & floating objects
    if (theme === 'shrine') {
      // Giant Malevolent Shrine (伏魔御廚子) procedural temple
      const shrine = new THREE.Group();
      shrine.position.set(center.x, 0, center.z - 14);
      const boneMat = new THREE.MeshStandardMaterial({ color: '#d6cfc7', roughness: 0.65 });
      const darkWood = new THREE.MeshStandardMaterial({ color: '#2b0b0e', roughness: 0.5, metalness: 0.25 });
      const crimsonGlow = new THREE.MeshStandardMaterial({
        color: '#dc2626',
        emissive: '#991b1b',
        emissiveIntensity: 0.9,
      });

      const base = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.8, 3.2, 8), boneMat);
      base.position.y = 1.6;
      shrine.add(base);
      for (const sx of [-4.2, 4.2]) {
        for (const sz of [-3.2, 3.2]) {
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 12, 8), darkWood);
          pillar.position.set(sx, 8.5, sz);
          shrine.add(pillar);
        }
      }
      const sanctum = new THREE.Mesh(new THREE.BoxGeometry(5.8, 6.2, 4.8), crimsonGlow);
      sanctum.position.y = 6.5;
      shrine.add(sanctum);
      const roofLower = new THREE.Mesh(new THREE.ConeGeometry(12.2, 4.5, 4), darkWood);
      roofLower.rotation.y = Math.PI / 4;
      roofLower.position.y = 14.8;
      const roofUpper = new THREE.Mesh(new THREE.ConeGeometry(9.0, 5.2, 4), darkWood);
      roofUpper.rotation.y = Math.PI / 4;
      roofUpper.position.y = 18.8;
      shrine.add(roofLower, roofUpper);
      this.domainGroup.add(shrine);
    } else if (theme === 'void') {
      // Unlimited Void floating cosmic information rings
      for (let i = 0; i < 9; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(8 + i * 4.5, 0.14, 8, 48),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#e0f2fe' : '#38bdf8',
            transparent: true,
            opacity: 0.45,
          }),
        );
        ring.position.set(center.x, 8 + i * 2.4, center.z);
        ring.rotation.set(i * 0.45, i * 0.35, 0);
        ring.userData.spin = 0.15 + i * 0.04;
        this.domainGroup.add(ring);
      }
    } else if (theme === 'shadow') {
      // Chimera Shadow Garden rising spine pillars
      const darkMat = new THREE.MeshStandardMaterial({
        color: '#0b0f1c',
        emissive: '#1e3a8a',
        emissiveIntensity: 0.35,
      });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const r = 18 + (i % 3) * 8;
        const pillar = new THREE.Mesh(new THREE.ConeGeometry(1.6, 13 + (i % 4) * 3, 5), darkMat);
        pillar.position.set(center.x + Math.cos(a) * r, 6.5, center.z + Math.sin(a) * r);
        pillar.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.18;
        this.domainGroup.add(pillar);
      }
    } else if (theme === 'volcano') {
      const rockMat = new THREE.MeshStandardMaterial({ color: '#2b130c', roughness: 0.9 });
      const magmaMat = new THREE.MeshBasicMaterial({ color: '#ff5500' });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const r = 19 + (i % 3) * 7;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 16 + (i % 3) * 4, 6), rockMat);
        spire.position.set(center.x + Math.cos(a) * r, 8, center.z + Math.sin(a) * r);
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.2, 2.2, 6), magmaMat);
        vent.position.set(spire.position.x, 1.2, spire.position.z);
        this.domainGroup.add(spire, vent);
      }
    } else if (theme === 'flowers') {
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#422c1d', roughness: 0.9 });
      const bloomMat = new THREE.MeshStandardMaterial({
        color: '#f9a8d4',
        emissive: '#be185d',
        emissiveIntensity: 0.25,
      });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = 16 + (i % 4) * 6;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.7, 9, 6), trunkMat);
        stem.position.set(center.x + Math.cos(a) * r, 4.5, center.z + Math.sin(a) * r);
        const blossom = new THREE.Mesh(new THREE.DodecahedronGeometry(2.4, 0), bloomMat);
        blossom.position.set(stem.position.x, 9.5, stem.position.z);
        this.domainGroup.add(stem, blossom);
      }
    } else if (theme === 'hands') {
      const handMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        emissive: '#38bdf8',
        emissiveIntensity: 0.22,
        roughness: 0.4,
      });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const r = 14 + (i % 3) * 6;
        const hand = new THREE.Group();
        const palm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 0.5), handMat);
        hand.add(palm);
        for (let f = -2; f <= 2; f++) {
          const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.8, 5), handMat);
          finger.position.set(f * 0.34, 1.8, 0);
          hand.add(finger);
        }
        hand.position.set(center.x + Math.cos(a) * r, 4.5 + (i % 4) * 2.2, center.z + Math.sin(a) * r);
        hand.lookAt(center.x, 4, center.z);
        hand.userData.spin = 0.25;
        this.domainGroup.add(hand);
      }
    } else {
      // Incomplete innate domain floating cursed crystals
      const cryMat = new THREE.MeshStandardMaterial({
        color: '#581c87',
        emissive: '#9333ea',
        emissiveIntensity: 0.5,
      });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const c = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), cryMat);
        c.position.set(center.x + Math.cos(a) * 22, 6 + (i % 3) * 3, center.z + Math.sin(a) * 22);
        c.userData.spin = 0.5;
        this.domainGroup.add(c);
      }
    }

    this.scene.add(this.domainGroup);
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

    // Animate domain floating props
    if (this.domainGroup) {
      for (const child of this.domainGroup.children) {
        if (child.userData.spin) {
          child.rotation.y += dt * child.userData.spin;
        }
      }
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

      if (this.clash.timeRemaining <= 0 || this.clash.progress >= 99 || this.clash.progress <= 1) {
        const won = this.clash.progress >= 50;
        const pending = this.pendingPlayerDomain;
        this.clash = null;
        this.pendingPlayerDomain = null;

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
