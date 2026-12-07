import * as THREE from 'three';
import {
  getBindingVowById,
  getCursedToolById,
  type BindingVowSpec,
  type CharacterSpec,
  type CursedToolSpec,
  type IrenaWeaponForm,
  type SandboxState,
  type SkillSpec,
  type TojiWeaponStance,
} from '../data';
import type { InputManager } from '../core/InputManager';
import type { AudioSynth } from '../core/AudioSynth';
import type { PlayerController } from '../entities/PlayerController';
import type { EnemyAIManager, EnemyInstance } from '../entities/EnemyAI';
import type { ShikigamiManager } from '../entities/ShikigamiManager';
import type { VfxSystem } from './VfxSystem';
import type { DomainSystem } from './DomainSystem';
import { CombatMetricsTracker } from './CombatMetrics';
import { SkillExecutor } from './SkillExecutor';

export type CombatFeedbackKind =
  | 'black_flash'
  | 'parry'
  | 'dodge'
  | 'damage'
  | 'domain'
  | 'chaos';

export interface CombatFeedbackEvent {
  kind: CombatFeedbackKind;
  label?: string;
  sublabel?: string;
  color?: string;
}

export interface CombatCallbacks {
  onFloatingDamage: (worldPos: THREE.Vector3, value: number, color: string, label?: string, isCritical?: boolean) => void;
  onCutin: (subtitle: string, title: string, accent: string) => void;
  onPlayerDefeated: () => void;
  onCombatEvent?: (ev: CombatFeedbackEvent) => void;
}

export class CombatSystem {
  public hp = 2000;
  public maxHp = 2000;
  public ce = 200;
  public maxCe = 200;
  public domainGauge = 0; // 0..100

  public zoneTimer = 0;
  public burnoutTimer = 0;
  public awakeningTimer = 0;
  public chaosTimer = 0;
  public chaosTransformTimer = 0;
  public readonly chaosTransformDuration = 1.5;
  private chaosBonusExtended = 0;
  private chaosTransformPulseTimer = 0;
  private chaosFeatherTrailTimer = 0;
  public hitstopTimer = 0;

  public vowRevealActive = false;
  public flowerDebuffTimer = 0;

  public destroyParryActiveTimer = 0;
  public destroyParryCooldown = 0;
  public destructionMass = 4;
  public readonly destructionMaxMass = 12;
  public rctActive = false;

  public chainCount = 0;
  private chainResetTimer = 0;
  private weaponArtCooldown = 0;
  private damageInvulnTimer = 0;

  public readonly metrics = new CombatMetricsTracker();

  public sandbox: SandboxState = {
    enabled: false,
    infiniteCe: false,
    godMode: false,
    infiniteChaos: false,
    freezeAi: false,
  };

  private skillCooldowns: [number, number, number] = [0, 0, 0];
  private meleeCooldown = 0;
  private comboStep = 0;
  private comboResetTimer = 0;
  private blackFlashStreak = 0;
  private blackFlashWindowTimer = 0;
  private blackFlashWindowDuration = 0.28;
  private blackFlashTarget: EnemyInstance | null = null;
  private rctAudioTimer = 0;

  public megumiShadowAmbushTimer = 0;
  private activeShikigamiCount = 0;
  public gojoBlueChargedTimer = 0;
  public sukunaCleaveStacks = 0;
  public tojiStance: TojiWeaponStance = 'playful_cloud';
  public allowHoldRapidSkill = false;

  private charSpec: CharacterSpec;
  private toolSpec: CursedToolSpec;
  private vows: BindingVowSpec[];
  private refinementLv = 1;
  private gradeIndex = 0;
  private remnantIds: string[] = [];
  private limitBreakLv = 0;
  private remnantBarrierCooldown = 0;
  private skillExecutor = new SkillExecutor();

  constructor(
    charSpec: CharacterSpec,
    toolId: string,
    vowIds: string[],
    refinementLv: number,
    gradeIndex: number,
    remnantIds: string[] = [],
    limitBreakLv = 0,
  ) {
    this.charSpec = charSpec;
    this.toolSpec = getCursedToolById(toolId);
    this.vows = vowIds
      .map((id) => getBindingVowById(id))
      .filter((v): v is BindingVowSpec => Boolean(v));
    this.refinementLv = refinementLv;
    this.gradeIndex = gradeIndex;
    this.remnantIds = [...remnantIds];
    this.limitBreakLv = limitBreakLv;
    this.recomputeStats(true);
  }

  public reconfigure(
    charSpec: CharacterSpec,
    toolId: string,
    vowIds: string[],
    refinementLv: number,
    gradeIndex: number,
    resetFull = true,
    remnantIds: string[] = [],
    limitBreakLv = 0,
  ): void {
    this.charSpec = charSpec;
    this.toolSpec = getCursedToolById(toolId);
    this.vows = vowIds
      .map((id) => getBindingVowById(id))
      .filter((v): v is BindingVowSpec => Boolean(v));
    this.refinementLv = refinementLv;
    this.gradeIndex = gradeIndex;
    this.remnantIds = [...remnantIds];
    this.limitBreakLv = limitBreakLv;
    this.recomputeStats(resetFull);
  }

  private hasVow(id: string): boolean {
    return this.vows.some((v) => v.id === id);
  }

  public hasRemnant(id: string): boolean {
    return this.remnantIds.includes(id);
  }

  public getDestructionMaxMass(): number {
    return this.hasRemnant('remnant_toji') ? 16 : this.destructionMaxMass;
  }

  /** Keeps every skill cooldown finite and non-negative. */
  public clampCooldowns(): void {
    for (let i = 0; i < this.skillCooldowns.length; i++) {
      const v = this.skillCooldowns[i];
      this.skillCooldowns[i] = Number.isFinite(v) ? Math.max(0, v) : 0;
    }
  }

  public recomputeStats(resetVitals: boolean): void {
    const lvScale = 1 + (this.refinementLv - 1) * 0.08;
    const limitMult = 1 + this.limitBreakLv * 0.04;
    const balanceHpMult = this.hasVow('balance_of_life') ? 1.45 : 1.0;
    this.maxHp = Math.round(this.charSpec.maxHp * lvScale * balanceHpMult * limitMult);
    this.maxCe = Math.round(this.charSpec.maxCe * (1 + (this.refinementLv - 1) * 0.07) * limitMult);
    if (resetVitals) {
      this.hp = this.maxHp;
      this.ce = this.maxCe;
      this.domainGauge = 35; // start with partial gauge so action ramps fast
      this.zoneTimer = 0;
      this.blackFlashStreak = 0;
      this.burnoutTimer = 0;
      this.awakeningTimer = 0;
      this.chaosTimer = 0;
      this.chaosTransformTimer = 0;
      this.chaosBonusExtended = 0;
      this.chaosTransformPulseTimer = 0;
      this.vowRevealActive = false;
      this.damageInvulnTimer = 0;
      this.remnantBarrierCooldown = 0;
      this.destructionMass = 4;
      this.chainCount = 0;
      this.skillCooldowns = [0, 0, 0];
      this.clampCooldowns();
      this.metrics.reset();
    } else {
      this.hp = Math.min(this.hp, this.maxHp);
      this.ce = Math.min(this.ce, this.maxCe);
    }
  }

  public getIrenaMaintenanceDrain(createdCount: number): number {
    if (
      this.charSpec.id !== 'irena_oc' ||
      this.chaosTimer > 0 ||
      this.sandbox.infiniteCe ||
      createdCount <= 0
    ) {
      return 0;
    }
    return createdCount * 1.1 + createdCount * createdCount * 0.07;
  }

  public addDomainGauge(amount: number): void {
    if (amount <= 0) return;
    // Never charge Chaos/Domain gauge while Chaos Mode or its transformation is active
    if (this.chaosTimer > 0 || this.chaosTransformTimer > 0) return;
    const mult = this.charSpec.id === 'irena_oc' ? 0.45 : 1.0;
    this.domainGauge = Math.min(100, this.domainGauge + amount * mult);
  }

  public extendChaosDuration(seconds: number): number {
    if (this.chaosTimer <= 0 || this.sandbox.infiniteChaos || seconds <= 0) return 0;
    const remainingCap = Math.max(0, 10 - this.chaosBonusExtended);
    const add = Math.min(seconds, remainingCap);
    if (add <= 0) return 0;
    this.chaosTimer += add;
    this.chaosBonusExtended += add;
    return add;
  }

  public getMissionTimeLimit(): number | null {
    return this.hasVow('short_battle') ? 150 : null;
  }

  public getCrystalMultiplier(): number {
    return this.hasVow('short_battle') ? 2.0 : 1.0;
  }

  public getEnemyAggroMultiplier(): number {
    return this.vowRevealActive ? 1.22 : 1.0;
  }

  public getOvertimeState(missionTime: number): 'none' | 'early' | 'overtime' {
    if (!this.hasVow('overtime')) return 'none';
    return missionTime < 30 ? 'early' : 'overtime';
  }

  public isRctDisabledByVow(): boolean {
    return this.hasVow('balance_of_life');
  }

  public isRctUnlocked(): boolean {
    if (!this.charSpec.rct.enabled) return false;
    if (this.isRctDisabledByVow()) return false;
    return this.gradeIndex >= this.charSpec.rct.unlockGradeIndex;
  }

  public isLastStandActive(): boolean {
    return this.hasVow('last_stand') && this.hp <= this.maxHp * 0.3;
  }

  public getActiveSkills(): SkillSpec[] {
    if (this.chaosTimer > 0 && this.charSpec.chaosMode) {
      return this.charSpec.chaosMode.skills;
    }
    return this.charSpec.skills;
  }

  public getSkillCooldowns(): [number, number, number] {
    return this.skillCooldowns;
  }

  public getBlackFlashStreak(): number {
    return this.blackFlashStreak;
  }

  public getBlackFlashReady(): boolean {
    return this.blackFlashWindowTimer > 0;
  }

  public getBlackFlashWindowPct(): number {
    if (this.blackFlashWindowTimer <= 0 || this.blackFlashWindowDuration <= 0) return 0;
    return Math.min(1, Math.max(0, this.blackFlashWindowTimer / this.blackFlashWindowDuration));
  }

  public getEquippedToolName(): string {
    return this.toolSpec.name;
  }

  public getCharGimmickBadge(): { label: string; detail: string; accent: string } | undefined {
    switch (this.charSpec.id) {
      case 'yuji': {
        const stacks = this.zoneTimer > 0 ? Math.min(4, Math.max(0, this.blackFlashStreak - 1)) : 0;
        return {
          label: `黒閃連鎖 ${stacks}/4`,
          detail: stacks > 0 ? `全火力 +${stacks * 12}%` : '黒閃でCT短縮・連鎖強化',
          accent: '#ef4444',
        };
      }
      case 'megumi': {
        const count = Math.min(4, this.activeShikigamiCount);
        const ambush = this.megumiShadowAmbushTimer > 0 ? ' · 影潜り強襲待機(+35%)' : '';
        return {
          label: `式神共鳴 ${count}体`,
          detail: `術式+${count * 8}% / CE+${(count * 1.5).toFixed(1)}/s${ambush}`,
          accent: '#3b82f6',
        };
      }
      case 'gojo': {
        if (this.gojoBlueChargedTimer > 0) {
          return {
            label: `蒼収束 ${this.gojoBlueChargedTimer.toFixed(1)}s`,
            detail: '「赫」で虚式共鳴（+30%・茈CT-3s）',
            accent: '#a855f7',
          };
        }
        return {
          label: '無下限「無限」',
          detail: '「蒼」→「赫」で虚式共鳴',
          accent: '#38bdf8',
        };
      }
      case 'sukuna': {
        const bonus = this.sukunaCleaveStacks * 6;
        return {
          label: `斬撃刻印 ${this.sukunaCleaveStacks}/10`,
          detail:
            this.sukunaCleaveStacks >= 5
              ? `極・竈「開」解放（+${bonus}%）`
              : `竈「開」威力 +${bonus}%`,
          accent: this.sukunaCleaveStacks >= 5 ? '#f97316' : '#ef4444',
        };
      }
      case 'toji': {
        const label =
          this.tojiStance === 'playful_cloud'
            ? '游雲（剛力+25%）'
            : this.tojiStance === 'inverted_spear'
              ? '天逆鉾（術式解除・領域遅延）'
              : '釈魂刀（防御無視・踏み込み+15%）';
        return {
          label,
          detail: 'Z / ホイールで特級呪具切替（硬直キャンセル）',
          accent: '#a855f7',
        };
      }
      default:
        return undefined;
    }
  }

  public getVowStatuses(missionTime: number): { id: string; name: string; active: boolean }[] {
    return this.vows.map((v) => {
      let active = true;
      if (v.id === 'reveal_hand') active = this.vowRevealActive;
      else if (v.id === 'overtime') active = missionTime >= 30;
      else if (v.id === 'last_stand') active = this.isLastStandActive();
      return { id: v.id, name: v.name, active };
    });
  }

  public registerHitChain(): void {
    this.chainCount += 1;
    this.chainResetTimer = 3.6;
    this.metrics.recordChain(this.chainCount);
  }

  public canSpendCe(cost: number): boolean {
    if (this.charSpec.maxCe <= 0) return true;
    if (this.sandbox.infiniteCe) return true;
    if (this.isLastStandActive()) return true;
    return this.ce >= cost;
  }

  public spendCe(cost: number): void {
    if (this.charSpec.maxCe <= 0 || this.sandbox.infiniteCe || this.isLastStandActive()) return;
    this.ce = Math.max(0, this.ce - cost);
  }

  private getDamageMultiplier(missionTime: number, isPhysical = false): number {
    let mult = (1 + (this.refinementLv - 1) * 0.1) * (1 + this.limitBreakLv * 0.04);
    if (this.zoneTimer > 0) mult *= 1.25;
    if (this.vowRevealActive) mult *= 1.35;
    if (this.hasVow('short_battle')) mult *= 1.4;
    if (this.hasVow('balance_of_life')) mult *= 1.45;
    if (this.isLastStandActive()) mult *= 1.25;
    if (this.hasVow('overtime')) {
      mult *= missionTime < 30 ? 0.9 : 1.3;
    }
    if (this.toolSpec.effects.allDamageMult) mult *= this.toolSpec.effects.allDamageMult;
    if (isPhysical && this.toolSpec.effects.physicalDamageMult) {
      mult *= this.toolSpec.effects.physicalDamageMult;
    }
    if (!isPhysical && this.toolSpec.effects.skillDamageMult) {
      mult *= this.toolSpec.effects.skillDamageMult;
    }
    // Toji Full Arsenal activates ALL cursed tool damage buffs simultaneously
    if (this.charSpec.id === 'toji' && this.awakeningTimer > 0) {
      mult *= 1.48;
    }
    if (this.chaosTimer > 0) {
      mult *= 1.28;
    }
    if (this.charSpec.id === 'yuji' && this.zoneTimer > 0 && this.blackFlashStreak > 1) {
      mult *= 1 + Math.min(4, this.blackFlashStreak - 1) * 0.12;
    }
    if (this.charSpec.id === 'megumi' && !isPhysical && this.activeShikigamiCount > 0) {
      mult *= 1 + Math.min(4, this.activeShikigamiCount) * 0.08;
    }
    return mult;
  }

  /** Gojo Infinity reactive pulse: crisp cyan ring and a slight knock-back of close attackers. */
  private infinityPushback(player: PlayerController, enemies: EnemyAIManager, vfx: VfxSystem): void {
    vfx.spawnShockwave(player.position.clone().add(new THREE.Vector3(0, 1.0, 0)), '#22d3ee', 0.35, 4.4, 0.28, true);
    for (const e of enemies.getAllTargets()) {
      if (e.spec.isDummy || !e.alive) continue;
      const dx = e.position.x - player.position.x;
      const dz = e.position.z - player.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 5.5) continue;
      const nx = dist > 0.001 ? dx / dist : 0;
      const nz = dist > 0.001 ? dz / dist : 1;
      e.velocity.x += nx * 9;
      e.velocity.z += nz * 9;
      e.stunTimer = Math.max(e.stunTimer, 0.22);
    }
  }

  public receivePlayerDamage(
    rawAmount: number,
    sourceLabel: string,
    opts: { isDomain?: boolean; isEnemySkill?: boolean },
    player: PlayerController,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    domain: DomainSystem,
    audio: AudioSynth,
    callbacks: CombatCallbacks,
  ): void {
    if (this.hp <= 0) return;

    // 0A. Free Battle God Mode (無敵)
    if (this.sandbox.godMode) {
      callbacks.onFloatingDamage(
        player.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
        0,
        '#38bdf8',
        '無敵',
      );
      return;
    }

    // 0B. Invulnerable during Irena's Chaos Mode transformation sequence
    if (this.chaosTransformTimer > 0) {
      callbacks.onFloatingDamage(
        player.position.clone().add(new THREE.Vector3(0, 2.3, 0)),
        0,
        '#f5d061',
        '混沌顕現中・無敵',
      );
      return;
    }

    // 1. Dodge invulnerability (Just Dodge -> CE recovery + slow-mo + VFX!)
    if (player.dodgeInvulnTimer > 0 && !opts.isDomain) {
      if (this.maxCe > 0) {
        this.ce = Math.min(this.maxCe, this.ce + 22);
      }
      this.addDomainGauge(6);
      this.metrics.recordJustDodge();
      vfx.spawnShockwave(player.position.clone().add(new THREE.Vector3(0, 1.1, 0)), '#38bdf8', 0.4, 3.2, 0.32, true);
      vfx.spawnSparkBurst(player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 10, '#38bdf8', '#ffffff', 9, 3.0, 0.35);
      player.triggerFovPunch(5.5, 0.2);
      callbacks.onFloatingDamage(player.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 0, '#38bdf8', 'ジャスト回避 +CE');
      callbacks.onCombatEvent?.({
        kind: 'dodge',
        label: 'JUST DODGE',
        sublabel: this.maxCe > 0 ? '呪力 +22 · 領域 +6%' : '回避成功 · 領域 +6%',
        color: '#38bdf8',
      });
      audio.playDash();
      return;
    }

    // 2. Toji Heavenly Restriction: automatic Domain sure-hit immunity!
    if (opts.isDomain && this.charSpec.domainImmune) {
      callbacks.onFloatingDamage(player.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 0, '#a855f7', '天与呪縛・必中無効');
      return;
    }

    // 3. Irena Manual Destroy Key (C) Parry — destroys ANY attack, projectile, or Domain sure-hit!
    if (this.charSpec.manualDestroyParry && this.destroyParryActiveTimer > 0) {
      vfx.spawnSpatialCrack(player.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 2.2, '#f5d061');
      vfx.spawnShockwave(player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), '#f5d061', 0.5, 5.2, 0.35, true);
      audio.playGlassShatter();
      this.metrics.recordDestroyParry();
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
      player.triggerCameraShake(0.32);
      player.triggerFovPunch(-4.5, 0.22);
      if (this.maxCe > 0) this.ce = Math.min(this.maxCe, this.ce + 28);
      this.addDomainGauge(14);
      callbacks.onFloatingDamage(
        player.position.clone().add(new THREE.Vector3(0, 2.3, 0)),
        0,
        '#f5d061',
        opts.isDomain ? '必中破壊・パリィ！' : '破壊パリィ！',
        true,
      );
      callbacks.onCombatEvent?.({
        kind: 'parry',
        label: opts.isDomain ? '必中術式・破壊' : '破壊パリィ',
        sublabel: '反撃衝撃波 · 呪力 +28',
        color: '#f5d061',
      });
      // Stagger & break nearby enemies with golden shockwave
      for (const e of enemies.getAllTargets()) {
        if (!e.spec.isDummy && e.position.distanceTo(player.position) < 9.5) {
          enemies.triggerBreak(e, 2.4, vfx);
          const pRes = enemies.applyDamage(e, this.charSpec.baseAtk * 1.1, { breaksShell: true }, audio, vfx, callbacks.onCutin);
          this.metrics.recordDamageDealt(pRes.dealt);
        }
      }
      return;
    }

    // 4. Gojo Infinity passive — automatically negates attacks while CE remains (boss skills cost larger CE)
    if (this.charSpec.infinityBarrier && !opts.isDomain && this.ce > 0) {
      const ceDrain = opts.isEnemySkill ? 28 : 8;
      if (this.ce >= ceDrain) {
        this.spendCe(ceDrain);
        vfx.spawnShockwave(player.position.clone().add(new THREE.Vector3(0, 1.3, 0)), '#60a5fa', 0.4, 2.4, 0.25, true);
        callbacks.onFloatingDamage(player.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 0, '#60a5fa', '無限・無効化');
        this.infinityPushback(player, enemies, vfx);
        return;
      }
    }

    // 4B. Remnant of Gojo: periodic 18s Infinity barrier negating 1 hit
    if (this.hasRemnant('remnant_gojo') && !opts.isDomain && this.remnantBarrierCooldown <= 0) {
      this.remnantBarrierCooldown = 18;
      vfx.spawnShockwave(player.position.clone().add(new THREE.Vector3(0, 1.3, 0)), '#60a5fa', 0.45, 3.0, 0.3, true);
      audio.playGlassShatter();
      callbacks.onFloatingDamage(player.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 0, '#60a5fa', '残滓・無限無効', true);
      this.infinityPushback(player, enemies, vfx);
      return;
    }

    // Brief invulnerability grace against multi-hit frame stacking (except continuous domain sure-hit ticks)
    if (!opts.isDomain && this.damageInvulnTimer > 0) {
      return;
    }

    // 5. Damage reduction modifiers (Simple Domain, Black Rope, Toji Full Arsenal)
    let dmg = rawAmount;
    if (opts.isDomain && domain.simpleDomainActive) {
      dmg *= 0.2;
    }
    if (opts.isDomain && (this.toolSpec.effects.domainDamageTakenMult || (this.charSpec.id === 'toji' && this.awakeningTimer > 0))) {
      dmg *= 0.5;
    } else if (opts.isEnemySkill && this.toolSpec.effects.enemySkillDamageTakenMult) {
      dmg *= this.toolSpec.effects.enemySkillDamageTakenMult;
    }

    const finalDmg = Math.max(1, Math.round(dmg));
    this.hp = Math.max(0, this.hp - finalDmg);
    if (!opts.isDomain) {
      this.damageInvulnTimer = 0.28;
    }
    this.metrics.recordDamageTaken(finalDmg);
    player.triggerCameraShake(0.28);
    player.triggerCameraImpulse((Math.random() - 0.5) * 1.4, -0.6, 0.28);
    audio.playHit(true);
    callbacks.onCombatEvent?.({ kind: 'damage', color: '#ef4444' });
    callbacks.onFloatingDamage(
      player.position.clone().add(new THREE.Vector3(0, 2.0, 0)),
      finalDmg,
      '#ef4444',
      sourceLabel,
    );

    if (this.hp <= 0) {
      callbacks.onPlayerDefeated();
    }
  }

  public update(
    dt: number,
    missionTime: number,
    isHub: boolean,
    input: InputManager,
    player: PlayerController,
    enemies: EnemyAIManager,
    shikigami: ShikigamiManager,
    vfx: VfxSystem,
    domain: DomainSystem,
    audio: AudioSynth,
    lockedEnemy: EnemyInstance | null,
    callbacks: CombatCallbacks,
  ): void {
    // Timers
    if (this.damageInvulnTimer > 0) this.damageInvulnTimer = Math.max(0, this.damageInvulnTimer - dt);
    if (this.zoneTimer > 0) this.zoneTimer = Math.max(0, this.zoneTimer - dt);
    if (this.zoneTimer <= 0) this.blackFlashStreak = 0;
    this.clampCooldowns();
    if (this.burnoutTimer > 0) this.burnoutTimer = Math.max(0, this.burnoutTimer - dt);
    if (this.awakeningTimer > 0) this.awakeningTimer = Math.max(0, this.awakeningTimer - dt);
    if (this.chaosTransformTimer > 0) {
      this.chaosTransformTimer = Math.max(0, this.chaosTransformTimer - dt);
      const progress = THREE.MathUtils.clamp(
        1 - this.chaosTransformTimer / this.chaosTransformDuration,
        0.01,
        1,
      );
      player.chaosTransformProgress = progress;
      this.chaosTransformPulseTimer -= dt;
      if (this.chaosTransformPulseTimer <= 0) {
        this.chaosTransformPulseTimer = 0.24;
        vfx.spawnChaosTransformPulse(player.position, progress);
        audio.playChaosTransformPulse(progress);
        player.triggerCameraShake(0.06 + progress * 0.2);
      }
      if (this.chaosTransformTimer <= 0 && this.charSpec.chaosMode) {
        // Transformation complete -> unleash Chaos Mode!
        player.chaosTransformProgress = 0;
        this.chaosTimer = this.charSpec.chaosMode.duration;
        this.chaosBonusExtended = 0;
        player.chaosVisualActive = true;
        const shattered = domain.shatterEnemyDomain(player.position, audio, vfx);
        if (shattered) {
          this.metrics.recordDomainShattered();
        }
        vfx.spawnChaosTransformFinish(player.position);
        vfx.spawnShockwave(player.position, '#f5d061', 0.8, 16, 0.45, true);
        player.triggerCameraShake(0.68);
        player.triggerFovPunch(7.5, 0.35);
        player.triggerCameraZoomOut(3.8, 1.1);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
        callbacks.onCombatEvent?.({ kind: 'chaos', label: '混沌解放', color: '#f5d061' });
        audio.playDomainExpand(false);
        audio.playGlassShatter();
        for (const e of enemies.getAllTargets()) {
          if (shattered && e.spec.isBoss) {
            enemies.triggerBreak(e, 2.8, vfx);
          }
          if (e.position.distanceTo(player.position) <= 15) {
            const res = enemies.applyDamage(
              e,
              this.charSpec.baseAtk * 2.4 * this.getDamageMultiplier(missionTime, false),
              { breaksShell: true, ignoreDefense: true, stunDuration: 1.8 },
              audio,
              vfx,
              callbacks.onCutin,
            );
            this.metrics.recordDamageDealt(res.dealt);
            enemies.launchEnemy(e, 11.5, 0.45);
            callbacks.onFloatingDamage(
              e.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
              res.dealt,
              '#f5d061',
              '混沌解放衝撃',
              true,
            );
          }
        }
        if (shattered) {
          callbacks.onCutin('敵領域粉砕・創壊極限', '混沌（カオス）解放', '#f5d061');
        } else {
          callbacks.onCutin('アシンメトリー翼顕現', '混沌（カオス）解放', '#f5d061');
        }
      }
    } else if (this.chaosTimer > 0) {
      if (this.sandbox.infiniteChaos && this.charSpec.chaosMode) {
        this.chaosTimer = this.charSpec.chaosMode.duration;
      } else {
        this.chaosTimer = Math.max(0, this.chaosTimer - dt);
      }
      if (this.chaosTimer <= 0) {
        this.triggerChaosFinale(missionTime, player, enemies, vfx, audio, callbacks);
      } else {
        player.chaosVisualActive = true;
        player.chaosTransformProgress = 0;
        this.chaosFeatherTrailTimer -= dt;
        if (this.chaosFeatherTrailTimer <= 0) {
          this.chaosFeatherTrailTimer = 0.16;
          vfx.spawnChaosFeatherTrail(player.position, player.yaw);
        }
      }
    } else {
      player.chaosVisualActive = false;
      player.chaosTransformProgress = 0;
    }
    if (this.sandbox.infiniteChaos) {
      this.domainGauge = 100;
    }
    if (this.meleeCooldown > 0) this.meleeCooldown = Math.max(0, this.meleeCooldown - dt);
    if (this.weaponArtCooldown > 0) this.weaponArtCooldown = Math.max(0, this.weaponArtCooldown - dt);
    if (this.chainResetTimer > 0) {
      this.chainResetTimer -= dt;
      if (this.chainResetTimer <= 0) this.chainCount = 0;
    }
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }
    if (this.blackFlashWindowTimer > 0) {
      this.blackFlashWindowTimer = Math.max(0, this.blackFlashWindowTimer - dt);
    }
    if (this.destroyParryActiveTimer > 0) {
      this.destroyParryActiveTimer = Math.max(0, this.destroyParryActiveTimer - dt);
    }
    if (this.destroyParryCooldown > 0) {
      this.destroyParryCooldown = Math.max(0, this.destroyParryCooldown - dt);
    }
    if (this.flowerDebuffTimer > 0) {
      this.flowerDebuffTimer = Math.max(0, this.flowerDebuffTimer - dt);
    }
    if (this.remnantBarrierCooldown > 0) {
      this.remnantBarrierCooldown = Math.max(0, this.remnantBarrierCooldown - dt);
    }
    if (this.megumiShadowAmbushTimer > 0) {
      this.megumiShadowAmbushTimer = Math.max(0, this.megumiShadowAmbushTimer - dt);
    }
    if (this.gojoBlueChargedTimer > 0) {
      this.gojoBlueChargedTimer = Math.max(0, this.gojoBlueChargedTimer - dt);
    }
    this.activeShikigamiCount = shikigami.getActiveCount();
    for (let i = 0; i < 3; i++) {
      if (this.skillCooldowns[i] > 0) {
        this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt);
      }
    }

    // Player movement modifiers from Zone, Awakening, Overtime, Flower Debuff, Cursed Tools
    let spdMult = 1.0;
    if (this.zoneTimer > 0) spdMult *= 1.2;
    if (this.awakeningTimer > 0 && this.charSpec.awakening) {
      spdMult *= this.charSpec.awakening.speedMult;
    }
    if (this.getOvertimeState(missionTime) === 'overtime') spdMult *= 1.15;
    if (this.flowerDebuffTimer > 0) spdMult *= 0.65;
    if (this.hasRemnant('remnant_toji')) spdMult *= 1.15;
    player.speedMultiplier = spdMult;
    player.dashDistanceMultiplier =
      this.toolSpec.effects.dashDistanceMult ??
      (this.charSpec.id === 'toji' && this.awakeningTimer > 0 ? 1.5 : 1.0);

    // Passive CE regen & Toji Heavenly Restriction natural HP regen
    if (this.maxCe > 0) {
      if (this.sandbox.infiniteCe) {
        this.ce = this.maxCe;
      } else {
        let regen = this.charSpec.ceRegen * (1 + (this.refinementLv - 1) * 0.05);
        if (this.charSpec.id === 'megumi' && this.activeShikigamiCount > 0) {
          regen += Math.min(4, this.activeShikigamiCount) * 1.5;
        }
        if (this.hasRemnant('remnant_megumi')) regen += 2.5;
        if (this.getOvertimeState(missionTime) === 'overtime') regen *= 1.55;
        if (this.flowerDebuffTimer > 0) regen *= 0.45;
        if (isHub) regen *= 2.5;
        this.ce = Math.min(this.maxCe, this.ce + regen * dt);
      }
    }
    if (this.charSpec.naturalRegenPerSec > 0 && this.hp > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + this.charSpec.naturalRegenPerSec * dt);
    }
    if ((isHub || this.sandbox.godMode) && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.15 * dt);
    }
    const irenaDrain = this.getIrenaMaintenanceDrain(vfx.createdObjects.length);
    if (irenaDrain > 0) {
      this.ce = Math.max(0, this.ce - irenaDrain * dt);
    }
    player.chaosActive = this.chaosTimer > 0;
    if (
      this.charSpec.id === 'irena_oc' &&
      player.flightActive &&
      this.chaosTimer <= 0 &&
      !this.sandbox.infiniteCe
    ) {
      this.ce = Math.max(0, this.ce - 40 * dt);
      if (this.ce <= 0.5) {
        player.flightActive = false;
      }
    }

    // Domain Clash rapid input (X / Space / Left Click)
    if (domain.clash?.active) {
      if (input.wasPressed('KeyX') || input.wasPressed('Space') || input.wasMousePressed(0)) {
        domain.pushClashInput(7.5);
        audio.playHit(false);
      }
      return;
    }

    // While transforming into Chaos Mode, pause combat inputs while world projectiles/hazards keep ticking
    if (this.chaosTransformTimer > 0) {
      this.resolveProjectilesAndHazards(dt, missionTime, player, enemies, vfx, domain, audio, callbacks);
      return;
    }

    // 0. Irena Anytime Action-Cancel, Recall (T), 3D Blink Afterimage + Orbit Follow-up, Weapon Form Switch & Dive Impact
    if (this.charSpec.id === 'irena_oc') {
      if (input.wasPressed('KeyT') && vfx.createdObjects.length > 0) {
        const recallDest = player.position.clone().add(new THREE.Vector3(0, 1.35, 0));
        const recalled = vfx.consumeAllCreatedObjects(player.position);
        const prevMass = this.destructionMass;
        this.destructionMass = Math.min(this.getDestructionMaxMass(), this.destructionMass + recalled.length);
        const gained = this.destructionMass - prevMass;
        for (let idx = 0; idx < recalled.length; idx++) {
          if (idx < 10) {
            vfx.spawnChainResonanceArc(recalled[idx].position, recallDest, '#38bdf8');
          }
        }
        vfx.spawnShockwave(player.position.clone().add(new THREE.Vector3(0, 1.0, 0)), '#38bdf8', 0.4, 3.6, 0.28, true);
        audio.playSkillCast(1.35);
        callbacks.onFloatingDamage(
          player.position.clone().add(new THREE.Vector3(0, 2.3, 0)),
          0,
          '#38bdf8',
          gained > 0 ? `回収 · 質量+${gained}` : '回収 · 質量MAX',
          true,
        );
        // Recall return-slash damages enemies near player
        const recallDmg = this.charSpec.baseAtk * 0.28 * Math.min(5, recalled.length) * this.getDamageMultiplier(missionTime, false);
        for (const e of enemies.getAllTargets()) {
          if (e.position.distanceTo(player.position) <= 8.5 + e.spec.scale) {
            const rRes = enemies.applyDamage(e, recallDmg, { ignoreDefense: true }, audio, vfx, callbacks.onCutin);
            this.metrics.recordDamageDealt(rRes.dealt);
            this.registerHitChain();
            callbacks.onFloatingDamage(e.position.clone().add(new THREE.Vector3(0, 1.9, 0)), rRes.dealt, '#7dd3fc', '回収斬');
          }
        }
      }
      // Weapon Form Switch (Z key or Mouse Wheel) — instantly cancels melee & weapon art recovery!
      const wheelDir = input.consumeWheelDirection();
      const switchKey = input.wasPressed('KeyZ');
      if (switchKey || wheelDir !== 0) {
        const order: IrenaWeaponForm[] = ['sword', 'hammer', 'spear'];
        const curIdx = order.indexOf(player.irenaWeaponForm);
        const step = wheelDir < 0 ? -1 : 1;
        const nextForm = order[(curIdx + step + order.length) % order.length];
        this.switchIrenaWeaponForm(nextForm, player, vfx, audio);
      }

      // 3D Blink triggered -> cancel recovery + golden afterimage + auto-fire 1 orbiting sword!
      if (player.blinkJustTriggered) {
        this.meleeCooldown = 0;
        this.weaponArtCooldown = 0;
        const blinkDest = player.position.clone().addScaledVector(player.dashDir, 5.2);
        vfx.spawnBlinkAfterimage(player.blinkOrigin, blinkDest, this.chaosTimer > 0);
        this.fireOrbitFollowUp(missionTime, player, enemies, vfx, audio, lockedEnemy);
      }

      // Meteor Dive Smash landing impact + nearby created object resonance!
      if (player.diveImpactPending) {
        this.executeIrenaDiveImpact(missionTime, player, enemies, vfx, audio, callbacks);
      }
    }

    // 0B. Toji Cursed Tool Stance Switch (Z / Mouse Wheel) with recovery cancel
    if (this.charSpec.id === 'toji') {
      const wheelDir = input.consumeWheelDirection();
      const switchKey = input.wasPressed('KeyZ');
      if (switchKey || wheelDir !== 0) {
        const order: TojiWeaponStance[] = ['playful_cloud', 'inverted_spear', 'split_soul'];
        const curIdx = order.indexOf(this.tojiStance);
        const step = wheelDir < 0 ? -1 : 1;
        this.tojiStance = order[(curIdx + step + order.length) % order.length];
        this.meleeCooldown = 0;
        player.swingAnimTimer = 0;
        vfx.spawnWeaponMorphVfx(player.position, '#a855f7');
        audio.playUiClick();
      }
    }

    // 0C. Megumi Shadow Dive on Blink -> empowers next melee strike (+35%)
    if (player.blinkJustTriggered && this.charSpec.id === 'megumi') {
      this.megumiShadowAmbushTimer = 2.6;
      vfx.spawnSparkBurst(
        player.position.clone().add(new THREE.Vector3(0, 0.9, 0)),
        12,
        '#0f172a',
        '#3b82f6',
        8,
        2.4,
        0.38,
      );
    }

    if (player.blinkJustTriggered && this.hasRemnant('remnant_megumi')) {
      const shadowDmg =
        this.charSpec.baseAtk * 0.65 * this.getDamageMultiplier(missionTime, false);
      let shadowHit = false;
      for (const e of enemies.getAllTargets()) {
        if (e.position.distanceTo(player.position) <= 7.5 + e.spec.scale) {
          shadowHit = true;
          const sRes = enemies.applyDamage(
            e,
            shadowDmg,
            { ignoreDefense: true },
            audio,
            vfx,
            callbacks.onCutin,
          );
          this.metrics.recordDamageDealt(sRes.dealt);
          this.registerHitChain();
          callbacks.onFloatingDamage(
            e.position.clone().add(new THREE.Vector3(0, 1.9, 0)),
            sRes.dealt,
            '#38bdf8',
            '影跡追撃',
          );
        }
      }
      if (shadowHit) {
        vfx.spawnSparkBurst(
          player.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
          10,
          '#0f172a',
          '#38bdf8',
          7,
          2.2,
          0.35,
        );
      }
    }

    // 1. Binding Vow F: Reveal One's Hand (術式の開示)
    if (input.wasPressed('KeyF') && this.hasVow('reveal_hand') && !this.vowRevealActive) {
      this.vowRevealActive = true;
      audio.playSkillCast(1.25);
      callbacks.onCutin('縛り発動・出力＋35%', '術式の開示', '#f59e0b');
    }

    // 2. Reverse Cursed Technique (H key: tap for Burnout reset & 3m Positive Energy Burst; hold for sparkling body aura + rapid HP heal)
    this.rctActive = false;
    if (this.isRctUnlocked()) {
      if (input.wasPressed('KeyH')) {
        // Burnout forced reset (Gojo / Sukuna / Irena)
        if (this.burnoutTimer > 0 && this.charSpec.rct.healBurnout && this.canSpendCe(60)) {
          this.spendCe(60);
          this.burnoutTimer = 0;
          audio.playRctBurst();
          vfx.spawnRctPositiveBurst(player.position);
          callbacks.onCutin('反転術式・治癒', '術式焼き切れ強制解除', '#e0f2fe');
        } else if (this.charSpec.rct.positiveEnergyBurst && this.canSpendCe(24)) {
          // 3m Positive Energy Burst (devastating to Cursed Spirits!)
          this.spendCe(24);
          audio.playRctBurst();
          vfx.spawnRctPositiveBurst(player.position);
          for (const e of enemies.getAllTargets()) {
            if (e.position.distanceTo(player.position) <= 4.5 + e.spec.scale) {
              const res = enemies.applyDamage(
                e,
                this.charSpec.rct.positiveBurstDmg * this.getDamageMultiplier(missionTime),
                { isPositiveEnergy: true, ignoreDefense: true },
                audio,
                vfx,
                callbacks.onCutin,
              );
              this.metrics.recordDamageDealt(res.dealt);
              this.registerHitChain();
              callbacks.onFloatingDamage(
                e.position.clone().add(new THREE.Vector3(0, 2, 0)),
                res.dealt,
                '#e0f2fe',
                e.spec.isCurse ? '正のエネルギー特効' : '反転放出',
                true,
              );
            }
          }
        }
      }
      const needsHeal = this.hp < this.maxHp;
      const holdCost = (needsHeal ? this.charSpec.rct.cePerSec * 1.7 : 6) * dt;
      if (input.isDown('KeyH') && this.canSpendCe(holdCost)) {
        this.rctActive = true;
        this.spendCe(holdCost);
        if (needsHeal) {
          this.hp = Math.min(this.maxHp, this.hp + this.charSpec.rct.healRate * dt);
        }
        this.rctAudioTimer -= dt;
        if (this.rctAudioTimer <= 0) {
          this.rctAudioTimer = 0.08;
          vfx.spawnRctBodySparkles(player.position, needsHeal);
          if (Math.random() < 0.32) {
            audio.playRctTick();
          }
        }
      }
    }

    // 3. C key: Irena Manual Destroy Parry (no CT, consumes 1 destructionMass outside Chaos!) OR Simple Domain for others
    if (this.charSpec.manualDestroyParry) {
      domain.simpleDomainActive = false;
      const canMassParry = this.chaosTimer > 0 || this.destructionMass >= 1;
      if (input.wasPressed('KeyC') && canMassParry) {
        if (this.chaosTimer <= 0) {
          this.destructionMass = Math.max(0, this.destructionMass - 1);
        }
        this.meleeCooldown = 0;
        this.weaponArtCooldown = 0;
        player.diveAttackActive = false;
        this.destroyParryActiveTimer = 0.48;
        this.destroyParryCooldown = 0;
        vfx.spawnSpatialCrack(player.position.clone().add(new THREE.Vector3(0, 1.35, 0)), 1.5, '#f5d061');
        audio.playGlassShatter();
        let shatteredAny = false;
        // Also immediately shatters nearby enemy projectiles and Meteors!
        for (let i = vfx.projectiles.length - 1; i >= 0; i--) {
          const p = vfx.projectiles[i];
          if (p.owner === 'enemy' && p.position.distanceTo(player.position) <= 6.2) {
            shatteredAny = true;
            vfx.spawnSpatialCrack(p.position, 1.1, '#fde047');
            vfx.removeProjectileById(p.id);
            this.addDomainGauge(6);
            callbacks.onFloatingDamage(p.position, 0, '#f5d061', '弾破壊');
          }
        }
        for (let i = vfx.hazards.length - 1; i >= 0; i--) {
          const h = vfx.hazards[i];
          if (h.owner === 'enemy' && h.kind === 'meteor' && h.position.distanceTo(player.position) <= 12) {
            shatteredAny = true;
            vfx.spawnSpatialCrack(h.position.clone().add(new THREE.Vector3(0, 4, 0)), 3.5, '#f5d061');
            vfx.removeHazardById(h.id);
            this.addDomainGauge(20);
            callbacks.onCutin('手動破壊成功', '極ノ番「隕」を粉砕！', '#f5d061');
          }
        }
        if (shatteredAny) {
          this.metrics.recordDestroyParry();
          player.triggerFovPunch(-4.0, 0.22);
          this.triggerCreationResonance(player.position, missionTime, enemies, vfx, audio, callbacks);
          callbacks.onCombatEvent?.({
            kind: 'parry',
            label: '弾・術式破壊',
            sublabel: '手動破壊成功',
            color: '#f5d061',
          });
        }
      }
    } else {
      const holdingC = input.isDown('KeyC') && this.charSpec.maxCe > 0 && this.canSpendCe(12 * dt);
      domain.simpleDomainActive = holdingC;
      if (holdingC) {
        this.spendCe(12 * dt);
      }
    }

    // 4. Right Click: Black Flash Timing Execution (Priority 1) OR Irena Creation Weapon Unique Art (Priority 2)!
    if (input.wasMousePressed(2)) {
      if (this.blackFlashWindowTimer > 0 && this.blackFlashTarget && this.blackFlashTarget.alive) {
        this.triggerBlackFlash(this.blackFlashTarget, missionTime, player, enemies, vfx, audio, callbacks);
        this.blackFlashWindowTimer = 0;
        this.blackFlashTarget = null;
      } else if (this.charSpec.id === 'irena_oc' && this.weaponArtCooldown <= 0) {
        this.executeIrenaWeaponArt(missionTime, player, enemies, vfx, audio, lockedEnemy, callbacks);
      }
    }

    // 5. Left Click: 3-Hit Melee Combo (Weapon-form specialized for Irena!)
    if (input.wasMousePressed(0) && this.meleeCooldown <= 0) {
      this.executeMeleeAttack(missionTime, player, enemies, vfx, audio, lockedEnemy, callbacks);
    }

    // 6. Skills 1-3 (Q/1, E/2, R/3) — anytime action cancel!
    if (this.allowHoldRapidSkill && input.wasPressed('KeyU')) {
      vfx.virtualCreatedCount += 1e68;
      audio.playRctBurst();
      callbacks.onFloatingDamage(
        player.position.clone().add(new THREE.Vector3(0, 2.4, 0)),
        0,
        '#38bdf8',
        `透明創造物 +1無量大数（計${Math.round(vfx.virtualCreatedCount / 1e68)}無量大数）`,
        true,
      );
    }
    const activeSkills = this.getActiveSkills();
    const skillTriggers = [
      input.wasPressed('KeyQ') ||
        input.wasPressed('Digit1') ||
        (this.allowHoldRapidSkill && (input.isDown('KeyQ') || input.isDown('Digit1'))),
      input.wasPressed('KeyE') ||
        input.wasPressed('Digit2') ||
        (this.allowHoldRapidSkill && (input.isDown('KeyE') || input.isDown('Digit2'))),
      input.wasPressed('KeyR') || input.wasPressed('Digit3'),
    ];
    for (let i = 0; i < 3; i++) {
      if (skillTriggers[i] && activeSkills[i]) {
        const sk = activeSkills[i];
        const isMassResonance =
          this.charSpec.id === 'irena_oc' &&
          this.chaosTimer <= 0 &&
          sk.id === 'destroy_resonance';
        const cdOk = isMassResonance || this.skillCooldowns[i] <= 0;
        const massOk = !isMassResonance || this.destructionMass >= 2;
        const canCast =
          this.burnoutTimer <= 0 &&
          cdOk &&
          massOk &&
          this.canSpendCe(sk.ceCost);
        if (canCast) {
          this.meleeCooldown = 0;
          this.weaponArtCooldown = 0;
          player.diveAttackActive = false;
          this.spendCe(sk.ceCost);
          if (isMassResonance) {
            this.destructionMass = Math.max(0, this.destructionMass - 2);
            this.skillCooldowns[i] = 0;
            this.triggerCreationResonance(player.position, missionTime, enemies, vfx, audio, callbacks);
          } else {
            this.skillCooldowns[i] =
              this.allowHoldRapidSkill && i < 2 ? 0 : sk.cooldown;
          }
          this.addDomainGauge(8);
          let gojoBlueCharged = false;
          if (this.charSpec.id === 'gojo') {
            if (sk.id === 'lapse_blue') {
              this.gojoBlueChargedTimer = 8.0;
            } else if (sk.id === 'reversal_red' && this.gojoBlueChargedTimer > 0) {
              gojoBlueCharged = true;
              this.gojoBlueChargedTimer = 0;
              this.skillCooldowns[2] = Math.max(0, this.skillCooldowns[2] - 3.0);
            }
          }
          let sukunaStacksForCast = 0;
          if (this.charSpec.id === 'sukuna') {
            if (sk.id === 'dismantle') {
              this.sukunaCleaveStacks = Math.min(10, this.sukunaCleaveStacks + 1);
            } else if (sk.id === 'cleave') {
              this.sukunaCleaveStacks = Math.min(10, this.sukunaCleaveStacks + 2);
            } else if (sk.id === 'fuga_open') {
              sukunaStacksForCast =
                domain.activeDomain?.id === 'malevolent_shrine'
                  ? Math.max(5, this.sukunaCleaveStacks)
                  : this.sukunaCleaveStacks;
              this.sukunaCleaveStacks = 0;
            }
          }
          this.skillExecutor.execute(sk, {
            charSpec: this.charSpec,
            player,
            enemies,
            shikigami,
            vfx,
            domain,
            audio,
            lockedEnemy,
            damageMultiplier: this.getDamageMultiplier(missionTime, false) * (isMassResonance ? 1.25 : 1.0),
            ignoreDefense: Boolean(this.toolSpec.effects.ignoreDefense) || (this.charSpec.id === 'toji' && this.awakeningTimer > 0),
            stripBarrier: Boolean(this.toolSpec.effects.stripBarrier),
            delayDomainPct: this.toolSpec.effects.delayEnemyDomain ?? 0,
            inChimeraDomain: domain.activeDomain?.id === 'chimera_shadow_garden',
            gojoBlueCharged,
            sukunaCleaveStacks: sukunaStacksForCast,
            dealDamageToEnemy: (e, dmg, opts) => {
              const res = enemies.applyDamage(
                e,
                dmg,
                {
                  breaksShell: opts.breaksShell,
                  ignoreDefense: opts.ignoreDefense,
                  delayDomainPct: this.toolSpec.effects.delayEnemyDomain,
                  stunDuration: opts.stunDuration,
                },
                audio,
                vfx,
                callbacks.onCutin,
              );
              this.metrics.recordDamageDealt(res.dealt);
              this.registerHitChain();
              if (!e.spec.isDummy) {
                const kbDir = e.position.clone().sub(player.position);
                const heavySkill = dmg >= this.charSpec.baseAtk * 2.2;
                enemies.knockbackEnemy(e, kbDir, heavySkill ? 14 : 7, heavySkill ? 5.0 : 0);
                audio.playHit(heavySkill);
                if (heavySkill) {
                  this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
                  player.triggerFovPunch(-3.2, 0.14);
                }
              }
              callbacks.onFloatingDamage(
                e.position.clone().add(new THREE.Vector3(0, 1.9, 0)),
                res.dealt,
                opts.color ?? this.charSpec.accentColor,
                opts.label,
              );
              this.addDomainGauge(5);
              if (this.chaosTimer > 0) {
                this.extendChaosDuration(0.4);
              }
              if (this.charSpec.id === 'yuji' && this.awakeningTimer > 0) {
                this.triggerBlackFlash(e, missionTime, player, enemies, vfx, audio, callbacks);
              }
            },
            onCutin: callbacks.onCutin,
          });
        }
      }
    }

    // 7. Ultimate / Domain Expansion / Chaos Mode (X key)
    if (input.wasPressed('KeyX') && this.burnoutTimer <= 0) {
      if (this.chaosTimer > 0 && this.chaosTransformTimer <= 0) {
        this.meleeCooldown = 0;
        this.weaponArtCooldown = 0;
        player.diveAttackActive = false;
        this.triggerChaosFinale(missionTime, player, enemies, vfx, audio, callbacks);
      } else if (this.domainGauge >= 100) {
        this.meleeCooldown = 0;
        this.weaponArtCooldown = 0;
        player.diveAttackActive = false;
        this.activateUltimate(player, domain, vfx, audio, callbacks);
      }
    }

    // 8. Resolve Projectiles & Hazards collisions
    this.resolveProjectilesAndHazards(dt, missionTime, player, enemies, vfx, domain, audio, callbacks);
  }

  public switchIrenaWeaponForm(
    form: IrenaWeaponForm,
    player: PlayerController,
    vfx: VfxSystem,
    audio: AudioSynth,
  ): void {
    if (this.charSpec.id !== 'irena_oc') return;
    player.setIrenaWeaponForm(form);
    this.meleeCooldown = 0;
    this.weaponArtCooldown = 0;
    player.swingAnimTimer = 0;
    const color = this.chaosTimer > 0 ? '#f8fafc' : '#f5d061';
    vfx.spawnWeaponMorphVfx(player.position, color);
    audio.playUiClick();
  }

  private fireOrbitFollowUp(
    missionTime: number,
    player: PlayerController,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    audio: AudioSynth,
    lockedEnemy: EnemyInstance | null,
  ): boolean {
    const popped = vfx.popOrbitSword();
    if (!popped) return false;

    const startPos = popped.position.clone();
    let target = lockedEnemy;
    if (!target || !target.alive) {
      let bestDist = 34;
      for (const e of enemies.getAllTargets()) {
        const d = e.position.distanceTo(player.position);
        if (d < bestDist) {
          bestDist = d;
          target = e;
        }
      }
    }

    const dir = target
      ? target.position.clone().add(new THREE.Vector3(0, 1.3, 0)).sub(startPos).normalize()
      : player.getCameraAimDirection();

    const swordMesh = new THREE.Group();
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.16, 2.0),
      new THREE.MeshStandardMaterial({ color: '#11131a', metalness: 0.88, roughness: 0.18 }),
    );
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.08, 1.95),
      new THREE.MeshBasicMaterial({ color: '#f5d061' }),
    );
    swordMesh.add(blade, trim);
    swordMesh.position.copy(startPos);

    const dmg = this.charSpec.baseAtk * 0.95 * this.getDamageMultiplier(missionTime, false);
    const targetRef = target;
    vfx.spawnProjectile({
      owner: 'player',
      kind: 'irena_orbit_followup',
      mesh: swordMesh,
      position: startPos,
      velocity: dir.multiplyScalar(48),
      radius: 1.35,
      damage: dmg,
      life: 0.9,
      homingTargetPos: targetRef
        ? () => (targetRef.alive ? targetRef.position.clone().add(new THREE.Vector3(0, 1.3, 0)) : null)
        : undefined,
      color: '#fde047',
      trailColor: '#f5d061',
      label: '追従剣・連動',
      onExpire: (pos) => {
        vfx.spawnCreatedSword(pos.clone().setY(Math.max(1.0, pos.y)), player.yaw, 'planted');
        vfx.spawnSparkBurst(pos, 8, '#f5d061', '#ffffff', 7, 2.0, 0.35);
      },
    });
    audio.playSlash(1.65);
    return true;
  }

  private executeIrenaWeaponArt(
    missionTime: number,
    player: PlayerController,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    audio: AudioSynth,
    lockedEnemy: EnemyInstance | null,
    callbacks: CombatCallbacks,
  ): void {
    const form = player.irenaWeaponForm;
    const ceCost = 10;
    if (!this.canSpendCe(ceCost)) return;
    this.spendCe(ceCost);

    this.meleeCooldown = 0.18;
    this.weaponArtCooldown = 0.3;
    player.diveAttackActive = false;

    const forward = lockedEnemy
      ? lockedEnemy.position.clone().sub(player.position).setY(0).normalize()
      : player.getForwardVector();
    if (forward.lengthSq() < 0.0001) player.getForwardVector(forward);
    const attackYaw = Math.atan2(forward.x, forward.z);
    player.yaw = attackYaw;
    const vfxColor = this.chaosTimer > 0 ? '#f5d061' : '#f5d061';
    const mult = this.getDamageMultiplier(missionTime, true);

    if (form === 'sword') {
      // 剣固有技「剣舞・空間斬」: Omni-slash dash + spawns 2 Orbiting Floating Swords!
      player.triggerSwing(0, 'sword');
      player.velocity.addScaledVector(forward, 19);
      player.triggerFovKick(0.24);
      const center = player.position.clone().addScaledVector(forward, 3.2);
      vfx.spawnSlashArc(player.position, attackYaw, vfxColor, 3.3, 1.05, -0.35);
      vfx.spawnSlashArc(player.position, attackYaw + 0.25, '#ffffff', 3.0, 1.15, 0.42);
      vfx.spawnSpatialCrack(center.clone().add(new THREE.Vector3(0, 1.4, 0)), 2.2, vfxColor);
      audio.playSlash(1.5);
      audio.playGlassShatter();

      const currentOrbits = vfx.getOrbitObjects().length;
      const toSpawn = Math.min(2, Math.max(0, 8 - currentOrbits));
      for (let i = 0; i < toSpawn; i++) {
        vfx.spawnCreatedSword(
          player.position.clone().add(new THREE.Vector3((i === 0 ? -1 : 1) * 1.4, 1.8, 0)),
          attackYaw,
          'orbit',
        );
      }

      for (const e of enemies.getAllTargets()) {
        if (e.position.distanceTo(center) <= 6.2 + e.spec.scale) {
          const res = enemies.applyDamage(
            e,
            this.charSpec.baseAtk * 1.9 * mult,
            { ignoreDefense: true, stunDuration: 0.6 },
            audio,
            vfx,
            callbacks.onCutin,
          );
          this.metrics.recordDamageDealt(res.dealt);
          this.registerHitChain();
          if (!player.grounded) {
            player.triggerAirSuspend(0.32);
            enemies.suspendAirborneEnemy(e, 0.45);
          }
          callbacks.onFloatingDamage(
            e.position.clone().add(new THREE.Vector3(0, 2.0, 0)),
            res.dealt,
            '#fde047',
            '剣舞・空間斬',
            true,
          );
          this.addDomainGauge(7);
        }
      }
    } else if (form === 'hammer') {
      // 大槌固有技「黒碑破砕撃」: Armor-shattering uppercut slam that launches enemies skyward & erects a Monolith!
      player.triggerSwing(1, 'hammer');
      player.velocity.addScaledVector(forward, 10);
      const impactPos = player.position.clone().addScaledVector(forward, 4.2);
      vfx.spawnHammerSlamVfx(player.position, forward, vfxColor, 1.35, player.grounded);
      vfx.spawnCreatedMonolith(impactPos.clone().setY(Math.max(0, player.position.y)), player.grounded, false);
      player.triggerCameraShake(0.45);
      audio.playExplosion(1.05);

      for (const e of enemies.getAllTargets()) {
        if (e.position.distanceTo(impactPos) <= 7.2 + e.spec.scale) {
          const res = enemies.applyDamage(
            e,
            this.charSpec.baseAtk * 2.25 * mult,
            { breaksShell: true, ignoreDefense: true, stunDuration: 0.9 },
            audio,
            vfx,
            callbacks.onCutin,
          );
          this.metrics.recordDamageDealt(res.dealt);
          this.registerHitChain();
          enemies.launchEnemy(e, 19.5, 0.65);
          callbacks.onFloatingDamage(
            e.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
            res.dealt,
            '#f5d061',
            '黒碑破砕撃・打ち上げ',
            true,
          );
          this.addDomainGauge(9);
        }
      }
    } else {
      // 槍固有技「星穿・連突」: Supersonic multi-thrust lance dash + launches up to 2 Orbiting Swords!
      player.triggerSwing(2, 'spear');
      player.velocity.addScaledVector(forward, 24);
      player.triggerFovKick(0.28);
      const origin = player.position.clone().add(new THREE.Vector3(0, 1.3, 0));
      vfx.spawnSpearThrustVfx(player.position, forward, vfxColor, 7.6);
      vfx.spawnSonicThrust(origin, forward, 11.5);
      audio.playSlash(1.7);
      audio.playDash();

      this.fireOrbitFollowUp(missionTime, player, enemies, vfx, audio, lockedEnemy);
      this.fireOrbitFollowUp(missionTime, player, enemies, vfx, audio, lockedEnemy);

      const seg = new THREE.Vector3();
      for (const e of enemies.getAllTargets()) {
        seg.copy(e.position).add(new THREE.Vector3(0, 1.2, 0)).sub(origin);
        const proj = seg.dot(forward);
        if (proj >= -1 && proj <= 12.0) {
          const perpSq = seg.lengthSq() - proj * proj;
          const hitR = 2.6 + e.spec.scale;
          if (perpSq <= hitR * hitR) {
            const res = enemies.applyDamage(
              e,
              this.charSpec.baseAtk * 2.05 * mult,
              { breaksShell: true, ignoreDefense: true, stunDuration: 0.8 },
              audio,
              vfx,
              callbacks.onCutin,
            );
            this.metrics.recordDamageDealt(res.dealt);
            this.registerHitChain();
            if (!player.grounded) {
              player.triggerAirSuspend(0.32);
              enemies.suspendAirborneEnemy(e, 0.5);
            }
            callbacks.onFloatingDamage(
              e.position.clone().add(new THREE.Vector3(0, 2.1, 0)),
              res.dealt,
              '#fef08a',
              '星穿・連突',
              true,
            );
            this.addDomainGauge(8);
          }
        }
      }
    }
  }

  private executeIrenaDiveImpact(
    missionTime: number,
    player: PlayerController,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    audio: AudioSynth,
    callbacks: CombatCallbacks,
  ): void {
    const pos = player.position.clone();
    const vfxColor = this.chaosTimer > 0 ? '#fde047' : '#f5d061';
    vfx.spawnDiveSmashVfx(pos, vfxColor);
    player.triggerCameraShake(0.62);
    audio.playExplosion(1.3);
    audio.playGlassShatter();

    const mult = this.getDamageMultiplier(missionTime, true);
    for (const e of enemies.getAllTargets()) {
      if (e.position.distanceTo(pos) <= 10.5 + e.spec.scale) {
        const res = enemies.applyDamage(
          e,
          this.charSpec.baseAtk * 2.6 * mult,
          { breaksShell: true, ignoreDefense: true, stunDuration: 1.1 },
          audio,
          vfx,
          callbacks.onCutin,
        );
        this.metrics.recordDamageDealt(res.dealt);
        this.registerHitChain();
        enemies.launchEnemy(e, 11.5, 0.45);
        callbacks.onFloatingDamage(
          e.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
          res.dealt,
          '#f5d061',
          '急降下破砕',
          true,
        );
        this.addDomainGauge(10);
      }
    }

    // Resonate with nearby planted created objects without consuming them!
    let resCount = 0;
    for (const obj of vfx.getPlantedObjects()) {
      if (obj.position.distanceTo(pos) <= 14) {
        resCount++;
        vfx.spawnChainResonanceArc(pos, obj.position, '#fde047');
        vfx.spawnShockwave(obj.position, '#f5d061', 0.4, 5.5, 0.38, true);
        for (const e of enemies.getAllTargets()) {
          if (e.position.distanceTo(obj.position) <= 5.8 + e.spec.scale) {
            const r = enemies.applyDamage(
              e,
              this.charSpec.baseAtk * 0.85 * mult,
              { ignoreDefense: true },
              audio,
              vfx,
              callbacks.onCutin,
            );
            this.metrics.recordDamageDealt(r.dealt);
            this.registerHitChain();
            callbacks.onFloatingDamage(
              e.position.clone().add(new THREE.Vector3(0, 2.0, 0)),
              r.dealt,
              '#fde047',
              '共鳴余波',
            );
          }
        }
      }
    }
    if (resCount >= 2) {
      callbacks.onFloatingDamage(pos.clone().add(new THREE.Vector3(0, 2.6, 0)), 0, '#fde047', `創壊共鳴 ×${resCount}`, true);
    }
  }

  private executeMeleeAttack(
    missionTime: number,
    player: PlayerController,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    audio: AudioSynth,
    lockedEnemy: EnemyInstance | null,
    callbacks: CombatCallbacks,
  ): void {
    const step = this.comboStep;
    this.comboStep = (this.comboStep + 1) % 3;
    this.comboResetTimer = 1.25;

    const isIrena = this.charSpec.id === 'irena_oc';
    const form = player.irenaWeaponForm;
    if (isIrena) {
      this.meleeCooldown = form === 'sword' ? 0.20 : form === 'spear' ? 0.25 : 0.34;
      player.triggerSwing(step, form);
    } else {
      this.meleeCooldown = this.charSpec.id === 'yuji' ? 0.28 : 0.34;
      player.triggerSwing(step);
    }

    const forward = lockedEnemy
      ? lockedEnemy.position.clone().sub(player.position).setY(0).normalize()
      : player.getForwardVector();
    if (forward.lengthSq() < 0.0001) {
      player.getForwardVector(forward);
    }
    const attackYaw = Math.atan2(forward.x, forward.z);
    player.yaw = attackYaw;

    const lungeBonus = this.toolSpec.effects.lungeBonus ?? 0;
    const irenaLunge = form === 'spear' ? 12.5 : form === 'sword' ? 9.5 : 6.8;
    const baseLunge = (isIrena ? irenaLunge : this.charSpec.id === 'yuji' ? 11 : 7.5) + lungeBonus;
    player.velocity.addScaledVector(forward, baseLunge);
    if (isIrena && form === 'spear' && lockedEnemy && !player.grounded) {
      const dy = lockedEnemy.position.y - player.position.y;
      if (Math.abs(dy) > 0.6) {
        player.velocity.y += THREE.MathUtils.clamp(dy * 2.2, -6, 8);
      }
    }

    const rangeMult =
      (this.toolSpec.effects.meleeRangeMult ?? 1.0) *
      (this.chaosTimer > 0 ? 1.32 : 1.0) *
      (this.hasRemnant('remnant_sukuna') ? 1.2 : 1.0);
    const formReachMult = isIrena ? (form === 'spear' ? 1.42 : form === 'hammer' ? 1.15 : 1.08) : 1.0;
    const reach = (3.8 + step * 0.55) * rangeMult * formReachMult;
    const hitCenter = player.position.clone().addScaledVector(forward, reach * 0.58);

    const weaponLabel = isIrena
      ? this.chaosTimer > 0
        ? '混沌乱舞'
        : form === 'sword'
          ? '創壊・剣'
          : form === 'hammer'
            ? '創壊・大槌'
            : '創壊・槍'
      : undefined;

    const vfxColor = this.chaosTimer > 0 ? '#f5d061' : this.charSpec.accentColor;
    if (isIrena) {
      if (this.chaosTimer > 0) {
        const tilt = step === 0 ? -0.36 : step === 1 ? 0.38 : -0.14;
        vfx.spawnSlashArc(player.position, attackYaw, '#f8fafc', (2.6 + step * 0.4) * rangeMult, 1.05, tilt);
        vfx.spawnSlashArc(player.position, attackYaw, '#f5d061', (2.85 + step * 0.4) * rangeMult, 1.0, -tilt);
        this.fireChaosDanceFeathers(missionTime, player, enemies, vfx, lockedEnemy);
      } else if (form === 'sword') {
        const tilt = step === 0 ? -0.34 : step === 1 ? 0.38 : -0.14;
        vfx.spawnSlashArc(player.position, attackYaw, vfxColor, (2.35 + step * 0.35) * rangeMult, 0.95, tilt);
        if (step === 2) {
          vfx.spawnSlashArc(player.position, attackYaw, '#ffffff', 2.8 * rangeMult, 1.05, 0.34);
        }
      } else if (form === 'hammer') {
        vfx.spawnHammerSlamVfx(player.position, forward, vfxColor, (1.05 + step * 0.14) * rangeMult, player.grounded);
      } else {
        vfx.spawnSpearThrustVfx(player.position, forward, vfxColor, (4.8 + step * 0.75) * rangeMult);
      }
      // Orbiting floating swords automatically fire synchronized follow-ups on melee hits!
      if (step === 0 || step === 2) {
        this.fireOrbitFollowUp(missionTime, player, enemies, vfx, audio, lockedEnemy);
      }
    } else {
      const tilt = step === 0 ? -0.32 : step === 1 ? 0.36 : -0.12;
      vfx.spawnSlashArc(
        player.position,
        attackYaw,
        vfxColor,
        (2.05 + step * 0.32) * rangeMult,
        0.95,
        tilt,
      );
      if (step === 2) {
        vfx.spawnSparkBurst(
          hitCenter.clone().add(new THREE.Vector3(0, 1.25, 0)),
          10,
          vfxColor,
          '#ffffff',
          8,
          2.2,
          0.32,
        );
      }
    }
    audio.playSlash(1.0 + step * 0.14);

    let hitEnemy: EnemyInstance | null = null;
    const isToji = this.charSpec.id === 'toji';
    const tojiDmgMult = isToji && this.tojiStance === 'playful_cloud' ? 1.25 : 1.0;
    const tojiSpear = isToji && this.tojiStance === 'inverted_spear';
    const tojiSoul = isToji && this.tojiStance === 'split_soul';
    const shadowAmbush = this.charSpec.id === 'megumi' && this.megumiShadowAmbushTimer > 0;
    if (tojiSoul) {
      player.velocity.addScaledVector(forward, 2.2);
    }
    for (const e of enemies.getAllTargets()) {
      const dist = e.position.distanceTo(hitCenter);
      if (dist <= reach * 0.88 + e.spec.scale) {
        hitEnemy = e;
        const formDmgMult = isIrena ? (form === 'hammer' ? 1.28 : form === 'spear' ? 1.12 : 1.0) : 1.0;
        const stepMult = (step === 2 ? 1.45 : step === 1 ? 1.15 : 1.0) * formDmgMult;
        const parkourMult = this.charSpec.flightType === 'parkour_master' && (!player.grounded || player.isParkourBoostActive()) ? 1.22 : 1.0;
        const breakRemnantMult = this.hasRemnant('remnant_sukuna') && e.breakTimer > 0 ? 1.2 : 1.0;
        const ambushMult = shadowAmbush ? 1.35 : 1.0;
        const dmg =
          this.charSpec.baseAtk *
          stepMult *
          parkourMult *
          breakRemnantMult *
          tojiDmgMult *
          ambushMult *
          this.getDamageMultiplier(missionTime, true);
        const res = enemies.applyDamage(
          e,
          dmg,
          {
            ignoreDefense:
              Boolean(this.toolSpec.effects.ignoreDefense) ||
              (isIrena && form === 'spear' && step === 2) ||
              tojiSoul,
            breaksShell:
              Boolean(this.toolSpec.effects.stripBarrier) ||
              (isIrena && form === 'hammer') ||
              (isToji && this.tojiStance === 'playful_cloud' && step === 2) ||
              tojiSpear,
            delayDomainPct: (this.toolSpec.effects.delayEnemyDomain ?? 0) + (tojiSpear ? 0.03 : 0),
            stunDuration: step === 2 ? 0.45 : isIrena && form === 'hammer' ? 0.3 : 0,
          },
          audio,
          vfx,
          callbacks.onCutin,
        );
        if (this.charSpec.id === 'sukuna') {
          this.sukunaCleaveStacks = Math.min(10, this.sukunaCleaveStacks + 1);
        }
        this.metrics.recordDamageDealt(res.dealt);
        this.registerHitChain();
        // Stylish air-juggle suspension when fighting airborne!
        if (!player.grounded) {
          player.triggerAirSuspend(0.3);
          enemies.suspendAirborneEnemy(e, 0.42);
        }
        if (isIrena && form === 'sword' && step >= 1 && vfx.getOrbitObjects().length < 8) {
          vfx.spawnCreatedSword(player.position.clone().add(new THREE.Vector3(0, 1.4, 0)), player.yaw, 'orbit');
        }
        if (isIrena && form === 'hammer' && step === 2) {
          enemies.launchEnemy(e, 14.0, 0.5);
          enemies.triggerBreak(e, 1.6, vfx);
          this.triggerCreationResonance(player.position, missionTime, enemies, vfx, audio, callbacks);
        } else {
          enemies.knockbackEnemy(e, forward, step === 2 ? 18 : 6.5, step === 2 ? 7.0 : 0);
        }

        audio.playHit(step === 2);
        if (step === 2) {
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.052);
          player.triggerFovPunch(-4.2, 0.16);
          player.triggerCameraShake(0.28);
        } else {
          player.triggerCameraShake(0.1);
        }
        callbacks.onFloatingDamage(
          e.position.clone().add(new THREE.Vector3(0, 1.8, 0)),
          res.dealt,
          '#f8fafc',
          weaponLabel,
        );

        // CE circulation: melee hits restore CE & build Domain gauge
        if (this.maxCe > 0) this.ce = Math.min(this.maxCe, this.ce + 11);
        this.addDomainGauge(6.5);

        // Chaos Mode delayed spatial shatter follow-up & duration extension on hit!
        if (this.chaosTimer > 0) {
          this.extendChaosDuration(0.4);
          const targetRef = e;
          const followDmg = dmg * 0.45;
          window.setTimeout(() => {
            if (!targetRef.alive) return;
            vfx.spawnSpatialCrack(targetRef.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 1.3, '#f5d061');
            const fRes = enemies.applyDamage(
              targetRef,
              followDmg,
              { ignoreDefense: true, breaksShell: true },
              audio,
              vfx,
              callbacks.onCutin,
            );
            this.metrics.recordDamageDealt(fRes.dealt);
            this.registerHitChain();
            callbacks.onFloatingDamage(
              targetRef.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
              fRes.dealt,
              '#fde047',
              '空間破砕追撃',
            );
          }, 220);
        }

        // Yuji Awakening: every hit automatically triggers Black Flash!
        if (this.charSpec.id === 'yuji' && this.awakeningTimer > 0) {
          this.triggerBlackFlash(e, missionTime, player, enemies, vfx, audio, callbacks);
        }
      }
    }

    if (shadowAmbush && hitEnemy) {
      this.megumiShadowAmbushTimer = 0;
    }

    // Open Black Flash timing window on 3rd combo hit (0.14s base, 0.28s Yuji, x2 on Last Stand)
    if (step === 2 && hitEnemy) {
      if (this.hasRemnant('remnant_yuji') && Math.random() < 0.22) {
        this.triggerBlackFlash(hitEnemy, missionTime, player, enemies, vfx, audio, callbacks);
      }
      const bfMult = this.isLastStandActive() ? 2.0 : 1.0;
      const winDur = Math.max(0.28, this.charSpec.blackFlashWindow * 2.1) * bfMult;
      this.blackFlashWindowDuration = winDur;
      this.blackFlashWindowTimer = winDur;
      this.blackFlashTarget = hitEnemy;
    }
  }

  private triggerBlackFlash(
    target: EnemyInstance,
    missionTime: number,
    player: PlayerController,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    audio: AudioSynth,
    callbacks: CombatCallbacks,
  ): void {
    const bfToolMult = this.toolSpec.effects.blackFlashMult ?? 1.0;
    const bfRemnantMult = this.hasRemnant('remnant_yuji') ? 1.25 : 1.0;
    const dmg =
      this.charSpec.baseAtk * 2.5 * bfToolMult * bfRemnantMult * this.getDamageMultiplier(missionTime, true);
    const res = enemies.applyDamage(
      target,
      dmg,
      { breaksShell: true, ignoreDefense: true, stunDuration: 1.0 },
      audio,
      vfx,
      callbacks.onCutin,
    );
    this.metrics.recordDamageDealt(res.dealt);
    this.metrics.recordBlackFlash();

    // 90ms Hitstop + Black-Crimson Lightning + Camera Shake + FOV Zoom Punch + Zone State
    this.hitstopTimer = 0.09;
    const chained = this.zoneTimer > 0 ? this.blackFlashStreak : 0;
    this.blackFlashStreak = chained + 1;
    const streakStep = Math.min(4, chained);
    this.zoneTimer =
      this.charSpec.id === 'yuji' && this.zoneTimer > 0
        ? Math.min(this.charSpec.zoneDuration + 8, this.zoneTimer + 3.0)
        : this.charSpec.zoneDuration;
    if (this.charSpec.id === 'yuji') {
      for (let i = 0; i < 3; i++) {
        this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - 1.2);
      }
    }
    if (this.maxCe > 0) this.ce = Math.min(this.maxCe, this.ce + 40 + streakStep * 8);
    this.addDomainGauge(30 + streakStep * 5);

    vfx.spawnBlackFlash(target.position.clone().add(new THREE.Vector3(0, 1.5, 0)));
    player.triggerCameraShake(0.55);
    player.triggerFovPunch(-6.5, 0.24);
    audio.playBlackFlash();
    callbacks.onCombatEvent?.({
      kind: 'black_flash',
      label: '黒閃',
      sublabel: 'BLACK FLASH · ZONE',
      color: '#ef4444',
    });
    callbacks.onFloatingDamage(
      target.position.clone().add(new THREE.Vector3(0, 2.4, 0)),
      res.dealt,
      '#ef4444',
      '黒閃 BLACK FLASH',
      true,
    );
    callbacks.onCutin('空間の歪み・ゾーン突入', '黒閃', '#dc2626');
  }

  private activateUltimate(
    player: PlayerController,
    domain: DomainSystem,
    vfx: VfxSystem,
    audio: AudioSynth,
    callbacks: CombatCallbacks,
  ): void {
    this.domainGauge = 0;

    // Case A: Domain User (Megumi / Gojo / Sukuna)
    if (this.charSpec.domain) {
      this.metrics.recordDomainExpanded();
      player.triggerFovPunch(8.5, 0.35);
      callbacks.onCombatEvent?.({
        kind: 'domain',
        label: this.charSpec.domain.name,
        color: this.charSpec.accentColor,
      });
      const outcome = domain.activatePlayerDomain(
        this.charSpec.domain,
        player.position,
        this.refinementLv,
        this.zoneTimer > 0,
        audio,
      );
      if (outcome === 'clash_started') {
        callbacks.onCutin('領域の押し合い発生！', `${this.charSpec.domain.name} vs 敵領域`, this.charSpec.accentColor);
      } else {
        callbacks.onCutin(this.charSpec.domain.subtitle, this.charSpec.domain.name, this.charSpec.accentColor);
      }
      return;
    }

    // Case B: Irena Chaos Mode — dramatic 3.2s transformation sequence, then 45s Chaos Mode + enemy domain shatter!
    if (this.charSpec.chaosMode) {
      this.chaosTransformTimer = this.chaosTransformDuration;
      this.chaosTransformPulseTimer = 0.22;
      player.chaosTransformProgress = 0.01;
      vfx.spawnChaosTransformPulse(player.position, 0.05);
      player.triggerCameraShake(0.24);
      player.triggerFovPunch(-4.0, 0.45);
      audio.playChaosTransformStart();
      callbacks.onCutin('創壊極限・顕現開始', '混沌（カオス）変身', '#f5d061');
      return;
    }

    // Case C: Awakening (Yuji Black Flash Awakening / Toji Inventory Full Arsenal)
    if (this.charSpec.awakening) {
      this.awakeningTimer = this.charSpec.awakening.duration;
      vfx.spawnBlackFlash(player.position.clone().add(new THREE.Vector3(0, 1.4, 0)));
      player.triggerFovPunch(7.0, 0.3);
      callbacks.onCombatEvent?.({
        kind: 'domain',
        label: this.charSpec.awakening.name,
        color: this.charSpec.accentColor,
      });
      audio.playDomainExpand(false);
      callbacks.onCutin('切り札発動', this.charSpec.awakening.name, this.charSpec.accentColor);
    }
  }

  private resolveProjectilesAndHazards(
    dt: number,
    missionTime: number,
    player: PlayerController,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    domain: DomainSystem,
    audio: AudioSynth,
    callbacks: CombatCallbacks,
  ): void {
    const playerCenter = player.position.clone().add(new THREE.Vector3(0, 1.2, 0));

    // Projectiles
    for (let i = vfx.projectiles.length - 1; i >= 0; i--) {
      const p = vfx.projectiles[i];
      if (p.owner === 'player') {
        let consumed = false;
        for (const e of enemies.getAllTargets()) {
          if (p.hitIds.has(e.id)) continue;
          const eCenter = e.position.clone().add(new THREE.Vector3(0, 1.3 * e.spec.scale, 0));
          if (p.position.distanceTo(eCenter) <= p.radius + 0.9 * e.spec.scale) {
            p.hitIds.add(e.id);
            const res = enemies.applyDamage(
              e,
              p.damage,
              {
                ignoreDefense: Boolean(this.toolSpec.effects.ignoreDefense),
                breaksShell: Boolean(this.toolSpec.effects.stripBarrier),
                delayDomainPct: this.toolSpec.effects.delayEnemyDomain,
              },
              audio,
              vfx,
              callbacks.onCutin,
            );
            this.metrics.recordDamageDealt(res.dealt);
            this.registerHitChain();
            if (this.chaosTimer > 0) {
              this.extendChaosDuration(0.2);
            }
            callbacks.onFloatingDamage(eCenter.add(new THREE.Vector3(0, 0.7, 0)), res.dealt, p.color, p.label);
            audio.playHit(false);
            if (!p.piercing) {
              p.onExpire?.(p.position);
              vfx.removeProjectileById(p.id);
              consumed = true;
              break;
            }
          }
        }
        if (consumed) continue;
      } else {
        // Enemy projectile hitting player
        if (p.position.distanceTo(playerCenter) <= p.radius + 0.65) {
          this.receivePlayerDamage(
            p.damage,
            p.label ?? '呪霊術式',
            { isEnemySkill: p.isEnemySkill },
            player,
            enemies,
            vfx,
            domain,
            audio,
            callbacks,
          );
          p.onExpire?.(p.position);
          vfx.removeProjectileById(p.id);
        }
      }
    }

    // Hazards
    for (const h of vfx.hazards) {
      if (h.elapsed < h.delay) continue;

      if (h.kind === 'gravity_blue' && h.owner === 'player') {
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.45;
          for (const e of enemies.getAllTargets()) {
            if (e.position.distanceTo(h.position) <= h.radius) {
              if (!e.spec.isDummy) {
                e.position.lerp(h.position.clone().setY(e.position.y), 0.25);
              }
              const res = enemies.applyDamage(e, h.damage, {}, audio, vfx, callbacks.onCutin);
              this.metrics.recordDamageDealt(res.dealt);
              callbacks.onFloatingDamage(e.position.clone().add(new THREE.Vector3(0, 2, 0)), res.dealt, '#38bdf8', '蒼');
            }
          }
        }
        continue;
      }

      if (h.kind === 'flower_field' && h.owner === 'enemy') {
        if (player.position.distanceTo(h.position) <= h.radius) {
          this.flowerDebuffTimer = 0.8;
        }
        continue;
      }

      if (!h.triggered) {
        h.triggered = true;
        h.onDetonate?.();
        if (h.kind === 'meteor') {
          vfx.spawnExplosion(h.position, '#ff5500', h.radius, 0.85);
          audio.playExplosion(1.4);
          player.triggerCameraShake(0.65);
          // Rooftop evasion works: check 3D distance including Y!
          if (player.position.distanceTo(h.position) <= h.radius) {
            this.receivePlayerDamage(h.damage, '極ノ番「隕」', { isEnemySkill: true }, player, enemies, vfx, domain, audio, callbacks);
          }
        } else if (h.kind === 'volcano' || h.kind === 'roots') {
          vfx.spawnExplosion(h.position, h.kind === 'volcano' ? '#ff5500' : '#22c55e', h.radius, 0.45);
          if (player.position.distanceTo(h.position) <= h.radius) {
            this.receivePlayerDamage(
              h.damage,
              h.kind === 'volcano' ? '火山噴火' : '呪木の根',
              { isEnemySkill: true },
              player,
              enemies,
              vfx,
              domain,
              audio,
              callbacks,
            );
          }
        } else if (h.kind === 'world_slash' && h.direction) {
          const seg = player.position.clone().sub(h.position);
          const proj = seg.dot(h.direction);
          if (proj >= 0 && proj <= 38) {
            const perpSq = seg.lengthSq() - proj * proj;
            if (perpSq <= h.radius * h.radius) {
              this.receivePlayerDamage(
                h.damage,
                '世界を断つ斬撃',
                { isEnemySkill: true },
                player,
                enemies,
                vfx,
                domain,
                audio,
                callbacks,
              );
            }
          }
        }
      }
    }

    // Silence unused warning
    void missionTime;
  }

  private fireChaosDanceFeathers(
    missionTime: number,
    player: PlayerController,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    lockedEnemy: EnemyInstance | null,
  ): void {
    let target = lockedEnemy && lockedEnemy.alive ? lockedEnemy : null;
    if (!target) {
      let bestDist = 32;
      for (const e of enemies.getAllTargets()) {
        const d = e.position.distanceTo(player.position);
        if (d < bestDist) {
          bestDist = d;
          target = e;
        }
      }
    }

    const aimDir = target
      ? target.position.clone().add(new THREE.Vector3(0, 1.3, 0)).sub(player.position.clone().add(new THREE.Vector3(0, 1.5, 0))).normalize()
      : player.getCameraAimDirection();
    const right = new THREE.Vector3(-aimDir.z, 0, aimDir.x);
    if (right.lengthSq() < 0.01) right.set(1, 0, 0);
    right.normalize();

    const dmg = this.charSpec.baseAtk * 0.42 * this.getDamageMultiplier(missionTime, false);
    const targetRef = target;
    for (let idx = 0; idx < 2; idx++) {
      const side = idx === 0 ? -1 : 1;
      const startPos = player.position
        .clone()
        .add(new THREE.Vector3(0, 1.55, 0))
        .addScaledVector(right, side * 0.9);
      const spreadDir = aimDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), side * 0.14);
      const feather = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 1.05, 4),
        new THREE.MeshBasicMaterial({ color: idx === 0 ? '#f8fafc' : '#f5d061' }),
      );
      feather.rotation.x = Math.PI / 2;
      feather.position.copy(startPos);

      vfx.spawnProjectile({
        owner: 'player',
        kind: 'chaos_feather',
        mesh: feather,
        position: startPos,
        velocity: spreadDir.multiplyScalar(42),
        radius: 1.1,
        damage: dmg,
        life: 0.85,
        homingTargetPos: targetRef
          ? () => (targetRef.alive ? targetRef.position.clone().add(new THREE.Vector3(0, 1.3, 0)) : null)
          : undefined,
        color: idx === 0 ? '#f8fafc' : '#fde047',
        trailColor: idx === 0 ? '#ffffff' : '#f5d061',
        label: '混沌羽刃',
      });
    }
  }

  private triggerChaosFinale(
    missionTime: number,
    player: PlayerController,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    audio: AudioSynth,
    callbacks: CombatCallbacks,
  ): void {
    this.chaosTimer = 0;
    this.chaosBonusExtended = 0;
    player.chaosVisualActive = false;
    player.chaosTransformProgress = 0;

    player.launchSkyward(12.0);
    player.triggerCameraShake(0.85);
    player.triggerFovPunch(9.0, 0.4);
    player.triggerCameraZoomOut(5.5, 1.4);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
    vfx.spawnChaosTransformFinish(player.position);
    vfx.spawnShockwave(player.position, '#f5d061', 1.0, 22, 0.55, true);
    vfx.spawnSpatialCrack(player.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 3.2, '#f5d061');
    audio.playDomainExpand(false);
    audio.playGlassShatter();
    callbacks.onCombatEvent?.({ kind: 'chaos', label: '終焉ノ翼', color: '#f5d061' });
    callbacks.onCutin('創壊極限・終焉', '終焉ノ翼（カオス・フィナーレ）', '#f5d061');

    const finaleDmg = this.charSpec.baseAtk * 5.2 * this.getDamageMultiplier(missionTime, false);
    for (const e of enemies.getAllTargets()) {
      if (e.position.distanceTo(player.position) <= 20 + e.spec.scale) {
        const res = enemies.applyDamage(
          e,
          finaleDmg,
          { breaksShell: true, ignoreDefense: true, stunDuration: 2.0 },
          audio,
          vfx,
          callbacks.onCutin,
        );
        this.metrics.recordDamageDealt(res.dealt);
        this.registerHitChain();
        enemies.launchEnemy(e, 14.0, 0.55);
        callbacks.onFloatingDamage(
          e.position.clone().add(new THREE.Vector3(0, 2.3, 0)),
          res.dealt,
          '#f5d061',
          '終焉ノ翼',
          true,
        );
      }
    }
  }

  private triggerCreationResonance(
    center: THREE.Vector3,
    missionTime: number,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    audio: AudioSynth,
    callbacks: CombatCallbacks,
  ): void {
    const planted = vfx.getPlantedObjects();
    if (planted.length === 0) return;

    const mult = this.getDamageMultiplier(missionTime, false);
    let prevPos: THREE.Vector3 | null = null;
    let resCount = 0;

    for (const obj of planted) {
      if (obj.position.distanceTo(center) <= 16) {
        resCount++;
        if (resCount <= 3) {
          vfx.spawnChainResonanceArc(prevPos ?? center, obj.position, '#fde047');
          vfx.spawnShockwave(obj.position, '#f5d061', 0.45, 5.8, 0.36, true);
        }
        prevPos = obj.position;

        for (const e of enemies.getAllTargets()) {
          if (e.position.distanceTo(obj.position) <= 6.2 + e.spec.scale) {
            const r = enemies.applyDamage(
              e,
              this.charSpec.baseAtk * 0.72 * mult,
              { ignoreDefense: true, breaksShell: true },
              audio,
              vfx,
              callbacks.onCutin,
            );
            this.metrics.recordDamageDealt(r.dealt);
            this.registerHitChain();
            callbacks.onFloatingDamage(
              e.position.clone().add(new THREE.Vector3(0, 2.0, 0)),
              r.dealt,
              '#fde047',
              '創壊共鳴',
            );
          }
        }
      }
    }

    if (resCount >= 2) {
      callbacks.onFloatingDamage(
        center.clone().add(new THREE.Vector3(0, 2.6, 0)),
        0,
        '#fde047',
        `連鎖共鳴 ×${resCount}`,
        true,
      );
    }
  }
}
