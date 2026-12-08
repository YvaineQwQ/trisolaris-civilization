import { describe, expect, it } from "vitest";
import { EVENT_DEFS, EVENT_EFFECT_CAPS } from "../../src/events/definitions";
import { politicsEventsForEra, pickPoliticsEvent } from "../../src/events/politics-events";
import { EVENT_EFFECT_SCALE } from "../../src/core/balance";
import { BASE_RESOURCE_CAPACITY } from "../../src/civilization/resources";

describe("事件增益/减益文本与数值一致性", () => {
  it("声明“没有人饿死”的选项不能同时减少食物", () => {
    for (const def of EVENT_DEFS) {
      for (const choice of def.choices ?? []) {
        const text = (choice.outcome ?? "") + " " + (choice.description ?? "");
        if (/没有人饿死|无人饿死/.test(text)) {
          expect(choice.effects?.resources?.food ?? 0, def.id + "/" + choice.id).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("声明“粮仓堆到顶/当年丰收”的即时选项不能给出净食物损失", () => {
    for (const def of EVENT_DEFS) {
      for (const choice of def.choices ?? []) {
        const text = (choice.outcome ?? "") + " " + (choice.description ?? "");
        if (/粮仓堆到顶|当年丰收|立即丰收/.test(text)) {
          expect(choice.effects?.resources?.food ?? 0, def.id + "/" + choice.id).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("休养生息不再以食物为代价，保留稳定度与人口收益", () => {
    const def = EVENT_DEFS.find((item) => item.id === "env_quiet_spring");
    const rest = def?.choices.find((item) => item.id === "rest");
    expect(rest).toBeTruthy();
    expect(rest!.effects.resources?.food ?? 0).toBe(0);
    expect(rest!.effects.stability).toBeGreaterThan(0);
  });
});

describe("政治事件按时代分层（v1.9.2）", () => {
  it("原始时代不会出现内阁 / 审计 / 法案一类事件", () => {
    const era1 = politicsEventsForEra(1);
    expect(era1.length).toBeGreaterThanOrEqual(4);
    for (const def of era1) expect(def.eraMin, def.id).toBeLessThanOrEqual(1);
    const ids = new Set(era1.map((def) => def.id));
    expect(ids.has("pol_cabinet_shuffle"), "原始时代不应有内阁改组").toBe(false);
    expect(ids.has("pol_cabinet_crisis"), "原始时代不应有内阁危机").toBe(false);
    expect(ids.has("pol_corruption_probe"), "原始时代不应有贪腐审计").toBe(false);
  });

  it("每个时代都有可抽的事件，且抽签结果永远落在当前时代区间内", () => {
    for (let era = 1; era <= 6; era += 1) {
      expect(politicsEventsForEra(era).length, "E" + era + " 无政治事件").toBeGreaterThanOrEqual(2);
      for (let ordinal = 0; ordinal < 40; ordinal += 1) {
        const def = pickPoliticsEvent("ERA-GATE", ordinal, era);
        expect(def.eraMin, def.id + " 落后于 E" + era).toBeLessThanOrEqual(era);
        expect(def.eraMax, def.id + " 超前于 E" + era).toBeGreaterThanOrEqual(era);
      }
    }
  });

  it("抽签避让上一条事件，同一池内不会连续重复", () => {
    const first = pickPoliticsEvent("ERA-GATE", 7, 3);
    expect(pickPoliticsEvent("ERA-GATE", 8, 3, first.id).id).not.toBe(first.id);
  });
});

describe("事件效果放大（v1.9.2）", () => {
  it("收益与代价同时放大 EVENT_EFFECT_SCALE，且不越过硬上限", () => {
    expect(EVENT_EFFECT_SCALE).toBeGreaterThan(1);
    const def = EVENT_DEFS.find((item) => item.id === "env_red_dawn")!;
    const shelter = def.choices.find((item) => item.id === "shelter")!;
    const food = shelter.effects.resources?.food ?? 0;
    /* 原声明为 -150，放大后才应达到这个量级。 */
    expect(food).toBeLessThan(0);
    expect(Math.abs(food)).toBeGreaterThan(150);
    expect(Math.abs(food)).toBeLessThanOrEqual(BASE_RESOURCE_CAPACITY.food * EVENT_EFFECT_CAPS.resourcePct);
  });

  it("所有事件效果都落在声明上限内（放大后仍可落地）", () => {
    for (const def of EVENT_DEFS) {
      for (const choice of def.choices) {
        const effects = choice.effects;
        if (effects.stability != null) {
          expect(Math.abs(effects.stability), def.id).toBeLessThanOrEqual(EVENT_EFFECT_CAPS.stability);
        }
        if (effects.populationPct != null) {
          expect(Math.abs(effects.populationPct), def.id).toBeLessThanOrEqual(EVENT_EFFECT_CAPS.populationPct);
        }
        if (effects.capital != null) {
          expect(Math.abs(effects.capital), def.id).toBeLessThanOrEqual(EVENT_EFFECT_CAPS.capital);
        }
        if (effects.hazardStress != null) {
          expect(Math.abs(effects.hazardStress), def.id).toBeLessThanOrEqual(EVENT_EFFECT_CAPS.hazardStress);
        }
      }
    }
  });
});
