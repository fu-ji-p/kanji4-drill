import test from "node:test";
import assert from "node:assert/strict";
import { applyMastery, emptyMastery, pruneMastery, summarize } from "../js/mastery.js";
import { GRADE4 } from "../data/kanji.js";

const LIST = "愛案以";
const r = (id, wrong = false, mode = "write", kanji = "愛") => ({ id, kanji, mode, wrong });
// steps: [日付, 結果]
const run = (...steps) => steps.reduce((s, [day, x]) => applyMastery(s, [x], LIST, day), emptyMastery());
const streak = (s, k = "愛") => s.items[k]?.streak ?? 0;

test("書きで2回つづけて正解すると習得になる", () => {
  const one = run(["d1", r("a")]);
  assert.deepEqual(summarize(one, LIST), { total: 3, mastered: 0, almost: 1, percent: 0 });
  const two = run(["d1", r("a")], ["d1", r("b")]);
  assert.deepEqual(summarize(two, LIST), { total: 3, mastered: 1, almost: 0, percent: 33 });
});
test("同じ問題は、同じ日に解きなおしても数えない。別の日なら数える", () => {
  assert.equal(streak(run(["d1", r("a")], ["d1", r("a")])), 1);
  assert.equal(streak(run(["d1", r("a", true)], ["d1", r("a")])), 0);
  assert.equal(streak(run(["d1", r("a")], ["d2", r("a")])), 2);
});
test("習得した漢字も、間違えると習得から外れる", () => {
  const s = run(["d1", r("a")], ["d1", r("b")], ["d2", r("a", true)]);
  assert.equal(summarize(s, LIST).mastered, 0);
  assert.equal(streak(s), 0);
});
test("同じ日に解きなおして間違えたときも外れる", () => {
  assert.equal(streak(run(["d1", r("a")], ["d1", r("a", true)])), 0);
});
test("読みと、4年生以外の漢字は数えない", () => {
  const s = run(["d1", r("a", false, "read")], ["d1", r("a", true, "read")], ["d1", r("x", false, "write", "犬")]);
  assert.deepEqual(s.items, {});
});
test("元の state を変えない", () => {
  const s = emptyMastery();
  applyMastery(s, [r("a")], LIST, "d1");
  assert.deepEqual(s, emptyMastery());
});
test("202字全部を習得したときだけ100%になる", () => {
  const items = Object.fromEntries([...GRADE4].map((k) => [k, { streak: 2, id: "a", day: "d1" }]));
  assert.deepEqual(summarize({ items }, GRADE4), { total: 202, mastered: 202, almost: 0, percent: 100 });
  items["愛"].streak = 1;
  assert.equal(summarize({ items }, GRADE4).percent, 99);
});
test("こわれた保存データを読んでも止まらない", () => {
  for (const bad of [null, 3, "x", {}, { items: null }]) assert.deepEqual(pruneMastery(bad, LIST), emptyMastery());
  const s = pruneMastery({ items: { 愛: { streak: 99 }, 案: null, 以: { streak: "x" }, 犬: { streak: 2 } } }, LIST);
  assert.deepEqual(s.items, { 愛: { streak: 2, id: "", day: "" }, 以: { streak: 0, id: "", day: "" } });
});
