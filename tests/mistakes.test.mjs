import test from "node:test";
import assert from "node:assert/strict";
import { applyResults, countMistakes, createReview, emptyMistakes, listMistakes, pruneMistakes, willClear } from "../js/mistakes.js";

const Q = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, kanji: id, text: `[${id}|よ]` }));
const res = (id, wrong, mode = "write") => [{ id, mode, wrong }];
const run = (...steps) => steps.reduce((s, r, i) => applyResults(s, r, `2026-12-${10 + i}`), emptyMistakes());

test("チェックした問題がリストに入る", () => {
  assert.deepEqual(run(res("a", true)).items, { "a:write": { wrong: 1, streak: 0, lastWrong: "2026-12-10", lastSeen: "2026-12-10" } });
});
test("チェックを取り消した(チェックなしの)問題は入らない", () => {
  assert.equal(countMistakes(run(res("a", false))), 0);
});
test("2回つづけて正解するとリストから外れる", () => {
  const s = run(res("a", true), res("a", false));
  assert.deepEqual(s.items["a:write"], { wrong: 1, streak: 1, lastWrong: "2026-12-10", lastSeen: "2026-12-11" });
  assert.equal(willClear(s, "a", "write", false), true);
  assert.equal(willClear(s, "a", "write", true), false);
  assert.equal(countMistakes(applyResults(s, res("a", false), "2026-12-12")), 0);
});
test("途中で間違えると streak が0にもどり、wrong がふえる", () => {
  const s = run(res("a", true), res("a", false), res("a", true));
  assert.equal(s.items["a:write"].streak, 0);
  assert.equal(s.items["a:write"].wrong, 2);
  assert.equal(countMistakes(applyResults(s, res("a", false), "x")), 1);
});
test("書きと読みは別々に記録される", () => {
  const s = run(res("a", true), res("a", true, "read"), res("a", false), res("a", false));
  assert.deepEqual(Object.keys(s.items), ["a:read"]);
  assert.equal(s.items["a:read"].streak, 0);
});
test("元の記録は書きかえない", () => {
  const s = run(res("a", true));
  const copy = structuredClone(s);
  applyResults(s, res("a", false), "x");
  assert.deepEqual(s, copy);
});
test("なくなった id やこわれた記録は、起動時に外れる", () => {
  const s = run(res("a", true), res("old", true));
  assert.deepEqual(Object.keys(pruneMistakes(s, ["a", "b"]).items), ["a:write"]);
  for (const bad of [null, {}, { items: null }, "x", { items: { "a:write": null, "a:draw": {} } }]) assert.equal(countMistakes(pruneMistakes(bad, ["a"])), 0);
});
test("リストが0件のとき、復習を開始できない", () => {
  assert.deepEqual(createReview(emptyMistakes(), Q, 10), []);
});
test("復習は lastSeen が古い順、同じなら wrong が多い順に選び、記録された形式で出す", () => {
  const item = (wrong, lastSeen) => ({ wrong, streak: 0, lastWrong: lastSeen, lastSeen });
  const s = { schema: 1, items: {
    "a:write": item(1, "2026-12-05"), "b:read": item(1, "2026-12-01"),
    "c:write": item(1, "2026-12-03"), "d:write": item(5, "2026-12-03") } };
  const ids = (n) => createReview(s, Q, n).map((x) => x.question.id).sort().join("");
  assert.equal(ids(1), "b");
  assert.equal(ids(2), "bd");
  assert.equal(ids(3), "bcd");
  assert.equal(ids(20), "abcd", "少なければある分だけ");
  assert.equal(createReview(s, Q, 1)[0].mode, "read");
});
test("一らんは間違えた回数が多い順", () => {
  const s = run(res("a", true), res("b", true), res("b", true));
  assert.deepEqual(listMistakes(s, Q).map((x) => [x.question.id, x.wrong]), [["b", 2], ["a", 1]]);
});
