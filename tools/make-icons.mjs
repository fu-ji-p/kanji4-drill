// アイコンを作る: npm install && npm run icons
// icons/icon.svg(「漢」の字は図形にしてある)を元に、各サイズの PNG を書き出す
import fs from "node:fs";
import path from "node:path";
import opentype from "opentype.js";
import { Resvg } from "@resvg/resvg-js";
import { ROOT, loadFont } from "./font-source.mjs";

const buf = await loadFont();
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const svg = (size, grid = true) => {
  const b = font.getPath("漢", 0, 0, size).getBoundingBox();
  const d = font.getPath("漢", 256 - (b.x1 + b.x2) / 2, 256 - (b.y1 + b.y2) / 2, size).toPathData(1);
  const lines = grid ? '<path d="M256 0V512M0 256H512" stroke="#fff" stroke-opacity=".28" stroke-width="5" stroke-dasharray="16 16"/>' : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#b5321c"/>${lines}<path d="${d}" fill="#fff"/></svg>\n`;
};
const png = (name, source, width) => fs.writeFileSync(path.join(ROOT, "icons", name),
  new Resvg(source, { fitTo: { mode: "width", value: width }, background: "#b5321c" }).render().asPng());

const normal = svg(400);
fs.writeFileSync(path.join(ROOT, "icons/icon.svg"), normal);
png("icon-192.png", normal, 192);
png("icon-512.png", normal, 512);
png("apple-touch-icon.png", normal, 180);
png("icon-maskable-512.png", svg(310), 512); // 丸く切りぬかれても字が欠けない大きさ
console.log("アイコンを書き出しました");
