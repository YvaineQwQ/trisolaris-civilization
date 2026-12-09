/**
 * v3 主界面「黑白档案 · 表盘」。
 *
 * 中央表盘（点击旋转一周后暂停）、八枚等分环形功能键（顶部数据窗格闭合大圆）、
 * 左右常驻档案栏（编年史 / 事件）、可隐藏侧栏、时间流速浮层。
 * 只读取 ViewModel；所有状态修改通过 shell.api().actions。
 */
import type { ActiveEventView, EventChoiceView, EventHistoryView, ViewModel } from "../game/viewTypes";
import type { GameShell } from "./types";
import { append, clear, el, on, setText } from "./dom";
import { deriveChronicleFromView, chronicleSignature, chronicleKindCounts } from "../events/chronicle";
import type { ChronicleEntry } from "../events/chronicle";
import { TIME_SPEEDS, TURN_YEARS } from "../core/constants";
import { speedStressFor } from "../core/balance";
import { ERA_CHAOTIC_TEMP_HIGH, ERA_CHAOTIC_TEMP_LOW, eraMultipliers } from "../environment/era";
import { inheritRatioForGrade } from "../civilization/cycle";
import { causeAccentVar } from "../civilization/cycle-causes";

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
const DATUM_R = 372;
const LOAD_BLOCKS = 100;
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
  /** Present for keys that open a page and therefore play the 0-100% readout. */
  pageTitle?: string;
  pageEn?: string;
  action: () => void;
}

type DataTab = "year" | "stability" | "food" | "population" | "resource";

interface DatumRef {
  root: HTMLElement;
  value: HTMLElement;
  sub: HTMLElement;
}

/** 事件选项净倾向：增益=绿 / 减益=红 / 中性=灰（用于左侧色条）。 */
function choiceTone(choice: EventChoiceView): "gain" | "loss" | "neutral" {
  let score = 0;
  for (const effect of choice.effects ?? []) {
    if (effect.tone === "gain") score += 1;
    else if (effect.tone === "loss") score -= 1;
  }
  return score > 0 ? "gain" : score < 0 ? "loss" : "neutral";
}

/** 选项的量化效果 chip：最多 3 条，按 tone 上色。 */
function choiceEffectChips(choice: EventChoiceView): HTMLElement[] {
  const chips: HTMLElement[] = [];
  for (const effect of (choice.effects ?? []).slice(0, 4)) {
    if (effect.kind === "flag" || effect.delta == null || !Number.isFinite(effect.delta)) continue;
    const value = Math.round(effect.delta * 10) / 10;
    chips.push(el("span", {
      cls: "v3-eff is-" + effect.tone,
      text: effect.label + " " + (value > 0 ? "+" : "") + value + effect.unit,
    }));
    if (chips.length >= 3) break;
  }
  return chips;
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
    { key: "stability", deg: 0, en: "STAB. / 稳定度" },
    { key: "food", deg: 12.7, en: "FOOD / 食物" },
    { key: "population", deg: 25.3, en: "POP. / 人口" },
    { key: "resource", deg: 38, en: "RES. / 资源" },
  ];
  for (const item of datums) {
    const pos = polar(item.deg, DATUM_R);
    const box = el("div", {
      cls: "v3-datum",
      attrs: { role: "button", tabindex: "0", title: "点击查看详细数据", "aria-label": item.en + " 详细数据" },
    });
    box.dataset.datum = item.key;
    box.style.left = pos.x + "px";
    box.style.top = pos.y + 4 + "px";
    const value = el("div", { cls: "v3-datum-value", text: "—" });
    const label = el("div", { cls: "v3-datum-label", text: item.en });
    const sub = el("div", { cls: "v3-datum-sub", text: "" });
    append(box, value, label, sub);
    const cue = el("span", { cls: "v3-datum-cue", text: "详情 ↗" });
    box.appendChild(cue);
    const openDetail = (): void => openDataModal(dataTabForDatum(item.key));
    on(box, "click", openDetail);
    on(box, "keydown", (event) => {
      const key = (event as KeyboardEvent).key;
      if (key === "Enter" || key === " ") {
        event.preventDefault();
        openDetail();
      }
    });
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
    { deg: 297.25, half: 16.75, idx: "01", label: "观测", en: "OBSERVATION", pageTitle: "天文观测台", pageEn: "OBSERVATION", icon: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", action: () => shell.openModal("observatory") },
    { deg: 263.75, half: 16.75, idx: "02", label: "科技", en: "TECHNOLOGY", pageTitle: "科技树", pageEn: "TECHNOLOGY", icon: "M9 3h6M10 3v6l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3", action: () => shell.openModal("research") },
    { deg: 230.25, half: 16.75, idx: "03", label: "建筑", en: "CONSTRUCTION", pageTitle: "建造终端", pageEn: "CONSTRUCTION", icon: "M4 21V9l8-5 8 5v12M8 21v-6h8v6M9 9h.01M15 9h.01", action: () => shell.openModal("build") },
    { deg: 129.75, half: 16.75, idx: "04", label: "政治", en: "POLITICS", pageTitle: "政治终端", pageEn: "POLITICS", icon: "M4 21h16M6 21V9m4 12V9m4 12V9m4 12V9M3 9l9-5 9 5", action: () => shell.openModal("politics") },
    { deg: 96.25, half: 16.75, idx: "05", label: "编年史", en: "CHRONICLE", pageTitle: "文明编年史", pageEn: "CHRONICLE", icon: "M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2zM8 7h8M8 11h8M8 15h5", action: () => openChronicleFull() },
    { deg: 62.75, half: 16.75, idx: "06", label: "设置", en: "SETTINGS", pageTitle: "系统设置", pageEn: "SETTINGS", icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2", action: () => shell.openModal("settings") },
    { deg: 196.75, half: 16.75, idx: "07", label: "模拟存档", en: "SIMULATION SAVE", pageTitle: "模拟存档", pageEn: "SIMULATION SAVE", icon: "M5 3h11l3 3v15H5zM8 3v6h8M8 14h8M8 18h5", action: () => shell.openModal("saves") },
    { deg: 163.25, half: 16.75, idx: "08", label: "时间流速", en: "TIME · 1×", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2", action: () => toggleSpeedPanel() },
  ];
  const keyEls = new Map<string, SVGElement>();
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
    keyEls.set(spec.idx, g);
    on(g, "click", () => activateKey(spec));
    on(g, "keydown", (event) => {
      const key = (event as KeyboardEvent).key;
      if (key === "Enter" || key === " ") {
        event.preventDefault();
        activateKey(spec);
      }
    });
    keysSvg.appendChild(g);
  }

  /* ---------------- loading progress ring (between dial and keys) ---------------- */
  const RING_LOAD_IN = 306;
  const RING_LOAD_OUT = 324;
  const loadRingG = svg("g", { class: "v3-load-ring" });
  const loadBlockEls: SVGRectElement[] = [];
  for (let i = 0; i < LOAD_BLOCKS; i += 1) {
    const rect = svg("rect", {
      x: CX - 4.1,
      y: CY - RING_LOAD_OUT,
      width: 8.2,
      height: RING_LOAD_OUT - RING_LOAD_IN,
      rx: 0,
      class: "v3-load-block",
      transform: "rotate(" + (i * (360 / LOAD_BLOCKS)) + " " + CX + " " + CY + ")",
    }) as SVGRectElement;
    loadBlockEls.push(rect);
    loadRingG.appendChild(rect);
  }
  const loadLead = svg("line", {
    x1: CX, y1: CY - RING_LOAD_OUT - 4, x2: CX, y2: CY - RING_LOAD_IN + 4,
    class: "v3-load-lead",
  });
  loadRingG.appendChild(loadLead);
  ringSvg.appendChild(loadRingG);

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
  const dialHint = el("div", { cls: "v3-dial-hint", text: "点击表盘 · 读取数据后暂停" });
  const panelsToggle = el("button", { cls: "v3-panels-toggle", text: "隐藏侧栏", attrs: { type: "button" } });
  const pauseBadge = el("div", { cls: "v3-pause-badge tri-hidden" });
  pauseBadge.appendChild(el("i"));
  pauseBadge.appendChild(el("span", { text: "已暂停" }));
  pauseBadge.appendChild(el("em", { text: "PAUSED" }));
  const loader = el("div", {
    cls: "v3-loader",
    attrs: {
      "aria-hidden": "true",
      role: "progressbar",
      "aria-valuemin": "0",
      "aria-valuemax": "100",
      "aria-valuenow": "0",
      "aria-live": "polite",
      "aria-label": "读取模拟数据",
    },
  });
  const loaderKicker = el("div", { cls: "v3-loader-kicker", text: "SIMULATION DATA · READOUT" });
  const loaderLabel = el("div", { cls: "v3-loader-label", text: "正在读取模拟数据：" });
  const loaderPctRow = el("div", { cls: "v3-loader-pctrow" });
  const loaderPct = el("span", { cls: "v3-loader-pct", text: "000" });
  const loaderSign = el("span", { cls: "v3-loader-sign", text: "%" });
  append(loaderPctRow, loaderPct, loaderSign);
  const loaderRule = el("div", { cls: "v3-loader-rule" });
  const loaderTarget = el("div", { cls: "v3-loader-target", text: "TARGET · 观测 / OBSERVATION" });
  const loaderFoot = el("div", { cls: "v3-loader-foot", text: "EPOCH CONTINUITY COUNCIL · ARCHIVE ACCESS" });
  append(loader, loaderKicker, loaderLabel, loaderPctRow, loaderRule, loaderTarget, loaderFoot);
  discInner.appendChild(loader);
  append(discInner, dialTitle, dialEn, dialHint, pauseBadge, panelsToggle);
  append(disc, discInner);
  rotor.appendChild(disc);
  stage.appendChild(rotor);
  // put emblem first inside disc
  discInner.insertBefore(discInner.querySelector("img")!, dialTitle);

  let loading = false;
  let loadRaf = 0;
  let loadFinishTimer = 0;
  let lastFillCount = -1;

  function shortestAngle(deg: number): number {
    return ((deg + 540) % 360) - 180;
  }

  function setLoadProgress(pct: number): void {
    const value = Math.max(0, Math.min(100, pct));
    const count = Math.round(value);
    setText(loaderPct, String(count).padStart(3, "0"));
    loader.setAttribute("aria-valuenow", String(count));
    if (count !== lastFillCount) {
      for (let i = 0; i < loadBlockEls.length; i += 1) {
        loadBlockEls[i].classList.toggle("is-filled", i < count);
      }
      lastFillCount = count;
    }
    loadLead.setAttribute("transform", "rotate(" + (value * 3.6) + " " + CX + " " + CY + ")");
  }

  function resetLoadRing(): void {
    lastFillCount = -1;
    setLoadProgress(0);
    root.style.removeProperty("--load-rotate");
  }

  interface LoadOptions {
    mode: "page" | "pause" | "resume";
    label: string;
    target: string;
    duration: number;
    rotate: number;
    done: () => void;
  }

  function startLoading(options: LoadOptions): void {
    if (loading) return;
    loading = true;
    root.classList.add("is-loading");
    root.dataset.loadMode = options.mode;
    root.style.setProperty("--load-rotate", options.rotate + "deg");
    root.style.setProperty("--load-dur", (REDUCED?.matches ? Math.min(320, options.duration) : options.duration) + "ms");
    setText(loaderLabel, options.label);
    setText(loaderTarget, options.target);
    setText(loaderKicker, options.mode === "pause"
      ? "SIMULATION STATE · PAUSING"
      : options.mode === "resume"
        ? "SIMULATION STATE · RESUMING"
        : "SIMULATION DATA · READOUT");
    loader.setAttribute("aria-hidden", "false");
    loader.setAttribute("aria-label", options.label.replace(/[：:]$/, "") + " " + options.target.replace(/^TARGET · /, ""));
    loader.setAttribute("aria-valuenow", "0");
    loading = true;
    resetLoadRing();
    const started = typeof performance !== "undefined" ? performance.now() : Date.now();
    const duration = REDUCED?.matches ? Math.min(320, options.duration) : options.duration;
    const frame = (now: number): void => {
      const t = Math.min(1, (now - started) / Math.max(1, duration));
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setLoadProgress(eased * 100);
      if (t < 1) {
        loadRaf = window.requestAnimationFrame(frame);
      } else {
        setLoadProgress(100);
        loadFinishTimer = window.setTimeout(() => {
          loading = false;
          loader.setAttribute("aria-hidden", "true");
          root.classList.remove("is-loading");
          keyEls.forEach((node) => node.classList.remove("is-reading-key"));
          resetLoadRing();
          options.done();
        }, REDUCED?.matches ? 60 : 120);
      }
    };
    loadRaf = window.requestAnimationFrame(frame);
  }

  function activateKey(spec: KeySpec): void {
    if (loading) return;
    if (!spec.pageTitle) {
      root.classList.add("is-key-pulse");
      window.setTimeout(() => root.classList.remove("is-key-pulse"), 240);
      spec.action();
      return;
    }
    const keyNode = keyEls.get(spec.idx);
    if (keyNode) {
      keyEls.forEach((node) => node.classList.remove("is-reading-key"));
      keyNode.classList.add("is-reading-key");
    }
    startLoading({
      mode: "page",
      label: "正在读取模拟数据：",
      target: "TARGET · " + spec.idx + " " + spec.label + " / " + (spec.pageEn ?? spec.en),
      duration: 1050,
      rotate: shortestAngle(spec.deg),
      done: spec.action,
    });
  }

  function togglePauseByDial(): void {
    const api = shell.api();
    if (!api || loading) return;
    const view = shell.view();
    const paused = view?.meta.paused ?? false;
    if (paused) {
      const activeEvent = view?.events?.active ?? null;
      if (activeEvent) {
        openEventModal(activeEvent);
        shell.notify("有未处理的待决事件，处理完后模拟会自动继续", "warn");
        return;
      }
      /* 结算倒计时按真实时间推进，即使暂停也会到期；
         以前这里直接 return，导致读档后带着 pendingOutcome 就永远解不开暂停。 */
      if (view?.events?.outcomePending) {
        shell.notify("事件结算报告将在继续后送达", "info");
      }
      startLoading({
        mode: "resume",
        label: "正在恢复模拟数据：",
        target: "TARGET · 恢复运行 / RESUME",
        duration: 550,
        rotate: 90,
        done: () => {
          const current = shell.view();
          if (!current) return;
          /* Speed 0 is the "paused" speed preset: togglePause() alone would leave
             the clock at 0× and the game would look stuck. Restore 1× instead. */
          if (current.meta.speedIndex === 0) shell.api()?.actions.setSpeedIndex(2);
          else if (current.meta.paused) shell.api()?.actions.togglePause();
        },
      });
      return;
    }
    startLoading({
      mode: "pause",
      label: "正在中止模拟：",
      target: "TARGET · 中止模拟 / PAUSE",
      duration: 1150,
      rotate: 360,
      done: () => {
        if (!shell.view()?.meta.paused) shell.api()?.actions.togglePause();
      },
    });
  }
  on(rotor, "click", togglePauseByDial);
  on(rotor, "keydown", (event) => {
    const key = (event as KeyboardEvent).key;
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      event.stopPropagation();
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
  const leftTimeline = el("button", { cls: "v3-openlink", attrs: { type: "button" } });
  leftTimeline.appendChild(el("span", { text: "文明史时间轴" }));
  leftTimeline.appendChild(el("i", { text: "→" }));
  const leftFoot = el("div", { cls: "v3-pfoot" });
  append(leftFoot, el("span", { text: "END OF RECORD" }), el("span", { text: "PAGE 02 / 06" }));
  append(leftInner, leftHead, leftMeta, leftFilters, leftScroll, leftOpen, leftTimeline, leftFoot);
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
  append(foot, el("span", { text: "OBSERVATION STATION 01" }), el("span", { text: "v1.9.0 · END OF RECORD" }));
  stage.appendChild(foot);

  /* ---------------- mobile dial（≤960px 生效：环形键 + 中心盘） ---------------- */
  const mobileDial = el("div", { cls: "v3-mobile-dial", attrs: { role: "group", "aria-label": "功能导航" } });
  const mdRotor = el("div", { cls: "v3-md-rotor", attrs: { "aria-hidden": "true" } });
  mobileDial.appendChild(mdRotor);
  const mdDisc = el("button", {
    cls: "v3-md-disc",
    attrs: { type: "button", "aria-label": "暂停或继续模拟" },
  });
  const mdTitle = el("b", { text: "三体纪元" });
  const mdMeta = el("span", { text: "E1 · 星历 0 年" });
  const mdState = el("i", { text: "运行中" });
  append(mdDisc, mdTitle, mdMeta, mdState);
  on(mdDisc, "click", () => shell.api()?.actions.togglePause());
  mobileDial.appendChild(mdDisc);
  keys.forEach((spec, index) => {
    const btn = el("button", {
      cls: "v3-md-key",
      attrs: { type: "button", "aria-label": spec.label, title: spec.label },
    });
    btn.style.setProperty("--a", String(index * 45 - 90) + "deg");
    btn.appendChild(el("b", { text: spec.label }));
    btn.appendChild(el("span", { text: spec.idx }));
    on(btn, "click", () => activateKey(spec));
    mobileDial.appendChild(btn);
  });
  stage.appendChild(mobileDial);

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
  const speedTitle = el("span", { cls: "v3-speed-title", text: "时间流速 / TIME" });
  speedPanel.appendChild(speedTitle);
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
      if (active.chainStage > 1) {
        card.appendChild(el("span", { cls: "v3-event-chain", text: "事件链 · 第 " + active.chainStage + " 幕" }));
      }
      card.appendChild(el("h3", { text: active.title }));
      card.appendChild(el("p", { text: active.short }));
      card.appendChild(el("div", { cls: "v3-event-rem", text: events?.outcomePending ? "结算中 · 等待报告" : "未处理将按默认选项结算" }));
      /* 与大窗保持一致：先在侧栏选中，再点“执行此选择”才真正结算。 */
      const choices = el("div", { cls: "v3-choices", attrs: { role: "group", "aria-label": "事件决策" } });
      let selected: EventChoiceView | null = null;
      const choiceButtons: HTMLButtonElement[] = [];
      const confirm = el("button", {
        cls: "v3-choice-confirm",
        text: "请先选择一项行动",
        attrs: { type: "button", disabled: "true" },
      });
      const syncChoice = (): void => {
        for (const node of choiceButtons) {
          const on = node.dataset.choiceId === selected?.id;
          node.classList.toggle("is-selected", on);
          node.setAttribute("aria-pressed", on ? "true" : "false");
        }
        const ready = Boolean(selected);
        confirm.disabled = !ready;
        setText(confirm, ready ? "执行此选择 · " + (selected?.label ?? "") : "请先选择一项行动");
      };
      for (const choice of active.choices) {
        const btn = el("button", { cls: "v3-choice", attrs: { type: "button", "aria-pressed": "false" } });
        btn.dataset.choiceId = choice.id;
        btn.classList.add("is-" + choiceTone(choice));
        if (!choice.available) {
          btn.disabled = true;
          btn.setAttribute("aria-disabled", "true");
          btn.setAttribute("title", "当前条件不满足");
        }
        btn.appendChild(el("b", { text: choice.label }));
        btn.appendChild(el("span", { text: choice.description }));
        const chips = choiceEffectChips(choice);
        if (chips.length > 0) {
          const row = el("div", { cls: "v3-choice-effs" });
          for (const chip of chips) row.appendChild(chip);
          btn.appendChild(row);
        }
        btn.addEventListener("click", () => {
          if (!choice.available) return;
          selected = choice;
          syncChoice();
          confirm.focus();
        });
        choiceButtons.push(btn);
        choices.appendChild(btn);
      }
      const confirmRow = el("div", { cls: "v3-choice-confirmrow" });
      confirmRow.appendChild(confirm);
      confirm.addEventListener("click", () => {
        if (!selected?.available) return;
        const choice = selected;
        selected = null;
        syncChoice();
        shell.api()?.actions.resolveEvent(choice.id);
      });
      card.appendChild(choices);
      card.appendChild(confirmRow);
      const expand = el("div", { cls: "v3-event-expand", text: "点击事件卡片查看完整档案 →" });
      card.appendChild(expand);
      card.addEventListener("click", (clickEvent) => {
        const target = clickEvent.target as Element | null;
        if (target && target.closest(".v3-choice, .v3-choice-confirmrow")) return;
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
      const row = el("div", {
        cls: "v3-logrow",
        attrs: { role: "button", tabindex: "0", title: "查看这次选择的结算结果" },
      });
      row.appendChild(el("span", { cls: "v3-logrow-year", text: String(Math.round(item.year)) }));
      const text = el("div", { cls: "v3-logrow-text" });
      text.appendChild(el("b", { text: item.title }));
      text.appendChild(el("small", { text: item.choiceLabel }));
      row.appendChild(text);
      const open = (): void => openEventRecord(item);
      on(row, "click", open);
      on(row, "keydown", (event) => {
        const key = (event as KeyboardEvent).key;
        if (key === "Enter" || key === " ") {
          event.preventDefault();
          open();
        }
      });
      rightLog.appendChild(row);
    }
    if (history.length === 0) rightLog.appendChild(el("p", { cls: "v3-side-empty", text: "事件簿尚未记录。" }));
  }

  rightOpen.addEventListener("click", () => {
    const history = shell.view()?.events?.history ?? [];
    openDrawer("CODEX / 事件图鉴", "事件图鉴", (body) => {
      body.appendChild(el("p", { cls: "v3-drawer-lead", text: "已解锁 " + history.length + " 条。未经历的事件保持未记录，随着文明推进逐步解锁。" }));
      const upcoming = shell.view()?.events?.upcomingChains ?? [];
      if (upcoming.length > 0) {
        body.appendChild(el("p", { cls: "v3-drawer-lead", text: "待续事件链 / UPCOMING · 已排期、尚未落地的一幕" }));
        const chainList = el("div", { cls: "v3-chain-list" });
        for (const chain of upcoming) {
          chainList.appendChild(el("div", {
            cls: "v3-chain-row",
            text: "第 " + chain.stage + " 幕 · " + chain.label + " · 约第 " + Math.round(chain.dueTurn) + " 回合",
          }));
        }
        body.appendChild(chainList);
      }
      const codex = shell.view()?.events?.codex ?? [];
      if (codex.length > 0) {
        body.appendChild(el("p", { cls: "v3-drawer-lead", text: "已解锁统计 / CODEX · 见过 / 抉择 / 分支" }));
        const stats = el("div", { cls: "v3-codex-stats" });
        for (const entry of codex) {
          const row = el("div", { cls: "v3-codex-stat" });
          row.appendChild(el("b", { text: entry.title }));
          row.appendChild(el("span", {
            text: "见过 " + entry.seen + " 次 · 抉择 " + entry.chosen + " 次 · 分支 " + entry.branches + " 条",
          }));
          if (entry.branchLabels.length > 0) row.title = entry.branchLabels.join(" / ");
          stats.appendChild(row);
        }
        body.appendChild(stats);
      }
      const chains = shell.view()?.events?.chains ?? [];
      if (chains.length > 0) {
        body.appendChild(el("p", { cls: "v3-drawer-lead", text: "事件链档案 / CHAINS · 同一链根的多幕记录" }));
        const archive = el("div", { cls: "v3-chain-archive" });
        for (const chain of chains.slice(0, 6)) {
          const row = el("div", { cls: "v3-chain-archive-row" });
          row.appendChild(el("b", { text: chain.title }));
          const track = el("div", { cls: "v3-chain-archive-track" });
          for (const stage of chain.stages) {
            track.appendChild(el("span", { text: "第 " + stage.stage + " 幕 · " + stage.title }));
          }
          row.appendChild(track);
          archive.appendChild(row);
        }
        body.appendChild(archive);
      }
      const list = el("div", { cls: "v3-codex-list" });
      for (const item of history.slice(-80).reverse()) {
        const row = el("div", {
          cls: "v3-codex-row",
          attrs: { role: "button", tabindex: "0", title: "查看这次选择的结算结果" },
        });
        row.appendChild(el("span", { cls: "v3-codex-year", text: Math.round(item.year) + " 年" }));
        const text = el("div", { cls: "v3-codex-text" });
        text.appendChild(el("b", { text: (item.chainStage > 1 ? "第 " + item.chainStage + " 幕 · " : "") + item.title }));
        text.appendChild(el("span", { text: item.choiceLabel + " · " + item.outcome }));
        row.appendChild(text);
        const open = (): void => {
          closeDrawer();
          openEventRecord(item);
        };
        on(row, "click", open);
        on(row, "keydown", (event) => {
          const key = (event as KeyboardEvent).key;
          if (key === "Enter" || key === " ") {
            event.preventDefault();
            open();
          }
        });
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

  /* ---------------- shared overlay transitions ---------------- */
  const overlayTimers: number[] = [];
  function overlayLater(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      const index = overlayTimers.indexOf(id);
      if (index >= 0) overlayTimers.splice(index, 1);
      fn();
    }, ms);
    overlayTimers.push(id);
  }
  function showOverlay(node: HTMLElement): void {
    node.classList.remove("tri-hidden", "is-closing", "is-opening");
    void node.offsetWidth;
    node.classList.add("is-opening");
    overlayLater(() => node.classList.remove("is-opening"), 420);
  }
  function hideOverlay(node: HTMLElement, done?: () => void): void {
    if (node.classList.contains("tri-hidden")) {
      done?.();
      return;
    }
    node.classList.add("is-closing");
    overlayLater(() => {
      node.classList.add("tri-hidden");
      node.classList.remove("is-closing");
      done?.();
    }, REDUCED?.matches ? 40 : 190);
  }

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
  let eventSelectedChoice: string | null = null;
  let eventConfirmButton: HTMLButtonElement | null = null;
  let eventChoiceButtons: HTMLButtonElement[] = [];
  let eventForecastBody: HTMLElement | null = null;

  function closeEventModal(): void {
    const defId = eventModalDefId;
    eventModalDefId = null;
    eventSelectedChoice = null;
    hideOverlay(eventModal, () => {
      if (eventModalDefId === null && defId) clear(eventWindowBody);
    });
  }
  on(eventBackdrop, "click", closeEventModal);
  on(eventWindowClose, "click", closeEventModal);

  function eventArtSrc(path: string): string {
    if (!path) return "";
    if (/^(https?:|data:)/.test(path)) return path;
    return "./" + path.replace(/^\/+/, "");
  }

  function signedValue(value: number, unit: string): string {
    const abs = Math.abs(value);
    const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : 1;
    const text = abs.toFixed(digits).replace(/\.0$/, "");
    const sign = value > 0 ? "+" : value < 0 ? "−" : "±";
    return sign + text + (unit ? " " + unit : "");
  }

  function rangeText(min: number | null | undefined, max: number | null | undefined, unit: string): string {
    if (min == null && max == null) return "—";
    if (min != null && max != null) {
      const lo = Math.min(min, max);
      const hi = Math.max(min, max);
      if (lo < 0 && hi < 0) return signedValue(hi, unit) + " ~ " + signedValue(lo, unit);
      return signedValue(lo, unit) + " ~ " + signedValue(hi, unit);
    }
    return signedValue((min ?? max) as number, unit);
  }

  function renderEventForecast(choice: EventChoiceView | null): void {
    if (!eventForecastBody) return;
    clear(eventForecastBody);
    if (!choice) {
      eventForecastBody.appendChild(el("p", { cls: "v3-event-window-empty", text: "选择一个行动以查看预期结果。" }));
      return;
    }
    const bands = Array.isArray(choice.bands) ? choice.bands : [];
    if (bands.length === 0) {
      for (const line of choice.preview.slice(0, 8)) {
        eventForecastBody.appendChild(el("div", { cls: "v3-forecast-line", text: line }));
      }
      return;
    }
    const list = el("div", { cls: "v3-forecast-list" });
    for (const band of bands.slice(0, 6)) {
      const item = el("div", { cls: "v3-forecast-item" });
      item.dataset.tone = band.tone ?? "neutral";
      const top = el("div", { cls: "v3-forecast-top" });
      top.appendChild(el("span", { cls: "v3-forecast-name", text: band.label }));
      top.appendChild(el("span", { cls: "v3-forecast-range", text: rangeText(band.deltaMin, band.deltaMax, band.unit) }));
      item.appendChild(top);
      const bottom = el("div", { cls: "v3-forecast-bottom" });
      const beforeText = band.before == null ? "当前 —" : "当前 " + String(Math.round(band.before * 10) / 10);
      const afterText = band.afterMin == null || band.afterMax == null
        ? "结算后 —"
        : "结算后 " + (band.afterMin === band.afterMax
          ? String(Math.round(band.afterMin * 10) / 10)
          : Math.round(band.afterMin * 10) / 10 + " ~ " + Math.round(band.afterMax * 10) / 10);
      bottom.appendChild(el("span", { text: beforeText }));
      bottom.appendChild(el("i", { text: "→" }));
      bottom.appendChild(el("span", { text: afterText }));
      item.appendChild(bottom);
      list.appendChild(item);
    }
    eventForecastBody.appendChild(list);
    if (choice.risk) {
      eventForecastBody.appendChild(el("p", { cls: "v3-forecast-risk", text: "风险 · " + choice.risk }));
    }
    eventForecastBody.appendChild(el("p", { cls: "v3-forecast-note", text: "区间为当前文明状态下的估算，实际结算受上限、科技与事件链修正影响。" }));
  }

  function selectEventChoice(choiceId: string | null): void {
    eventSelectedChoice = choiceId;
    for (const button of eventChoiceButtons) {
      const selected = button.dataset.choiceId === choiceId;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
    if (eventConfirmButton) eventConfirmButton.disabled = choiceId == null;
    const active = shell.view()?.events?.active ?? null;
    const selected = active?.choices.find((item) => item.id === choiceId) ?? null;
    renderEventForecast(selected);
  }

  function openEventModal(active: ActiveEventView): void {
    if (loading) return;
    /* v1.9：事件档案统一走主题层的 eventdoc 弹窗（与线上 v1.7 完全一致）。 */
    shell.openModal("event");
    return;
    eventModalDefId = active.defId;
    eventSelectedChoice = null;
    eventChoiceButtons = [];
    eventConfirmButton = null;
    eventForecastBody = null;
    setText(eventWindowTitle, active.title);
    setText(
      eventWindowKicker,
      "EVENT / " + active.categoryName + " · 第 " + Math.round(active.triggerYear) + " 年"
        + (active.chainStage > 1 ? " · 事件链 第 " + active.chainStage + " 幕" : ""),
    );
    clear(eventWindowBody);
    clear(eventWindowFoot);

    const story = el("div", { cls: "v3-event-story" });
    const side = el("div", { cls: "v3-event-side" });
    const meta = el("div", { cls: "v3-event-window-meta" });
    meta.appendChild(el("span", { text: active.categoryName }));
    meta.appendChild(el("span", { text: "星历 " + Math.round(active.triggerYear) + " 年" }));
    if (active.subtitle) meta.appendChild(el("span", { text: active.subtitle! }));
    story.appendChild(meta);

    const artSrc = eventArtSrc(active.illustration);
    if (artSrc) {
      const art = el("figure", { cls: "v3-event-window-art" });
      const img = el("img", { attrs: { src: artSrc, alt: active.title + " · 事件插图", loading: "lazy" } });
      img.addEventListener("error", () => art.classList.add("is-missing"));
      art.appendChild(img);
      art.appendChild(el("figcaption", { text: "事件插图 / EVENT ILLUSTRATION" }));
      story.appendChild(art);
    }

    const lead = el("p", { cls: "v3-event-window-lead", text: active.short });
    story.appendChild(lead);
    const body = el("div", { cls: "v3-event-window-text" });
    for (const paragraph of (active.longBody ?? active.body).split(/\n{2,}/)) {
      if (paragraph.trim()) body.appendChild(el("p", { text: paragraph.trim() }));
    }
    story.appendChild(body);
    if (active.flavor) story.appendChild(el("blockquote", { cls: "v3-event-window-flavor", text: active.flavor! }));

    const forecast = el("section", { cls: "v3-event-window-forecast" });
    const forecastHead = el("div", { cls: "v3-event-window-choicehead" });
    forecastHead.appendChild(el("span", { text: "预期结果 / EXPECTED OUTCOME" }));
    forecastHead.appendChild(el("em", { text: "选择行动后查看区间" }));
    eventForecastBody = el("div", { cls: "v3-event-window-forecast-body" });
    append(forecast, forecastHead, eventForecastBody);
    side.appendChild(forecast);

    const choiceHead = el("div", { cls: "v3-event-window-choicehead" });
    choiceHead.appendChild(el("span", { text: "行动 / DECISION" }));
    choiceHead.appendChild(el("em", { text: "选中后由底部按钮执行" }));
    side.appendChild(choiceHead);

    const choices = el("div", { cls: "v3-event-window-choices" });
    for (const choice of active.choices) {
      const btn = el("button", {
        cls: "v3-event-window-choice",
        attrs: { type: "button", "aria-pressed": "false" },
      });
      btn.dataset.choiceId = choice.id;
      btn.classList.add("is-" + choiceTone(choice));
      if (!choice.available) btn.disabled = true;
      const head = el("div", { cls: "v3-event-window-choicehead" });
      head.appendChild(el("b", { text: choice.label }));
      if (choice.risk) head.appendChild(el("span", { cls: "v3-event-window-risk", text: choice.risk! }));
      btn.appendChild(head);
      btn.appendChild(el("p", { text: choice.description }));
      const chips = choiceEffectChips(choice);
      if (chips.length > 0) {
        const preview = el("div", { cls: "v3-event-window-preview" });
        for (const chip of chips) preview.appendChild(chip);
        btn.appendChild(preview);
      } else if (choice.preview.length > 0) {
        const preview = el("div", { cls: "v3-event-window-preview" });
        for (const line of choice.preview.slice(0, 5)) preview.appendChild(el("span", { text: line }));
        btn.appendChild(preview);
      }
      btn.addEventListener("click", () => selectEventChoice(choice.id));
      eventChoiceButtons.push(btn);
      choices.appendChild(btn);
    }
    side.appendChild(choices);
    const layout = el("div", { cls: "v3-event-window-layout" });
    append(layout, story, side);
    eventWindowBody.appendChild(layout);

    const code = el("span", { cls: "v3-event-window-code", text: "TRS-EVT-" + String(Math.round(active.triggerYear)).padStart(4, "0") });
    const hint = el("span", { cls: "v3-event-window-hint", text: "Esc 关闭 · 先查看预期结果，再决定行动" });
    const actions = el("div", { cls: "v3-event-window-actions" });
    const defer = el("button", { cls: "v3-event-window-btn is-ghost", text: "稍后处理", attrs: { type: "button" } });
    defer.addEventListener("click", closeEventModal);
    const confirm = el("button", { cls: "v3-event-window-btn is-primary", text: "执行此选择", attrs: { type: "button" } });
    confirm.disabled = true;
    confirm.addEventListener("click", () => {
      if (!eventSelectedChoice) return;
      shell.api()?.actions.resolveEvent(eventSelectedChoice);
      closeEventModal();
    });
    eventConfirmButton = confirm;
    append(actions, defer, confirm);
    append(eventWindowFoot, code, hint, actions);
    const first = active.choices.find((choice) => choice.available) ?? null;
    selectEventChoice(first?.id ?? null);
    showOverlay(eventModal);
    eventWindowBody.scrollTop = 0;
    story.scrollTop = 0;
    side.scrollTop = 0;
  }

  /* ---------------- data detail overlay ---------------- */
  const dataModal = el("div", { cls: "v3-data-modal tri-hidden", attrs: { role: "dialog", "aria-modal": "true", "aria-label": "文明数据档案" } });
  const dataBackdrop = el("div", { cls: "v3-data-backdrop", attrs: { "aria-hidden": "true" } });
  const dataDetailWindow = el("section", { cls: "v3-data-window" });
  const dataHead = el("header", { cls: "v3-data-head" });
  const dataHeadText = el("div", { cls: "v3-data-headtext" });
  dataHeadText.appendChild(el("span", { cls: "v3-data-kicker", text: "CIVILIZATION TELEMETRY / 文明遥测" }));
  dataHeadText.appendChild(el("h2", { cls: "v3-data-title", text: "年度数据档案" }));
  const dataClose = el("button", { cls: "v3-data-close", text: "×", attrs: { type: "button", "aria-label": "关闭" } });
  append(dataHead, dataHeadText, dataClose);
  const dataTabs = el("div", { cls: "v3-data-tabs" });
  const dataBody = el("div", { cls: "v3-data-body" });
  const dataFoot = el("footer", { cls: "v3-data-foot" });
  append(dataDetailWindow, dataHead, dataTabs, dataBody, dataFoot);
  append(dataModal, dataBackdrop, dataDetailWindow);
  stage.appendChild(dataModal);

  const DATA_TABS: { id: DataTab; label: string; en: string }[] = [
    { id: "year", label: "年份", en: "YEAR" },
    { id: "stability", label: "稳定度", en: "STABILITY" },
    { id: "food", label: "食物", en: "FOOD" },
    { id: "population", label: "人口", en: "POPULATION" },
    { id: "resource", label: "资源", en: "RESOURCE" },
  ];
  let dataTab: DataTab = "year";
  let lastDataRenderAt = 0;

  function dataTabForDatum(key: string): DataTab {
    if (key === "stability" || key === "food" || key === "population" || key === "resource") return key;
    return "year";
  }

  function dataTile(label: string, value: string, sub = ""): HTMLElement {
    const tile = el("div", { cls: "v3-data-tile" });
    tile.appendChild(el("span", { cls: "v3-data-tile-label", text: label }));
    tile.appendChild(el("b", { cls: "v3-data-tile-value", text: value }));
    if (sub) tile.appendChild(el("small", { cls: "v3-data-tile-sub", text: sub }));
    return tile;
  }

  function dataBar(label: string, valueText: string, ratio: number, sub = ""): HTMLElement {
    const row = el("div", { cls: "v3-data-bar" });
    const head = el("div", { cls: "v3-data-barhead" });
    head.appendChild(el("span", { text: label }));
    head.appendChild(el("b", { text: valueText }));
    const track = el("div", { cls: "v3-data-bartrack" });
    const fill = el("i");
    fill.style.width = Math.max(0, Math.min(100, ratio * 100)) + "%";
    track.appendChild(fill);
    row.append(head, track);
    if (sub) row.appendChild(el("small", { cls: "v3-data-barsub", text: sub }));
    return row;
  }

  function dataChart(points: { year: number; value: number }[], unit: string): HTMLElement {
    const wrap = el("div", { cls: "v3-data-chart" });
    const valid = points.filter((point) => Number.isFinite(point.value));
    if (valid.length < 2) {
      wrap.appendChild(el("p", { cls: "v3-data-empty", text: "历史样本不足，推进时间后生成曲线。" }));
      return wrap;
    }
    const W = 640;
    const H = 180;
    const padL = 46;
    const padR = 14;
    const padT = 14;
    const padB = 26;
    let min = Math.min(...valid.map((point) => point.value));
    let max = Math.max(...valid.map((point) => point.value));
    if (max - min < 0.001) {
      min -= 1;
      max += 1;
    }
    const xOf = (index: number): number => padL + (index / Math.max(1, valid.length - 1)) * (W - padL - padR);
    const yOf = (value: number): number => padT + (1 - (value - min) / (max - min)) * (H - padT - padB);
    const chart = svg("svg", { viewBox: "0 0 " + W + " " + H, class: "v3-data-svg", "aria-hidden": "true" });
    for (let i = 0; i <= 3; i += 1) {
      const y = padT + (i / 3) * (H - padT - padB);
      chart.appendChild(svg("line", { x1: padL, y1: y, x2: W - padR, y2: y, class: "v3-data-grid" }));
      const val = max - (i / 3) * (max - min);
      const text = svg("text", { x: padL - 8, y: y + 3, class: "v3-data-axis", "text-anchor": "end" });
      text.textContent = val >= 1000 ? (val / 1000).toFixed(1) + "k" : val.toFixed(1);
      chart.appendChild(text);
    }
    const coords = valid.map((point, index) => xOf(index).toFixed(1) + "," + yOf(point.value).toFixed(1));
    chart.appendChild(svg("polyline", { points: coords.join(" "), class: "v3-data-line" }));
    for (const point of [valid[0], valid[valid.length - 1]]) {
      const index = valid.indexOf(point);
      chart.appendChild(svg("circle", { cx: xOf(index), cy: yOf(point.value), r: 2.4, class: "v3-data-dot" }));
    }
    const first = svg("text", { x: padL, y: H - 8, class: "v3-data-axis" });
    first.textContent = Math.round(valid[0].year) + " 年";
    const last = svg("text", { x: W - padR, y: H - 8, class: "v3-data-axis", "text-anchor": "end" });
    last.textContent = Math.round(valid[valid.length - 1].year) + " 年";
    append(chart, first, last);
    wrap.appendChild(chart);
    const legend = el("div", { cls: "v3-data-chartlegend", text: "纵轴 " + unit + " · 横轴 星历年" });
    wrap.appendChild(legend);
    return wrap;
  }

  function renderDataBody(view: ViewModel): void {
    clear(dataBody);
    const history = view.environment.populationHistory;
    if (dataTab === "year") {
      const grid = el("div", { cls: "v3-data-grid" });
      append(grid,
        dataTile("星历年 / YEAR", fmt(Math.round(view.meta.calendarYear))),
        dataTile("文明年 / ELAPSED", fmt(view.meta.year, 1) + " 年"),
        dataTile("回合 / TURN", fmt(view.meta.turn)),
        dataTile("纪元 / ERA", "E" + view.meta.era + " " + view.meta.eraName),
        dataTile("每回合 / STEP", TURN_YEARS + " 年"),
        dataTile("事件 / EVENTS", fmt(view.events?.totalTriggered ?? 0) + " 次"),
        dataTile("文明轮次 / CYCLE", "第 " + view.meta.cycleIndex + " 轮"),
        dataTile(
          "本轮存续 / SURVIVED",
          Math.max(0, Math.round(view.meta.year - view.meta.cycleStartedYear)) + " / " + Math.round(view.meta.cycleTargetYears) + " 年",
        ),
      );
      dataBody.appendChild(grid);
      if (view.meta.cycleRecords.length > 0) {
        dataBody.appendChild(el("h3", { cls: "v3-data-sechead", text: "文明结算 / CYCLE LOG" }));
        const cycleList = el("div", { cls: "v3-data-cyclelist" });
        for (const record of view.meta.cycleRecords) {
          const row = el("div", { cls: "v3-data-cyclerow" });
          row.appendChild(el("b", { cls: "v3-cycle-no", text: "第 " + record.index + " 轮" }));
          row.appendChild(el("span", {
            text: " · 存续 " + Math.round(record.survivedYears) + " 年 · "
              + (record.grade ? record.grade + " · " + (record.points ?? 0) + " 分 · " : "") + record.endReason,
          }));
          cycleList.appendChild(row);
        }
        dataBody.appendChild(cycleList);
      }
      dataBody.appendChild(el("h3", { cls: "v3-data-sechead", text: "纪元进度 / ERA PROGRESS" }));
      dataBody.appendChild(dataBar(
        "E" + view.civ.era.value + " " + view.civ.era.name,
        Math.round(view.civ.era.progress * 100) + "%",
        view.civ.era.progress,
        "下一阶段：" + (view.civ.era.nextThreshold || "——"),
      ));
      if (view.civ.era.requirements.length > 0) {
        const req = el("div", { cls: "v3-data-reqs" });
        for (const item of view.civ.era.requirements) {
          const row = el("div", { cls: "v3-data-req" + (item.met ? " is-met" : "") });
          row.appendChild(el("span", { text: item.label }));
          row.appendChild(el("b", { text: fmt(item.current, 1) + " / " + fmt(item.target, 1) + " " + item.unit }));
          req.appendChild(row);
        }
        dataBody.appendChild(req);
      }
      dataBody.appendChild(el("h3", { cls: "v3-data-sechead", text: "最近记录 / RECENT LOG" }));
      const log = el("div", { cls: "v3-data-log" });
      for (const entry of view.log.slice(0, 8)) {
        const row = el("div", { cls: "v3-data-logrow" });
        row.appendChild(el("span", { text: Math.round(entry.year) + " 年" }));
        row.appendChild(el("p", { text: entry.message }));
        row.dataset.severity = entry.severity;
        log.appendChild(row);
      }
      if (view.log.length === 0) log.appendChild(el("p", { cls: "v3-data-empty", text: "暂无记录。" }));
      dataBody.appendChild(log);
    } else if (dataTab === "stability") {
      const stability = view.civ.stability;
      dataBody.appendChild(dataBar(stability.label, Math.round(stability.value) + " / 100", stability.value / 100, "稳定度低于 35 会触发社会动荡预警。"));
      const grid = el("div", { cls: "v3-data-grid" });
      append(grid,
        dataTile("当前稳定度", Math.round(stability.value) + " / 100"),
        dataTile("状态", stability.label),
        dataTile("因子", stability.factors.length + " 项"),
      );
      dataBody.appendChild(grid);
      dataBody.appendChild(el("h3", { cls: "v3-data-sechead", text: "构成因子 / FACTORS" }));
      const factors = el("div", { cls: "v3-data-factors" });
      for (const factor of stability.factors) {
        factors.appendChild(dataBar(factor.label, Math.round(factor.value) + " / 100", factor.value / 100));
      }
      dataBody.appendChild(factors);
      dataBody.appendChild(el("h3", { cls: "v3-data-sechead", text: "稳定度曲线 / TREND" }));
      dataBody.appendChild(dataChart(history.map((point) => ({ year: point.year, value: point.stability })), "稳定度"));
    } else if (dataTab === "food") {
      const food = view.resources.find((item) => item.id === "food");
      if (!food) {
        dataBody.appendChild(el("p", { cls: "v3-data-empty", text: "食物资源尚未解锁。" }));
        return;
      }
      const annualProduced = food.produced / TURN_YEARS;
      const annualConsumed = food.consumed / TURN_YEARS;
      const annualNet = food.net / TURN_YEARS;
      const yearsLeft = annualConsumed > 0 ? food.amount / annualConsumed : null;
      const grid = el("div", { cls: "v3-data-grid" });
      append(grid,
        dataTile("库存 / STOCK", fmt(Math.round(food.amount)) + " " + food.unit, "容量 " + fmt(Math.round(food.capacity))),
        dataTile("年产 / PRODUCTION", fmt(Math.round(annualProduced), 1) + " / 年", "每回合 " + fmt(food.produced, 2)),
        dataTile("年耗 / CONSUMPTION", fmt(Math.round(annualConsumed), 1) + " / 年", "每回合 " + fmt(food.consumed, 2)),
        dataTile("年净 / NET", (annualNet >= 0 ? "+" : "") + fmt(Math.round(annualNet), 1) + " / 年", "每回合 " + (food.net >= 0 ? "+" : "") + fmt(food.net, 2)),
        dataTile("可支撑 / RESERVE", yearsLeft == null ? "—" : fmt(yearsLeft, 1) + " 年", "按当前年耗估算"),
        dataTile("状态 / STATUS", food.critical ? "告急" : "充足"),
      );
      dataBody.appendChild(grid);
      dataBody.appendChild(dataBar("库存 / CAPACITY", fmt(Math.round(food.amount)) + " / " + fmt(Math.round(food.capacity)), food.ratio, food.description));
      dataBody.appendChild(el("h3", { cls: "v3-data-sechead", text: "人均与产出 / PER CAPITA" }));
      const pop = Math.max(1, view.civ.population.total);
      const per = el("div", { cls: "v3-data-grid" });
      append(per,
        dataTile("人均年耗", fmt(annualConsumed / pop, 2) + " / 人·年", "人口 " + fmt(view.meta.turn > 0 ? view.civ.population.total : 0)),
        dataTile("人口年增长", (view.civ.population.growthPerYear >= 0 ? "+" : "") + fmt(view.civ.population.growthPerYear, 1) + " / 年"),
        dataTile("食物占比", Math.round((annualConsumed / Math.max(1, annualProduced)) * 100) + "%", "消耗 / 产出"),
      );
      dataBody.appendChild(per);
    } else if (dataTab === "population") {
      const pop = view.civ.population;
      const grid = el("div", { cls: "v3-data-grid" });
      append(grid,
        dataTile("总人口 / TOTAL", fmt(pop.total)),
        dataTile("住房 / HOUSING", fmt(pop.housing), "住房比 " + Math.round(pop.housingRatio * 100) + "%"),
        dataTile("年增长 / GROWTH", (pop.growthPerYear >= 0 ? "+" : "") + fmt(pop.growthPerYear, 1) + " / 年"),
        dataTile("劳动力 / WORKFORCE", fmt(pop.workforce)),
        dataTile("岗位 / JOBS", fmt(pop.jobs), "已就业 " + fmt(pop.employed)),
        dataTile("失业率 / IDLE", Math.round(pop.unemploymentRate * 100) + "%"),
      );
      dataBody.appendChild(grid);
      dataBody.appendChild(el("h3", { cls: "v3-data-sechead", text: "人口曲线 / POPULATION TREND" }));
      dataBody.appendChild(dataChart(history.map((point) => ({ year: point.year, value: point.population })), "人口"));
      dataBody.appendChild(dataBar("住房承载", fmt(pop.total) + " / " + fmt(pop.housing), Math.min(1, pop.total / Math.max(1, pop.housing)), "人口超过住房会压低稳定度与增长。"));
    } else {
      const unlocked = view.resources.filter((item) => !item.locked);
      const grid = el("div", { cls: "v3-data-grid" });
      append(grid,
        dataTile("资源种类", fmt(unlocked.length) + " / " + fmt(view.resources.length)),
        dataTile("平均库存率", Math.round((unlocked.reduce((sum, item) => sum + item.ratio, 0) / Math.max(1, unlocked.length)) * 100) + "%"),
        dataTile("告急资源", fmt(unlocked.filter((item) => item.critical).length) + " 项"),
      );
      dataBody.appendChild(grid);
      dataBody.appendChild(el("h3", { cls: "v3-data-sechead", text: "年度产量表 / ANNUAL FLOWS" }));
      const table = el("div", { cls: "v3-data-table" });
      const head = el("div", { cls: "v3-data-trow is-head" });
      append(head,
        el("span", { text: "资源" }),
        el("span", { text: "库存 / 容量" }),
        el("span", { text: "年产" }),
        el("span", { text: "年耗" }),
        el("span", { text: "年净" }),
      );
      table.appendChild(head);
      for (const item of view.resources) {
        const row = el("div", { cls: "v3-data-trow" + (item.locked ? " is-locked" : "") });
        const name = el("span", { cls: "v3-data-rname" });
        name.appendChild(el("b", { text: item.name }));
        name.appendChild(el("small", { text: item.locked ? "E" + item.unlockEra + " 解锁" : item.unit }));
        const stock = el("span", { text: item.locked ? "—" : fmt(Math.round(item.amount)) + " / " + fmt(Math.round(item.capacity)) });
        const produced = el("span", { text: item.locked ? "—" : fmt(Math.round(item.produced / TURN_YEARS), 1) + " / 年" });
        const consumed = el("span", { text: item.locked ? "—" : fmt(Math.round(item.consumed / TURN_YEARS), 1) + " / 年" });
        const net = el("span", { cls: item.net >= 0 ? "is-positive" : "is-negative", text: item.locked ? "—" : (item.net >= 0 ? "+" : "") + fmt(Math.round(item.net / TURN_YEARS), 1) + " / 年" });
        append(row, name, stock, produced, consumed, net);
        table.appendChild(row);
      }
      dataBody.appendChild(table);
      dataBody.appendChild(el("p", { cls: "v3-data-note", text: "年产 = 每回合产出 ÷ " + TURN_YEARS + " 年；资源上限与科技、建筑维护会改变结算值。" }));
    }
  }

  function renderDataModal(): void {
    const view = shell.view();
    if (!view) return;
    setText(dataFoot, "每回合 = " + TURN_YEARS + " 星历年 · 数据来自当前文明观测与统计 · Esc 关闭");
    for (const button of Array.from(dataTabs.querySelectorAll<HTMLButtonElement>("[data-data-tab]"))) {
      button.classList.toggle("is-on", button.dataset.dataTab === dataTab);
    }
    renderDataBody(view);
  }

  function openDataModal(tab: DataTab): void {
    if (loading) return;
    dataTab = tab;
    if (dataTabs.childElementCount === 0) {
      for (const item of DATA_TABS) {
        const button = el("button", { cls: "v3-data-tab", attrs: { type: "button", "data-data-tab": item.id } });
        button.appendChild(el("span", { text: item.label }));
        button.appendChild(el("em", { text: item.en }));
        button.addEventListener("click", () => {
          dataTab = item.id;
          renderDataModal();
        });
        dataTabs.appendChild(button);
      }
    }
    renderDataModal();
    showOverlay(dataModal);
    dataBody.scrollTop = 0;
  }
  function closeDataModal(): void {
    hideOverlay(dataModal);
  }
  on(dataBackdrop, "click", closeDataModal);
  on(dataClose, "click", closeDataModal);

  /* ---------------- event record overlay（历史事件回看） ---------------- */
  const recordModal = el("div", {
    cls: "v3-record-modal tri-hidden",
    attrs: { role: "dialog", "aria-modal": "true", "aria-label": "历史事件记录" },
  });
  const recordBackdrop = el("div", { cls: "v3-record-backdrop", attrs: { "aria-hidden": "true" } });
  const recordWindow = el("section", { cls: "v3-record-window" });
  const recordHead = el("header", { cls: "v3-record-head" });
  const recordHeadText = el("div", { cls: "v3-record-headtext" });
  const recordKicker = el("span", { cls: "v3-record-kicker", text: "EVENT RECORD / 事件存档" });
  const recordTitle = el("h2", { cls: "v3-record-title", text: "事件记录" });
  append(recordHeadText, recordKicker, recordTitle);
  const recordClose = el("button", { cls: "v3-record-close", text: "×", attrs: { type: "button", "aria-label": "关闭" } });
  append(recordHead, recordHeadText, recordClose);
  const recordBody = el("div", { cls: "v3-record-body" });
  const recordFoot = el("footer", { cls: "v3-record-foot", text: "Esc 关闭 · 记录来自纪元存续理事会档案" });
  append(recordWindow, recordHead, recordBody, recordFoot);
  append(recordModal, recordBackdrop, recordWindow);
  stage.appendChild(recordModal);

  function renderEventRecord(item: EventHistoryView): void {
    setText(recordKicker, "EVENT RECORD / 事件存档 · E-" + String(item.id).padStart(3, "0"));
    setText(recordTitle, item.title);
    clear(recordBody);
    const meta = el("div", { cls: "v3-record-meta" });
    append(
      meta,
      el("span", { text: Math.round(item.year) + " 年" }),
      el("span", { text: "回合 " + item.turn }),
      el("span", { text: item.categoryName }),
    );
    if (item.chainStage > 1) meta.appendChild(el("span", { text: "事件链 · 第 " + item.chainStage + " 幕" }));
    recordBody.appendChild(meta);
    const artSrc = eventArtSrc(item.illustration);
    if (artSrc) {
      const art = el("figure", { cls: "v3-record-art" });
      const img = el("img", { attrs: { src: artSrc, alt: item.title + " · 事件插图", decoding: "async" } });
      img.addEventListener("error", () => art.classList.add("is-missing"));
      art.appendChild(img);
      recordBody.appendChild(art);
    }
    const decision = el("div", { cls: "v3-record-block is-decision" });
    decision.appendChild(el("span", { cls: "v3-record-kicker", text: "当时的选择 / DECISION" }));
    decision.appendChild(el("b", { text: item.choiceLabel || "未记录" }));
    recordBody.appendChild(decision);
    const outcome = el("div", { cls: "v3-record-block" });
    outcome.appendChild(el("span", { cls: "v3-record-kicker", text: "结果 / OUTCOME" }));
    outcome.appendChild(el("p", { text: item.outcome || "这次选择没有留下文字记载。" }));
    recordBody.appendChild(outcome);
    recordBody.appendChild(el("div", {
      cls: "v3-record-effects",
      text: item.effectsSummary || "量化结算未记录（该存档早于结算摘要版本）。",
    }));
  }

  function openEventRecord(item: EventHistoryView): void {
    if (loading) return;
    renderEventRecord(item);
    showOverlay(recordModal);
    recordBody.scrollTop = 0;
  }
  function closeEventRecord(): void {
    hideOverlay(recordModal);
  }
  on(recordBackdrop, "click", closeEventRecord);
  on(recordClose, "click", closeEventRecord);

  /* ---------------- cycle report overlay（文明结算报告） ---------------- */
  const cycleModal = el("div", {
    cls: "v3-record-modal tri-hidden",
    attrs: { role: "dialog", "aria-modal": "true", "aria-label": "文明结算报告" },
  });
  const cycleBackdrop = el("div", { cls: "v3-record-backdrop", attrs: { "aria-hidden": "true" } });
  const cycleWindow = el("section", { cls: "v3-record-window" });
  const cycleHead = el("header", { cls: "v3-record-head" });
  const cycleHeadText = el("div", { cls: "v3-record-headtext" });
  const cycleKicker = el("span", { cls: "v3-record-kicker", text: "SETTLEMENT / 文明结算" });
  const cycleTitle = el("h2", { cls: "v3-record-title", text: "文明结算" });
  append(cycleHeadText, cycleKicker, cycleTitle);
  const cycleClose = el("button", { cls: "v3-record-close", text: "×", attrs: { type: "button", "aria-label": "关闭" } });
  append(cycleHead, cycleHeadText, cycleClose);
  const cycleBody = el("div", { cls: "v3-record-body" });
  const cycleFoot = el("footer", { cls: "v3-record-foot", text: "Esc 关闭 · 结算记录已写入编年史" });
  append(cycleWindow, cycleHead, cycleBody, cycleFoot);
  append(cycleModal, cycleBackdrop, cycleWindow);
  stage.appendChild(cycleModal);

  let lastCycleIndex = -1;

  function openCycleReport(
    record: ViewModel["meta"]["cycleRecords"][number],
    meta: ViewModel["meta"],
  ): void {
    setText(cycleKicker, "SETTLEMENT / 文明结算 · 第 " + record.index + " 轮");
    setText(cycleTitle, "第 " + record.index + " 轮文明结束");
    clear(cycleBody);
    const metaRow = el("div", { cls: "v3-record-meta" });
    append(
      metaRow,
      el("span", { text: "存续 " + Math.round(record.survivedYears) + " 年" }),
      el("span", { text: record.endReason }),
      el("span", { text: "下一轮目标 " + Math.round(meta.cycleTargetYears) + " 年" }),
    );
    cycleBody.appendChild(metaRow);
    if (record.grade) {
      const grade = el("div", { cls: "v3-record-grade" });
      grade.appendChild(el("b", { text: record.grade }));
      grade.appendChild(el("span", { text: "评级 · " + (record.points ?? 0) + " 分" }));
      if (record.detail) grade.appendChild(el("em", { text: record.detail }));
      cycleBody.appendChild(grade);
    }
    const inherit = el("div", { cls: "v3-record-block is-decision" });
    inherit.appendChild(el("span", { cls: "v3-record-kicker", text: "继承 / INHERITANCE" }));
    inherit.appendChild(el("b", {
      text: "资源保留 " + Math.round(inheritRatioForGrade(record.grade) * 100)
        + "% · 科技档案完整继承 · 已设立的部门部长全部更换",
    }));
    cycleBody.appendChild(inherit);
    const next = el("div", { cls: "v3-record-block" });
    next.appendChild(el("span", { cls: "v3-record-kicker", text: "新的纪元 / NEXT CYCLE" }));
    next.appendChild(el("p", {
      text: "第 " + meta.cycleIndex + " 轮文明已经开始。观测站与科技档案仍在，重建生产与新内阁是接下来的任务。",
    }));
    cycleBody.appendChild(next);
    showOverlay(cycleModal);
    cycleBody.scrollTop = 0;
  }

  function closeCycleReport(): void {
    hideOverlay(cycleModal);
  }
  on(cycleBackdrop, "click", closeCycleReport);
  on(cycleClose, "click", closeCycleReport);

  /* ---------------- era ascension overlay（时代晋升完成弹窗） ---------------- */
  const eraModal = el("div", {
    cls: "v3-record-modal tri-hidden",
    attrs: { role: "dialog", "aria-modal": "true", "aria-label": "时代晋升" },
  });
  const eraBackdrop = el("div", { cls: "v3-record-backdrop", attrs: { "aria-hidden": "true" } });
  const eraWindow = el("section", { cls: "v3-record-window" });
  const eraHead = el("header", { cls: "v3-record-head" });
  const eraHeadText = el("div", { cls: "v3-record-headtext" });
  const eraKicker = el("span", { cls: "v3-record-kicker", text: "ASCENSION / 时代晋升" });
  const eraTitle = el("h2", { cls: "v3-record-title", text: "新的时代" });
  append(eraHeadText, eraKicker, eraTitle);
  const eraClose = el("button", { cls: "v3-record-close", text: "×", attrs: { type: "button", "aria-label": "关闭" } });
  append(eraHead, eraHeadText, eraClose);
  const eraBody = el("div", { cls: "v3-record-body" });
  const eraFoot = el("footer", { cls: "v3-record-foot", text: "Esc 关闭 · 时代晋升已写入编年史" });
  append(eraWindow, eraHead, eraBody, eraFoot);
  append(eraModal, eraBackdrop, eraWindow);
  stage.appendChild(eraModal);

  let lastEraValue = -1;

  function openEraReport(era: ViewModel["civ"]["era"], meta: ViewModel["meta"]): void {
    setText(eraKicker, "ASCENSION / 时代晋升 · E" + era.value);
    setText(eraTitle, "E" + era.value + " · " + era.name);
    clear(eraBody);
    const metaRow = el("div", { cls: "v3-record-meta" });
    append(
      metaRow,
      el("span", { text: era.subtitle || era.name }),
      el("span", { text: "星历 " + Math.round(meta.year) + " 年" }),
      el("span", { text: "条件达成 · 资源已投入 · 工期结束" }),
    );
    eraBody.appendChild(metaRow);
    const unlock = el("div", { cls: "v3-record-block is-decision" });
    unlock.appendChild(el("span", { cls: "v3-record-kicker", text: "解锁 / UNLOCKS" }));
    unlock.appendChild(el("b", { text: era.unlockSummary || "—" }));
    eraBody.appendChild(unlock);
    if (era.description) {
      const story = el("div", { cls: "v3-record-block" });
      story.appendChild(el("span", { cls: "v3-record-kicker", text: "时代叙事 / ERA STORY" }));
      story.appendChild(el("p", { text: era.description }));
      eraBody.appendChild(story);
    }
    if (era.requirements.length > 0) {
      const next = el("div", { cls: "v3-record-block" });
      next.appendChild(el("span", { cls: "v3-record-kicker", text: "下一时代门槛 / NEXT ERA" }));
      const list = el("ul", { cls: "v3-record-list" });
      for (const requirement of era.requirements) {
        list.appendChild(el("li", {
          text: requirement.label + " · " + Math.floor(requirement.current) + " / " + requirement.target + (requirement.unit || ""),
        }));
      }
      next.appendChild(list);
      eraBody.appendChild(next);
    }
    showOverlay(eraModal);
    eraBody.scrollTop = 0;
  }

  function closeEraReport(): void {
    hideOverlay(eraModal);
  }
  on(eraBackdrop, "click", closeEraReport);
  on(eraClose, "click", closeEraReport);

  /* ---------------- cycle fall overlay（换代演出：第 N 轮文明 · 毁于「XX」） ---------------- */
  const fallModal = el("div", {
    cls: "v3-fall tri-hidden",
    attrs: { role: "dialog", "aria-modal": "true", "aria-label": "文明毁灭" },
  });
  const fallInner = el("div", { cls: "v3-fall-inner" });
  const fallIndex = el("p", { cls: "v3-fall-index" });
  const fallTitle = el("h2", { cls: "v3-fall-title" });
  const fallSub = el("p", { cls: "v3-fall-sub" });
  const fallDetail = el("p", { cls: "v3-fall-detail" });
  const fallEmber = el("p", { cls: "v3-fall-ember", text: "但生命的火种仍在燃烧" });
  const fallGrade = el("p", { cls: "v3-fall-grade" });
  const fallNext = el("div", { cls: "v3-fall-next" });
  const fallNextTitle = el("h3", { cls: "v3-fall-next-title" });
  const fallNextMeta = el("p", { cls: "v3-fall-next-meta" });
  const fallContinue = el("button", { cls: "v3-fall-btn", text: "进入下一轮", attrs: { type: "button" } });
  append(fallNext, fallNextTitle, fallNextMeta, fallContinue);
  append(fallInner, fallIndex, fallTitle, fallSub, fallDetail, fallEmber, fallGrade, fallNext);

  /* 外圈刻度环：180 根一次性生成，之后只切透明度；颜色由 --ring-accent 驱动。 */
  const fallRingWrap = el("div", { cls: "v3-fall-ring-wrap", attrs: { "aria-hidden": "true" } });
  const fallRing = svg("svg", { class: "v3-fall-ring", viewBox: "-200 -200 400 400" });
  for (let deg = 0; deg < 360; deg += 2) {
    const isMajor = deg % 10 === 0;
    const outer = 186;
    const inner = outer - (isMajor ? 18 : 6);
    const rad = ((deg - 90) * Math.PI) / 180;
    fallRing.appendChild(svg("line", {
      x1: (Math.cos(rad) * inner).toFixed(2),
      y1: (Math.sin(rad) * inner).toFixed(2),
      x2: (Math.cos(rad) * outer).toFixed(2),
      y2: (Math.sin(rad) * outer).toFixed(2),
      class: isMajor ? "major" : "minor",
    }));
  }
  fallRing.appendChild(svg("circle", { cx: 0, cy: 0, r: 186 }));
  fallRingWrap.appendChild(fallRing);

  fallModal.appendChild(fallRingWrap);
  fallModal.appendChild(fallInner);
  stage.appendChild(fallModal);

  let fallTimers: number[] = [];
  let fallPlaying = false;

  function prefersReducedMotion(): boolean {
    return typeof window !== "undefined"
      && typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function clearFallTimers(): void {
    for (const timer of fallTimers) window.clearTimeout(timer);
    fallTimers = [];
  }

  function showFallStage(stage: number): void {
    fallModal.dataset.stage = String(stage);
    const reveal = (node: HTMLElement, from: number): void => {
      node.classList.toggle("is-on", stage >= from);
    };
    reveal(fallIndex, 2);
    reveal(fallTitle, 2);
    reveal(fallSub, 3);
    reveal(fallDetail, 3);
    reveal(fallEmber, 4);
    reveal(fallGrade, 5);
    reveal(fallNext, 6);
  }

  function fillFall(record: ViewModel["meta"]["cycleRecords"][number], meta: ViewModel["meta"]): void {
    setText(fallIndex, "第 " + String(record.index).padStart(2, "0") + " 轮文明");
    setText(fallTitle, record.causeTitle ? "毁于「" + record.causeTitle + "」" : record.endReason);
    setText(fallSub, "该文明进步到 " + meta.eraName + " · 星历 " + Math.round(record.endedYear) + " 年");
    setText(fallDetail, record.causeDetail ?? "");
    setText(fallGrade, "评级 " + (record.grade ?? "—") + " · " + (record.points ?? 0) + " 分");
    setText(fallNextTitle, "第 " + meta.cycleIndex + " 轮文明");
    const ratio = Math.round(inheritRatioForGrade(record.grade) * 100);
    setText(fallNextMeta, "资源继承 " + ratio + "% · 科技完整保留 · 已设立的部门部长全部更换");
    /* 毁灭原因分类决定长刻度/竖条/评级的颜色。 */
    fallModal.style.setProperty("--ring-accent", "var(" + causeAccentVar(record.causeCategory) + ")");
  }

  function playCycleFall(
    record: ViewModel["meta"]["cycleRecords"][number],
    meta: ViewModel["meta"],
  ): void {
    clearFallTimers();
    fillFall(record, meta);
    fallPlaying = true;
    fallModal.classList.remove("tri-hidden");
    if (prefersReducedMotion()) {
      showFallStage(6);
      return;
    }
    showFallStage(1);
    fallTimers.push(window.setTimeout(() => showFallStage(2), 600));
    fallTimers.push(window.setTimeout(() => showFallStage(3), 2000));
    fallTimers.push(window.setTimeout(() => showFallStage(4), 3200));
    fallTimers.push(window.setTimeout(() => showFallStage(5), 4200));
    fallTimers.push(window.setTimeout(() => showFallStage(6), 5400));
  }

  function skipCycleFall(): void {
    if (!fallPlaying) return;
    clearFallTimers();
    showFallStage(6);
  }

  function closeCycleFall(): void {
    if (!fallPlaying) return;
    fallPlaying = false;
    clearFallTimers();
    fallModal.classList.add("tri-hidden");
    fallModal.dataset.stage = "0";
  }

  on(fallContinue, "click", closeCycleFall);
  on(fallModal, "click", (event) => {
    if (event.target === fallModal) skipCycleFall();
  });

  /* ---------------- civilization history overlay（文明史时间轴） ---------------- */
  const histModal = el("div", {
    cls: "v3-record-modal tri-hidden",
    attrs: { role: "dialog", "aria-modal": "true", "aria-label": "文明史时间轴" },
  });
  const histBackdrop = el("div", { cls: "v3-record-backdrop", attrs: { "aria-hidden": "true" } });
  const histWindow = el("section", { cls: "v3-record-window is-wide" });
  const histHead = el("header", { cls: "v3-record-head" });
  const histHeadText = el("div", { cls: "v3-record-headtext" });
  const histKicker = el("span", { cls: "v3-record-kicker", text: "CIVILIZATION HISTORY / 文明史" });
  const histTitle = el("h2", { cls: "v3-record-title", text: "文明纪元史" });
  append(histHeadText, histKicker, histTitle);
  const histClose = el("button", { cls: "v3-record-close", text: "×", attrs: { type: "button", "aria-label": "关闭" } });
  append(histHead, histHeadText, histClose);
  const histBody = el("div", { cls: "v3-record-body" });
  const histFoot = el("footer", { cls: "v3-record-foot", text: "Esc 关闭 · 每一轮文明都会在这里留下记录" });
  append(histWindow, histHead, histBody, histFoot);
  append(histModal, histBackdrop, histWindow);
  stage.appendChild(histModal);

  function renderCycleHistory(): void {
    const view = shell.view();
    if (!view) return;
    const meta = view.meta;
    clear(histBody);

    const now = el("div", { cls: "v3-hist-now" });
    const nowHead = el("div", { cls: "v3-hist-nowhead" });
    nowHead.appendChild(el("b", { text: "第 " + meta.cycleIndex + " 轮" }));
    nowHead.appendChild(el("span", { text: meta.gameOver ? "已终结 / ENDED" : "进行中 / IN PROGRESS" }));
    now.appendChild(nowHead);
    const survived = Math.max(0, Math.round(meta.year - meta.cycleStartedYear));
    const target = Math.max(1, Math.round(meta.cycleTargetYears));
    now.appendChild(el("div", {
      cls: "v3-hist-nowmeta",
      text: "已存续 " + survived + " 年 · 目标 " + target + " 年 · 完成度 " + Math.min(100, Math.round((survived / target) * 100)) + "%",
    }));
    const bar = el("div", { cls: "v3-hist-bar" });
    const fill = el("i");
    fill.style.width = Math.min(100, (survived / target) * 100).toFixed(1) + "%";
    bar.appendChild(fill);
    now.appendChild(bar);
    if (meta.cycleSettleTurns > 0) {
      now.appendChild(el("p", {
        cls: "v3-hist-settle",
        text: "过渡期：剩余 " + meta.cycleSettleTurns + " 回合，稳定度与人口仍在缓慢回稳。",
      }));
    }
    const chains = (view.events?.history ?? []).filter(
      (item) => item.chainStage > 1 && item.year >= meta.cycleStartedYear,
    );
    if (chains.length > 0) {
      now.appendChild(el("p", { cls: "v3-hist-sub", text: "本轮事件链 / CHAINS" }));
      const chainList = el("div", { cls: "v3-hist-chains" });
      for (const item of chains.slice(0, 5)) {
        chainList.appendChild(el("span", { text: "第 " + item.chainStage + " 幕 · " + item.title + "（" + Math.round(item.year) + " 年）" }));
      }
      now.appendChild(chainList);
    }
    histBody.appendChild(now);

    if (meta.cycleRecords.length === 0) {
      histBody.appendChild(el("p", { cls: "v3-record-effects", text: "这是第一轮文明，尚无结算记录。" }));
      return;
    }
    const list = el("div", { cls: "v3-hist-list" });
    for (const record of meta.cycleRecords) {
      const row = el("div", { cls: "v3-hist-row" });
      row.appendChild(el("span", { cls: "v3-hist-idx", text: "第 " + record.index + " 轮" }));
      const main = el("div", { cls: "v3-hist-main" });
      main.appendChild(el("b", {
        text: Math.round(record.startedYear) + " 年 → " + Math.round(record.endedYear) + " 年",
      }));
      main.appendChild(el("span", {
        text: "存续 " + Math.round(record.survivedYears) + " 年（目标 " + Math.round(record.targetYears) + " 年）· " + record.endReason
          + (record.grade ? " · 评级 " + record.grade + "（" + (record.points ?? 0) + " 分）" : ""),
      }));
      const inRange = (view.events?.history ?? []).filter(
        (item) => item.chainStage > 1 && item.year >= record.startedYear && item.year <= record.endedYear,
      );
      if (inRange.length > 0) {
        main.appendChild(el("span", {
          cls: "v3-hist-chainline",
          text: "链：" + inRange.slice(0, 3).map((item) => item.title).join(" → "),
        }));
      }
      row.appendChild(main);
      list.appendChild(row);
    }
    histBody.appendChild(list);
  }

  function openCycleHistory(): void {
    if (loading) return;
    renderCycleHistory();
    showOverlay(histModal);
    histBody.scrollTop = 0;
  }
  function closeCycleHistory(): void {
    hideOverlay(histModal);
  }
  on(leftTimeline, "click", openCycleHistory);
  on(histBackdrop, "click", closeCycleHistory);
  on(histClose, "click", closeCycleHistory);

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
    if (loading) return;
    renderFullChronicle(focusId);
    showOverlay(fullPage);
  }
  function closeChronicleFull(): void {
    hideOverlay(fullPage);
  }
  on(fullClose, "click", closeChronicleFull);
  const onFullKey = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    /* 换代演出：Esc 先跳到终幕，再按一次关闭。 */
    if (fallPlaying) {
      event.preventDefault();
      if (fallModal.dataset.stage !== "6") skipCycleFall();
      else closeCycleFall();
      return;
    }
    if (!dataModal.classList.contains("tri-hidden")) {
      event.preventDefault();
      closeDataModal();
      return;
    }
    if (!histModal.classList.contains("tri-hidden")) {
      event.preventDefault();
      closeCycleHistory();
      return;
    }
    if (!cycleModal.classList.contains("tri-hidden")) {
      event.preventDefault();
      closeCycleReport();
      return;
    }
    if (!recordModal.classList.contains("tri-hidden")) {
      event.preventDefault();
      closeEventRecord();
      return;
    }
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
    /* 手机 / 平板横屏：高度不够放 1600×900 的完整表盘，
       改为「隐藏侧栏 + 放大表盘」的紧凑模式（左右会裁掉侧栏区域）。 */
    const compact = h <= 560 || (h <= 840 && w <= 1280);
    root.classList.toggle("is-compact-landscape", compact);
    /* 始终按 1600×900 完整装入，避免裁切；紧凑模式只负责隐藏侧栏。 */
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
    setText(dialHint, meta.paused ? "已暂停 · 点击表盘继续" : "点击表盘 · 读取数据后暂停");
    pauseBadge.classList.toggle("tri-hidden", !meta.paused);
    setText(datumRefs.round.value, String(meta.turn).padStart(2, "0"));
    setText(datumRefs.round.sub, meta.turn + " 回合");
    setText(datumRefs.era.value, "E" + meta.era);
    setText(datumRefs.era.sub, view.civ.era.name);
    setText(datumRefs.year.value, fmt(Math.round(meta.calendarYear)));
    setText(datumRefs.year.sub, Math.round(meta.calendarYear) + " 年");
    setText(datumRefs.stability.value, fmt(Math.round(view.civ.stability.value)));
    setText(datumRefs.stability.sub, view.civ.stability.label);
    const food = view.resources.find((r) => r.id === "food");
    setText(datumRefs.food.value, food ? fmt(Math.round(food.amount)) : "—");
    setText(datumRefs.food.sub, food ? "≈ " + fmt(food.amount / Math.max(1, food.consumed || 1), 1) + " 年" : "储备");
    const population = view.civ.population.total;
    setText(datumRefs.population.value, population >= 10000 ? fmt(population / 10000, 2) + "万" : fmt(Math.round(population)));
    setText(datumRefs.population.sub, (view.civ.population.growthPerYear >= 0 ? "+" : "") + fmt((view.civ.population.growthPerYear / Math.max(1, population)) * 100, 1) + "% / 年");
    const unlocked = view.resources.filter((r) => !r.locked);
    const avg = unlocked.length === 0 ? 0 : unlocked.reduce((sum, r) => sum + r.ratio, 0) / unlocked.length;
    setText(datumRefs.resource.value, fmt(Math.round(avg * 100)) + "%");
    setText(datumRefs.resource.sub, "均值 · " + unlocked.length + " 类");

    /* 与玩法层共用同一阈值，保证标签和经济结算永远一致。 */
    const chaotic =
      view.environment.tempC < ERA_CHAOTIC_TEMP_LOW || view.environment.tempC > ERA_CHAOTIC_TEMP_HIGH;
    setText(eraText, chaotic ? "乱纪元" : "恒纪元");
    setText(eraEn, chaotic ? "CHAOTIC ERA" : "STABLE ERA");
    eraChip.classList.toggle("is-chaotic", chaotic);

    /* 移动端表盘中心：当前纪元 / 星历 / 运行状态。 */
    setText(mdMeta, "E" + meta.era + " · 星历 " + Math.round(meta.calendarYear) + " 年");
    setText(mdState, meta.paused ? "已暂停" : "运行中");
    mdDisc.classList.toggle("is-paused", meta.paused);
    /* 让倍率可被玩家看见，而不是只有标签。 */
    const eraFx = eraMultipliers(view.environment.tempC);
    eraChip.title =
      (chaotic ? "乱纪元" : "恒纪元") +
      "：食物 ×" + eraFx.food.toFixed(2) +
      " · 能源需求 ×" + eraFx.energyDemand.toFixed(2) +
      " · 科研 ×" + eraFx.research.toFixed(2) +
      " · 建造 ×" + eraFx.construction.toFixed(2) +
      " · 稳定度 " + (eraFx.stability >= 0 ? "-" : "+") + Math.abs(eraFx.stability).toFixed(1) + "/回合";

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
      const speedValue = TIME_SPEEDS[index] ?? 0;
      const stress = speedStressFor(speedValue);
      btn.classList.toggle("is-active", !meta.paused && index === meta.speedIndex);
      btn.classList.toggle("has-stress", stress.stabilityPenalty > 0);
      btn.title = stress.label ? speedValue + "× · " + stress.label : "设置速度 " + speedValue + "×";
    }
    setText(speedTitle, (() => {
      const stress = speedStressFor(TIME_SPEEDS[meta.speedIndex] ?? 0);
      return stress.label ? "时间流速 / TIME · " + stress.label : "时间流速 / TIME";
    })());
    setText(mastFile, "档案编号 TRS-EC-" + String(1000 + meta.turn).slice(-4));

    /* 数据详情打开时是快照：这里做 1 秒节流的局部重绘，并保留滚动位置。 */
    if (!dataModal.classList.contains("tri-hidden") && !loading) {
      const stamp = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (stamp - lastDataRenderAt > 1000) {
        lastDataRenderAt = stamp;
        const top = dataBody.scrollTop;
        renderDataModal();
        dataBody.scrollTop = top;
      }
    }

    /* 文明结算：轮次增加时弹出报告。首次同步只记录基线，避免读档就弹窗。 */
    if (lastCycleIndex < 0) {
      lastCycleIndex = view.meta.cycleIndex;
    } else if (view.meta.cycleIndex > lastCycleIndex) {
      lastCycleIndex = view.meta.cycleIndex;
      const latest = view.meta.cycleRecords[0];
      if (latest) {
        /* 有毁灭原因 → 播分阶段演出；旧存档无原因 → 退回结算报告。 */
        if (latest.causeTitle) playCycleFall(latest, view.meta);
        else openCycleReport(latest, view.meta);
      }
    }

    /* 时代晋升完成：时代值增加时弹出晋升报告（首次同步只记录基线）。 */
    if (lastEraValue < 0) {
      lastEraValue = view.civ.era.value;
    } else if (view.civ.era.value > lastEraValue) {
      lastEraValue = view.civ.era.value;
      openEraReport(view.civ.era, view.meta);
    }
  }

  function destroy(): void {
    if (typeof window !== "undefined") window.removeEventListener("resize", applyScale);
    if (typeof window !== "undefined") window.removeEventListener("keydown", onFullKey);
    if (loadRaf) window.cancelAnimationFrame(loadRaf);
    if (loadFinishTimer) window.clearTimeout(loadFinishTimer);
    for (const timer of overlayTimers) window.clearTimeout(timer);
    clearFallTimers();
    root.remove();
  }

  return { el: root, update, destroy };
}
