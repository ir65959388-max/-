export type FlightType = 'standard' | 'nue_glide' | 'levitate' | 'parkour_master' | 'creation_wings';

export type DomainTheme = 'shadow' | 'void' | 'shrine' | 'innate_dark' | 'volcano' | 'flowers' | 'hands';

export interface SkillSpec {
  slot: 1 | 2 | 3;
  id: string;
  name: string;
  description: string;
  ceCost: number;
  cooldown: number;
  power: number;
  range: number;
  absorbsCreatedObjects?: boolean;
  liftsPlayerSkyward?: boolean;
}

export interface RctSpec {
  enabled: boolean;
  unlockGradeIndex: number;
  healRate: number;
  cePerSec: number;
  healBurnout: boolean;
  positiveEnergyBurst: boolean;
  positiveBurstDmg: number;
}

export interface PlayerDomainSpec {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  duration: number;
  clashPower: number;
  openBarrier: boolean;
  theme: DomainTheme;
}

export interface AwakeningSpec {
  id: string;
  name: string;
  description: string;
  duration: number;
  allBlackFlash: boolean;
  speedMult: number;
}

export interface ChaosModeSpec {
  id: string;
  name: string;
  description: string;
  duration: number;
  shattersEnemyDomainOnStart: boolean;
  asymmetryWings: boolean;
  skills: SkillSpec[];
}

export interface CharacterSpec {
  id: string;
  name: string;
  englishName: string;
  title: string;
  grade: string;
  concept: string;
  maxHp: number;
  maxCe: number;
  ceRegen: number;
  baseAtk: number;
  moveSpeed: number;
  jumpPower: number;
  maxAirJumps: number;
  flightType: FlightType;
  blackFlashWindow: number;
  zoneDuration: number;
  manualDestroyParry: boolean;
  domainImmune: boolean;
  infinityBarrier: boolean;
  naturalRegenPerSec: number;
  accentColor: string;
  auraColor: string;
  rct: RctSpec;
  skills: SkillSpec[];
  domain: PlayerDomainSpec | null;
  awakening: AwakeningSpec | null;
  chaosMode: ChaosModeSpec | null;
}

export interface CursedToolSpec {
  id: string;
  name: string;
  grade: string;
  price: number;
  ownedByDefault: boolean;
  dropBossId: string | null;
  summary: string;
  description: string;
  effects: {
    meleeRangeMult?: number;
    physicalDamageMult?: number;
    blackFlashMult?: number;
    stripBarrier?: boolean;
    delayEnemyDomain?: number;
    skillDamageMult?: number;
    domainDamageTakenMult?: number;
    enemySkillDamageTakenMult?: number;
    ignoreDefense?: boolean;
    allDamageMult?: number;
    dashDistanceMult?: number;
    lungeBonus?: number;
  };
}

export interface BindingVowSpec {
  id: string;
  name: string;
  type: 'active_f' | 'passive';
  summary: string;
  description: string;
  effects: {
    damageMult?: number;
    enemyAggroMult?: number;
    earlyPenaltyMult?: number;
    lateDamageMult?: number;
    lateSpeedMult?: number;
    lateCeRegenMult?: number;
    thresholdSec?: number;
    timeLimitSec?: number;
    crystalMult?: number;
    disableRct?: boolean;
    maxHpMult?: number;
    hpThreshold?: number;
    zeroCeCost?: boolean;
    blackFlashWindowMult?: number;
  };
}

export interface AreaLandmarkSpec {
  type: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  label: string;
}

export interface AreaSpec {
  id: string;
  name: string;
  subtitle: string;
  size: number;
  isHub: boolean;
  timeOfDay: string;
  skyColor: string;
  horizonColor: string;
  fogColor: string;
  fogDensity: number;
  tobariFogDensity: number;
  groundColor: string;
  keyLightColor: string;
  keyLightIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  spawnPoint: [number, number, number];
  seed: number;
  landmarks: AreaLandmarkSpec[];
  zaneiWaypoints: [number, number, number][];
}

export interface EnemyDomainSpec {
  id: string;
  name: string;
  theme: DomainTheme;
  duration: number;
  cooldown: number;
  clashPower: number;
  openBarrier: boolean;
  tickDamage: number;
}

export interface EnemySpec {
  id: string;
  name: string;
  grade: string;
  isBoss: boolean;
  isDummy: boolean;
  isCurse: boolean;
  maxHp: number;
  atk: number;
  speed: number;
  scale: number;
  color: string;
  accentColor: string;
  hasHardShell?: boolean;
  transformsAtHalfHp?: boolean;
  phase2Name?: string;
  fourArms?: boolean;
  attacks: string[];
  domain: EnemyDomainSpec | null;
}

export interface MissionSpawnSpec {
  enemyId: string;
  pos: [number, number, number];
}

export interface MissionWaveSpec {
  label: string;
  enemies: { enemyId: string; pos: [number, number, number] }[];
  boss?: { enemyId: string; pos: [number, number, number] };
}

export interface MissionRecord {
  bestRank: MissionRank;
  bestTimeSec: number;
  clears: number;
}

export interface DummyDpsSnapshot {
  dps: number;
  comboDamage: number;
  peakDps: number;
  maxHit: number;
  hits: number;
}

export interface WaveStatusHud {
  current: number;
  total: number;
  label: string;
}

export interface MissionSpec {
  id: string;
  title: string;
  gradeLabel: string;
  requiredGradeIndex: number;
  areaId: string;
  summary: string;
  enemies: MissionSpawnSpec[];
  boss: MissionSpawnSpec;
  waves?: MissionWaveSpec[];
  rewardCrystals: number;
  rewardXp: number;
  dropToolId?: string;
  unlocksGradeIndex: number;
}

export const GRADE_NAMES = ['4級', '3級', '2級', '準1級', '1級', '特級'] as const;

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface RemnantSpec {
  id: string;
  name: string;
  sourceCharName: string;
  accentColor: string;
  unlockMissionId: string;
  unlockMinRank: 'clear' | 'S';
  unlockLabel: string;
  summary: string;
}

export interface SaveData {
  crystals: number;
  xp: number;
  gradeIndex: number;
  selectedCharId: string;
  assistCharId: string;
  equippedToolId: string;
  equippedVowIds: string[];
  equippedRemnantIds: string[];
  limitBreakLv: number;
  ownedToolIds: string[];
  charRefinement: Record<string, number>;
  clearedMissionIds: string[];
  sfxVolume: number;
  graphicsQuality: GraphicsQuality;
  postProcessEnabled: boolean;
  unlockAllMissionsDebug: boolean;
  missionRecords: Record<string, MissionRecord>;
}

export interface FloatingDamageEvent {
  id: number;
  value: number;
  label?: string;
  color: string;
  x: number;
  y: number;
  isCritical?: boolean;
}

export interface CutinEvent {
  id: number;
  subtitle: string;
  title: string;
  accent: string;
}

export interface DomainClashState {
  active: boolean;
  playerDomainName: string;
  enemyDomainName: string;
  progress: number; // 0 to 100, >= 50 wins
  timeRemaining: number;
  maxTime: number;
}

export type { CombatMetricsSnapshot, MissionRank } from '../combat/CombatMetrics';
import type { CombatMetricsSnapshot, MissionRank } from '../combat/CombatMetrics';

export interface EnemyScreenMarker {
  id: number;
  name: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  stunned: boolean;
  telegraphing: boolean;
  isLocked: boolean;
  distance: number;
}

export interface CompassBlip {
  id: string;
  kind: 'boss' | 'enemy' | 'zanei' | 'hub';
  label?: string;
  angleDeg: number;
  distance: number;
}

export interface ParryBannerState {
  id: number;
  label: string;
  sublabel?: string;
  color: string;
}

export interface ActiveVowStatus {
  id: string;
  name: string;
  active: boolean;
}

export interface MissionResultState {
  victory: boolean;
  missionTitle: string;
  rewardCrystals: number;
  rewardXp: number;
  droppedToolName?: string;
  promotedGrade?: string;
  elapsedSec: number;
  rank: MissionRank;
  rankComment: string;
  metrics: CombatMetricsSnapshot;
}

export type IrenaWeaponForm = 'sword' | 'hammer' | 'spear';

export type TojiWeaponStance = 'playful_cloud' | 'inverted_spear' | 'split_soul';

export type TimeOfDay = 'day' | 'dusk' | 'night';

export interface SandboxState {
  enabled: boolean;
  infiniteCe: boolean;
  godMode: boolean;
  infiniteChaos: boolean;
  freezeAi: boolean;
  timeOfDay?: TimeOfDay;
}

export interface AssistHudState {
  charId: string;
  name: string;
  accent: string;
  skillName: string;
  cooldown: number;
  maxCooldown: number;
  ready: boolean;
}

export interface HudSnapshot {
  mode: 'hub' | 'mission';
  areaId: string;
  areaName: string;
  areaSubtitle: string;
  charId: string;
  charName: string;
  charTitle: string;
  charAccent: string;
  gradeName: string;
  crystals: number;
  refinementLv: number;
  hp: number;
  maxHp: number;
  ce: number;
  maxCe: number;
  domainGauge: number;
  zoneTimer: number;
  burnoutTimer: number;
  awakeningTimer: number;
  awakeningName: string;
  chaosActive: boolean;
  chaosTimer: number;
  chaosMaxDuration: number;
  chaosTransforming: boolean;
  chaosTransformProgress: number;
  createdObjectsCount: number;
  orbitObjectsCount: number;
  plantedObjectsCount: number;
  destructionMass: number;
  destructionMaxMass: number;
  irenaDrainPerSec: number;
  irenaWeaponForm: IrenaWeaponForm;
  charGimmickBadge?: { label: string; detail: string; accent: string };
  chainCount: number;
  flightActive: boolean;
  simpleDomainActive: boolean;
  destroyParryActive: boolean;
  destroyParryCooldown: number;
  rctAvailable: boolean;
  rctActive: boolean;
  rctDisabledByVow: boolean;
  blackFlashReady: boolean;
  blackFlashWindowPct: number;
  vowRevealAvailable: boolean;
  vowRevealActive: boolean;
  overtimeState: 'none' | 'early' | 'overtime';
  equippedToolName: string;
  activeVows: ActiveVowStatus[];
  skills: {
    slot: 1 | 2 | 3;
    key: string;
    name: string;
    ceCost: number;
    cooldown: number;
    maxCooldown: number;
    canCast: boolean;
  }[];
  assist: AssistHudState | null;
  ultimateName: string;
  ultimateReady: boolean;
  boss: {
    name: string;
    grade: string;
    hp: number;
    maxHp: number;
    shellIntact: boolean;
    phase2: boolean;
    domainActiveName: string | null;
    telegraphWarning: string | null;
  } | null;
  activeDomainBanner: {
    owner: 'player' | 'enemy';
    name: string;
    remaining: number;
  } | null;
  clash: DomainClashState | null;
  missionTimer: number;
  missionTimeLimit: number | null;
  remainingEnemies: number;
  waveInfo: WaveStatusHud | null;
  dummyDps: DummyDpsSnapshot | null;
  lockedTargetName: string | null;
  lockedTargetScreen: { x: number; y: number; visible: boolean };
  enemyMarkers: EnemyScreenMarker[];
  compassTargets: CompassBlip[];
  parryBanner: ParryBannerState | null;
  damageFlashAlpha: number;
  camYawDeg: number;
  postProcessActive: boolean;
  pointerLocked: boolean;
  zaneiActive: boolean;
  tobariProgress: number;
  hubInteractHint: string | null;
  missionResult: MissionResultState | null;
  sandbox: SandboxState;
}
