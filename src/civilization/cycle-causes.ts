/**
 * 文明换代「毁灭原因」池。
 *
 * 每轮文明到期时按 seed 确定性抽取一条原因，写进 `CycleRecord`，
 * 用于结算演出（「第 N 轮文明 / 毁于「三日凌空」」）与编年史归档。
 *
 * 约束：
 *  - 纯数据 + 纯函数，不读全局状态；同 seed + 同轮次必得同一条；
 *  - 只做叙事，不改任何玩法数值；
 *  - 原因池与事件定义解耦：`illustration` 只是复用已有事件插图路径。
 */
import { Rng, hashString } from "../core/rng";

export type CycleCauseCategory = "cosmic" | "climate" | "society" | "war" | "plague" | "collapse";

export interface CycleCause {
  id: string;
  /** 碑文标题，例如「三日凌空」。 */
  title: string;
  category: CycleCauseCategory;
  /** 一行补充叙述。 */
  detail: string;
  /** 可选插图（public 下相对路径，复用事件图）。 */
  illustration?: string;
  /** 最低时代门槛（1–5）。 */
  minEra?: number;
  /** 抽取权重，默认 1。 */
  weight?: number;
}

/** 原因池：覆盖宇宙 / 气候 / 社会 / 战争 / 瘟疫 / 崩溃六类。 */
export const CYCLE_CAUSES: readonly CycleCause[] = [
  {
    id: "three_suns",
    title: "三日凌空",
    category: "cosmic",
    detail: "三个太阳同时悬在正午，地表在四十六分钟里被烤成玻璃。",
    illustration: "events/haz_solar_flare.jpg",
    minEra: 1,
  },
  {
    id: "double_sun",
    title: "双日灼烧",
    category: "cosmic",
    detail: "双日连续三百天不落，海洋被蒸干，只剩盐壳在风里发白。",
    illustration: "events/env_red_dawn.jpg",
    minEra: 1,
    weight: 1.2,
  },
  {
    id: "star_pass",
    title: "恒星近距离掠过",
    category: "cosmic",
    detail: "一颗恒星擦过母星轨道，潮汐力撕开了地壳，火山灰遮住了整片天空。",
    illustration: "events/haz_cold_wave.jpg",
    minEra: 2,
  },
  {
    id: "planet_ejected",
    title: "母星被抛离",
    category: "cosmic",
    detail: "引力弹弓把母星甩出星系，最后一代人再也没见过可辨认的星图。",
    illustration: "events/haz_solar_flare.jpg",
    minEra: 3,
    weight: 0.6,
  },
  {
    id: "long_night",
    title: "极寒长夜",
    category: "climate",
    detail: "太阳沉入长夜，气温在三个月内跌到零下八十度，河流从底部冻实。",
    illustration: "events/haz_cold_wave.jpg",
    minEra: 1,
    weight: 1.3,
  },
  {
    id: "endless_storm",
    title: "尘暴吞城",
    category: "climate",
    detail: "尘暴持续了十九年，最后一座城市被沙埋到只露出塔尖。",
    illustration: "events/env_dust_storm.jpg",
    minEra: 1,
  },
  {
    id: "ice_flood",
    title: "冰河倒灌",
    category: "climate",
    detail: "冰川融水冲垮了所有堤坝，平原重新变回海，档案随水位一起沉没。",
    illustration: "events/haz_flood.jpg",
    minEra: 2,
  },
  {
    id: "radiation_belt",
    title: "辐射带增强",
    category: "climate",
    detail: "恒星风撕开磁层，辐射带把大气一层层剥离，天空变成暗紫色。",
    illustration: "events/env_flux_surge.jpg",
    minEra: 2,
    weight: 0.8,
  },
  {
    id: "resource_dry",
    title: "资源枯竭",
    category: "society",
    detail: "最后一座矿脉枯竭，机器停转，人们开始拆自己的房子取暖。",
    illustration: "events/ind_scrap_windfall.jpg",
    minEra: 2,
    weight: 1.2,
  },
  {
    id: "famine",
    title: "连续饥荒",
    category: "society",
    detail: "第三年歉收之后，配给表上不再有下一行。",
    illustration: "events/soc_famine_rumor.jpg",
    minEra: 1,
    weight: 1.1,
  },
  {
    id: "stability_collapse",
    title: "稳定度崩溃",
    category: "collapse",
    detail: "恐慌比饥荒更快地蔓延，城市在一夜之间失去了秩序。",
    illustration: "events/pol_corruption_ring.jpg",
    minEra: 1,
    weight: 1.2,
  },
  {
    id: "civil_war",
    title: "内战",
    category: "war",
    detail: "六个部族为最后的水源开战，停火协议签在废墟上。",
    illustration: "events/pol_succession_quarrel.jpg",
    minEra: 2,
  },
  {
    id: "plague",
    title: "瘟疫",
    category: "plague",
    detail: "一种在乱纪元里变异的孢子穿过所有隔离带，城市安静得能听见风。",
    illustration: "events/haz_plague.jpg",
    minEra: 1,
    weight: 0.9,
  },
  {
    id: "cult_sacrifice",
    title: "教派献祭",
    category: "society",
    detail: "教派相信只要献出足够的身体，太阳就会回来；他们真的这么做了。",
    illustration: "events/soc_dehydrated_cult.jpg",
    minEra: 2,
    weight: 0.7,
  },
];

/** 把原因格式化成编年史用的短句。 */
export function formatCycleEndReason(cause: CycleCause): string {
  return "毁于「" + cause.title + "」";
}

/**
 * 原因分类 → 强调色令牌（CSS 变量名）。
 * UI 只读不判断，配色语义集中在 PALETTE_ACCENT.md。
 */
export function causeAccentVar(category: CycleCauseCategory | string | null | undefined): string {
  switch (category) {
    case "climate":
      return "--ef-data";
    case "war":
    case "collapse":
      return "--ef-danger";
    case "plague":
      return "--ef-plague";
    default:
      return "--ef-yellow";
  }
}

export interface DrawCycleCauseInput {
  seed: string;
  /** 轮次编号（用于派生随机数与回避上一轮）。 */
  index: number;
  /** 本轮结束时的时代（1–5）。 */
  era: number;
  /** 上一轮用过的原因 id，避免连续两轮同因。 */
  previousCauseId?: string | null;
}

/**
 * 确定性抽取：同 seed + 同轮次 + 同时代 + 同上一轮原因 → 同一条结果。
 * 若某时代可选原因不足，会退回到「不排除上一轮」的池子，保证永远有结果。
 */
export function drawCycleCause(input: DrawCycleCauseInput): CycleCause {
  const era = Number.isFinite(input.era) ? Math.max(1, Math.round(input.era)) : 1;
  const eligible = CYCLE_CAUSES.filter((cause) => (cause.minEra ?? 1) <= era);
  const pool = eligible.filter((cause) => cause.id !== input.previousCauseId);
  const usable = pool.length > 0 ? pool : eligible;
  if (usable.length === 0) return CYCLE_CAUSES[0];

  const rng = new Rng(hashString(String(input.seed) + "|cycle-cause|" + input.index));
  const weights = usable.map((cause) => (Number.isFinite(cause.weight) && (cause.weight ?? 0) > 0 ? cause.weight! : 1));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = rng.next() * total;
  for (let i = 0; i < usable.length; i += 1) {
    cursor -= weights[i];
    if (cursor <= 0) return usable[i];
  }
  return usable[usable.length - 1];
}
