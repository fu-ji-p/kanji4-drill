// localStorage の読み書き。使えない端末でもアプリが止まらないようにする
const PREFIX = "kanji4.";

export function load(name, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(PREFIX + name));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export function save(name, value) {
  try {
    localStorage.setItem(PREFIX + name, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
