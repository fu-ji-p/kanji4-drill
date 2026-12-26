// 4年生の漢字の習得率。DOM と localStorage には触らない
export const MASTER_STREAK = 2; // 書きで2回つづけて正解したら「習得」
export const emptyMastery = () => ({ schema: 1, items: {} });

// 保存データを読みこむときに使う。こわれた記録と、対象でない漢字の記録を外す
export function pruneMastery(state, kanjiList) {
  const valid = new Set(kanjiList);
  const next = emptyMastery();
  if (!state || typeof state.items !== "object" || !state.items) return next;
  for (const [kanji, v] of Object.entries(state.items)) {
    if (!valid.has(kanji) || !v) continue;
    const streak = Math.min(MASTER_STREAK, Math.max(0, Math.floor(Number(v.streak)) || 0));
    next.items[kanji] = { streak, id: String(v.id || ""), day: String(v.day || "") };
  }
  return next;
}

// results: [{ id, kanji, mode, wrong }]。元の state は変えず、新しい state を返す。
// 数えるのは書きだけ。答えを見たすぐあとの解きなおし(同じ日の同じ問題)の正解は数えない
export function applyMastery(state, results, kanjiList, today) {
  const valid = new Set(kanjiList);
  const items = { ...state.items };
  for (const { id, kanji, mode, wrong } of results) {
    if (mode !== "write" || !valid.has(kanji)) continue;
    const old = items[kanji];
    if (!wrong && old?.id === id && old.day === today) continue;
    const streak = wrong ? 0 : Math.min(MASTER_STREAK, (old?.streak || 0) + 1);
    items[kanji] = { streak, id, day: today };
  }
  return { ...state, items };
}

// percent は切り捨て。全部習得したときだけ100になる
export function summarize(state, kanjiList) {
  const list = [...kanjiList];
  const streaks = list.map((k) => state.items[k]?.streak || 0);
  const mastered = streaks.filter((s) => s >= MASTER_STREAK).length;
  const almost = streaks.filter((s) => s > 0 && s < MASTER_STREAK).length;
  return { total: list.length, mastered, almost, percent: Math.floor((mastered * 100) / list.length) };
}
