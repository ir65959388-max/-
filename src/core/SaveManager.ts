import {
  CHARACTERS,
  CURSED_TOOLS,
  GRADE_NAMES,
  REMNANTS,
  getRemnantById,
  type GraphicsQuality,
  type MissionRank,
  type MissionRecord,
  type SaveData,
} from '../data';

const RANK_ORDER: MissionRank[] = ['C', 'B', 'A', 'S', '特級'];

const STORAGE_KEY = 'project_tobari_save_v1';

function createDefaultSave(): SaveData {
  const charRefinement: Record<string, number> = {};
  for (const c of CHARACTERS) {
    charRefinement[c.id] = 1;
  }
  return {
    crystals: 400,
    xp: 0,
    gradeIndex: 0,
    selectedCharId: 'irena_oc',
    assistCharId: 'gojo',
    equippedToolId: 'slaughter_demon',
    equippedVowIds: ['reveal_hand'],
    equippedRemnantIds: [],
    limitBreakLv: 0,
    ownedToolIds: CURSED_TOOLS.filter((t) => t.ownedByDefault).map((t) => t.id),
    charRefinement,
    clearedMissionIds: [],
    sfxVolume: 0.55,
    graphicsQuality: 'medium',
    postProcessEnabled: false,
    unlockAllMissionsDebug: false,
    missionRecords: {},
  };
}

export class SaveManager {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    const def = createDefaultSave();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const graphicsQuality: GraphicsQuality =
        parsed.graphicsQuality === 'low' ||
        parsed.graphicsQuality === 'medium' ||
        parsed.graphicsQuality === 'high'
          ? parsed.graphicsQuality
          : def.graphicsQuality;
      const postProcessEnabled =
        typeof parsed.postProcessEnabled === 'boolean'
          ? parsed.postProcessEnabled
          : def.postProcessEnabled;
      const selectedCharId =
        parsed.selectedCharId && CHARACTERS.some((c) => c.id === parsed.selectedCharId)
          ? parsed.selectedCharId
          : def.selectedCharId;
      let assistCharId =
        parsed.assistCharId && CHARACTERS.some((c) => c.id === parsed.assistCharId)
          ? parsed.assistCharId
          : def.assistCharId;
      if (assistCharId === selectedCharId) {
        assistCharId = selectedCharId === 'gojo' ? 'yuji' : 'gojo';
      }
      const merged: SaveData = {
        ...def,
        ...parsed,
        selectedCharId,
        assistCharId,
        graphicsQuality,
        postProcessEnabled,
        charRefinement: { ...def.charRefinement, ...(parsed.charRefinement ?? {}) },
        ownedToolIds: Array.from(new Set([...def.ownedToolIds, ...(parsed.ownedToolIds ?? [])])),
        equippedVowIds: (parsed.equippedVowIds ?? def.equippedVowIds).slice(0, 2),
        equippedRemnantIds: (parsed.equippedRemnantIds ?? [])
          .filter((id) => REMNANTS.some((r) => r.id === id))
          .slice(0, 2),
        limitBreakLv:
          typeof parsed.limitBreakLv === 'number'
            ? Math.max(0, Math.min(20, Math.floor(parsed.limitBreakLv)))
            : 0,
        clearedMissionIds: parsed.clearedMissionIds ?? [],
        missionRecords: { ...(parsed.missionRecords ?? {}) },
      };
      return merged;
    } catch {
      return def;
    }
  }

  public save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // ignore storage quota issues
    }
  }

  public getData(): SaveData {
    return {
      ...this.data,
      charRefinement: { ...this.data.charRefinement },
      ownedToolIds: [...this.data.ownedToolIds],
      equippedVowIds: [...this.data.equippedVowIds],
      clearedMissionIds: [...this.data.clearedMissionIds],
      missionRecords: Object.fromEntries(
        Object.entries(this.data.missionRecords).map(([k, v]) => [k, { ...v }]),
      ),
    };
  }

  public getMissionRecord(missionId: string): MissionRecord | null {
    const r = this.data.missionRecords[missionId];
    return r ? { ...r } : null;
  }

  public getGradeName(): string {
    return GRADE_NAMES[Math.min(this.data.gradeIndex, GRADE_NAMES.length - 1)];
  }

  public getRefinementLv(charId: string): number {
    return this.data.charRefinement[charId] ?? 1;
  }

  public getRefinementCost(charId: string): number {
    const lv = this.getRefinementLv(charId);
    return 180 + (lv - 1) * 140;
  }

  public selectCharacter(charId: string): void {
    if (!CHARACTERS.some((c) => c.id === charId)) return;
    this.data.selectedCharId = charId;
    if (this.data.assistCharId === charId) {
      this.data.assistCharId = charId === 'gojo' ? 'yuji' : 'gojo';
    }
    this.save();
  }

  public selectAssistCharacter(charId: string): void {
    if (!CHARACTERS.some((c) => c.id === charId)) return;
    if (charId === this.data.selectedCharId) return;
    this.data.assistCharId = charId;
    this.save();
  }

  public equipTool(toolId: string): boolean {
    if (!this.data.ownedToolIds.includes(toolId)) return false;
    this.data.equippedToolId = toolId;
    this.save();
    return true;
  }

  public buyTool(toolId: string): { ok: boolean; reason?: string } {
    const tool = CURSED_TOOLS.find((t) => t.id === toolId);
    if (!tool) return { ok: false, reason: '不明な呪具です' };
    if (this.data.ownedToolIds.includes(toolId)) return { ok: false, reason: '所持済みです' };
    if (this.data.crystals < tool.price) return { ok: false, reason: '呪力結晶が不足しています' };
    this.data.crystals -= tool.price;
    this.data.ownedToolIds.push(toolId);
    this.data.equippedToolId = toolId;
    this.save();
    return { ok: true };
  }

  public upgradeRefinement(charId: string): { ok: boolean; newLv?: number; reason?: string } {
    const lv = this.getRefinementLv(charId);
    if (lv >= 10) return { ok: false, reason: '最大洗練度（Lv.10）に達しています' };
    const cost = this.getRefinementCost(charId);
    if (this.data.crystals < cost) return { ok: false, reason: '呪力結晶が不足しています' };
    this.data.crystals -= cost;
    this.data.charRefinement[charId] = lv + 1;
    this.save();
    return { ok: true, newLv: lv + 1 };
  }

  public toggleVow(vowId: string): void {
    const idx = this.data.equippedVowIds.indexOf(vowId);
    if (idx >= 0) {
      this.data.equippedVowIds.splice(idx, 1);
    } else {
      if (this.data.equippedVowIds.length >= 2) {
        this.data.equippedVowIds.shift();
      }
      this.data.equippedVowIds.push(vowId);
    }
    this.save();
  }

  public isRemnantUnlocked(remnantId: string): boolean {
    if (this.data.unlockAllMissionsDebug) return true;
    const spec = getRemnantById(remnantId);
    if (!spec) return false;
    if (!this.data.clearedMissionIds.includes(spec.unlockMissionId)) return false;
    if (spec.unlockMinRank === 'clear') return true;
    const rec = this.data.missionRecords[spec.unlockMissionId];
    if (!rec) return false;
    return rec.bestRank === 'S' || rec.bestRank === '特級';
  }

  public toggleRemnant(remnantId: string): { ok: boolean; reason?: string } {
    const idx = this.data.equippedRemnantIds.indexOf(remnantId);
    if (idx >= 0) {
      this.data.equippedRemnantIds.splice(idx, 1);
      this.save();
      return { ok: true };
    }
    if (!this.isRemnantUnlocked(remnantId)) {
      return { ok: false, reason: '未解放の記憶残滓です' };
    }
    if (this.data.equippedRemnantIds.length >= 2) {
      this.data.equippedRemnantIds.shift();
    }
    this.data.equippedRemnantIds.push(remnantId);
    this.save();
    return { ok: true };
  }

  public getLimitBreakCost(): number {
    return 1200 + this.data.limitBreakLv * 450;
  }

  public upgradeLimitBreak(): { ok: boolean; newLv?: number; reason?: string } {
    const hasMaxRefinement =
      this.data.unlockAllMissionsDebug ||
      Object.values(this.data.charRefinement).some((lv) => lv >= 10);
    if (!hasMaxRefinement) {
      return { ok: false, reason: '術式洗練 Lv.10 到達後に解放されます' };
    }
    if (this.data.limitBreakLv >= 20) {
      return { ok: false, reason: '極限鍛錬は最大（Lv.20）です' };
    }
    const cost = this.getLimitBreakCost();
    if (this.data.crystals < cost) {
      return { ok: false, reason: '呪力結晶が不足しています' };
    }
    this.data.crystals -= cost;
    this.data.limitBreakLv += 1;
    this.save();
    return { ok: true, newLv: this.data.limitBreakLv };
  }

  public addTestCrystals(amount = 1000): void {
    this.data.crystals += amount;
    this.save();
  }

  public addOpenWorldReward(crystals: number, xp: number): void {
    this.data.crystals += crystals;
    this.data.xp += xp;
    this.save();
  }

  public unlockWorldTourRelicReward(
    crystals: number,
    xp: number,
    grantRelic: boolean,
  ): string | null {
    this.data.crystals += crystals;
    this.data.xp += xp;
    let unlockedName: string | null = null;
    if (grantRelic) {
      const nextTool = CURSED_TOOLS.find((t) => !this.data.ownedToolIds.includes(t.id));
      if (nextTool) {
        this.data.ownedToolIds.push(nextTool.id);
        unlockedName = `呪具「${nextTool.name}」`;
      } else {
        this.data.crystals += 300;
        unlockedName = '秘宝換金ボーナス +300 結晶';
      }
    }
    this.save();
    return unlockedName;
  }

  public setUnlockAllMissionsDebug(enabled: boolean): void {
    this.data.unlockAllMissionsDebug = enabled;
    this.save();
  }

  public setSfxVolume(vol: number): void {
    this.data.sfxVolume = Math.max(0, Math.min(1, vol));
    this.save();
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.data.graphicsQuality = quality;
    this.save();
  }

  public setPostProcessEnabled(enabled: boolean): void {
    this.data.postProcessEnabled = enabled;
    this.save();
  }

  public recordMissionVictory(params: {
    missionId: string;
    crystals: number;
    xp: number;
    dropToolId?: string;
    unlocksGradeIndex: number;
    rank?: MissionRank;
    elapsedSec?: number;
  }): { droppedToolName?: string; promotedGrade?: string } {
    this.data.crystals += params.crystals;
    this.data.xp += params.xp;
    if (!this.data.clearedMissionIds.includes(params.missionId)) {
      this.data.clearedMissionIds.push(params.missionId);
    }

    const prev = this.data.missionRecords[params.missionId];
    const rank = params.rank;
    const elapsed = params.elapsedSec;
    if (prev || rank !== undefined || elapsed !== undefined) {
      const prevRank: MissionRank = prev ? prev.bestRank : 'C';
      const nextRank: MissionRank =
        rank !== undefined && (!prev || RANK_ORDER.indexOf(rank) > RANK_ORDER.indexOf(prevRank)) ? rank : prevRank;
      const prevTime = prev ? prev.bestTimeSec : Number.POSITIVE_INFINITY;
      const bestTimeSec = elapsed !== undefined && elapsed >= 0 ? Math.min(prevTime, elapsed) : prevTime;
      this.data.missionRecords[params.missionId] = {
        bestRank: nextRank,
        bestTimeSec: Number.isFinite(bestTimeSec) ? bestTimeSec : 0,
        clears: (prev ? prev.clears : 0) + 1,
      };
    }

    let promotedGrade: string | undefined;
    if (params.unlocksGradeIndex > this.data.gradeIndex) {
      this.data.gradeIndex = Math.min(GRADE_NAMES.length - 1, params.unlocksGradeIndex);
      promotedGrade = GRADE_NAMES[this.data.gradeIndex];
    }

    let droppedToolName: string | undefined;
    if (params.dropToolId && !this.data.ownedToolIds.includes(params.dropToolId)) {
      const tool = CURSED_TOOLS.find((t) => t.id === params.dropToolId);
      if (tool) {
        this.data.ownedToolIds.push(tool.id);
        droppedToolName = tool.name;
      }
    }

    this.save();
    return { droppedToolName, promotedGrade };
  }

  public resetAll(): void {
    this.data = createDefaultSave();
    this.save();
  }
}
