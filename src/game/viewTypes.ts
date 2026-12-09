/**
 * FROZEN CONTRACTS between the simulation core and the presentation layer.
 *
 *  - `ViewModel`  : everything the UI is allowed to know. Built from OBSERVED data only.
 *  - `RenderScene`: everything the canvas renderer is allowed to draw. Observed data only.
 *  - `GameActions`/`GameApi`: the only way the UI may mutate the game.
 *  - `AppController`: menu / save / new-game host implemented by main.ts.
 *
 * The UI and renderer must never import physics/game modules directly.
 */
import type { Vec2, Vec3 } from "../core/math";
import type { EffectBand } from "../events/outcome-ranges";
import type {
  DepartmentId, DifficultyKey, EventCategory, FactionId, GalaxyPreview, GameMode,
  LogEntry, NewGameOptions, ObservationKind, PoliticsLogEntry, ResearchCategory, StarId, StarTarget,
  TechSchool, WeatherKind,
} from "../core/types";

export interface ViewSettings {
  showTrails: boolean;
  showPrediction: boolean;
  showGrid: boolean;
  showLabels: boolean;
  showUncertainty: boolean;
}

export interface ViewMeta {
  seed: string;
  difficultyKey: DifficultyKey;
  difficultyName: string;
  mode: GameMode;
  modeName: string;
  galaxyClassName: string;
  galaxyClass: string;
  year: number;
  calendarYear: number;
  turn: number;
  era: number;
  eraName: string;
  eraSubtitle: string;
  eraDescription: string;
  paused: boolean;
  speedIndex: number;
  speedValue: number;
  running: boolean;
  victory: boolean;
  gameOver: boolean;
  endingTitle: string | null;
  defeatReason: string | null;
  modeHint: string;
  /** Phase 3：文明轮次与本轮存续进度。 */
  cycleIndex: number;
  cycleStartedYear: number;
  cycleTargetYears: number;
  /** 换代后剩余的软着陆回合数（0 = 已稳定）。 */
  cycleSettleTurns: number;
  /** 已完成的历次文明结算记录（新 → 旧，最多 20 条）。 */
  cycleRecords: {
    index: number;
    startedYear: number;
    endedYear: number;
    survivedYears: number;
    targetYears: number;
    endReason: string;
    grade: string | null;
    points: number | null;
    detail: string | null;
    /** 换代叙事：毁灭原因（旧存档为 null）。 */
    causeTitle: string | null;
    causeCategory: string | null;
    causeDetail: string | null;
    causeIllustration: string | null;
  }[];
}

export interface ResourceView {
  id: string;
  name: string;
  short: string;
  unit: string;
  color: string;
  amount: number;
  capacity: number;
  produced: number;
  consumed: number;
  net: number;
  ratio: number;
  critical: boolean;
  description: string;
  /** True while the civilization era has not unlocked this resource. */
  locked: boolean;
  /** Era at which this resource becomes available. */
  unlockEra: number;
}

export interface EraRequirementView {
  id: string;
  label: string;
  current: number;
  target: number;
  unit: string;
  met: boolean;
}

export interface ObjectiveView {
  id: string;
  title: string;
  detail: string;
  progress: number;
  target: number;
  complete: boolean;
}

export interface AlertView {
  id: string;
  severity: "info" | "warning" | "critical" | "success";
  title: string;
  detail: string;
}

export interface StabilityFactorView {
  key: string;
  label: string;
  value: number;
}

export interface CivView {
  population: {
    total: number;
    housing: number;
    growthPerYear: number;
    workforce: number;
    jobs: number;
    employed: number;
    unemploymentRate: number;
    housingRatio: number;
  };
  stability: {
    value: number;
    label: string;
    tone: "good" | "ok" | "warn" | "bad";
    factors: StabilityFactorView[];
  };
  science: {
    rate: number;
    activeTechId: string | null;
    activeTechName: string | null;
    progress: number;
    cost: number;
    percent: number;
    etaTurns: number | null;
  };
  industry: { capacity: number; used: number; free: number; queueTurns: number };
  era: {
    value: number;
    name: string;
    subtitle: string;
    description: string;
    progress: number;
    nextThreshold: string;
    nextEraName: string | null;
    nextEraSubtitle: string | null;
    /** Requirements for entering the next era (empty at era 5). */
    requirements: EraRequirementView[];
    canAdvance: boolean;
    unlockSummary: string;
    /** v1.9.3：手动晋升信息（成本 / 工期 / 进行中的进度）。 */
    advance: {
      targetEra: number | null;
      targetName: string | null;
      /** 需要支付的资源；不可用时也可展示。 */
      cost: FlowCostView[];
      /** 需要等待的回合数。 */
      turns: number;
      /** 现在是否可以启动。 */
      ready: boolean;
      reason: string | null;
      transition: {
        targetEra: number;
        targetName: string;
        turnsLeft: number;
        totalTurns: number;
        percent: number;
      } | null;
    };
  };
  colony: {
    exists: boolean;
    name: string;
    population: number;
    selfSufficiency: number;
    integrity: number;
    level: number;
  } | null;
  unlocks: { colony: boolean; planetEngine: boolean; deepSpace: boolean };
}

export interface FlowCostView {
  resourceId: string;
  name: string;
  amount: number;
  affordable: boolean;
  have: number;
}

export interface BuildingView {
  id: string;
  name: string;
  category: string;
  categoryName: string;
  description: string;
  icon: string;
  cost: FlowCostView[];
  buildTurns: number;
  maintenance: FlowCostView[];
  workers: number;
  effects: string[];
  canBuild: boolean;
  blockedReason: string | null;
  count: number;
  maxCount: number | null;
  /** Era-gated progression data. */
  era: number;
  tier: number;
  upgradeToId: string | null;
  upgradeToName: string | null;
  upgradeCost: FlowCostView[];
  upgradeTurns: number;
  canUpgrade: boolean;
  upgradeBlockedReason: string | null;
  /** Built building is from an older era and is producing below its potential. */
  outdated: boolean;
}

export interface QueueView {
  jobId: number;
  buildingId: string;
  name: string;
  icon: string;
  turnsLeft: number;
  totalTurns: number;
  progress: number;
  /** Additive (阶段 12): distinguishes new construction from an era upgrade. */
  kind?: "build" | "upgrade";
  /** When kind="upgrade": the lower-tier building being upgraded. */
  upgradeFromId?: string | null;
  upgradeFromName?: string | null;
}

export interface BuiltBuildingView {
  id: string;
  name: string;
  icon: string;
  count: number;
  description: string;
}

export interface BuildingsView {
  built: BuiltBuildingView[];
  available: BuildingView[];
  queue: QueueView[];
  totalMaintenance: FlowCostView[];
  currentEra: number;
  /** Number of built buildings that can be upgraded right now. */
  upgradableCount: number;
}

export interface TechView {
  id: string;
  name: string;
  branch: string;
  branchName: string;
  tier: number;
  cost: number;
  description: string;
  /** v1.3：长文本原理/影响说明。 */
  descriptionLong?: string;
  /** v1.3：世界观引文。 */
  flavor?: string;
  effectSummary: string;
  /** v1.3：逐条效果说明。 */
  effectsDetail?: string[];
  requires: string[];
  requiresNames: string[];
  researched: boolean;
  available: boolean;
  blockedReason: string | null;
  isActive: boolean;
  /** Era at which this technology unlocks. */
  era: number;
  /** v1.3 学说与教义。 */
  school?: TechSchool;
  schoolName?: string;
  exclusiveGroup?: string;
  exclusiveChosen?: boolean;
  exclusiveBlockedBy?: string | null;
}

export interface TechSchoolView {
  id: TechSchool;
  name: string;
  short: string;
  description: string;
  color: string;
  /** 已研究该学说科技数 / 总数。 */
  researchedCount: number;
  total: number;
  points: number;
  mastery: number;
  focused: boolean;
}

export interface DoctrineOptionView {
  techId: string;
  name: string;
  description: string;
  chosen: boolean;
  researched: boolean;
}

export interface DoctrineGroupView {
  id: string;
  title: string;
  description: string;
  chosenTechId: string | null;
  options: DoctrineOptionView[];
}

/** v1.6 发展纲领：一个大类及其研究进度。 */
export interface DevelopmentCategoryView {
  id: ResearchCategory;
  name: string;
  short: string;
  description: string;
  color: string;
  selected: boolean;
  researchedCount: number;
  total: number;
}

/** v1.6 发展纲领状态（E3 起选择 1~2 个大类）。 */
export interface DevelopmentView {
  unlocked: boolean;
  chosen: boolean;
  categories: ResearchCategory[];
  options: DevelopmentCategoryView[];
  /** 已选大类研究速度 +10%。 */
  focusBonus: number;
  /** 未选大类研究速度 -35%。 */
  neglectPenalty: number;
}

/** v1.6 科研资源倾斜状态（0~100%）。 */
export interface ResearchFundingView {
  percent: number;
  /** 研究速度乘数（0.6..1.35）。 */
  researchSpeed: number;
  /** 科研点产出乘数。 */
  scienceProduction: number;
  /** 非科研资源产出乘数（倾斜的代价）。 */
  otherProduction: number;
}

/** v1.6 注入资源加速报价。 */
export interface ResearchBoostView {
  available: boolean;
  reason: string | null;
  techId: string | null;
  techName: string;
  gain: number;
  percent: number;
  cost: FlowCostView[];
  uses: number;
  usedThisTurn: boolean;
}

export interface TechBranchView {
  id: string;
  name: string;
  icon: string;
  description: string;
  color: string;
  researchedCount: number;
  total: number;
  techs: TechView[];
}

/** v1.9.2：一个研究槽的进度视图（科研点口径）。 */
export interface ActiveResearchView {
  techId: string;
  name: string;
  /** 已投入科研点。 */
  progress: number;
  /** 该项科技总科研点需求。 */
  cost: number;
  percent: number;
  etaTurns: number | null;
}

export interface TechTreeView {
  branches: TechBranchView[];
  schools: TechSchoolView[];
  schoolFocus: TechSchool | null;
  doctrines: DoctrineGroupView[];
  researchedTotal: number;
  totalTechs: number;
  /** Active research count/slots (v1.3 keeps one active project but exposes queue depth). */
  activeTechId: string | null;
  /** v1.9.2：同时最多 2 个研究槽，逐项给出科研点进度与预计回合。 */
  activeResearches: ActiveResearchView[];
  /* ---- v1.6 科研政策 ---- */
  development: DevelopmentView;
  funding: ResearchFundingView;
  /** 当前项目的加速报价；没有在研项目时为 null。 */
  boost: ResearchBoostView | null;
  /** 在研项目的速度构成（学派 / 发展纲领 / 资源倾斜 / 科学院建筑）。 */
  activeSpeed: {
    total: number;
    schoolFactor: number;
    developmentFactor: number;
    fundingFactor: number;
    academyFactor: number;
  } | null;
}

export interface ObservatoryView {
  level: number;
  maxLevel: number;
  name: string;
  description: string;
  capabilities: string[];
  equipmentName: string;
  dataPoints: number;
  efficiency: number;
  next: {
    level: number;
    name: string;
    description: string;
    capabilities: string[];
    upgradeScience: number;
    cost: FlowCostView[];
    requiresTech: string | null;
    requiresTechName: string | null;
    canUpgrade: boolean;
    blockedReason: string | null;
    requiresEra: number;
    eraOk: boolean;
  } | null;
  /** Current civilization era, for gating hints. */
  era: number;
}

export interface ObservedStarView {
  id: StarId;
  name: string;
  color: string;
  known: { position: boolean; distance: boolean; velocity: boolean; mass: boolean; acceleration: boolean; orbit: boolean };
  pos: Vec3;
  /** Height above the X-Z reference plane (AU). */
  height: number;
  /** Orbital inclination estimate relative to the X-Z plane, radians (null if unknown). */
  inclination: number | null;
  distance: number | null;
  speed: number | null;
  mass: number | null;
  sigmaPos: number | null;
  sigmaVel: number | null;
  sigmaMass: number | null;
  confidence: number;
  confidenceLabel: string;
  confidenceTone: "good" | "ok" | "warn" | "bad";
  lastMeasuredYear: number;
  sampleCount: number;
  eccentricity: number | null;
  relationToPlanetAU: number | null;
}

export interface ObservedPlanetView {
  pos: Vec3;
  height: number;
  inclination: number | null;
  distanceFromPrimary: number | null;
  tempC: number | null;
  sigmaPos: number | null;
  habitability: number | null;
  orbitRadius: number | null;
  eccentricity: number | null;
  confidence: number;
  lastMeasuredYear: number;
  known: { distance: boolean; temperature: boolean; orbit: boolean };
}

export interface ObservationTaskView {
  id: string;
  kind: ObservationKind;
  kindLabel: string;
  targetLabel: string;
  turnsElapsed: number;
  turnsRequired: number;
  progress: number;
  energyCost: number;
  summary: string;
}

export interface ObservationTaskOptionView {
  kind: ObservationKind;
  label: string;
  description: string;
  targetMode: "star" | "all" | "planet";
  energyCost: number;
  turnsRequired: number;
  enabled: boolean;
  reason: string | null;
  /** Era-dependent currency: food before electricity (era<3), energy afterwards. */
  costResource?: "food" | "energy";
  costLabel?: string;
}

export interface DiscoveryView {
  id: number;
  year: number;
  title: string;
  detail: string;
  category: string;
  evidence: string;
}

export interface ObservationView {
  stars: ObservedStarView[];
  planet: ObservedPlanetView | null;
  activeTask: ObservationTaskView | null;
  taskOptions: ObservationTaskOptionView[];
  discoveries: DiscoveryView[];
  lastObservationYear: number | null;
  dataPoints: number;
  hasModel: boolean;
  modelAccuracy: number | null;
  modelHorizon: number | null;
  modelNote: string | null;
  observedTrailAvailable: boolean;
}

export interface EnvironmentView {
  tempC: number;
  equilibriumTempC: number;
  flux: number;
  fluxAnomaly: number;
  habitability: number;
  ecology: number;
  water: number;
  atmosphere: number;
  weather: WeatherKind;
  weatherLabel: string;
  greenhouseK: number;
  albedo: number;
  history: { year: number; tempC: number; flux: number }[];
  populationHistory: { year: number; population: number; stability: number; tempC: number }[];
  tempTrend: number;
  stressLabel: string;
}

export interface HazardView {
  id: number;
  kind: string;
  kindLabel: string;
  title: string;
  description: string;
  severity: number;
  severityLabel: string;
  startYear: number;
  peakYear: number;
  endYear: number;
  daysUntil?: number;
  detected: boolean;
  confidence: number;
}

export interface WarningView {
  id: number;
  kind: string;
  title: string;
  description: string;
  leadYears: number;
  confidence: number;
  severityEstimate: number;
  createdYear: number;
}

export interface CrisisView {
  id: number;
  kind: string;
  title: string;
  description: string;
  severity: number;
  active: boolean;
  mitigated: number;
  startYear: number;
}

export interface HazardsView {
  hazards: HazardView[];
  warnings: WarningView[];
  crises: CrisisView[];
  stress: number;
  historyStress: { year: number; stress: number }[];
  riskLevel: "calm" | "watch" | "alert" | "critical";
  riskLabel: string;
}

export interface PredictionStarView {
  id: StarId;
  name: string;
  color: string;
  reliableYears: number;
  endpoint: Vec2 | null;
  closestApproachAU: number | null;
  closestApproachYear: number | null;
}

export interface PredictionView {
  available: boolean;
  reason: string | null;
  createdYear: number | null;
  horizonYears: number | null;
  reliableYears: number | null;
  note: string | null;
  agreement: number | null;
  diverged: boolean;
  stars: PredictionStarView[];
  planet: { reliableYears: number; closestApproachAU: number | null; closestApproachYear: number | null } | null;
}

export interface EndpointView {
  app: string;
  universe: string;
  // ...
}

export interface MinisterTraitView {
  id: string;
  name: string;
  description: string;
  tone: "good" | "bad" | "mixed";
}

export interface MinisterView {
  id: string;
  name: string;
  department: DepartmentId;
  departmentName: string;
  factions: { id: FactionId; name: string; color: string }[];
  competence: number;
  loyalty: number;
  integrity: number;
  ambition: number;
  age: number;
  traits: MinisterTraitView[];
  portraitSeed: number;
  /** 一句话人物画像（由属性和特质生成）。 */
  summary: string;
  appointedYear: number;
}

export interface DepartmentPoliticalView {
  id: DepartmentId;
  name: string;
  short: string;
  icon: string;
  description: string;
  /** v1.9.5：该部门在当前时代是否已经设立。 */
  unlocked: boolean;
  /** 首次设立的时代。 */
  unlockEra: number;
  minister: MinisterView | null;
  /** 部门增益/减益列表（来自部长能力、派系、关系）。 */
  modifiers: { label: string; value: string; tone: "good" | "bad" | "neutral"; detail: string }[];
  /** 0.7..1.3 的部门效率修正。 */
  efficiency: number;
  efficiencyLabel: string;
  /** 空缺/低效警告。 */
  warning: string | null;
}

/** v1.9.4：长期政策效果（政治事件或「透支」类事件留下的持续修正）。 */
export interface PoliticsBuffView {
  id: string;
  label: string;
  tone: "gain" | "loss";
  /** 剩余年数。 */
  yearsLeft: number;
  /** 每回合稳定度增减。 */
  stability: number;
  /** 科研速度乘数。 */
  research: number;
  /** 建造速度乘数。 */
  construction: number;
}

export interface FactionView {  id: FactionId;
  name: string;
  short: string;
  description: string;
  ideology: string;
  color: string;
  /** 0..100 影响力。 */
  influence: number;
  /** 0..100 满意度。 */
  satisfaction: number;
  satisfactionLabel: string;
  satisfactionTone: "good" | "ok" | "warn" | "bad";
  ministers: string[];
}

export interface MinisterRelationView {
  a: DepartmentId;
  b: DepartmentId;
  aName: string;
  bName: string;
  score: number;
  label: string;
  tone: "intimate" | "friendly" | "neutral" | "cold" | "hostile";
}

export interface PoliticsView {
  capital: number;
  capitalRate: number;
  departments: DepartmentPoliticalView[];
  factions: FactionView[];
  relations: MinisterRelationView[];
  candidates: MinisterView[];
  /** v1.9.4：事件带来的长期政策效果（可能是「拿未来换现在」的代价）。 */
  buffs: PoliticsBuffView[];
  /** 政治对稳定度的每回合修正。 */
  stabilityImpact: number;
  stabilityImpactLabel: string;
  actions: {
    appointCost: number;
    dismissCost: number;
    mediateCost: number;
    summitCost: number;
    canSummit: boolean;
    cooldownTurns: number;
  };
  lastSummitTurn: number;
  history: PoliticsLogEntry[];
  /** 高层摘要，例如“联合政府摇摇欲坠”。 */
  summary: string;
  tone: "stable" | "tense" | "fragile" | "crisis";
}

export interface EventEffectView {
  key: string;
  label: string;
  kind: "population" | "stability" | "capital" | "science" | "resource" | "hazard" | "relation" | "flag" | "influence";
  before: number | null;
  after: number | null;
  delta: number | null;
  /** v1.6：选择前的区间；结算报告使用精确值，两个字段为 null。 */
  minDelta?: number | null;
  maxDelta?: number | null;
  minAfter?: number | null;
  maxAfter?: number | null;
  unit: string;
  tone: "gain" | "loss" | "neutral";
  detail: string | null;
}

export interface EventChoiceView {
  id: string;
  label: string;
  description: string;
  risk: string | null;
  available: boolean;
  unavailableReason: string | null;
  /** 选择前的量化区间（v1.6：不显示精确值；结算报告才显示实际值）。 */
  effects: EventEffectView[];
  /** 原始区间，供事件抽屉直接使用（含历史修正）。 */
  bands?: EffectBand[];
  /** 兼容旧 UI 的短句预览。 */
  preview: string[];
}

export interface ActiveEventView {
  defId: string;
  title: string;
  subtitle: string | null;
  category: EventCategory;
  categoryName: string;
  illustration: string;
  short: string;
  body: string;
  longBody: string | null;
  flavor: string | null;
  choices: EventChoiceView[];
  triggerYear: number;
  context: string;
  /** 事件链根事件 id（独立事件为 null）。 */
  chainId: string | null;
  /** 事件链幕次：根事件为 1，后续每幕 +1。 */
  chainStage: number;
}

export interface EventChainView {
  chainId: string;
  /** 链根事件标题。 */
  title: string;
  /** 按幕次升序。 */
  stages: { stage: number; title: string; year: number; choiceLabel: string }[];
  /** 最近一幕的年份，用于排序。 */
  lastYear: number;
}

export interface EventCodexEntryView {
  defId: string;
  title: string;
  /** 出现过几次。 */
  seen: number;
  /** 累计做出过几次抉择。 */
  chosen: number;
  /** 走过的不同分支数。 */
  branches: number;
  /** 分支名（用于悬停/展开）。 */
  branchLabels: string[];
}

export interface EventHistoryView {
  id: number;
  defId: string;
  title: string;
  category: EventCategory;
  /** 分类中文名（用于历史记录回看）。 */
  categoryName: string;
  turn: number;
  year: number;
  choiceLabel: string;
  /** 选择时写下的结果叙述。 */
  outcome: string;
  /** 实际落地效果的量化摘要，例如“人口 -3% · 稳定度 +2”；旧存档可能为空。 */
  effectsSummary: string;
  illustration: string;
  /** 事件链根事件 id（独立事件为 null）。 */
  chainId: string | null;
  /** 事件链幕次（根事件为 1）。 */
  chainStage: number;
}

export interface EventOutcomePendingView {
  title: string;
  choiceLabel: string;
  remainingSeconds: number;
}

export interface EventOutcomeView {
  id: number;
  title: string;
  categoryName: string;
  choiceLabel: string;
  outcome: string;
  turn: number;
  year: number;
  summary: string;
  effects: EventEffectView[];
  followUpTitle: string | null;
}

export interface EventsView {
  active: ActiveEventView | null;
  pendingCount: number;
  /** 选择后 30 秒结算倒计时（存在时 HUD 显示提示）。 */
  outcomePending: EventOutcomePendingView | null;
  /** 已到期的量化结算报告；由 UI 自动打开并确认。 */
  outcomeReport: EventOutcomeView | null;
  history: EventHistoryView[];
  /** 已排期、尚未落地的链后续（供图鉴展示“下一幕”）。 */
  upcomingChains: { label: string; dueTurn: number; stage: number }[];
  /** 图鉴统计：见过/抉择/分支数（仅统计触发过的事件）。 */
  codex: EventCodexEntryView[];
  /** 事件链档案：按链根分组的多幕记录（新 → 旧）。 */
  chains: EventChainView[];
  /** 当前生效的事件链/概率修正，供玩家理解“上一回合的影响”。 */
  modifiers: { label: string; multiplier: number; tone: "up" | "down" }[];
  totalTriggered: number;
  lastEventTitle: string | null;
}

export interface ViewModel {
  meta: ViewMeta;
  resources: ResourceView[];
  civ: CivView;
  buildings: BuildingsView;
  tech: TechTreeView;
  observatory: ObservatoryView;
  observation: ObservationView;
  environment: EnvironmentView;
  hazards: HazardsView;
  prediction: PredictionView;
  /** v1.3 政治与事件面板。 */
  politics?: PoliticsView;
  events?: EventsView;
  objectives: ObjectiveView[];
  alerts: AlertView[];
  log: LogEntry[];
  selection: StarId | "planet" | null;
  settings: ViewSettings;
  saving: { slots: SaveSlotMeta[]; busy: boolean } | null;
  ending: { victory: boolean; title: string; text: string; stats: { label: string; value: string }[] } | null;
}

export interface SaveSlotMeta {
  id: string;
  name: string;
  seed: string;
  difficulty: string;
  mode: string;
  year: number;
  turn: number;
  population: number;
  savedAt: number;
  version: number;
  auto: boolean;
  era: number;
}

export interface SaveResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export interface GameActions {
  togglePause(): void;
  setSpeedIndex(index: number): void;
  advanceTurn(): void;
  select(id: StarId | "planet" | null): void;
  startBuilding(buildingId: string): void;
  /** Upgrade one built building into its next-era tier (costs difference + turns). */
  upgradeBuilding(buildingId: string): void;
  cancelConstruction(jobId: number): void;
  startResearch(techId: string): void;
  /** v1.9.2：缺省中止第一槽；传入 techId 可单独中止某一项。 */
  cancelResearch(techId?: string): void;
  /** v1.3：选择研究重心（学说流派）。 */
  chooseSchoolFocus(school: TechSchool | null): void;
  /** v1.3：在互斥教义组中选择一项科技。 */
  chooseDoctrine(techId: string): void;
  /** v1.6：确定/调整发展纲领（1~2 个研究大类，E3 起可用）。 */
  chooseDevelopmentCategories(categories: ResearchCategory[]): void;
  /** v1.6：设置科研资源倾斜 0~100%。 */
  setResearchFunding(percent: number): void;
  /** v1.6：消耗矿物/金属/能源，立即为当前项目注入研究进度（每回合限一次）。 */
  boostResearch(): void;
  /** v1.3：任命候选人到其部门。 */
  appointMinister(candidateId: string): void;
  /** v1.3：罢免部门部长。 */
  dismissMinister(departmentId: DepartmentId): void;
  /** v1.3：调解两位部长关系，消耗政治资本。 */
  mediateMinisters(a: DepartmentId, b: DepartmentId): void;
  /** v1.3：举行政治峰会，短期提升派系满意度。 */
  holdSummit(): void;
  /** v1.3：处理当前随机事件。 */
  resolveEvent(choiceId: string): void;
  /** v1.5：关闭 30 秒延迟结算报告，允许下一次事件抽取。 */
  acknowledgeEventOutcome(): void;
  startObservation(kind: ObservationKind, target: StarTarget): void;
  cancelObservation(): void;
  upgradeObservatory(): void;
  /** v1.9.3：条件达标后支付资源、启动时代晋升（需等待若干回合）。 */
  startEraAdvance(): void;
  refreshPrediction(): void;
  foundColony(): void;
  buildPlanetEngine(): void;
  toggleSetting(key: keyof ViewSettings): void;
  saveGame(slotId: string, name?: string): Promise<SaveResult>;
  loadGame(slotId: string): Promise<boolean>;
  listSaves(): Promise<SaveSlotMeta[]>;
  deleteSave(slotId: string): Promise<void>;
  exportSave(): Promise<void>;
  importSaveText(text: string): Promise<boolean>;
  returnToMenu(): void;
}

export interface GameApi {
  view(): ViewModel;
  /** 2D primary view scene (X-Z projection of the same 3D system). */
  scene(): RenderScene;
  /** 3D auxiliary view scene (same celestial data, full spatial structure). */
  scene3d(): RenderScene3D;
  actions: GameActions;
}

/* ------------------------------------------------------------------ *
 *  RENDER CONTRACTS                                                   *
 * ------------------------------------------------------------------ */

export interface SceneStar {
  id: StarId;
  name: string;
  color: string;
  /** Full 3D position. 2D primary view projects onto X-Z; Y is rendered as a height cue. */
  pos: Vec3;
  /** Estimated physical radius in AU (for scale-accurate glow sizing). */
  radiusAU: number;
  /** Estimated mass (Msun) when known, else null. */
  mass: number | null;
  /** Estimated surface temperature K when known. */
  tempK: number | null;
  /** 1-sigma positional uncertainty in AU. */
  sigmaAU: number;
  confidence: number;
  known: boolean;
  selected: boolean;
}

export interface ScenePlanet {
  pos: Vec3;
  radiusKm: number;
  tempC: number | null;
  habitability: number | null;
  sigmaAU: number;
  selected: boolean;
}

export interface ScenePolyline {
  id: string;
  points: Vec3[];
  color: string;
  dashed: boolean;
  alpha: number;
  width: number;
}

export interface SceneUncertainty {
  id: string;
  ring: Vec3[];
  color: string;
  alpha: number;
}

export interface ScenePulse {
  id: string;
  pos: Vec3;
  severity: number;
  color: string;
  label: string;
}

export interface RenderScene {
  seed: string;
  timeYears: number;
  calendarYear: number;
  observatoryLevel: number;
  stars: SceneStar[];
  planet: ScenePlanet | null;
  observedTrails: ScenePolyline[];
  predictedTrails: ScenePolyline[];
  uncertaintyRings: SceneUncertainty[];
  predictedPlanetTrail: ScenePolyline | null;
  planetUncertainty: SceneUncertainty | null;
  pulses: ScenePulse[];
  selection: StarId | "planet" | null;
  recommendedRadiusAU: number;
  settings: ViewSettings;
  paused: boolean;
  hasColony: boolean;
  statusLabel: string;
}

export interface RendererOptions {
  canvas: HTMLCanvasElement;
  seed: string;
  onPick?: (id: StarId | "planet" | null) => void;
}

export interface SceneRenderer {
  resize(): void;
  frame(scene: RenderScene, dtSeconds: number): void;
  destroy(): void;
  /** Programmatic zoom helpers used by UI buttons. */
  zoomBy(factor: number): void;
  resetView(): void;
  /**
   * 平滑聚焦到指定天体并推近到近景；省略 target 时使用当前选中项。
   * 无选中/未知目标时退化为复位视野。
   */
  focusSelection(target?: RenderScene["selection"]): void;
}

/* ------------------------------------------------------------------ *
 *  3D AUXILIARY VIEW CONTRACTS (Three.js)                             *
 * ------------------------------------------------------------------ */

export interface SceneStar3D {
  id: StarId;
  name: string;
  color: string;
  pos: Vec3;
  radiusAU: number;
  mass: number | null;
  tempK: number | null;
  sigmaAU: number;
  confidence: number;
  known: boolean;
  selected: boolean;
}

export interface ScenePlanet3D {
  pos: Vec3;
  radiusKm: number;
  tempC: number | null;
  habitability: number | null;
  sigmaAU: number;
  selected: boolean;
}

export interface SceneTrail3D {
  id: string;
  points: Vec3[];
  color: string;
  dashed: boolean;
  alpha: number;
  width: number;
}

export interface SceneCloud3D {
  id: string;
  center: Vec3;
  radiusAU: number;
  color: string;
  alpha: number;
}

export interface ScenePulse3D {
  id: string;
  pos: Vec3;
  severity: number;
  color: string;
  label: string;
}

export interface RenderScene3D {
  seed: string;
  timeYears: number;
  calendarYear: number;
  observatoryLevel: number;
  stars: SceneStar3D[];
  planet: ScenePlanet3D | null;
  observedTrails: SceneTrail3D[];
  predictedTrails: SceneTrail3D[];
  uncertaintyClouds: SceneCloud3D[];
  predictedPlanetTrail: SceneTrail3D | null;
  planetUncertainty: SceneCloud3D | null;
  pulses: ScenePulse3D[];
  selection: StarId | "planet" | null;
  recommendedRadiusAU: number;
  settings: ViewSettings;
  paused: boolean;
  hasColony: boolean;
  statusLabel: string;
  /** True when the player has enough 3D observational knowledge to display height/inclination data. */
  heightDataAvailable: boolean;
}

export interface Renderer3DOptions {
  container: HTMLElement;
  seed: string;
  onPick?: (id: StarId | "planet" | null) => void;
}

export interface SceneRenderer3D {
  resize(): void;
  frame(scene: RenderScene3D, dtSeconds: number): void;
  destroy(): void;
  resetView(): void;
  setViewPreset(preset: "top" | "side" | "free"): void;
}

/* ------------------------------------------------------------------ *
 *  APP CONTROLLER (menus, save slots, game lifecycle)                 *
 * ------------------------------------------------------------------ */

export interface AppController {
  randomSeed(): string;
  previewGalaxy(seed: string, difficulty: DifficultyKey, mode: GameMode): Promise<GalaxyPreview>;
  createNewGame(opts: NewGameOptions): Promise<void>;
  listSaves(): Promise<SaveSlotMeta[]>;
  loadSave(id: string): Promise<boolean>;
  deleteSave(id: string): Promise<void>;
  exportSaveFile(id: string): Promise<void>;
  importSaveFile(file: File): Promise<boolean>;
  activeGame(): GameApi | null;
  hasActiveGame(): boolean;
  returnToMenu(): void;
  /** True when the current page was opened with ?autostart=1 (used by QA). */
  autostart: boolean;
}
