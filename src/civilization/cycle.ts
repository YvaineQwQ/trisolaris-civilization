/**
 * Phase 3：文明结算周期（只记录，不重置）。
 *
 * 每轮文明有 100–300 年的目标存续期，到期后：
 *  - 写入一条 CycleRecord（起止年、存续年数、目标年数、结束原因）；
 *  - 轮次 +1，新一轮从当前年开始，目标年数按 +20~30 年递增（上限 600 年）。
 *
 * 本模块刻意**不**修改人口/资源/政治：重置属于后续步骤，先让"文明史"可追溯。
 * 所有随机数都从 seed 派生，保证同一 seed 的轮次长度可复现。
 */
import { CIV_CYCLE_MAX_YEARS } from "../core/constants";
import { Rng, hashString } from "../core/rng";
import { cycleDueYear, cycleTargetYears } from "../core/timeline";
import type { CycleRecord, CycleState } from "../core/types";

const MAX_RECORDS = 20;

/** 换代时资源的继承比例（科技不重置）。 */
export const CYCLE_RESOURCE_INHERIT = 0.8;

/**
 * 按比例继承资源库存（不超过容量上限）。就地修改，返回处理的条目数。
 * 纯数值操作，便于单测；不触碰科技 / 建筑 / 人口。
 */
export function inheritResources(
  resources: Record<string, { amount: number; capacity: number }>,
  ratio = CYCLE_RESOURCE_INHERIT,
): number {
  const keep = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : CYCLE_RESOURCE_INHERIT;
  let changed = 0;
  for (const id of Object.keys(resources ?? {})) {
    const stock = resources[id];
    if (!stock || !Number.isFinite(stock.amount)) continue;
    const cap = Number.isFinite(stock.capacity) ? stock.capacity : stock.amount;
    stock.amount = Math.max(0, Math.min(cap, stock.amount * keep));
    changed += 1;
  }
  return changed;
}

/** 换代后的软着陆过渡长度（回合）：12 回合 ≈ 6 年。 */
export const CYCLE_SETTLE_TURNS = 12;

/** 换代后保留的事件链余波条数。 */
export const CYCLE_CARRY_CHAINS = 3;

export type CycleGrade = "S" | "A" | "B" | "C" | "D";

export interface CycleScoreInput {
  survivedYears: number;
  targetYears: number;
  techs: number;
  era: number;
  population: number;
}

export interface CycleScore {
  points: number;
  grade: CycleGrade;
  detail: string;
}

/**
 * 文明轮次评分：以「存活率」为主，科技 / 时代 / 人口为加成。
 * 纯函数，便于单测与调参；不写入状态。
 */
export function scoreCycle(input: CycleScoreInput): CycleScore {
  const safe = (value: number, fallback: number): number => (Number.isFinite(value) ? value : fallback);
  const survived = Math.max(0, Math.round(safe(input.survivedYears, 0)));
  const target = Math.max(1, Math.round(safe(input.targetYears, 1)));
  const ratio = Math.min(1.5, survived / target);
  const techs = Math.max(0, Math.round(safe(input.techs, 0)));
  const era = Math.max(1, Math.round(safe(input.era, 1)));
  const population = Math.max(1, safe(input.population, 1));
  const points = Math.round(ratio * 55 + techs * 2 + era * 6 + Math.log10(population) * 8);
  /* 阈值拉开差距：S 需要真正的跨时代文明，满存活但零科技只能是 B。 */
  const grade: CycleGrade =
    points >= 120 ? "S" : points >= 95 ? "A" : points >= 75 ? "B" : points >= 50 ? "C" : "D";
  const detail =
    "存活率 " + Math.round(Math.min(1, ratio) * 100) + "% · 科技 " + techs + " · 时代 E" + era
    + " · 人口 " + Math.round(population);
  return { points, grade, detail };
}

/**
 * 评级决定下一代的资源继承比例：
 * S 90% / A 85% / B 80%（基准）/ C 75% / D 70%。
 * 未知或旧存档无评级时按 80% 处理。
 */
export function inheritRatioForGrade(grade?: string | null): number {
  switch (grade) {
    case "S":
      return 0.9;
    case "A":
      return 0.85;
    case "C":
      return 0.75;
    case "D":
      return 0.7;
    default:
      return CYCLE_RESOURCE_INHERIT;
  }
}

/**
 * 跨代事件链：新版文明只承接最近几幕，其余视为上一代的余波散尽。
 * 纯函数，便于单测；不修改入参。
 */
export function carryEventChains<T>(chainQueue: T[] | undefined, carry = CYCLE_CARRY_CHAINS): T[] {
  if (!Array.isArray(chainQueue)) return [];
  const keep = Number.isFinite(carry) ? Math.max(0, Math.floor(carry)) : CYCLE_CARRY_CHAINS;
  return keep === 0 ? [] : chainQueue.slice(-keep);
}

export interface CycleSettlePressure {
  /** 本回合稳定度扣减。 */
  stability: number;
  /** 本回合人口衰减比例（0.0015 = 0.15%）。 */
  population: number;
}

/**
 * 软着陆压力：刚从上一轮接手的头几年最动荡，随后线性衰减到 0。
 * 纯函数，便于单测；不读写状态。
 */
export function cycleSettlePressure(settleTurns: number): CycleSettlePressure {
  if (!Number.isFinite(settleTurns) || settleTurns <= 0) return { stability: 0, population: 0 };
  const p = Math.min(1, Math.max(0, settleTurns / CYCLE_SETTLE_TURNS));
  return { stability: 1.2 * p, population: 0.0015 * p };
}

export function createCycleState(seed: string): CycleState {
  const rng = new Rng(hashString(String(seed) + "|cycle-init"));
  return {
    index: 1,
    startedYear: 0,
    targetYears: Math.min(CIV_CYCLE_MAX_YEARS, cycleTargetYears(1, rng.next())),
    records: [],
    settleTurns: 0,
  };
}

/**
 * 到达结算点时推进一轮并返回记录；未到期返回 null（不产生任何副作用）。
 * 直接修改传入的 cycle（GameState 是纯数据，序列化安全）。
 */
export function advanceCycle(cycle: CycleState, currentYear: number, seed: string): CycleRecord | null {
  if (!cycle || !Number.isFinite(currentYear)) return null;
  if (!cycleDueYear(cycle.startedYear, cycle.targetYears, currentYear)) return null;
  const survivedYears = Math.max(0, Math.round(currentYear - cycle.startedYear));
  const record: CycleRecord = {
    index: cycle.index,
    startedYear: cycle.startedYear,
    endedYear: currentYear,
    survivedYears,
    targetYears: cycle.targetYears,
    endReason: "周期届满",
  };
  cycle.records.push(record);
  if (cycle.records.length > MAX_RECORDS) cycle.records.splice(0, cycle.records.length - MAX_RECORDS);
  cycle.index += 1;
  cycle.startedYear = currentYear;
  const rng = new Rng(hashString(String(seed) + "|cycle|" + cycle.index));
  cycle.targetYears = Math.min(CIV_CYCLE_MAX_YEARS, cycleTargetYears(cycle.index, rng.next()));
  /* 新一轮开始进入软着陆过渡期。 */
  cycle.settleTurns = CYCLE_SETTLE_TURNS;
  return record;
}

/**
 * 单局结束（崩溃 / 胜利 / 存续达成）：把当前轮归档为最后一条记录，不再开新轮。
 * 与 advanceCycle 的区别：不加轮次、不清空过渡期以外的状态。
 */
export function closeCycle(cycle: CycleState, currentYear: number, reason: string): CycleRecord | null {
  if (!cycle || !Number.isFinite(currentYear)) return null;
  const record: CycleRecord = {
    index: cycle.index,
    startedYear: cycle.startedYear,
    endedYear: currentYear,
    survivedYears: Math.max(0, Math.round(currentYear - cycle.startedYear)),
    targetYears: cycle.targetYears,
    endReason: reason || "文明终结",
  };
  cycle.records.push(record);
  if (cycle.records.length > MAX_RECORDS) cycle.records.splice(0, cycle.records.length - MAX_RECORDS);
  cycle.settleTurns = 0;
  return record;
}

/** 旧存档补建：缺失 cycle 时按 seed 生成第 1 轮。 */
export function ensureCycleState(cycle: CycleState | undefined, seed: string): CycleState {
  if (cycle && Number.isFinite(cycle.index) && Number.isFinite(cycle.targetYears)) return cycle;
  return createCycleState(seed);
}
