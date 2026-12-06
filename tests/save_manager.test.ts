import test, {afterEach, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {SaveManager} from '../src/core/SaveManager';
import {DpsTracker} from '../src/combat/DpsTracker';
import {CHARACTERS, CURSED_TOOLS, GRADE_NAMES} from '../src/data';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

interface WindowLike {
  window?: { localStorage: MemoryStorage };
}

const g = globalThis as unknown as WindowLike;
let originalWindow: WindowLike['window'];
let storage: MemoryStorage;

beforeEach(() => {
  originalWindow = g.window;
  storage = new MemoryStorage();
  g.window = {localStorage: storage};
});

afterEach(() => {
  if (originalWindow === undefined) {
    delete g.window;
  } else {
    g.window = originalWindow;
  }
});

test('永続化: 保存後に新規インスタンスで復元される', () => {
  const a = new SaveManager();
  a.addTestCrystals(500);
  const b = new SaveManager();
  assert.equal(b.getData().crystals, a.getData().crystals);
  assert.equal(b.getData().crystals, 900);
});

test('selectCharacter: 有効IDのみ反映', () => {
  const sm = new SaveManager();
  const other = CHARACTERS.find((c) => c.id !== sm.getData().selectedCharId);
  assert.ok(other);
  sm.selectCharacter(other.id);
  assert.equal(sm.getData().selectedCharId, other.id);
  sm.selectCharacter('no_such_char');
  assert.equal(sm.getData().selectedCharId, other.id);
});

test('buyTool / equipTool', () => {
  const sm = new SaveManager();
  const tool = CURSED_TOOLS.find((t) => !t.ownedByDefault && t.price > 0);
  assert.ok(tool);
  assert.equal(sm.equipTool(tool.id), false);
  assert.equal(sm.buyTool('unknown_tool').ok, false);
  sm.addTestCrystals(tool.price);
  const before = sm.getData().crystals;
  assert.equal(sm.buyTool(tool.id).ok, true);
  assert.equal(sm.getData().crystals, before - tool.price);
  assert.ok(sm.getData().ownedToolIds.includes(tool.id));
  assert.equal(sm.getData().equippedToolId, tool.id);
  assert.equal(sm.buyTool(tool.id).ok, false);
  assert.equal(sm.equipTool('slaughter_demon'), true);
  assert.equal(sm.getData().equippedToolId, 'slaughter_demon');
});

test('buyTool: 結晶不足は失敗', () => {
  const sm = new SaveManager();
  const tool = CURSED_TOOLS.find((t) => !t.ownedByDefault && t.price > 400);
  assert.ok(tool);
  const r = sm.buyTool(tool.id);
  assert.equal(r.ok, false);
  assert.equal(sm.getData().crystals, 400);
});

test('upgradeRefinement: Lv.10で上限', () => {
  const sm = new SaveManager();
  sm.addTestCrystals(1_000_000);
  const id = CHARACTERS[0].id;
  for (let lv = 1; lv < 10; lv++) {
    const r = sm.upgradeRefinement(id);
    assert.equal(r.ok, true);
    assert.equal(r.newLv, lv + 1);
  }
  assert.equal(sm.getRefinementLv(id), 10);
  const capped = sm.upgradeRefinement(id);
  assert.equal(capped.ok, false);
  assert.equal(sm.getRefinementLv(id), 10);
});

test('upgradeRefinement: 結晶不足は失敗', () => {
  const sm = new SaveManager();
  sm.addTestCrystals(-sm.getData().crystals);
  assert.equal(sm.upgradeRefinement(CHARACTERS[0].id).ok, false);
  assert.equal(sm.getRefinementLv(CHARACTERS[0].id), 1);
});

test('toggleVow: 最大2つ制約', () => {
  const sm = new SaveManager();
  sm.toggleVow('a');
  assert.deepEqual(sm.getData().equippedVowIds, ['reveal_hand', 'a']);
  sm.toggleVow('b');
  assert.equal(sm.getData().equippedVowIds.length, 2);
  assert.deepEqual(sm.getData().equippedVowIds, ['a', 'b']);
  sm.toggleVow('a');
  assert.deepEqual(sm.getData().equippedVowIds, ['b']);
});

test('recordMissionVictory: 報酬・昇級・ドロップ', () => {
  const sm = new SaveManager();
  const tool = CURSED_TOOLS.find((t) => !t.ownedByDefault);
  assert.ok(tool);
  const r = sm.recordMissionVictory({
    missionId: 'm_test',
    crystals: 100,
    xp: 50,
    dropToolId: tool.id,
    unlocksGradeIndex: 1,
  });
  const d = sm.getData();
  assert.equal(d.crystals, 500);
  assert.equal(d.xp, 50);
  assert.deepEqual(d.clearedMissionIds, ['m_test']);
  assert.equal(r.droppedToolName, tool.name);
  assert.equal(r.promotedGrade, GRADE_NAMES[1]);
  assert.equal(d.gradeIndex, 1);
  const r2 = sm.recordMissionVictory({
    missionId: 'm_test',
    crystals: 0,
    xp: 0,
    dropToolId: tool.id,
    unlocksGradeIndex: 1,
  });
  assert.equal(r2.droppedToolName, undefined);
  assert.equal(r2.promotedGrade, undefined);
  assert.equal(sm.getData().clearedMissionIds.length, 1);
});

test('recordMissionVictory: 最高ランク・最速タイム・クリア回数を保持', () => {
  const sm = new SaveManager();
  const base = {missionId: 'm1_sugisawa_patrol', crystals: 0, xp: 0, unlocksGradeIndex: 0};
  assert.equal(sm.getMissionRecord('m1_sugisawa_patrol'), null);
  sm.recordMissionVictory({...base, rank: 'B', elapsedSec: 200});
  sm.recordMissionVictory({...base, rank: 'S', elapsedSec: 240});
  sm.recordMissionVictory({...base, rank: 'A', elapsedSec: 150});
  const rec = new SaveManager().getMissionRecord('m1_sugisawa_patrol');
  assert.deepEqual(rec, {bestRank: 'S', bestTimeSec: 150, clears: 3});
});

test('DpsTracker: ローリング窓・コンボ失効・ピーク', () => {
  const t = new DpsTracker();
  assert.equal(t.getSnapshot(), null);
  t.recordHit(100, 0);
  t.recordHit(150, 1);
  t.recordHit(50, 3);
  let s = t.getSnapshot();
  assert.ok(s);
  assert.equal(s.dps, 60);
  assert.equal(s.comboDamage, 300);
  assert.equal(s.maxHit, 150);
  assert.equal(s.hits, 3);
  t.update(5.5);
  s = t.getSnapshot();
  assert.ok(s);
  assert.equal(s.dps, 40);
  assert.equal(s.peakDps, 60);
  assert.equal(s.maxHit, 150);
  assert.equal(s.hits, 3);
  t.update(6.6);
  assert.equal(t.getSnapshot(), null);
  t.recordHit(10, 20);
  s = t.getSnapshot();
  assert.ok(s);
  assert.equal(s.comboDamage, 10);
  assert.equal(s.hits, 1);
  assert.equal(s.peakDps, 60);
  t.reset();
  assert.equal(t.getSnapshot(), null);
});

test('setGraphicsQuality / setPostProcessEnabled: 永続化とフォールバック', () => {
  const sm = new SaveManager();
  assert.equal(sm.getData().graphicsQuality, 'medium');
  assert.equal(sm.getData().postProcessEnabled, false);

  sm.setGraphicsQuality('low');
  sm.setPostProcessEnabled(true);

  const reloaded = new SaveManager();
  assert.equal(reloaded.getData().graphicsQuality, 'low');
  assert.equal(reloaded.getData().postProcessEnabled, true);

  reloaded.setGraphicsQuality('high');
  reloaded.setPostProcessEnabled(false);
  const reloaded2 = new SaveManager();
  assert.equal(reloaded2.getData().graphicsQuality, 'high');
  assert.equal(reloaded2.getData().postProcessEnabled, false);

  reloaded2.resetAll();
  const afterReset = new SaveManager();
  assert.equal(afterReset.getData().graphicsQuality, 'medium');
  assert.equal(afterReset.getData().postProcessEnabled, false);
});

test('selectAssistCharacter: 援護術師の保存とメイン術師重複時の自動切替', () => {
  const sm = new SaveManager();
  assert.equal(sm.getData().selectedCharId, 'irena_oc');
  assert.equal(sm.getData().assistCharId, 'gojo');

  // Cannot set assist to the currently active main character
  sm.selectAssistCharacter('irena_oc');
  assert.equal(sm.getData().assistCharId, 'gojo');

  // Switch assist to megumi
  sm.selectAssistCharacter('megumi');
  assert.equal(sm.getData().assistCharId, 'megumi');

  const reloaded = new SaveManager();
  assert.equal(reloaded.getData().assistCharId, 'megumi');

  // Selecting megumi as main auto-reassigns assist so main and assist never collide
  reloaded.selectCharacter('megumi');
  assert.equal(reloaded.getData().selectedCharId, 'megumi');
  assert.notEqual(reloaded.getData().assistCharId, 'megumi');
});

test('toggleRemnant & upgradeLimitBreak: 記憶残滓の解放・最大2枠装備と極限鍛錬の強化条件', () => {
  const sm = new SaveManager();
  assert.equal(sm.isRemnantUnlocked('remnant_yuji'), false);
  assert.equal(sm.toggleRemnant('remnant_yuji').ok, false);

  // Clear trial missions to unlock remnants
  sm.recordMissionVictory({
    missionId: 'm10_sorcerer_trial_students',
    crystals: 500,
    xp: 1000,
    unlocksGradeIndex: 4,
    rank: 'S',
    elapsedSec: 60,
  });
  sm.recordMissionVictory({
    missionId: 'm11_sorcerer_trial_toji',
    crystals: 600,
    xp: 1000,
    unlocksGradeIndex: 4,
    rank: 'A',
    elapsedSec: 60,
  });
  sm.recordMissionVictory({
    missionId: 'm12_sorcerer_trial_gojo',
    crystals: 700,
    xp: 1000,
    unlocksGradeIndex: 4,
    rank: 'A',
    elapsedSec: 60,
  });

  assert.equal(sm.isRemnantUnlocked('remnant_yuji'), true);
  assert.equal(sm.isRemnantUnlocked('remnant_megumi'), true);
  assert.equal(sm.isRemnantUnlocked('remnant_toji'), true);
  assert.equal(sm.isRemnantUnlocked('remnant_gojo'), true);

  // Max 2 equipped remnants (oldest rotates out)
  assert.equal(sm.toggleRemnant('remnant_yuji').ok, true);
  assert.equal(sm.toggleRemnant('remnant_megumi').ok, true);
  assert.deepEqual(sm.getData().equippedRemnantIds, ['remnant_yuji', 'remnant_megumi']);
  assert.equal(sm.toggleRemnant('remnant_toji').ok, true);
  assert.deepEqual(sm.getData().equippedRemnantIds, ['remnant_megumi', 'remnant_toji']);

  // Limit Break requires Lv.10 refinement on at least one character
  sm.addTestCrystals(50000);
  assert.equal(sm.upgradeLimitBreak().ok, false);

  for (let i = 0; i < 9; i++) {
    sm.upgradeRefinement('irena_oc');
  }
  assert.equal(sm.getData().charRefinement['irena_oc'], 10);

  const lbRes = sm.upgradeLimitBreak();
  assert.equal(lbRes.ok, true);
  assert.equal(lbRes.newLv, 1);
  assert.equal(sm.getData().limitBreakLv, 1);
});
