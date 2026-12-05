import React from 'react';
import type { MissionRank, MissionResultState } from '../data';

interface MissionResultModalProps {
  result: MissionResultState;
  onReturnToHub: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getRankStyle(rank: MissionRank): {
  border: string;
  bg: string;
  text: string;
  glow: string;
} {
  switch (rank) {
    case '特級':
      return {
        border: 'border-amber-300/90',
        bg: 'bg-gradient-to-br from-red-950/90 via-[#1b0b0d]/95 to-amber-950/80',
        text: 'text-amber-300',
        glow: 'shadow-[0_0_24px_rgba(245,208,97,0.35)]',
      };
    case 'S':
      return {
        border: 'border-amber-400/80',
        bg: 'bg-amber-950/45',
        text: 'text-amber-300',
        glow: 'shadow-[0_0_18px_rgba(251,191,36,0.25)]',
      };
    case 'A':
      return {
        border: 'border-sky-400/80',
        bg: 'bg-sky-950/45',
        text: 'text-sky-300',
        glow: 'shadow-[0_0_16px_rgba(56,189,248,0.22)]',
      };
    case 'B':
      return {
        border: 'border-slate-400/70',
        bg: 'bg-slate-900/70',
        text: 'text-slate-200',
        glow: '',
      };
    case 'C':
      return {
        border: 'border-zinc-500/65',
        bg: 'bg-zinc-900/75',
        text: 'text-zinc-300',
        glow: '',
      };
  }
}

export const MissionResultModal: React.FC<MissionResultModalProps> = ({
  result,
  onReturnToHub,
}) => {
  const rankStyle = getRankStyle(result.rank);

  return (
    <div className="pointer-events-auto fixed inset-0 flex items-center justify-center bg-black/78 backdrop-blur-sm p-4">
      <div className="clip-chamfer w-full max-w-lg bg-[#0a0c13]/96 border border-white/14 p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="font-mono-num text-[11px] font-bold tracking-[0.26em] text-slate-400">
              {result.victory ? 'MISSION CLEARED' : 'MISSION FAILED'}
            </div>
            <h2
              className={`mt-1.5 font-serif-jp text-3xl font-extrabold tracking-wide ${
                result.victory ? 'text-amber-300' : 'text-red-400'
              }`}
            >
              {result.victory ? '祓除完了' : '任務失敗'}
            </h2>
            <p className="mt-1 text-sm text-slate-300">{result.missionTitle}</p>
          </div>

          {/* Sumi-ink Stamped Grade Badge */}
          <div
            className={`animate-rank-stamp shrink-0 flex flex-col items-center justify-center border-2 px-4 py-2 ${rankStyle.border} ${rankStyle.bg} ${rankStyle.glow}`}
          >
            <span className="text-[9px] font-bold tracking-[0.22em] text-slate-400">評価</span>
            <span
              className={`font-serif-jp font-extrabold leading-tight ${rankStyle.text} ${
                result.rank === '特級' ? 'text-2xl' : 'text-3xl'
              }`}
            >
              {result.rank}
            </span>
          </div>
        </div>

        <p className="mt-2.5 text-xs text-amber-100/85 border-l-2 border-amber-400/50 pl-2.5">
          {result.rankComment}
        </p>

        {/* Battle Breakdown Grid */}
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 border-y border-white/10 py-3.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">経過時間</span>
            <span className="font-mono-num font-bold text-slate-100">
              {formatTime(Math.floor(result.elapsedSec))}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">最大連撃</span>
            <span className="font-mono-num font-bold text-amber-200">
              {result.metrics.maxChain} CHAIN
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">黒閃</span>
            <span className="font-mono-num font-bold text-red-400">
              {result.metrics.blackFlashCount} 回
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">ジャスト回避</span>
            <span className="font-mono-num font-bold text-sky-300">
              {result.metrics.justDodgeCount} 回
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">破壊パリィ</span>
            <span className="font-mono-num font-bold text-amber-300">
              {result.metrics.destroyParryCount} 回
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">領域展開 / 破壊</span>
            <span className="font-mono-num text-slate-200">
              {result.metrics.domainsExpanded} / {result.metrics.domainsShattered}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">総与ダメージ</span>
            <span className="font-mono-num font-semibold text-slate-100">
              {result.metrics.totalDamageDealt.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">被ダメージ</span>
            <span className="font-mono-num font-semibold text-rose-300">
              {result.metrics.damageTaken.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Rewards Section */}
        {result.victory && (
          <div className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">獲得呪力結晶</span>
              <span className="font-mono-num font-bold text-amber-300">
                +{result.rewardCrystals.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">獲得経験値</span>
              <span className="font-mono-num text-slate-100">
                +{result.rewardXp.toLocaleString()} XP
              </span>
            </div>
            {result.promotedGrade && (
              <div className="flex justify-between text-sky-300 font-bold">
                <span>等級昇格</span>
                <span>{result.promotedGrade} 昇格！</span>
              </div>
            )}
            {result.droppedToolName && (
              <div className="flex justify-between text-amber-300 font-bold">
                <span>特級呪具ドロップ</span>
                <span>{result.droppedToolName} 獲得！</span>
              </div>
            )}
          </div>
        )}

        <button
          onClick={onReturnToHub}
          className="clip-chamfer-sm mt-6 w-full bg-gradient-to-r from-amber-400 to-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:from-amber-300 hover:to-amber-400 transition-colors cursor-pointer"
        >
          呪術高専へ帰還
        </button>
      </div>
    </div>
  );
};
