/**
 * Phase 3 时间制：年 / 回合换算与玩法节拍。
 *
 * 只验证纯函数的取整边界与常量区间，不触碰模拟状态。
 */
import { describe, expect, it } from "vitest";
import {
  CIV_CYCLE_GROWTH_MAX,
  CIV_CYCLE_GROWTH_MIN,
  CIV_CYCLE_MAX_YEARS,
  CIV_CYCLE_YEARS_MAX,
  CIV_CYCLE_YEARS_MIN,
  EVENT_INTERVAL_YEARS,
  TURN_YEARS,
} from "../../src/core/constants";
import {
  cycleDueYear,
  cycleTargetYears,
  eventIntervalTurns,
  turnToYear,
  turnsToYears,
  yearsToTurns,
} from "../../src/core/timeline";

describe("年 / 回合换算", () => {
  it("回合与年互为逆运算（整回合）", () => {
    for (const turns of [0, 1, 2, 6, 200, 1200]) {
      expect(turnsToYears(turns)).toBeCloseTo(turns * TURN_YEARS, 10);
      expect(yearsToTurns(turnsToYears(turns))).toBe(turns);
    }
  });

  it("不足一回合按一回合取整，非有限值安全降级", () => {
    expect(yearsToTurns(0)).toBe(0);
    expect(yearsToTurns(-5)).toBe(0);
    expect(yearsToTurns(0.1)).toBe(1);
    expect(yearsToTurns(EVENT_INTERVAL_YEARS)).toBe(Math.ceil(EVENT_INTERVAL_YEARS / TURN_YEARS));
    expect(yearsToTurns(Number.NaN)).toBe(0);
    expect(turnsToYears(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("星历年份 = 起始年 + 回合年数", () => {
    expect(turnToYear(0, 0)).toBe(0);
    expect(turnToYear(10)).toBe(5);
    expect(turnToYear(10, 1200)).toBe(1205);
    expect(turnToYear(-3, 100)).toBe(100);
  });
});

describe("事件节拍", () => {
  const base = Math.ceil(EVENT_INTERVAL_YEARS / TURN_YEARS);

  it("默认难度 / 早期时代等于目标年数换算出的回合数", () => {
    expect(eventIntervalTurns()).toBe(base);
    expect(eventIntervalTurns("normal", 1)).toBe(base);
  });

  it("难度与时代只做小幅修正（±2 回合），不会把节拍改得面目全非", () => {
    expect(eventIntervalTurns("easy", 1)).toBe(base + 1);
    expect(eventIntervalTurns("hard", 1)).toBe(base - 1);
    expect(eventIntervalTurns("nightmare", 5)).toBe(base - 3);
    for (const difficulty of ["easy", "normal", "hard", "nightmare"] as const) {
      for (const era of [1, 3, 6]) {
        const turns = eventIntervalTurns(difficulty, era);
        expect(turns).toBeGreaterThanOrEqual(base - 3);
        expect(turns).toBeLessThanOrEqual(base + 1);
        expect(turns).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe("文明结算周期", () => {
  it("首轮落在 100–300 年区间", () => {
    for (const roll of [0, 0.25, 0.5, 0.75, 0.999]) {
      const years = cycleTargetYears(1, roll);
      expect(years).toBeGreaterThanOrEqual(CIV_CYCLE_YEARS_MIN);
      expect(years).toBeLessThanOrEqual(CIV_CYCLE_YEARS_MAX);
    }
  });

  it("每轮至少增长 20 年，并受上限约束", () => {
    const first = cycleTargetYears(1, 0);
    const second = cycleTargetYears(2, 0);
    expect(second - first).toBeGreaterThanOrEqual(CIV_CYCLE_GROWTH_MIN);
    expect(second - first).toBeLessThanOrEqual(CIV_CYCLE_GROWTH_MAX);
    expect(cycleTargetYears(999, 1)).toBe(CIV_CYCLE_MAX_YEARS);
  });

  it("非法输入回落到默认值而不是 NaN", () => {
    expect(cycleTargetYears(Number.NaN, Number.NaN)).toBeGreaterThanOrEqual(CIV_CYCLE_YEARS_MIN);
    expect(Number.isFinite(cycleTargetYears(0, -3))).toBe(true);
  });

  it("结算点判定只看已存续年数", () => {
    expect(cycleDueYear(100, 200, 299)).toBe(false);
    expect(cycleDueYear(100, 200, 300)).toBe(true);
    expect(cycleDueYear(100, 200, 301)).toBe(true);
    expect(cycleDueYear(Number.NaN, 200, 400)).toBe(false);
    expect(cycleDueYear(0, Number.NaN, 400)).toBe(false);
  });
});
