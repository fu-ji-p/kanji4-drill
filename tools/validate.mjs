// 問題データの検証。違反が1つでもあれば終了コード1で終わる。
//   npm run validate
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GRADE1, GRADE2, GRADE3, GRADE4, PREF_KANJI } from "../data/kanji.js";
import { READINGS, SPECIAL_WORDS } from "./readings.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const CATEGORIES = ["similar", "complex", "homophone", "okurigana", "special"];
const ALLOWED = new Set(GRADE1 + GRADE2 + GRADE3 + GRADE4);
const HAN = /\p{Script=Han}/u;
const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);

// --- 読みの照合(注意のみ。連濁や促音は許す) ---
const toHira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
const VOICED = { か: "が", き: "ぎ", く: "ぐ", け: "げ", こ: "ご", さ: "ざ", し: "じ", す: "ず", せ: "ぜ", そ: "ぞ",
  た: "だ", ち: "ぢ", つ: "づ", て: "で", と: "ど", は: "ばぱ", ひ: "びぴ", ふ: "ぶぷ", へ: "べぺ", ほ: "ぼぽ" };
function readingForms(k) {
  const forms = [];
  for (const r of (READINGS[k] || "").split(" ").filter(Boolean)) {
    const isOn = /[ァ-ヶ]/.test(r);
    const h = toHira(r);
    const stems = isOn ? [h] : Array.from({ length: h.length }, (_, i) => h.slice(0, i + 1));
    // 「合う→合(あい)」のような名詞の形
    if (!isOn && "うくぐすつぬぶむる".includes(h.at(-1))) stems.push(h.slice(0, -1) + "いきぎしちにびみり"["うくぐすつぬぶむる".indexOf(h.at(-1))]);
    for (const s of stems) {
      const heads = [s, ...[...(VOICED[s[0]] || "")].map((v) => v + s.slice(1))];
      for (const x of heads) {
        forms.push({ form: x, isOn });
        if (isOn && x.length > 1 && /[つくちき]$/.test(x)) forms.push({ form: x.slice(0, -1) + "っ", isOn });
      }
    }
  }
  return forms;
}
// 読みを1字ずつに分けられれば、ねらいの漢字が音・訓のどちらで読まれたかの集合を返す
function matchReading(word, yomi, target) {
  const kinds = new Set();
  const walk = (i, j, kind) => {
    if (i === word.length) { if (j === yomi.length) kinds.add(kind); return; }
    const c = word[i];
    if (!HAN.test(c)) { if (yomi[j] === toHira(c)) walk(i + 1, j + 1, kind); return; }
    for (const { form, isOn } of readingForms(c)) {
      if (yomi.startsWith(form, j)) walk(i + 1, j + form.length, c === target ? (isOn ? "on" : "kun") : kind);
    }
  };
  walk(0, 0, null);
  return kinds;
}

export function parseText(text) {
  const all = [...text.matchAll(/\[([^[\]|]+)\|([^[\]|]+)\]/g)];
  if (all.length !== 1 || (text.match(/[[\]|]/g) || []).length !== 3) return null;
  const m = all[0];
  return { before: text.slice(0, m.index), word: m[1], yomi: m[2], after: text.slice(m.index + m[0].length) };
}

function checkQuestions(list, isReview, seenId, seenText) {
  const kinds = {};
  for (const q of list) {
    const w = q.id || JSON.stringify(q);
    if (!q.id) err(w, "id がない");
    if (seenId.has(q.id)) err(w, "id が重複している");
    seenId.add(q.id);
    if (seenText.has(q.text)) err(w, `text が重複している: ${q.text}`);
    seenText.add(q.text);
    if ([...(q.kanji || "")].length !== 1) err(w, "kanji が1字ではない");
    if ([...q.text].length > 30) err(w, `text が30字をこえている(${[...q.text].length}字)`);
    if (q.note && [...q.note].length > 20) err(w, `note が20字をこえている(${[...q.note].length}字)`);
    if (isReview && !CATEGORIES.includes(q.category)) err(w, `category が正しくない: ${q.category}`);
    if (!isReview && !GRADE4.includes(q.kanji)) err(w, `4年生の漢字ではない: ${q.kanji}`);
    if ((q.tags || []).includes("pref") && !PREF_KANJI.includes(q.kanji)) err(w, "pref は都道府県の漢字だけにつける");
    const p = parseText(q.text);
    if (!p) { err(w, `[漢字|よみ] がちょうど1か所ではない: ${q.text}`); continue; }
    if (!p.word.includes(q.kanji)) err(w, `囲みの中に「${q.kanji}」がない`);
    if ((p.before + p.after).includes(q.kanji)) err(w, `囲みの外に「${q.kanji}」が出ている: ${q.text}`);
    for (const c of p.word) if (HAN.test(c) && !ALLOWED.has(c)) err(w, `囲みの中に1〜4年生で習わない漢字がある: ${c}`);
    if (!/^[ぁ-んー]+$/.test(p.yomi)) err(w, `よみがひらがなだけではない: ${p.yomi}`);
    for (const c of p.word) {
      if (HAN.test(c) && c !== q.kanji && (p.before + p.after).includes(c)) warnings.push(`${w}: 答えの「${c}」が囲みの外にも出ている: ${q.text}`);
    }
    const got = (kinds[q.kanji] ??= new Set());
    if (SPECIAL_WORDS[p.word] === p.yomi) got.add("special");
    else {
      const m = matchReading(p.word, p.yomi, q.kanji);
      if (!m.size) warnings.push(`${w}: 小学校で習う音訓で読めるか確認: ${p.word}(${p.yomi})`);
      m.forEach((x) => got.add(x));
    }
  }
  return kinds;
}

const { QUESTIONS_GRADE4 } = await import("../data/questions-grade4.js");
const { QUESTIONS_REVIEW } = await import("../data/review.js");
const ids = new Set(), texts = new Set();
const kinds = checkQuestions(QUESTIONS_GRADE4, false, ids, texts);
checkQuestions(QUESTIONS_REVIEW, true, ids, texts);

for (const k of GRADE4) {
  const n = QUESTIONS_GRADE4.filter((q) => q.kanji === k).length;
  if (n < 2) err(k, `問題が${n}問しかない(2問以上必要)`);
  const r = READINGS[k];
  if (/[ァ-ヶ]/.test(r) && /[ぁ-ん]/.test(r)) {
    if (!kinds[k]?.has("on")) err(k, `音読みの問題がない(${r})`);
    if (!kinds[k]?.has("kun")) err(k, `訓読みの問題がない(${r})`);
  }
}
for (const k of PREF_KANJI) {
  if (!QUESTIONS_GRADE4.some((q) => q.kanji === k && q.tags?.includes("pref"))) err(k, "都道府県名の問題がない");
}
if (QUESTIONS_REVIEW.length < 100) err("review.js", `おさらいが${QUESTIONS_REVIEW.length}問しかない(100問以上必要)`);

// --- sw.js の事前キャッシュ一覧と実ファイル ---
const swPath = path.join(ROOT, "sw.js");
if (fs.existsSync(swPath)) {
  const block = fs.readFileSync(swPath, "utf8").match(/PRECACHE\s*=\s*\[([\s\S]*?)\]/)?.[1] || "";
  const listed = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((f) => f !== "./");
  const actual = ["index.html", "manifest.webmanifest", "version.js"];
  for (const d of ["css", "js", "data", "fonts", "icons"]) {
    for (const f of fs.readdirSync(path.join(ROOT, d))) if (!f.startsWith(".") && /\.(css|js|woff2|png|svg)$/.test(f)) actual.push(`${d}/${f}`);
  }
  for (const f of listed) if (!fs.existsSync(path.join(ROOT, f))) err("sw.js", `一覧にあるファイルがない: ${f}`);
  for (const f of actual) if (!listed.includes(f)) err("sw.js", `一覧にのっていない: ${f}`);
}

// --- フォントに入っている文字 ---
const charsPath = path.join(ROOT, "tools/font-chars.txt");
if (fs.existsSync(charsPath)) {
  const have = new Set(fs.readFileSync(charsPath, "utf8"));
  const missing = new Set([...QUESTIONS_GRADE4, ...QUESTIONS_REVIEW].flatMap((q) => [...q.text, ...(q.note || "")]).filter((c) => !have.has(c)));
  if (missing.size) err("fonts", `フォントにない文字がある。npm run font を実行する: ${[...missing].join("")}`);
}

// --- バージョン番号 ---
const ver = fs.readFileSync(path.join(ROOT, "version.js"), "utf8").match(/"(.+?)"/)?.[1];
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
if (ver !== pkg) err("version.js", `package.json の番号とちがう(${ver} / ${pkg})`);

console.log(`4年生 ${QUESTIONS_GRADE4.length}問(${new Set(QUESTIONS_GRADE4.map((q) => q.kanji)).size}字)、おさらい ${QUESTIONS_REVIEW.length}問`);
for (const c of CATEGORIES) console.log(`  ${c}: ${QUESTIONS_REVIEW.filter((q) => q.category === c).length}問`);
if (warnings.length) console.log(`\n注意 ${warnings.length}件(人が確認する)\n` + warnings.map((w) => "  " + w).join("\n"));
if (errors.length) {
  console.error(`\n違反 ${errors.length}件\n` + errors.map((e) => "  " + e).join("\n"));
  process.exit(1);
}
console.log("\n違反 0件");
