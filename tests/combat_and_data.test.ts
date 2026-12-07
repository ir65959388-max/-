import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AREAS,
  BINDING_VOWS,
  CHARACTERS,
  CURSED_TOOLS,
  ENEMIES,
  MISSIONS,
  REMNANTS,
  getAreaById,
  getCharacterById,
  getCursedToolById,
  getEnemyById,
} from '../src/data';
import { CombatMetricsTracker } from '../src/combat/CombatMetrics';
import { CombatSystem } from '../src/combat/CombatSystem';
import { getAssistMeta } from '../src/combat/AssistSystem';
import { computeInitialClashState } from '../src/combat/DomainSystem';
import { selectEnemyAttack } from '../src/entities/EnemyAI';
import { OPEN_WORLD_FAST_TRAVEL_ZONES } from '../src/world/OpenWorldManager';
import { WORLD_TOUR_FAST_TRAVEL_ZONES } from '../src/world/WorldTourManager';
import { WORLD_TOUR_WATER_LEVEL, worldTourHeightAt } from '../src/world/WorldTourTerrain';

test('Game data catalogs are complete and cross-references resolve validly', () => {
  assert.equal(CHARACTERS.length, 6);
  assert.equal(ENEMIES.length, 15);
  assert.equal(AREAS.length, 8);
  assert.equal(MISSIONS.length, 13);
  assert.equal(CURSED_TOOLS.length, 6);
  assert.equal(BINDING_VOWS.length, 5);
  assert.equal(REMNANTS.length, 5);

  const areaIds = new Set(AREAS.map((a) => a.id));
  const enemyIds = new Set(ENEMIES.map((e) => e.id));
  const toolIds = new Set(CURSED_TOOLS.map((t) => t.id));

  for (const m of MISSIONS) {
    assert.ok(areaIds.has(m.areaId), `Missing areaId: ${m.areaId}`);
    assert.ok(enemyIds.has(m.boss.enemyId), `Missing boss enemyId: ${m.boss.enemyId}`);
    for (const sp of m.enemies) {
      assert.ok(enemyIds.has(sp.enemyId), `Missing enemyId: ${sp.enemyId}`);
    }
    for (const wave of m.waves ?? []) {
      for (const sp of wave.enemies) {
        assert.ok(enemyIds.has(sp.enemyId), `Missing wave enemyId: ${sp.enemyId}`);
      }
      if (wave.boss) {
        assert.ok(enemyIds.has(wave.boss.enemyId), `Missing wave boss enemyId: ${wave.boss.enemyId}`);
      }
    }
    if (m.dropToolId) {
      assert.ok(toolIds.has(m.dropToolId), `Missing dropToolId: ${m.dropToolId}`);
    }
  }

  // Fallback lookups return valid entries
  assert.equal(getCharacterById('irena_oc').id, 'irena_oc');
  assert.equal(getAreaById('shibuya_night').id, 'shibuya_night');
  assert.equal(getEnemyById('sukuna_true').id, 'sukuna_true');
  assert.equal(getCursedToolById('inverted_spear').id, 'inverted_spear');
});

test('CombatMetricsTracker tracks statistics and evaluates mission rank bounds', () => {
  const tracker = new CombatMetricsTracker();
  tracker.recordDamageDealt(4200);
  tracker.recordBlackFlash();
  tracker.recordBlackFlash();
  tracker.recordJustDodge();
  tracker.recordDestroyParry();
  tracker.recordChain(18);
  tracker.recordDomainShattered();

  const snap = tracker.getSnapshot();
  assert.equal(snap.totalDamageDealt, 4200);
  assert.equal(snap.blackFlashCount, 2);
  assert.equal(snap.justDodgeCount, 1);
  assert.equal(snap.destroyParryCount, 1);
  assert.equal(snap.maxChain, 18);
  assert.equal(snap.domainsShattered, 1);

  const specialGrade = tracker.evaluateRank(true, 48, null);
  assert.equal(specialGrade.rank, '特級');

  const defeat = tracker.evaluateRank(false, 90, null);
  assert.equal(defeat.rank, 'C');

  tracker.reset();
  tracker.recordDamageTaken(2600);
  const slowClear = tracker.evaluateRank(true, 220, null);
  assert.ok(['B', 'C'].includes(slowClear.rank));
});

test('CombatSystem calculates vows, CE circulation, RCT unlock, and Chaos skills accurately', () => {
  const yuji = getCharacterById('yuji');
  const combatYujiLow = new CombatSystem(yuji, 'slaughter_demon', ['short_battle'], 1, 0);
  assert.equal(combatYujiLow.getMissionTimeLimit(), 150);
  assert.equal(combatYujiLow.getCrystalMultiplier(), 2.0);
  assert.equal(combatYujiLow.isRctUnlocked(), false);

  const combatYujiG1 = new CombatSystem(yuji, 'slaughter_demon', ['balance_of_life', 'last_stand'], 1, 4);
  assert.equal(combatYujiG1.isRctDisabledByVow(), true);
  assert.equal(combatYujiG1.isRctUnlocked(), false);
  assert.equal(combatYujiG1.maxHp, Math.round(yuji.maxHp * 1.45));

  combatYujiG1.hp = Math.floor(combatYujiG1.maxHp * 0.25);
  assert.equal(combatYujiG1.isLastStandActive(), true);
  combatYujiG1.ce = 0;
  assert.equal(combatYujiG1.canSpendCe(50), true);

  // Toji has 0 maxCe and never fails CE checks
  const toji = getCharacterById('toji');
  const combatToji = new CombatSystem(toji, 'inverted_spear', [], 3, 5);
  assert.equal(combatToji.canSpendCe(100), true);
  combatToji.spendCe(100);
  assert.equal(combatToji.ce, 0);

  // Irena Chaos Mode swaps skill list dynamically
  const irena = getCharacterById('irena_oc');
  const combatIrena = new CombatSystem(irena, 'slaughter_demon', [], 1, 5);
  assert.equal(combatIrena.isRctUnlocked(), true);
  assert.equal(combatIrena.getActiveSkills()[0].id, irena.skills[0].id);
  combatIrena.chaosTimer = 20;
  assert.equal(combatIrena.getActiveSkills()[0].id, irena.chaosMode!.skills[0].id);
});

test('computeInitialClashState computes barrier, refinement, and Zone bonuses within bounds', () => {
  const baseCalc = computeInitialClashState(
    { clashPower: 80, openBarrier: false },
    { clashPower: 80, openBarrier: false },
    1,
    false,
  );
  const boostedCalc = computeInitialClashState(
    { clashPower: 80, openBarrier: true },
    { clashPower: 80, openBarrier: false },
    5,
    true,
  );
  assert.ok(boostedCalc.playerPower > baseCalc.playerPower);
  assert.ok(boostedCalc.initialProgress > baseCalc.initialProgress);
  assert.ok(boostedCalc.initialProgress >= 30 && boostedCalc.initialProgress <= 70);

  const clampedHigh = computeInitialClashState(
    { clashPower: 200, openBarrier: true },
    { clashPower: 40, openBarrier: false },
    10,
    true,
  );
  const clampedLow = computeInitialClashState(
    { clashPower: 20, openBarrier: false },
    { clashPower: 200, openBarrier: true },
    1,
    false,
  );
  assert.equal(clampedHigh.initialProgress, 70);
  assert.equal(clampedLow.initialProgress, 30);
});

test('selectEnemyAttack prevents heavy ultimate repeats and adapts to distance', () => {
  assert.equal(selectEnemyAttack({ attacks: [], isBoss: false }, 5, false, null), null);
  assert.equal(selectEnemyAttack({ attacks: ['melee_swipe'], isBoss: false }, 5, false, 'melee_swipe'), 'melee_swipe');

  const sukuna = getEnemyById('sukuna_true');
  // Never picks heavy ultimate twice in a row regardless of RNG sample
  for (const r of [0, 0.25, 0.5, 0.75, 0.99]) {
    const picked = selectEnemyAttack(sukuna, 12, true, 'world_cutting_slash', () => r);
    assert.notEqual(picked, 'world_cutting_slash');
  }

  // Favors close-range melee move when close & low-end RNG hits weighted bucket
  const simpleSpec = { attacks: ['boss_cleave', 'curse_bolt'], isBoss: true };
  assert.equal(selectEnemyAttack(simpleSpec, 4, false, null, () => 0.4), 'boss_cleave');
  assert.equal(selectEnemyAttack(simpleSpec, 24, false, null, () => 0.4), 'curse_bolt');
});

test('Character skills have positive cooldowns and CombatSystem clamps/resets them cleanly', () => {
  for (const c of CHARACTERS) {
    for (const sk of c.skills) {
      assert.ok(sk.cooldown > 0, `${c.id}/${sk.name} cooldown must be non-zero`);
    }
  }
  const combat = new CombatSystem(getCharacterById('yuji'), 'slaughter_demon', [], 1, 0);
  Reflect.set(combat, 'skillCooldowns', [-3, Number.NaN, 2]);
  combat.clampCooldowns();
  assert.deepEqual(Reflect.get(combat, 'skillCooldowns'), [0, 0, 2]);
  Reflect.set(combat, 'skillCooldowns', [5, 4, 3]);
  combat.recomputeStats(true);
  assert.deepEqual(Reflect.get(combat, 'skillCooldowns'), [0, 0, 0]);
});

test('Gojo infinityBarrier, Toji parkour_master and Yuji blackFlashStreak mechanics', () => {
  assert.equal(getCharacterById('gojo').infinityBarrier, true);
  assert.equal(getCharacterById('toji').flightType, 'parkour_master');
  assert.equal(getCharacterById('toji').infinityBarrier, false);

  const yuji = new CombatSystem(getCharacterById('yuji'), 'slaughter_demon', [], 1, 0);
  assert.equal(yuji.getBlackFlashStreak(), 0);
  Reflect.set(yuji, 'blackFlashStreak', 3);
  yuji.recomputeStats(true);
  assert.equal(yuji.getBlackFlashStreak(), 0);
  assert.equal(yuji.zoneTimer, 0);
});

test('Assist metadata covers all 6 characters and sorcerer trial bosses select valid attacks', () => {
  for (const c of CHARACTERS) {
    const meta = getAssistMeta(c.id);
    assert.ok(meta.skillName.length > 0, `Missing assist skillName for ${c.id}`);
    assert.ok(meta.summary.length > 0, `Missing assist summary for ${c.id}`);
    assert.ok(meta.maxCooldown >= 8, `Assist cooldown too low for ${c.id}`);
  }

  for (const bossId of ['boss_yuji', 'boss_megumi', 'boss_toji', 'boss_gojo']) {
    const boss = getEnemyById(bossId);
    assert.equal(boss.isBoss, true);
    const closePick = selectEnemyAttack(boss, 3.5, true, null, () => 0.35);
    const farPick = selectEnemyAttack(boss, 18, true, null, () => 0.85);
    assert.ok(closePick && boss.attacks.includes(closePick), `Invalid close pick for ${bossId}: ${closePick}`);
    assert.ok(farPick && boss.attacks.includes(farPick), `Invalid far pick for ${bossId}: ${farPick}`);
  }

  const gojoBoss = getEnemyById('boss_gojo');
  for (const r of [0, 0.3, 0.7, 0.99]) {
    const picked = selectEnemyAttack(gojoBoss, 12, true, 'gojo_hollow_purple', () => r);
    assert.notEqual(picked, 'gojo_hollow_purple');
  }
});

test('Irena Chaos Mode duration is 18s and extendChaosDuration caps bonus extension at +10s', () => {
  const irena = getCharacterById('irena_oc');
  assert.equal(irena.chaosMode?.duration, 18);

  const combat = new CombatSystem(irena, 'slaughter_demon', [], 1, 0);
  assert.equal(combat.extendChaosDuration(0.4), 0);

  combat.chaosTimer = 18;
  assert.equal(combat.extendChaosDuration(0.4), 0.4);
  assert.equal(combat.chaosTimer, 18.4);

  // Extending beyond the +10s cap stops at +10s total
  for (let i = 0; i < 40; i++) {
    combat.extendChaosDuration(0.4);
  }
  assert.ok(Math.abs(combat.chaosTimer - 28) < 1e-6);
});

test('Irena maintenance drain scales with created objects and stops during Chaos Mode', () => {
  const irena = getCharacterById('irena_oc');
  const combat = new CombatSystem(irena, 'slaughter_demon', [], 1, 0);
  assert.equal(combat.destructionMass, 4);
  assert.equal(combat.getIrenaMaintenanceDrain(0), 0);

  const drain4 = combat.getIrenaMaintenanceDrain(4);
  const drain16 = combat.getIrenaMaintenanceDrain(16);
  assert.ok(drain4 > 0);
  // Non-linear scaling: 16 objects costs more than 4x the drain of 4 objects
  assert.ok(drain16 > drain4 * 4);

  // Chaos Mode removes maintenance drain
  combat.chaosTimer = 10;
  assert.equal(combat.getIrenaMaintenanceDrain(16), 0);

  // Other characters have zero maintenance drain
  const yujiCombat = new CombatSystem(getCharacterById('yuji'), 'slaughter_demon', [], 1, 0);
  assert.equal(yujiCombat.getIrenaMaintenanceDrain(10), 0);
});

test('Memory Remnants and Limit Break scale CombatSystem vitals and destructionMass cap', () => {
  const irena = getCharacterById('irena_oc');
  const base = new CombatSystem(irena, 'slaughter_demon', [], 1, 0, [], 0);
  assert.equal(base.getDestructionMaxMass(), 12);

  const boosted = new CombatSystem(irena, 'slaughter_demon', [], 1, 0, ['remnant_toji'], 5);
  assert.equal(boosted.getDestructionMaxMass(), 16);
  // Limit Break Lv.5 adds +20% MaxHP and MaxCE
  assert.equal(boosted.maxHp, Math.round(base.maxHp * 1.2));
  assert.equal(boosted.maxCe, Math.round(base.maxCe * 1.2));
});

test('All 5 non-Irena characters expose unique combat gimmick badges', () => {
  assert.equal(new CombatSystem(getCharacterById('irena_oc'), 'slaughter_demon', [], 1, 0).getCharGimmickBadge(), undefined);
  for (const id of ['yuji', 'megumi', 'gojo', 'sukuna', 'toji'] as const) {
    const c = new CombatSystem(getCharacterById(id), 'slaughter_demon', [], 1, 0);
    const badge = c.getCharGimmickBadge();
    assert.ok(badge && badge.label.length > 0 && badge.detail.length > 0, `Missing gimmick badge for ${id}`);
  }
});

test('Irena Chaos gauge locks during Chaos Mode, drains 3x for objects, and uses 0.1s normal skill cooldowns', () => {
  const irena = getCharacterById('irena_oc');
  assert.ok(irena.skills.every((s) => s.cooldown === 0.1));
  assert.equal(irena.chaosMode?.skills[0].cooldown, 1);
  assert.equal(irena.chaosMode?.skills[1].cooldown, 2);
  assert.equal(irena.chaosMode?.skills[2].cooldown, 3.25);

  const combat = new CombatSystem(irena, 'slaughter_demon', [], 1, 0);
  combat.domainGauge = 0;
  combat.addDomainGauge(20);
  assert.equal(combat.domainGauge, 9); // 20 * 0.45

  // During Chaos Mode, domainGauge never increases
  combat.chaosTimer = 10;
  combat.addDomainGauge(50);
  assert.equal(combat.domainGauge, 9);

  // 2x maintenance drain outside Chaos Mode
  combat.chaosTimer = 0;
  assert.ok(Math.abs(combat.getIrenaMaintenanceDrain(10) - 18) < 1e-6);
});

test('Open World area and 5 fast-travel zones are registered cleanly', () => {
  const ow = getAreaById('tokyo_open_world');
  assert.equal(ow.size, 620);
  assert.deepEqual(ow.spawnPoint, [0, 0, 210]);
  assert.equal(OPEN_WORLD_FAST_TRAVEL_ZONES.length, 5);
  assert.equal(OPEN_WORLD_FAST_TRAVEL_ZONES[0].id, 'hub');
});

test('World Tour area and 8 Haizora regions fast-travel zones are registered cleanly', () => {
  const wt = getAreaById('world_tour');
  assert.equal(wt.size, 28000);
  assert.deepEqual(wt.spawnPoint, [0, 35, 0]);
  assert.equal(WORLD_TOUR_FAST_TRAVEL_ZONES.length, 8);
  assert.equal(WORLD_TOUR_FAST_TRAVEL_ZONES[0].id, 'plains');
  assert.equal(WORLD_TOUR_FAST_TRAVEL_ZONES[6].id, 'ash');
});

test('WorldTourTerrain heightmap flattens country plateaus and forms northern sea basin', () => {
  assert.ok(Math.abs(worldTourHeightAt(0, 290)) < 1e-3);
  assert.ok(Math.abs(worldTourHeightAt(0, 0)) < 1e-3);
  assert.ok(Math.abs(worldTourHeightAt(-255, 0)) < 1e-3);
  assert.ok(Math.abs(worldTourHeightAt(255, 0)) < 1e-3);
  assert.ok(worldTourHeightAt(0, -265) < WORLD_TOUR_WATER_LEVEL);
});

