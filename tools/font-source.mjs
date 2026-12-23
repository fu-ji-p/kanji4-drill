// 元のフォント Klee One SemiBold を用意する。約9MBあるのでリポジトリには入れず、.font-src/ に置く
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const COMMIT = "df1ce1a4e498fbb05723e2c91fc3804a104a307a";
const URL_ = `https://raw.githubusercontent.com/google/fonts/${COMMIT}/ofl/kleeone/KleeOne-SemiBold.ttf`;
const SHA256 = "b031ec426c23ca1143ef1f7d58bee7a79efe119ed654152f121c922202b303fd";
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

export async function loadFont() {
  const file = path.join(ROOT, ".font-src/KleeOne-SemiBold.ttf");
  if (!fs.existsSync(file)) {
    console.log("フォントを取得しています…");
    const res = await fetch(URL_);
    if (!res.ok) throw new Error(`フォントを取得できません: ${res.status}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const buf = fs.readFileSync(file);
  if (crypto.createHash("sha256").update(buf).digest("hex") !== SHA256) throw new Error("フォントの中身が想定とちがいます。.font-src/ を消してやり直してください");
  return buf;
}
