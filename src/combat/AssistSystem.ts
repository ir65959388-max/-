import * as THREE from 'three';
import { getCharacterById } from '../data';
import type { AudioSynth } from '../core/AudioSynth';
import type { PlayerController } from '../entities/PlayerController';
import type { EnemyAIManager, EnemyInstance } from '../entities/EnemyAI';
import type { ShikigamiManager } from '../entities/ShikigamiManager';
import type { VfxSystem } from './VfxSystem';
import type { DomainSystem } from './DomainSystem';

export interface AssistMeta {
  skillName: string;
  summary: string;
  maxCooldown: number;
}

export interface AssistTriggerContext {
  player: PlayerController;
  enemies: EnemyAIManager;
  shikigami: ShikigamiManager;
  vfx: VfxSystem;
  domain: DomainSystem;
  audio: AudioSynth;
  lockedEnemy: EnemyInstance | null;
  onFloatingDamage: (
    worldPos: THREE.Vector3,
    value: number,
    color: string,
    label?: string,
    isCritical?: boolean,
  ) => void;
  onCutin: (subtitle: string, title: string, accent: string) => void;
  onDomainGaugeGain: (amount: number) => void;
  onPlayerHeal: (amount: number) => void;
  onHitRecorded: (dealt: number) => void;
}

const ASSIST_META: Record<string, AssistMeta> = {
  gojo: {
    skillName: '蒼・極大吸引',
    summary: '重力球で周囲の敵を吸引＆拘束',
    maxCooldown: 12,
  },
  yuji: {
    skillName: '援護黒閃',
    summary: '黒閃強襲＋領域ゲージ+12%',
    maxCooldown: 11,
  },
  megumi: {
    skillName: '玉犬＆鵺 援護',
    summary: '玉犬・鵺を同時召喚し落雷＆陽動',
    maxCooldown: 13,
  },
  sukuna: {
    skillName: '援護「解」斬撃網',
    summary: '広範囲へ防御貫通・外殻破壊の斬撃',
    maxCooldown: 12,
  },
  toji: {
    skillName: '天逆鉾・領域破り',
    summary: '高速斬撃＋敵領域を展開ごと強制粉砕',
    maxCooldown: 14,
  },
  irena_oc: {
    skillName: '創壊・黄金剣雨',
    summary: '追従剣3本射出＆体力微回復',
    maxCooldown: 11,
  },
};

export function getAssistMeta(charId: string): AssistMeta {
  return ASSIST_META[charId] ?? ASSIST_META.gojo;
}

export class AssistSystem {
  private cooldown = 0;
  private maxCooldown = 12;

  public reset(): void {
    this.cooldown = 0;
  }

  public update(dt: number): void {
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - dt);
    }
  }

  public getCooldown(): number {
    return this.cooldown;
  }

  public getMaxCooldown(): number {
    return this.maxCooldown;
  }

  public trigger(
    assistCharId: string,
    refinementLv: number,
    ctx: AssistTriggerContext,
  ): boolean {
    if (this.cooldown > 0) return false;

    const charSpec = getCharacterById(assistCharId);
    const meta = getAssistMeta(charSpec.id);
    this.maxCooldown = meta.maxCooldown;
    this.cooldown = meta.maxCooldown;

    const { player, enemies, shikigami, vfx, domain, audio, lockedEnemy } = ctx;
    const forward = player.getForwardVector();
    const targets = enemies.getAllTargets();
    const primaryTarget =
      lockedEnemy ??
      targets
        .slice()
        .sort(
          (a, b) =>
            a.position.distanceToSquared(player.position) -
            b.position.distanceToSquared(player.position),
        )[0] ??
      null;

    const center = primaryTarget
      ? primaryTarget.position.clone()
      : player.position.clone().addScaledVector(forward, 9.5);
    const powerScale = 1 + (refinementLv - 1) * 0.12;
    const baseDmg = charSpec.baseAtk * 2.4 * powerScale;

    ctx.onCutin(`援護参戦 · ${charSpec.name}`, meta.skillName, charSpec.accentColor);

    switch (charSpec.id) {
      case 'gojo': {
        const orbPos = center.clone().add(new THREE.Vector3(0, 1.8, 0));
        const orbGroup = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(1.4, 14, 12),
          new THREE.MeshBasicMaterial({ color: '#eff6ff' }),
        );
        const outer = new THREE.Mesh(
          new THREE.SphereGeometry(2.3, 16, 12),
          new THREE.MeshBasicMaterial({
            color: '#2563eb',
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        orbGroup.add(core, outer);
        orbGroup.position.copy(orbPos);

        vfx.spawnHazard({
          kind: 'gravity_blue',
          mesh: orbGroup,
          position: orbPos,
          radius: 12.0,
          delay: 0.05,
          duration: 2.2,
          damage: baseDmg * 0.32,
          owner: 'player',
        });
        vfx.spawnShockwave(orbPos, '#38bdf8', 12.0, 0.8, 0.55, true);
        audio.playSkillCast(1.15);

        for (const e of targets) {
          if (e.position.distanceTo(center) <= 15.0) {
            if (!e.spec.isDummy) {
              e.position.lerp(center.clone().setY(e.position.y), 0.65);
            }
            const res = enemies.applyDamage(
              e,
              baseDmg * 0.85,
              { stunDuration: 1.1 },
              audio,
              vfx,
              ctx.onCutin,
            );
            ctx.onHitRecorded(res.dealt);
            ctx.onFloatingDamage(
              e.position.clone().add(new THREE.Vector3(0, 2.1, 0)),
              res.dealt,
              '#38bdf8',
              '援護・蒼',
            );
          }
        }
        break;
      }

      case 'yuji': {
        const hitPos = center.clone().add(new THREE.Vector3(0, 1.3, 0));
        vfx.spawnBlackFlash(hitPos);
        vfx.spawnShockwave(hitPos, '#dc2626', 0.6, 8.8, 0.42, true);
        player.triggerCameraShake(0.36);
        audio.playBlackFlash();
        ctx.onDomainGaugeGain(12);

        for (const e of targets) {
          if (e.position.distanceTo(center) <= 7.2 + e.spec.scale) {
            const res = enemies.applyDamage(
              e,
              baseDmg * 1.25,
              { breaksShell: true, stunDuration: 1.1 },
              audio,
              vfx,
              ctx.onCutin,
            );
            ctx.onHitRecorded(res.dealt);
            ctx.onFloatingDamage(
              e.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
              res.dealt,
              '#ef4444',
              '援護・黒閃',
              true,
            );
          }
        }
        break;
      }

      case 'megumi': {
        const spawnBase = player.position.clone().addScaledVector(forward, 2.8);
        shikigami.spawnDivineDog(spawnBase, baseDmg * 0.45, false);
        shikigami.spawnNue(spawnBase, baseDmg * 0.52);
        vfx.spawnMagicSigil(spawnBase, 4.6, '#3b82f6', 0.75, false);
        audio.playSkillCast(1.0);

        for (const e of targets) {
          if (e.position.distanceTo(center) <= 12.5) {
            vfx.spawnLightningStrike(e.position.clone(), 24);
            const res = enemies.applyDamage(
              e,
              baseDmg * 0.75,
              { stunDuration: 1.0 },
              audio,
              vfx,
              ctx.onCutin,
            );
            ctx.onHitRecorded(res.dealt);
            ctx.onFloatingDamage(
              e.position.clone().add(new THREE.Vector3(0, 2.0, 0)),
              res.dealt,
              '#fde047',
              '援護・鵺雷撃',
            );
          }
        }
        break;
      }

      case 'sukuna': {
        vfx.spawnCleaveWeb(center, 1.3);
        for (let i = 0; i < 6; i++) {
          vfx.spawnSlashArc(center, i * 0.55, i % 2 === 0 ? '#dc2626' : '#ffffff', 4.2);
        }
        audio.playSlash(1.4);
        audio.playGlassShatter();

        for (const e of targets) {
          if (e.position.distanceTo(center) <= 9.2 + e.spec.scale) {
            const res = enemies.applyDamage(
              e,
              baseDmg * 1.15,
              { ignoreDefense: true, breaksShell: true, stunDuration: 0.85 },
              audio,
              vfx,
              ctx.onCutin,
            );
            ctx.onHitRecorded(res.dealt);
            ctx.onFloatingDamage(
              e.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
              res.dealt,
              '#ef4444',
              '援護・解',
              true,
            );
          }
        }
        break;
      }

      case 'toji': {
        const hitPos = center.clone().add(new THREE.Vector3(0, 1.2, 0));
        vfx.spawnSlashArc(center, player.yaw, '#a855f7', 4.4);
        vfx.spawnShockwave(hitPos, '#a855f7', 0.5, 8.0, 0.4, true);
        audio.playSlash(1.55);

        let domainBonus = 1.0;
        if (domain.shatterEnemyDomain(center, audio, vfx)) {
          domainBonus = 1.45;
          ctx.onFloatingDamage(
            hitPos.clone().add(new THREE.Vector3(0, 1.4, 0)),
            0,
            '#f5d061',
            '天逆鉾・領域粉砕！',
            true,
          );
        }

        for (const e of targets) {
          if (e.position.distanceTo(center) <= 8.0 + e.spec.scale) {
            const res = enemies.applyDamage(
              e,
              baseDmg * 1.1 * domainBonus,
              { breaksShell: true, ignoreDefense: true, stunDuration: 1.0 },
              audio,
              vfx,
              ctx.onCutin,
            );
            ctx.onHitRecorded(res.dealt);
            ctx.onFloatingDamage(
              e.position.clone().add(new THREE.Vector3(0, 2.1, 0)),
              res.dealt,
              '#c084fc',
              '援護・天逆鉾',
              true,
            );
          }
        }
        break;
      }

      default: {
        // Irena assist when player uses another sorcerer
        const origin = player.position.clone().add(new THREE.Vector3(0, 1.6, 0));
        const aim = center.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(origin).normalize();
        vfx.spawnMagicSigil(player.position.clone(), 3.6, '#f5d061', 0.65, false);
        audio.playSkillCast(1.2);
        ctx.onPlayerHeal(220);

        for (let i = -1; i <= 1; i++) {
          const d = aim.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.16);
          const swordMesh = new THREE.Mesh(
            new THREE.ConeGeometry(0.16, 2.2, 4),
            new THREE.MeshBasicMaterial({ color: '#f5d061' }),
          );
          swordMesh.rotation.x = Math.PI / 2;
          swordMesh.position.copy(origin);
          vfx.spawnProjectile({
            owner: 'player',
            kind: 'assist_sword',
            mesh: swordMesh,
            position: origin.clone(),
            velocity: d.multiplyScalar(42),
            radius: 1.5,
            damage: baseDmg * 0.55,
            life: 1.1,
            color: '#f5d061',
            label: '黄金剣雨',
          });
        }
        break;
      }
    }

    return true;
  }
}
