import React, { useState } from 'react';
import { X, Sword, ScrollText, ShieldAlert, Settings2, Check, Sparkles, Volume2, RotateCcw, Monitor } from 'lucide-react';
import {
  AREAS,
  BINDING_VOWS,
  CHARACTERS,
  CURSED_TOOLS,
  GRADE_NAMES,
  MISSIONS,
  REMNANTS,
  type GraphicsQuality,
  type SaveData,
} from '../data';
import { getAssistMeta } from '../combat/AssistSystem';

interface HubMenuModalProps {
  open: boolean;
  save: SaveData;
  onClose: () => void;
  onStartMission: (missionId: string) => void;
  onStartOpenWorld: () => void;
  onStartWorldTour: () => void;
  onSelectChar: (charId: string) => void;
  onSelectAssistChar: (charId: string) => void;
  onUpgradeRefinement: (charId: string) => { ok: boolean; reason?: string };
  onEquipTool: (toolId: string) => void;
  onBuyTool: (toolId: string) => { ok: boolean; reason?: string };
  onToggleVow: (vowId: string) => void;
  onToggleRemnant: (remnantId: string) => { ok: boolean; reason?: string };
  onUpgradeLimitBreak: () => { ok: boolean; newLv?: number; reason?: string };
  isRemnantUnlocked: (remnantId: string) => boolean;
  limitBreakCost: number;
  onAddTestCrystals: () => void;
  onToggleUnlockAll: (enabled: boolean) => void;
  onVolumeChange: (v: number) => void;
  onGraphicsQualityChange: (quality: GraphicsQuality) => void;
  onPostProcessToggle: (enabled: boolean) => void;
  onResetSave: () => void;
}

type TabId = 'missions' | 'characters' | 'tools' | 'remnants' | 'vows_settings';

export const HubMenuModal: React.FC<HubMenuModalProps> = ({
  open,
  save,
  onClose,
  onStartMission,
  onStartOpenWorld,
  onStartWorldTour,
  onSelectChar,
  onSelectAssistChar,
  onUpgradeRefinement,
  onEquipTool,
  onBuyTool,
  onToggleVow,
  onToggleRemnant,
  onUpgradeLimitBreak,
  isRemnantUnlocked,
  limitBreakCost,
  onAddTestCrystals,
  onToggleUnlockAll,
  onVolumeChange,
  onGraphicsQualityChange,
  onPostProcessToggle,
  onResetSave,
}) => {
  const [tab, setTab] = useState<TabId>('missions');
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const gradeName = GRADE_NAMES[Math.min(save.gradeIndex, GRADE_NAMES.length - 1)];
  const maxStatHp = Math.max(...CHARACTERS.map((c) => c.maxHp), 1);
  const maxStatCe = Math.max(...CHARACTERS.map((c) => c.maxCe), 1);
  const maxStatAtk = Math.max(...CHARACTERS.map((c) => c.baseAtk), 1);

  const flashMsg = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2400);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 backdrop-blur-md p-3 sm:p-5">
      <div className="clip-chamfer relative flex h-[min(88vh,780px)] w-full max-w-5xl flex-col bg-[#080a10]/96 border border-white/10 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* Top Kintsugi Gold Hairline */}
        <div className="pointer-events-none h-[2px] w-full bg-gradient-to-r from-transparent via-amber-400/80 to-transparent" />

        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/8 px-6 py-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-7 w-[2px] bg-gradient-to-b from-amber-300 via-amber-500 to-transparent shrink-0" />
              <div className="min-w-0">
                <div className="font-mono-num text-[10px] tracking-[0.26em] text-amber-300/75 uppercase">
                  PROJECT TOBARI
                </div>
                <h1 className="font-serif-jp text-lg sm:text-xl font-bold tracking-[0.12em] text-slate-50 truncate">
                  呪術高専・拠点メニュー
                </h1>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-3 pl-4 border-l border-white/10 text-xs text-slate-400">
              <span>
                等級 <strong className="text-slate-100 font-semibold ml-0.5">{gradeName}</strong>
              </span>
              <span aria-hidden="true" className="text-white/20">·</span>
              <span className="font-mono-num">
                呪力結晶{' '}
                <strong className="text-amber-300 font-bold ml-0.5">
                  {save.crystals.toLocaleString()}
                </strong>
              </span>
              <span aria-hidden="true" className="text-white/20">·</span>
              <span className="font-mono-num text-slate-300">
                {save.xp.toLocaleString()} <span className="text-slate-500">XP</span>
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="clip-chamfer-sm flex items-center gap-1.5 border border-white/12 bg-white/[0.03] px-3.5 py-1.5 text-xs text-slate-300 hover:bg-white/[0.09] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>閉じる</span>
            <span className="font-mono-num text-[10px] text-slate-500">(M)</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-white/8 bg-[#05060a]/85 px-6 overflow-x-auto">
          {(
            [
              { id: 'missions', label: '任務ボード', sub: `${save.clearedMissionIds.length}/${MISSIONS.length}`, icon: ScrollText },
              { id: 'characters', label: '術師・術式洗練', sub: `${CHARACTERS.length}名`, icon: Sword },
              { id: 'tools', label: '呪具庫', sub: `${save.ownedToolIds.length}/${CURSED_TOOLS.length}`, icon: ShieldAlert },
              { id: 'remnants', label: '記憶残滓・鍛錬', sub: `${save.equippedRemnantIds.length}/2`, icon: Sparkles },
              { id: 'vows_settings', label: '縛り・設定', sub: `${save.equippedVowIds.length}/2`, icon: Settings2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative flex items-center gap-2 px-4 py-3 text-xs font-semibold tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-amber-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-amber-300' : 'text-slate-500'}`} />
                <span>{item.label}</span>
                <span className={`font-mono-num text-[10px] ${active ? 'text-amber-300/80' : 'text-slate-600'}`}>
                  {item.sub}
                </span>
                {active && (
                  <span className="absolute right-2 bottom-0 left-2 h-[2px] bg-gradient-to-r from-amber-500/40 via-amber-300 to-amber-500/40" />
                )}
              </button>
            );
          })}
        </div>

        {/* Mobile Vitals Sub-bar */}
        <div className="flex md:hidden items-center justify-between border-b border-white/8 bg-white/[0.02] px-6 py-2 text-[11px] text-slate-400">
          <span>等級：{gradeName}</span>
          <span className="font-mono-num text-amber-300 font-bold">
            結晶 {save.crystals.toLocaleString()}
          </span>
          <span className="font-mono-num">{save.xp.toLocaleString()} XP</span>
        </div>

        {/* Inline Feedback Bar */}
        {feedback && (
          <div className="flex items-center gap-2 bg-gradient-to-r from-amber-500/18 via-amber-500/10 to-transparent border-b border-amber-400/25 px-6 py-2 text-xs font-medium text-amber-200">
            <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* TAB 1: MISSIONS */}
          {tab === 'missions' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
                <p className="text-xs text-slate-400 leading-relaxed">
                  任務を受注すると現場へ転移し「帳」が降下します。特級ボスはHP50%以下で領域展開を行います。
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={onStartWorldTour}
                    className="clip-chamfer-sm flex items-center gap-1.5 bg-gradient-to-r from-sky-400 to-cyan-300 px-3.5 py-1.5 text-[11px] font-bold tracking-wider text-slate-950 hover:from-sky-300 hover:to-cyan-200 shadow-[0_0_18px_rgba(56,189,248,0.32)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>いれーなの世界旅（大陸横断）へ出発</span>
                  </button>
                  <button
                    onClick={onStartOpenWorld}
                    className="clip-chamfer-sm flex items-center gap-1.5 bg-gradient-to-r from-amber-500 to-amber-400 px-3.5 py-1.5 text-[11px] font-bold tracking-wider text-slate-950 hover:from-amber-400 hover:to-amber-300 shadow-[0_0_18px_rgba(245,158,11,0.28)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>東京呪術圏（オープンワールド）へ出撃</span>
                  </button>
                  <button
                    onClick={() => onToggleUnlockAll(!save.unlockAllMissionsDebug)}
                    className={`clip-chamfer-sm border px-3 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      save.unlockAllMissionsDebug
                        ? 'border-amber-400/50 bg-amber-500/12 text-amber-200'
                        : 'border-white/12 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    {save.unlockAllMissionsDebug ? '全任務解放：ON' : '全任務を即時解放'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {MISSIONS.map((m) => {
                  const locked =
                    !save.unlockAllMissionsDebug && save.gradeIndex < m.requiredGradeIndex;
                  const cleared = save.clearedMissionIds.includes(m.id);
                  const area = AREAS.find((a) => a.id === m.areaId);
                  const record = save.missionRecords?.[m.id];
                  return (
                    <div
                      key={m.id}
                      className={`clip-chamfer-sm relative flex flex-col justify-between border transition-colors ${
                        locked
                          ? 'border-white/6 bg-[#0a0c12]/70 opacity-55'
                          : cleared
                            ? 'border-white/10 bg-[#0d111a]/90 hover:border-emerald-400/35'
                            : 'border-white/10 bg-[#0e111b]/95 hover:border-amber-400/40'
                      }`}
                    >
                      {/* Top Accent Hairline */}
                      <div
                        className={`h-[2px] w-full ${
                          locked
                            ? 'bg-white/5'
                            : cleared
                              ? 'bg-gradient-to-r from-emerald-400/70 via-emerald-300/30 to-transparent'
                              : 'bg-gradient-to-r from-amber-400/75 via-amber-300/25 to-transparent'
                        }`}
                      />

                      <div className="p-4 pb-3">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                          <span className="truncate">
                            <span className="text-slate-200 font-medium">{m.gradeLabel}</span>
                            <span className="mx-1.5 text-white/20">·</span>
                            <span>{area?.name}</span>
                          </span>
                          {cleared && (
                            <span className="flex items-center gap-1 text-emerald-400 font-semibold whitespace-nowrap shrink-0">
                              <Check className="h-3 w-3" />
                              祓除済
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 font-serif-jp text-base font-bold tracking-wide text-slate-50">
                          {m.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{m.summary}</p>
                        {(record || (m.waves && m.waves.length > 1)) && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                            {m.waves && m.waves.length > 1 && (
                              <span className="border border-amber-400/40 bg-black/40 px-1.5 py-0.5 font-semibold text-amber-200">
                                全{m.waves.length}ウェーブ
                              </span>
                            )}
                            {record && (
                              <>
                                <span className="font-serif-jp border border-amber-300/60 bg-[#07080d] px-1.5 py-0.5 text-xs font-extrabold text-amber-300">
                                  {record.bestRank}
                                </span>
                                <span className="font-mono-num text-slate-300">
                                  最速 {Math.floor(record.bestTimeSec / 60)}:
                                  {String(Math.floor(record.bestTimeSec % 60)).padStart(2, '0')}
                                </span>
                                <span className="font-mono-num text-slate-400">
                                  クリア {record.clears}回
                                </span>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-3 border-t border-white/6 bg-black/25 px-4 py-3">
                        <div className="font-mono-num text-[11px] text-slate-300">
                          <span className="text-amber-300 font-semibold">+{m.rewardCrystals}</span>{' '}
                          <span className="text-slate-500">結晶</span>
                          <span className="mx-1.5 text-white/20">/</span>
                          <span className="text-slate-200 font-semibold">{m.rewardXp}</span>{' '}
                          <span className="text-slate-500">XP</span>
                        </div>
                        <button
                          disabled={locked}
                          onClick={() => onStartMission(m.id)}
                          className={`clip-chamfer-sm px-4 py-1.5 text-xs font-bold tracking-wider whitespace-nowrap shrink-0 transition-all ${
                            locked
                              ? 'bg-white/[0.04] text-slate-500 cursor-not-allowed'
                              : 'bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 hover:from-amber-400 hover:to-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.22)] cursor-pointer'
                          }`}
                        >
                          {locked
                            ? `${GRADE_NAMES[m.requiredGradeIndex]}昇格で解放`
                            : '出撃する'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: ALL 6 CHARACTERS + REFINEMENT */}
          {tab === 'characters' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {CHARACTERS.map((c) => {
                const selected = save.selectedCharId === c.id;
                const lv = save.charRefinement[c.id] ?? 1;
                const cost = 180 + (lv - 1) * 140;
                const isMax = lv >= 10;
                const hpPct = Math.round((c.maxHp / maxStatHp) * 100);
                const cePct = Math.round((c.maxCe / maxStatCe) * 100);
                const atkPct = Math.round((c.baseAtk / maxStatAtk) * 100);

                return (
                  <div
                    key={c.id}
                    className={`clip-chamfer-sm relative flex flex-col justify-between border transition-colors ${
                      selected
                        ? 'border-amber-400/55 bg-[#101420]/95'
                        : 'border-white/10 bg-[#0d1019]/90 hover:border-white/20'
                    }`}
                  >
                    {/* Character Signature Top Hairline */}
                    <div
                      className="h-[2px] w-full"
                      style={{
                        background: `linear-gradient(90deg, ${c.accentColor}, ${c.accentColor}44 65%, transparent)`,
                      }}
                    />

                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <h3 className="font-serif-jp text-lg font-bold tracking-wide text-slate-50">
                              {c.name}
                            </h3>
                            <span className="font-mono-num text-[10px] tracking-[0.16em] text-slate-500 uppercase">
                              {c.englishName}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs font-semibold" style={{ color: c.accentColor }}>
                            {c.title}
                          </div>
                        </div>
                        <div className="text-right text-[11px] text-slate-400 shrink-0">
                          <div>{c.grade}</div>
                          <div className="font-mono-num font-bold text-amber-300">
                            洗練 Lv.{lv}
                          </div>
                        </div>
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-slate-300/90">{c.concept}</p>

                      {/* Mini Blade-Cut Stat Bars */}
                      <div className="mt-3 grid grid-cols-3 gap-2.5 border-y border-white/6 py-2.5">
                        <div>
                          <div className="flex items-baseline justify-between text-[10px]">
                            <span className="text-slate-500">体力</span>
                            <span className="font-mono-num text-slate-200">{c.maxHp}</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full bg-white/8 clip-blade-r overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-emerald-500 to-teal-300"
                              style={{ width: `${hpPct}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex items-baseline justify-between text-[10px]">
                            <span className="text-slate-500">呪力</span>
                            <span className="font-mono-num text-slate-200">{c.maxCe}</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full bg-white/8 clip-blade-r overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-sky-500 to-cyan-300"
                              style={{ width: `${cePct}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex items-baseline justify-between text-[10px]">
                            <span className="text-slate-500">攻撃</span>
                            <span className="font-mono-num text-slate-200">{c.baseAtk}</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full bg-white/8 clip-blade-r overflow-hidden">
                            <div
                              className="h-full"
                              style={{
                                width: `${atkPct}%`,
                                background: `linear-gradient(90deg, ${c.accentColor}, #f5d061)`,
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Skill List */}
                      <div className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-slate-300">
                        {c.skills.map((s) => (
                          <div key={s.id} className="flex items-start gap-2">
                            <span className="mt-0.5 inline-flex h-4 w-4 items-center justify-center border border-white/15 bg-white/[0.04] font-mono-num text-[10px] font-bold text-slate-300 shrink-0">
                              {s.slot === 1 ? 'Q' : s.slot === 2 ? 'E' : 'R'}
                            </span>
                            <div className="min-w-0">
                              <strong className="text-slate-100">{s.name}</strong>
                              <span className="text-slate-500"> — </span>
                              <span className="text-slate-400">{s.description}</span>
                            </div>
                          </div>
                        ))}
                        <div className="flex items-start gap-2 pt-0.5">
                          <span className="mt-0.5 inline-flex h-4 w-4 items-center justify-center border border-amber-400/45 bg-amber-500/12 font-mono-num text-[10px] font-bold text-amber-300 shrink-0">
                            X
                          </span>
                          <div className="min-w-0">
                            <strong className="text-amber-200">
                              {c.domain?.name ?? c.chaosMode?.name ?? c.awakening?.name}
                            </strong>
                            <span className="text-slate-500"> — </span>
                            <span className="text-slate-400">
                              {c.domain?.description ?? c.chaosMode?.description ?? c.awakening?.description}
                            </span>
                          </div>
                        </div>
                        {c.chaosMode && (
                          <div className="pl-6 text-[10px] text-amber-300/85">
                            混沌技：Q 羽刃散華 / E 完全解放 / R 混沌喰い
                          </div>
                        )}
                        <div className="flex items-start gap-2 pt-0.5">
                          <span className="mt-0.5 inline-flex h-4 w-4 items-center justify-center border border-sky-400/45 bg-sky-500/12 font-mono-num text-[10px] font-bold text-sky-300 shrink-0">
                            G
                          </span>
                          <div className="min-w-0">
                            <strong className="text-sky-200">
                              援護：{getAssistMeta(c.id).skillName}
                            </strong>
                            <span className="text-slate-500"> — </span>
                            <span className="text-slate-400">
                              {getAssistMeta(c.id).summary}（CT {getAssistMeta(c.id).maxCooldown}s）
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 bg-black/25 px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            onSelectChar(c.id);
                            flashMsg(`${c.name} を操作術師に編成しました`);
                          }}
                          className={`clip-chamfer-sm px-3.5 py-1.5 text-xs font-bold tracking-wider whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                            selected
                              ? 'border border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-100 text-slate-950 hover:bg-white'
                          }`}
                        >
                          {selected ? '編成中' : '操作選択'}
                        </button>

                        <button
                          disabled={selected}
                          onClick={() => {
                            onSelectAssistChar(c.id);
                            flashMsg(`${c.name} を援護術師（Gキー）に編成しました`);
                          }}
                          className={`clip-chamfer-sm border px-2.5 py-1.5 text-xs font-bold tracking-wider whitespace-nowrap shrink-0 transition-all ${
                            selected
                              ? 'border-white/8 text-slate-600 cursor-not-allowed'
                              : save.assistCharId === c.id
                                ? 'border-sky-400/55 bg-sky-500/18 text-sky-200'
                                : 'border-sky-400/35 bg-sky-500/8 text-sky-300 hover:bg-sky-500/18 cursor-pointer'
                          }`}
                          title={selected ? '操作中の術師は援護に編成できません' : 'Gキーで呼び出す援護術師に設定'}
                        >
                          {selected ? '操作中' : save.assistCharId === c.id ? '援護中 (G)' : '援護編成'}
                        </button>
                      </div>

                      <button
                        disabled={isMax}
                        onClick={() => {
                          const res = onUpgradeRefinement(c.id);
                          if (res.ok) {
                            flashMsg(`${c.name} の術式洗練度が Lv.${lv + 1} に上昇しました`);
                          } else if (res.reason) {
                            flashMsg(res.reason);
                          }
                        }}
                        className={`clip-chamfer-sm border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          isMax
                            ? 'border-white/8 text-slate-500 cursor-not-allowed'
                            : 'border-amber-400/45 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 cursor-pointer'
                        }`}
                      >
                        {isMax ? (
                          '洗練 Lv.MAX'
                        ) : (
                          <span>
                            術式洗練 +1{' '}
                            <span className="font-mono-num text-amber-300">({cost})</span>
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 3: CURSED TOOLS SHOP */}
          {tab === 'tools' && (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {CURSED_TOOLS.map((t) => {
                const owned = save.ownedToolIds.includes(t.id);
                const equipped = save.equippedToolId === t.id;
                return (
                  <div
                    key={t.id}
                    className={`clip-chamfer-sm relative flex flex-col justify-between border transition-colors ${
                      equipped
                        ? 'border-amber-400/55 bg-[#101420]/95'
                        : 'border-white/10 bg-[#0d1019]/90 hover:border-white/20'
                    }`}
                  >
                    <div
                      className={`h-[2px] w-full ${
                        equipped
                          ? 'bg-gradient-to-r from-amber-400 via-amber-300/40 to-transparent'
                          : 'bg-white/5'
                      }`}
                    />

                    <div className="p-4 pb-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-serif-jp text-base font-bold tracking-wide text-slate-50">
                          {t.name}
                        </h3>
                        <span className="text-[11px] text-slate-400 shrink-0">{t.grade}</span>
                      </div>
                      <div className="mt-1 text-xs font-semibold text-amber-300">{t.summary}</div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                        {t.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-white/6 bg-black/25 px-4 py-3">
                      <span className="font-mono-num text-[11px] text-slate-400">
                        {owned ? (
                          <span className="text-slate-300">所持済</span>
                        ) : (
                          <>
                            価格{' '}
                            <strong className="text-amber-300 font-semibold">
                              {t.price.toLocaleString()}
                            </strong>{' '}
                            結晶
                          </>
                        )}
                      </span>
                      {owned ? (
                        <button
                          onClick={() => {
                            onEquipTool(t.id);
                            flashMsg(`呪具「${t.name}」を装備しました`);
                          }}
                          className={`clip-chamfer-sm px-4 py-1.5 text-xs font-bold tracking-wider whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            equipped
                              ? 'border border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-100 text-slate-950 hover:bg-white'
                          }`}
                        >
                          {equipped ? '装備中' : '装備する'}
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            const res = onBuyTool(t.id);
                            if (res.ok) {
                              flashMsg(`特級呪具「${t.name}」を購入・装備しました`);
                            } else if (res.reason) {
                              flashMsg(res.reason);
                            }
                          }}
                          className="clip-chamfer-sm bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 hover:from-amber-400 hover:to-amber-300 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          購入 ({t.price.toLocaleString()})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 4: MEMORY REMNANTS & LIMIT BREAK */}
          {tab === 'remnants' && (
            <div className="space-y-6">
              {/* Limit Break Section */}
              <div className="clip-chamfer-sm border border-amber-400/30 bg-[#111522]/95 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <div className="h-4 w-[2px] bg-amber-400" />
                      <h3 className="font-serif-jp text-base font-bold tracking-wide text-slate-50">
                        極限鍛錬
                      </h3>
                      <span className="clip-chamfer-sm border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 font-mono-num text-[11px] font-bold text-amber-200">
                        Lv.{save.limitBreakLv} / 20
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">
                      いずれかの術師が術式洗練Lv.10到達で解放。1段階ごとに全術師の最大HP・最大呪力・攻撃力が +4% 上昇します（現在 +{save.limitBreakLv * 4}%）。
                    </p>
                  </div>

                  {save.limitBreakLv >= 20 ? (
                    <span className="clip-chamfer-sm border border-emerald-400/40 bg-emerald-500/12 px-3 py-1.5 text-xs font-bold text-emerald-200">
                      極限鍛錬 MAX
                    </span>
                  ) : (
                    <button
                      onClick={() => {
                        const res = onUpgradeLimitBreak();
                        if (res.ok) {
                          flashMsg(`極限鍛錬 Lv.${res.newLv} へ強化しました（全ステータス +${(res.newLv ?? 0) * 4}%）`);
                        } else if (res.reason) {
                          flashMsg(res.reason);
                        }
                      }}
                      className="clip-chamfer-sm border border-amber-400/50 bg-amber-500/18 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/28 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      鍛錬強化（結晶 {limitBreakCost.toLocaleString()}）
                    </button>
                  )}
                </div>
              </div>

              {/* Memory Remnants Section */}
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="h-4 w-[2px] bg-sky-400" />
                    <h3 className="font-serif-jp text-base font-bold tracking-wide text-slate-50">
                      記憶残滓
                    </h3>
                  </div>
                  <span className="font-mono-num text-xs text-slate-400">
                    装備枠 <strong className="text-sky-300">{save.equippedRemnantIds.length}</strong> / 2
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">
                  強敵試練の達成で解放されるパッシブ記憶（最大2つまで同時装備可能）。
                </p>

                <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {REMNANTS.map((r) => {
                    const unlocked = isRemnantUnlocked(r.id);
                    const equipped = save.equippedRemnantIds.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        onClick={() => {
                          const res = onToggleRemnant(r.id);
                          if (!res.ok && res.reason) {
                            flashMsg(res.reason);
                          }
                        }}
                        className={`clip-chamfer-sm relative text-left border transition-colors cursor-pointer ${
                          !unlocked
                            ? 'border-white/6 bg-[#0a0c12]/70 opacity-60'
                            : equipped
                              ? 'border-sky-400/55 bg-[#111827]/95'
                              : 'border-white/10 bg-[#0d1019]/90 hover:border-white/25'
                        }`}
                      >
                        <div
                          className="h-[2px] w-full"
                          style={{
                            background: equipped
                              ? r.accentColor
                              : unlocked
                                ? 'rgba(255,255,255,0.12)'
                                : 'rgba(255,255,255,0.04)',
                          }}
                        />
                        <div className="p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-serif-jp text-sm font-bold tracking-wide text-slate-100">
                              {r.name}
                            </span>
                            <span
                              className={`clip-chamfer-sm px-2 py-0.5 text-[10px] font-bold tracking-wider border ${
                                !unlocked
                                  ? 'border-white/10 bg-white/[0.04] text-slate-500'
                                  : equipped
                                    ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                                    : 'border-white/12 bg-white/[0.04] text-slate-300'
                              }`}
                            >
                              {!unlocked ? '未解放' : equipped ? '装備中' : '装備する'}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                            {r.summary}
                          </p>
                          <div className="mt-2.5 text-[11px] text-slate-400">
                            解放条件：{r.unlockLabel}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: BINDING VOWS & SETTINGS */}
          {tab === 'vows_settings' && (
            <div className="space-y-6">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="h-4 w-[2px] bg-amber-400" />
                    <h3 className="font-serif-jp text-base font-bold tracking-wide text-slate-50">
                      縛り編成
                    </h3>
                  </div>
                  <span className="font-mono-num text-xs text-slate-400">
                    使用枠 <strong className="text-amber-300">{save.equippedVowIds.length}</strong> / 2
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">
                  制約を引き受けることで火力・報酬倍率を大幅に高めます（最大2枠まで同時適用）。
                </p>

                <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {BINDING_VOWS.map((v) => {
                    const active = save.equippedVowIds.includes(v.id);
                    return (
                      <button
                        key={v.id}
                        onClick={() => onToggleVow(v.id)}
                        className={`clip-chamfer-sm relative text-left border transition-colors cursor-pointer ${
                          active
                            ? 'border-amber-400/55 bg-[#121623]/95'
                            : 'border-white/10 bg-[#0d1019]/90 hover:border-white/25'
                        }`}
                      >
                        <div
                          className={`h-[2px] w-full ${
                            active
                              ? 'bg-gradient-to-r from-amber-400 via-amber-300/40 to-transparent'
                              : 'bg-white/5'
                          }`}
                        />
                        <div className="p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-serif-jp text-sm font-bold tracking-wide text-slate-100">
                              {v.name}
                            </span>
                            <span
                              className={`flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                                active ? 'text-amber-300' : 'text-slate-500'
                              }`}
                            >
                              {active && <Check className="h-3.5 w-3.5" />}
                              {active ? '適用中' : '未適用'}
                            </span>
                          </div>
                          <div className="mt-1 text-xs font-medium text-amber-300/90">{v.summary}</div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-400">
                            {v.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-white/8 pt-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="h-4 w-[2px] bg-amber-400" />
                  <h3 className="font-serif-jp text-base font-bold tracking-wide text-slate-50">
                    音響・環境設定
                  </h3>
                </div>

                <div className="clip-chamfer-sm flex flex-wrap items-center justify-between gap-4 border border-white/10 bg-[#0d1019]/90 px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <Volume2 className="h-4 w-4 text-amber-300/80 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-100">効果音（SE）音量</div>
                      <div className="text-[11px] text-slate-400">
                        戦闘・術式・領域展開のオーディオ出力
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={save.sfxVolume}
                      onChange={(e) => onVolumeChange(Number(e.target.value))}
                      className="w-36 accent-amber-400 cursor-pointer"
                    />
                    <span className="font-mono-num text-xs font-semibold text-amber-200 w-10 text-right">
                      {Math.round(save.sfxVolume * 100)}%
                    </span>
                  </div>
                </div>

                <div className="clip-chamfer-sm flex flex-wrap items-center justify-between gap-4 border border-white/10 bg-[#0d1019]/90 px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <Monitor className="h-4 w-4 text-amber-300/80 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-100">グラフィック品質・ポストプロセス</div>
                      <div className="text-[11px] text-slate-400">
                        解像度倍率・影・天候パーティクル密度・Bloom/ビネット演出の切替
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center rounded-sm border border-white/10 bg-[#05060a]/80 p-0.5">
                      {(
                        [
                          { id: 'low', label: '低' },
                          { id: 'medium', label: '中' },
                          { id: 'high', label: '高' },
                        ] as const
                      ).map((preset) => {
                        const active = save.graphicsQuality === preset.id;
                        return (
                          <button
                            key={preset.id}
                            onClick={() => {
                              onGraphicsQualityChange(preset.id);
                              flashMsg(`グラフィック品質を「${preset.label}」へ変更しました`);
                            }}
                            className={`px-3 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-amber-400 text-slate-950'
                                : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      onClick={() => {
                        const next = !save.postProcessEnabled;
                        onPostProcessToggle(next);
                        flashMsg(
                          next ? 'ポストプロセスを ON にしました' : 'ポストプロセスを OFF にしました',
                        );
                      }}
                      className={`clip-chamfer-sm border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        save.postProcessEnabled
                          ? 'border-amber-400/50 bg-amber-500/18 text-amber-200 hover:bg-amber-500/28'
                          : 'border-white/12 bg-white/[0.04] text-slate-400 hover:bg-white/[0.09] hover:text-slate-200'
                      }`}
                    >
                      ポストプロセス：{save.postProcessEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => {
                      onAddTestCrystals();
                      flashMsg('テスト用：呪力結晶を +1000 付与しました');
                    }}
                    className="clip-chamfer-sm bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:from-amber-400 hover:to-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    結晶 +1000（テスト用）
                  </button>

                  <button
                    onClick={() => {
                      onToggleUnlockAll(!save.unlockAllMissionsDebug);
                      flashMsg(
                        !save.unlockAllMissionsDebug
                          ? '全7任務・全特級ボスを即時解放しました'
                          : '任務の等級解放制限を通常へ戻しました',
                      );
                    }}
                    className="clip-chamfer-sm border border-white/12 bg-white/[0.04] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.09] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {save.unlockAllMissionsDebug ? '全任務解放：ON' : '全任務解放：OFF'}
                  </button>

                  <button
                    onClick={() => {
                      onResetSave();
                      flashMsg('セーブデータを初期化しました');
                    }}
                    className="clip-chamfer-sm flex items-center gap-1.5 border border-rose-500/35 bg-rose-950/25 px-4 py-2 text-xs font-medium text-rose-300 hover:bg-rose-900/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>セーブ初期化</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
