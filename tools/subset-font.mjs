// 教科書体フォントを、アプリで使う文字だけに小さくする: npm install && npm run font
import fs from "node:fs";
import path from "node:path";
import subsetFont from "subset-font";
import { GRADE1, GRADE2, GRADE3, GRADE4 } from "../data/kanji.js";
import { QUESTIONS_GRADE4 } from "../data/questions-grade4.js";
import { QUESTIONS_REVIEW } from "../data/review.js";
import { ROOT, loadFont } from "./font-source.mjs";

const range = (a, b) => String.fromCodePoint(...Array.from({ length: b - a + 1 }, (_, i) => a + i));
const text = [
  range(0x20, 0x7e), range(0x3041, 0x3096), range(0x30a1, 0x30fc), "、。「」『』・!?()ー…〜×々",
  GRADE1, GRADE2, GRADE3, GRADE4, "小4漢字練習",
  ...[...QUESTIONS_GRADE4, ...QUESTIONS_REVIEW].map((q) => q.text + (q.note || "")),
].join("");
const chars = [...new Set(text)].sort().join("");
const out = await subsetFont(await loadFont(), chars, { targetFormat: "woff2" });
fs.writeFileSync(path.join(ROOT, "fonts/klee-one-subset.woff2"), out);
fs.writeFileSync(path.join(ROOT, "tools/font-chars.txt"), chars);
console.log(`${[...chars].length}文字、${Math.round(out.length / 1024)}KB`);
