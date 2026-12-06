/** Observatory modal: level ladder, capabilities and upgrade requirements. */
import { OBSERVATORY_LEVELS } from "../core/constants";
import type {
  ObservationTaskView,
  ObservatoryView,
  SceneRenderer,
  SceneRenderer3D,
  ViewModel,
} from "../game/viewTypes";
import type { GameShell, ModalInstance } from "./types";
import { append, clear, delegate, el, on, setText } from "./dom";
import { createRenderer } from "../render/index";
import { eraMultipliers } from "../environment/era";
import { icon } from "./icons";
import { meterBar } from "./charts";
import { int, num, pct, years } from "./format";
import { chip, divider, emptyBox, kv, resourceIconName, section } from "./widgets";
import { eraInfo, eraTag } from "./era-ui";
import { ART, setArtBackground } from "./art";

export function buildObservatoryModal(shell: GameShell, _close: () => void): ModalInstance {
  const root = el("div", { cls: "tri-observatory" });

  const artBox = el("div", { cls: "tri-obs-art" });
  artBox.style.backgroundPosition = "center 72%";
  const artShade = el("div", { cls: "tri-obs-art-shade", attrs: { "aria-hidden": "true" } });
  const observatoryArtLabel = el("div", { cls: "tri-obs-art-label", text: "观测站 Lv.0" });
  append(artBox, artShade, observatoryArtLabel);
  root.appendChild(artBox);
  setArtBackground(artBox, ART.observatory(0));

  /* ---------------- 星图：游戏内的 2D / 3D 实时观测 ---------------- */
  /* tri-star-section 是灰度的豁免边界：其余版块保持 v3 黑白档案，星图保留恒星本色。 */
  const starSection = section("星图", { cls: "tri-star-section", icon: "orbit", hint: "已观测数据 · 可交互" });
  const starBar = el("div", { cls: "tri-obs-starmap-bar", attrs: { role: "group", "aria-label": "星图视图" } });
  const mode2dBtn = el("button", {
    cls: "tri-obs-starmap-mode is-on",
    text: "2D · 黄道投影",
    attrs: { type: "button", "data-starmode": "2d", "aria-pressed": "true" },
  });
  const mode3dBtn = el("button", {
    cls: "tri-obs-starmap-mode",
    text: "3D · 空间结构",
    attrs: { type: "button", "data-starmode": "3d", "aria-pressed": "false" },
  });
  const zoomOutBtn = el("button", { cls: "tri-obs-starmap-tool", text: "缩小", attrs: { type: "button" } });
  const zoomInBtn = el("button", { cls: "tri-obs-starmap-tool", text: "放大", attrs: { type: "button" } });
  const resetBtn = el("button", { cls: "tri-obs-starmap-tool", text: "复位", attrs: { type: "button" } });
  const fullBtn = el("button", { cls: "tri-obs-starmap-tool", text: "全屏", attrs: { type: "button", "aria-pressed": "false" } });
  append(starBar, mode2dBtn, mode3dBtn, zoomOutBtn, zoomInBtn, resetBtn, fullBtn);
  const starStage = el("div", { cls: "tri-obs-starmap" });
  const starCanvas = el("canvas", {
    cls: "tri-obs-starmap-canvas",
    attrs: { "aria-label": "2D 星系观测图：单击天体聚焦近景，可拖动平移、滚轮缩放" },
  }) as HTMLCanvasElement;
  const star3dHost = el("div", { cls: "tri-obs-starmap-3d tri-hidden" });
  append(starStage, starCanvas, star3dHost);
  const starNote = el("p", {
    cls: "tri-hint tri-obs-starmap-note",
    text: "单击天体放大到近景 · 拖动平移 · 滚轮缩放。星图只呈现已观测的数据；乱纪元中噪声更大。",
  });
  const starNoise = el("p", { cls: "tri-hint tri-obs-noise", text: "" });
  append(starSection.body, starBar, starNoise, starStage, starNote);
  root.appendChild(starSection.el);

  let starMode: "2d" | "3d" = "2d";
  let renderer2d: SceneRenderer | null = null;
  let renderer3d: SceneRenderer3D | null = null;
  let starRaf = 0;
  let starLastAt = 0;
  let starLoad3d: Promise<void> | null = null;
  let starDisposed = false;

  function ensure2d(): SceneRenderer {
    if (!renderer2d) {
      renderer2d = createRenderer({
        canvas: starCanvas,
        seed: shell.view()?.meta.seed ?? "trisolaris",
        /* 单击天体：写回游戏选中并直接推近到近景（空白处点击 = 取消并复位）。 */
        onPick: (id) => {
          shell.api()?.actions.select(id);
          renderer2d?.focusSelection(id);
        },
      });
      renderer2d.resize();
      /* 构建时弹窗还没挂进 DOM，clientWidth 为 0；挂载后下一帧再量一次，
         避免画布以 300×150 的后备尺寸被 CSS 拉伸。 */
      window.requestAnimationFrame(() => {
        if (!starDisposed) renderer2d?.resize();
      });
    }
    return renderer2d;
  }

  function starTick(now: number): void {
    if (starDisposed) return;
    const dt = starLastAt > 0 ? Math.min(0.1, (now - starLastAt) / 1000) : 0.016;
    starLastAt = now;
    const api = shell.api();
    if (api) {
      try {
        if (starMode === "2d") ensure2d().frame(api.scene(), dt);
        else renderer3d?.frame(api.scene3d(), dt);
      } catch (error) {
        console.warn("[trisolaris] 星图绘制失败", error);
      }
    }
    starRaf = window.requestAnimationFrame(starTick);
  }

  function load3d(): void {
    if (renderer3d || starLoad3d) return;
    setText(starNote, "正在加载 3D 星图…");
    starLoad3d = import("../render3d/index")
      .then((module) => {
        if (starDisposed) return;
        renderer3d = module.createRenderer3D({
          container: star3dHost,
          seed: shell.view()?.meta.seed ?? "trisolaris",
          /* 3D 渲染器点击天体时自带 0.85s 近景补间，这里只负责同步游戏选中。 */
          onPick: (id) => shell.api()?.actions.select(id),
        });
        renderer3d.resize();
        setText(starNote, "3D 星图：单击天体进入近景 · 拖动旋转 · 滚轮缩放 · Esc/复位返回全景。");

        /* 3D 稳定性：上下文丢失 / 画布为空时自动回退 2D，避免黑屏。 */
        const canvas3d = star3dHost.querySelector("canvas") as HTMLCanvasElement | null;
        canvas3d?.addEventListener("webglcontextlost", (ev) => {
          ev.preventDefault();
          console.warn("[trisolaris] 3D 星图 WebGL 上下文丢失，回退 2D");
          setStarMode("2d");
          setText(starNote, "3D 星图上下文丢失，已回退到 2D 投影。");
        });
        window.setTimeout(() => {
          if (starDisposed || starMode !== "3d") return;
          const c = star3dHost.querySelector("canvas") as HTMLCanvasElement | null;
          const hasGl = c ? Boolean(c.getContext("webgl2") || c.getContext("webgl")) : false;
          if (!c || c.width === 0 || c.height === 0 || !hasGl) {
            console.warn("[trisolaris] 3D 星图画布不可用，回退 2D");
            setStarMode("2d");
            setText(starNote, "3D 星图不可用（WebGL 初始化失败或画布为空），已回退到 2D 投影。");
          }
        }, 2000);
      })
      .catch((error) => {
        console.warn("[trisolaris] 3D 星图加载失败", error);
        starLoad3d = null;
        setStarMode("2d");
        setText(starNote, "3D 星图不可用（WebGL 初始化失败），已回退到 2D 投影。");
      });
  }

  function setStarMode(mode: "2d" | "3d"): void {
    starMode = mode;
    const is3d = mode === "3d";
    starCanvas.classList.toggle("tri-hidden", is3d);
    star3dHost.classList.toggle("tri-hidden", !is3d);
    mode2dBtn.classList.toggle("is-on", !is3d);
    mode3dBtn.classList.toggle("is-on", is3d);
    mode2dBtn.setAttribute("aria-pressed", String(!is3d));
    mode3dBtn.setAttribute("aria-pressed", String(is3d));
    if (is3d) {
      load3d();
      window.requestAnimationFrame(() => renderer3d?.resize());
    } else {
      ensure2d();
      window.requestAnimationFrame(() => renderer2d?.resize());
    }
    if (!starRaf) {
      starLastAt = 0;
      starRaf = window.requestAnimationFrame(starTick);
    }
  }

  on(mode2dBtn, "click", () => setStarMode("2d"));
  on(mode3dBtn, "click", () => setStarMode("3d"));

  /* 全屏：优先用 Fullscreen API，不支持时退化为铺满视口的 CSS 模式。 */
  const stageEl = starStage as HTMLElement & { requestFullscreen?: () => Promise<void> };
  const syncFullscreenUi = (): void => {
    const on = document.fullscreenElement === starStage || starStage.classList.contains("is-fullscreen");
    fullBtn.classList.toggle("is-on", on);
    fullBtn.setAttribute("aria-pressed", on ? "true" : "false");
    setText(fullBtn, on ? "退出全屏" : "全屏");
    window.requestAnimationFrame(() => {
      renderer2d?.resize();
      renderer3d?.resize();
    });
  };
  on(fullBtn, "click", () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (starStage.classList.contains("is-fullscreen")) {
      starStage.classList.remove("is-fullscreen");
      syncFullscreenUi();
      return;
    }
    if (typeof stageEl.requestFullscreen === "function") {
      void stageEl.requestFullscreen().catch(() => {
        starStage.classList.add("is-fullscreen");
        syncFullscreenUi();
      });
    } else {
      starStage.classList.add("is-fullscreen");
      syncFullscreenUi();
    }
  });
  document.addEventListener("fullscreenchange", syncFullscreenUi);
  on(document, "keydown", (event) => {
    const key = (event as KeyboardEvent).key;
    if (key === "Escape" && starStage.classList.contains("is-fullscreen")) {
      starStage.classList.remove("is-fullscreen");
      syncFullscreenUi();
    }
  });
  on(zoomInBtn, "click", () => {
    if (starMode !== "2d") return;
    ensure2d().zoomBy(1.25);
  });
  on(zoomOutBtn, "click", () => {
    if (starMode !== "2d") return;
    ensure2d().zoomBy(0.8);
  });
  on(resetBtn, "click", () => {
    if (starMode === "3d") renderer3d?.resetView();
    else ensure2d().resetView();
  });
  starRaf = window.requestAnimationFrame(starTick);

  const ladderSection = section("观测站等级", { icon: "telescope", hint: "同心刻度 · 由内向外" });
  const ladderWrap = el("div", { cls: "tri-obs-ladder-wrap" });
  const ladderRings = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  ladderRings.setAttribute("viewBox", "0 0 600 120");
  ladderRings.setAttribute("class", "tri-obs-rings");
  ladderRings.setAttribute("aria-hidden", "true");
  for (let i = 1; i <= 6; i += 1) {
    const ring = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
    ring.setAttribute("cx", "300");
    ring.setAttribute("cy", "120");
    ring.setAttribute("rx", String(i * 92));
    ring.setAttribute("ry", String(i * 30));
    ring.setAttribute("class", "tri-obs-ring");
    ladderRings.appendChild(ring);
  }
  const ladder = el("div", { cls: "tri-obs-ladder" });
  append(ladderWrap, ladderRings, ladder);
  ladderSection.body.appendChild(ladderWrap);
  root.appendChild(ladderSection.el);

  const currentSection = section("当前设施", { icon: "eye" });
  const currentHead = el("div", { cls: "tri-obs-modal-head" });
  const currentLevel = el("span", { cls: "tri-obs-modal-level", text: "Lv.0" });
  const currentName = el("span", { cls: "tri-obs-modal-name", text: "—" });
  const currentData = el("span", { cls: "tri-badge", text: "—" });
  const currentEraTag = eraTag(1, "tri-obs-era-tag");
  append(currentHead, currentLevel, currentName, currentData, currentEraTag);
  const currentDesc = el("p", { cls: "tri-hint", text: "—" });
  const capsRow = el("div", { cls: "tri-chip-row" });
  const statsGrid = el("div", { cls: "tri-kv-grid" });
  const equipRow = kv("观测设备", "—");
  const efficiencyRow = kv("观测效率", "—");
  const dataRow = kv("累计数据点", "—");
  append(statsGrid, equipRow.el, efficiencyRow.el, dataRow.el);
  append(currentSection.body, currentHead, currentDesc, capsRow, statsGrid);
  root.appendChild(currentSection.el);

  const upgradeSection = section("升级", { icon: "bolt" });
  const upgradeGrid = el("div", { cls: "tri-obs-upgrade" });
  const upgradeTitle = el("div", { cls: "tri-obs-upgrade-title", text: "—" });
  const upgradeDesc = el("p", { cls: "tri-hint", text: "—" });
  const upgradeCaps = el("div", { cls: "tri-chip-row" });
  const upgradeCosts = el("div", { cls: "tri-cost-list" });
  const upgradeScience = el("div", { cls: "tri-obs-science", text: "—" });
  const upgradeEra = el("div", { cls: "tri-obs-era", text: "" });
  const upgradeReq = el("div", { cls: "tri-obs-req", text: "" });
  const upgradeBtn = el("button", { cls: "tri-btn tri-btn-primary", attrs: { type: "button", "data-action": "upgrade-observatory" } });
  upgradeBtn.appendChild(icon("bolt", 15));
  upgradeBtn.appendChild(el("span", { cls: "tri-btn-label", text: "升级观测站" }));
  append(upgradeGrid, upgradeTitle, upgradeDesc, upgradeEra, upgradeCaps, upgradeCosts, upgradeScience, upgradeReq, upgradeBtn);
  upgradeSection.body.appendChild(upgradeGrid);
  root.appendChild(upgradeSection.el);

  const taskSection = section("观测任务", { icon: "target" });
  const taskBox = el("div", { cls: "tri-obs-modal-task" });
  const taskHead = el("div", { cls: "tri-obs-modal-task-head" });
  const taskKind = el("span", { cls: "tri-obs-modal-task-kind", text: "—" });
  const taskTarget = el("span", { cls: "tri-badge", text: "—" });
  append(taskHead, taskKind, taskTarget);
  const taskMeter = meterBar("accent");
  taskMeter.el.classList.add("tri-obs-modal-meter");
  const taskMeta = el("div", { cls: "tri-section-meta", text: "—" });
  const taskSummary = el("p", { cls: "tri-hint", text: "" });
  const cancelBtn = el("button", { cls: "tri-btn tri-btn-danger tri-btn-sm", attrs: { type: "button", "data-action": "cancel-observation" } });
  cancelBtn.appendChild(icon("close", 14));
  cancelBtn.appendChild(el("span", { cls: "tri-btn-label", text: "中止观测" }));
  const gotoBtn = el("button", { cls: "tri-btn tri-btn-ghost tri-btn-sm", attrs: { type: "button", "data-action": "goto-observation" } });
  gotoBtn.appendChild(icon("chevronRight", 14));
  gotoBtn.appendChild(el("span", { cls: "tri-btn-label", text: "前往观测页" }));
  append(taskBox, taskHead, taskMeter.el, taskMeta, taskSummary);
  const taskEmpty = emptyBox("当前没有进行中的观测任务 · 在右侧「观测」页发起");
  const taskActions = el("div", { cls: "tri-obs-modal-actions" });
  append(taskActions, cancelBtn, gotoBtn);
  append(taskSection.body, taskBox, taskEmpty, taskActions);

  /* 可选观测任务列表：直接在这里发起，不必再回右侧「观测」页。 */
  const optionList = el("div", { cls: "tri-obs-modal-options" });
  taskSection.body.appendChild(optionList);
  let optionSignature = "";
  function renderTaskOptions(view: ViewModel): void {
    const options = view.observation.taskOptions ?? [];
    const active = Boolean(view.observation.activeTask);
    const signature = options
      .map((o) => [o.kind, o.enabled ? 1 : 0, o.reason ?? "", o.costLabel ?? "", active ? 1 : 0].join("|"))
      .join("~");
    if (signature === optionSignature) return;
    optionSignature = signature;
    clear(optionList);
    for (const option of options) {
      const row = el("div", { cls: "tri-obs-modal-option", attrs: { "data-kind": option.kind } });
      const head = el("div", { cls: "tri-obs-modal-option-head" });
      head.appendChild(el("b", { text: option.label }));
      head.appendChild(el("span", {
        cls: "tri-obs-modal-option-meta",
        text: (option.costLabel ?? ("能耗 " + option.energyCost)) + " · " + option.turnsRequired + " 回合",
      }));
      row.appendChild(head);
      row.appendChild(el("p", { cls: "tri-hint", text: option.description }));
      let select: HTMLSelectElement | null = null;
      if (option.targetMode === "star") {
        const wrap = el("label", { cls: "tri-obs-modal-option-target" });
        wrap.appendChild(el("span", { text: "目标恒星" }));
        select = el("select", { cls: "tri-select" }) as HTMLSelectElement;
        const stars = view.observation.stars.length > 0
          ? view.observation.stars.map((star) => ({ id: star.id, name: star.name }))
          : [{ id: "A" as const, name: "赤曜" }, { id: "B" as const, name: "青曜" }, { id: "C" as const, name: "幽曜" }];
        for (const star of stars) {
          select.appendChild(el("option", { text: star.name + " (" + star.id + ")", attrs: { value: star.id } }));
        }
        wrap.appendChild(select);
        row.appendChild(wrap);
      }
      const startBtn = el("button", {
        cls: "tri-btn tri-btn-primary tri-btn-sm",
        attrs: { type: "button" },
        text: active ? "已有任务进行中" : "开始观测",
      });
      startBtn.disabled = !option.enabled || active;
      startBtn.title = option.enabled ? "发起 " + option.label : option.reason ?? "条件不足";
      on(startBtn, "click", () => {
        const api = shell.api();
        if (!api) return;
        const target = option.targetMode === "star"
          ? (select?.value ?? "A")
          : option.targetMode === "planet" ? "planet" : "all";
        api.actions.startObservation(option.kind, target as never);
        shell.requestRefresh();
      });
      const foot = el("div", { cls: "tri-obs-modal-actions" });
      foot.appendChild(startBtn);
      if (!option.enabled && option.reason) foot.appendChild(el("span", { cls: "tri-hint", text: option.reason }));
      row.appendChild(foot);
      optionList.appendChild(row);
    }
  }

  root.appendChild(taskSection.el);

  const modelSection = section("科学产出", { icon: "book" });
  const modelGrid = el("div", { cls: "tri-kv-grid" });
  const modelState = kv("轨道模型", "—");
  const modelHorizon = kv("预测年限", "—");
  const discoveryRow = kv("科学发现", "—");
  append(modelGrid, modelState.el, modelHorizon.el, discoveryRow.el);
  modelSection.body.appendChild(modelGrid);
  root.appendChild(modelSection.el);

  delegate(root, "[data-action='upgrade-observatory']", "click", () => {
    shell.api()?.actions.upgradeObservatory();
    shell.requestRefresh();
  });
  delegate(root, "[data-action='cancel-observation']", "click", () => {
    shell.api()?.actions.cancelObservation();
    shell.requestRefresh();
  });
  delegate(root, "[data-action='goto-observation']", "click", () => {
    shell.setRightTab("observation");
    shell.closeModal();
  });

  let levelsRendered = false;
  let view: ViewModel | null = shell.view();
  if (view) update(view);

  function update(next: ViewModel): void {
    view = next;
    /* 把游戏层实际使用的观测噪声倍率展示出来，玩家能判断现在该不该观测。 */
    const eraFx = eraMultipliers(next.environment.tempC);
    setText(
      starNoise,
      (eraFx.kind === "chaotic" ? "乱纪元" : "恒纪元") + " · 观测噪声 ×" + eraFx.observationNoise.toFixed(2)
        + "（越低越清晰）",
    );
    const observatory = next.observatory;
    setArtBackground(artBox, ART.observatory(observatory.level));
    setText(observatoryArtLabel, "观测站 " + observatory.name + " · Lv." + observatory.level);
    if (!levelsRendered) {
      levelsRendered = true;
      renderLadder(observatory);
    }
    for (const cell of ladder.querySelectorAll<HTMLElement>(".tri-obs-step")) {
      const level = Number(cell.dataset.level);
      cell.classList.toggle("is-current", level === observatory.level);
      cell.classList.toggle("is-done", level < observatory.level);
    }
    setText(currentLevel, "Lv." + observatory.level);
    setText(currentName, observatory.name);
    setText(currentData, "数据点 " + int(observatory.dataPoints));
    setCurrentEraTag(observatory.era);
    setText(currentDesc, observatory.description);
    clear(capsRow);
    if (observatory.capabilities.length === 0) capsRow.appendChild(chip("无观测能力", "danger"));
    else for (const capability of observatory.capabilities) capsRow.appendChild(chip(capability));
    setText(equipRow.valueNode, observatory.equipmentName || "—");
    setText(efficiencyRow.valueNode, pct(observatory.efficiency, 0));
    setText(dataRow.valueNode, int(observatory.dataPoints) + " 点");

    const nextInfo = observatory.next;
    clear(upgradeCosts);
    clear(upgradeCaps);
    if (!nextInfo) {
      setText(upgradeTitle, "已达最高等级");
      setText(upgradeDesc, "超级天文观测网络已建成，但混沌系统仍不承诺确定的未来。");
      upgradeBtn.disabled = true;
      upgradeBtn.title = "已达最高等级";
      setText(upgradeScience, "");
      setText(upgradeReq, "");
      clear(upgradeEra);
      setText(upgradeBtn.querySelector(".tri-btn-label"), "已满级");
    } else {
      setText(upgradeTitle, "Lv." + nextInfo.level + " · " + nextInfo.name);
      setText(upgradeDesc, nextInfo.description);
      for (const capability of nextInfo.capabilities) upgradeCaps.appendChild(chip(capability));
      for (const cost of nextInfo.cost) {
        const row = el("div", { cls: "tri-cost-row" });
        row.appendChild(icon(resourceIconName(cost.resourceId), 14));
        row.appendChild(el("span", { cls: "tri-cost-name", text: cost.name }));
        const amount = el("span", { cls: "tri-cost-amount", text: num(cost.amount) });
        if (!cost.affordable) amount.dataset.tone = "danger";
        row.appendChild(amount);
        row.appendChild(el("span", { cls: "tri-cost-have", text: "库存 " + num(cost.have) }));
        upgradeCosts.appendChild(row);
      }
      setText(upgradeScience, "科研点需求：" + int(nextInfo.upgradeScience));
      const requiresEra = typeof nextInfo.requiresEra === "number" ? nextInfo.requiresEra : 1;
      const eraOk = nextInfo.eraOk !== false;
      clear(upgradeEra);
      const gate = el("span", { cls: "tri-obs-era-gate" });
      const gateTag = eraTag(requiresEra);
      gateTag.dataset.ok = eraOk ? "true" : "false";
      append(
        gate,
        gateTag,
        el("span", {
          cls: "tri-obs-era-text",
          text: eraOk ? "时代门槛已满足 · 当前 E" + observatory.era : "需要进入 E" + requiresEra + " " + eraInfo(requiresEra).name,
        }),
      );
      upgradeEra.appendChild(gate);
      const reqParts: string[] = [];
      if (nextInfo.requiresTechName) reqParts.push("前置科技：" + nextInfo.requiresTechName);
      if (nextInfo.blockedReason && !String(nextInfo.blockedReason).includes("时代")) reqParts.push(nextInfo.blockedReason);
      setText(upgradeReq, reqParts.join(" · "));
      upgradeBtn.disabled = !nextInfo.canUpgrade;
      upgradeBtn.title = nextInfo.canUpgrade ? "升级观测站" : nextInfo.blockedReason ?? "条件不足";
      setText(upgradeBtn.querySelector(".tri-btn-label"), nextInfo.canUpgrade ? "升级观测站" : "条件不足");
    }

    updateTask(next.observation.activeTask);
    renderTaskOptions(next);
    const observation = next.observation;
    setText(modelState.valueNode, observation.hasModel ? "可用 · 精度 " + pct(observation.modelAccuracy ?? 0, 0) : "尚无轨道模型");
    setText(modelHorizon.valueNode, observation.modelHorizon == null ? "—" : years(observation.modelHorizon, 1));
    setText(discoveryRow.valueNode, observation.discoveries.length + " 项");
  }

  function updateTask(task: ObservationTaskView | null): void {
    taskBox.classList.toggle("tri-hidden", task == null);
    taskEmpty.classList.toggle("tri-hidden", task != null);
    if (!task) return;
    setText(taskKind, task.kindLabel);
    setText(taskTarget, task.targetLabel);
    taskMeter.update(task.progress, { tone: "accent" });
    setText(taskMeta, "进度 " + pct(task.progress, 0) + " · 回合 " + task.turnsElapsed + " / " + task.turnsRequired + " · 能耗 " + num(task.energyCost));
    setText(taskSummary, task.summary);
  }

  function setCurrentEraTag(era: number): void {
    const value = typeof era === "number" && Number.isFinite(era) ? era : 1;
    currentEraTag.textContent = "E" + value;
    currentEraTag.dataset.era = String(value);
    currentEraTag.title = "当前时代 E" + value + " " + eraInfo(value).name;
  }

  function renderLadder(observatory: ObservatoryView): void {
    clear(ladder);
    const maxLevel = Math.max(observatory.maxLevel, observatory.level);
    for (let level = 0; level <= maxLevel; level += 1) {
      const info = OBSERVATORY_LEVELS[level];
      const step = el("div", { cls: "tri-obs-step", attrs: { "data-level": level, title: info ? info.description : "" } });
      const dotEl = el("span", { cls: "tri-obs-step-dot", text: String(level) });
      const name = el("span", { cls: "tri-obs-step-name", text: info ? info.name : "Lv." + level });
      step.append(dotEl, name);
      ladder.appendChild(step);
    }
  }

  return {
    el: root,
    update,
    destroy() {
      starDisposed = true;
      if (starRaf) {
        window.cancelAnimationFrame(starRaf);
        starRaf = 0;
      }
      try {
        renderer2d?.destroy();
      } catch (error) {
        console.warn("[trisolaris] 2D 星图释放失败", error);
      }
      try {
        renderer3d?.destroy();
      } catch (error) {
        console.warn("[trisolaris] 3D 星图释放失败", error);
      }
      renderer2d = null;
      renderer3d = null;
    },
  };
}
