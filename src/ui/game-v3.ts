/**
 * v3 主界面「黑白档案 · 表盘」。
 *
 * 中央表盘（点击旋转一周后暂停）、八枚等分环形功能键（顶部数据窗格闭合大圆）、
 * 左右常驻档案栏（编年史 / 事件）、可隐藏侧栏、时间流速浮层。
 * 只读取 ViewModel；所有状态修改通过 shell.api().actions。
 */
import type { ActiveEventView, ViewModel } from "../game/viewTypes";
import type { GameShell } from "./types";
import { append, clear, el, on, setText } from "./dom";
import { deriveChronicleFromView, chronicleSignature, chronicleKindCounts } from "../events/chronicle";
import type { ChronicleEntry } from "../events/chronicle";
import { TIME_SPEEDS } from "../core/constants";

export interface GameV3Handle {
  el: HTMLElement;
  update(view: ViewModel): void;
  destroy(): void;
}

const CX = 800;
const CY = 452;
const RING_IN = 332;
const RING_OUT = 422;
const ARC_R = 330;
const DATUM_R = 368;
const NS = "http://www.w3.org/2000/svg";
const REDUCED =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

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
  return [
    "M " + i0.x.toFixed(2) + " " + i0.y.toFixed(2),
    "A " + r0 + " " + r0 + " 0 0 1 " + i1.x.toFixed(2) + " " + i1.y.toFixed(2),
    "L " + o1.x.toFixed(2) + " " + o1.y.toFixed(2),
    "A " + r1 + " " + r1 + " 0 0 0 " + o0.x.toFixed(2) + " " + o0.y.toFixed(2),
    "Z",
  ].join(" ");
}

function svg(tag: string, attrs: Record<string, string | number> = {}): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node as SVGElement;
}

interface KeySpec {
  deg: number;
  half: number;
  idx: string;
  label: string;
  en: string;
  icon: string;
  action: () => void;
}

interface DatumRef {
  root: HTMLElement;
  value: HTMLElement;
  sub: HTMLElement;
}

export function createGameV3(shell: GameShell): GameV3Handle {
  const root = el("div", { cls: "v3-shell" });
  const stage = el("div", { cls: "v3-stage" });

  /* ---------------- panel background shapes ---------------- */
  const panelBg = svg("svg", { class: "v3-panel-bg", viewBox: "0 0 1600 900", "aria-hidden": "true" });
  const leftShape = svg("path", {
    d: "M 0 0 L 392 0 C 302 220, 302 680, 392 900 L 0 900 Z",
    class: "v3-panel-shape",
  });
  const leftEcho = svg("path", {
    d: "M 408 0 C 318 220, 318 680, 408 900",
    class: "v3-panel-echo",
  });
  const rightShape = svg("path", {
    d: "M 1600 0 L 1208 0 C 1298 220, 1298 680, 1208 900 L 1600 900 Z",
    class: "v3-panel-shape",
  });
  const rightEcho = svg("path", {
    d: "M 1192 0 C 1282 220, 1282 680, 1192 900",
    class: "v3-panel-echo",
  });
  append(panelBg, leftShape, leftEcho, rightShape, rightEcho);
  stage.appendChild(panelBg);

  /* ---------------- masthead ---------------- */
  const mast = el("header", { cls: "v3-mast" });
  const brand = el("div", { cls: "v3-brand" });
  brand.appendChild(el("i", { cls: "v3-brand-dot" }));
  brand.appendChild(el("b", { text: "TRISOLARIS : CIVILIZATION" }));
  brand.appendChild(el("span", { cls: "v3-brand-zh", text: "三体纪元" }));
  const mastRule = el("span", { cls: "v3-mast-rule" });
  const mastFile = el("span", { cls: "v3-mast-file", text: "档案编号 TRS-EC-1001" });
  append(mast, brand, mastRule, mastFile);
  stage.appendChild(mast);

  /* ---------------- ring svg ---------------- */
  const ringSvg = svg("svg", { class: "v3-ring", viewBox: "0 0 1600 900" });
  stage.appendChild(ringSvg);
  const ringG = svg("g");
  ringSvg.appendChild(ringG);

  /* ---------------- arc data ---------------- */
  const arcG = svg("g");
  ringG.appendChild(arcG);
  const a0 = -38;
  const a1 = 38;
  const arcP0 = polar(a0, ARC_R);
  const arcP1 = polar(a1, ARC_R);
  arcG.appendChild(svg("path", {
    d: "M " + arcP0.x + " " + arcP0.y + " A " + ARC_R + " " + ARC_R + " 0 0 1 " + arcP1.x + " " + arcP1.y,
    class: "v3-arc-line",
  }));
  for (let d = a0; d <= a1; d += 2) {
    const major = Math.round(d) % 10 === 0;
    const inner = polar(d, ARC_R - (major ? 10 : 5));
    const outer = polar(d, ARC_R);
    arcG.appendChild(svg("line", {
      x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y,
      class: major ? "v3-arc-tick is-major" : "v3-arc-tick",
    }));
  }

  const datumRefs: Record<string, DatumRef> = {};
  const datums: { key: string; deg: number; en: string }[] = [
    { key: "round", deg: -38, en: "ROUND / 轮次" },
    { key: "era", deg: -25.3, en: "ERA / 纪元" },
    { key: "year", deg: -12.7, en: "YEAR / 星历" },
    { key: "stability", deg: 0, en: "STABILITY / 稳定度" },
    { key: "food", deg: 12.7, en: "FOOD / 食物" },
    { key: "population", deg: 25.3, en: "POPULATION / 人口" },
    { key: "resource", deg: 38, en: "RESOURCE / 资源" },
  ];
  for (const item of datums) {
    const pos = polar(item.deg, DATUM_R);
    const box = el("div", { cls: "v3-datum" });
    box.style.left = pos.x + "px";
    box.style.top = pos.y + 10 + "px";
    const value = el("div", { cls: "v3-datum-value", text: "—" });
    const label = el("div", { cls: "v3-datum-label", text: item.en });
    const sub = el("div", { cls: "v3-datum-sub", text: "" });
    append(box, value, label, sub);
    stage.appendChild(box);
    datumRefs[item.key] = { root: box, value, sub };
    const mark = polar(item.deg, ARC_R);
    ringG.appendChild(svg("circle", { cx: mark.x, cy: mark.y, r: 2.4, class: "v3-arc-dot" }));
  }

  /* ---------------- data window: closes the big ring ---------------- */
  const dataWindow = svg("g");
  const dwOuter = svg("path", {
    d: "M " + polar(314, RING_OUT).x + " " + polar(314, RING_OUT).y +
      " A " + RING_OUT + " " + RING_OUT + " 0 0 1 " + polar(46, RING_OUT).x + " " + polar(46, RING_OUT).y,
    class: "v3-ring-line",
  });
  const dwInner = svg("path", {
    d: "M " + polar(314, RING_IN).x + " " + polar(314, RING_IN).y +
      " A " + RING_IN + " " + RING_IN + " 0 0 1 " + polar(46, RING_IN).x + " " + polar(46, RING_IN).y,
    class: "v3-ring-line",
  });
  const dwFill = svg("path", {
    d: "M " + polar(314, RING_OUT).x + " " + polar(314, RING_OUT).y +
      " A " + RING_OUT + " " + RING_OUT + " 0 0 1 " + polar(46, RING_OUT).x + " " + polar(46, RING_OUT).y +
      " L " + polar(46, RING_IN).x + " " + polar(46, RING_IN).y +
      " A " + RING_IN + " " + RING_IN + " 0 0 0 " + polar(314, RING_IN).x + " " + polar(314, RING_IN).y + " Z",
    class: "v3-data-window",
  });
  append(dataWindow, dwFill, dwOuter, dwInner,
    svg("line", { x1: polar(314, RING_IN).x, y1: polar(314, RING_IN).y, x2: polar(314, RING_OUT).x, y2: polar(314, RING_OUT).y, class: "v3-ring-line" }),
    svg("line", { x1: polar(46, RING_IN).x, y1: polar(46, RING_IN).y, x2: polar(46, RING_OUT).x, y2: polar(46, RING_OUT).y, class: "v3-ring-line" }),
  );
  ringG.appendChild(dataWindow);

  /* ---------------- keys ---------------- */
  const keysSvg = svg("svg", { class: "v3-keys", viewBox: "0 0 1600 900", role: "group", "aria-label": "功能导航" });
  stage.appendChild(keysSvg);
  const keys: KeySpec[] = [
    { deg: 297.25, half: 16.75, idx: "01", label: "观测", en: "OBSERVATION", icon: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", action: () => shell.openModal("observatory") },
    { deg: 263.75, half: 16.75, idx: "02", label: "科技", en: "TECHNOLOGY", icon: "M9 3h6M10 3v6l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3", action: () => shell.openModal("research") },
    { deg: 230.25, half: 16.75, idx: "03", label: "建筑", en: "CONSTRUCTION", icon: "M4 21V9l8-5 8 5v12M8 21v-6h8v6M9 9h.01M15 9h.01", action: () => shell.openModal("build") },
    { deg: 129.75, half: 16.75, idx: "04", label: "政治", en: "POLITICS", icon: "M4 21h16M6 21V9m4 12V9m4 12V9m4 12V9M3 9l9-5 9 5", action: () => shell.openModal("politics") },
    { deg: 96.25, half: 16.75, idx: "05", label: "编年史", en: "CHRONICLE", icon: "M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2zM8 7h8M8 11h8M8 15h5", action: () => openChronicleFull() },
    { deg: 62.75, half: 16.75, idx: "06", label: "设置", en: "SETTINGS", icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2", action: () => shell.openModal("settings") },
    { deg: 196.75, half: 16.75, idx: "07", label: "模拟存档", en: "SIMULATION SAVE", icon: "M5 3h11l3 3v15H5zM8 3v6h8M8 14h8M8 18h5", action: () => shell.openModal("saves") },
    { deg: 163.25, half: 16.75, idx: "08", label: "时间流速", en: "TIME · 1×", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2", action: () => toggleSpeedPanel() },
  ];
  for (const spec of keys) {
    const g = svg("g", { class: "v3-key", role: "button", tabindex: "0", "aria-label": spec.label });
    g.appendChild(svg("path", { d: sectorPath(spec.deg, spec.half, RING_IN, RING_OUT), class: "v3-key-face" }));
    const mid = polar(spec.deg, (RING_IN + RING_OUT) / 2);
    const iconG = svg("g", {
      transform: "translate(" + (mid.x - 9) + "," + (mid.y - 30) + ") scale(.86)",
      class: "v3-key-icon",
    });
    iconG.appendChild(svg("path", { d: spec.icon }));
    g.appendChild(iconG);
    const label = svg("text", { x: mid.x, y: mid.y + 2, class: "v3-key-label" });
    label.textContent = spec.label;
    g.appendChild(label);
    const en = svg("text", { x: mid.x, y: mid.y + 16, class: "v3-key-en" });
    en.textContent = spec.en;
    g.appendChild(en);
    const idxPos = polar(spec.deg, spec.deg > 180 ? RING_IN + 11 : RING_OUT - 11);
    const idx = svg("text", { x: idxPos.x, y: idxPos.y, class: "v3-key-index" });
    idx.textContent = spec.idx;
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

  /* ---------------- dial ---------------- */
  const dialRing = svg("svg", { class: "v3-dial-static", viewBox: "0 0 640 640", "aria-hidden": "true" });
  const dialG = svg("g");
  for (let d = 0; d < 360; d += 3) {
    const major = d % 15 === 0;
    const a = (d * Math.PI) / 180;
    const r0 = major ? 286 : 291;
    const r1 = 299;
    dialG.appendChild(svg("line", {
      x1: 320 + Math.sin(a) * r0, y1: 320 - Math.cos(a) * r0,
      x2: 320 + Math.sin(a) * r1, y2: 320 - Math.cos(a) * r1,
      class: major ? "v3-tick is-major" : "v3-tick",
    }));
  }
  dialRing.appendChild(dialG);
  stage.appendChild(dialRing);

  const rotor = el("div", { cls: "v3-rotor", attrs: { role: "button", tabindex: "0", "aria-label": "点击表盘：旋转一周后暂停" } });
  const disc = el("div", { cls: "v3-disc" });
  const discInner = el("div", { cls: "v3-disc-inner" });
  discInner.appendChild(el("img", {
    cls: "v3-emblem",
    attrs: { src: "./startup/council-emblem-v7.png", alt: "纪元存续理事会徽记", draggable: "false" },
  }));
  const dialTitle = el("h1", { cls: "v3-dial-title", text: "纪元存续理事会" });
  const dialEn = el("div", { cls: "v3-dial-en", text: "EPOCH CONTINUITY COUNCIL" });
  const dialHint = el("div", { cls: "v3-dial-hint", text: "点击表盘 · 旋转一周后暂停" });
  const panelsToggle = el("button", { cls: "v3-panels-toggle", text: "隐藏侧栏", attrs: { type: "button" } });
  const pauseBadge = el("div", { cls: "v3-pause-badge tri-hidden" });
  pauseBadge.appendChild(el("i"));
  pauseBadge.appendChild(el("span", { text: "已暂停" }));
  pauseBadge.appendChild(el("em", { text: "PAUSED" }));
  append(discInner, dialTitle, dialEn, dialHint, pauseBadge, panelsToggle);
  append(disc, discInner);
  rotor.appendChild(disc);
  stage.appendChild(rotor);
  // put emblem first inside disc
  discInner.insertBefore(discInner.querySelector("img")!, dialTitle);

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
    window.setTimeout(() => {
      root.classList.remove("is-spinning");
      spinning = false;
      if (!shell.view()?.meta.paused) shell.api()?.actions.togglePause();
    }, REDUCED?.matches ? 300 : 2400);
  }
  on(rotor, "click", togglePauseByDial);
  on(rotor, "keydown", (event) => {
    const key = (event as KeyboardEvent).key;
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      togglePauseByDial();
    }
  });

  /* ---------------- panels ---------------- */
  const leftPanel = el("aside", { cls: "v3-side v3-side-left" });
  const leftInner = el("div", { cls: "v3-side-inner" });
  const leftHead = el("div", { cls: "v3-ph" });
  leftHead.appendChild(el("b", { text: "编年史" }));
  leftHead.appendChild(el("span", { text: "CHRONICLE" }));
  leftHead.appendChild(el("em", { text: "01 / 06" }));
  const leftMeta = el("div", { cls: "v3-pmeta" });
  const leftFilters = el("div", { cls: "v3-filters" });
  const leftScroll = el("div", { cls: "v3-side-scroll" });
  const leftOpen = el("button", { cls: "v3-openlink", attrs: { type: "button" } });
  leftOpen.appendChild(el("span", { text: "打开完整编年史" }));
  leftOpen.appendChild(el("i", { text: "→" }));
  const leftFoot = el("div", { cls: "v3-pfoot" });
  append(leftFoot, el("span", { text: "END OF RECORD" }), el("span", { text: "PAGE 02 / 06" }));
  append(leftInner, leftHead, leftMeta, leftFilters, leftScroll, leftOpen, leftFoot);
  leftPanel.appendChild(leftInner);
  stage.appendChild(leftPanel);

  const rightPanel = el("aside", { cls: "v3-side v3-side-right" });
  const rightInner = el("div", { cls: "v3-side-inner" });
  const rightHead = el("div", { cls: "v3-ph" });
  rightHead.appendChild(el("b", { text: "事件" }));
  rightHead.appendChild(el("span", { text: "EVENTS" }));
  const rightCode = el("em", { text: "E-000" });
  rightHead.appendChild(rightCode);
  const rightMeta = el("div", { cls: "v3-pmeta" });
  const eventSlot = el("div", { cls: "v3-event-slot" });
  const rightLogHead = el("div", { cls: "v3-loghead" });
  rightLogHead.appendChild(el("span", { text: "事件簿 / LOGBOOK" }));
  const rightLog = el("div", { cls: "v3-side-logs" });
  const rightOpen = el("button", { cls: "v3-openlink", attrs: { type: "button" } });
  rightOpen.appendChild(el("span", { text: "打开事件图鉴" }));
  rightOpen.appendChild(el("i", { text: "→" }));
  const rightFoot = el("div", { cls: "v3-pfoot" });
  append(rightFoot, el("span", { text: "EVENT ARCHIVE" }), el("span", { text: "PAGE 03 / 06" }));
  append(rightInner, rightHead, rightMeta, eventSlot, rightLogHead, rightLog, rightOpen, rightFoot);
  rightPanel.appendChild(rightInner);
  stage.appendChild(rightPanel);

  /* ---------------- footer / era ---------------- */
  const eraChip = el("div", { cls: "v3-era" });
  eraChip.appendChild(el("i", { cls: "v3-era-dot" }));
  const eraText = el("b", { text: "恒纪元" });
  const eraEn = el("span", { text: "STABLE ERA" });
  append(eraChip, eraText, eraEn);
  stage.appendChild(eraChip);

  const foot = el("footer", { cls: "v3-foot" });
  append(foot, el("span", { text: "OBSERVATION STATION 01" }), el("span", { text: "v1.8.0 · END OF RECORD" }));
  stage.appendChild(foot);

  /* ---------------- drawer (完整档案 / 图鉴) ---------------- */
  const scrim = el("div", { cls: "v3-scrim tri-hidden", attrs: { "aria-hidden": "true" } });
  const drawer = el("aside", { cls: "v3-drawer tri-hidden", attrs: { "aria-label": "档案" } });
  const drawerHead = el("div", { cls: "v3-drawer-head" });
  const drawerKicker = el("span", { cls: "v3-drawer-kicker", text: "ARCHIVE" });
  const drawerTitle = el("h2", { cls: "v3-drawer-title", text: "档案" });
  const drawerClose = el("button", { cls: "v3-drawer-close", text: "×", attrs: { type: "button", "aria-label": "关闭" } });
  append(drawerHead, drawerKicker, drawerTitle, drawerClose);
  const drawerBody = el("div", { cls: "v3-drawer-body" });
  append(drawer, drawerHead, drawerBody);
  stage.appendChild(scrim);
  stage.appendChild(drawer);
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

  /* ---------------- chronicle panel ---------------- */
  let chronicleEntries: ChronicleEntry[] = [];
  let chronicleKey = "";
  let chronicleFilter: "all" | "major" | "casualty" = "all";
  const filterButtons = new Map<string, HTMLButtonElement>();
  for (const item of [
    { id: "all", label: "全部" },
    { id: "major", label: "重大" },
    { id: "casualty", label: "伤亡" },
  ]) {
    const btn = el("button", { cls: "v3-filter", text: item.label, attrs: { type: "button" } });
    btn.addEventListener("click", () => {
      chronicleFilter = item.id as "all" | "major" | "casualty";
      chronicleKey = "";
      renderChronicle();
      syncFilters();
    });
    filterButtons.set(item.id, btn);
    leftFilters.appendChild(btn);
  }
  function syncFilters(): void {
    for (const [id, btn] of filterButtons) btn.classList.toggle("is-on", id === chronicleFilter);
  }
  syncFilters();

  function renderChronicle(): void {
    const counts = chronicleKindCounts(chronicleEntries);
    const major = chronicleEntries.filter((entry) => entry.importance >= 4 || entry.kind === "major").length;
    clear(leftMeta);
    append(leftMeta,
      el("span", { text: "共 " + chronicleEntries.length + " 条" }),
      el("span", { text: "重大 " + major }),
      el("span", { text: "伤亡 " + (counts.death ?? 0) }),
    );
    const filtered = chronicleEntries.filter((entry) => {
      if (chronicleFilter === "major") return entry.importance >= 4 || entry.kind === "major";
      if (chronicleFilter === "casualty") return entry.kind === "death";
      return true;
    });
    const scrollTop = leftScroll.scrollTop;
    clear(leftScroll);
    if (filtered.length === 0) {
      leftScroll.appendChild(el("p", { cls: "v3-side-empty", text: "编年史尚未开卷。推进时间后，事件与抉择会在这里留下记录。" }));
    } else {
      for (const entry of filtered.slice(0, 120)) {
        const row = el("div", { cls: "v3-entry" + (entry.importance >= 4 || entry.kind === "major" ? " is-major" : "") });
        const head = el("div", { cls: "v3-entry-head" });
        head.appendChild(el("b", { text: Math.round(entry.year) + " 年" }));
        head.appendChild(el("span", { text: entry.kind === "event" ? "事件" : entry.kind === "death" ? "伤亡" : entry.kind === "major" ? "重大" : entry.kind === "disaster" ? "灾害" : "科学" }));
        row.appendChild(head);
        row.appendChild(el("div", { cls: "v3-entry-title", text: entry.title }));
        if (entry.detail) row.appendChild(el("div", { cls: "v3-entry-detail", text: entry.detail }));
        row.addEventListener("click", () => openChronicleFull(entry.id));
        leftScroll.appendChild(row);
      }
    }
    leftScroll.scrollTop = scrollTop;
  }

  leftHead.style.cursor = "pointer";
  leftHead.addEventListener("click", () => openChronicleFull());
  leftOpen.addEventListener("click", () => openChronicleFull());
  // 旧抽屉式完整编年史保留为兜底（不再从主界面入口进入）
  const legacyChronicleDrawer = (): void => {
    openDrawer("CHRONICLE / 编年史", "文明编年史", (body) => {
      if (chronicleEntries.length === 0) {
        body.appendChild(el("p", { cls: "v3-empty", text: "编年史尚未开卷。" }));
        return;
      }
      const list = el("div", { cls: "v3-log-list" });
      for (const entry of chronicleEntries.slice(0, 200)) {
        const row = el("article", { cls: "v3-log-row" });
        const meta = el("div", { cls: "v3-log-meta" });
        meta.appendChild(el("span", { cls: "v3-log-year", text: Math.round(entry.year) + " 年" }));
        meta.appendChild(el("span", { cls: "v3-log-kind", text: entry.kind === "event" ? "事件" : entry.kind === "death" ? "伤亡" : entry.kind === "major" ? "重大" : entry.kind === "disaster" ? "灾害" : "科学" }));
        const text = el("div", { cls: "v3-log-text" });
        text.appendChild(el("b", { text: entry.title }));
        if (entry.detail) text.appendChild(el("span", { text: entry.detail }));
        append(row, meta, text);
        list.appendChild(row);
      }
      body.appendChild(list);
    });
  };
  void legacyChronicleDrawer;

  /* ---------------- event panel ---------------- */
  let eventKey = "";
  function renderEventPanel(view: ViewModel): void {
    const events = view.events;
    const active = events?.active ?? null;
    const history = events?.history ?? [];
    const nextKey = (active?.defId ?? "none") + "|" + history.length + "|" + (events?.pendingCount ?? 0);
    if (nextKey === eventKey) return;
    eventKey = nextKey;
    clear(rightMeta);
    append(rightMeta,
      el("span", { text: "本轮" }),
      el("span", { text: "星历 " + Math.round(view.meta.calendarYear) }),
      el("span", { text: "待决 " + (events?.pendingCount ?? 0) }),
    );
    setText(rightCode, active ? "E-" + String(active.triggerYear).padStart(3, "0") : "E-000");
    clear(eventSlot);
    if (active) {
      const card = el("div", { cls: "v3-event-card" });
      card.appendChild(el("span", { cls: "v3-event-tag", text: active.categoryName + " · " + active.category.toUpperCase() }));
      card.appendChild(el("h3", { text: active.title }));
      card.appendChild(el("p", { text: active.short }));
      card.appendChild(el("div", { cls: "v3-event-rem", text: events?.outcomePending ? "结算中 · 等待报告" : "未处理将按默认选项结算" }));
      const choices = el("div", { cls: "v3-choices" });
      for (const choice of active.choices) {
        const btn = el("button", { cls: "v3-choice", attrs: { type: "button" } });
        if (!choice.available) btn.disabled = true;
        btn.appendChild(el("b", { text: choice.label }));
        btn.appendChild(el("span", { text: choice.description }));
        btn.addEventListener("click", () => shell.api()?.actions.resolveEvent(choice.id));
        choices.appendChild(btn);
      }
      card.appendChild(choices);
      const expand = el("div", { cls: "v3-event-expand", text: "点击事件卡片查看完整档案 →" });
      card.appendChild(expand);
      card.addEventListener("click", (clickEvent) => {
        const target = clickEvent.target as Element | null;
        if (target && target.closest(".v3-choice")) return;
        if (active) openEventModal(active);
      });
      eventSlot.appendChild(card);
    } else {
      const empty = el("div", { cls: "v3-event-empty" });
      empty.appendChild(el("b", { text: "当前无事件" }));
      const last = history.length > 0 ? history[history.length - 1] : null;
      empty.appendChild(el("span", { text: last ? "最近：" + Math.round(last.year) + " 年 · " + last.title : "文明在噪声中继续推进" }));
      eventSlot.appendChild(empty);
    }
    clear(rightLog);
    for (const item of history.slice(-5).reverse()) {
      const row = el("div", { cls: "v3-logrow" });
      row.appendChild(el("span", { cls: "v3-logrow-year", text: String(Math.round(item.year)) }));
      const text = el("div", { cls: "v3-logrow-text" });
      text.appendChild(el("b", { text: item.title }));
      text.appendChild(el("small", { text: item.choiceLabel }));
      row.appendChild(text);
      rightLog.appendChild(row);
    }
    if (history.length === 0) rightLog.appendChild(el("p", { cls: "v3-side-empty", text: "事件簿尚未记录。" }));
  }

  rightOpen.addEventListener("click", () => {
    const history = shell.view()?.events?.history ?? [];
    openDrawer("CODEX / 事件图鉴", "事件图鉴", (body) => {
      body.appendChild(el("p", { cls: "v3-drawer-lead", text: "已解锁 " + history.length + " 条。未经历的事件保持未记录，随着文明推进逐步解锁。" }));
      const list = el("div", { cls: "v3-codex-list" });
      for (const item of history.slice(-80).reverse()) {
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
  });

  /* ---------------- panels toggle ---------------- */
  on(panelsToggle, "click", (event) => {
    event.stopPropagation();
    const hidden = root.classList.toggle("is-panels-hidden");
    setText(panelsToggle, hidden ? "显示侧栏" : "隐藏侧栏");
  });

  /* ---------------- full event window ---------------- */
  const eventModal = el("div", { cls: "v3-event-modal tri-hidden", attrs: { role: "dialog", "aria-modal": "true", "aria-label": "事件档案" } });
  const eventBackdrop = el("div", { cls: "v3-event-backdrop", attrs: { "aria-hidden": "true" } });
  const eventWindow = el("section", { cls: "v3-event-window" });
  const eventWindowHead = el("header", { cls: "v3-event-window-head" });
  const eventWindowKicker = el("span", { cls: "v3-event-window-kicker", text: "EVENT / 事件档案" });
  const eventWindowTitle = el("h2", { cls: "v3-event-window-title", text: "事件" });
  const eventWindowClose = el("button", { cls: "v3-event-window-close", text: "×", attrs: { type: "button", "aria-label": "关闭" } });
  append(eventWindowHead, eventWindowKicker, eventWindowTitle, eventWindowClose);
  const eventWindowBody = el("div", { cls: "v3-event-window-body" });
  const eventWindowFoot = el("footer", { cls: "v3-event-window-foot" });
  append(eventWindow, eventWindowHead, eventWindowBody, eventWindowFoot);
  append(eventModal, eventBackdrop, eventWindow);
  stage.appendChild(eventModal);

  let eventModalDefId: string | null = null;
  function closeEventModal(): void {
    eventModal.classList.add("tri-hidden");
    eventModalDefId = null;
  }
  on(eventBackdrop, "click", closeEventModal);
  on(eventWindowClose, "click", closeEventModal);

  function eventArtSrc(path: string): string {
    if (!path) return "";
    if (/^(https?:|data:)/.test(path)) return path;
    return "./" + path.replace(/^\/+/, "");
  }

  function openEventModal(active: ActiveEventView): void {
    eventModalDefId = active.defId;
    setText(eventWindowTitle, active.title);
    setText(eventWindowKicker, "EVENT / " + active.categoryName + " · 第 " + Math.round(active.triggerYear) + " 年");
    clear(eventWindowBody);
    clear(eventWindowFoot);

    const meta = el("div", { cls: "v3-event-window-meta" });
    meta.appendChild(el("span", { text: active.categoryName }));
    meta.appendChild(el("span", { text: "星历 " + Math.round(active.triggerYear) + " 年" }));
    if (active.subtitle) meta.appendChild(el("span", { text: active.subtitle }));
    eventWindowBody.appendChild(meta);

    const artSrc = eventArtSrc(active.illustration);
    if (artSrc) {
      const art = el("div", { cls: "v3-event-window-art" });
      const img = el("img", { attrs: { src: artSrc, alt: "", loading: "lazy" } });
      img.addEventListener("error", () => {
        art.classList.add("is-missing");
      });
      art.appendChild(img);
      eventWindowBody.appendChild(art);
    }

    const lead = el("p", { cls: "v3-event-window-lead", text: active.short });
    eventWindowBody.appendChild(lead);
    const body = el("div", { cls: "v3-event-window-text" });
    for (const paragraph of (active.longBody ?? active.body).split(/\n{2,}/)) {
      if (paragraph.trim()) body.appendChild(el("p", { text: paragraph.trim() }));
    }
    eventWindowBody.appendChild(body);
    if (active.flavor) eventWindowBody.appendChild(el("blockquote", { cls: "v3-event-window-flavor", text: active.flavor }));

    const choiceHead = el("div", { cls: "v3-event-window-choicehead" });
    choiceHead.appendChild(el("span", { text: "抉择 / DECISION" }));
    choiceHead.appendChild(el("em", { text: "选择立即生效并写入编年史" }));
    eventWindowBody.appendChild(choiceHead);

    const choices = el("div", { cls: "v3-event-window-choices" });
    for (const choice of active.choices) {
      const btn = el("button", { cls: "v3-event-window-choice", attrs: { type: "button" } });
      if (!choice.available) btn.disabled = true;
      const head = el("div", { cls: "v3-event-window-choicehead" });
      head.appendChild(el("b", { text: choice.label }));
      if (choice.risk) head.appendChild(el("span", { cls: "v3-event-window-risk", text: choice.risk }));
      btn.appendChild(head);
      btn.appendChild(el("p", { text: choice.description }));
      if (choice.preview.length > 0) {
        const preview = el("div", { cls: "v3-event-window-preview" });
        for (const line of choice.preview.slice(0, 5)) preview.appendChild(el("span", { text: line }));
        btn.appendChild(preview);
      }
      btn.addEventListener("click", () => {
        shell.api()?.actions.resolveEvent(choice.id);
        closeEventModal();
      });
      choices.appendChild(btn);
    }
    eventWindowBody.appendChild(choices);

    eventWindowFoot.appendChild(el("span", { cls: "v3-event-window-code", text: "TRS-EVT-" + String(Math.round(active.triggerYear)).padStart(4, "0") }));
    eventWindowFoot.appendChild(el("span", { text: "Esc 关闭 · 事件结果将写入事件簿与编年史" }));
    eventModal.classList.remove("tri-hidden");
    eventWindowBody.scrollTop = 0;
  }

  /* ---------------- fullscreen chronicle ---------------- */
  const fullPage = el("section", { cls: "v3-fullpage tri-hidden", attrs: { "aria-label": "完整编年史" } });
  const fullHead = el("header", { cls: "v3-full-head" });
  const fullTitleWrap = el("div", { cls: "v3-full-titlewrap" });
  fullTitleWrap.appendChild(el("span", { cls: "v3-full-kicker", text: "CHRONICLE / 编年史 · 完整档案" }));
  fullTitleWrap.appendChild(el("h1", { cls: "v3-full-title", text: "文明编年史" }));
  const fullCounts = el("div", { cls: "v3-full-counts", text: "" });
  const fullClose = el("button", { cls: "v3-full-close", text: "返回主界面 ×", attrs: { type: "button" } });
  append(fullHead, fullTitleWrap, fullCounts, fullClose);
  const fullBody = el("div", { cls: "v3-full-body" });
  const fullInner = el("div", { cls: "v3-full-inner" });
  const fullAside = el("aside", { cls: "v3-full-aside" });
  const fullAsideTitle = el("div", { cls: "v3-full-asidehead", text: "档案索引 / INDEX" });
  const fullFilters = el("div", { cls: "v3-full-filters" });
  const fullAsideMeta = el("div", { cls: "v3-full-asidemeta" });
  append(fullAside, fullAsideTitle, fullFilters, fullAsideMeta);
  const fullList = el("div", { cls: "v3-full-list" });
  append(fullInner, fullAside, fullList);
  fullBody.appendChild(fullInner);
  append(fullPage, fullHead, fullBody);
  stage.appendChild(fullPage);

  let fullFilter: "all" | "major" | "casualty" = "all";
  const fullFilterButtons = new Map<string, HTMLButtonElement>();
  for (const item of [
    { id: "all", label: "全部记录" },
    { id: "major", label: "仅重大" },
    { id: "casualty", label: "仅伤亡" },
  ]) {
    const btn = el("button", { cls: "v3-full-filter", text: item.label, attrs: { type: "button" } });
    btn.addEventListener("click", () => {
      fullFilter = item.id as "all" | "major" | "casualty";
      syncFullFilters();
      renderFullChronicle();
    });
    fullFilterButtons.set(item.id, btn);
    fullFilters.appendChild(btn);
  }
  function syncFullFilters(): void {
    for (const [id, btn] of fullFilterButtons) btn.classList.toggle("is-on", id === fullFilter);
  }
  syncFullFilters();

  function openChronicleFull(focusId?: string): void {
    fullPage.classList.remove("tri-hidden");
    renderFullChronicle(focusId);
  }
  function closeChronicleFull(): void {
    fullPage.classList.add("tri-hidden");
  }
  on(fullClose, "click", closeChronicleFull);
  const onFullKey = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    if (!eventModal.classList.contains("tri-hidden")) {
      event.preventDefault();
      closeEventModal();
      return;
    }
    if (!fullPage.classList.contains("tri-hidden")) {
      event.preventDefault();
      closeChronicleFull();
    }
  };
  if (typeof window !== "undefined") window.addEventListener("keydown", onFullKey);

  function renderFullChronicle(focusId?: string): void {
    const counts = chronicleKindCounts(chronicleEntries);
    const major = chronicleEntries.filter((entry) => entry.importance >= 4 || entry.kind === "major").length;
    setText(fullCounts, "共 " + chronicleEntries.length + " 条 · 重大 " + major + " · 伤亡 " + (counts.death ?? 0) + " · END OF RECORD");
    setText(fullAsideMeta,
      "共 " + chronicleEntries.length + " 条记录。按星历倒序排列；点击左侧编年史任意条目可回到此处定位。");
    const filtered = chronicleEntries.filter((entry) => {
      if (fullFilter === "major") return entry.importance >= 4 || entry.kind === "major";
      if (fullFilter === "casualty") return entry.kind === "death";
      return true;
    });
    clear(fullList);
    if (filtered.length === 0) {
      fullList.appendChild(el("p", { cls: "v3-full-empty", text: "编年史尚未开卷。推进时间后，事件与抉择会在这里留下记录。" }));
      return;
    }
    for (const entry of filtered.slice(0, 300)) {
      const row = el("article", { cls: "v3-full-entry" + (entry.importance >= 4 || entry.kind === "major" ? " is-major" : "") });
      row.dataset.entryId = entry.id;
      const left = el("div", { cls: "v3-full-entry-meta" });
      left.appendChild(el("span", { cls: "v3-full-entry-year", text: Math.round(entry.year) + " 年" }));
      left.appendChild(el("span", { cls: "v3-full-entry-kind", text: entry.kind === "event" ? "事件" : entry.kind === "death" ? "伤亡" : entry.kind === "major" ? "重大" : entry.kind === "disaster" ? "灾害" : "科学" }));
      const text = el("div", { cls: "v3-full-entry-text" });
      text.appendChild(el("h3", { text: entry.title }));
      if (entry.detail) text.appendChild(el("p", { text: entry.detail }));
      append(row, left, text);
      fullList.appendChild(row);
    }
    if (focusId) {
      window.setTimeout(() => {
        const nodes = fullList.querySelectorAll<HTMLElement>(".v3-full-entry");
        for (const node of Array.from(nodes)) {
          if (node.dataset.entryId === focusId) {
            node.scrollIntoView({ block: "center" });
            node.classList.add("is-focus");
            break;
          }
        }
      }, 0);
    }
  }

  /* ---------------- scale ---------------- */
  root.appendChild(stage);
  const applyScale = (): void => {
    const w = root.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1600);
    const h = root.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 900);
    const scale = Math.min(w / 1600, h / 900);
    stage.style.setProperty("--v3-scale", String(Math.max(0.2, Math.min(2.4, scale))));
  };
  applyScale();
  if (typeof window !== "undefined") window.addEventListener("resize", applyScale);

  /* ---------------- update ---------------- */
  function fmt(value: number, digits = 0): string {
    if (!Number.isFinite(value)) return "—";
    return value.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
  }

  function update(view: ViewModel): void {
    const meta = view.meta;
    root.classList.toggle("is-paused", meta.paused);
    setText(dialHint, meta.paused ? "已暂停 · 点击表盘继续" : "点击表盘 · 旋转一周后暂停");
    pauseBadge.classList.toggle("tri-hidden", !meta.paused);
    setText(datumRefs.round.value, "01");
    setText(datumRefs.round.sub, "第 1 轮文明");
    setText(datumRefs.era.value, "E" + meta.era);
    setText(datumRefs.era.sub, view.civ.era.name);
    setText(datumRefs.year.value, fmt(Math.round(meta.calendarYear)));
    setText(datumRefs.year.sub, "公元后 " + Math.round(meta.calendarYear) + " 年");
    setText(datumRefs.stability.value, fmt(Math.round(view.civ.stability.value)));
    setText(datumRefs.stability.sub, view.civ.stability.label);
    const food = view.resources.find((r) => r.id === "food");
    setText(datumRefs.food.value, food ? fmt(Math.round(food.amount)) : "—");
    setText(datumRefs.food.sub, food ? "可支撑 " + fmt(food.amount / Math.max(1, food.consumed || 1), 1) + " 年" : "储备");
    const population = view.civ.population.total;
    setText(datumRefs.population.value, population >= 10000 ? fmt(population / 10000, 2) + "万" : fmt(Math.round(population)));
    setText(datumRefs.population.sub, "较上年 " + (view.civ.population.growthPerYear >= 0 ? "+" : "") + fmt((view.civ.population.growthPerYear / Math.max(1, population)) * 100, 1) + "%");
    const unlocked = view.resources.filter((r) => !r.locked);
    const avg = unlocked.length === 0 ? 0 : unlocked.reduce((sum, r) => sum + r.ratio, 0) / unlocked.length;
    setText(datumRefs.resource.value, fmt(Math.round(avg * 100)) + "%");
    setText(datumRefs.resource.sub, "相对值 · " + unlocked.length + " 类");

    const chaotic = view.environment.tempC < -15 || view.environment.tempC > 55;
    setText(eraText, chaotic ? "乱纪元" : "恒纪元");
    setText(eraEn, chaotic ? "CHAOTIC ERA" : "STABLE ERA");
    eraChip.classList.toggle("is-chaotic", chaotic);

    const entries = deriveChronicleFromView(view);
    chronicleEntries = entries;
    const signature = chronicleSignature(entries) + "|" + chronicleFilter;
    if (signature !== chronicleKey) {
      chronicleKey = signature;
      renderChronicle();
    }

    renderEventPanel(view);
    if (eventModalDefId) {
      const stillActive = view.events?.active?.defId ?? null;
      if (stillActive !== eventModalDefId) closeEventModal();
    }

    for (const btn of speedButtons) {
      const index = Number(btn.dataset.speed);
      btn.classList.toggle("is-active", !meta.paused && index === meta.speedIndex);
    }
    setText(mastFile, "档案编号 TRS-EC-" + String(1000 + meta.turn).slice(-4));
  }

  function destroy(): void {
    if (typeof window !== "undefined") window.removeEventListener("resize", applyScale);
    if (typeof window !== "undefined") window.removeEventListener("keydown", onFullKey);
    root.remove();
  }

  return { el: root, update, destroy };
}
