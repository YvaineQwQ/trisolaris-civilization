/**
 * v1.9.2 难度平衡总开关。
 *
 * 目标（产品口径）：
 *  - 前中期只能建造数量有限的建筑、研究数量有限的科技；
 *  - 建筑与科技的单次投入更高、工期更长；
 *  - 施工 / 研究各最多同时 2 个；
 *  - 高时间流速不是免费的：超频会带来稳定度与效率惩罚；
 *  - 随机事件的收益与代价同时放大，选择更重要。
 *
 * 所有倍率集中在这里，定义表（建筑 / 科技 / 事件）在加载时套用，
 * 这样调参只需要改这一个文件，不用逐条改 48 座建筑和 100+ 项科技。
 */

/** 建筑新建成本倍率（含升级成本，保持升级/新建比例不变）。 */
export const BUILD_COST_SCALE = 1.75;
/** 建筑新建工期倍率（回合）。 */
export const BUILD_TIME_SCALE = 1.6;
/** 建筑升级工期倍率（回合）。 */
export const BUILD_UPGRADE_TIME_SCALE = 1.5;
/**
 * 建筑资源产出倍率（压低资源获取速率，前中期更难滚雪球）。
 * 作用范围：矿物 / 金属 / 能源 / 水。**食物不在此列**——食物是生存线，
 * 降到 0.9 以下时原始时代一开局就断粮，难度会变成「必死」而不是「受限」；
 * 「只能造有限建筑」的压力由成本 ×1.75、工期 ×1.6 与 2 个并发上限承担。
 */
export const BUILD_PRODUCTION_SCALE = 0.85;
/** 同时进行的建造 / 升级工程上限。 */
export const MAX_CONCURRENT_BUILDS = 2;

/** 科技研发成本倍率（科研点）。 */
export const TECH_COST_SCALE = 1.5;
/** 同时进行的研究项目上限。 */
export const MAX_CONCURRENT_RESEARCH = 2;

/** 随机 / 政治事件效果的统一放大倍率（增益与减益同时放大）。 */
export const EVENT_EFFECT_SCALE = 1.5;

export interface SpeedStress {
  /** 每回合稳定度惩罚（正数表示扣减）。 */
  stabilityPenalty: number;
  /** 科研速度乘数。 */
  researchMultiplier: number;
  /** 建造速度乘数。 */
  constructionMultiplier: number;
  /** 食物产出乘数。 */
  foodMultiplier: number;
  /** UI 文案；空串表示无惩罚。 */
  label: string;
}

const NO_STRESS: SpeedStress = {
  stabilityPenalty: 0,
  researchMultiplier: 1,
  constructionMultiplier: 1,
  foodMultiplier: 1,
  label: "",
};

/**
 * 时间流速超频惩罚：模拟跑得越快，文明越难精细调度。
 * 1x / 2x 无惩罚；4x 起逐档加重，32x 时稳定度与效率损失明显。
 */
export function speedStressFor(speedValue: number): SpeedStress {
  const v = Number.isFinite(speedValue) ? speedValue : 0;
  if (v <= 2) return NO_STRESS;
  if (v <= 4) {
    return {
      stabilityPenalty: 0.3,
      researchMultiplier: 0.96,
      constructionMultiplier: 0.96,
      foodMultiplier: 0.98,
      label: "4x 超频：稳定度 -0.3/回合 · 科研/建造 -4%",
    };
  }
  if (v <= 8) {
    return {
      stabilityPenalty: 0.6,
      researchMultiplier: 0.93,
      constructionMultiplier: 0.93,
      foodMultiplier: 0.96,
      label: "8x 超频：稳定度 -0.6/回合 · 科研/建造 -7% · 食物 -4%",
    };
  }
  if (v <= 16) {
    return {
      stabilityPenalty: 1.0,
      researchMultiplier: 0.9,
      constructionMultiplier: 0.9,
      foodMultiplier: 0.94,
      label: "16x 超频：稳定度 -1.0/回合 · 科研/建造 -10% · 食物 -6%",
    };
  }
  return {
    stabilityPenalty: 1.5,
    researchMultiplier: 0.86,
    constructionMultiplier: 0.86,
    foodMultiplier: 0.92,
    label: "32x 超频：稳定度 -1.5/回合 · 科研/建造 -14% · 食物 -8%",
  };
}
