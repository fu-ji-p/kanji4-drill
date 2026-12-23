// Service Worker の登録、更新の案内、ホーム画面への追加
let registration = null;
let installEvent = null;
let reloading = false;

export const isStandalone = () =>
  matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// onUpdateReady: 新しい版が待機したとき / onInstallable: 追加ボタンを出せるかが変わったとき
export async function initPwa({ onUpdateReady, onInstallable }) {
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
    onInstallable(true);
  });
  addEventListener("appinstalled", () => {
    installEvent = null;
    onInstallable(false);
  });

  if (!("serviceWorker" in navigator)) return;
  try {
    registration = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
  } catch (e) {
    console.warn("オフライン用の準備ができませんでした", e);
    return;
  }
  const notify = () => {
    // controller がないのは初回のインストールなので、案内しない
    if (registration.waiting && navigator.serviceWorker.controller) onUpdateReady();
  };
  notify();
  registration.addEventListener("updatefound", () => {
    registration.installing?.addEventListener("statechange", notify);
  });
  // 開いたままにしている端末でも、画面にもどってきたときに更新を確かめる
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") registration.update().catch(() => {});
  });
}

export async function promptInstall() {
  if (!installEvent) return false;
  const e = installEvent;
  installEvent = null;
  e.prompt();
  await e.userChoice;
  return true;
}

// 待機中の新しい版に切りかえて読みこみなおす。利用者がボタンを押したときだけ呼ぶ
export function applyUpdate() {
  const waiting = registration?.waiting;
  if (!waiting) { location.reload(); return; }
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  waiting.postMessage("SKIP_WAITING");
}

// 戻り値: "ready"(新しい版あり) / "latest"(最新) / "error"(確かめられない)
export async function checkUpdate() {
  if (!registration) return "error";
  try {
    await registration.update();
  } catch {
    return "error";
  }
  const sw = registration.installing;
  if (sw) {
    await new Promise((done) => {
      const check = () => ["installed", "activated", "redundant"].includes(sw.state) && done();
      sw.addEventListener("statechange", check);
      check();
    });
    if (sw.state === "redundant") return "error";
  }
  return registration.waiting ? "ready" : "latest";
}
