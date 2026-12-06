/**
 * 字体子集化：把 4 个 HarmonyOS Sans SC 中文字体裁到「源码里实际用到的字」。
 *
 * 采集范围：src/**（ts/css）、index.html，外加 ASCII / 拉丁补充 / 全角与 CJK 标点，
 * 以及一小段常见汉字兜底（覆盖玩家输入、动态拼接等边缘情况）。
 * 输出覆盖回 public/fonts 原文件；原样备份在 artifacts/fonts-orig/（release/ 也保留了原文件）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FONTS = path.join(ROOT, "public", "fonts");
const WEIGHTS = ["Regular", "Medium", "Bold", "Black"];

/** 常见汉字兜底（覆盖常见玩法词、提示语、玩家输入可能用到的字）。 */
const COMMON_HAN = `
一二三四五六七八九十百千万亿零年月日时分秒纪元存续文明部落星恒乱观测预测天体太阳恒星行星
轨道引力物理化学生物科技工业农业防务行政科研人口食物资源能量稳定度建筑建造升级时代阶段
任务开始继续暂停结束胜利失败终结继承重置存档读取设置说明制作版本离线在线状态参数数值概率
当前剩余目标完成进度等级声望政治派系内阁部长资本关系调解峰会事件链余波抉择结果影响惩罚
奖励死亡毁灭崩溃天灾灾害风暴洪水地震瘟疫战争饥荒谣言教派先知梦境雕像辩论罢工贪腐继承者
航行殖民星球母星系降临逃生避难所方舟信号联络协议条约停战和解阴谋背叛真相谎言希望绝望
北方南方东西上下左右前后内外中心边缘高低温寒冷酷热干燥潮湿晴雨风雪霜露雾霾沙尘暴龙卷
坚硬柔软脆弱强大弱小繁荣衰落兴盛凋零文明火种薪火相传史记档案文献典籍铭刻记录回看图鉴
编年史时间轴星图棋盘战场前线后方动员征兵训练行军补给粮草军械城墙城门箭塔炮台要塞
`;
const EXTRA_SYMBOLS = "…—–·•◆■▲●○◎●◇□△▽○☆★→←↑↓↔⇒⇐⟶·°℃¥€£%‰№†‡¶§";

function collectCharset() {
  const set = new Set();
  const add = (s) => { for (const ch of s) set.add(ch); };

  // 基础 ASCII（可见字符）
  for (let c = 0x20; c <= 0x7e; c += 1) set.add(String.fromCharCode(c));
  // 拉丁-1 补充（西文重音、版权号等）
  for (let c = 0xa0; c <= 0xff; c += 1) set.add(String.fromCharCode(c));
  // CJK 标点（3000–303F）与全角形式（FF00–FFEF）
  for (let c = 0x3000; c <= 0x303f; c += 1) set.add(String.fromCharCode(c));
  for (let c = 0xff00; c <= 0xffef; c += 1) set.add(String.fromCharCode(c));

  add(COMMON_HAN);
  add(EXTRA_SYMBOLS);

  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!/node_modules|release|dist|\.git|artifacts/.test(full)) walk(full);
      } else if (/\.(ts|css|html|json|md)$/.test(entry.name)) {
        files.push(full);
      }
    }
  };
  walk(path.join(ROOT, "src"));
  files.push(path.join(ROOT, "index.html"));
  for (const file of files) {
    try {
      add(fs.readFileSync(file, "utf8"));
    } catch {
      /* ignore unreadable */
    }
  }
  return [...set].join("");
}

const charset = collectCharset();
console.log("[font-subset] unique glyphs:", [...charset].length);

fs.mkdirSync(path.join(ROOT, "artifacts", "fonts-orig"), { recursive: true });
for (const weight of WEIGHTS) {
  const src = path.join(FONTS, `HarmonyOS_Sans_SC_${weight}.woff2`);
  const before = fs.readFileSync(src);
  fs.writeFileSync(path.join(ROOT, "artifacts", "fonts-orig", `HarmonyOS_Sans_SC_${weight}.woff2`), before);

  const subset = await subsetFont(before, charset, { targetFormat: "woff2" });
  fs.writeFileSync(src, subset);
  const mb = (n) => (n / 1024 / 1024).toFixed(2) + " MB";
  console.log(`[font-subset] ${weight}: ${mb(before.length)} -> ${mb(subset.length)}`);
}
