import React, { useState } from 'react';
import {
  Hammer,
  HelpCircle,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sword,
  Zap,
} from 'lucide-react';
import type { CutinEvent, FloatingDamageEvent, HudSnapshot, IrenaWeaponForm } from '../data';
import { MissionResultModal } from './MissionResultModal';
import { TacticalCompass } from './TacticalCompass';

interface HudOverlayProps {
  hud: HudSnapshot | null;
  damages: FloatingDamageEvent[];
  cutin: CutinEvent | null;
  menuOpen: boolean;
  sandboxOpen: boolean;
  onOpenMenu: () => void;
  onToggleSandbox: () => void;
  onSelectWeaponForm: (form: IrenaWeaponForm) => void;
  onReturnToHub: () => void;
  onResumePointer: () => void;
  onFillDomainHub: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const BIG_JP_UNITS = [
  { threshold: 1e68, label: '無量大数' },
  { threshold: 1e64, label: '不可思議' },
  { threshold: 1e60, label: '那由他' },
  { threshold: 1e56, label: '阿僧祇' },
  { threshold: 1e52, label: '恒河沙' },
  { threshold: 1e48, label: '極' },
  { threshold: 1e44, label: '載' },
  { threshold: 1e40, label: '正' },
  { threshold: 1e36, label: '澗' },
  { threshold: 1e32, label: '溝' },
  { threshold: 1e28, label: '穣' },
  { threshold: 1e24, label: '𥝱' },
  { threshold: 1e20, label: '垓' },
  { threshold: 1e16, label: '京' },
  { threshold: 1e12, label: '兆' },
];

function formatBigNumber(val: number): string {
  if (!Number.isFinite(val)) return '∞ 無量大数';
  const abs = Math.abs(val);
  if (abs < 1e12) return Math.round(val).toLocaleString();
  if (abs >= 1e72) {
    const muryo = val / 1e68;
    if (muryo >= 1e12) return `${muryo.toExponential(2)} 無量大数`;
    return `${muryo.toLocaleString(undefined, { maximumFractionDigits: 2 })} 無量大数`;
  }
  for (const u of BIG_JP_UNITS) {
    if (abs >= u.threshold) {
      return `${(val / u.threshold).toFixed(2)} ${u.label}`;
    }
  }
  return Math.round(val).toLocaleString();
}

function getChainRank(count: number): { rank: string; color: string } {
  if (count >= 35) return { rank: '特級', color: '#f5d061' };
  if (count >= 24) return { rank: 'SS', color: '#fde047' };
  if (count >= 16) return { rank: 'S', color: '#fb923c' };
  if (count >= 10) return { rank: 'A', color: '#f87171' };
  if (count >= 6) return { rank: 'B', color: '#38bdf8' };
  return { rank: 'C', color: '#cbd5e1' };
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  damages,
  cutin,
  menuOpen,
  sandboxOpen,
  onOpenMenu,
  onToggleSandbox,
  onSelectWeaponForm,
  onReturnToHub,
  onResumePointer,
  onFillDomainHub,
}) => {
  const [helpOpen, setHelpOpen] = useState(false);

  if (!hud) return null;

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const cePct = hud.maxCe > 0 ? Math.max(0, Math.min(100, (hud.ce / hud.maxCe) * 100)) : 100;

  const weaponMeta: { id: IrenaWeaponForm; label: string; art: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'sword', label: '剣', art: '剣舞・空間斬', icon: Sword },
    { id: 'hammer', label: '大槌', art: '黒碑破砕撃', icon: Hammer },
    { id: 'spear', label: '槍', art: '星穿・連突', icon: Zap },
  ];
  const activeWeaponInfo = weaponMeta.find((w) => w.id === hud.irenaWeaponForm) ?? weaponMeta[0];
  const chainRank = getChainRank(hud.chainCount);

  const isLowHp = hpPct < 28 && hud.hp > 0;
  const edgeAlertOpacity = Math.min(
    0.68,
    hud.damageFlashAlpha * 0.42 + (isLowHp ? 0.22 : 0),
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none">
      {/* Subtle cinematic vignette only when PostProcessPipeline WebGL vignette is inactive */}
      {!hud.postProcessActive && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, transparent 62%, rgba(4, 5, 10, 0.42) 100%)',
          }}
        />
      )}

      {/* Dynamic crimson damage flash & low-HP edge alert */}
      {edgeAlertOpacity > 0.01 && (
        <div
          className={`pointer-events-none fixed inset-0 transition-opacity duration-75 ${
            isLowHp ? 'animate-pulse' : ''
          }`}
          style={{
            opacity: edgeAlertOpacity,
            background:
              'radial-gradient(circle at 50% 50%, transparent 56%, rgba(185, 28, 28, 0.72) 100%)',
          }}
        />
      )}

      {/* Overhead Non-Boss Enemy HP, Stun & Windup Telegraph Markers */}
      {!menuOpen &&
        !sandboxOpen &&
        !hud.missionResult &&
        hud.enemyMarkers.map((m) => {
          const pct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
          return (
            <div
              key={m.id}
              className="pointer-events-none fixed -translate-x-1/2 -translate-y-full flex flex-col items-center gap-0.5"
              style={{ left: `${m.x}%`, top: `${m.y}%` }}
            >
              {m.telegraphing && (
                <div className="animate-telegraph-pulse font-mono-num text-xs font-black text-amber-300 bg-red-950/90 border border-amber-400/80 px-1.5 leading-tight shadow-[0_0_8px_rgba(239,68,68,0.85)]">
                  !
                </div>
              )}
              {m.stunned && (
                <span className="bg-sky-950/88 border border-sky-400/70 px-1 text-[9px] font-mono-num font-bold tracking-wider text-sky-200 leading-tight">
                  STUN
                </span>
              )}
              <div
                className={`h-1.5 w-14 bg-[#07080d]/90 p-[1px] ring-1 ${
                  m.isLocked ? 'ring-amber-400/80' : 'ring-white/18'
                }`}
              >
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: m.isLocked ? '#f5d061' : '#ef4444',
                  }}
                />
              </div>
            </div>
          );
        })}

      {/* Floating 3D-projected Damage Numbers */}
      {damages.map((d) => (
        <div
          key={d.id}
          className="animate-dmg-float pointer-events-none fixed font-mono-num tracking-tight"
          style={{
            left: `${d.x}%`,
            top: `${d.y}%`,
            color: d.color,
            textShadow: d.isCritical
              ? '0 0 18px rgba(245, 208, 97, 0.55), 0 3px 10px rgba(0,0,0,0.95)'
              : '0 2px 8px rgba(0,0,0,0.95)',
          }}
        >
          {d.label && (
            <div className="text-center font-serif-jp text-[11px] font-bold tracking-widest opacity-95 whitespace-nowrap">
              {d.label}
            </div>
          )}
          {d.value > 0 && (
            <div className={`${d.isCritical ? 'text-2xl font-extrabold' : 'text-lg font-bold'} whitespace-nowrap`}>
              {formatBigNumber(d.value)}
            </div>
          )}
        </div>
      ))}

      {/* Tactical SVG Cursed-Seal Lock-On Reticle */}
      {hud.lockedTargetScreen.visible && !menuOpen && !sandboxOpen && (
        <div
          className="pointer-events-none fixed -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${hud.lockedTargetScreen.x}%`,
            top: `${hud.lockedTargetScreen.y}%`,
          }}
        >
          <div className="relative flex flex-col items-center">
            <svg width="54" height="54" viewBox="0 0 54 54" className="animate-reticle-spin drop-shadow-[0_0_8px_rgba(245,208,97,0.65)]">
              <polygon
                points="27,4 50,27 27,50 4,27"
                fill="none"
                stroke="#f5d061"
                strokeWidth="1.25"
                strokeOpacity="0.85"
              />
              <polygon
                points="27,11 43,27 27,43 11,27"
                fill="none"
                stroke="#ffffff"
                strokeWidth="0.9"
                strokeOpacity="0.55"
                strokeDasharray="4 4"
              />
            </svg>
            <div className="absolute top-[25px] h-1 w-1 bg-amber-300 shadow-[0_0_8px_#f5d061]" />
            {hud.lockedTargetName && (
              <span className="mt-1 bg-[#07080d]/80 border-b border-amber-400/60 px-2.5 py-0.5 font-serif-jp text-[11px] font-bold tracking-wider text-amber-100 whitespace-nowrap">
                {hud.lockedTargetName}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Top-Left: Dark Semi-Transparent Vitals Plate (No Blur) */}
      <div className="fixed top-5 left-5 w-[292px] max-w-[74vw] origin-top-left scale-125">
        <div className="relative bg-[#07090f]/82 border border-white/12 px-3.5 py-2.5">
          <div
            className="absolute top-0 bottom-0 left-0 w-[3px]"
            style={{ backgroundColor: hud.charAccent }}
          />
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-serif-jp text-base font-extrabold tracking-wider text-white truncate">
              {hud.charName}
            </div>
            <div className="font-mono-num text-[11px] font-semibold text-amber-300 whitespace-nowrap shrink-0">
              Lv.{hud.refinementLv}
            </div>
          </div>

          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-300">
            <span>{hud.gradeName}</span>
            <span className="opacity-45" aria-hidden="true">·</span>
            <span className="truncate">{hud.areaName}</span>
            <span className="opacity-45" aria-hidden="true">·</span>
            <span className="font-mono-num text-amber-200">{hud.crystals.toLocaleString()}</span>
          </div>

          {/* HP Blade Track (Emerald / Red on low HP) */}
          <div className="mt-2">
            <div className="flex items-baseline justify-between text-[10px] leading-none">
              <span className="tracking-widest text-slate-300">体力</span>
              <span className="font-mono-num font-bold text-white">
                {hud.hp} <span className="text-slate-400 font-normal">/ {hud.maxHp}</span>
              </span>
            </div>
            <div className="mt-1 h-2.5 w-full bg-[#04060b] clip-blade-r p-[1px] ring-1 ring-white/20">
              <div
                className="relative h-full clip-blade-r overflow-hidden transition-all duration-150"
                style={{
                  width: `${hpPct}%`,
                  background:
                    hpPct < 30
                      ? 'linear-gradient(90deg, #b91c1c 0%, #ef4444 100%)'
                      : 'linear-gradient(90deg, #059669 0%, #34d399 100%)',
                }}
              />
            </div>
          </div>

          {/* CE Blade Track */}
          <div className="mt-1.5">
            <div className="flex items-baseline justify-between text-[10px] leading-none">
              <span className="tracking-widest text-slate-300">
                {hud.maxCe > 0 ? '呪力' : '天与呪縛'}
              </span>
              <span className="font-mono-num font-semibold text-sky-200">
                {hud.maxCe > 0
                  ? hud.sandbox.infiniteCe
                    ? '∞'
                    : `${hud.ce} / ${hud.maxCe}`
                  : '呪力零'}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full bg-[#04060b] clip-blade-r overflow-hidden ring-1 ring-white/15">
              <div
                className="relative h-full clip-blade-r overflow-hidden transition-all duration-100"
                style={{
                  width: `${cePct}%`,
                  background:
                    hud.maxCe > 0
                      ? 'linear-gradient(90deg, #0284c7 0%, #38bdf8 65%, #bae6fd 100%)'
                      : 'linear-gradient(90deg, #7e22ce 0%, #c084fc 100%)',
                }}
              >
                <div className="animate-energy-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
              </div>
            </div>
          </div>
        </div>

        {/* Active Status Line */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-medium drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
          {hud.zoneTimer > 0 && (
            <span className="text-red-400 font-mono-num font-bold">黒閃ゾーン {hud.zoneTimer}s</span>
          )}
          {hud.burnoutTimer > 0 && (
            <span className="text-rose-300 font-mono-num">
              術式焼き切れ {hud.burnoutTimer}s（H治癒）
            </span>
          )}
          {hud.awakeningTimer > 0 && (
            <span className="text-amber-300 font-mono-num">
              {hud.awakeningName} {hud.awakeningTimer}s
            </span>
          )}
          {hud.flightActive && <span className="text-amber-200">創造翼・飛行</span>}
          {hud.charId === 'irena_oc' && (hud.orbitObjectsCount > 0 || hud.plantedObjectsCount > 0) && (
            <span className="text-amber-300 font-mono-num">
              追従剣 ×{hud.orbitObjectsCount} · 設置 ×{hud.plantedObjectsCount}
            </span>
          )}
          {hud.vowRevealActive && <span className="text-amber-300">術式開示 +35%</span>}
          {hud.overtimeState === 'early' && <span className="text-slate-300">勤務内 -10%</span>}
          {hud.overtimeState === 'overtime' && <span className="text-amber-300">時間外 +30%</span>}
          {hud.zaneiActive && <span className="text-purple-300">残穢視界</span>}
          {(hud.sandbox.infiniteCe || hud.sandbox.godMode || hud.sandbox.infiniteChaos || hud.sandbox.freezeAi) && (
            <span className="text-sky-300">
              {[
                hud.sandbox.infiniteCe && '呪力無限',
                hud.sandbox.godMode && '無敵',
                hud.sandbox.infiniteChaos && '混沌維持',
                hud.sandbox.freezeAi && 'AI停止',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>

        {/* Equipped Cursed Tool & Binding Vows Chips */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="border border-white/12 bg-[#07080d]/82 px-2 py-0.5 text-slate-200 whitespace-nowrap">
            呪具 · <strong className="text-amber-200">{hud.equippedToolName}</strong>
          </span>
          {hud.activeVows.map((v) => (
            <span
              key={v.id}
              className={`border px-2 py-0.5 whitespace-nowrap ${
                v.active
                  ? 'border-amber-400/55 bg-amber-950/45 text-amber-200 font-semibold'
                  : 'border-white/10 bg-[#07080d]/75 text-slate-400'
              }`}
            >
              {v.name}
            </span>
          ))}
        </div>
      </div>

      {/* Top-Center: Tactical Compass (only when targets exist), Boss Bar, Active Domain & Clash */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 flex w-[min(480px,76vw)] origin-top scale-125 flex-col items-center gap-2">
        {!menuOpen && !sandboxOpen && !hud.missionResult && !hud.clash?.active && hud.compassTargets.length > 0 && (
          <TacticalCompass camYawDeg={hud.camYawDeg} targets={hud.compassTargets} />
        )}

        {/* Active Domain Banner */}
        {hud.activeDomainBanner && (
          <div className="flex w-full items-center justify-between bg-gradient-to-r from-transparent via-[#090812]/90 to-transparent border-y border-white/12 px-8 py-1 text-xs">
            <span
              className={
                hud.activeDomainBanner.owner === 'player'
                  ? 'font-serif-jp font-bold tracking-wider text-sky-300'
                  : 'font-serif-jp font-bold tracking-wider text-red-400'
              }
            >
              {hud.activeDomainBanner.owner === 'player' ? '領域展開' : '敵領域'} · {hud.activeDomainBanner.name}
            </span>
            <span className="font-mono-num text-slate-200">{hud.activeDomainBanner.remaining}s</span>
          </div>
        )}

        {/* Boss Health Bar — Sleek Frameless Cinema Strip */}
        {hud.boss && (
          <div className="w-full px-2">
            <div className="flex items-baseline justify-between gap-3 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="font-serif-jp text-lg font-extrabold tracking-wider text-white truncate">
                  {hud.boss.name}
                </span>
                <span className="text-[11px] font-medium text-amber-200/80 whitespace-nowrap shrink-0">
                  {hud.boss.grade}
                </span>
                {hud.boss.shellIntact && (
                  <span className="text-[11px] text-emerald-300 whitespace-nowrap shrink-0">
                    · 硬質外殻
                  </span>
                )}
              </div>
              <span className="font-mono-num text-xs font-bold text-slate-200 whitespace-nowrap shrink-0">
                {hud.boss.hp.toLocaleString()} <span className="text-slate-400 font-normal">/ {hud.boss.maxHp.toLocaleString()}</span>
              </span>
            </div>
            <div className="mt-1.5 h-2.5 w-full bg-[#07080e]/90 clip-blade-both p-[1px] ring-1 ring-amber-200/20">
              <div
                className="h-full clip-blade-both transition-all duration-150"
                style={{
                  width: `${Math.max(0, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100)}%`,
                  background: 'linear-gradient(90deg, #7f1d1d 0%, #dc2626 60%, #f97316 100%)',
                }}
              />
            </div>
            {hud.boss.telegraphWarning && (
              <div className="mt-1.5 bg-gradient-to-r from-transparent via-amber-950/85 to-transparent py-0.5 text-center font-serif-jp text-xs font-bold tracking-widest text-amber-200">
                {hud.boss.telegraphWarning}
              </div>
            )}
          </div>
        )}

        {/* Mission Status Line */}
        {hud.mode === 'mission' && (
          <div className="flex items-center gap-3 bg-[#07080d]/70 border-b border-white/10 px-4 py-1 text-[11px] text-slate-300">
            <span>
              経過 <strong className="font-mono-num text-white">{formatTime(hud.missionTimer)}</strong>
              {hud.missionTimeLimit !== null && (
                <span className="font-mono-num text-amber-300"> / {formatTime(hud.missionTimeLimit)}</span>
              )}
            </span>
            <span className="opacity-35" aria-hidden="true">·</span>
            <span>
              残存呪霊 <strong className="font-mono-num text-white">{hud.remainingEnemies}</strong>
            </span>
            {hud.waveInfo && (
              <>
                <span className="opacity-35" aria-hidden="true">·</span>
                <span className="flex items-center gap-1.5 border border-amber-400/45 bg-black/40 px-2 py-0.5 font-semibold text-amber-200">
                  <span className="font-mono-num">
                    WAVE {hud.waveInfo.current}/{hud.waveInfo.total}
                  </span>
                  <span className="font-serif-jp text-slate-300">{hud.waveInfo.label}</span>
                </span>
              </>
            )}
            <span className="opacity-35" aria-hidden="true">·</span>
            <span className="text-slate-400">V 残穢追跡</span>
          </div>
        )}

        {/* Domain Clash 3-Second Tug-of-War */}
        {hud.clash && hud.clash.active && (
          <div className="mt-2 w-full bg-[#07080e]/94 border-y border-amber-400/65 px-5 py-4">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="font-serif-jp text-sky-300">{hud.clash.playerDomainName}</span>
              <span className="font-serif-jp text-sm tracking-widest text-amber-200">
                領域の押し合い — <span className="font-mono-num">{hud.clash.timeRemaining.toFixed(1)}s</span>
              </span>
              <span className="font-serif-jp text-red-400">{hud.clash.enemyDomainName}</span>
            </div>
            <div className="relative mt-2.5 h-3.5 w-full bg-red-950/90 clip-blade-both overflow-hidden ring-1 ring-white/15">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${hud.clash.progress}%`,
                  background: 'linear-gradient(90deg, #0284c7 0%, #38bdf8 80%, #ffffff 100%)',
                }}
              />
              <div className="absolute top-0 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-amber-300 shadow-[0_0_8px_#f5d061]" />
            </div>
            <div className="mt-2 text-center text-[11px] font-bold tracking-wider text-amber-200">
              X / Space / 左クリックを連打して押し勝て！
            </div>
          </div>
        )}
      </div>

      {/* Right-Side Stylish Rank & Chain Counter */}
      {!menuOpen && !sandboxOpen && !hud.missionResult && hud.chainCount >= 2 && (
        <div
          key={hud.chainCount}
          className="animate-chain-pop pointer-events-none fixed top-28 right-8 origin-top-right scale-125 bg-[#07090f]/78 border border-white/12 border-r-2 px-3.5 py-2 text-right"
          style={{ borderRightColor: chainRank.color }}
        >
          <div
            className="font-serif-jp text-3xl font-extrabold leading-none tracking-tight"
            style={{
              color: chainRank.color,
              textShadow: '0 2px 6px rgba(0,0,0,0.95)',
            }}
          >
            {chainRank.rank}
          </div>
          <div className="mt-1 flex items-baseline justify-end gap-1.5">
            <span className="font-mono-num text-xl font-extrabold leading-none text-white">
              {hud.chainCount}
            </span>
            <span className="font-mono-num text-[10px] font-bold tracking-widest text-amber-200/90">
              CHAIN
            </span>
          </div>
          <div className="mt-1 ml-auto h-[2px] w-14 bg-gradient-to-l from-white/70 to-transparent" />
        </div>
      )}

      {/* Training Dummy DPS Telemetry */}
      {hud.dummyDps && !menuOpen && !sandboxOpen && !hud.missionResult && (
        <div className="pointer-events-none fixed top-56 right-6 w-auto min-w-[230px] max-w-[90vw] origin-top-right scale-125 border border-amber-400/25 bg-[#07080d]/88 px-3.5 py-2.5">
          <div className="font-serif-jp text-[11px] font-bold tracking-widest text-amber-200">
            訓練カカシ DPS
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-4">
            <span className="font-mono-num text-xl font-extrabold leading-none text-white whitespace-nowrap">
              {formatBigNumber(hud.dummyDps.dps)}
            </span>
            <span className="font-mono-num text-[9px] tracking-widest text-slate-400">DPS</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-5 gap-y-1.5 text-[9px] text-slate-400">
            <div>
              <div>連撃</div>
              <div className="font-mono-num text-[11px] font-semibold text-slate-200 whitespace-nowrap">
                {formatBigNumber(hud.dummyDps.comboDamage)}
              </div>
            </div>
            <div>
              <div>被弾数</div>
              <div className="font-mono-num text-[11px] font-semibold text-slate-200 whitespace-nowrap">
                {hud.dummyDps.hits.toLocaleString()}
              </div>
            </div>
            <div>
              <div>最大DPS</div>
              <div className="font-mono-num text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                {formatBigNumber(hud.dummyDps.peakDps)}
              </div>
            </div>
            <div>
              <div>最大単発</div>
              <div className="font-mono-num text-[11px] font-semibold text-orange-300 whitespace-nowrap">
                {formatBigNumber(hud.dummyDps.maxHit)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Crisp Just Dodge / Destroy Parry / Black Flash Banner */}
      {hud.parryBanner && !menuOpen && !sandboxOpen && !hud.missionResult && (
        <div
          key={hud.parryBanner.id}
          className="animate-parry-pop pointer-events-none fixed left-1/2 top-[43%] bg-gradient-to-r from-transparent via-[#080a12]/90 to-transparent border-y px-9 py-1.5 text-center"
          style={{ borderColor: `${hud.parryBanner.color}88` }}
        >
          <div
            className="font-serif-jp text-base font-extrabold tracking-[0.24em] whitespace-nowrap"
            style={{
              color: hud.parryBanner.color,
              textShadow: `0 0 14px ${hud.parryBanner.color}88, 0 2px 8px rgba(0,0,0,0.95)`,
            }}
          >
            {hud.parryBanner.label}
          </div>
          {hud.parryBanner.sublabel && (
            <div className="mt-0.5 font-mono-num text-[10px] font-semibold tracking-wider text-slate-200 whitespace-nowrap">
              {hud.parryBanner.sublabel}
            </div>
          )}
        </div>
      )}

      {/* Black Flash Timing Prompt + Converging Timing Bar */}
      {hud.blackFlashReady && !menuOpen && !sandboxOpen && (
        <div className="fixed left-1/2 top-[58%] -translate-x-1/2 bg-gradient-to-r from-transparent via-[#120408]/95 to-transparent border-y border-red-500/80 px-10 py-1.5 text-center">
          <div className="font-serif-jp text-sm font-extrabold tracking-[0.22em] text-red-400 drop-shadow-[0_0_12px_rgba(239,68,68,0.85)]">
            黒閃受付 — 右クリック
          </div>
          <div className="mx-auto mt-1 h-1 w-44 overflow-hidden bg-black/80 ring-1 ring-red-500/40">
            <div
              className="h-full bg-gradient-to-r from-red-600 via-red-400 to-white transition-[width] duration-75"
              style={{ width: `${Math.round(hud.blackFlashWindowPct * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Chaos Mode Transformation Progress Gauge */}
      {hud.chaosTransforming && !menuOpen && (
        <div className="fixed left-1/2 bottom-36 -translate-x-1/2 w-80 bg-[#06070c]/88 border-y border-amber-400/55 px-5 py-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold tracking-[0.2em] text-amber-200">
            <span className="font-serif-jp">混沌顕現</span>
            <span className="font-mono-num">{Math.round(hud.chaosTransformProgress * 100)}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full bg-slate-900 clip-blade-both overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 via-amber-200 to-white"
              style={{ width: `${hud.chaosTransformProgress * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Hub Proximity Hint */}
      {hud.mode === 'hub' && hud.hubInteractHint && !menuOpen && !sandboxOpen && (
        <div className="fixed left-1/2 bottom-36 -translate-x-1/2 bg-[#080a10]/85 border-b border-amber-400/50 px-5 py-1.5 text-xs font-medium tracking-wide text-amber-100">
          {hud.hubInteractHint}
        </div>
      )}

      {/* Full-Width Anime Slash Cut-In Banner */}
      {cutin && (
        <div
          key={cutin.id}
          className="animate-cutin pointer-events-none fixed left-0 right-0 top-[26%] flex flex-col items-center justify-center py-4 text-center"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(5,6,11,0.88) 22%, rgba(5,6,11,0.95) 50%, rgba(5,6,11,0.88) 78%, transparent 100%)',
          }}
        >
          <div
            className="h-[1px] w-[min(640px,86vw)] opacity-85"
            style={{
              background: `linear-gradient(90deg, transparent, ${cutin.accent}, transparent)`,
            }}
          />
          <div className="mt-2 text-[11px] font-medium tracking-[0.32em] text-slate-300">
            {cutin.subtitle}
          </div>
          <div
            className="mt-0.5 font-serif-jp text-3xl sm:text-4xl font-extrabold whitespace-nowrap"
            style={{
              color: cutin.accent,
              textShadow: `0 0 28px ${cutin.accent}66, 0 3px 12px rgba(0,0,0,0.95)`,
            }}
          >
            {cutin.title}
          </div>
          <div
            className="mt-2.5 h-[1px] w-[min(640px,86vw)] opacity-85"
            style={{
              background: `linear-gradient(90deg, transparent, ${cutin.accent}, transparent)`,
            }}
          />
        </div>
      )}

      {/* Top-Right Compact Action Bar */}
      {!menuOpen && !sandboxOpen && !hud.missionResult && (
        <div className="pointer-events-auto fixed top-5 right-5 origin-top-right scale-125 flex items-center gap-2">
          {hud.mode === 'hub' ? (
            <>
              <button
                onClick={onToggleSandbox}
                className="clip-chamfer-sm flex items-center gap-1.5 bg-[#07090f]/82 border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400/50 hover:text-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-amber-300" />
                フリーバトル (B)
              </button>
              <button
                onClick={onFillDomainHub}
                className="clip-chamfer-sm flex items-center gap-1.5 bg-[#07090f]/82 border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="領域・混沌ゲージを100%にする"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                ゲージMAX
              </button>
              <button
                onClick={onOpenMenu}
                className="clip-chamfer-sm bg-[#07090f]/86 border border-amber-400/50 px-3.5 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/15 hover:border-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                拠点メニュー (M)
              </button>
            </>
          ) : (
            <button
              onClick={onReturnToHub}
              className="clip-chamfer-sm flex items-center gap-1.5 bg-[#07090f]/75 border border-white/12 px-3 py-1.5 text-[11px] font-medium text-slate-300 hover:text-white hover:border-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              帰還
            </button>
          )}
        </div>
      )}

      {/* Bottom-Right Subtle Utility Controls (1-line when pointer locked) */}
      {!menuOpen && !sandboxOpen && !hud.missionResult && (
        <div className="pointer-events-auto fixed bottom-5 right-5 origin-bottom-right scale-125 flex flex-col items-end gap-2">
          {helpOpen && (
            <div className="w-72 bg-[#07090f]/94 border border-white/12 p-3.5 text-[11px] text-slate-300 space-y-1.5">
              <div className="font-serif-jp text-xs font-bold text-amber-200 border-b border-white/10 pb-1.5">
                操作ガイド
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">移動 / 跳躍・飛行</span>
                <span className="font-mono-num text-slate-100">WASD / Space</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">
                  {hud.charId === 'irena_oc' ? '3Dブリンク（行動キャンセル）' : '回避ダッシュ'}
                </span>
                <span className="font-mono-num text-slate-100">Shift</span>
              </div>
              {hud.charId === 'irena_oc' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400">創造武器切替</span>
                    <span className="font-mono-num text-slate-100">Z / ホイール</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">空中急降下破砕</span>
                    <span className="font-mono-num text-slate-100">空中 Ctrl</span>
                  </div>
                </>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400">3段連撃 / 武器技・黒閃</span>
                <span className="font-mono-num text-slate-100">左 / 右クリック</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">ロックオン / 残穢 / 援護</span>
                <span className="font-mono-num text-slate-100">Tab / V / G</span>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            {!hud.pointerLocked && (
              <button
                onClick={onResumePointer}
                className="bg-[#07090f]/82 border border-white/12 px-2.5 py-1.5 text-[11px] text-slate-300 hover:text-white hover:border-white/25 transition-colors whitespace-nowrap cursor-pointer"
              >
                クリックで視点固定
              </button>
            )}
            <button
              onClick={() => setHelpOpen((v) => !v)}
              className={`flex items-center gap-1 bg-[#07090f]/82 border px-2.5 py-1.5 text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                helpOpen
                  ? 'border-amber-400/60 text-amber-200'
                  : 'border-white/12 text-slate-300 hover:text-white'
              }`}
              title="操作一覧を表示"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              操作
            </button>
          </div>
        </div>
      )}

      {/* Slim 2-Row Bottom Tactical Skill Dock (No Blur, Left Color Bars) */}
      {!menuOpen && !sandboxOpen && !hud.missionResult && (
        <div className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 origin-bottom scale-125 flex flex-col items-center gap-1.5 max-w-[min(860px,78vw)]">
          {/* Row 1: Irena Floating Weapon Stance Bar & Stack Count */}
          {hud.charId === 'irena_oc' && (
            <div className="flex items-center gap-3 bg-[#07090f]/82 border border-white/12 px-3 py-1">
              <div className="flex items-center gap-1">
                {weaponMeta.map((wf) => {
                  const Icon = wf.icon;
                  const active = hud.irenaWeaponForm === wf.id;
                  return (
                    <button
                      key={wf.id}
                      onClick={() => onSelectWeaponForm(wf.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-0.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'border-b-2 border-sky-400 text-sky-200 font-bold bg-sky-500/12'
                          : 'border-b-2 border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {wf.label}
                    </button>
                  );
                })}
              </div>
              <span className="h-3.5 w-[1px] bg-white/12" aria-hidden="true" />
              <div className="flex items-center gap-2.5 text-[11px] whitespace-nowrap">
                <span className="text-sky-300 font-medium">右クリ · {activeWeaponInfo.art}</span>
                <span className="opacity-35 text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono-num">
                  <span className="font-semibold text-orange-400">創造</span>{' '}
                  <strong className="font-bold text-white">{formatBigNumber(hud.createdObjectsCount)}</strong>
                  {hud.irenaDrainPerSec > 0 && (
                    <span className="ml-1 text-[10px] text-rose-300">(-{hud.irenaDrainPerSec}/s)</span>
                  )}
                </span>
                <span className="opacity-35 text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono-num">
                  <span className="font-semibold text-amber-300">質量</span>{' '}
                  <strong className="font-bold text-white">{hud.destructionMass}</strong>
                  <span className="text-slate-400">/{hud.destructionMaxMass}</span>
                </span>
                {hud.createdObjectsCount > 0 && (
                  <span className="border border-sky-400/45 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                    T 回収
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Row 1 (Other 5 Sorcerers): Unique Mechanic Status Bar */}
          {hud.charId !== 'irena_oc' && hud.charGimmickBadge && (
            <div className="flex items-center gap-2.5 bg-[#07090f]/82 border border-white/12 px-3 py-1 text-[11px] whitespace-nowrap">
              <span
                className="h-2 w-2 shrink-0"
                style={{ backgroundColor: hud.charGimmickBadge.accent }}
              />
              <span className="font-serif-jp font-bold text-slate-100">
                {hud.charGimmickBadge.label}
              </span>
              <span className="opacity-35 text-slate-400" aria-hidden="true">·</span>
              <span className="text-slate-300">{hud.charGimmickBadge.detail}</span>
            </div>
          )}

          {/* Row 2: Unified Single-Row Skill Tiles (Q E R C H | X G) */}
          <div className="flex items-stretch justify-center gap-1.5 flex-wrap">
            {/* Q / E / R */}
            {hud.skills.map((sk) => {
              const cdPct =
                sk.cooldown > 0
                  ? sk.maxCooldown > 0
                    ? Math.min(100, Math.round((sk.cooldown / sk.maxCooldown) * 100))
                    : 100
                  : 0;
              const isFreeResonance = hud.charId === 'irena_oc' && !hud.chaosActive && sk.key === 'R';
              const barColor = hud.chaosActive ? '#f5d061' : isFreeResonance ? '#f87171' : '#38bdf8';
              return (
                <div
                  key={sk.slot}
                  className={`clip-chamfer-sm relative min-w-[116px] overflow-hidden pl-3 pr-2.5 py-1.5 border transition-opacity ${
                    hud.chaosActive
                      ? 'bg-[#120e08]/86 border-amber-400/55'
                      : sk.canCast
                        ? 'bg-[#07090f]/82 border-white/14'
                        : 'bg-[#07090f]/75 border-white/8 opacity-40'
                  }`}
                >
                  <div
                    className="absolute top-0 bottom-0 left-0 w-[3px]"
                    style={{ backgroundColor: barColor }}
                  />
                  {sk.cooldown > 0 && (
                    <div
                      className="pointer-events-none absolute bottom-0 left-0 right-0 bg-slate-950/75 border-t border-amber-300/45 transition-all duration-100"
                      style={{ height: `${cdPct}%` }}
                    />
                  )}
                  <div className="relative z-10 flex items-center justify-between gap-2 text-[10px]">
                    <span
                      className={`font-mono-num font-extrabold ${
                        sk.canCast || hud.chaosActive ? 'text-sky-200' : 'text-slate-500'
                      }`}
                    >
                      {sk.key}
                    </span>
                    <span className="font-mono-num">
                      {sk.cooldown > 0 ? (
                        <span className="font-bold text-amber-300">{sk.cooldown}s</span>
                      ) : isFreeResonance ? (
                        <span className={hud.destructionMass >= 2 ? 'text-amber-300' : 'text-rose-400'}>
                          質2·CT0
                        </span>
                      ) : sk.ceCost > 0 ? (
                        <span className="text-sky-300">CE {sk.ceCost}</span>
                      ) : (
                        <span className="text-emerald-300">0</span>
                      )}
                    </span>
                  </div>
                  <div className="relative z-10 mt-0.5 font-serif-jp text-xs font-bold tracking-wide text-slate-100 whitespace-nowrap">
                    {sk.name}
                  </div>
                </div>
              );
            })}

            {/* C: Manual Destroy / Simple Domain */}
            {(() => {
              const isIrenaParry = hud.charId === 'irena_oc';
              const hasMass = !isIrenaParry || hud.chaosActive || hud.destructionMass >= 1;
              const cReady = hud.destroyParryCooldown <= 0 && hasMass;
              const cActive = hud.destroyParryActive || hud.simpleDomainActive;
              return (
                <div
                  className={`clip-chamfer-sm relative min-w-[100px] overflow-hidden pl-3 pr-2.5 py-1.5 border transition-opacity ${
                    cActive
                      ? 'border-red-400 bg-red-950/45'
                      : cReady
                        ? 'border-white/14 bg-[#07090f]/82'
                        : 'border-white/8 bg-[#07090f]/75 opacity-40'
                  }`}
                >
                  <div className="absolute top-0 bottom-0 left-0 w-[3px] bg-red-400" />
                  {hud.destroyParryCooldown > 0 && (
                    <div
                      className="pointer-events-none absolute bottom-0 left-0 right-0 bg-slate-950/75 border-t border-red-300/40"
                      style={{ height: `${Math.min(100, Math.round((hud.destroyParryCooldown / 5) * 100))}%` }}
                    />
                  )}
                  <div className="relative z-10 flex items-center justify-between gap-2 text-[10px]">
                    <span className={`font-mono-num font-extrabold ${cReady || cActive ? 'text-red-200' : 'text-slate-500'}`}>
                      C
                    </span>
                    {hud.destroyParryCooldown > 0 ? (
                      <span className="font-mono-num font-bold text-amber-300">{hud.destroyParryCooldown}s</span>
                    ) : isIrenaParry && !hud.chaosActive ? (
                      <span className={`font-mono-num ${hasMass ? 'text-amber-300' : 'text-rose-400'}`}>
                        質1·CT0
                      </span>
                    ) : (
                      <Shield className="h-3 w-3 text-red-300" />
                    )}
                  </div>
                  <div className="relative z-10 mt-0.5 font-serif-jp text-xs font-bold text-slate-100 whitespace-nowrap">
                    {isIrenaParry ? '破壊パリィ' : '簡易領域'}
                  </div>
                </div>
              );
            })()}

            {/* H: Reverse Cursed Technique */}
            {(() => {
              const hUsable = hud.rctAvailable && !hud.rctDisabledByVow;
              return (
                <div
                  className={`clip-chamfer-sm relative min-w-[94px] overflow-hidden pl-3 pr-2.5 py-1.5 border transition-opacity ${
                    hud.rctActive
                      ? 'border-emerald-400 bg-emerald-950/45'
                      : hUsable
                        ? 'border-white/14 bg-[#07090f]/82'
                        : 'border-white/8 bg-[#07090f]/75 opacity-40'
                  }`}
                >
                  <div className="absolute top-0 bottom-0 left-0 w-[3px] bg-emerald-400" />
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className={`font-mono-num font-extrabold ${hUsable ? 'text-emerald-200' : 'text-slate-500'}`}>
                      H
                    </span>
                    <span className="font-mono-num text-emerald-300">
                      {hud.rctDisabledByVow ? '封鎖' : hud.rctAvailable ? '25' : '未'}
                    </span>
                  </div>
                  <div className="mt-0.5 font-serif-jp text-xs font-bold text-slate-100 whitespace-nowrap">
                    反転術式
                  </div>
                </div>
              );
            })()}

            {/* X: Domain / Chaos Mode (Unified Ultimate Tile) */}
            {(() => {
              const xReady = hud.ultimateReady || hud.chaosActive || hud.chaosTransforming;
              return (
                <div
                  className={`clip-chamfer-sm relative min-w-[126px] overflow-hidden pl-3 pr-2.5 py-1.5 border transition-opacity ${
                    xReady
                      ? 'border-amber-400/80 bg-[#141008]/88'
                      : 'border-white/10 bg-[#07090f]/78 opacity-45'
                  }`}
                >
                  <div className="absolute top-0 bottom-0 left-0 w-[3px] bg-amber-400" />
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className={`font-mono-num font-extrabold ${xReady ? 'text-amber-300' : 'text-slate-500'}`}>
                      X
                    </span>
                    <span className="font-mono-num font-bold text-amber-200">
                      {hud.chaosTransforming
                        ? `${Math.round(hud.chaosTransformProgress * 100)}%`
                        : hud.chaosActive
                          ? `${hud.chaosTimer}s`
                          : `${hud.domainGauge}%`}
                    </span>
                  </div>
                  <div className="mt-0.5 font-serif-jp text-xs font-bold text-amber-100 whitespace-nowrap">
                    {hud.ultimateName}
                  </div>
                </div>
              );
            })()}

            {/* G: Assist Partner */}
            {hud.assist && (
              <div
                className={`clip-chamfer-sm relative min-w-[116px] overflow-hidden pl-3 pr-2.5 py-1.5 border transition-opacity ${
                  hud.assist.ready
                    ? 'border-white/20 bg-[#07090f]/86'
                    : 'border-white/8 bg-[#07090f]/75 opacity-40'
                }`}
              >
                <div
                  className="absolute top-0 bottom-0 left-0 w-[3px]"
                  style={{ backgroundColor: hud.assist.accent }}
                />
                {hud.assist.cooldown > 0 && (
                  <div
                    className="pointer-events-none absolute bottom-0 left-0 right-0 bg-slate-950/75 border-t border-sky-300/40"
                    style={{
                      height: `${Math.min(
                        100,
                        Math.round((hud.assist.cooldown / Math.max(1, hud.assist.maxCooldown)) * 100),
                      )}%`,
                    }}
                  />
                )}
                <div className="relative z-10 flex items-center justify-between gap-2 text-[10px]">
                  <span className={`font-mono-num font-extrabold ${hud.assist.ready ? 'text-sky-300' : 'text-slate-500'}`}>
                    G
                  </span>
                  <span className="font-mono-num">
                    {hud.assist.cooldown > 0 ? (
                      <span className="font-bold text-amber-300">{hud.assist.cooldown}s</span>
                    ) : (
                      <span className="text-sky-300">READY</span>
                    )}
                  </span>
                </div>
                <div className="relative z-10 mt-0.5 font-serif-jp text-xs font-bold text-slate-100 whitespace-nowrap">
                  {hud.assist.skillName}
                </div>
              </div>
            )}

            {/* F: Reveal One's Hand */}
            {hud.vowRevealAvailable && (
              <div className="clip-chamfer-sm relative min-w-[92px] overflow-hidden pl-3 pr-2.5 py-1.5 border border-amber-400/60 bg-amber-950/40">
                <div className="absolute top-0 bottom-0 left-0 w-[3px] bg-amber-400" />
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-mono-num font-extrabold text-amber-300">F</span>
                  <span className="font-mono-num text-amber-200">+35%</span>
                </div>
                <div className="mt-0.5 font-serif-jp text-xs font-bold text-amber-100 whitespace-nowrap">
                  術式開示
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mission Result Modal Overlay */}
      {hud.missionResult && (
        <MissionResultModal result={hud.missionResult} onReturnToHub={onReturnToHub} />
      )}
    </div>
  );
};
