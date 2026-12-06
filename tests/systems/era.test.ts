/**
 * Phase 3 恒纪元 / 乱纪元倍率：阈值与数值。
 * 阈值必须与主界面标签一致，否则会出现「标签说乱纪元、经济按恒纪元算」。
 */
import { describe, expect, it } from "vitest";
import {
  ERA_CHAOTIC_TEMP_HIGH,
  ERA_CHAOTIC_TEMP_LOW,
  eraMultipliers,
} from "../../src/environment/era";

describe("纪元倍率", () => {
  it("舒适温度按恒纪元计算：食物增产、稳定度小幅加成", () => {
    for (const temp of [-10, 0, 20, 40, 50]) {
      const fx = eraMultipliers(temp);
      expect(fx.kind).toBe("stable");
      expect(fx.food).toBeGreaterThan(1);
      expect(fx.energyDemand).toBe(1);
      expect(fx.stability).toBeLessThan(0);
      expect(fx.research).toBeGreaterThan(1);
      expect(fx.construction).toBeGreaterThan(1);
      expect(fx.observationNoise).toBeLessThan(1);
    }
  });

  it("极寒 / 极热按乱纪元计算：减产、能源需求上升、稳定度承压", () => {
    for (const temp of [-40, -16, 56, 90]) {
      const fx = eraMultipliers(temp);
      expect(fx.kind).toBe("chaotic");
      expect(fx.food).toBeLessThan(1);
      expect(fx.energyDemand).toBeGreaterThan(1);
      expect(fx.stability).toBeGreaterThan(0);
      expect(fx.research).toBeLessThan(1);
      expect(fx.construction).toBeLessThan(1);
      expect(fx.observationNoise).toBeGreaterThan(1);
    }
  });

  it("阈值边界归入恒纪元（严格小于 / 大于）", () => {
    expect(eraMultipliers(ERA_CHAOTIC_TEMP_LOW).kind).toBe("stable");
    expect(eraMultipliers(ERA_CHAOTIC_TEMP_HIGH).kind).toBe("stable");
  });

  it("非有限温度安全降级为恒纪元，倍率保持有限", () => {
    const fx = eraMultipliers(Number.NaN);
    expect(fx.kind).toBe("stable");
    expect(Number.isFinite(fx.food)).toBe(true);
    expect(Number.isFinite(fx.energyDemand)).toBe(true);
    expect(Number.isFinite(fx.stability)).toBe(true);
    expect(Number.isFinite(fx.research)).toBe(true);
    expect(Number.isFinite(fx.construction)).toBe(true);
  });
});
