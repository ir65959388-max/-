import React from 'react';
import { Trash2, X, HeartPulse, MapPin, Sun, Sunset, Moon, Compass } from 'lucide-react';
import { AREAS, ENEMIES, type SandboxState, type TimeOfDay } from '../data';
import { OPEN_WORLD_FAST_TRAVEL_ZONES } from '../world/OpenWorldManager';
import { WORLD_TOUR_FAST_TRAVEL_ZONES } from '../world/WorldTourManager';

interface FreeBattleDrawerProps {
  open: boolean;
  sandbox: SandboxState;
  currentAreaId: string;
  activeEnemyCount: number;
  onClose: () => void;
  onToggleOption: (patch: Partial<SandboxState>) => void;
  onRestoreVitals: () => void;
  onSpawnEnemy: (enemyId: string) => void;
  onClearEnemies: () => void;
  onSwitchArea: (areaId: string) => void;
  onResetDummyDps: () => void;
  onSpawnBossRush: () => void;
  onSpawnVirtualCreations?: () => void;
  onFastTravel?: (pos: [number, number, number], label: string) => void;
}

export const FreeBattleDrawer: React.FC<FreeBattleDrawerProps> = ({
  open,
  sandbox,
  currentAreaId,
  activeEnemyCount,
  onClose,
  onToggleOption,
  onRestoreVitals,
  onSpawnEnemy,
  onClearEnemies,
  onSwitchArea,
  onResetDummyDps,
  onSpawnBossRush,
  onSpawnVirtualCreations,
  onFastTravel,
}) => {
  if (!open) return null;

  const toggleItems: { key: keyof Omit<SandboxState, 'enabled' | 'timeOfDay'>; label: string; desc: string }[] = [
    { key: 'infiniteCe', label: '呪力無限', desc: '消費0で術式・ブリンクを連発' },
    { key: 'godMode', label: '無敵モード', desc: '敵の攻撃・領域ダメージを無効化' },
    { key: 'infiniteChaos', label: '混沌・ゲージ維持', desc: 'ゲージ常時100%＆混沌時間を維持' },
    { key: 'freezeAi', label: '敵AI停止', desc: 'コンボ・空中打ち上げ練習向け' },
  ];

  const timeOptions: { id: TimeOfDay; label: string; icon: React.ReactNode }[] = [
    { id: 'day', label: '昼（快晴）', icon: <Sun className="h-3.5 w-3.5 text-sky-300" /> },
    { id: 'dusk', label: '夕（高専）', icon: <Sunset className="h-3.5 w-3.5 text-amber-300" /> },
    { id: 'night', label: '夜（月明）', icon: <Moon className="h-3.5 w-3.5 text-indigo-300" /> },
  ];

  const minorEnemies = ENEMIES.filter((e) => !e.isBoss);
  const bosses = ENEMIES.filter((e) => e.isBoss);

  return (
    <aside className="pointer-events-auto fixed top-0 right-0 bottom-0 z-30 flex w-[340px] max-w-[92vw] flex-col bg-[#07090f]/94 border-l border-white/10 text-slate-100 backdrop-blur-xl shadow-[-16px_0_48px_rgba(0,0,0,0.75)]">
      {/* Top Kintsugi Accent Line */}
      <div className="pointer-events-none h-[2px] w-full bg-gradient-to-r from-amber-400/80 via-amber-300/35 to-transparent" />

      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/8 px-5 py-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-7 w-[2px] bg-gradient-to-b from-amber-300 to-amber-500/20 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-serif-jp text-base font-bold tracking-[0.1em] text-slate-50 truncate">
              フリーバトル
            </h2>
            <div className="mt-0.5 font-mono-num text-[11px] text-slate-400">
              稼働中の呪霊 <strong className="text-amber-300">{activeEnemyCount}</strong>体
              <span className="mx-1.5 text-white/20">·</span>
              <span>Bで開閉</span>
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          className="clip-chamfer-sm flex h-8 w-8 items-center justify-center border border-white/12 bg-white/[0.03] text-slate-300 hover:bg-white/[0.09] hover:text-white transition-colors cursor-pointer shrink-0"
          aria-label="閉じる"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
        {/* 0. Time of Day */}
        <section>
          <div className="flex items-center gap-2">
            <div className="h-3.5 w-[2px] bg-sky-400" />
            <h3 className="text-xs font-semibold tracking-wider text-slate-200">訓練場・ステージ時間帯</h3>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
            {timeOptions.map((opt) => {
              const active = sandbox.timeOfDay === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => onToggleOption({ timeOfDay: opt.id })}
                  className={`clip-chamfer-sm flex items-center justify-center gap-1.5 border py-2 px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-400/60 bg-sky-500/18 text-sky-100'
                      : 'border-white/8 bg-[#0b0e16]/90 text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {opt.icon}
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 1. Sandbox Rules */}
        <section>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-[2px] bg-amber-400" />
              <h3 className="text-xs font-semibold tracking-wider text-slate-200">戦闘ルール</h3>
            </div>
            <button
              onClick={onRestoreVitals}
              className="clip-chamfer-sm flex items-center gap-1 border border-amber-400/45 bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/22 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HeartPulse className="h-3 w-3 text-amber-300" />
              <span>全回復</span>
            </button>
          </div>

          <div className="mt-3 divide-y divide-white/6 border border-white/8 bg-[#0b0e16]/90">
            {toggleItems.map((item) => {
              const active = sandbox[item.key];
              return (
                <button
                  key={item.key}
                  onClick={() => onToggleOption({ [item.key]: !active })}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">{item.label}</div>
                    <div className="text-[10px] text-slate-400 truncate">{item.desc}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono-num text-[10px] font-bold tracking-wider ${
                        active ? 'text-amber-300' : 'text-slate-500'
                      }`}
                    >
                      {active ? 'ON' : 'OFF'}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-4 w-7 items-center border transition-colors ${
                        active
                          ? 'border-amber-400/70 bg-amber-500/25'
                          : 'border-white/15 bg-black/50'
                      }`}
                    >
                      <span
                        className={`h-2.5 w-2.5 transition-transform ${
                          active
                            ? 'translate-x-3.5 bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                            : 'translate-x-0.5 bg-slate-500'
                        }`}
                      />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          {currentAreaId === 'void_arena' && onSpawnVirtualCreations && (
            <button
              onClick={onSpawnVirtualCreations}
              className="mt-2.5 w-full clip-chamfer-sm border border-sky-400/55 bg-sky-500/18 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/30 transition-colors cursor-pointer"
            >
              透明創造物を +1無量大数 追加（Uキー・無限加算）
            </button>
          )}
        </section>

        {/* 2. Enemy Spawner */}
        <section>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-[2px] bg-amber-400" />
              <h3 className="text-xs font-semibold tracking-wider text-slate-200">呪霊・ボス召喚</h3>
            </div>
            <button
              onClick={onClearEnemies}
              className="clip-chamfer-sm flex items-center gap-1 border border-rose-500/35 bg-rose-950/30 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-900/45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              <span>全消去</span>
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              onClick={onSpawnBossRush}
              className="clip-chamfer-sm border border-amber-400/40 bg-[#14110a]/90 px-2.5 py-2 text-[11px] font-bold text-amber-200 hover:bg-[#1d180d] transition-colors cursor-pointer"
            >
              特級災厄セット召喚
            </button>
            <button
              onClick={onResetDummyDps}
              className="clip-chamfer-sm border border-white/15 bg-[#0b0e16]/90 px-2.5 py-2 text-[11px] font-semibold text-slate-200 hover:border-white/30 hover:bg-[#121622] transition-colors cursor-pointer"
            >
              DPS計測リセット
            </button>
          </div>

          <div className="mt-2.5 text-[10px] tracking-wider text-slate-400">
            特級呪霊・ボス（同時複数召喚可）
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {bosses.map((b) => (
              <button
                key={b.id}
                onClick={() => onSpawnEnemy(b.id)}
                className="clip-chamfer-sm group relative overflow-hidden border border-white/10 bg-[#0d1019]/90 text-left hover:border-amber-400/50 hover:bg-[#141826] transition-colors cursor-pointer"
              >
                <div
                  className="h-[2px] w-full opacity-80 group-hover:opacity-100 transition-opacity"
                  style={{
                    background: `linear-gradient(90deg, ${b.accentColor}, transparent)`,
                  }}
                />
                <div className="px-2.5 py-2">
                  <div className="font-serif-jp text-xs font-bold text-slate-100 truncate">
                    {b.name}
                  </div>
                  <div className="mt-0.5 font-mono-num text-[10px] text-slate-400 truncate">
                    HP <span className="text-slate-300">{b.maxHp.toLocaleString()}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-3.5 text-[10px] tracking-wider text-slate-400">一般呪霊・ダミー</div>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {minorEnemies.map((m) => (
              <button
                key={m.id}
                onClick={() => onSpawnEnemy(m.id)}
                className="clip-chamfer-sm border border-white/8 bg-[#0b0e16]/85 px-2.5 py-2 text-left hover:border-white/25 hover:bg-[#121622] transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-slate-200 truncate">{m.name}</div>
                <div className="mt-0.5 text-[10px] text-slate-500 truncate">{m.grade}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Open World / World Tour Fast Travel */}
        {(currentAreaId === 'tokyo_open_world' || currentAreaId === 'world_tour') && onFastTravel && (
          <section>
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-[2px] bg-sky-400" />
              <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-sky-200">
                <Compass className="h-3.5 w-3.5 text-sky-400" />
                <span>
                  {currentAreaId === 'world_tour'
                    ? 'ファストトラベル（世界旅5カ国）'
                    : 'ファストトラベル（東京呪術圏）'}
                </span>
              </h3>
            </div>
            <div className="mt-2.5 flex flex-col gap-1.5">
              {(currentAreaId === 'world_tour'
                ? WORLD_TOUR_FAST_TRAVEL_ZONES
                : OPEN_WORLD_FAST_TRAVEL_ZONES
              ).map((zone) => (
                <button
                  key={zone.id}
                  onClick={() => onFastTravel(zone.pos, zone.name)}
                  className="clip-chamfer-sm flex items-center justify-between gap-2 border border-white/10 bg-[#0b0e16]/90 px-3 py-2 text-left hover:border-sky-400/50 hover:bg-[#121826] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-100 truncate">{zone.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">{zone.subtitle}</div>
                  </div>
                  <span
                    className="text-[10px] font-semibold whitespace-nowrap shrink-0"
                    style={{ color: zone.accent }}
                  >
                    転移
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 3. Instant Stage Switch */}
        <section>
          <div className="flex items-center gap-2">
            <div className="h-3.5 w-[2px] bg-amber-400" />
            <h3 className="text-xs font-semibold tracking-wider text-slate-200">ステージ即時移動</h3>
          </div>
          <div className="mt-2.5 flex flex-col gap-1.5">
            {AREAS.map((area) => {
              const isCurrent = area.id === currentAreaId;
              return (
                <button
                  key={area.id}
                  onClick={() => onSwitchArea(area.id)}
                  className={`relative flex items-center justify-between gap-2 border px-3.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                    isCurrent
                      ? 'border-amber-400/45 bg-amber-500/10 text-amber-100 font-semibold'
                      : 'border-white/8 bg-[#0b0e16]/85 text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {isCurrent && (
                    <span className="absolute top-0 bottom-0 left-0 w-[2px] bg-amber-400" />
                  )}
                  <span className="flex items-center gap-2 truncate">
                    <MapPin
                      className={`h-3 w-3 shrink-0 ${
                        isCurrent ? 'text-amber-300' : 'text-slate-600'
                      }`}
                    />
                    <span className="truncate">{area.name}</span>
                  </span>
                  <span
                    className={`text-[10px] whitespace-nowrap shrink-0 ${
                      isCurrent ? 'text-amber-300 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    {isCurrent ? '現在地' : '移動'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Footer Action */}
      <div className="border-t border-white/8 bg-black/30 p-4">
        <button
          onClick={onClose}
          className="clip-chamfer-sm w-full bg-gradient-to-r from-amber-500 to-amber-400 py-2.5 text-xs font-bold tracking-wider text-slate-950 hover:from-amber-400 hover:to-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.22)] transition-all whitespace-nowrap cursor-pointer"
        >
          閉じて戦闘に戻る (B)
        </button>
      </div>
    </aside>
  );
};
