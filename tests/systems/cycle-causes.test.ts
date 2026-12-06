/**
 * 文明毁灭原因池：确定性抽取、时代过滤、避免连续重复、文案格式。
 */
import { describe, expect, it } from "vitest";
import {
  CYCLE_CAUSES,
  causeAccentVar,
  drawCycleCause,
  formatCycleEndReason,
} from "../../src/civilization/cycle-causes";

describe("文明毁灭原因", () => {
  it("同 seed + 同轮次 + 同时代得到同一结果", () => {
    const a = drawCycleCause({ seed: "CAUSE-SEED", index: 3, era: 2 });
    const b = drawCycleCause({ seed: "CAUSE-SEED", index: 3, era: 2 });
    expect(a.id).toBe(b.id);
  });

  it("不同轮次会抽到不同原因（20 轮内至少 2 种）", () => {
    const ids = new Set<string>();
    for (let index = 1; index <= 20; index += 1) {
      ids.add(drawCycleCause({ seed: "CAUSE-SEED", index, era: 3 }).id);
    }
    expect(ids.size).toBeGreaterThan(1);
  });

  it("不会连续两轮重复同一条原因", () => {
    let previous: string | null = null;
    for (let index = 1; index <= 30; index += 1) {
      const cause = drawCycleCause({ seed: "CAUSE-LOOP", index, era: 5, previousCauseId: previous });
      expect(cause.id).not.toBe(previous);
      previous = cause.id;
    }
  });

  it("时代门槛生效：E1 不会出现 E2+ 的原因", () => {
    for (let index = 1; index <= 40; index += 1) {
      const cause = drawCycleCause({ seed: "CAUSE-ERA", index, era: 1 });
      expect(cause.minEra ?? 1).toBeLessThanOrEqual(1);
    }
  });

  it("原因池数据合法且 id 唯一", () => {
    const ids = new Set<string>();
    for (const cause of CYCLE_CAUSES) {
      expect(cause.id.length).toBeGreaterThan(0);
      expect(cause.title.length).toBeGreaterThan(0);
      expect(cause.detail.length).toBeGreaterThan(0);
      expect(["cosmic", "climate", "society", "war", "plague", "collapse"]).toContain(cause.category);
      expect(ids.has(cause.id)).toBe(false);
      ids.add(cause.id);
    }
    expect(CYCLE_CAUSES.length).toBeGreaterThanOrEqual(10);
  });

  it("编年史短句格式为「毁于「XX」」", () => {
    expect(formatCycleEndReason(CYCLE_CAUSES[0])).toBe("毁于「" + CYCLE_CAUSES[0].title + "」");
  });

  it("原因分类映射到强调色令牌", () => {
    expect(causeAccentVar("cosmic")).toBe("--ef-yellow");
    expect(causeAccentVar("society")).toBe("--ef-yellow");
    expect(causeAccentVar("climate")).toBe("--ef-data");
    expect(causeAccentVar("war")).toBe("--ef-danger");
    expect(causeAccentVar("collapse")).toBe("--ef-danger");
    expect(causeAccentVar("plague")).toBe("--ef-plague");
    expect(causeAccentVar(undefined)).toBe("--ef-yellow");
  });
});
