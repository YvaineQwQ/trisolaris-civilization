import { readFileSync, writeFileSync } from "node:fs";

const src = "public/textures/contour-a.svg";
const dst = "public/textures/contour-light.svg";
const svg = readFileSync(src, "utf8");
writeFileSync(dst, svg.split('stroke="#000"').join('stroke="#EDEDED"'));
console.log("written", dst);
