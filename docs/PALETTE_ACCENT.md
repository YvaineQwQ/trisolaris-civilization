# 强调色令牌表 / PALETTE_ACCENT

> 版本：v1.8.0 起生效
> 参考：`artifacts/refs/endfield-ui-skill`（终末地 UI skill）、`release/TRISOLARIS-v1.4-web/assets/*.css`、`src/ui/theme-print.css`

---

## 1. 为什么改

项目从 v1.4（深色 + 青/琥珀/紫多色）走到 v1.5–v1.7 的「黑白档案」后，**只剩黑白**，位置、可点击、危险三种状态都靠灰度区分，识别成本高。本次引入终末地（Endfield）的亮黄信号体系：

- 主强调：亮黄 `#FFFA00`（深色面 `#FDFD1F`）
- 语义点缀：品红 `#FF00F0`、薄荷 `#00FFA2`、青 `#7DE6FF`
- 骨架仍是黑白档案，纸白层保持方角。

## 2. 参考证据

| 来源 | 内容 |
|---|---|
| skill `references/tokens.md` | `--ef-signal:#FFFA00`、`--ef-paper:#F4F4F2`（与项目纸色一致）、深色 `paper#191919 / panel#222222 / ink#EDEDED / rule#353535`、`--ef-danger` 暗色 `#FF8A7A`、三色 `#FF00F0 / signal / #00FFA2` |
| skill `references/research.md` | 官网主黄 `#FFFA00`；深色页面上的黄 `#FDFD1F`；三色色标面积极小、紧贴标题或分隔线 |
| skill `references/rules.md` | 一种强调色，只有三种含义：当前位置 / 可点击 / 醒目提醒；只做填充，上面写墨字 |
| `release/…v1.4…css` | `--accent:#3fd0ff`、`--warn:#ffc857`、`--amber:#ffb347`、`--ok:#4ef2b0`、`--danger:#ff5b6e` |
| `src/ui/theme-print.css:24` | 旧版纸白层 `--signal:#fdfd1f`、`--signal-deep:#e8e800` |

## 3. 令牌表

| 令牌 | 色值 | 语义 | 使用范围 |
|---|---|---|---|
| `--ef-yellow` | `#FFFA00` | 当前位置 / 可点击 / 需要注意 | 亮黄信号块、3px 竖条、单点、长刻度 |
| `--ef-yellow-soft` | `#FDFD1F` | 深色面上的黄 | 终局阶段 5 高光、按钮 hover |
| `--ef-on-yellow` | `#161616` | 黄底上的字 | 所有黄底块内文字 |
| `--ef-yellow-deep` | `#8A6D00` | 纸白层当文字色时的深金 | 纸白小标签、轮次编号 |
| `--ef-yellow-fill` | `#FFFA00` | 纸白层黄块 | 选中整格、速度档 active、筛选 chip |
| `--ef-data` | `#7DE6FF` | 观测 / 数据 | 星历数字、观测读数、climate 类原因 |
| `--ef-danger` | `#FF8A7A` / `#B3261E` | 毁灭 / 战争 / 崩溃 | 暗底用前者，纸白用后者 |
| `--ef-plague` | `#FF00F0` | 瘟疫 / 异常 | 仅 plague 类原因、异常标签 |
| `--ef-ok` | `#00FFA2` | 复苏 / 增长 | 阶段 6 新轮次状态点 |
| `--ef-tri-a/c` | `#FF00F0` / `#00FFA2` | 三色细线两端 | 1.5px 线：菜单顶部、终局分隔线 |

> **命名前缀 `ef-` 是硬约束**：旧版 `styles.css` / `theme-print.css` 里已经占用了 `--accent` / `--danger` / `--ok`，直接复用会让整屏被旧规则染色（实测：菜单背景从 `rgb(12,13,15)` 变成橄榄色 `rgb(28,30,17)`，再变成全屏黄）。

### 3.1 原因分类 → 颜色

| `CycleCauseCategory` | 令牌 |
|---|---|
| cosmic、society | `--ef-yellow` |
| climate | `--ef-data` |
| war、collapse | `--ef-danger` |
| plague | `--ef-plague` |

## 4. 使用边界

1. **黄在纸白层只能做填充**：亮黄在白底对比度约 1.1:1，禁止当正文色；纸白层一律「黄底 + `--on-accent` 字」。
2. **面积上限**：单屏彩色总面积 ≤ 10%；品红/薄荷/青单屏不超过 3 处、每处 ≤ 24px。
3. **不写死 hex**：所有彩色必须走 `var(--token)`；新增颜色先在本文登记语义与上限。
4. **不做发光**：旧 v1.4 的辉光不复用，只借色值。
5. **语义唯一**：黄 = 位置/可点击/需注意；红 = 毁灭；品红 = 瘟疫；薄荷 = 复苏；青 = 数据。不得为了好看换用。

## 5. 反例

- ❌ 用亮黄做正文（白底不可读）
- ❌ 黄、红、青同时出现在一个面板的边框上（变成信号灯）
- ❌ 大面积黄色渐变背景
- ❌ 用红色表示"选中"（与毁灭语义冲突）

## 6. 验收清单

- [ ] 纸白档案层（编年史/科研/政治/设置/数据页）文字仍为 `#141414`，无亮黄正文
- [ ] 终局环长刻度颜色随 `causeCategory` 变化，短刻度始终白 18%
- [ ] 速度浮层当前档位为黄底 `#161616` 字
- [ ] 单屏彩色面积目测 ≤ 10%
- [ ] `prefers-reduced-motion` 下环静止
