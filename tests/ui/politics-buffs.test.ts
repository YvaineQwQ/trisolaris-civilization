// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildPoliticsModal } from "../../src/ui/modal-politics";
import type { GameShell } from "../../src/ui/types";
import { createGameState } from "../../src/game/state";
import { Game } from "../../src/game/game";
import { MemorySaveStorage, setSaveStorage } from "../../src/save/storage";

function makeGame(): Game {
  setSaveStorage(new MemorySaveStorage());
  const state = createGameState({ seed: "POL-BUFF", difficulty: "normal", mode: "normal" });
  state.politics!.buffs = [{
    id: "lost_craft",
    label: "工艺断代",
    tone: "loss",
    years: 30,
    yearsLeft: 21,
    effects: { research: 0.9 },
  }];
  return new Game(state, { onReturnToMenu: () => {}, autosaveIntervalSeconds: 0 });
}

function makeShell(game: Game): GameShell {
  return {
    view: () => game.view(),
    api: () => ({ actions: game.actions }),
    requestRefresh: () => undefined,
  } as unknown as GameShell;
}

describe("政治终端 · 长期政策", () => {
  it("把「拿未来换现在」的代价显示为可读条目", () => {
    const game = makeGame();
    const modal = buildPoliticsModal(makeShell(game), () => undefined);
    modal.update(game.view());
    const row = modal.el.querySelector(".tri-pol-buff");
    expect(row).toBeTruthy();
    expect(row!.textContent).toContain("工艺断代");
    expect(row!.textContent).toContain("科研 ×0.90");
    expect(row!.textContent).toContain("剩余 21.0 年");
    expect(modal.el.querySelector(".tri-pol-buffs.tri-hidden")).toBeNull();
  });

  it("没有长期政策时整块隐藏", () => {
    const game = makeGame();
    game.state.politics!.buffs = [];
    const modal = buildPoliticsModal(makeShell(game), () => undefined);
    modal.update(game.view());
    expect(modal.el.querySelector(".tri-pol-buffs")?.classList.contains("tri-hidden")).toBe(true);
  });
});
