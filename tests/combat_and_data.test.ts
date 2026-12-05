import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AREAS,
  BINDING_VOWS,
  CHARACTERS,
  CURSED_TOOLS,
  ENEMIES,
  MISSIONS,
  getAreaById,
  getCharacterById,
  getCursedToolById,
  getEnemyById,
} from '../src/data';
import { CombatMetricsTracker } from '../src/combat/CombatMetrics';
import { CombatSystem } from '../src/combat/CombatSystem';

test('Game data catalogs are complete and cross-references resolve validly', () => {
  assert.equal(CHARACTERS.length, 6);
  assert.equal(ENEMIES.length, 11);
  assert.equal(AREAS.length, 5);
  assert.equal(MISSIONS.length, 7);
  assert.equal(CURSED_TOOLS.length, 6);
  assert.equal(BINDING_VOWS.length, 5);

  const areaIds = new Set(AREAS.map((a) => a.id));
  const enemyIds = new Set(ENEMIES.map((e) => e.id));
  const toolIds = new Set(CURSED_TOOLS.map((t) => t.id));

  for (const m of MISSIONS) {
    assert.ok(areaIds.has(m.areaId), `Missing areaId: ${m.areaId}`);
    assert.ok(enemyIds.has(m.boss.enemyId), `Missing boss enemyId: ${m.boss.enemyId}`);
    for (const sp of m.enemies) {
      assert.ok(enemyIds.has(sp.enemyId), `Missing enemyId: ${sp.enemyId}`);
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
