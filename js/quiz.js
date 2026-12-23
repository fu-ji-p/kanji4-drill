// 出題のしくみ。DOM と localStorage には触らない
import { GRADE4_GROUPS } from "../data/kanji.js";

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// "家族を[愛する|あいする]。" → { before, word, yomi, after }
export function parseText(text) {
  const m = text.match(/^(.*?)\[([^|\]]+)\|([^\]]+)\](.*)$/);
  return { before: m[1], word: m[2], yomi: m[3], after: m[4] };
}

// 「4年生の漢字」の絞り込み。sub は "all" / "1"〜"10" / "pref"
export function grade4Pool(questions, sub = "all") {
  if (sub === "pref") return questions.filter((q) => q.tags?.includes("pref"));
  const group = GRADE4_GROUPS[Number(sub) - 1];
  return group ? questions.filter((q) => group.includes(q.kanji)) : questions;
}

// 1つの範囲から n 問選ぶ。まだ出していない問題(seen にないもの)を優先する。
// used には選んだ漢字と語が入る(1回の出題で同じ漢字を重ねないため)。
// 戻り値の seen が次回に使う記録。出し切ったら新しい一巡として数えなおす。
export function pickFrom(pool, n, seen = [], used = { kanji: new Set(), word: new Set() }, rng = Math.random) {
  const seenSet = new Set(seen);
  const mixed = shuffle(pool, rng);
  const fresh = mixed.filter((q) => !seenSet.has(q.id));
  const old = mixed.filter((q) => seenSet.has(q.id));
  const picked = [];
  const take = (list, allowSameWord) => {
    for (const q of list) {
      if (picked.length >= n) return;
      const { word } = parseText(q.text);
      if (used.kanji.has(q.kanji) || (!allowSameWord && used.word.has(word))) continue;
      used.kanji.add(q.kanji);
      used.word.add(word);
      picked.push(q);
    }
  };
  // 同じ語(沖の「沖縄」と縄の「沖縄」など)も、ほかに選べる問題があるうちは重ねない
  take(fresh, false);
  take(fresh, true);
  take(old, false);
  take(old, true);

  const ids = new Set(pool.map((q) => q.id));
  const next = new Set([...seen.filter((id) => ids.has(id)), ...picked.map((q) => q.id)]);
  const finished = next.size >= ids.size;
  return { picked, seen: finished ? picked.filter((q) => seenSet.has(q.id)).map((q) => q.id) : [...next] };
}

export function pickMode(format, rng = Math.random) {
  if (format === "mixed") return rng() < 0.7 ? "write" : "read";
  return format === "read" ? "read" : "write";
}

// settings: { range: "grade4"|"review"|"mix", sub, format: "write"|"read"|"mixed", count }
// seen: { 範囲の名前: [出した id] }
export function createQuiz(settings, data, seen = {}, rng = Math.random) {
  const { range, sub, format, count } = settings;
  const used = { kanji: new Set(), word: new Set() };
  const nextSeen = { ...seen };
  let picked = [];
  const add = (key, pool, n) => {
    const r = pickFrom(pool, n, seen[key], used, rng);
    nextSeen[key] = r.seen;
    picked = picked.concat(r.picked);
  };
  if (range === "review") add("review", data.review, count);
  else if (range === "grade4") add(`grade4:${sub}`, grade4Pool(data.grade4, sub), count);
  else {
    const reviewCount = Math.floor((count * 3) / 10); // 端数は4年生側に寄せる
    add("review", data.review, reviewCount);
    add("grade4:all", data.grade4, count - reviewCount);
  }
  const items = shuffle(picked, rng).map((question) => ({ question, mode: pickMode(format, rng) }));
  return { items, seen: nextSeen };
}
