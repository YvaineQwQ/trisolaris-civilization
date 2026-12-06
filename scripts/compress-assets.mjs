/**
 * 图片/纹理压缩：
 *  1) 所有 JPG 用 mozjpeg q72 重编码（保持原文件名与路径，引用不变）。
 *  2) 4 张大星体 PNG（images/star-*.png、images/planet.png）转 WebP q85，
 *     同步删除 .png（需配合 art.ts 改成 .webp）。
 *  3) 徽章 / 云层 PNG 缩到 1024（保留 PNG 与 alpha）。
 *  4) 删除 public/startup 中未被源码引用的历史大图（2048 / v6 / v7-black / v7-ink）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const mb = (n) => (n / 1024 / 1024).toFixed(2) + "MB";
const rel = (p) => path.relative(PUBLIC, p).replace(/\\/g, "/");

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

/* 1) JPEG 重编码 */
const jpegs = walk(PUBLIC).filter((p) => /\.jpe?g$/i.test(p));
for (const f of jpegs) {
  try {
    const before = fs.statSync(f).size;
    // 先读入内存再交给 sharp：避免 libvips 在 Windows 上保持输入文件句柄，
    // 导致随后 writeFileSync 打开失败（UNKNOWN -4094）。
    const input = fs.readFileSync(f);
    const out = await sharp(input).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
    if (out.length < before * 0.97) {
      fs.writeFileSync(f, out);
      console.log("JPG   ", rel(f), mb(before), "->", mb(out.length));
    }
  } catch (error) {
    console.log("SKIP  ", rel(f), "-", String(error.message || error).split("\n")[0]);
  }
}

/* 2) 星体 PNG → WebP */
for (const p of ["images/star-a.png", "images/star-b.png", "images/star-c.png", "images/planet.png"]) {
  const full = path.join(PUBLIC, p);
  if (!fs.existsSync(full)) continue;
  const before = fs.statSync(full).size;
  const out = await sharp(fs.readFileSync(full)).webp({ quality: 85 }).toBuffer();
  const wp = full.replace(/\.png$/i, ".webp");
  fs.writeFileSync(wp, out);
  fs.rmSync(full);
  console.log("WEBP  ", rel(full), mb(before), "->", mb(out.length));
}

/* 3) 徽章 / 云层缩到 1024 */
for (const p of [
  "startup/council-emblem-v7.png",
  "startup/council-emblem-v7-mark.png",
  "startup/council-emblem-v7-mark-ink.png",
  "textures/planet-clouds.png",
]) {
  const full = path.join(PUBLIC, p);
  if (!fs.existsSync(full)) continue;
  const before = fs.statSync(full).size;
  const out = await sharp(fs.readFileSync(full))
    .resize({ width: 1024, withoutEnlargement: true })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();
  if (out.length < before) {
    fs.writeFileSync(full, out);
    console.log("RESIZE", rel(full), mb(before), "->", mb(out.length));
  }
}

/* 4) 删除未引用的历史大图 */
for (const p of [
  "startup/council-emblem-2048-black.png",
  "startup/council-emblem-2048-transparent.png",
  "startup/council-emblem-v6-black.png",
  "startup/council-emblem-v6-mark.png",
  "startup/council-emblem-v6.png",
  "startup/council-emblem-v7-black.png",
  "startup/council-emblem-v7-ink.png",
]) {
  const full = path.join(PUBLIC, p);
  if (fs.existsSync(full)) {
    fs.rmSync(full);
    console.log("DEL   ", p);
  }
}
