/**
 * Phase 3 文明结算周期：初始化、到期推进、记录上限、旧存档补建。
 */
import { describe, expect, it } from "vitest";
import { CIV_CYCLE_MAX_YEARS, CIV_CYCLE_YEARS_MAX, CIV_CYCLE_YEARS_MIN } from "../../src/core/constants";
import {
  advanceCycle,
  carryEventChains,
  closeCycle,
  createCycleState,
  scoreCycle,
  CYCLE_CARRY_CHAINS,
  CYCLE_SETTLE_TURNS,
  cycleSettlePressure,
  ensureCycleState,
  inheritRatioForGrade,
  inheritResources,
} from "../../src/civilization/cycle";
import { DEPARTMENT_ORDER, createPoliticsState, replaceAllMinisters } from "../../src/politics";

describe("文明结算周期", () => {
  it("同 seed 初始化一致，目标年数落在 100–300", () => {
    const a = createCycleState("CYCLE-SEED");
    const b = createCycleState("CYCLE-SEED");
    expect(a).toEqual(b);
    expect(a.index).toBe(1);
    expect(a.startedYear).toBe(0);
    expect(a.targetYears).toBeGreaterThanOrEqual(CIV_CYCLE_YEARS_MIN);
    expect(a.targetYears).toBeLessThanOrEqual(CIV_CYCLE_YEARS_MAX);
    expect(a.records).toEqual([]);
  });

  it("未到期不产生任何副作用", () => {
    const cycle = createCycleState("CYCLE-SEED");
    const before = JSON.stringify(cycle);
    expect(advanceCycle(cycle, cycle.targetYears - 1, "CYCLE-SEED")).toBeNull();
    expect(JSON.stringify(cycle)).toBe(before);
  });

  it("到期后写入记录并开启下一轮", () => {
    const cycle = createCycleState("CYCLE-SEED");
    const due = cycle.startedYear + cycle.targetYears;
    const record = advanceCycle(cycle, due, "CYCLE-SEED");
    expect(record).not.toBeNull();
    expect(record!.index).toBe(1);
    expect(record!.survivedYears).toBe(Math.round(due - 0));
    expect(cycle.index).toBe(2);
    expect(cycle.startedYear).toBe(due);
    expect(cycle.records).toHaveLength(1);
    expect(cycle.targetYears).toBeGreaterThanOrEqual(CIV_CYCLE_YEARS_MIN);
    expect(cycle.targetYears).toBeLessThanOrEqual(CIV_CYCLE_MAX_YEARS);
    expect(cycle.settleTurns).toBe(CYCLE_SETTLE_TURNS);
  });

  it("软着陆压力随时间线性衰减，结束后归零", () => {
    const first = cycleSettlePressure(CYCLE_SETTLE_TURNS);
    expect(first.stability).toBeCloseTo(1.2, 6);
    expect(first.population).toBeCloseTo(0.0015, 6);
    const mid = cycleSettlePressure(CYCLE_SETTLE_TURNS / 2);
    expect(mid.stability).toBeLessThan(first.stability);
    expect(mid.population).toBeLessThan(first.population);
    expect(cycleSettlePressure(0)).toEqual({ stability: 0, population: 0 });
    expect(cycleSettlePressure(Number.NaN)).toEqual({ stability: 0, population: 0 });
  });

  it("记录只保留最近 20 轮", () => {
    const cycle = createCycleState("CYCLE-CAP");
    for (let i = 0; i < 25; i += 1) {
      cycle.targetYears = 10;
      advanceCycle(cycle, cycle.startedYear + 10, "CYCLE-CAP");
    }
    expect(cycle.records.length).toBeLessThanOrEqual(20);
    expect(cycle.index).toBe(26);
  });

  it("旧存档缺失 cycle 时按 seed 补建", () => {
    const rebuilt = ensureCycleState(undefined, "LEGACY");
    expect(rebuilt.index).toBe(1);
    const existing = createCycleState("KEEP");
    expect(ensureCycleState(existing, "OTHER")).toBe(existing);
  });

  it("轮次评分：满周期 + 高时代得 A/S，早夭得 D", () => {
    const strong = scoreCycle({ survivedYears: 300, targetYears: 200, techs: 20, era: 4, population: 5000 });
    expect(["S", "A"]).toContain(strong.grade);
    expect(strong.points).toBeGreaterThanOrEqual(85);
    expect(strong.detail).toContain("存活率");
    const weak = scoreCycle({ survivedYears: 5, targetYears: 200, techs: 0, era: 1, population: 30 });
    expect(weak.grade).toBe("D");
    const nan = scoreCycle({
      survivedYears: Number.NaN, targetYears: Number.NaN, techs: Number.NaN,
      era: Number.NaN, population: Number.NaN,
    });
    expect(Number.isFinite(nan.points)).toBe(true);
    expect(nan.grade).toBe("D");
  });

  it("评级决定下一代资源继承比例", () => {
    expect(inheritRatioForGrade("S")).toBe(0.9);
    expect(inheritRatioForGrade("A")).toBe(0.85);
    expect(inheritRatioForGrade("B")).toBe(0.8);
    expect(inheritRatioForGrade("C")).toBe(0.75);
    expect(inheritRatioForGrade("D")).toBe(0.7);
    expect(inheritRatioForGrade(undefined)).toBe(0.8);
    expect(inheritRatioForGrade("X")).toBe(0.8);
  });

  it("对局结束时归档当前轮但不推进轮次", () => {
    const cycle = createCycleState("CYCLE-CLOSE");
    cycle.startedYear = 0;
    const record = closeCycle(cycle, 42, "文明终结");
    expect(record).not.toBeNull();
    expect(record!.index).toBe(1);
    expect(record!.survivedYears).toBe(42);
    expect(record!.endReason).toBe("文明终结");
    expect(cycle.index).toBe(1);
    expect(cycle.records).toHaveLength(1);
    expect(cycle.settleTurns).toBe(0);
    expect(closeCycle(cycle, Number.NaN, "x")).toBeNull();
  });

  it("跨代链只保留最后 3 条余波", () => {
    expect(CYCLE_CARRY_CHAINS).toBe(3);
    expect(carryEventChains(undefined)).toEqual([]);
    expect(carryEventChains(["a", "b", "c", "d", "e"])).toEqual(["c", "d", "e"]);
    expect(carryEventChains(["a", "b"])).toEqual(["a", "b"]);
    expect(carryEventChains(["a", "b"], 0)).toEqual([]);
    expect(carryEventChains(["a", "b"], Number.NaN)).toEqual(["a", "b"]);
  });

  it("非法年份安全返回 null", () => {
    const cycle = createCycleState("CYCLE-SEED");
    expect(advanceCycle(cycle, Number.NaN, "CYCLE-SEED")).toBeNull();
  });

  it("换代资源继承 80%，且不超过库存上限", () => {
    const resources = {
      food: { amount: 1000, capacity: 2000 },
      minerals: { amount: 10, capacity: 5 },
      energy: { amount: 0, capacity: 100 },
    };
    expect(inheritResources(resources)).toBe(3);
    expect(resources.food.amount).toBe(800);
    expect(resources.minerals.amount).toBe(5);
    expect(resources.energy.amount).toBe(0);
  });

  it("资源继承对非法比例与非有限值安全降级", () => {
    const resources = { food: { amount: 100, capacity: 1000 } };
    inheritResources(resources, Number.NaN);
    expect(Number.isFinite(resources.food.amount)).toBe(true);
    expect(resources.food.amount).toBe(80);
    inheritResources({ food: { amount: Number.NaN, capacity: 10 } });
  });
});

describe("文明换代：政治换血", () => {
  it("各已设立部门部长全部更换，候选池与关系网重建（E3 完整编制）", () => {
    const state = createPoliticsState("POL-CYCLE", 3);
    const beforeIds = new Set(DEPARTMENT_ORDER.map((dept) => state.ministers[dept]?.id));
    const fresh = replaceAllMinisters(state, 120, 240);
    expect(fresh).toHaveLength(6);
    expect(new Set(fresh.map((m) => m.id)).size).toBe(6);
    for (const minister of fresh) {
      expect(beforeIds.has(minister.id)).toBe(false);
      expect(state.ministers[minister.department]?.id).toBe(minister.id);
      expect(minister.appointedYear).toBe(120);
    }
    expect(state.candidates.length).toBeGreaterThan(0);
    const last = state.history[state.history.length - 1];
    expect(last.message).toContain("文明换代");
  });
});
