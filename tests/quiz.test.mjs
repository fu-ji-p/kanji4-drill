import test from "node:test";
import assert from "node:assert/strict";
import { createQuiz, grade4Pool, parseText, pickFrom } from "../js/quiz.js";
import { GRADE4, GRADE4_GROUPS, PREF_KANJI } from "../data/kanji.js";
import { QUESTIONS_GRADE4 as grade4 } from "../data/questions-grade4.js";
import { QUESTIONS_REVIEW as review } from "../data/review.js";

const data = { grade4, review };
const base = { range: "mix", sub: "all", format: "write", count: 10 };
const quiz = (s, seen) => createQuiz({ ...base, ...s }, data, seen);
const SUBS = ["all", "pref", ...GRADE4_GROUPS.map((_, i) => String(i + 1))];

test("指定した問題数が返り、同じ漢字が重ならない(全範囲・全問題数)", () => {
  for (const range of ["grade4", "review", "mix"]) {
    for (const sub of range === "grade4" ? SUBS : ["all"]) {
      for (const count of [5, 10, 20]) {
        let seen = {};
        for (let i = 0; i < 20; i++) {
          const r = quiz({ range, sub, count }, seen);
          seen = r.seen;
          assert.equal(r.items.length, count, `${range} ${sub} ${count}`);
          assert.equal(new Set(r.items.map((x) => x.question.kanji)).size, count);
        }
      }
    }
  }
});

test("ミックスは4年生7割・おさらい3割で、端数は4年生に寄せる", () => {
  for (const [count, g4] of [[5, 4], [10, 7], [20, 14]]) {
    const { items } = quiz({ count });
    assert.equal(items.filter((x) => x.question.id.startsWith("g4-")).length, g4);
  }
});

test("未出題の問題を優先し、出し切ると一巡しなおす", () => {
  const pool = Array.from({ length: 12 }, (_, i) => ({ id: `q${i}`, kanji: String.fromCodePoint(0x4e00 + i), text: `[語${i}|ご]。` }));
  let seen = [];
  const first = [];
  for (let i = 0; i < 2; i++) {
    const r = pickFrom(pool, 5, seen);
    first.push(...r.picked.map((q) => q.id));
    seen = r.seen;
  }
  assert.equal(new Set(first).size, 10);
  const third = pickFrom(pool, 5, seen);
  const ids = third.picked.map((q) => q.id);
  for (const q of pool) if (!first.includes(q.id)) assert.ok(ids.includes(q.id), "残りの2問が必ず出る");
  assert.equal(third.seen.length, 3, "新しい一巡で出した3問だけが記録に残る");
  const exact = pickFrom(pool.slice(0, 5), 5, []);
  assert.deepEqual(exact.seen, [], "ちょうど出し切ったら記録を消す");
});

test("実データでも全問題が一巡で出る", () => {
  let seen = {};
  const got = new Set();
  for (let i = 0; i < 200 && got.size < grade4.length; i++) {
    const r = quiz({ range: "grade4", count: 20 }, seen);
    r.items.forEach((x) => got.add(x.question.id));
    seen = r.seen;
  }
  assert.equal(got.size, grade4.length);
});

test("絞り込みが範囲外の問題を出さない", () => {
  GRADE4_GROUPS.forEach((g, i) => {
    const { items } = quiz({ range: "grade4", sub: String(i + 1), count: 20 });
    assert.ok(items.every((x) => g.includes(x.question.kanji)));
  });
  const pref = grade4Pool(grade4, "pref");
  assert.ok(pref.every((q) => PREF_KANJI.includes(q.kanji) && /^[都道府県]/.test(parseText(q.text).after)));
  assert.equal(new Set(pref.map((q) => q.kanji)).size, 20);
  assert.ok(quiz({ range: "review" }).items.every((x) => x.question.id.startsWith("rv-")));
});

test("まとまりは20字ずつで、10番目だけ22字", () => {
  assert.deepEqual(GRADE4_GROUPS.map((g) => g.length), [...Array(9).fill(20), 22]);
  assert.equal(GRADE4_GROUPS.join(""), GRADE4);
});

test("形式の設定どおりに出る。「混ぜる」は書き7割・読み3割", () => {
  assert.ok(quiz({ format: "write" }).items.every((x) => x.mode === "write"));
  assert.ok(quiz({ format: "read" }).items.every((x) => x.mode === "read"));
  let write = 0;
  for (let i = 0; i < 200; i++) write += quiz({ format: "mixed", count: 20 }).items.filter((x) => x.mode === "write").length;
  assert.ok(write / 4000 > 0.65 && write / 4000 < 0.75, `書きの割合 ${write / 4000}`);
});

test("問題文を分けられる", () => {
  assert.deepEqual(parseText("家族を[愛する|あいする]。"), { before: "家族を", word: "愛する", yomi: "あいする", after: "。" });
});
