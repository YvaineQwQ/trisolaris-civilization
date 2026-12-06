# 文明换代「毁于 XX」结算演出设计稿

> 状态：已实施（2026-11-28）
> 关联：`docs/UI_V3_OUTLINE.md` §4.5（原始设计）、`docs/PHASE3_PLAY_DESIGN.md` §3.3（灭亡原因分类）

---

## 1. 背景

`docs/UI_V3_OUTLINE.md:245-259` 曾设计「第 07 轮文明 / 毁于「三日凌空」」的分阶段演出，但 `src/` 与所有 `release/` 构建包中都没有对应文案——该演出从未落地。此前换代只写 `endReason: "周期届满"`，仪式感缺失。

## 2. 目标

- 每轮文明到期时给出可追溯的毁灭叙事（原因 + 星历年 + 时代 + 评级）。
- 用分阶段全屏演出强化换代仪式感，保持黑白档案视觉语言。
- 只展示已结算结果，不改任何玩法数值。

## 3. 数据模型

`CycleRecord` 追加可选字段（旧存档缺失即回退，**不提升 SAVE_VERSION**）：

```ts
endReason: string;              // 「毁于「三日凌空」」
causeId?: string;
causeTitle?: string;            // 「三日凌空」
causeCategory?: string;         // cosmic | climate | society | war | plague | collapse
causeDetail?: string;           // 一行碑文
causeIllustration?: string;     // 可选，复用事件插图
```

## 4. 原因池

`src/civilization/cycle-causes.ts`：14 条（宇宙 4 / 气候 4 / 社会 3 / 冲突 3），字段 `id/title/category/detail/minEra/weight`。

抽取 `drawCycleCause({ seed, index, era, previousCauseId })`：
- 随机源 `hashString(seed + "|cycle-cause|" + index)`，同 seed 同轮次结果确定；
- 过滤 `minEra <= era`，排除上一轮原因（避免连续同因），池空时退回不过滤；
- 返回条目，`endReason = 毁于「${title}」`。

## 5. 接入时序（`src/game/game.ts resolveTurn`）

```
advanceCycle() → applyCycleScore() → drawCycleCause() 写入 record
→ 日志「…毁于「X」，星历 N 年，评级 A」
→ applyCycleSuccession()（资源/政治/事件链换代）
→ 下一回合软着陆压力
```

## 6. UI 演出（`src/ui/game-v3.ts` `.v3-fall`）

| 阶段 | 时长 | 内容 |
|---|---|---|
| 1 | 0.6s | 纯黑压场 |
| 2 | 1.4s | `第 01 轮文明` / `毁于「连续饥荒」` |
| 3 | 1.2s | `该文明进步到 仰望星空 · 星历 1 年` + 碑文 |
| 4 | 1.0s | `但生命的火种仍在燃烧` |
| 5 | 1.2s | `评级 B · 83 分`（其余文字压暗） |
| 6 | — | `第 2 轮文明` + `资源继承 80% · 科技完整保留 · 六部门部长全部更换` + 「进入下一轮」 |

- `Esc` 一次跳到阶段 6，再按一次关闭；点击黑色背景同样跳过。
- `prefers-reduced-motion: reduce` 直接进入阶段 6（保留内容、取消逐行）。
- 移动端（≤960px）浮层改 `position: fixed`，标题字号 `clamp(22px, 7vw, 30px)`。
- 旧存档无 `causeTitle` 时退回原「结算报告」浮层。

## 7. 验收

- 单测 `tests/systems/cycle-causes.test.ts` 6 项：确定性、轮次差异、不连续重复、时代门槛、数据合法性、文案格式。
- 集成：换代记录 `causeTitle` 非空、`endReason` 以 `毁于「` 开头。
- 端到端：`第 01 轮文明 / 毁于「连续饥荒」/ 星历 1 年`；Esc 跳阶段 6 显示「第 2 轮文明 / 资源继承 80% / 评级 B · 83 分」；关闭后记录 `causeTitle=连续饥荒`。
- `npm run typecheck` 0 错误；`npm run test` 22 文件 / 292 通过；`npm run build` 成功。

## 8. 未做 / 后续

- 演出期间不暂停模拟（与现有换代逻辑一致）；若需压黑即暂停，要在 `Game` 增加演出态。
- 无音效。
- 原因池为独立硬编码（叙事可控），未复用 `EVENT_DEFS`。
