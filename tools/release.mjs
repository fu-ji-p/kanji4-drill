// バージョン番号を上げる: npm run release -- patch (または minor / major)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const kind = ["major", "minor", "patch"].indexOf(process.argv[2]);
if (kind < 0) {
  console.error("使いかた: npm run release -- patch(または minor / major)");
  process.exit(1);
}
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const old = read("version.js").match(/"(\d+)\.(\d+)\.(\d+)"/).slice(1).map(Number);
const next = old.map((n, i) => (i < kind ? n : i === kind ? n + 1 : 0)).join(".");
const d = new Date();
const [y, m, day] = [d.getFullYear(), d.getMonth() + 1, d.getDate()];
const iso = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

// 先に全部の書きかえを用意し、1つでも書きかえる場所がなければ何も変えない
const edits = [
  ["version.js", /"[\d.]+"/, `"${next}"`],
  ["package.json", /"version": "[\d.]+"/, `"version": "${next}"`],
  ["sw.js", /^\/\/ version: [\d.]+/, `// version: ${next}`],
  ["index.html", /(<span id="updated">)[^<]*/, `$1${y}年${m}月${day}日`],
  ["CHANGELOG.md", /^## /m, `## v${next} - ${iso}\n\n### 追加\n\n- \n\n### 変更\n\n- \n\n### 修正\n\n- \n\n## `],
].map(([file, from, to]) => {
  const text = read(file);
  if (!from.test(text)) throw new Error(`${file} に書きかえる場所がありません`);
  return [file, text.replace(from, to)];
});
for (const [file, text] of edits) fs.writeFileSync(path.join(ROOT, file), text);
console.log(`v${old.join(".")} → v${next}\nCHANGELOG.md に変更内容を書き、使わない見出しを消してください`);
