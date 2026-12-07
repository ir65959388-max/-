import * as THREE from 'three';
import { getEnemyById, type EnemySpec } from '../data';
import type { PhysicsAABB } from '../world/PhysicsAABB';
import type { AudioSynth } from '../core/AudioSynth';
import { removeAndDispose } from '../core/ResourceDisposal';
import type { VfxSystem } from '../combat/VfxSystem';
import type { DomainSystem } from '../combat/DomainSystem';
import { buildEnemyModel, type EnemyVisualRig } from './CharacterModels';

export interface EnemyInstance {
  id: number;
  spec: EnemySpec;
  displayName: string;
  rig: EnemyVisualRig;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  hp: number;
  maxHp: number;
  alive: boolean;
  stunTimer: number;
  attackCooldown: number;
  domainCooldown: number;
  domainUsedOnce: boolean;
  shellIntact: boolean;
  phase2: boolean;
  hitFlashTimer: number;
  windupFlashTimer: number;
  windupFlashColor: 'gold' | 'red';
  breakTimer: number;
  lastAttack: string | null;
  telegraphWarning: string | null;
  telegraphTimer: number;
  airJuggleTimer: number;
}

const HEAVY_ULTIMATES = new Set([
  'maximum_meteor',
  'boss_fuga',
  'world_cutting_slash',
  'flower_field_debuff',
  'summon_transfigured',
  'gojo_hollow_purple',
]);

const MELEE_ATTACKS = new Set([
  'melee_swipe',
  'heavy_slam',
  'wooden_slam',
  'boss_cleave',
  'morph_blade_hammer',
  'lunge_strike',
  'high_speed_rush',
  'yuji_divergent_combo',
  'yuji_black_flash_dash',
  'megumi_shadow_strike',
  'toji_playful_smash',
  'toji_chain_pull',
]);

const RANGED_ATTACKS = new Set([
  'curse_bolt',
  'curse_beam',
  'pure_ce_beam',
  'omni_ce_orbs',
  'ember_insects',
  'volcano_eruption',
  'cursed_roots',
  'boss_dismantle',
  'dual_dismantle',
  'mahito_clone',
  'megumi_nue_bolt',
  'gojo_blue_pull',
  'gojo_red_blast',
  'gojo_hollow_purple',
]);

const PHASE2_SIGNATURE_MOVES = new Set([
  'maximum_meteor',
  'boss_fuga',
  'world_cutting_slash',
  'volcano_eruption',
  'cursed_roots',
  'mahito_clone',
  'dual_dismantle',
  'yuji_black_flash_dash',
  'megumi_nue_bolt',
  'toji_playful_smash',
  'gojo_hollow_purple',
]);

export function selectEnemyAttack(
  spec: Pick<EnemySpec, 'attacks' | 'isBoss'>,
  dist: number,
  phase2: boolean,
  lastAttack: string | null,
  rand: () => number = Math.random,
): string | null {
  const { attacks } = spec;
  if (attacks.length === 0) return null;
  if (attacks.length === 1) return attacks[0];

  const weights = attacks.map((atk) => {
    if (atk === lastAttack) {
      return HEAVY_ULTIMATES.has(atk) ? 0 : 0.2;
    }
    let w = 1.0;
    if (dist <= 8.5 && MELEE_ATTACKS.has(atk)) {
      w *= 2.0;
    } else if (dist > 11) {
      if (RANGED_ATTACKS.has(atk)) {
        w *= 2.0;
      } else if (MELEE_ATTACKS.has(atk)) {
        w *= 0.45;
      }
    }
    if (phase2 && (spec.isBoss || PHASE2_SIGNATURE_MOVES.has(atk)) && PHASE2_SIGNATURE_MOVES.has(atk)) {
      w *= 1.45;
    }
    return w;
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    return attacks.find((atk) => atk !== lastAttack) ?? attacks[0];
  }

  let threshold = Math.min(0.999999, Math.max(0, rand())) * totalWeight;
  for (let i = 0; i < attacks.length; i++) {
    threshold -= weights[i];
    if (threshold <= 0) {
      return attacks[i];
    }
  }
  return attacks[attacks.length - 1];
}

export class EnemyAIManager {
  public enemies: EnemyInstance[] = [];
  private nextId = 1;
  private scene: THREE.Scene;
  private shadowTex: THREE.CanvasTexture;
  private isSoftwareGl: boolean;

  constructor(scene: THREE.Scene, shadowTex: THREE.CanvasTexture, isSoftwareGl: boolean) {
    this.scene = scene;
    this.shadowTex = shadowTex;
    this.isSoftwareGl = isSoftwareGl;
  }

  public spawn(enemyId: string, pos: [number, number, number]): EnemyInstance {
    const spec = getEnemyById(enemyId);
    const rig = buildEnemyModel(
      spec.id,
      spec.color,
      spec.accentColor,
      spec.scale,
      this.shadowTex,
      this.isSoftwareGl,
    );
    rig.root.position.set(pos[0], pos[1], pos[2]);
    this.scene.add(rig.root);

    const scaledMaxHp = spec.isBoss && !spec.isDummy ? Math.round(spec.maxHp * 2.5) : spec.maxHp;
    const inst: EnemyInstance = {
      id: this.nextId++,
      spec,
      displayName: spec.name,
      rig,
      position: rig.root.position,
      velocity: new THREE.Vector3(),
      hp: scaledMaxHp,
      maxHp: scaledMaxHp,
      alive: true,
      stunTimer: 0,
      attackCooldown: 1.4 + Math.random() * 0.9,
      domainCooldown: 0,
      domainUsedOnce: false,
      shellIntact: Boolean(spec.hasHardShell),
      phase2: false,
      hitFlashTimer: 0,
      windupFlashTimer: 0,
      windupFlashColor: 'red',
      breakTimer: 0,
      lastAttack: null,
      telegraphWarning: null,
      telegraphTimer: 0,
      airJuggleTimer: 0,
    };
    this.enemies.push(inst);
    return inst;
  }

  public launchEnemy(enemy: EnemyInstance, vy: number, airSuspendSec = 0.45): void {
    if (!enemy.alive || enemy.spec.isDummy) return;
    enemy.velocity.y = Math.max(enemy.velocity.y, vy);
    enemy.airJuggleTimer = Math.max(enemy.airJuggleTimer, airSuspendSec);
    enemy.stunTimer = Math.max(enemy.stunTimer, 0.55);
  }

  public knockbackEnemy(
    enemy: EnemyInstance,
    dir: THREE.Vector3,
    horizontalForce: number,
    upwardLift = 0,
  ): void {
    if (!enemy.alive || enemy.spec.isDummy) return;
    const isBrokenBoss = enemy.spec.isBoss && enemy.breakTimer > 0;
    const scale = enemy.spec.isBoss && !isBrokenBoss ? 0.35 : 1.0;
    const h = horizontalForce * scale;
    const nx = dir.x;
    const nz = dir.z;
    const len = Math.hypot(nx, nz) || 1;
    enemy.velocity.x = (nx / len) * h;
    enemy.velocity.z = (nz / len) * h;
    if (upwardLift > 0 && (!enemy.spec.isBoss || isBrokenBoss)) {
      enemy.velocity.y = Math.max(enemy.velocity.y, upwardLift);
      enemy.airJuggleTimer = Math.max(enemy.airJuggleTimer, 0.42);
    }
    if (h >= 10 && (!enemy.spec.isBoss || isBrokenBoss)) {
      enemy.stunTimer = Math.max(enemy.stunTimer, 0.36);
    }
  }

  public suspendAirborneEnemy(enemy: EnemyInstance, duration = 0.35): void {
    if (!enemy.alive || enemy.spec.isDummy) return;
    if (enemy.position.y > 0.45) {
      enemy.velocity.y = Math.max(enemy.velocity.y, 2.2);
      enemy.airJuggleTimer = Math.max(enemy.airJuggleTimer, duration);
    }
  }

  public clearNonDummyEnemies(): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.spec.isDummy) {
        removeAndDispose(this.scene, e.rig.root);
        this.enemies.splice(i, 1);
      }
    }
  }

  public getBoss(): EnemyInstance | null {
    return this.enemies.find((e) => e.alive && e.spec.isBoss) ?? null;
  }

  public getAliveCombatEnemies(): EnemyInstance[] {
    return this.enemies.filter((e) => e.alive && !e.spec.isDummy);
  }

  public getAllTargets(): EnemyInstance[] {
    return this.enemies.filter((e) => e.alive);
  }

  public triggerBreak(
    enemy: EnemyInstance,
    duration = 2.6,
    vfx?: VfxSystem,
    audio?: AudioSynth,
  ): void {
    if (!enemy.alive || enemy.spec.isDummy) return;
    enemy.breakTimer = Math.max(enemy.breakTimer, duration);
    enemy.stunTimer = Math.max(enemy.stunTimer, duration);
    enemy.telegraphTimer = 0;
    enemy.telegraphWarning = null;
    enemy.windupFlashTimer = 0;
    if (vfx) {
      vfx.spawnSpatialCrack(enemy.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 2.0, '#fbbf24');
      vfx.spawnSparkBurst(enemy.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 18, '#fbbf24', '#ffffff', 12, 6.0, 0.45);
    }
    if (audio) {
      audio.playGlassShatter();
    }
  }

  public applyDamage(
    enemy: EnemyInstance,
    rawDamage: number,
    options: {
      ignoreDefense?: boolean;
      breaksShell?: boolean;
      delayDomainPct?: number;
      stunDuration?: number;
      isPositiveEnergy?: boolean;
    },
    audio: AudioSynth,
    vfx: VfxSystem,
    onCutin: (subtitle: string, title: string, accent: string) => void,
  ): { dealt: number; killed: boolean; brokeShell: boolean } {
    if (!enemy.alive) return { dealt: 0, killed: false, brokeShell: false };

    let dmg = rawDamage;
    let brokeShell = false;

    // Hanami's Hard Shell reduces damage by 55% unless bypassed/broken
    if (enemy.shellIntact) {
      if (options.breaksShell) {
        enemy.shellIntact = false;
        brokeShell = true;
        if (enemy.rig.shellMesh) enemy.rig.shellMesh.visible = false;
        enemy.breakTimer = Math.max(enemy.breakTimer, 2.6);
        enemy.stunTimer = Math.max(enemy.stunTimer, 2.8);
        vfx.spawnSpatialCrack(enemy.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 2.2, '#22c55e');
        audio.playGlassShatter();
        onCutin('外殻粉砕・BREAK', `${enemy.displayName} の硬質外殻を破壊！`, '#22c55e');
      } else if (!options.ignoreDefense) {
        dmg *= 0.45;
      }
    }

    if (enemy.breakTimer > 0) {
      dmg *= 1.4;
    }

    // Positive Energy (RCT) instant exorcism on minor curses, heavy bonus on boss curses
    if (options.isPositiveEnergy && enemy.spec.isCurse && !enemy.spec.isDummy) {
      if (!enemy.spec.isBoss) {
        dmg = enemy.hp + 999;
      } else {
        dmg *= 1.65;
        enemy.stunTimer = Math.max(enemy.stunTimer, 1.2);
      }
    }

    const dealt = Math.max(1, Math.round(dmg));
    enemy.hitFlashTimer = 0.14;

    if (options.delayDomainPct && enemy.domainCooldown > 0) {
      enemy.domainCooldown += 5.5 * options.delayDomainPct;
    }
    if (options.stunDuration && !enemy.spec.isDummy) {
      enemy.stunTimer = Math.max(enemy.stunTimer, options.stunDuration);
    }

    // Training dummy never dies
    if (enemy.spec.isDummy) {
      return { dealt, killed: false, brokeShell };
    }

    enemy.hp = Math.max(0, enemy.hp - dealt);

    // Mahito transforms into Instant Spirit Body of Distorted Killing (遍殺即霊体) at <= 50% HP
    if (
      enemy.spec.transformsAtHalfHp &&
      !enemy.phase2 &&
      enemy.hp > 0 &&
      enemy.hp <= enemy.maxHp * 0.5
    ) {
      enemy.phase2 = true;
      enemy.displayName = enemy.spec.phase2Name ?? '真人・遍殺即霊体';
      if (enemy.rig.phase2ArmorGroup) {
        enemy.rig.phase2ArmorGroup.visible = true;
      }
      vfx.spawnExplosion(enemy.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '#38bdf8', 5.5, 0.7);
      audio.playDomainExpand(true);
      onCutin('魂の本質・変身', '遍殺即霊体', '#38bdf8');
    }

    if (enemy.hp <= 0) {
      enemy.alive = false;
      vfx.spawnExplosion(
        enemy.position.clone().add(new THREE.Vector3(0, 1.4, 0)),
        enemy.spec.accentColor,
        enemy.spec.isBoss ? 7.5 : 3.2,
        0.65,
      );
      audio.playExplosion(enemy.spec.isBoss ? 1.25 : 0.7);
      removeAndDispose(this.scene, enemy.rig.root);
      return { dealt, killed: true, brokeShell };
    }

    return { dealt, killed: false, brokeShell };
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    tauntPos: THREE.Vector3 | null,
    zaneiActive: boolean,
    aggroMultiplier: number,
    physics: PhysicsAABB,
    vfx: VfxSystem,
    domainSystem: DomainSystem,
    audio: AudioSynth,
    callbacks: {
      onEnemyMeleeHit: (damage: number, label: string, isSkill: boolean) => void;
      onCutin: (subtitle: string, title: string, accent: string) => void;
    },
    freezeAi = false,
  ): void {
    const isUnlimitedVoidActive =
      domainSystem.activeDomain?.owner === 'player' &&
      domainSystem.activeDomain.id === 'unlimited_void';

    for (const e of this.enemies) {
      if (!e.alive) continue;

      // Always show subtle enemy foot ring so enemies never blend into dark terrain; brighten on Zanei
      const zMat = e.rig.zaneiHighlight.material as THREE.MeshBasicMaterial;
      zMat.opacity = e.spec.isDummy ? 0 : zaneiActive ? 0.85 : 0.34;
      if (zaneiActive) e.rig.zaneiHighlight.rotation.z = elapsed * 2.2;

      // Hit flash feedback
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        for (const m of e.rig.hitFlashMats) {
          m.emissiveIntensity = e.hitFlashTimer > 0 ? 1.35 : 0.62;
        }
      }

      if (e.telegraphTimer > 0) {
        e.telegraphTimer = Math.max(0, e.telegraphTimer - dt);
        if (e.telegraphTimer <= 0) e.telegraphWarning = null;
      }

      if (e.windupFlashTimer > 0) {
        e.windupFlashTimer = Math.max(0, e.windupFlashTimer - dt);
      }

      if (e.breakTimer > 0) {
        e.breakTimer = Math.max(0, e.breakTimer - dt);
      }

      if (e.rig.hitFlashMats.length > 0 && e.hitFlashTimer <= 0) {
        const pulse = e.windupFlashTimer > 0 ? 0.5 + 0.5 * Math.sin(elapsed * 26) : 0;
        for (const m of e.rig.hitFlashMats) {
          if (!m.userData.baseEmissive) {
            m.userData.baseEmissive = m.emissive.clone();
          }
          const baseEm = m.userData.baseEmissive as THREE.Color;
          if (e.windupFlashTimer > 0) {
            m.emissive.set(e.windupFlashColor === 'gold' ? '#fbbf24' : '#ef4444');
            m.emissiveIntensity = 0.8 + pulse * 1.15;
          } else {
            m.emissive.copy(baseEm);
            m.emissiveIntensity = 0.62;
          }
        }
      }

      if (e.airJuggleTimer > 0) {
        e.airJuggleTimer = Math.max(0, e.airJuggleTimer - dt);
      }

      if (e.spec.isDummy) {
        // Gentle idle bob
        e.rig.bodyGroup.rotation.y = Math.sin(elapsed * 0.8) * 0.08;
        continue;
      }

      // Unlimited Void completely stuns all enemies!
      if (isUnlimitedVoidActive) {
        e.stunTimer = Math.max(e.stunTimer, 0.5);
      }

      // When stunned or AI-frozen in Free Battle, still integrate air-juggle gravity & ground collisions!
      if (e.stunTimer > 0 || freezeAi) {
        if (e.stunTimer > 0) {
          e.stunTimer = Math.max(0, e.stunTimer - dt);
          e.rig.bodyGroup.position.x = Math.sin(elapsed * 40) * 0.08;
        } else {
          e.rig.bodyGroup.position.x = 0;
        }
        e.rig.bodyGroup.rotation.x = e.breakTimer > 0 ? 0.28 : 0;
        e.velocity.x *= Math.exp(-6 * dt);
        e.velocity.z *= Math.exp(-6 * dt);
        const grav = e.airJuggleTimer > 0 ? 7.5 : 34;
        const prevY = e.position.y;
        e.velocity.y -= grav * dt;
        e.position.addScaledVector(e.velocity, dt);
        const col = physics.resolveActor(e.position, e.velocity, prevY, 0.7 * e.spec.scale);
        e.rig.contactShadow.position.y = Math.max(0.04, col.groundY - e.position.y + 0.04);
        continue;
      } else {
        e.rig.bodyGroup.position.x = 0;
        e.rig.bodyGroup.rotation.x = 0;
      }

      if (domainSystem.clash?.active) continue;

      if (e.domainCooldown > 0) {
        e.domainCooldown = Math.max(0, e.domainCooldown - dt);
      }

      // Boss Domain Expansion check (triggers at <= 50% HP and re-expands every 35-45s)
      if (
        e.spec.isBoss &&
        e.spec.domain &&
        e.hp <= e.maxHp * 0.5 &&
        e.domainCooldown <= 0 &&
        !domainSystem.activeDomain
      ) {
        e.domainUsedOnce = true;
        e.domainCooldown = e.spec.domain.cooldown;
        domainSystem.activateEnemyDomain(e.spec.domain, e.id, e.position, audio);
        callbacks.onCutin(
          e.spec.domain.openBarrier ? '閉じない領域展開' : '敵・領域展開',
          e.spec.domain.name,
          e.spec.accentColor,
        );
        e.attackCooldown = 2.0;
        continue;
      }

      const targetPos = tauntPos ?? playerPos;
      const toTarget = targetPos.clone().sub(e.position);
      const horizDist = Math.hypot(toTarget.x, toTarget.z);
      const faceYaw = Math.atan2(toTarget.x, toTarget.z);
      e.rig.root.rotation.y = faceYaw;

      // Movement toward target
      const desiredRange = e.spec.isBoss ? (e.phase2 ? 3.5 : 8.5) : 3.2;
      const spd = e.spec.speed * (e.phase2 ? 1.38 : 1.0) * aggroMultiplier;
      if (horizDist > desiredRange && horizDist < 95) {
        const dirX = toTarget.x / horizDist;
        const dirZ = toTarget.z / horizDist;
        e.velocity.x = dirX * spd;
        e.velocity.z = dirZ * spd;
      } else {
        e.velocity.x *= 0.85;
        e.velocity.z *= 0.85;
      }

      // Gravity + AABB ground/rooftop resolution
      const prevY = e.position.y;
      e.velocity.y -= 36 * dt;
      e.position.addScaledVector(e.velocity, dt);
      const col = physics.resolveActor(e.position, e.velocity, prevY, 0.7 * e.spec.scale);
      e.rig.contactShadow.position.y = Math.max(0.04, col.groundY - e.position.y + 0.04);

      // Archetype-specific eerie Cursed Spirit animation & miasma rotation
      const phase = elapsed + e.id * 1.37;
      if (e.rig.curseAuraGroup) {
        e.rig.curseAuraGroup.rotation.y = elapsed * 1.45 * (e.id % 2 === 0 ? 1 : -1);
      }
      if (e.rig.wingPair) {
        const buzz = Math.sin(elapsed * 34 + e.id) * 0.65;
        e.rig.wingPair[0].rotation.y = -0.3 + buzz;
        e.rig.wingPair[1].rotation.y = 0.3 - buzz;
      }

      if (e.rig.animStyle === 'flyhead') {
        e.rig.bodyGroup.position.y = e.rig.hoverHeight + Math.sin(phase * 5.2) * 0.24;
        e.rig.bodyGroup.rotation.z = Math.sin(phase * 3.8) * 0.16;
        e.rig.leftArm.rotation.x = Math.sin(phase * 9) * 0.45;
        e.rig.rightArm.rotation.x = -Math.sin(phase * 9) * 0.45;
      } else if (e.rig.animStyle === 'wraith') {
        e.rig.bodyGroup.position.y = e.rig.hoverHeight + Math.sin(phase * 2.8) * 0.22;
        e.rig.bodyGroup.rotation.z = Math.sin(phase * 2.1) * 0.12;
        e.rig.leftArm.rotation.x = -0.25 + Math.sin(phase * 4.2) * 0.38;
        e.rig.rightArm.rotation.x = -0.25 - Math.sin(phase * 4.2) * 0.38;
      } else if (e.rig.animStyle === 'transfigured') {
        // Spasmodic, uncanny twitching rush
        const twitch = Math.sin(phase * 15) * 0.14;
        e.rig.bodyGroup.position.y = Math.abs(Math.sin(phase * 8)) * 0.14;
        e.rig.bodyGroup.rotation.z = twitch;
        e.rig.leftArm.rotation.x = -0.4 + Math.sin(phase * 11) * 0.65;
        e.rig.rightArm.rotation.x = Math.cos(phase * 13) * 0.7;
      } else if (e.rig.animStyle === 'abomination') {
        e.rig.bodyGroup.position.y = Math.abs(Math.sin(phase * 3.2)) * 0.12;
        e.rig.bodyGroup.rotation.z = Math.sin(phase * 2.4) * 0.08;
        e.rig.leftArm.rotation.x = Math.sin(phase * 3.6) * 0.42;
        e.rig.rightArm.rotation.x = -Math.sin(phase * 3.6) * 0.42;
        if (e.rig.extraLeftArm && e.rig.extraRightArm) {
          e.rig.extraLeftArm.rotation.x = -0.35 + Math.cos(phase * 6.5) * 0.45;
          e.rig.extraRightArm.rotation.x = -0.35 - Math.cos(phase * 6.5) * 0.45;
        }
      } else {
        e.rig.bodyGroup.position.y = Math.sin(phase * 2.6) * 0.05;
        e.rig.leftArm.rotation.x = Math.sin(elapsed * 4 + e.id) * 0.35;
        e.rig.rightArm.rotation.x = -Math.sin(elapsed * 4 + e.id) * 0.35;
        if (e.rig.extraLeftArm && e.rig.extraRightArm) {
          e.rig.extraLeftArm.rotation.x = Math.cos(elapsed * 5) * 0.45;
          e.rig.extraRightArm.rotation.x = -Math.cos(elapsed * 5) * 0.45;
        }
      }

      // Attack Execution
      e.attackCooldown -= dt * aggroMultiplier * (e.phase2 ? 1.3 : 1.0);
      if (e.attackCooldown <= 0 && horizDist < 52 && e.spec.attacks.length > 0) {
        const atk = selectEnemyAttack(e.spec, horizDist, e.phase2, e.lastAttack);
        if (atk) {
          e.lastAttack = atk;
          this.executeEnemyAttack(e, atk, targetPos, horizDist, vfx, audio, callbacks);
        }
      }
    }
  }

  private executeEnemyAttack(
    e: EnemyInstance,
    atk: string,
    targetPos: THREE.Vector3,
    dist: number,
    vfx: VfxSystem,
    audio: AudioSynth,
    callbacks: {
      onEnemyMeleeHit: (damage: number, label: string, isSkill: boolean) => void;
      onCutin: (subtitle: string, title: string, accent: string) => void;
    },
  ): void {
    const origin = e.position.clone().add(new THREE.Vector3(0, 1.5 * e.spec.scale, 0));
    const dir = targetPos.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(origin).normalize();
    const bossAtkMult = e.spec.isBoss && !e.spec.isDummy ? 1.5 : 1.0;
    const baseAtk = e.spec.atk * bossAtkMult * (e.phase2 ? 1.28 : 1.0);
    e.windupFlashColor = HEAVY_ULTIMATES.has(atk) ? 'gold' : 'red';

    const fireOrb = (
      speed: number,
      radius: number,
      damage: number,
      color: string,
      label: string,
      dirVec: THREE.Vector3,
      homing = false,
    ) => {
      const mesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(radius, 1),
        new THREE.MeshBasicMaterial({ color }),
      );
      mesh.position.copy(origin);
      vfx.spawnProjectile({
        owner: 'enemy',
        kind: atk,
        mesh,
        position: origin.clone(),
        velocity: dirVec.clone().multiplyScalar(speed),
        radius: radius + 0.55,
        damage,
        life: 3.4,
        color,
        label,
        isEnemySkill: true,
        homingTargetPos: homing ? () => targetPos : undefined,
      });
    };

    switch (atk) {
      case 'melee_swipe':
      case 'heavy_slam':
      case 'wooden_slam': {
        e.attackCooldown = 2.0;
        if (dist < 4.8 * e.spec.scale) {
          vfx.spawnSlashArc(e.position, e.rig.root.rotation.y, e.spec.accentColor, 2.2 * e.spec.scale);
          callbacks.onEnemyMeleeHit(baseAtk, e.displayName, false);
        } else {
          fireOrb(19, 0.5, baseAtk * 0.85, e.spec.accentColor, '呪力弾', dir);
        }
        break;
      }

      case 'lunge_strike':
      case 'high_speed_rush': {
        e.attackCooldown = 2.4;
        e.windupFlashTimer = 0.65;
        vfx.spawnTelegraphGlint(origin, e.spec.accentColor, 1.0);
        e.velocity.x = dir.x * 26;
        e.velocity.z = dir.z * 26;
        vfx.spawnShockwave(e.position, e.spec.accentColor, 0.5, 4.2, 0.35);
        if (dist < 6.5) {
          callbacks.onEnemyMeleeHit(baseAtk * 1.15, '高速突進', false);
        }
        break;
      }

      case 'curse_bolt':
      case 'curse_beam':
      case 'pure_ce_beam': {
        e.attackCooldown = 2.6;
        if (atk !== 'curse_bolt') {
          e.windupFlashTimer = 0.65;
          vfx.spawnTelegraphGlint(origin, e.spec.accentColor, 1.15);
        }
        vfx.spawnBeam(origin, dir, 30, 0.75, '#ffffff', e.spec.accentColor, 0.45);
        fireOrb(30, 0.85, baseAtk * 1.25, e.spec.accentColor, '純粋呪力砲', dir);
        audio.playSkillCast(0.8);
        break;
      }

      case 'omni_ce_orbs': {
        e.attackCooldown = 3.1;
        const orbCount = e.phase2 ? 10 : 8;
        const phaseOffset = e.phase2 ? 0.31 : 0;
        for (let i = 0; i < orbCount; i++) {
          const a = (i / orbCount) * Math.PI * 2 + phaseOffset;
          const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
          fireOrb(17, 0.55, baseAtk * 0.9, '#f97316', '全方位呪力弾', d);
        }
        audio.playSkillCast(0.9);
        break;
      }

      case 'ember_insects': {
        e.attackCooldown = 3.0;
        for (let i = -1; i <= 1; i++) {
          const sideDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.38);
          fireOrb(15, 0.52, baseAtk * 0.95, '#ff5500', '火礫蟲', sideDir, true);
        }
        audio.playSkillCast(1.1);
        break;
      }

      case 'volcano_eruption': {
        e.attackCooldown = 3.4;
        e.windupFlashTimer = 0.75;
        vfx.spawnTelegraphGlint(origin, '#ff5500', 1.2);
        e.telegraphWarning = '足元予兆：火山噴火！';
        e.telegraphTimer = 1.2;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 4.4, 24),
          new THREE.MeshBasicMaterial({ color: '#ff5500', side: THREE.DoubleSide, transparent: true, opacity: 0.75 }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(targetPos.x, targetPos.y + 0.08, targetPos.z);
        vfx.spawnHazard({
          kind: 'volcano',
          mesh: ring,
          position: new THREE.Vector3(targetPos.x, targetPos.y, targetPos.z),
          radius: 4.6,
          delay: 1.05,
          duration: 0.4,
          damage: baseAtk * 1.35,
          owner: 'enemy',
        });

        if (e.phase2) {
          const fwdXZ = new THREE.Vector3(dir.x, 0, dir.z);
          if (fwdXZ.lengthSq() > 0.001) fwdXZ.normalize();
          else fwdXZ.set(0, 0, 1);
          const secPos = targetPos.clone().addScaledVector(fwdXZ, 4.2);
          const ring2 = new THREE.Mesh(
            new THREE.RingGeometry(0.35, 3.6, 20),
            new THREE.MeshBasicMaterial({ color: '#fb923c', side: THREE.DoubleSide, transparent: true, opacity: 0.7 }),
          );
          ring2.rotation.x = -Math.PI / 2;
          ring2.position.set(secPos.x, targetPos.y + 0.09, secPos.z);
          vfx.spawnHazard({
            kind: 'volcano',
            mesh: ring2,
            position: new THREE.Vector3(secPos.x, targetPos.y, secPos.z),
            radius: 3.8,
            delay: 1.38,
            duration: 0.4,
            damage: baseAtk * 1.2,
            owner: 'enemy',
          });
        }
        audio.playWarning();
        break;
      }

      case 'maximum_meteor': {
        e.attackCooldown = 5.4;
        e.windupFlashTimer = 1.1;
        vfx.spawnTelegraphGlint(origin, '#ff5500', 1.6);
        e.telegraphWarning = '極ノ番「隕」落下中！屋上退避または破壊キー(C)';
        e.telegraphTimer = 2.4;
        callbacks.onCutin('特級呪霊・漏瑚 大技', '極ノ番「隕」', '#ff5500');
        audio.playWarning();
        const warnCircle = new THREE.Mesh(
          new THREE.RingGeometry(1.0, 9.5, 32),
          new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.65 }),
        );
        warnCircle.rotation.x = -Math.PI / 2;
        warnCircle.position.set(targetPos.x, targetPos.y + 0.1, targetPos.z);
        const meteor = new THREE.Mesh(
          new THREE.DodecahedronGeometry(4.2, 1),
          new THREE.MeshStandardMaterial({
            color: '#2b1008',
            emissive: '#ff4500',
            emissiveIntensity: 0.9,
            roughness: 0.8,
          }),
        );
        meteor.position.set(targetPos.x, 56, targetPos.z);
        vfx.spawnHazard({
          kind: 'meteor',
          mesh: warnCircle,
          meteorMesh: meteor,
          position: new THREE.Vector3(targetPos.x, targetPos.y, targetPos.z),
          radius: 9.8,
          delay: 2.15,
          duration: 0.45,
          damage: baseAtk * 2.1,
          owner: 'enemy',
        });
        break;
      }

      case 'cursed_roots': {
        e.attackCooldown = 3.0;
        e.windupFlashTimer = 0.65;
        vfx.spawnTelegraphGlint(origin, '#22c55e', 1.15);
        const fanAngles = e.phase2 ? [-0.28, 0, 0.28] : [0];
        const spikeSteps = e.phase2 ? 4 : 5;
        for (const angle of fanAngles) {
          const rootDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
          for (let i = 1; i <= spikeSteps; i++) {
            const p = e.position.clone().addScaledVector(rootDir, i * 3.8);
            p.y = targetPos.y;
            const spike = new THREE.Mesh(
              new THREE.ConeGeometry(0.85, 4.2, 5),
              new THREE.MeshStandardMaterial({ color: '#422c1d', roughness: 0.9 }),
            );
            spike.position.set(p.x, p.y + 1.8, p.z);
            vfx.spawnHazard({
              kind: 'roots',
              mesh: spike,
              position: p,
              radius: 2.3,
              delay: 0.35 + i * 0.12,
              duration: 0.55,
              damage: baseAtk * 1.05,
              owner: 'enemy',
            });
          }
        }
        audio.playSkillCast(0.75);
        break;
      }

      case 'flower_field_debuff': {
        e.attackCooldown = 4.2;
        e.telegraphWarning = '供花展開：範囲内で移動・呪力回復低下';
        e.telegraphTimer = 2.0;
        const zone = new THREE.Mesh(
          new THREE.CircleGeometry(7.2, 24),
          new THREE.MeshBasicMaterial({
            color: '#f472b6',
            transparent: true,
            opacity: 0.32,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        zone.rotation.x = -Math.PI / 2;
        zone.position.set(e.position.x, e.position.y + 0.08, e.position.z);
        vfx.spawnHazard({
          kind: 'flower_field',
          mesh: zone,
          position: e.position.clone(),
          radius: 7.4,
          delay: 0.2,
          duration: 5.5,
          damage: baseAtk * 0.25,
          owner: 'enemy',
        });
        break;
      }

      case 'morph_blade_hammer': {
        e.attackCooldown = 2.2;
        e.windupFlashTimer = 0.65;
        vfx.spawnTelegraphGlint(origin, '#38bdf8', 1.1);
        vfx.spawnSlashArc(e.position, e.rig.root.rotation.y, '#38bdf8', 3.4);
        if (dist < 6.8) {
          callbacks.onEnemyMeleeHit(baseAtk * 1.25, '変形刃撃', true);
        } else {
          fireOrb(25, 0.72, baseAtk * 1.05, '#38bdf8', '変形遠距離斬撃', dir);
        }
        audio.playSlash(0.85);
        break;
      }

      case 'summon_transfigured': {
        e.attackCooldown = 4.5;
        const count = this.enemies.filter((x) => x.alive && x.spec.id === 'transfigured_human').length;
        if (count < 3) {
          const offset = new THREE.Vector3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8);
          this.spawn('transfigured_human', [e.position.x + offset.x, e.position.y, e.position.z + offset.z]);
          vfx.spawnShockwave(e.position, '#38bdf8', 0.5, 4.5, 0.4);
        } else {
          fireOrb(22, 0.65, baseAtk, '#38bdf8', '無為転変弾', dir);
        }
        break;
      }

      case 'mahito_clone': {
        e.attackCooldown = 3.2;
        const prevPos = e.position.clone();
        vfx.spawnShockwave(prevPos, '#38bdf8', 0.4, 3.0, 0.35);
        // Rapid side teleport dash + slash projectiles (twin angled spread in Phase 2)
        const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((Math.random() > 0.5 ? 1 : -1) * 6.5);
        e.position.add(side);
        if (e.phase2) {
          for (const spread of [-0.16, 0.16]) {
            const cloneDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
            fireOrb(25, 0.62, baseAtk * 0.88, '#38bdf8', '分身連斬', cloneDir);
          }
        } else {
          fireOrb(24, 0.6, baseAtk * 0.9, '#38bdf8', '分身斬撃', dir);
        }
        vfx.spawnShockwave(e.position, '#38bdf8', 0.4, 3.2, 0.35);
        break;
      }

      case 'boss_dismantle':
      case 'dual_dismantle': {
        e.attackCooldown = atk === 'dual_dismantle' ? 2.1 : 2.5;
        const baseCount = atk === 'dual_dismantle' ? 5 : 3;
        const count = e.phase2 ? baseCount + 2 : baseCount;
        for (let i = 0; i < count; i++) {
          const spread = (i - (count - 1) * 0.5) * 0.16;
          const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
          const slashMesh = new THREE.Mesh(
            new THREE.BoxGeometry(2.6, 0.14, 0.45),
            new THREE.MeshBasicMaterial({ color: '#ef4444' }),
          );
          slashMesh.position.copy(origin);
          vfx.spawnProjectile({
            owner: 'enemy',
            kind: 'dismantle',
            mesh: slashMesh,
            position: origin.clone(),
            velocity: d.multiplyScalar(34),
            radius: 1.5,
            damage: baseAtk * 0.92,
            life: 2.0,
            color: '#ef4444',
            label: '解',
            isEnemySkill: true,
          });
        }
        audio.playSlash(1.25);
        break;
      }

      case 'boss_cleave': {
        e.attackCooldown = 2.6;
        e.windupFlashTimer = 0.65;
        vfx.spawnTelegraphGlint(origin, '#dc2626', 1.25);
        if (dist < 8.5) {
          vfx.spawnSlashArc(targetPos, e.rig.root.rotation.y, '#dc2626', 3.6);
          vfx.spawnSlashArc(targetPos, e.rig.root.rotation.y + 1.2, '#f8fafc', 3.2);
          callbacks.onEnemyMeleeHit(baseAtk * 1.4, '捌', true);
          audio.playSlash(1.4);
        } else {
          fireOrb(30, 0.7, baseAtk, '#dc2626', '解', dir);
        }
        break;
      }

      case 'boss_fuga': {
        e.attackCooldown = 4.6;
        e.windupFlashTimer = 1.1;
        vfx.spawnTelegraphGlint(origin, '#f97316', 1.55);
        e.telegraphWarning = '竈「開」— 極大炎矢に備えよ！';
        e.telegraphTimer = 1.6;
        callbacks.onCutin('呪いの王', '竈「開」', '#f97316');
        const arrow = new THREE.Mesh(
          new THREE.ConeGeometry(0.75, 4.2, 8),
          new THREE.MeshBasicMaterial({ color: '#fb923c' }),
        );
        arrow.rotation.x = Math.PI / 2;
        arrow.position.copy(origin);
        vfx.spawnProjectile({
          owner: 'enemy',
          kind: 'fuga',
          mesh: arrow,
          position: origin.clone(),
          velocity: dir.clone().multiplyScalar(28),
          radius: 1.9,
          damage: baseAtk * 1.9,
          life: 2.8,
          color: '#f97316',
          label: '竈「開」',
          isEnemySkill: true,
          onExpire: (pos) => {
            vfx.spawnExplosion(pos, '#f97316', 9.0, 0.75);
            audio.playExplosion(1.3);
          },
        });
        audio.playSkillCast(0.7);
        break;
      }

      case 'world_cutting_slash': {
        e.attackCooldown = 5.2;
        e.windupFlashTimer = 1.1;
        vfx.spawnTelegraphGlint(origin, '#ef4444', 1.6);
        e.telegraphWarning = '警告：世界を断つ斬撃（空間斬）— 軌道から離脱または破壊(C)！';
        e.telegraphTimer = 1.8;
        callbacks.onCutin('龍鱗・反発・番の流星', '世界を断つ斬撃', '#ef4444');
        audio.playWarning();

        const lane = new THREE.Mesh(
          new THREE.PlaneGeometry(4.4, 38),
          new THREE.MeshBasicMaterial({
            color: '#ef4444',
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        lane.rotation.x = -Math.PI / 2;
        lane.rotation.z = -Math.atan2(dir.x, dir.z);
        const mid = e.position.clone().addScaledVector(dir, 18);
        lane.position.set(mid.x, e.position.y + 0.14, mid.z);

        vfx.spawnHazard({
          kind: 'world_slash',
          mesh: lane,
          position: e.position.clone(),
          direction: dir.clone(),
          radius: 3.2,
          delay: 1.45,
          duration: 0.35,
          damage: baseAtk * 2.45,
          owner: 'enemy',
          onDetonate: () => {
            vfx.spawnBeam(origin, dir, 38, 1.35, '#ffffff', '#dc2626', 0.42);
            vfx.spawnSpatialCrack(origin, 2.8, '#ef4444');
            audio.playGlassShatter();
          },
        });
        break;
      }

      case 'yuji_divergent_combo': {
        e.attackCooldown = 2.2;
        e.velocity.x = dir.x * 20;
        e.velocity.z = dir.z * 20;
        vfx.spawnShockwave(origin, '#38bdf8', 0.45, 5.2, 0.32);
        if (dist < 6.4) {
          callbacks.onEnemyMeleeHit(baseAtk * 0.95, '逕庭拳・壱', false);
        }
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 4.2, 20),
          new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(targetPos.x, targetPos.y + 0.08, targetPos.z);
        vfx.spawnHazard({
          kind: 'volcano',
          mesh: ring,
          position: targetPos.clone(),
          radius: 4.4,
          delay: 0.55,
          duration: 0.35,
          damage: baseAtk * 0.9,
          owner: 'enemy',
        });
        audio.playHit(true);
        break;
      }

      case 'yuji_black_flash_dash': {
        e.attackCooldown = 3.0;
        e.windupFlashTimer = 0.75;
        vfx.spawnTelegraphGlint(origin, '#ef4444', 1.3);
        e.telegraphWarning = '虎杖：黒閃突進に備えよ！';
        e.telegraphTimer = 0.9;
        e.velocity.x = dir.x * 30;
        e.velocity.z = dir.z * 30;
        vfx.spawnBlackFlash(origin);
        if (dist < 7.8) {
          callbacks.onEnemyMeleeHit(baseAtk * 1.45, '虎杖・黒閃', true);
          audio.playBlackFlash();
        } else {
          fireOrb(28, 0.65, baseAtk * 1.05, '#ef4444', '黒閃衝撃波', dir);
        }
        break;
      }

      case 'megumi_nue_bolt': {
        e.attackCooldown = 3.1;
        e.windupFlashTimer = 0.75;
        vfx.spawnTelegraphGlint(origin, '#fde047', 1.25);
        e.telegraphWarning = '伏黒：鵺・感電落雷予兆！';
        e.telegraphTimer = 1.1;
        const bolts = e.phase2 ? 3 : 2;
        for (let b = 0; b < bolts; b++) {
          const offset = b === 0 ? new THREE.Vector3() : new THREE.Vector3((b === 1 ? -1 : 1) * 4.2, 0, 2.2);
          const p = targetPos.clone().add(offset);
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.4, 3.8, 20),
            new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(p.x, targetPos.y + 0.08, p.z);
          vfx.spawnHazard({
            kind: 'volcano',
            mesh: ring,
            position: new THREE.Vector3(p.x, targetPos.y, p.z),
            radius: 4.0,
            delay: 0.9 + b * 0.18,
            duration: 0.35,
            damage: baseAtk * 1.15,
            owner: 'enemy',
            onDetonate: () => {
              vfx.spawnLightningStrike(p, 24);
            },
          });
        }
        audio.playWarning();
        break;
      }

      case 'megumi_shadow_strike': {
        e.attackCooldown = 2.6;
        const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((Math.random() > 0.5 ? 1 : -1) * 5.2);
        vfx.spawnShockwave(e.position, '#3b82f6', 0.4, 3.2, 0.3);
        e.position.add(side);
        e.velocity.x = dir.x * 22;
        e.velocity.z = dir.z * 22;
        vfx.spawnSlashArc(e.position, e.rig.root.rotation.y, '#3b82f6', 3.4);
        if (dist < 7.2) {
          callbacks.onEnemyMeleeHit(baseAtk * 1.2, '玉犬・影強襲', true);
        } else {
          fireOrb(24, 0.6, baseAtk, '#3b82f6', '影弾', dir);
        }
        audio.playSlash(1.1);
        break;
      }

      case 'toji_playful_smash': {
        e.attackCooldown = 2.7;
        e.windupFlashTimer = 0.7;
        vfx.spawnTelegraphGlint(origin, '#a855f7', 1.35);
        vfx.spawnHammerSlamVfx(e.position, dir, '#a855f7', 1.3, true);
        audio.playExplosion(1.0);
        if (dist < 7.8) {
          callbacks.onEnemyMeleeHit(baseAtk * 1.45, '游雲・剛撃', true);
        } else {
          fireOrb(30, 0.75, baseAtk * 1.15, '#a855f7', '游雲・衝撃波', dir);
        }
        break;
      }

      case 'toji_chain_pull': {
        e.attackCooldown = 2.5;
        e.windupFlashTimer = 0.65;
        vfx.spawnTelegraphGlint(origin, '#c084fc', 1.2);
        e.velocity.x = dir.x * 34;
        e.velocity.z = dir.z * 34;
        vfx.spawnSonicThrust(origin, dir, 12.0);
        audio.playDash();
        if (dist < 8.5) {
          callbacks.onEnemyMeleeHit(baseAtk * 1.25, '万里ノ鎖・天逆鉾', true);
        }
        break;
      }

      case 'gojo_blue_pull': {
        e.attackCooldown = 3.2;
        e.windupFlashTimer = 0.7;
        vfx.spawnTelegraphGlint(origin, '#38bdf8', 1.25);
        const orbMesh = new THREE.Mesh(
          new THREE.SphereGeometry(1.6, 14, 12),
          new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72 }),
        );
        orbMesh.position.set(targetPos.x, targetPos.y + 1.5, targetPos.z);
        vfx.spawnHazard({
          kind: 'volcano',
          mesh: orbMesh,
          position: new THREE.Vector3(targetPos.x, targetPos.y, targetPos.z),
          radius: 5.5,
          delay: 1.0,
          duration: 0.5,
          damage: baseAtk * 1.15,
          owner: 'enemy',
        });
        audio.playSkillCast(1.2);
        break;
      }

      case 'gojo_red_blast': {
        e.attackCooldown = 2.8;
        e.windupFlashTimer = 0.7;
        vfx.spawnTelegraphGlint(origin, '#ef4444', 1.25);
        vfx.spawnBeam(origin, dir, 28, 0.9, '#ffffff', '#ef4444', 0.42);
        fireOrb(34, 0.95, baseAtk * 1.35, '#ef4444', '術式反転「赫」', dir);
        audio.playExplosion(0.95);
        break;
      }

      case 'gojo_hollow_purple': {
        e.attackCooldown = 5.4;
        e.windupFlashTimer = 1.15;
        vfx.spawnTelegraphGlint(origin, '#a855f7', 1.65);
        e.telegraphWarning = '警告：虚式「茈」発射軌道 — 離脱または破壊(C)！';
        e.telegraphTimer = 1.85;
        callbacks.onCutin('現代最強・五条悟', '虚式「茈」', '#a855f7');
        audio.playWarning();

        const lane = new THREE.Mesh(
          new THREE.PlaneGeometry(4.6, 40),
          new THREE.MeshBasicMaterial({
            color: '#a855f7',
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        lane.rotation.x = -Math.PI / 2;
        lane.rotation.z = -Math.atan2(dir.x, dir.z);
        const mid = e.position.clone().addScaledVector(dir, 19);
        lane.position.set(mid.x, e.position.y + 0.14, mid.z);

        vfx.spawnHazard({
          kind: 'world_slash',
          mesh: lane,
          position: e.position.clone(),
          direction: dir.clone(),
          radius: 3.4,
          delay: 1.5,
          duration: 0.35,
          damage: baseAtk * 2.35,
          owner: 'enemy',
          onDetonate: () => {
            vfx.spawnHollowPurpleCannon(origin, dir, 40, 2.8);
            audio.playExplosion(1.35);
          },
        });
        break;
      }
    }
  }

  public clear(): void {
    for (const e of this.enemies) {
      removeAndDispose(this.scene, e.rig.root);
    }
    this.enemies = [];
  }
}
