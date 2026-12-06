/** Modal host: one dialog at a time, built fresh on open, patched while open. */
import type { ViewModel } from "../game/viewTypes";
import type { GameShell, ModalBuilder, ModalInstance, ModalKind } from "./types";
import { clear, el, on } from "./dom";
import { icon } from "./icons";
import { buildBuildModal } from "./modal-build";
import { buildResearchModal } from "./modal-research";
import { buildObservatoryModal } from "./modal-observatory";
import { buildMapModal } from "./modal-map";
import { buildLogModal } from "./modal-log";
import { buildSavesModal } from "./modal-saves";
import { buildSettingsModal } from "./modal-settings";
import { buildHelpModal } from "./modal-help";
import { buildPoliticsModal } from "./modal-politics";
import { buildEventModal } from "./modal-event";
import { buildEventResultModal } from "./modal-event-result";

const TITLES: Record<ModalKind, { title: string; icon: string; hint: string }> = {
  build: { title: "建造终端", icon: "build", hint: "资源与工业产能将立即扣除" },
  research: { title: "科技树", icon: "research", hint: "科研点按回合累积" },
  observatory: { title: "天文台", icon: "telescope", hint: "观测能力决定你能看见什么" },
  map: { title: "星系地图", icon: "map", hint: "X-Z 投影 · 高度 Y 单独标注" },
  log: { title: "事件日志", icon: "log", hint: "按分类筛选记录" },
  saves: { title: "存档终端", icon: "save", hint: "存档保存在浏览器本地" },
  settings: { title: "设置", icon: "settings", hint: "显示选项立即生效" },
  help: { title: "帮助与科学假设", icon: "help", hint: "操作说明 · 模型边界" },
  politics: { title: "政治终端", icon: "system", hint: "六部门 · 派系 · 关系网 · 政治资本" },
  event: { title: "纪元事件档案", icon: "book", hint: "抉择会写入文明史，并影响后续事件概率" },
  eventResult: { title: "事件结算报告", icon: "book", hint: "30 秒延迟结算 · 实际收益与减益" },
};

const BUILDERS: Record<ModalKind, ModalBuilder> = {
  build: buildBuildModal,
  research: buildResearchModal,
  observatory: buildObservatoryModal,
  map: buildMapModal,
  log: buildLogModal,
  saves: buildSavesModal,
  settings: buildSettingsModal,
  help: buildHelpModal,
  politics: buildPoliticsModal,
  event: buildEventModal,
  eventResult: buildEventResultModal,
};

export interface ModalsHandle {
  el: HTMLElement;
  open(kind: ModalKind): void;
  close(): void;
  active(): ModalKind | null;
  update(view: ViewModel): void;
  destroy(): void;
}

export function createModals(shell: GameShell): ModalsHandle {
  const layer = el("div", { cls: "tri-modal-layer tri-hidden" });
  const backdrop = el("div", { cls: "tri-modal-backdrop" });
  const dialog = el("div", { cls: "tri-modal", attrs: { role: "dialog", "aria-modal": "true" } });
  layer.append(backdrop, dialog);

  let current: { kind: ModalKind; instance: ModalInstance } | null = null;
  let closing = false;
  let closeTimer: number | null = null;
  /** 关闭动画期间用户点了另一个页面：等 teardown 完成后直接切过去，避免“没反应”。 */
  let pending: ModalKind | null = null;
  const offBackdrop = on(backdrop, "click", () => close());

  function teardown(): void {
    const instance = current?.instance ?? null;
    current = null;
    closing = false;
    shell.state.modal = null;
    layer.classList.add("tri-hidden");
    layer.classList.remove("is-closing", "is-entering");
    if (instance) {
      try {
        instance.onClose?.();
      } catch (error) {
        console.warn("[trisolaris] modal onClose failed", error);
      }
      try {
        instance.destroy();
      } catch (error) {
        console.warn("[trisolaris] modal destroy failed", error);
      }
    }
    clear(dialog);
    /* 关闭任何模态后立即刷新一次视图，避免 onClose 已修改状态但 UI 仍显示旧画面。 */
    shell.requestRefresh();
  }

  function open(kind: ModalKind): void {
    if (closing) {
      /* 点的是正在关闭的同一页 = 取消切换；否则排队，动画结束后切过去。 */
      pending = current?.kind === kind ? null : kind;
      return;
    }
    if (current && current.kind === kind) {
      close();
      return;
    }
    if (closeTimer) {
      window.clearTimeout(closeTimer);
      closeTimer = null;
    }
    pending = null;
    if (current) teardown();
    shell.state.modal = kind;
    const meta = TITLES[kind];
    clear(dialog);
    dialog.className = "tri-modal tri-modal-" + kind;
    const head = el("header", { cls: "tri-modal-head" });
    const titleWrap = el("div", { cls: "tri-modal-title" });
    const iconWrap = el("span", { cls: "tri-modal-icon" });
    iconWrap.appendChild(icon(meta.icon, 18));
    titleWrap.appendChild(iconWrap);
    const titleText = el("div", { cls: "tri-modal-title-text" });
    titleText.appendChild(el("h2", { text: meta.title }));
    titleText.appendChild(el("span", { cls: "tri-kicker", text: meta.hint }));
    titleWrap.appendChild(titleText);
    head.appendChild(titleWrap);
    const closeBtn = el("button", { cls: "tri-btn tri-btn-icon tri-modal-close", attrs: { type: "button", title: "关闭（Esc）" } });
    closeBtn.appendChild(icon("close", 17));
    closeBtn.addEventListener("click", () => close());
    head.appendChild(closeBtn);

    const body = el("div", { cls: "tri-modal-content" });
    let instance: ModalInstance;
    try {
      instance = BUILDERS[kind](shell, () => close());
    } catch (error) {
      console.error("[trisolaris] modal build failed", error);
      instance = {
        el: el("div", { cls: "tri-empty", text: "面板构建失败：" + messageOf(error) }),
        update: () => undefined,
        destroy: () => undefined,
      };
    }
    body.appendChild(instance.el);
    const foot = el("footer", { cls: "tri-modal-foot" });
    foot.appendChild(icon("info", 13));
    foot.appendChild(el("span", { text: "Esc 关闭 · 所有操作直接作用于模拟状态" }));
    /* 档案页眉：让所有子页面共享同一套“理事会档案”抬头。事件类页面自带装帧，不插入。 */
    if (kind !== "event" && kind !== "eventResult") {
      dialog.append(head, dossierBar(kind, meta.title), body, foot);
    } else {
      dialog.append(head, body, foot);
    }
    layer.classList.remove("tri-hidden");
    layer.classList.remove("is-closing", "is-entering");
    void layer.offsetWidth;
    layer.classList.add("is-entering");
    window.setTimeout(() => layer.classList.remove("is-entering"), 360);
    current = { kind, instance };
    const focusTarget = dialog.querySelector<HTMLButtonElement>("button:not([disabled])");
    focusTarget?.focus();
  }

  function close(): void {
    if (!current) {
      shell.state.modal = null;
      return;
    }
    if (closing) {
      pending = null;
      return;
    }
    closing = true;
    shell.state.modal = null;
    layer.classList.remove("is-entering");
    layer.classList.add("is-closing");
    closeTimer = window.setTimeout(() => {
      closeTimer = null;
      teardown();
      const next = pending;
      pending = null;
      if (next) open(next);
    }, 190);
  }

  return {
    el: layer,
    open,
    close,
    active: () => current?.kind ?? null,
    update(view) {
      if (!current) return;
      try {
        current.instance.update(view);
      } catch (error) {
        console.warn("[trisolaris] modal update failed", error);
      }
    },
    destroy() {
      offBackdrop();
      pending = null;
      if (closeTimer) {
        window.clearTimeout(closeTimer);
        closeTimer = null;
      }
      teardown();
      layer.remove();
    },
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** 子页面统一档案抬头（编号由 ModalKind 在 TITLES 中的次序导出，保持稳定）。 */
function dossierBar(kind: ModalKind, title: string): HTMLElement {
  const bar = el("div", { cls: "tri-modal-dossier", attrs: { "aria-hidden": "true" } });
  const order = Object.keys(TITLES).indexOf(kind);
  const serial = "TRS-EC-" + String(1000 + (order + 1) * 7).padStart(4, "0");
  bar.append(
    el("span", { text: "DOSSIER · 档案" }),
    el("span", { text: title }),
    el("span", { text: serial }),
    el("span", { text: "已解密 / DECLASSIFIED" }),
  );
  return bar;
}
