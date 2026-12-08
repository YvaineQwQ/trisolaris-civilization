/**
 * Save serialization with an explicit schema version.
 * GameState is plain JSON data (no functions/classes), so serialization is a
 * versioned envelope with structural validation on import.
 */
import { SAVE_VERSION, STAR_BASE_NAMES } from "../core/constants";
import { DEPARTMENT_GIVEN_NAMES, MINISTER_GIVEN_NAMES, MINISTER_SURNAMES } from "../politics/definitions";
import type { GameState, NewGameOptions } from "../core/types";
import { createEventState } from "../events/system";
import { createPoliticsState } from "../politics/system";
import { createCycleState } from "../civilization/cycle";
import type { SaveSlotMeta } from "../game/viewTypes";

export interface SaveFileEnvelope {
  format: "trisolaris-save";
  version: number;
  savedAt: number;
  state: GameState;
}

export function serializeGame(state: GameState): string {
  const envelope: SaveFileEnvelope = {
    format: "trisolaris-save",
    version: SAVE_VERSION,
    savedAt: Date.now(),
    state,
  };
  return JSON.stringify(envelope);
}

export interface ParseResult {
  ok: boolean;
  state?: GameState;
  error?: string;
}

/** Validate the minimum shape required to safely resume a game. */
export function validateGameState(raw: unknown): ParseResult {
  if (!raw || typeof raw !== "object") return { ok: false, error: "存档内容不是对象" };
  const s = raw as Partial<GameState>;
  if (!s.meta || typeof s.meta !== "object") return { ok: false, error: "存档缺少 meta" };
  if (!s.physics || !Array.isArray(s.physics.stars) || s.physics.stars.length !== 3) return { ok: false, error: "存档恒星数据损坏" };
  if (!s.physics.planet) return { ok: false, error: "存档缺少母星数据" };
  if (!s.environment) return { ok: false, error: "存档缺少环境数据" };
  if (!s.observation || !s.observation.stars) return { ok: false, error: "存档缺少观测数据" };
  if (!s.civ || !s.civ.resources) return { ok: false, error: "存档缺少文明数据" };
  if (!s.buildings || !s.tech) return { ok: false, error: "存档缺少建筑或科技数据" };
  if (!s.hazards) return { ok: false, error: "存档缺少灾害数据" };
  if (typeof s.yearsElapsed !== "number") return { ok: false, error: "存档缺少游戏时间" };
  migrateDisplayNames(raw as GameState);
  return { ok: true, state: raw as GameState };
}

/* ------------------------------------------------------------------ *
 *  旧存档显示名迁移：星名改 Alpha/Beta/Gamma，部长名改英文部门名
 * ------------------------------------------------------------------ */

/** 历史版本用过的中文星名（赤曜系 + 音译系），读档时统一改成英文代号。 */
const LEGACY_STAR_NAMES = new Set(["赤曜", "青曜", "幽曜", "阿尔法", "贝塔", "伽马"]);

function stableIndex(text: string, mod: number): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % Math.max(1, mod);
}

function englishMinisterName(department: string, seedText: string): string {
  const given = DEPARTMENT_GIVEN_NAMES[department] ?? MINISTER_GIVEN_NAMES;
  const g = given[stableIndex(seedText + "|g", given.length)];
  const s = MINISTER_SURNAMES[stableIndex(seedText + "|s", MINISTER_SURNAMES.length)];
  return g + " " + s;
}

/** 幂等：只改「仍是旧中文名」的条目，新存档不受影响。 */
function migrateDisplayNames(state: GameState): void {
  const stars = state.observation?.stars;
  if (stars) {
    for (const id of Object.keys(stars)) {
      const est = stars[id as keyof typeof stars];
      if (!est) continue;
      const base = STAR_BASE_NAMES[id];
      if (base && (!est.name || LEGACY_STAR_NAMES.has(est.name) || est.name.includes("曜"))) {
        est.name = base;
      }
    }
  }
  const politics = state.politics;
  if (!politics) return;
  const rename = (minister: { id?: string; name?: string; department?: string } | null | undefined): void => {
    if (!minister || !minister.name) return;
    if (!/[\u4e00-\u9fa5]/.test(minister.name)) return;
    minister.name = englishMinisterName(String(minister.department ?? "administration"), String(minister.id ?? minister.name));
  };
  const ministers = politics.ministers as Record<string, { id?: string; name?: string; department?: string } | null>;
  for (const key of Object.keys(ministers ?? {})) {
    const minister = ministers[key];
    if (minister && !minister.department) minister.department = key;
    rename(minister);
  }
  for (const candidate of politics.candidates ?? []) rename(candidate as { id?: string; name?: string; department?: string });
}

export function parseGameFile(text: string): ParseResult & { savedAt?: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "不是有效的 JSON 文件" };
  }
  if (!parsed || typeof parsed !== "object") return { ok: false, error: "存档格式错误" };
  const envelope = parsed as Partial<SaveFileEnvelope>;
  if (envelope.format !== "trisolaris-save" || !envelope.state) {
    // Allow importing a bare GameState for resilience.
    const direct = validateGameState(parsed);
    if (direct.ok) return direct;
    return { ok: false, error: "不是《三体纪元》存档文件" };
  }
  if (envelope.version !== SAVE_VERSION) {
    // v2 → 当前：补 politics / events / cycle；v3 → 当前：只补 cycle。
    // 三者都由 seed 决定，属于纯派生数据，不会篡改玩家进度。
    if (envelope.version === 2 || envelope.version === 3) {
      const migrated = validateGameState(envelope.state);
      if (!migrated.ok || !migrated.state) return migrated;
      const state = migrated.state;
      const seed = String(state.meta?.seed ?? "TRISOLARIS-2187");
      if (envelope.version === 2) {
        state.politics = state.politics ?? createPoliticsState(seed);
        state.events = state.events ?? createEventState(seed + "|events");
      }
      state.cycle = state.cycle ?? createCycleState(seed);
      state.version = SAVE_VERSION;
      return { ok: true, state, savedAt: envelope.savedAt };
    }
    return { ok: false, error: `存档版本不兼容（文件 v${envelope.version}，游戏 v${SAVE_VERSION}）` };
  }
  const result = validateGameState(envelope.state);
  if (result.ok && result.state && !result.state.cycle) {
    result.state.cycle = createCycleState(String(result.state.meta?.seed ?? "TRISOLARIS-2187"));
  }
  return { ...result, savedAt: envelope.savedAt };
}

export function saveMetaFromState(state: GameState, id: string, name: string, auto = false): SaveSlotMeta {
  return {
    id,
    name,
    seed: state.meta.seed,
    difficulty: state.meta.difficulty,
    mode: state.meta.mode,
    year: state.meta.calendarStartYear + state.yearsElapsed,
    turn: state.civ.turn,
    population: state.civ.population,
    savedAt: Date.now(),
    version: SAVE_VERSION,
    auto,
    era: state.civ.era,
  };
}

export function stateStats(state: GameState): { label: string; value: string }[] {
  return [
    { label: "种子", value: state.meta.seed },
    { label: "文明时代", value: "第 " + state.civ.era + " 时代" },
    { label: "人口", value: Math.round(state.civ.population).toLocaleString("zh-CN") },
    { label: "观测等级", value: "Lv." + state.observation.level },
    { label: "已研究科技", value: state.tech.researched.length + " 项" },
    { label: "模拟年数", value: state.yearsElapsed.toFixed(1) + " 年" },
  ];
}

export function newGameOptionsFromState(state: GameState): NewGameOptions {
  return { seed: state.meta.seed, difficulty: state.meta.difficulty, mode: state.meta.mode };
}
