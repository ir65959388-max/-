import * as THREE from 'three';
import type { CharacterSpec, SkillSpec } from '../data';
import type { PlayerController } from '../entities/PlayerController';
import type { EnemyAIManager, EnemyInstance } from '../entities/EnemyAI';
import type { ShikigamiManager } from '../entities/ShikigamiManager';
import type { VfxSystem } from './VfxSystem';
import type { DomainSystem } from './DomainSystem';
import type { AudioSynth } from '../core/AudioSynth';

export interface SkillContext {
  charSpec: CharacterSpec;
  player: PlayerController;
  enemies: EnemyAIManager;
  shikigami: ShikigamiManager;
  vfx: VfxSystem;
  domain: DomainSystem;
  audio: AudioSynth;
  lockedEnemy: EnemyInstance | null;
  damageMultiplier: number;
  ignoreDefense: boolean;
  stripBarrier: boolean;
  delayDomainPct: number;
  inChimeraDomain: boolean;
  gojoBlueCharged?: boolean;
  sukunaCleaveStacks?: number;
  dealDamageToEnemy: (
    enemy: EnemyInstance,
    damage: number,
    opts: {
      label?: string;
      color?: string;
      breaksShell?: boolean;
      ignoreDefense?: boolean;
      stunDuration?: number;
      allowBlackFlash?: boolean;
      isPhysical?: boolean;
    },
  ) => void;
  onCutin: (subtitle: string, title: string, accent: string) => void;
}

export class SkillExecutor {
  public execute(skill: SkillSpec, ctx: SkillContext): void {
    const { player, enemies, vfx, audio, shikigami } = ctx;
    const forward = ctx.lockedEnemy
      ? ctx.lockedEnemy.position.clone().sub(player.position).setY(0).normalize()
      : player.getForwardVector();
    if (forward.lengthSq() < 0.01) forward.set(0, 0, -1);

    const aimDir = ctx.lockedEnemy
      ? ctx.lockedEnemy.position
          .clone()
          .add(new THREE.Vector3(0, 1.3, 0))
          .sub(player.position.clone().add(new THREE.Vector3(0, 1.4, 0)))
          .normalize()
      : player.getCameraAimDirection();

    const origin = player.position.clone().add(new THREE.Vector3(0, 1.4, 0));
    const baseDmg = ctx.charSpec.baseAtk * skill.power * ctx.damageMultiplier;
    const allTargets = enemies.getAllTargets();

    const aoeHit = (
      center: THREE.Vector3,
      radius: number,
      dmg: number,
      label: string,
      color: string,
      opts?: { breaksShell?: boolean; ignoreDefense?: boolean; stunDuration?: number; isPhysical?: boolean },
    ) => {
      for (const e of allTargets) {
        if (e.position.distanceTo(center) <= radius + 1.1 * e.spec.scale) {
          ctx.dealDamageToEnemy(e, dmg, {
            label,
            color,
            breaksShell: opts?.breaksShell || ctx.stripBarrier,
            ignoreDefense: opts?.ignoreDefense || ctx.ignoreDefense,
            stunDuration: opts?.stunDuration,
            isPhysical: opts?.isPhysical,
          });
        }
      }
    };

    const lineHit = (
      start: THREE.Vector3,
      dir: THREE.Vector3,
      length: number,
      width: number,
      dmg: number,
      label: string,
      color: string,
      opts?: { breaksShell?: boolean; ignoreDefense?: boolean; stunDuration?: number },
    ) => {
      const seg = new THREE.Vector3();
      for (const e of allTargets) {
        seg.copy(e.position).add(new THREE.Vector3(0, 1.2, 0)).sub(start);
        const proj = seg.dot(dir);
        if (proj >= -1 && proj <= length + 1.5) {
          const perpSq = seg.lengthSq() - proj * proj;
          const hitR = width + 1.0 * e.spec.scale;
          if (perpSq <= hitR * hitR) {
            ctx.dealDamageToEnemy(e, dmg, {
              label,
              color,
              breaksShell: opts?.breaksShell || ctx.stripBarrier,
              ignoreDefense: opts?.ignoreDefense || ctx.ignoreDefense,
              stunDuration: opts?.stunDuration,
            });
          }
        }
      }
    };

    switch (skill.id) {
      // ================== 1. YUJI ITADORI ==================
      case 'divergent_fist': {
        player.triggerSwing(2);
        player.velocity.addScaledVector(forward, 15);
        const impact = player.position.clone().addScaledVector(forward, 3.0);
        vfx.spawnShockwave(impact.clone().add(new THREE.Vector3(0, 1.2, 0)), '#38bdf8', 0.4, 4.6, 0.36, true);
        vfx.spawnSparkBurst(impact.clone().add(new THREE.Vector3(0, 1.2, 0)), 18, '#38bdf8', '#ffffff', 11, 3.5, 0.45);
        audio.playHit(true);
        aoeHit(impact, 4.4, baseDmg * 0.55, '逕庭拳・壱', '#38bdf8', { isPhysical: true, stunDuration: 0.45 });
        // Delayed cursed energy second hit: 0.38s player-owned telegraph, detonates via onDetonate
        const markMesh = new THREE.Mesh(
          new THREE.RingGeometry(1.6, 2.1, 28),
          new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
        );
        markMesh.rotation.x = -Math.PI / 2;
        markMesh.position.copy(impact).setY(0.08);
        vfx.spawnHazard({
          kind: 'world_slash',
          mesh: markMesh,
          position: impact.clone(),
          radius: 5.4,
          delay: 0.38,
          duration: 0.5,
          damage: 0,
          owner: 'player',
          onDetonate: () => {
            const burstPos = impact.clone().add(new THREE.Vector3(0, 1.3, 0));
            vfx.spawnShockwave(burstPos, '#ef4444', 0.5, 6.8, 0.42, true);
            vfx.spawnExplosion(burstPos, '#2563eb', 3.6, 0.36);
            vfx.spawnSparkBurst(burstPos, 30, '#38bdf8', '#ef4444', 15, 4.5, 0.52);
            player.triggerCameraShake(0.34);
            audio.playBlackFlash();
            aoeHit(impact, 5.4, baseDmg * 0.7, '逕庭拳・弐', '#ef4444', {
              breaksShell: true,
              isPhysical: true,
              stunDuration: 0.9,
            });
          },
        });
        break;
      }

      // YUJI E: 呪力跳躍撃 (Enhanced Crater Slam + Cursed Pillars + Flying Concrete Debris)
      case 'cursed_slam': {
        player.velocity.y = player.grounded ? 15.5 : -26;
        const slamPos = player.position.clone().addScaledVector(forward, 3.8);
        vfx.spawnCraterSlam(slamPos, '#dc2626', '#38bdf8', 7.4);
        audio.playExplosion(1.1);
        player.triggerCameraShake(0.5);
        vfx.spawnShockwave(slamPos.clone().add(new THREE.Vector3(0, 0.4, 0)), '#dc2626', 0.6, 9.6, 0.4, true);
        vfx.spawnSparkBurst(slamPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 22, '#38bdf8', '#dc2626', 13, 3.8, 0.45);
        aoeHit(slamPos, 7.6, baseDmg, '呪力跳躍撃', '#dc2626', { breaksShell: true, isPhysical: true, stunDuration: 0.9 });
        break;
      }

      case 'hakkei_rush': {
        player.triggerSwing(1);
        player.velocity.addScaledVector(forward, 19);
        const center = player.position.clone().addScaledVector(forward, 3.4);
        for (let i = 0; i < 5; i++) {
          vfx.spawnSlashArc(center, player.yaw + i * 0.55, i % 2 === 0 ? '#ef4444' : '#38bdf8', 3.1);
        }
        vfx.spawnSparkBurst(center.clone().add(new THREE.Vector3(0, 1.3, 0)), 24, '#ef4444', '#38bdf8', 14, 3.5, 0.48);
        vfx.spawnShockwave(center.clone().add(new THREE.Vector3(0, 1.1, 0)), '#38bdf8', 0.5, 7.4, 0.34, true);
        player.triggerCameraShake(0.28);
        audio.playSlash(1.25);
        aoeHit(center, 6.2, baseDmg, '発勁・連撃', '#ef4444', { isPhysical: true, stunDuration: 0.75 });
        break;
      }

      // ================== 2. MEGUMI FUSHIGURO ==================
      case 'divine_dog': {
        const spawnPos = player.position.clone().addScaledVector(forward, 2.5);
        shikigami.spawnDivineDog(spawnPos, baseDmg * 0.72, ctx.inChimeraDomain);
        if (ctx.inChimeraDomain) {
          shikigami.spawnShadowClone(spawnPos.clone().add(new THREE.Vector3(2, 0, 0)), baseDmg * 0.65);
        }
        vfx.spawnMagicSigil(spawnPos, 3.2, '#3b82f6', 0.7, false);
        vfx.spawnSparkBurst(spawnPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 16, '#3b82f6', '#0f172a', 8, 4.0, 0.5);
        audio.playSkillCast(1.0);
        break;
      }

      // MEGUMI E: 鵺 (Enhanced Shadow Vortex + Multi-Bolt Sky Lightning Strikes!)
      case 'nue_lightning': {
        player.launchSkyward(16.5);
        shikigami.spawnNue(player.position, baseDmg * 0.85);
        vfx.spawnMagicSigil(player.position, 5.2, '#3b82f6', 0.8, false);

        // Strike up to 4 lightning bolts onto nearby enemies or around player!
        const nearby = allTargets
          .filter((e) => e.position.distanceTo(player.position) <= 16)
          .slice(0, 4);
        const dogCombo = shikigami.hasActiveDivineDog();
        if (dogCombo) {
          ctx.onCutin('玉犬・鵺 連携', '式神合体攻撃', '#fde047');
          for (const e of nearby) {
            vfx.spawnLightningStrike(e.position.clone(), 28);
            vfx.spawnSparkBurst(e.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 14, '#fde047', '#ffffff', 10, 3.2, 0.4);
            ctx.dealDamageToEnemy(e, baseDmg * 0.55, {
              label: '玉犬×鵺・雷撃',
              color: '#fde047',
              stunDuration: 0.9,
            });
          }
        }
        if (nearby.length > 0) {
          for (const e of nearby) {
            vfx.spawnLightningStrike(e.position.clone(), 24);
          }
        } else {
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + player.yaw;
            const strikePos = player.position.clone().add(new THREE.Vector3(Math.cos(a) * 5.2, 0, Math.sin(a) * 5.2));
            vfx.spawnLightningStrike(strikePos, 24);
          }
        }
        vfx.spawnShockwave(player.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '#fde047', 0.8, 10.5, 0.5);
        player.triggerCameraShake(0.42);
        audio.playBlackFlash();
        aoeHit(player.position, 11.2, baseDmg * 0.92, '鵺・感電落雷', '#fde047', { stunDuration: 1.15 });
        break;
      }

      case 'rabbit_escape': {
        const pos = player.position.clone().addScaledVector(forward, 3.0);
        shikigami.spawnRabbitEscape(pos, baseDmg * 0.6);
        player.velocity.addScaledVector(forward, -15);
        vfx.spawnShockwave(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), '#e2e8f0', 0.5, 8.2, 0.45, true);
        for (const e of allTargets) {
          if (e.alive && !e.spec.isDummy && e.position.distanceTo(pos) <= 8.5) {
            // Disorient: brief stun plus a shove away from the rabbit swarm
            e.stunTimer = Math.max(e.stunTimer, 0.8);
            const away = e.position.clone().sub(pos).setY(0);
            if (away.lengthSq() > 0.01) e.position.addScaledVector(away.normalize(), 1.4);
            vfx.spawnSparkBurst(e.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 8, '#f8fafc', '#93c5fd', 6, 2.0, 0.4);
          }
        }
        vfx.spawnMagicSigil(pos, 4.2, '#e2e8f0', 0.65, false);
        vfx.spawnSparkBurst(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 22, '#f8fafc', '#93c5fd', 10, 4.5, 0.55);
        audio.playDash();
        break;
      }

      // ================== 3. SATORU GOJO ==================
      case 'lapse_blue': {
        const center = ctx.lockedEnemy
          ? ctx.lockedEnemy.position.clone().add(new THREE.Vector3(0, 1.8, 0))
          : origin.clone().addScaledVector(aimDir, 11);
        const orbGroup = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(1.5, 16, 14),
          new THREE.MeshBasicMaterial({ color: '#eff6ff' }),
        );
        const outer = new THREE.Mesh(
          new THREE.SphereGeometry(2.45, 18, 14),
          new THREE.MeshBasicMaterial({
            color: '#2563eb',
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(3.4, 0.14, 8, 28),
          new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }),
        );
        ring.rotation.x = Math.PI / 2;
        orbGroup.add(core, outer, ring);
        orbGroup.position.copy(center);

        vfx.spawnHazard({
          kind: 'gravity_blue',
          mesh: orbGroup,
          position: center,
          radius: 10.8,
          delay: 0.05,
          duration: 2.2,
          damage: baseDmg * 0.42,
          owner: 'player',
        });
        vfx.spawnShockwave(center, '#38bdf8', 11.0, 0.8, 0.55, true);
        vfx.spawnSparkBurst(center, 24, '#38bdf8', '#ffffff', 12, 1.0, 0.65);
        audio.playSkillCast(1.15);
        for (const e of allTargets) {
          if (!e.spec.isDummy && e.position.distanceTo(center) < 13.5) {
            e.position.lerp(center.clone().setY(e.position.y), 0.58);
          }
        }
        aoeHit(center, 9.8, baseDmg * 0.7, '術式順転「蒼」', '#38bdf8', { stunDuration: 0.9 });
        break;
      }

      // GOJO E: 術式反転「赫」 (Enhanced Blazing Repulsion Core + Mach Cones + Detonation Blast)
      case 'reversal_red': {
        const blueResonance = Boolean(ctx.gojoBlueCharged);
        const redDmg = baseDmg * (blueResonance ? 1.3 : 1.0);
        const redLabel = blueResonance ? '蒼×赫・虚式共鳴' : '術式反転「赫」';
        const redMesh = vfx.buildReversalRedMesh();
        redMesh.position.copy(origin);
        vfx.spawnMagicSigil(origin.clone().addScaledVector(aimDir, 1.2), 2.4, blueResonance ? '#a855f7' : '#ef4444', 0.5, true);
        vfx.spawnBeam(origin, aimDir, 26, 1.4, '#ffffff', blueResonance ? '#a855f7' : '#ef4444', 0.45);
        vfx.spawnSparkBurst(origin.clone().addScaledVector(aimDir, 1.5), 24, blueResonance ? '#a855f7' : '#ef4444', '#ffffff', 14, 2.5, 0.5);
        if (blueResonance) {
          ctx.onCutin('順転・反転の連鎖', '虚式共鳴・赫', '#a855f7');
        }

        vfx.spawnProjectile({
          owner: 'player',
          kind: 'reversal_red',
          mesh: redMesh,
          position: origin.clone(),
          velocity: aimDir.clone().multiplyScalar(44),
          radius: blueResonance ? 2.8 : 2.4,
          damage: redDmg,
          life: 0.95,
          piercing: true,
          color: blueResonance ? '#a855f7' : '#ef4444',
          trailColor: blueResonance ? '#a855f7' : '#ef4444',
          label: redLabel,
          onExpire: (pos) => {
            vfx.spawnShockwave(pos.clone().add(new THREE.Vector3(0, 0.6, 0)), blueResonance ? '#a855f7' : '#ef4444', 0.8, 12.0, 0.45, true);
            for (const e of enemies.getAllTargets()) {
              if (!e.alive || e.spec.isDummy) continue;
              const dist = e.position.distanceTo(pos);
              if (dist <= 9.5) {
                const blast = e.position.clone().sub(pos).setY(0);
                if (blast.lengthSq() < 0.01) blast.copy(aimDir).setY(0);
                e.position.addScaledVector(blast.normalize(), 3.2);
                enemies.launchEnemy(e, 15, 0.5);
              }
            }
            vfx.spawnExplosion(pos, blueResonance ? '#a855f7' : '#ef4444', 9.2, 0.65);
            vfx.spawnDebrisBurst(pos, 12, '#1f2937', '#ef4444', 14, 0.9);
            vfx.spawnSparkBurst(pos, 26, '#ef4444', '#ffffff', 16, 4.0, 0.62);
            audio.playExplosion(1.15);
          },
        });
        player.triggerCameraShake(0.48);
        audio.playExplosion(0.95);
        break;
      }

      // GOJO R: 虚式「茈」 (Enhanced Traveling Void Sphere + Blue/Red Rings)
      case 'hollow_purple': {
        ctx.onCutin('順転と反転の衝突', '虚式「茈」', '#a855f7');
        vfx.spawnHollowPurpleCannon(origin, aimDir, 46, 3.2);
        vfx.spawnMagicSigil(origin.clone().addScaledVector(aimDir, 2), 4.6, '#c084fc', 0.8, true);
        for (const d of [8, 20, 33]) {
          vfx.spawnSpatialCrack(origin.clone().addScaledVector(aimDir, d), 3.4 - d * 0.02, '#c084fc');
        }
        player.triggerCameraShake(0.7);
        audio.playExplosion(1.4);
        lineHit(origin, aimDir, 46, 3.8, baseDmg, '虚式「茈」', '#c084fc', {
          breaksShell: true,
          ignoreDefense: true,
          stunDuration: 1.4,
        });
        break;
      }

      // ================== 4. RYOMEN SUKUNA ==================
      case 'dismantle': {
        for (let i = -2; i <= 2; i++) {
          const d = aimDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.13);
          d.applyAxisAngle(forward.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), (i % 2 === 0 ? 1 : -1) * 0.05);
          const bladeGroup = new THREE.Group();
          const outerBlade = new THREE.Mesh(
            new THREE.BoxGeometry(3.4, 0.16, 0.65),
            new THREE.MeshBasicMaterial({ color: '#dc2626' }),
          );
          const innerBlade = new THREE.Mesh(
            new THREE.BoxGeometry(3.1, 0.08, 0.3),
            new THREE.MeshBasicMaterial({ color: '#ffffff' }),
          );
          bladeGroup.add(outerBlade, innerBlade);
          bladeGroup.position.copy(origin);
          vfx.spawnProjectile({
            owner: 'player',
            kind: 'player_dismantle',
            mesh: bladeGroup,
            position: origin.clone(),
            velocity: d.multiplyScalar(46),
            radius: 1.8,
            damage: baseDmg * 0.5,
            life: 1.15,
            piercing: true,
            color: '#ef4444',
            trailColor: '#dc2626',
            label: '解',
          });
        }
        vfx.spawnSparkBurst(origin.clone().addScaledVector(aimDir, 1.5), 14, '#ef4444', '#ffffff', 11, 2, 0.35);
        audio.playSlash(1.3);
        break;
      }

      // SUKUNA E: 捌 (Enhanced Iconic 3D Crimson-White Spiderweb Slash Lattice!)
      case 'cleave': {
        const targetPos = ctx.lockedEnemy
          ? ctx.lockedEnemy.position.clone()
          : player.position.clone().addScaledVector(forward, 4.4);
        if (ctx.lockedEnemy && player.position.distanceTo(ctx.lockedEnemy.position) < 15) {
          player.position.lerp(ctx.lockedEnemy.position, 0.65);
        }
        vfx.spawnCleaveWeb(targetPos, 1.25);
        for (let i = 0; i < 6; i++) {
          vfx.spawnSlashArc(targetPos, player.yaw + i * 0.55, i % 2 === 0 ? '#dc2626' : '#ffffff', 3.8);
        }
        player.triggerCameraShake(0.45);
        audio.playSlash(1.45);
        audio.playGlassShatter();
        for (const e of allTargets) {
          if (e.position.distanceTo(targetPos) <= 7.6) {
            const pctBonus = e.spec.isDummy ? 0 : Math.min(950, e.maxHp * 0.085);
            const executeBonus =
              !e.spec.isDummy && (e.shellIntact || e.hp / Math.max(1, e.maxHp) > 0.7) ? baseDmg * 0.35 : 0;
            ctx.dealDamageToEnemy(e, baseDmg + pctBonus + executeBonus, {
              label: '捌',
              color: '#dc2626',
              ignoreDefense: true,
              breaksShell: true,
              stunDuration: 0.75,
            });
          }
        }
        break;
      }

      // SUKUNA R: 竈「開」 (Enhanced Flame Arrow + Towering Pillar of Fire Explosion)
      case 'fuga_open': {
        const stacks = Math.min(10, ctx.sukunaCleaveStacks ?? 0);
        const stackMult = 1 + stacks * 0.06;
        const fugaDmg = baseDmg * stackMult;
        const blastRadius = 11.0 + stacks * 0.5;
        ctx.onCutin(
          stacks >= 5 ? `斬撃刻印 ${stacks} 解放` : '御廚子・極炎',
          stacks >= 5 ? '極・竈「開」' : '竈「開」',
          '#f97316',
        );
        vfx.spawnMagicSigil(origin, 3.8, '#f97316', 0.65, true);
        const arrowGroup = new THREE.Group();
        const arrow = new THREE.Mesh(
          new THREE.ConeGeometry(0.85, 4.6, 8),
          new THREE.MeshBasicMaterial({ color: '#fef08a' }),
        );
        arrow.rotation.x = Math.PI / 2;
        const glow = new THREE.Mesh(
          new THREE.ConeGeometry(1.35, 5.2, 8),
          new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending }),
        );
        glow.rotation.x = Math.PI / 2;
        arrowGroup.add(arrow, glow);
        arrowGroup.position.copy(origin);
        vfx.spawnProjectile({
          owner: 'player',
          kind: 'player_fuga',
          mesh: arrowGroup,
          position: origin.clone(),
          velocity: aimDir.clone().multiplyScalar(38),
          radius: 2.3 + stacks * 0.08,
          damage: fugaDmg,
          life: 1.5,
          color: '#f97316',
          trailColor: '#fb923c',
          label: stacks >= 5 ? '極・竈「開」' : '竈「開」',
          onExpire: (pos) => {
            vfx.spawnFlamePillar(pos.clone().setY(Math.max(0, pos.y - 1)), blastRadius);
            vfx.spawnShockwave(pos.clone().setY(Math.max(0.3, pos.y - 0.6)), '#f97316', 0.8, blastRadius + 3.5, 0.5, true);
            vfx.spawnSparkBurst(pos.clone(), 28, '#fb923c', '#fef08a', 15, 4.2, 0.6);
            audio.playExplosion(1.4);
            player.triggerCameraShake(0.65);
            aoeHit(pos, blastRadius, fugaDmg * 0.65, stacks >= 5 ? '極・竈爆炎' : '竈「開」爆炎', '#fb923c', {
              breaksShell: true,
              ignoreDefense: true,
              stunDuration: stacks >= 5 ? 1.1 : 0,
            });
          },
        });
        audio.playSkillCast(0.75);
        break;
      }

      // ================== 5. TOJI FUSHIGURO ==================
      case 'playful_cloud_barrage': {
        player.triggerSwing(1);
        player.velocity.addScaledVector(forward, 17);
        const center = player.position.clone().addScaledVector(forward, 3.4);
        for (let i = 0; i < 5; i++) {
          vfx.spawnSlashArc(center, player.yaw + i * 0.45, i % 2 === 0 ? '#dc2626' : '#f8fafc', 3.5);
        }
        vfx.spawnCraterSlam(center, '#dc2626', '#cbd5e1', 5.8);
        audio.playHit(true);
        player.triggerCameraShake(0.4);
        aoeHit(center, 6.4, baseDmg, '游雲・烈撃', '#ef4444', { isPhysical: true, breaksShell: true, stunDuration: 0.85 });
        for (const e of allTargets) {
          if (e.alive && !e.spec.isDummy && e.position.distanceTo(center) <= 6.4 + e.spec.scale) {
            enemies.launchEnemy(e, 13, 0.6);
            ctx.dealDamageToEnemy(e, baseDmg * 0.3, {
              label: '游雲・追撃',
              color: '#f8fafc',
              isPhysical: true,
              stunDuration: 0.6,
            });
          }
        }
        break;
      }

      // TOJI E: 天逆鉾・突き (Enhanced Supersonic Mach Cones + Crystalline Nullification Shatter)
      case 'inverted_spear_thrust': {
        player.triggerSwing(2);
        player.velocity.addScaledVector(forward, 24);
        const hitPos = player.position.clone().addScaledVector(forward, 4.5);
        vfx.spawnSonicThrust(origin, forward, 10.5);
        player.triggerCameraShake(0.45);
        audio.playGlassShatter();
        if (ctx.domain.activeDomain?.owner === 'enemy') {
          ctx.domain.shatterEnemyDomain(hitPos, audio, vfx);
          ctx.onCutin('特級呪具・天逆鉾', '敵領域の術式核を強制破壊！', '#a855f7');
        }
        const domainBonus = ctx.domain.activeDomain?.owner === 'enemy' ? 1.45 : 1.0;
        for (const e of allTargets) {
          if (e.alive && e.shellIntact) {
            const seg = e.position.clone().sub(player.position);
            if (seg.dot(forward) > -1 && seg.length() <= 12) e.shellIntact = false;
          }
        }
        lineHit(origin, forward, 10.5, 2.5, baseDmg * domainBonus, '天逆鉾・強制解除', '#c084fc', {
          breaksShell: true,
          ignoreDefense: true,
          stunDuration: 1.4,
        });
        break;
      }

      case 'chain_pull': {
        if (ctx.lockedEnemy) {
          const toEnemy = ctx.lockedEnemy.position.clone().sub(player.position);
          const dist = toEnemy.length();
          if (dist > 3.0) {
            vfx.spawnBeam(origin, toEnemy.clone().normalize(), dist, 0.2, '#f8fafc', '#7e22ce', 0.38);
            vfx.spawnSparkBurst(ctx.lockedEnemy.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 18, '#a855f7', '#ffffff', 11, 3.0, 0.45);
            player.position.addScaledVector(toEnemy.normalize(), Math.max(0, dist - 2.6));
          }
          // Mid-range chain drags other nearby enemies toward the lunge point
          for (const e of allTargets) {
            if (e === ctx.lockedEnemy || e.spec.isDummy || !e.alive) continue;
            const d2 = e.position.distanceTo(ctx.lockedEnemy.position);
            if (d2 > 2.5 && d2 <= 9) {
              e.position.lerp(ctx.lockedEnemy.position.clone().setY(e.position.y), 0.5);
            }
          }
          ctx.dealDamageToEnemy(ctx.lockedEnemy, baseDmg, {
            label: '万里ノ鎖・強襲',
            color: '#a855f7',
            isPhysical: true,
            stunDuration: 0.75,
          });
        } else {
          player.velocity.addScaledVector(aimDir, 32);
          vfx.spawnBeam(origin, aimDir, 18, 0.2, '#f8fafc', '#7e22ce', 0.35);
        }
        audio.playDash();
        break;
      }

      // ================== 6. IRENA (NORMAL 3 SKILLS) ==================
      case 'create_swords': {
        const currentOrbits = vfx.getOrbitObjects().length;
        // Summon 2 Orbiting Floating Swords into Irena's halo (up to 8 orbiting), AND launch piercing blades!
        const orbitsToAdd = currentOrbits < 8 ? Math.min(2, 8 - currentOrbits) : 0;
        for (let o = 0; o < orbitsToAdd; o++) {
          const spawnPos = origin
            .clone()
            .add(new THREE.Vector3((o === 0 ? -1 : 1) * 1.3, 0.7, 0));
          vfx.spawnCreatedSword(spawnPos, player.yaw, 'orbit');
          vfx.spawnMagicSigil(spawnPos, 0.9, '#f5d061', 0.4, true);
        }

        const volleyCount = orbitsToAdd > 0 ? 2 : 4;
        for (let i = 0; i < volleyCount; i++) {
          const spreadIdx = i - (volleyCount - 1) * 0.5;
          const offset = new THREE.Vector3(-forward.z, 0, forward.x).multiplyScalar(spreadIdx * 1.15);
          const spawnPos = origin.clone().add(offset).add(new THREE.Vector3(0, 0.65 + Math.abs(spreadIdx) * 0.25, 0));
          vfx.spawnMagicSigil(spawnPos, 0.95, '#f5d061', 0.45, true);

          const swordMesh = new THREE.Group();
          const blade = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.16, 1.9),
            new THREE.MeshStandardMaterial({ color: '#11131a', metalness: 0.88, roughness: 0.18 }),
          );
          const trim = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.08, 1.85),
            new THREE.MeshBasicMaterial({ color: '#f5d061' }),
          );
          swordMesh.add(blade, trim);
          swordMesh.position.copy(spawnPos);

          const targetRef = ctx.lockedEnemy;
          const projDir = targetRef
            ? targetRef.position.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(spawnPos).normalize()
            : aimDir.clone();

          vfx.spawnProjectile({
            owner: 'player',
            kind: 'irena_sword',
            mesh: swordMesh,
            position: spawnPos,
            velocity: projDir.multiplyScalar(42),
            radius: 1.25,
            damage: baseDmg * 0.5,
            life: 0.85,
            homingTargetPos: targetRef
              ? () => (targetRef.alive ? targetRef.position.clone().add(new THREE.Vector3(0, 1.3, 0)) : null)
              : undefined,
            color: '#f5d061',
            trailColor: '#f5d061',
            label: '創造：浮遊剣',
            leavesCreatedObject: 'sword',
            onExpire: (pos) => {
              vfx.spawnCreatedSword(pos.clone().setY(Math.max(1.0, pos.y)), player.yaw, 'planted');
              vfx.spawnSparkBurst(pos, 10, '#f5d061', '#ffffff', 7, 2.5, 0.4);
            },
          });
        }
        audio.playSlash(1.35);
        break;
      }

      // IRENA NORMAL E: 創造：黒碑 (Dramatic Ground Eruption OR Sky-Drop Meteor Monolith with Kintsugi Sigils & Debris!)
      case 'create_monolith': {
        if (!player.grounded && player.position.y > 2.0) {
          const dropTarget = ctx.lockedEnemy
            ? ctx.lockedEnemy.position.clone()
            : player.position.clone().addScaledVector(forward, 8.5).setY(0);
          vfx.spawnCreatedMonolith(dropTarget.clone(), false, true);
          vfx.spawnExplosion(dropTarget, '#d4af37', 8.4, 0.65);
          vfx.spawnSpatialCrack(dropTarget.clone().add(new THREE.Vector3(0, 2.2, 0)), 3.0, '#f5d061');
          player.triggerCameraShake(0.58);
          audio.playExplosion(1.25);
          audio.playGlassShatter();
          aoeHit(dropTarget, 8.2, baseDmg * 1.25, '創造：黒碑落下', '#f5d061', {
            breaksShell: true,
            stunDuration: 1.15,
          });
        } else {
          const placePos = player.position.clone().addScaledVector(forward, 4.4);
          vfx.spawnCreatedMonolith(placePos, true, false);
          vfx.spawnShockwave(placePos, '#f5d061', 0.6, 6.2, 0.48);
          vfx.spawnSpatialCrack(placePos.clone().add(new THREE.Vector3(0, 2.0, 0)), 1.8, '#f5d061');
          player.triggerCameraShake(0.36);
          audio.playExplosion(0.9);
          aoeHit(placePos, 5.4, baseDmg * 0.88, '創造：黒碑', '#f5d061', { stunDuration: 0.8 });
        }
        break;
      }

      case 'destroy_resonance': {
        const wavePos = ctx.lockedEnemy
          ? ctx.lockedEnemy.position.clone()
          : player.position.clone().addScaledVector(forward, 6.8);
        vfx.spawnSpatialCrack(wavePos.clone().add(new THREE.Vector3(0, 1.8, 0)), 3.8, '#f5d061');
        vfx.spawnShockwave(wavePos, '#f8fafc', 0.9, 12.5, 0.52, true);
        vfx.spawnSparkBurst(wavePos.clone().add(new THREE.Vector3(0, 1.5, 0)), 30, '#f5d061', '#ffffff', 15, 4.0, 0.6);
        audio.playGlassShatter();
        player.triggerCameraShake(0.48);

        const detonated = vfx.consumeAllCreatedObjects();
        const virtualCount = vfx.consumeVirtualCreatedCount();
        const chainCount = detonated.length + virtualCount;
        const chainMult = 1 + Math.min(16, chainCount) * 0.14;

        if (chainCount >= 4) {
          ctx.onCutin(`創壊連鎖 ×${chainCount.toLocaleString()}`, '破壊：事象破砕・共鳴', '#f5d061');
        }
        if (chainCount > 0) {
          vfx.spawnExplosion(wavePos, '#f5d061', Math.min(14, 7.5 + chainCount * 0.25), 0.55);
          vfx.spawnShockwave(wavePos, '#fde047', 1.2, Math.min(22, 12 + chainCount * 0.35), 0.48, true);
          audio.playExplosion(1.35);
          player.triggerCameraShake(Math.min(0.85, 0.45 + chainCount * 0.015));
        }

        aoeHit(wavePos, 10.5, baseDmg * (1 + Math.min(8, chainCount) * 0.06), '破壊：事象破砕', '#f5d061', {
          breaksShell: true,
          ignoreDefense: true,
          stunDuration: 1.0,
        });

        // Chain Resonance damage across all created objects, with ultra-light VFX capped at 3 bursts
        let prevPos = wavePos;
        for (let i = 0; i < detonated.length; i++) {
          const obj = detonated[i];
          const burstPos =
            obj.mode === 'orbit' && ctx.lockedEnemy
              ? ctx.lockedEnemy.position
                  .clone()
                  .add(new THREE.Vector3((Math.random() - 0.5) * 3.5, 1.2, (Math.random() - 0.5) * 3.5))
              : obj.position.clone();
          if (i < 3) {
            vfx.spawnChainResonanceArc(prevPos, burstPos, i % 2 === 0 ? '#f5d061' : '#ffffff');
            vfx.spawnShockwave(burstPos, '#fde047', 0.5, 6.5, 0.32, true);
          }
          prevPos = burstPos;
          aoeHit(burstPos, 7.6, baseDmg * 0.52 * chainMult, `創壊連鎖 ×${i + 1}`, '#fde047', {
            breaksShell: true,
            ignoreDefense: true,
            stunDuration: 0.45,
          });
        }
        if (virtualCount > 0) {
          aoeHit(wavePos, 14, baseDmg * 0.52 * chainMult * virtualCount, `虚無・創壊 ×${virtualCount.toLocaleString()}`, '#fde047', {
            breaksShell: true,
            ignoreDefense: true,
            stunDuration: 1.5,
          });
        }
        break;
      }

      // ================== 6B. IRENA (CHAOS MODE 3 REWRITTEN SKILLS) ==================
      case 'chaos_feathers': {
        if (vfx.getOrbitObjects().length < 8) {
          vfx.spawnCreatedSword(origin.clone().add(new THREE.Vector3(0, 0.8, 0)), player.yaw, 'orbit');
        }
        for (let i = -3; i <= 3; i++) {
          const spreadDir = aimDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.11);
          const feather = new THREE.Mesh(
            new THREE.ConeGeometry(0.16, 1.25, 4),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#f8fafc' : '#f5d061' }),
          );
          feather.rotation.x = Math.PI / 2;
          const startPos = origin.clone().add(new THREE.Vector3(0, 0.45, 0));
          feather.position.copy(startPos);

          vfx.spawnProjectile({
            owner: 'player',
            kind: 'chaos_feather',
            mesh: feather,
            position: startPos,
            velocity: spreadDir.multiplyScalar(44),
            radius: 1.15,
            damage: baseDmg * 0.36,
            life: 0.9,
            color: '#fde047',
            trailColor: i % 2 === 0 ? '#ffffff' : '#f5d061',
            label: '羽刃散華',
            onExpire: (pos) => {
              if (Math.random() < 0.75) {
                vfx.spawnCreatedFeather(pos.clone().setY(Math.max(1.2, pos.y)));
              }
            },
          });
        }
        vfx.spawnSparkBurst(origin, 18, '#f5d061', '#ffffff', 12, 3.0, 0.42);
        audio.playSlash(1.55);
        break;
      }

      // IRENA CHAOS E: 完全解放（リリース） — Convergence Tethers + Colossal Gold-Black Spiral Chaos Cannon!
      case 'chaos_release': {
        const absorbed = vfx.consumeAllCreatedObjects(origin);
        const virtualCount = vfx.consumeVirtualCreatedCount();
        const absorbedCount = absorbed.length + virtualCount;
        for (const obj of absorbed) {
          vfx.spawnChainResonanceArc(obj.position, origin, '#fde047');
        }
        const scaleBoost = 1 + absorbedCount * 0.22;
        const beamLength = Math.min(500, 34 + absorbedCount * 2.2);
        const beamRadius = 1.85 * Math.min(5.0, 1 + absorbedCount * 0.15);
        const totalDmg = baseDmg * scaleBoost;

        const absorbedLabel =
          absorbedCount >= 1e68
            ? `${(absorbedCount / 1e68).toLocaleString(undefined, { maximumFractionDigits: 2 })}無量大数`
            : absorbedCount >= 1e12
              ? `${(absorbedCount / 1e12).toLocaleString(undefined, { maximumFractionDigits: 2 })}兆`
              : absorbedCount.toLocaleString();
        ctx.onCutin(
          absorbedCount > 0 ? `創壊吸収 ×${absorbedLabel}` : '混沌・収束照射',
          '完全解放（リリース）',
          '#f5d061',
        );
        vfx.spawnChaosReleaseBeam(
          origin,
          aimDir,
          beamLength,
          beamRadius,
          absorbed.map((o) => o.position.clone()),
        );
        vfx.spawnSpatialCrack(origin.clone().addScaledVector(aimDir, 2.8), 3.4, '#fde047');
        player.triggerCameraShake(0.75);
        audio.playExplosion(1.4);
        audio.playGlassShatter();

        lineHit(origin, aimDir, beamLength, beamRadius * 1.45, totalDmg, '完全解放（リリース）', '#fde047', {
          breaksShell: true,
          ignoreDefense: true,
          stunDuration: 1.5,
        });
        break;
      }

      case 'chaos_eater': {
        ctx.onCutin('混沌・破壊顕現', '混沌喰い（カオス・イーター）', '#d4af37');
        const originPos = player.position.clone();
        vfx.spawnChaosEaterDragon(originPos);
        player.triggerCameraZoomOut(6.2, 1.85);
        player.launchSkyward(10.5);
        player.flightActive = true;
        player.triggerCameraShake(0.65);
        audio.playDragonRoar();

        for (const e of enemies.getAllTargets()) {
          const dist = e.position.distanceTo(originPos);
          if (dist <= 18.0 + e.spec.scale && dist > 1.0) {
            e.position.lerp(originPos, 0.52);
          }
        }

        aoeHit(originPos, 17.0, baseDmg * 0.35, '混沌喰い・丸呑', '#f5d061', {
          breaksShell: true,
          ignoreDefense: true,
          stunDuration: 1.5,
        });

        window.setTimeout(() => {
          player.launchSkyward(27.5);
          player.triggerCameraShake(0.78);
          audio.playExplosion(1.2);
          for (const e of enemies.getAllTargets()) {
            if (e.position.distanceTo(originPos) <= 17.5 + e.spec.scale) {
              ctx.dealDamageToEnemy(e, baseDmg * 0.85, {
                label: '混沌喰い・噛砕',
                color: '#fde047',
                breaksShell: true,
                ignoreDefense: true,
                stunDuration: 1.5,
              });
              enemies.launchEnemy(e, 15.0, 0.58);
            }
          }
        }, 960);
        break;
      }
    }
  }
}
