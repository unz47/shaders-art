// 週に 1 回の X の投稿の、後半。render.mjs が <dir>/ に置いた GIF と文面を、X に投稿する。
// X の鍵を持つのはここだけなので、Node に入っているもの以外は読み込まない(pnpm install しないジョブで動かす)。
//
//   node scripts/x-weekly/post.mjs <dir> [--dry-run]
//
// 環境変数(X の Developer Portal でアプリを作り、OAuth 1.0a の読み書きの権限で発行したもの):
//   X_API_KEY / X_API_SECRET             アプリの Consumer Key と Secret
//   X_ACCESS_TOKEN / X_ACCESS_TOKEN_SECRET 投稿するアカウントの Access Token と Secret
// 料金(2026-11): リンクつきの投稿は 1 本 $0.20。前払いのクレジットから引かれる。
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { oauthHeader } from "./lib.mjs";

const API = "https://api.x.com/2";
const CHUNK_BYTES = 4 * 1024 * 1024;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { "dry-run": { type: "boolean" } } });
const dir = positionals[0] ?? "x-weekly-out";
const dryRun = values["dry-run"] || process.env.DRY_RUN === "1";

const post = JSON.parse(await readFile(path.join(dir, "post.json"), "utf8"));
const gif = await readFile(path.join(dir, "post.gif"));
console.log(`作品: ${post.title}(${post.slug})、GIF ${(gif.length / 1024 / 1024).toFixed(1)}MB\n--- 文面 ---\n${post.text}\n------------`);

if (dryRun) {
  console.log("試しの実行なので、X には投稿しません");
  process.exit(0);
}

const keys = {
  consumerKey: process.env.X_API_KEY,
  consumerSecret: process.env.X_API_SECRET,
  token: process.env.X_ACCESS_TOKEN,
  tokenSecret: process.env.X_ACCESS_TOKEN_SECRET,
};
const missing = Object.entries(keys).filter(([, v]) => !v);
if (missing.length > 0) {
  console.error(`X の鍵が設定されていないので、投稿できません(${missing.map(([k]) => k).join(", ")})`);
  process.exit(1);
}

async function call(method, url, body) {
  const headers = {
    Authorization: oauthHeader(method, url, keys, {
      nonce: randomBytes(16).toString("hex"),
      timestamp: Math.floor(Date.now() / 1000),
    }),
  };
  if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
  const res = await fetch(url, { method, headers, body: body instanceof FormData ? body : body && JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${new URL(url).pathname} が ${res.status} で失敗しました: ${text}`);
  return text ? JSON.parse(text) : {};
}

// GIF を分けて送る(initialize → append → finalize)。処理中なら終わるまで待つ
async function uploadGif() {
  const init = await call("POST", `${API}/media/upload/initialize`, {
    media_type: "image/gif",
    media_category: "tweet_gif",
    total_bytes: gif.length,
  });
  const id = init.data.id;
  for (let offset = 0, index = 0; offset < gif.length; offset += CHUNK_BYTES, index++) {
    const form = new FormData();
    form.append("segment_index", String(index));
    form.append("media", new Blob([gif.subarray(offset, offset + CHUNK_BYTES)]), "post.gif");
    await call("POST", `${API}/media/upload/${id}/append`, form);
  }
  let state = (await call("POST", `${API}/media/upload/${id}/finalize`)).data?.processing_info;
  for (let i = 0; state && state.state !== "succeeded"; i++) {
    if (state.state === "failed" || i >= 30) throw new Error(`GIF の処理が終わりませんでした: ${JSON.stringify(state)}`);
    await new Promise((resolve) => setTimeout(resolve, (state.check_after_secs ?? 2) * 1000));
    state = (await call("GET", `${API}/media/upload?command=STATUS&media_id=${id}`)).data?.processing_info;
  }
  return id;
}

const mediaId = await uploadGif();
const created = await call("POST", `${API}/tweets`, { text: post.text, media: { media_ids: [mediaId] } });
console.log(`投稿しました: https://x.com/i/status/${created.data.id}`);
