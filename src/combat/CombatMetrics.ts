export type MissionRank = '特級' | 'S' | 'A' | 'B' | 'C';

export interface CombatMetricsSnapshot {
  blackFlashCount: number;
  justDodgeCount: number;
  destroyParryCount: number;
  maxChain: number;
  damageTaken: number;
  totalDamageDealt: number;
  domainsExpanded: number;
  domainsShattered: number;
}

export interface MissionRankEvaluation {
  rank: MissionRank;
  comment: string;
  score: number;
}

export class CombatMetricsTracker {
  private blackFlashCount = 0;
  private justDodgeCount = 0;
  private destroyParryCount = 0;
  private maxChain = 0;
  private damageTaken = 0;
  private totalDamageDealt = 0;
  private domainsExpanded = 0;
  private domainsShattered = 0;

  public reset(): void {
    this.blackFlashCount = 0;
    this.justDodgeCount = 0;
    this.destroyParryCount = 0;
    this.maxChain = 0;
    this.damageTaken = 0;
    this.totalDamageDealt = 0;
    this.domainsExpanded = 0;
    this.domainsShattered = 0;
  }

  public recordDamageDealt(amount: number): void {
    if (amount > 0) {
      this.totalDamageDealt += Math.round(amount);
    }
  }

  public recordDamageTaken(amount: number): void {
    if (amount > 0) {
      this.damageTaken += Math.round(amount);
    }
  }

  public recordBlackFlash(): void {
    this.blackFlashCount += 1;
  }

  public recordJustDodge(): void {
    this.justDodgeCount += 1;
  }

  public recordDestroyParry(): void {
    this.destroyParryCount += 1;
  }

  public recordChain(chain: number): void {
    if (chain > this.maxChain) {
      this.maxChain = chain;
    }
  }

  public recordDomainExpanded(): void {
    this.domainsExpanded += 1;
  }

  public recordDomainShattered(): void {
    this.domainsShattered += 1;
  }

  public getSnapshot(): CombatMetricsSnapshot {
    return {
      blackFlashCount: this.blackFlashCount,
      justDodgeCount: this.justDodgeCount,
      destroyParryCount: this.destroyParryCount,
      maxChain: this.maxChain,
      damageTaken: this.damageTaken,
      totalDamageDealt: this.totalDamageDealt,
      domainsExpanded: this.domainsExpanded,
      domainsShattered: this.domainsShattered,
    };
  }

  /**
   * Computes a concise Jujutsu-grade mission evaluation based on clear speed,
   * precision defense (Just Dodge / Destroy Parry), Black Flashes, chains, and damage taken.
   */
  public evaluateRank(
    victory: boolean,
    elapsedSec: number,
    timeLimitSec: number | null,
  ): MissionRankEvaluation {
    if (!victory) {
      return {
        rank: 'C',
        comment: '撤退判定 — 呪具と縛りを見直して再挑戦',
        score: 0,
      };
    }

    const parTime = timeLimitSec ?? 210;
    const speedRatio = Math.max(0, 1 - elapsedSec / Math.max(60, parTime));
    const speedPts = Math.round(speedRatio * 42);
    const techPts =
      Math.min(20, this.blackFlashCount * 7) +
      Math.min(18, (this.justDodgeCount + this.destroyParryCount) * 6) +
      Math.min(15, Math.floor(this.maxChain / 3) * 3) +
      Math.min(10, this.domainsShattered * 8 + this.domainsExpanded * 4);
    const defensePts =
      this.damageTaken === 0
        ? 25
        : this.damageTaken <= 400
          ? 18
          : this.damageTaken <= 1200
            ? 10
            : Math.max(0, 6 - Math.floor((this.damageTaken - 1200) / 500));

    const score = Math.max(20, Math.min(120, 28 + speedPts + techPts + defensePts));

    if (score >= 92) {
      return {
        rank: '特級',
        comment:
          this.damageTaken === 0
            ? '完全無傷・規格外の術式制圧'
            : '特級相当の圧倒的祓除',
        score,
      };
    }
    if (score >= 76) {
      return {
        rank: 'S',
        comment: '高精度の呪力循環と洗練された立ち回り',
        score,
      };
    }
    if (score >= 58) {
      return {
        rank: 'A',
        comment: '安定した一級術師水準の任務遂行',
        score,
      };
    }
    if (score >= 42) {
      return {
        rank: 'B',
        comment: '祓除成功 — さらなる洗練で上位評価へ',
        score,
      };
    }
    return {
      rank: 'C',
      comment: '辛勝 — 連携や防御手段の活用を推奨',
      score,
    };
  }
}
