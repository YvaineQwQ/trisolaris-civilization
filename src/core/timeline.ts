/**
 * 年 / 回合换算与玩法节拍（Phase 3 时间制）。
 *
 * 回合仍是唯一的结算粒度（TURN_YEARS = 0.5 年/回合），
 * 但玩法层（事件节拍、文明结算周期）以「年」为对外单位。
 * 所有换算集中在这里，避免各系统各写一套取整逻辑。
 *
 * 纯函数：不读全局状态、不产生随机数（roll 由调用方的 Seeded RNG 提供）。
 */
import {
  CIV_CYCLE_GROWTH_MAX,
  CIV_CYCLE_GROWTH_MIN,
  CIV_CYCLE_MAX_YEARS,
  CIV_CYCLE_YEARS_MAX,
  CIV_CYCLE_YEARS_MIN,
  EVENT_INTERVAL_YEARS,
  TURN_YEARS,
} from "./constants";
import type { DifficultyKey } from "./constants";

/** 回合数 → 年数。 */
export function turnsToYears(turns: number): number {
  return (Number.isFinite(turns) ? turns : 0) * TURN_YEARS;
}

/** 年数 → 回合数（向上取整：不足一回合也至少占一个结算回合）。 */
export function yearsToTurns(years: number): number {
  if (!Number.isFinite(years) || years <= 0) return 0;
  /* 减去极小量，避免 3 / 0.5 = 6 被浮点误差抬到 7。 */
  return Math.max(1, Math.ceil(years / TURN_YEARS - 1e-9));
}

/** 回合数 → 星历年份。 */
export function turnToYear(turn: number, calendarStartYear = 0): number {
  return calendarStartYear + turnsToYears(Math.max(0, Math.floor(Number.isFinite(turn) ? turn : 0)));
}

/**
 * 事件抽签间隔（回合）：目标 EVENT_INTERVAL_YEARS 年，
 * 难度与时代只做 ±1~2 回合修正，量纲沿用旧事件系统。
 */
export function eventIntervalTurns(difficulty: DifficultyKey = "normal", era = 1): number {
  const base = yearsToTurns(EVENT_INTERVAL_YEARS);
  const difficultyAdj =
    difficulty === "easy" ? 1 : difficulty === "hard" ? -1 : difficulty === "nightmare" ? -2 : 0;
  const eraAdj = era >= 5 ? -1 : 0;
  return Math.max(2, base + difficultyAdj + eraAdj);
}

/**
 * 第 index 轮（1 起）文明的目标存续年数。
 * roll ∈ [0,1) 由调用方的 Seeded RNG 派生，保证同 seed 可复现。
 */
export function cycleTargetYears(index: number, roll: number): number {
  const safeIndex = Math.max(1, Math.floor(Number.isFinite(index) ? index : 1));
  const t = Math.min(1, Math.max(0, Number.isFinite(roll) ? roll : 0.5));
  const base = CIV_CYCLE_YEARS_MIN + (CIV_CYCLE_YEARS_MAX - CIV_CYCLE_YEARS_MIN) * t;
  const growth = ((CIV_CYCLE_GROWTH_MIN + CIV_CYCLE_GROWTH_MAX) / 2) * (safeIndex - 1);
  return Math.min(CIV_CYCLE_MAX_YEARS, Math.round(base + growth));
}

/** 本轮文明是否到达结算点。 */
export function cycleDueYear(startedYear: number, targetYears: number, currentYear: number): boolean {
  if (!Number.isFinite(startedYear) || !Number.isFinite(targetYears) || !Number.isFinite(currentYear)) {
    return false;
  }
  return currentYear - startedYear >= targetYears;
}
