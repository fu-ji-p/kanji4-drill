// 間違いの記録と、復習の出題。DOM と localStorage には触らない
import { shuffle } from "./quiz.js";

export const CLEAR_STREAK = 2; // 2回つづけて正解したらリストから外す
export const emptyMistakes = () => ({ schema: 1, items: {} });
export const keyOf = (id, mode) => `${id}:${mode}`;

function splitKey(key) {
  const i = key.lastIndexOf(":");
  return { id: key.slice(0, i), mode: key.slice(i + 1) };
}

// 保存データを読みこむときに使う。こわれた記録と、問題がなくなった id の記録を外す
export function pruneMistakes(state, validIds) {
  const valid = new Set(validIds);
  const next = emptyMistakes();
  if (!state || typeof state.items !== "object" || !state.items) return next;
  for (const [key, v] of Object.entries(state.items)) {
    const { id, mode } = splitKey(key);
    if (!valid.has(id) || !["write", "read"].includes(mode) || !v) continue;
    next.items[key] = {
      wrong: Number(v.wrong) || 1,
      streak: Number(v.streak) || 0,
      lastWrong: String(v.lastWrong || ""),
      lastSeen: String(v.lastSeen || ""),
    };
  }
  return next;
}

// この結果で確定すると「クリア」になるか
export function willClear(state, id, mode, wrong) {
  const item = state.items[keyOf(id, mode)];
  return !!item && !wrong && item.streak + 1 >= CLEAR_STREAK;
}

// results: [{ id, mode, wrong }]。元の state は変えず、新しい state を返す
export function applyResults(state, results, today) {
  const items = { ...state.items };
  for (const { id, mode, wrong } of results) {
    const key = keyOf(id, mode);
    const old = items[key];
    if (wrong) {
      items[key] = { wrong: (old?.wrong || 0) + 1, streak: 0, lastWrong: today, lastSeen: today };
    } else if (old) {
      if (willClear({ items }, id, mode, false)) delete items[key];
      else items[key] = { ...old, streak: old.streak + 1, lastSeen: today };
    }
  }
  return { ...state, items };
}

export const countMistakes = (state) => Object.keys(state.items).length;

// 復習の問題を選ぶ。lastSeen が古い順、同じなら wrong が多い順に選び、最後に順番をまぜる。
// リストが空なら空の配列を返す(復習は始められない)
export function createReview(state, questions, count, rng = Math.random) {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const sorted = Object.entries(state.items)
    .map(([key, v]) => ({ ...splitKey(key), ...v }))
    .filter((x) => byId.has(x.id))
    .sort((a, b) => (a.lastSeen < b.lastSeen ? -1 : a.lastSeen > b.lastSeen ? 1 : b.wrong - a.wrong));
  // 同じ問題の書きと読みを一度に出すと答えが見えるので、ほかにあればそちらを先にする
  const ids = new Set();
  const first = [], later = [];
  for (const x of sorted) (ids.has(x.id) ? later : (ids.add(x.id), first)).push(x);
  return shuffle([...first, ...later].slice(0, count), rng)
    .map((x) => ({ question: byId.get(x.id), mode: x.mode }));
}

// 「このアプリについて」の一らん用。間違えた回数が多い順
export function listMistakes(state, questions) {
  const byId = new Map(questions.map((q) => [q.id, q]));
  return Object.entries(state.items)
    .map(([key, v]) => { const { id, mode } = splitKey(key); return { question: byId.get(id), mode, wrong: v.wrong }; })
    .filter((x) => x.question)
    .sort((a, b) => b.wrong - a.wrong);
}
