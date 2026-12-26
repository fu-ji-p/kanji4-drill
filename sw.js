// version: 1.1.0
importScripts("version.js");

const PREFIX = "kanji4-v";
const CACHE = PREFIX + self.APP_VERSION;
const PRECACHE = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "version.js",
  "css/style.css",
  "js/app.js",
  "js/quiz.js",
  "js/storage.js",
  "js/mistakes.js",
  "js/mastery.js",
  "js/pwa.js",
  "data/kanji.js",
  "data/questions-grade4.js",
  "data/review.js",
  "fonts/klee-one-subset.woff2",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  // ブラウザの一時キャッシュに残った古いファイルを使わないよう、必ず取りなおす
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" })))));
});

self.addEventListener("activate", (e) => {
  // 同じ場所(github.io)にあるほかのアプリのキャッシュは消さない
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  const key = request.mode === "navigate" ? "index.html" : request;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(key, { ignoreSearch: true }))
    .then((hit) => hit || fetch(request)));
});
