/**
 * v3 主界面「黑白档案 · 表盘」.
 *
 * 负责：中央表盘（点击旋转一周后暂停）、环绕表盘的八枚弧形功能键、
 * 弧上真实读数、左下事件选择、右下事件簿、右侧档案抽屉与时间流速浮层。
 *
 * 只读取 ViewModel，所有状态修改通过 shell.api().actions。
 */
import type { ViewModel } from "../game/viewTypes";
import type { GameShell } from "./types";
import { append, clear, el, on, setText } from "./dom";
import { deriveChronicleFromView } from "../events/chronicle";
import type { ChronicleEntry } from "../events/chronicle";
import { TIME_SPEEDS } from "../core/constants";

export interface GameV3Handle {
  el: HTMLElement;
  update(view: ViewModel): void;
  destroy(): void;
}

interface DatumRef {
  value: HTMLElement;
  sub: HTMLElement;
}

const CX = 800;
const CY = 470;
const DIAL_R = 300;
const RING_IN = 318;
const RING_OUT = 404;

const REDUCED =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

/** 屏幕坐标：0° 朝上，顺时针为正。 */
function polar(deg: number, radius: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: CX + Math.sin(rad) * radius, y: CY - Math.cos(rad) * radius };
}

function sectorPath(deg: number, half: number, r0: number, r1: number): string {
  const a0 = deg - half;
  const a1 = deg + half;
  const i0 = polar(a0, r0);
  const i1 = polar(a1, r0);
  const o1 = polar(a1, r1);
  const o0 = polar(a0, r1);
  const large = half * 2 > 180 ? 1 : 0;
  return [
    "M " + i0.x.toFixed(2) + " " + i0.y.toFixed(2),
    "A " + r0 + " " + r0 + " 0 " + large + " 1 " + i1.x.toFixed(2) + " " + i1.y.toFixed(2),
    "L " + o1.x.toFixed(2) + " " + o1.y.toFixed(2),
    "A " + r1 + " " + r1 + " 0 " + large + " 0 " + o0.x.toFixed(2) + " " + o0.y.toFixed(2),
    "Z",
  ].join(" ");
}

const NS = "http://www.w3.org/2000/svg";

export function createGameV3(shell: GameShell): GameV3Handle {
  const root = el("div", { cls: "v3-shell" });
  root.dataset.v3 = "1";
  const stage = el("div", { cls: "v3-stage" });

  /* ---------------- masthead ---------------- */
  const mast = el("header", { cls: "v3-mast" });
  const brand = el("div", { cls: "v3-brand" });
  brand.appendChild(el("i", { cls: "v3-brand-dot" }));
  brand.appendChild(el("b", { text: "TRISOLARIS : CIVILIZATION" }));
  brand.appendChild(el("span", { cls: "v3-brand-zh", text: "三体纪元" }));
  const mastRuleA = el("span", { cls: "v3-mast-rule" });
  const mastFile = el("span", { cls: "v3-mast-file", text: "档案编号 TRS-EC-0001" });
  const mastRuleB = el("span", { cls: "v3-mast-rule" });
  const mastState = el("span", { cls: "v3-mast-state", text: "观测站 01" });
  append(mast, brand, mastRuleA, mastFile, mastRuleB, mastState);
  stage.appendChild(mast);

  /* ---------------- arc data ---------------- */
  const arc = document.createElementNS(NS, "svg");
  arc.setAttribute("class", "v3-arc");
  arc.setAttribute("viewBox", "0 0 1600 900");
  arc.setAttribute("aria-hidden", "true");
  const arcG = document.createElementNS(NS, "g");
  const arcA0 = -50;
  const arcA1 = 50;
  const arcR = 352;
  const p0 = polar(arcA0, arcR);
  const p1 = polar(arcA1, arcR);
  const arcPath = document.createElementNS(NS, "path");
  arcPath.setAttribute("d", "M " + p0.x + " " + p0.y + " A " + arcR + " " + arcR + " 0 0 1 " + p1.x + " " + p1.y);
  arcPath.setAttribute("class", "v3-arc-line");
  arcG.appendChild(arcPath);
  for (let d = arcA0; d <= arcA1; d += 2) {
    const major = Math.round(d) % 10 === 0;
    const inner = polar(d, arcR - (major ? 10 : 5));
    const outer = polar(d, arcR);
    const tick = document.createElementNS(NS, "line");
    tick.setAttribute("x1", String(inner.x));
    tick.setAttribute("y1", String(inner.y));
    tick.setAttribute("x2", String(outer.x));
    tick.setAttribute("y2", String(outer.y));
    tick.setAttribute("class", major ? "v3-arc-tick is-major" : "v3-arc-tick");
    arcG.appendChild(tick);
  }
  arc.appendChild(arcG);
  stage.appendChild(arc);

  const datumRefs: Record<string, DatumRef> = {};
  const datums: { key: string; deg: number }[] = [
    { key: "round", deg: -48 },
    { key: "era", deg: -32 },
    { key: "year", deg: -16 },
    { key: "stability", deg: 0 },
    { key: "food", deg: 16 },
    { key: "population", deg: 32 },
    { key: "resource", deg: 48 },
  ];
  for (const item of datums) {
    const pos = polar(item.deg, 402);
    const box = el("div", { cls: "v3-datum" });
    box.style.left = pos.x + "px";
    box.style.top = pos.y + 10 + "px";
    const value = el("div", { cls: "v3-datum-value", text: "—" });
    const label = el("div", { cls: "v3-datum-label", text: "" });
    const sub = el("div", { cls: "v3-datum-sub", text: "" });
    append(box, value, label, sub);
    stage.appendChild(box);
    datumRefs[item.key] = { value, sub };
    // 刻度点
    const dot = document.createElementNS(NS, "circle");
    const mark = polar(item.deg, arcR);
    dot.setAttribute("cx", String(mark.x));
    dot.setAttribute("cy", String(mark.y));
    dot.setAttribute("r", "2.6");
    dot.setAttribute("class", "v3-arc-dot");
    arcG.appendChild(dot);
  }
  const datumLabels: Record<string, { en: string; zh: string }> = {
    round: { en: "ROUND / 轮次", zh: "第 1 轮文明" },
    era: { en: "ERA / 纪元", zh: "黎明时代" },
    year: { en: "YEAR / 星历", zh: "公元后 0 年" },
    stability: { en: "STABILITY / 稳定度", zh: "基线之上" },
    food: { en: "FOOD / 食物", zh: "储备" },
    population: { en: "POPULATION / 人口", zh: "常住人口" },
    resource: { en: "RESOURCE / 资源", zh: "相对值 · 六类" },
  };

  /* ---------------- era chip ---------------- */
  const eraChip = el("div", { cls: "v3-era" });
  eraChip.appendChild(el("i", { cls: "v3-era-dot" }));
  const eraChipText = el("b", { text: "恒纪元" });
  const eraChipEn = el("span", { text: "STABLE ERA" });
  append(eraChip, eraChipText, eraChipEn);
  stage.appendChild(eraChip);

  /* ---------------- dial ---------------- */
  const staticRing = document.createElementNS(NS, "svg");
  staticRing.setAttribute("class", "v3-dial-static");
  staticRing.setAttribute("viewBox", "0 0 640 640");
  const srG = document.createElementNS(NS, "g");
  for (let d = 0; d < 360; d += 3) {
    const major = d % 15 === 0;
    const a = (d * Math.PI) / 180;
    const r0 = major ? 306 : 311;
    const r1 = 318;
    const line = document.createElementNS(NS, "line");
    line.setAttribute("x1", String(320 + Math.sin(a) * r0));
    line.setAttribute("y1", String(320 - Math.cos(a) * r0));
    line.setAttribute("x2", String(320 + Math.sin(a) * r1));
    line.setAttribute("y2", String(320 - Math.cos(a) * r1));
    line.setAttribute("class", major ? "v3-tick is-major" : "v3-tick");
    srG.appendChild(line);
  }
  staticRing.appendChild(srG);
  stage.appendChild(staticRing);

  const rotor = el("div", { cls: "v3-rotor", attrs: { role: "button", tabindex: "0", "aria-label": "点击表盘：旋转一周后暂停" } });
  const disc = el("div", { cls: "v3-disc" });
  const discInner = el("div", { cls: "v3-disc-inner" });
  const emblem = el("img", {
    cls: "v3-emblem",
    attrs: { src: "./startup/council-emblem-v7.png", alt: "纪元存续理事会徽记", draggable: "false" },
  });
  const dialTitle = el("h1", { cls: "v3-dial-title", text: "纪元存续理事会" });
  const dialEn = el("div", { cls: "v3-dial-en", text: "EPOCH CONTINUITY COUNCIL" });
  const dialHint = el("div", { cls: "v3-dial-hint", text: "点击表盘 · 旋转一周后暂停" });
  append(discInner, emblem, dialTitle, dialEn, dialHint);
  append(disc, discInner);
  rotor.appendChild(disc);
  stage.appendChild(rotor);

  let spinning = false;
  function togglePauseByDial(): void {
    const api = shell.api();
    if (!api || spinning) return;
    const paused = shell.view()?.meta.paused ?? false;
    if (paused) {
      api.actions.togglePause();
      return;
    }
    spinning = true;
    root.classList.add("is-spinning");
    const duration = REDUCED?.matches ? 300 : 2400;
    window.setTimeout(() => {
      root.classList.remove("is-spinning");
      spinning = false;
      if (!shell.view()?.meta.paused) shell.api()?.actions.togglePause();
    }, duration);
  }
  on(rotor, "click", togglePauseByDial);
  on(rotor, "keydown", (event) => {
    const key = (event as KeyboardEvent).key;
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      togglePauseByDial();
    }
  });

  /* ---------------- ring function keys ---------------- */
  const keysSvg = document.createElementNS(NS, "svg");
  keysSvg.setAttribute("class", "v3-keys");
  keysSvg.setAttribute("viewBox", "0 0 1600 900");
  keysSvg.setAttribute("role", "group");
  keysSvg.setAttribute("aria-label", "功能导航");
  stage.appendChild(keysSvg);

  interface KeySpec {
    deg: number;
    half: number;
    index: string;
    label: string;
    en: string;
    action: () => void;
  }

  const keys: KeySpec[] = [
    { deg: 290, half: 9.5, index: "01", label: "观测", en: "OBSERVATION", action: () => shell.openModal("observatory") },
    { deg: 270, half: 9.5, index: "02", label: "科技", en: "TECHNOLOGY", action: () => shell.openModal("research") },
    { deg: 250, half: 9.5, index: "03", label: "建筑", en: "CONSTRUCTION", action: () => shell.openModal("build") },
    { deg: 70, half: 9.5, index: "04", label: "政治", en: "POLITICS", action: () => shell.openModal("politics") },
    { deg: 90, half: 9.5, index: "05", label: "人事", en: "PERSONNEL", action: () => shell.openModal("politics") },
    { deg: 110, half: 9.5, index: "06", label: "设置", en: "SETTINGS", action: () => shell.openModal("settings") },
    { deg: 200, half: 11, index: "07", label: "编年史", en: "CHRONICLE", action: () => openChronicle() },
    { deg: 160, half: 11, index: "08", label: "时间流速", en: "TIME", action: () => toggleSpeedPanel() },
  ];

  for (const spec of keys) {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "v3-key");
    g.setAttribute("role", "button");
    g.setAttribute("tabindex", "0");
    g.setAttribute("aria-label", spec.label);
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", sectorPath(spec.deg, spec.half, RING_IN, RING_OUT));
    path.setAttribute("class", "v3-key-face");
    g.appendChild(path);

    const mid = polar(spec.deg, (RING_IN + RING_OUT) / 2);
    const label = document.createElementNS(NS, "text");
    label.setAttribute("x", String(mid.x));
    label.setAttribute("y", String(mid.y - 1));
    label.setAttribute("class", "v3-key-label");
    label.textContent = spec.label;
    g.appendChild(label);
    const en = document.createElementNS(NS, "text");
    en.setAttribute("x", String(mid.x));
    en.setAttribute("y", String(mid.y + 15));
    en.setAttribute("class", "v3-key-en");
    en.textContent = spec.en;
    g.appendChild(en);
    const num = polar(spec.deg, spec.deg > 180 ? RING_IN + 14 : RING_OUT - 14);
    const idx = document.createElementNS(NS, "text");
    idx.setAttribute("x", String(num.x));
    idx.setAttribute("y", String(num.y));
    idx.setAttribute("class", "v3-key-index");
    idx.textContent = spec.index;
    g.appendChild(idx);

    on(g, "click", spec.action);
    on(g, "keydown", (event) => {
      const key = (event as KeyboardEvent).key;
      if (key === "Enter" || key === " ") {
        event.preventDefault();
        spec.action();
      }
    });
    keysSvg.appendChild(g);
  }

  /* ---------------- bottom cards ---------------- */
  const eventCard = el("button", { cls: "v3-card v3-card-event", attrs: { type: "button" } });
  const eventCardHead = el("div", { cls: "v3-card-head" });
  eventCardHead.appendChild(el("b", { text: "事件选择" }));
  eventCardHead.appendChild(el("span", { text: "EVENT SELECT" }));
  eventCardHead.appendChild(el("em", { cls: "v3-card-code", text: "E-000" }));
  const eventCardTitle = el("div", { cls: "v3-card-title", text: "当前无事件" });
  const eventCardSub = el("div", { cls: "v3-card-sub", text: "查看事件图鉴 · 已解锁 0 条" });
  append(eventCard, eventCardHead, eventCardTitle, eventCardSub);
  stage.appendChild(eventCard);

  const logCard = el("button", { cls: "v3-card v3-card-log", attrs: { type: "button" } });
  const logCardHead = el("div", { cls: "v3-card-head" });
  logCardHead.appendChild(el("b", { text: "事件簿" }));
  logCardHead.appendChild(el("span", { text: "LOGBOOK" }));
  logCardHead.appendChild(el("em", { cls: "v3-card-code", text: "L-000" }));
  const logCardTitle = el("div", { cls: "v3-card-title", text: "共 0 条记录" });
  const logCardSub = el("div", { cls: "v3-card-sub", text: "记录文明的大小事件" });
  append(logCard, logCardHead, logCardTitle, logCardSub);
  stage.appendChild(logCard);

  /* ---------------- corner marks ---------------- */
  const corners = el("div", { cls: "v3-corners", attrs: { "aria-hidden": "true" } });
  for (const key of ["tl", "tr", "bl", "br"]) corners.appendChild(el("span", { cls: "v3-corner is-" + key }));
  stage.appendChild(corners);

  /* ---------------- footer ---------------- */
  const foot = el("footer", { cls: "v3-foot" });
  append(
    foot,
    el("span", { text: "TRISOLARIS CIVILIZATION SIMULATION" }),
    el("span", { text: "OBSERVATION STATION 01 — v1.8.0" }),
    el("span", { text: "END OF RECORD" }),
  );
  stage.appendChild(foot);

  /* ---------------- drawers ---------------- */
  const scrim = el("div", { cls: "v3-scrim tri-hidden", attrs: { "aria-hidden": "true" } });
  const drawer = el("aside", { cls: "v3-drawer tri-hidden", attrs: { "aria-label": "档案抽屉" } });
  const drawerHead = el("div", { cls: "v3-drawer-head" });
  const drawerKicker = el("span", { cls: "v3-drawer-kicker", text: "ARCHIVE" });
  const drawerTitle = el("h2", { cls: "v3-drawer-title", text: "档案" });
  const drawerClose = el("button", { cls: "v3-drawer-close", text: "×", attrs: { type: "button", "aria-label": "关闭" } });
  append(drawerHead, drawerKicker, drawerTitle, drawerClose);
  const drawerBody = el("div", { cls: "v3-drawer-body" });
  append(drawer, drawerHead, drawerBody);
  root.appendChild(stage);
  const applyScale = (): void => {
    const w = root.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1600);
    const h = root.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 900);
    const scale = Math.min(w / 1600, h / 900);
    stage.style.setProperty("--v3-scale", String(Math.max(0.2, Math.min(2.4, scale))));
  };
  applyScale();
  if (typeof window !== "undefined") window.addEventListener("resize", applyScale);
  root.appendChild(scrim);
  root.appendChild(drawer);
  on(drawerClose, "click", closeDrawer);
  on(scrim, "click", closeDrawer);

  function closeDrawer(): void {
    drawer.classList.add("tri-hidden");
    scrim.classList.add("tri-hidden");
  }
  function openDrawer(kicker: string, title: string, build: (body: HTMLElement) => void): void {
    setText(drawerKicker, kicker);
    setText(drawerTitle, title);
    clear(drawerBody);
    build(drawerBody);
    drawer.classList.remove("tri-hidden");
    scrim.classList.remove("tri-hidden");
  }

  function openChronicle(): void {
    const view = shell.view();
    const entries = deriveChronicleFromView(view);
    openDrawer("CHRONICLE / 编年史", "文明编年史", (body) => {
      if (entries.length === 0) {
        body.appendChild(el("p", { cls: "v3-empty", text: "编年史尚未开卷。推进时间后，事件与抉择会在这里留下记录。" }));
        return;
      }
      const list = el("div", { cls: "v3-log-list" });
      for (const entry of entries.slice(0, 80)) list.appendChild(chronicleRow(entry));
      body.appendChild(list);
    });
  }

  function chronicleRow(entry: ChronicleEntry): HTMLElement {
    const row = el("article", { cls: "v3-log-row" });
    const meta = el("div", { cls: "v3-log-meta" });
    meta.appendChild(el("span", { cls: "v3-log-year", text: Math.round(entry.year) + " 年" }));
    meta.appendChild(el("span", { cls: "v3-log-kind", text: entry.kind === "event" ? "事件" : entry.kind === "death" ? "伤亡" : entry.kind === "major" ? "重大" : entry.kind === "disaster" ? "灾害" : "科学" }));
    const text = el("div", { cls: "v3-log-text" });
    text.appendChild(el("b", { text: entry.title }));
    text.appendChild(el("span", { text: entry.detail }));
    append(row, meta, text);
    return row;
  }

  function openEvent(): void {
    const view = shell.view();
    const active = view?.events?.active ?? null;
    if (!active) {
      openCodex();
      return;
    }
    openDrawer("EVENT / 事件抉择", active.title, (body) => {
      body.appendChild(el("div", { cls: "v3-drawer-kicker", text: active.categoryName + " · 第 " + Math.round(active.triggerYear) + " 年" }));
      body.appendChild(el("p", { cls: "v3-drawer-lead", text: active.short }));
      const long = el("p", { cls: "v3-drawer-text", text: active.body });
      body.appendChild(long);
      const choices = el("div", { cls: "v3-choices" });
      for (const choice of active.choices) {
        const btn = el("button", { cls: "v3-choice", attrs: { type: "button" } });
        if (!choice.available) btn.disabled = true;
        btn.appendChild(el("b", { text: choice.label }));
        btn.appendChild(el("span", { text: choice.description }));
        if (choice.risk) btn.appendChild(el("em", { text: choice.risk }));
        btn.addEventListener("click", () => {
          shell.api()?.actions.resolveEvent(choice.id);
          closeDrawer();
        });
        choices.appendChild(btn);
      }
      body.appendChild(choices);
    });
  }

  function openCodex(): void {
    const view = shell.view();
    const history = view?.events?.history ?? [];
    openDrawer("CODEX / 事件图鉴", "事件图鉴", (body) => {
      body.appendChild(el("p", { cls: "v3-drawer-lead", text: "已解锁 " + history.length + " 条。未经历的事件保持未记录，随着文明推进逐步解锁。" }));
      const list = el("div", { cls: "v3-codex-list" });
      for (const item of history.slice(0, 40)) {
        const row = el("div", { cls: "v3-codex-row" });
        row.appendChild(el("span", { cls: "v3-codex-year", text: Math.round(item.year) + " 年" }));
        const text = el("div", { cls: "v3-codex-text" });
        text.appendChild(el("b", { text: item.title }));
        text.appendChild(el("span", { text: item.choiceLabel + " · " + item.outcome }));
        row.appendChild(text);
        list.appendChild(row);
      }
      for (let i = 0; i < 6; i += 1) {
        const row = el("div", { cls: "v3-codex-row is-locked" });
        row.appendChild(el("span", { cls: "v3-codex-year", text: "——" }));
        const text = el("div", { cls: "v3-codex-text" });
        text.appendChild(el("b", { text: "未记录" }));
        text.appendChild(el("span", { text: "尚未观测到的事件" }));
        row.appendChild(text);
        list.appendChild(row);
      }
      body.appendChild(list);
    });
  }

  /* ---------------- speed panel ---------------- */
  const speedPanel = el("div", { cls: "v3-speed tri-hidden", attrs: { role: "group", "aria-label": "时间流速" } });
  const speedButtons: HTMLButtonElement[] = [];
  for (let i = 0; i < TIME_SPEEDS.length; i += 1) {
    const value = TIME_SPEEDS[i];
    const label = value === 0 ? "暂停" : (value < 1 ? value.toFixed(1) : String(value)) + "×";
    const btn = el("button", { cls: "v3-speed-btn", text: label, attrs: { type: "button", "data-speed": i } });
    btn.addEventListener("click", () => {
      shell.api()?.actions.setSpeedIndex(i);
      speedPanel.classList.add("tri-hidden");
    });
    speedButtons.push(btn);
    speedPanel.appendChild(btn);
  }
  stage.appendChild(speedPanel);
  function toggleSpeedPanel(): void {
    speedPanel.classList.toggle("tri-hidden");
  }

  on(eventCard, "click", openEvent);
  on(logCard, "click", openChronicle);

  /* ---------------- update ---------------- */
  function fmt(value: number, digits = 0): string {
    if (!Number.isFinite(value)) return "—";
    return value.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
  }

  function update(view: ViewModel): void {
    const meta = view.meta;
    const paused = meta.paused;
    root.classList.toggle("is-paused", paused);
    setText(dialHint, paused ? "已暂停 · 点击表盘继续" : "点击表盘 · 旋转一周后暂停");
    root.classList.toggle("is-chaotic", view.environment.tempC < -15 || view.environment.tempC > 55);

    const round = datumRefs.round;
    setText(round.value, "01");
    setText(round.sub, "第 1 轮文明");

    const era = datumRefs.era;
    setText(era.value, "E" + meta.era);
    setText(era.sub, view.civ.era.name);

    const year = datumRefs.year;
    setText(year.value, fmt(Math.round(meta.calendarYear)));
    setText(year.sub, "公元后 " + Math.round(meta.calendarYear) + " 年");

    const stability = datumRefs.stability;
    setText(stability.value, fmt(Math.round(view.civ.stability.value)));
    setText(stability.sub, view.civ.stability.label);

    const food = view.resources.find((r) => r.id === "food");
    setText(datumRefs.food.value, food ? fmt(Math.round(food.amount)) : "—");
    setText(datumRefs.food.sub, food && food.consumed > 0 ? "可支撑 " + fmt(food.amount / Math.max(1, food.consumed * 0.5), 1) + " 年" : "储备");

    const population = view.civ.population.total;
    setText(datumRefs.population.value, population >= 10000 ? fmt(population / 10000, 2) + "万" : fmt(Math.round(population)));
    setText(datumRefs.population.sub, "较上年 " + (view.civ.population.growthPerYear >= 0 ? "+" : "") + fmt(view.civ.population.growthPerYear / Math.max(1, population) * 100, 1) + "%");

    const unlocked = view.resources.filter((r) => !r.locked);
    const avg = unlocked.length === 0 ? 0 : unlocked.reduce((sum, r) => sum + r.ratio, 0) / unlocked.length;
    setText(datumRefs.resource.value, fmt(Math.round(avg * 100)) + "%");
    setText(datumRefs.resource.sub, "相对值 · " + unlocked.length + " 类");

    for (const key of Object.keys(datumRefs)) {
      const label = datumLabels[key];
      const box = datumRefs[key].value.parentElement;
      const labelEl = box?.querySelector(".v3-datum-label");
      if (labelEl) setText(labelEl, label.en);
    }

    const chaotic = view.environment.tempC < -15 || view.environment.tempC > 55;
    setText(eraChipText, chaotic ? "乱纪元" : "恒纪元");
    setText(eraChipEn, chaotic ? "CHAOTIC ERA" : "STABLE ERA");
    eraChip.classList.toggle("is-chaotic", chaotic);

    const events = view.events;
    const active = events?.active ?? null;
    const history = events?.history ?? [];
    setText(eventCardHead.querySelector(".v3-card-code"), active ? "E-" + String(active.triggerYear).padStart(3, "0") : "E-000");
    setText(eventCardTitle, active ? active.title : "当前无事件");
    setText(eventCardSub, active ? active.categoryName + " · 点击做出选择" : "查看事件图鉴 · 已解锁 " + history.length + " 条");
    eventCard.classList.toggle("is-active", Boolean(active));

    setText(logCardHead.querySelector(".v3-card-code"), "L-" + String(history.length).padStart(3, "0"));
    setText(logCardTitle, "共 " + history.length + " 条记录");
    const last = history.length > 0 ? history[history.length - 1] : null;
    setText(logCardSub, last ? "最近：第 " + Math.round(last.year) + " 年 · " + last.title : "记录文明的大小事件");

    for (const btn of speedButtons) {
      const index = Number(btn.dataset.speed);
      btn.classList.toggle("is-active", !paused && index === meta.speedIndex);
    }

    setText(mastFile, "档案编号 TRS-EC-" + String(1000 + meta.turn).slice(-4));
    setText(mastState, "观测站 01 · " + (paused ? "暂停" : meta.speedValue + "×"));
  }

  function destroy(): void {
    if (typeof window !== "undefined") window.removeEventListener("resize", applyScale);
    root.remove();
  }

  return { el: root, update, destroy };
}
