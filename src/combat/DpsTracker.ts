import type { DummyDpsSnapshot } from '../data/types';

const WINDOW_SEC = 5.0;
const COMBO_IDLE_SEC = 3.5;

interface HitEntry {
  t: number;
  damage: number;
}

/** 訓練用ダミー向けのDPS計測（直近5秒のローリング窓）。 */
export class DpsTracker {
  private entries: HitEntry[] = [];
  private comboDamage = 0;
  private hits = 0;
  private peakDps = 0;
  private maxHit = 0;
  private lastHitSec = Number.NEGATIVE_INFINITY;
  private nowSec = 0;

  public recordHit(damage: number, nowSec: number): void {
    if (nowSec - this.lastHitSec > COMBO_IDLE_SEC) {
      this.comboDamage = 0;
      this.hits = 0;
    }
    this.entries.push({ t: nowSec, damage });
    this.comboDamage += damage;
    this.hits += 1;
    this.maxHit = Math.max(this.maxHit, damage);
    this.lastHitSec = nowSec;
    this.nowSec = nowSec;
    this.prune(nowSec);
    this.peakDps = Math.max(this.peakDps, this.currentDps());
  }

  public update(nowSec: number): void {
    this.nowSec = nowSec;
    this.prune(nowSec);
    if (this.hits > 0 && nowSec - this.lastHitSec > COMBO_IDLE_SEC) {
      this.comboDamage = 0;
      this.hits = 0;
    }
  }

  public reset(): void {
    this.entries = [];
    this.comboDamage = 0;
    this.hits = 0;
    this.peakDps = 0;
    this.maxHit = 0;
    this.lastHitSec = Number.NEGATIVE_INFINITY;
  }

  public getSnapshot(): DummyDpsSnapshot | null {
    if (this.hits === 0) return null;
    return {
      dps: this.currentDps(),
      comboDamage: this.comboDamage,
      peakDps: this.peakDps,
      maxHit: this.maxHit,
      hits: this.hits,
    };
  }

  private prune(nowSec: number): void {
    const cutoff = nowSec - WINDOW_SEC;
    while (this.entries.length > 0 && this.entries[0].t < cutoff) this.entries.shift();
  }

  private currentDps(): number {
    let sum = 0;
    for (const e of this.entries) sum += e.damage;
    return sum / WINDOW_SEC;
  }
}
