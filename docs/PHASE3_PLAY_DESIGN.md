# Phase 3 玩法设计（年主轴 / 文明结算 / 纪元倍率）v0.1

- 立项日期：2026-11-27
- 状态：**设计草案 + 数据模型清单**（代码尚未落地；按 §7 顺序分步实施）
- 范围：`src/core/constants.ts`、`src/game/game.ts`、`src/events/`、`src/technology/`、`src/buildings/`、`src/politics/`、`src/save/`
- 原则：**UI 不在本地模拟数值**；所有状态变化走 `GameActions`，UI 只读 ViewModel。

---

## 1. 现状基线（代码事实）

| 项 | 当前实现 | 位置 |
|---|---|---|
| 回合长度 | `TURN_YEARS = 0.5`（1 回合 = 0.5 年） | `src/core/constants.ts:26` |
| 时间推进 | `yearsElapsed / TURN_YEARS` 整除得回合，`resolveTurn()` 逐回合结算 | `src/game/game.ts:171-177` |
| 事件节拍 | 抽签间隔 44–48 回合（≈22–24 年），首事件 36 回合后 | `src/events/system.ts:146-151` |
| 事件结算 | 选择后 30 真实秒生成报告；有 pending 时强制暂停 | `src/events/system.ts:151`、`game.ts:189-192` |
| 恒纪元 / 乱纪元 | ~~只有 UI 标签，无产出倍率~~ → 已接入经济（见 §4） | `src/environment/era.ts`、`game.ts` |
| 文明结算 | 只有单局胜负（`gameOver`），没有周期性毁灭/继承 | `src/game/game.ts` |
| 存档 | `SAVE_VERSION = 3`，已有 v2→v3 迁移范式 | `src/core/constants.ts:291`、`src/save/serializer.ts:66-80` |

> 结论：先做「年时钟」抽象层，再挂结算周期与倍率，避免直接改 `TURN_YEARS`（会同时影响物理步进、科研进度、事件节拍与 252 个测试）。

---

## 2. 时间制：回合仍是结算 tick，年成为叙事主轴

保持 `TURN_YEARS = 0.5`（物理与经济粒度不变），新增**年时钟**作为玩法接口：

```ts
// src/core/constants.ts（新增，不修改 TURN_YEARS）
export const EVENT_INTERVAL_YEARS = 15;       // 随机事件目标间隔（年，2026-11-28 由 3 调为 15）
export const CIV_CYCLE_YEARS_MIN = 100;       // 首次文明结算
export const CIV_CYCLE_YEARS_MAX = 300;
export const CIV_CYCLE_GROWTH_MIN = 20;       // 每次结算后周期 +20~30 年
export const CIV_CYCLE_GROWTH_MAX = 30;
export const CIV_CYCLE_MAX_YEARS = 600;       // 周期上限，防止无限膨胀
```

派生量（唯一入口，避免各处散算）：

```ts
// src/core/timeline.ts（新文件）
export function yearsToTurns(years: number): number;
export function turnToYear(turn: number, calendarStartYear: number): number;
export function eventIntervalTurns(difficulty: DifficultyKey, era: number): number;
```

### 2.1 事件节拍（已实施）
- 目标：**约每 15 年一次**（`EVENT_INTERVAL_YEARS = 15` → 30 回合，1× 下约 60 秒），首次事件约 6 年。
- 难度/时代只做 ±1~2 回合修正，统一由 `eventIntervalTurns()` 计算，不再硬编码 44–48。
- 兼容旧存档：`EventState.nextRollTurn` 已是回合数，语义不变，无需迁移。

**验收**：间隔 15±1 年；首事件 6–7 年；同一 seed 结果确定。

### 2.2 科研 / 建造 durationYears
- `technology` 与 `buildings` 的队列改为「剩余年数」而非「剩余回合」，内部仍按回合扣减（保持整数与测试稳定）。
- 数据模型：`{ remainingTurns: number, totalYears: number }`，UI 显示"还需 X 年 / Y 回合"。
- 迁移策略：旧字段 `turnsLeft` 读入时按 `turnsLeft * TURN_YEARS` 换算为 `totalYears`，再转回回合。

---

## 3. 文明结算周期（100–300 年）

### 3.1 触发
- 新状态 `civ.cycle`：
```ts
interface CycleState {
  index: number;            // 第几次文明（1 起）
  startedYear: number;      // 本轮文明起始年
  targetYears: number;      // 本轮周期长度（100–300 随机，逐轮 +20~30）
  endReason: string | null; // 灭亡原因
  survivedYears: number;
  records: CycleRecord[];   // 历史文明（编年史可读）
}
```
- 到期且未 `gameOver` 时进入 **结算态**：暂停模拟 → 生成 `CycleReport` → 玩家确认后开新一轮。
- 结算流程复用现有事件报告通道（`events.outcomePending / outcomeReport` 的 UI 形态），避免新增弹窗体系。

### 3.2 保留 / 重置
| 保留 | 重置 |
|---|---|
| 资源库存（**按 80% 继承**，已实施） | 六部门部长（全部更换，候选池重生成） |
| 已研究科技（保留） | 建筑队列、建筑耐久 |
| 观测等级与数据点（保留） | 政治：派系 / 内阁 / 首都 / 政治资本 |
| 编年史与事件图鉴 | 事件 pending / 冷却 / tag 修正 |

### 3.3 灭亡原因分类
`乱纪元持续 / 恒星近距离掠过 / 资源枯竭 / 稳定度崩溃 / 战争 / 瘟疫 / 玩家放弃`。
写入 `CycleRecord.reason` 与 `chronicle`（`kind: "civilization"`），编年史按"第 N 文明"分组。

**验收**：连续跑 1200 年（加速档）无 NaN；每轮周期长度落在区间内；读档后周期不重置。

---

## 4. 恒纪元 / 乱纪元倍率（已实施）

`src/environment/era.ts` 提供纯函数 `eraMultipliers(surfaceTempC)`：

```ts
{ kind: "stable",  food: 1.10, energyDemand: 1.00, stability: -0.2 }  // 恒纪元
{ kind: "chaotic", food: 0.72, energyDemand: 1.18, stability: +0.6 }  // 乱纪元（惩罚）
```
- 阈值 `ERA_CHAOTIC_TEMP_LOW = -15` / `HIGH = 55`，主界面标签与玩法共用，避免"标签说乱纪元、数值按恒纪元算"。
- 注入点：`game.ts` 组装 `TurnContext.crisis` 时直接乘进 `foodMultiplier` / `energyDemandMultiplier` / `stabilityPenalty`，不新增第二套乘数。
- UI：`v3-era` 徽章的 `title` 显示当前倍率（食物 ×1.10 · 能源需求 ×1.00 · 稳定度 +0.2/回合）。
- 未做滞后（hysteresis）：阈值附近可能逐回合翻转，后续若体验抖动再补。

**验收**：`tests/systems/era.test.ts` 4 项；冒烟确认徽章提示与实际经济一致；同一 seed 结果确定。

---

## 5. 事件系统扩展

1. **事件链**：`chainQueue` 已有，补 `chainId`、`stage`，图鉴按链分组。
2. **图鉴解锁**：`eventCodex` 记录 `seen / chosen / branches`，UI 从 `history` 改为读 codex。
3. **与文明史联动**：事件结果写入 `CycleRecord.keyEvents`，结算报告引用"本文明十大事件"。
4. **节奏**：事件不再一律暂停；`severity >= 4` 才强制暂停，其余进右栏待办（已具备 `pendingCount`）。

---

## 6. 政治重置

- 结算后调用 `createPoliticsState(seed + "|cycle|" + index)`，再按"继承度"回填：
  - 保留 1–2 个派系（依据上一轮影响力）；
  - 政治资本清空，内阁全部空缺；
  - 六部门等级按科技时代回填下限。
- 需要 `politics` 暴露 `resetForCycle(state, options)`（当前只有 `createPoliticsState`）。

---

## 7. 实施顺序（每步独立可发布）

| 步 | 状态 | 内容 |
|---|---|---|
| P3.1 | ✅ 已完成（2026-11-28） | `timeline.ts` + 常量 + 单测；事件节拍 15 年、首事件 6 年 |
| P3.5 | ✅ 已完成（2026-11-28） | 纪元倍率 `environment/era.ts` 接入 `TurnContext`；徽章显示倍率 |
| P3.2 | ✅ 已完成（2026-11-28，显示层） | 科研/建造队列同时显示「回合 · 约 X 年」；数据层仍以回合为结算粒度，避免存档迁移 |
| P3.3 | ✅ 已完成（2026-11-28，只记录不重置） | `CycleState` + 编年史记录 + 数据页展示 + 存档 v4 迁移 |
| P3.4 | ✅ 已完成（2026-11-28） | 资源继承 80%、科技不变、六部门部长全部更换（候选池与关系网重建） |
| P3.6 | ✅ 已完成（2026-11-28） | 结算报告浮层（轮次变化自动弹出）+ 数据页 CYCLE LOG |

**存档版本**：P3.3 时 `SAVE_VERSION 3 → 4`，在 `parseGameFile` 增加 `version === 3` 分支：补齐 `civ.cycle` 默认值（`index: 1, startedYear: 0, targetYears: random(100,300), records: []`），其余字段不变。

---

## 8. 风险

1. **确定性**：`Math.random()` 一律走 `Rng(hash(seed|...))`，否则 252 个测试与回放失效。
2. **时间预算**：事件节拍已从 22 年调整为 15 年（约每 60 秒一次），单局事件量下降；`history` 视图上限已提到 60 条。
3. **平衡**：纪元倍率与结算周期会改变全部经济期望值，建议先在 `mode: "sandbox"` 下开关验证。
4. **UI 误改**：结算报告复用事件报告通道时，注意 `tri-modal-eventResult` 的 `zoom: 1` 限制（底部按钮会被裁）。


---

## 政治事件系统（设计稿 · 待接入）

### 目标
与随机事件**独立**的一条线：只受政治状态影响，出现频率为随机事件的一半，其余机制（待决 → 30 秒延迟结算 → 结算报告 → 写入文明史）完全一致；效果以**长期 buff** 为主，不直接给资源。

### 数据
```ts
interface PoliticsBuff {
  id: string;
  label: string;              // 「内阁稳定」
  tone: "gain" | "loss";
  yearsLeft: number;          // 剩余年数（按 yearsElapsed 计）
  effects: {
    stability?: number;       // 每回合稳定度增减
    research?: number;        // 科研速度乘数（0.9 / 1.1）
    construction?: number;    // 建造速度乘数
    output?: number;          // 全资源产出乘数
  };
}
// PoliticsState.buffs?: PoliticsBuff[]（可选字段，旧存档缺省为空，不升 SAVE_VERSION）
```

### 触发
- `POLITICS_EVENT_INTERVAL_YEARS = EVENT_INTERVAL_YEARS * 2`（默认 15 → 30 年）。
- 在 `resolveTurn()` 里、随机事件抽取之后：若 `yearsElapsed >= nextPoliticsEventYear` 且无 pending/报告，则从政治事件池按权重抽一条，`state.nextPoliticsEventYear = yearsElapsed + 30`。
- 抽样种子：`seed + "|politics|" + 届数`，保证同 seed 可复现。

### 事件池（首批 6 条）
| id | 标题 | 选项 A | 选项 B |
|---|---|---|---|
| `pol_cabinet_shuffle` | 内阁改组 | 强推改组：行政效率 +（output +8%，30 年），派系满意度 −8 | 维持现状：稳定 +0.3/回合，20 年 |
| `pol_faction_summit` | 派系峰会 | 达成妥协：稳定 +0.5/回合，25 年；政治资本 −40 | 强硬否决：国防产出 +10%，20 年；稳定 −0.3 |
| `pol_corruption_probe` | 贪腐调查 | 公开审理：科研 ×1.08，30 年；短期稳定 −0.4 | 内部处理：行政 ×1.1，20 年；合法性下降 |
| `pol_labour_strike` | 工人罢工 | 提高配给：农业 ×1.12，25 年；食物 −5%/回合 | 强制复工：工业 ×1.15，20 年；稳定 −0.5 |
| `pol_reform_bill` | 改革法案 | 通过：科研 ×1.1 + 建造 ×1.05，35 年；政治资本 −60 | 搁置：稳定 +0.2/回合，15 年 |
| `pol_cabinet_crisis` | 内阁危机 | 解散重选：全部部长能力 +3，40 年 | 保留内阁：稳定 −0.4/回合，10 年；政治资本 +25 |

### 结算与展示
- 复用现有事件 UI：`category: "politics"`，分类名「政治」，在事件档案里显示 `// 政治 · 待决档案`。
- buff 写入 `politics.buffs`，在政治终端顶部以 `.tri-pol-buff` 黄色标签列出（`内阁稳定 · 余 24 年`）。
- 到期由 `resolveTurn()` 递减，归零移除并写一条编年史日志。

### 应用点
- `stability`：与 `eraMultipliers().stability` 相加。
- `research` / `construction`：乘进 `academyResearchSpeed` / `buildSpeed`。
- `output`：乘进资源产出汇总。

### 验收
- 单测：同 seed 同届结果一致；频率是随机事件的一半；buff 正确过期；旧存档无 `buffs` 不报错。
- 端到端：30 年内只出现 1 次政治事件；选择后 30 秒出报告；政治终端出现黄色 buff 标签。
