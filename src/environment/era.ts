/**
 * Phase 3：恒纪元 / 乱纪元的玩法倍率。
 *
 * 主界面顶部的「恒纪元 / 乱纪元」标签一直只是显示；这里把它变成真正的玩法输入：
 *  - 乱纪元（极热/极寒）：食物减产、能源需求上升、稳定度承压；
 *  - 恒纪元：食物小幅增产、稳定度轻微加成。
 *
 * 阈值与 UI 标签共用，避免「标签说乱纪元、数值却按恒纪元算」。
 * 纯函数：只读温度，不写状态。
 */

/** 低于该温度视为乱纪元（与主界面标签一致）。 */
export const ERA_CHAOTIC_TEMP_LOW = -15;
/** 高于该温度视为乱纪元（与主界面标签一致）。 */
export const ERA_CHAOTIC_TEMP_HIGH = 55;

export interface EraMultipliers {
  kind: "stable" | "chaotic";
  /** 食物产出乘数。 */
  food: number;
  /** 能源需求乘数。 */
  energyDemand: number;
  /** 稳定度直接修正（正值 = 惩罚，负值 = 加成）。 */
  stability: number;
  /** 科研速度乘数。 */
  research: number;
  /** 建造速度乘数。 */
  construction: number;
  /** 观测噪声乘数（>1 表示更难看清）。 */
  observationNoise: number;
}

export function eraMultipliers(tempC: number): EraMultipliers {
  const chaotic =
    Number.isFinite(tempC) && (tempC < ERA_CHAOTIC_TEMP_LOW || tempC > ERA_CHAOTIC_TEMP_HIGH);
  return chaotic
    ? {
        kind: "chaotic", food: 0.72, energyDemand: 1.18, stability: 0.6, research: 0.85,
        construction: 0.9, observationNoise: 1.25,
      }
    : {
        kind: "stable", food: 1.1, energyDemand: 1, stability: -0.2, research: 1.12,
        construction: 1.05, observationNoise: 0.92,
      };
}
