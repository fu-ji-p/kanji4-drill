// 画面の切りかえとイベント
import { GRADE4, GRADE4_GROUPS, PREF_KANJI } from "../data/kanji.js";
import { QUESTIONS_GRADE4 } from "../data/questions-grade4.js";
import { QUESTIONS_REVIEW } from "../data/review.js";
import { createQuiz, parseText } from "./quiz.js";
import { applyResults, countMistakes, createReview, emptyMistakes, listMistakes, pruneMistakes, willClear } from "./mistakes.js";
import { applyMastery, pruneMastery, summarize } from "./mastery.js";
import { load, save } from "./storage.js";
import { applyUpdate, checkUpdate, initPwa, isIOS, isStandalone, promptInstall } from "./pwa.js";

const $ = (s) => document.querySelector(s);
const ALL = [...QUESTIONS_GRADE4, ...QUESTIONS_REVIEW];
const DATA = { grade4: QUESTIONS_GRADE4, review: QUESTIONS_REVIEW };
const MODE_NAME = { write: "書き", read: "読み" };
const NUMBERS = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
const RANGE_NOTE = {
  grade4: "4年生で習う202字から出ます",
  review: "1〜3年生の間違えやすい漢字から出ます",
  mix: "4年生の漢字7割と、おさらい3割です",
};
const DEFAULTS = { range: "mix", sub: "all", format: "write", count: 10 };
const CHOICES = {
  range: ["grade4", "review", "mix"],
  sub: ["all", ...GRADE4_GROUPS.map((_, i) => String(i + 1)), "pref"],
  format: ["write", "read", "mixed"],
  count: [5, 10, 20],
};

let screen = "";
let settings = loadSettings();
let mistakes = pruneMistakes(load("mistakes", null), ALL.map((q) => q.id));
let mastery = pruneMastery(load("mastery", null), GRADE4);
let session = null; // { items: [{ question, mode }], wrong: Set(番号), review: 復習かどうか }
let canInstall = false;

function loadSettings() {
  const s = { ...DEFAULTS, ...load("settings", {}) };
  for (const k of Object.keys(DEFAULTS)) if (!CHOICES[k].includes(s[k])) s[k] = DEFAULTS[k];
  return s;
}

function el(tag, className, ...children) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...children);
  return e;
}

function today() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
}

// ---- 画面の切りかえ ----
function show(name) {
  screen = name;
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== name;
  scrollTo(0, 0);
  if (name === "home") renderHome();
  else {
    // スマホの「もどる」でアプリごと閉じないように、履歴を1つ積む
    if (!history.state?.inner) history.pushState({ inner: true }, "");
    $(`#${name} [tabindex="-1"]`)?.focus({ preventScroll: true });
  }
  keepAwake(name === "quiz");
}

addEventListener("popstate", async () => {
  if (screen === "home") return;
  if (screen === "about") { show("home"); return; }
  history.pushState({ inner: true }, "");
  if ($("#dialog").open) return;
  if (screen === "answer") finish(() => show("home"));
  else quit();
});

let resolveDialog = null;
function ask(text) {
  const d = $("#dialog");
  $("#dialog-text").textContent = text;
  d.showModal();
  return new Promise((r) => { resolveDialog = r; });
}
function closeDialog(answer) {
  $("#dialog").close();
  resolveDialog?.(answer);
  resolveDialog = null;
}
$("#dialog-yes").addEventListener("click", () => closeDialog(true));
$("#dialog-no").addEventListener("click", () => closeDialog(false));
$("#dialog").addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(false); });

// ---- 画面が自動で消えないようにする ----
let wakeLock = null;
let wantAwake = false;
async function keepAwake(on) {
  wantAwake = on;
  try {
    if (on && !wakeLock && document.visibilityState === "visible") {
      const lock = await navigator.wakeLock?.request("screen");
      if (!lock) return;
      if (!wantAwake) { lock.release(); return; }
      wakeLock = lock;
      lock.addEventListener("release", () => { wakeLock = null; });
    } else if (!on) {
      await wakeLock?.release();
    }
  } catch { /* 使えない端末では何もしない */ }
}
document.addEventListener("visibilitychange", () => { if (wantAwake) keepAwake(true); });

// ---- 習得率 ----
function renderMastery() {
  const { total, mastered, almost, percent } = summarize(mastery, GRADE4);
  for (const e of document.querySelectorAll(".mastery-percent")) e.textContent = `${percent}%`;
  $("#mastery-count").textContent = `${total}字のうち ${mastered}字`;
  $("#mastery-almost").textContent = almost ? `あと1回で習得 ${almost}字` : "";
  // CSP で style 属性は使えないので、SVG の属性で長さを変える
  $("#mastery-bar .done").setAttribute("width", mastered);
  $("#mastery-bar .almost").setAttribute("x", mastered);
  $("#mastery-bar .almost").setAttribute("width", almost);
}

// ---- ホーム ----
function renderHome() {
  renderMastery();
  for (const k of ["range", "format", "count"]) {
    $(`#settings [name="${k}"][value="${settings[k]}"]`).checked = true;
  }
  $("#sub").value = settings.sub;
  $("#range-note").textContent = RANGE_NOTE[settings.range];
  $("#sub-area").hidden = settings.range !== "grade4";
  const kanji = settings.sub === "pref" ? PREF_KANJI : GRADE4_GROUPS[Number(settings.sub) - 1] || "";
  $("#sub-kanji").textContent = kanji;
  $("#sub-kanji").hidden = !kanji;

  const n = countMistakes(mistakes);
  $("#review-button").disabled = n === 0;
  $("#review-button").textContent = n ? `復習(間違えた問題) ${n}問` : "間違えた問題はありません";
  $("#install-area").hidden = isStandalone() || !(canInstall || isIOS());
}

$("#sub").append(...CHOICES.sub.map((v) => {
  const name = v === "all" ? "全部" : v === "pref" ? "都道府県の漢字"
    : `まとまり${v}(${GRADE4_GROUPS[v - 1].slice(0, 3)}…)`;
  return new Option(name, v);
}));
$("#settings").addEventListener("change", (e) => {
  const { name, value } = e.target;
  settings = { ...settings, [name]: name === "count" ? Number(value) : value };
  save("settings", settings);
  renderHome();
});
$("#settings").addEventListener("submit", (e) => e.preventDefault());

// ---- 問題 ----
function startSession(items, review) {
  session = { items, review, wrong: new Set() };
  $("#quiz-list").replaceChildren(...items.map(renderQuestion));
  for (const e of document.querySelectorAll(".review-label")) e.hidden = !review;
  renderMastery();
  show("quiz");
}
function startNew() {
  const quiz = createQuiz(settings, DATA, load("seen", {}) || {});
  save("seen", quiz.seen);
  startSession(quiz.items, false);
}
function startReview() {
  const items = createReview(mistakes, ALL, settings.count);
  if (items.length) startSession(items, true);
  else show("home");
}

function numberCell(i, mode) {
  return el("div", "num", el("b", "", NUMBERS[i]), el("span", "mode", MODE_NAME[mode]));
}
function sentence({ question, mode }) {
  const t = parseText(question.text);
  return el("p", "sentence", t.before, el("span", "target", mode === "write" ? t.yomi : t.word), t.after);
}
function renderQuestion(item, i) {
  return el("li", "", numberCell(i, item.mode), el("div", "", sentence(item)));
}

async function quit() {
  if (await ask("やめて、ホームにもどる?")) show("home");
}

// ---- 答え合わせ ----
function showAnswers() {
  session.wrong.clear();
  $("#answer-list").replaceChildren(...session.items.map(renderAnswer));
  $("#retry-wrong").hidden = true;
  show("answer");
}
function renderAnswer(item, i) {
  const { question, mode } = item;
  const { word, yomi } = parseText(question.text);
  const answer = mode === "write"
    ? el("div", "masu", ...[...word].map((c) => el("span", "", c)))
    : el("div", "yomi", yomi);
  if (mode === "write") { answer.setAttribute("role", "img"); answer.setAttribute("aria-label", word); }
  const button = el("button", "wrong-btn", el("span", "mark", "×"), "間違えた");
  button.type = "button";
  button.setAttribute("aria-label", `${i + 1}番を間違えた`);
  const clear = el("span", "clear-mark", "クリア");
  const body = el("div", "", sentence(item), el("div", "reply", answer, button));
  if (question.note) body.append(el("p", "answer-note", question.note));
  body.append(clear);
  const li = el("li", "", numberCell(i, mode), body);

  const paint = () => {
    const wrong = session.wrong.has(i);
    button.setAttribute("aria-pressed", String(wrong));
    li.classList.toggle("wrong", wrong);
    clear.hidden = !willClear(mistakes, question.id, mode, wrong);
    $("#retry-wrong").hidden = session.wrong.size === 0;
  };
  button.addEventListener("click", () => {
    if (!session.wrong.delete(i)) session.wrong.add(i);
    paint();
  });
  paint();
  return li;
}

// その回の結果を確定して保存してから、次へ進む
function finish(next) {
  const results = session.items.map((x, i) => ({ id: x.question.id, kanji: x.question.kanji, mode: x.mode, wrong: session.wrong.has(i) }));
  mistakes = applyResults(mistakes, results, today());
  save("mistakes", mistakes);
  mastery = applyMastery(mastery, results, GRADE4, today());
  save("mastery", mastery);
  next();
}

// ---- このアプリについて ----
function renderMistakes() {
  const list = listMistakes(mistakes, ALL);
  $("#clear-button").hidden = list.length === 0;
  if (!list.length) {
    $("#mistake-list").replaceChildren(el("p", "", "間違えた問題はありません"));
    return;
  }
  const row = (tag, cells) => el("tr", "", ...cells.map((c) => el(tag, "", c)));
  const body = list.map(({ question, mode, wrong }) => {
    const tr = row("td", [question.kanji, parseText(question.text).word, MODE_NAME[mode], `${wrong}回`]);
    tr.children[0].className = tr.children[1].className = "k";
    return tr;
  });
  $("#mistake-list").replaceChildren(el("table", "mistakes",
    el("thead", "", row("th", ["漢字", "語", "形式", "間違えた回数"])), el("tbody", "", ...body)));
}

const UPDATE_TEXT = {
  ready: "新しいバージョンがあります。切りかえます。",
  latest: "最新版です。",
  error: "確かめられませんでした。電波のあるところで、もう一度押してください。",
};
async function manualUpdate() {
  const status = $("#update-status");
  status.textContent = "確かめています…";
  const result = await checkUpdate();
  status.textContent = UPDATE_TEXT[result];
  if (result === "ready") applyUpdate();
}

// ---- ボタン ----
const actions = {
  start: startNew,
  review: startReview,
  about: () => { renderMistakes(); $("#update-status").textContent = ""; show("about"); },
  "back-home": () => show("home"),
  quit,
  "show-answers": async () => { if (await ask("全部書き終わった?")) showAnswers(); },
  again: () => finish(() => startSession(session.items, session.review)),
  "retry-wrong": () => finish(() => startSession(session.items.filter((_, i) => session.wrong.has(i)), session.review)),
  next: () => finish(session.review ? startReview : startNew),
  home: () => finish(() => show("home")),
  install: async () => {
    if (canInstall) { canInstall = false; await promptInstall(); renderHome(); return; }
    actions.about();
    $("#install-guide").scrollIntoView();
  },
  "apply-update": applyUpdate,
  "check-update": manualUpdate,
  clear: async () => {
    if (!(await ask("復習リストを空にする?"))) return;
    mistakes = emptyMistakes();
    save("mistakes", mistakes);
    renderMistakes();
  },
};
document.addEventListener("click", (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act) actions[act]();
});

for (const e of document.querySelectorAll(".version")) e.textContent = `v${self.APP_VERSION}`;
save("mistakes", mistakes);
$("#install-guide").hidden = isStandalone();
history.replaceState({ inner: false }, "");
show("home");
initPwa({
  onUpdateReady: () => { $("#update-banner").hidden = false; },
  onInstallable: (ok) => { canInstall = ok; if (screen === "home") renderHome(); },
});
