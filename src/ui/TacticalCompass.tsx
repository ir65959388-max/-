import React from 'react';
import type { CompassBlip } from '../data';

interface TacticalCompassProps {
  camYawDeg: number;
  targets: CompassBlip[];
}

const CARDINALS: { deg: number; label: string; major: boolean }[] = [
  { deg: 0, label: 'N', major: true },
  { deg: 45, label: 'NE', major: false },
  { deg: 90, label: 'E', major: true },
  { deg: 135, label: 'SE', major: false },
  { deg: 180, label: 'S', major: true },
  { deg: 225, label: 'SW', major: false },
  { deg: 270, label: 'W', major: true },
  { deg: 315, label: 'NW', major: false },
];

export const TacticalCompass: React.FC<TacticalCompassProps> = ({ camYawDeg, targets }) => {
  return (
    <div className="relative h-6 w-[min(340px,78vw)] overflow-hidden bg-gradient-to-r from-transparent via-[#07080e]/86 to-transparent border-b border-amber-400/25">
      {/* Center aim notch */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 h-1.5 w-[2px] bg-amber-300/90" />

      {/* Cardinal & intercardinal degree ticks */}
      {CARDINALS.map((c) => {
        const rel = ((c.deg - camYawDeg + 540) % 360) - 180;
        if (Math.abs(rel) > 78) return null;
        const leftPct = 50 + (rel / 78) * 46;
        return (
          <div
            key={c.label}
            className="absolute top-0.5 -translate-x-1/2 flex flex-col items-center leading-none"
            style={{ left: `${leftPct}%` }}
          >
            <span
              className={`font-mono-num tracking-wider ${
                c.major ? 'text-[10px] font-bold text-slate-200/85' : 'text-[8px] font-semibold text-slate-500'
              }`}
            >
              {c.label}
            </span>
          </div>
        );
      })}

      {/* Directional target blips */}
      {targets.map((b) => {
        const clamped = Math.max(-75, Math.min(75, b.angleDeg));
        const leftPct = 50 + (clamped / 75) * 46;
        if (b.kind === 'boss') {
          return (
            <div
              key={b.id}
              className="absolute bottom-0.5 -translate-x-1/2 flex items-center gap-1"
              style={{ left: `${leftPct}%` }}
            >
              <span className="h-2 w-2 rotate-45 bg-red-500 ring-1 ring-amber-200 shadow-[0_0_6px_rgba(239,68,68,0.85)]" />
              <span className="font-mono-num text-[9px] font-bold text-red-300 whitespace-nowrap">
                {b.distance}m
              </span>
            </div>
          );
        }
        if (b.kind === 'zanei') {
          return (
            <div
              key={b.id}
              className="absolute bottom-1 -translate-x-1/2 flex items-center gap-0.5"
              style={{ left: `${leftPct}%` }}
            >
              <span className="h-2 w-2 rounded-full bg-fuchsia-400 animate-pulse shadow-[0_0_6px_#e879f9]" />
            </div>
          );
        }
        if (b.kind === 'hub') {
          return (
            <div
              key={b.id}
              className="absolute bottom-1 -translate-x-1/2"
              style={{ left: `${leftPct}%` }}
            >
              <span className="block h-1.5 w-1.5 rounded-full bg-amber-300/85" />
            </div>
          );
        }
        return (
          <div
            key={b.id}
            className="absolute bottom-1 -translate-x-1/2"
            style={{ left: `${leftPct}%` }}
          >
            <span className="block h-1.5 w-1.5 rotate-45 bg-purple-400/90" />
          </div>
        );
      })}
    </div>
  );
};
