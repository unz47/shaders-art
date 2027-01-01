// 作品ごとのリンクのカード(X や Discord にリンクを貼ったときに出る画像)を描いて、public/cards/ に置く。
// 作品の絵は WebGL でしか描けず、サーバー(Lambda)では描けないので、手元のブラウザで先に描いてコミットしておく。
// 描くのは queue.json の作品(X の週 1 投稿と同じ、運営が中身を確かめた作品の一覧)と、
// 公開の日時を決めてある運営の作品(src/lib/releases.ts)だけ。
// 投稿は誰でもできるので、確かめていない作品の絵をサイトの顔として配らないようにするため。
//
//   node scripts/work-cards/render.mjs [--slug <slug> [--source <file>]] [--force]
//
//   --slug   その作品だけを描く(上の 2 つのどちらかにある作品だけ)
//   --source 作品のコードを、サイトの API ではなくこのファイルから読む。公開の日時より前の作品は API から読めないので、
//            登録したのと同じコードを渡す(1 文字でも違うと、公開のあと作品ページのログに card-stale が出る)
//   --force  コードが変わっていなくても描き直す
//
// 環境変数: CHROMIUM_PATH(使う Chrome / Chromium の場所。指定しなければ Playwright の Chromium)
//
// 描いたときのコードの指紋を src/lib/server/workCards.json に残す。作品ページはこれを見て、
// カードがある作品にだけ作品の絵を出す(lib/server/workCards)。公開をやめた作品のカードは消す。
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { build } from "vite";
import { isBeforeRelease, RELEASES } from "../../src/lib/releases.ts";
import { sourceHash, WORK_CARD_SIZE, workCardFile } from "../../src/lib/server/workCardSpec.ts";
import { SITE } from "../x-weekly/lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "../..");
const manifestPath = path.join(root, "src/lib/server/workCards.json");
const { values } = parseArgs({
  options: { slug: { type: "string" }, source: { type: "string" }, force: { type: "boolean", default: false } },
});
if (values.source && !values.slug) throw new Error("--source は --slug と一緒に使います");

/** JPEG の画質。0.9 で 1 枚 100〜300KB ほど。PNG だと模様の細かい作品で 1MB を超える */
const QUALITY = 0.9;

const queue = JSON.parse(await readFile(path.join(root, "scripts/x-weekly/queue.json"), "utf8"));
const allowed = [...new Set([...queue, ...Object.keys(RELEASES)])];
if (values.slug && !allowed.includes(values.slug)) {
  throw new Error(`${values.slug} は queue.json にも releases.ts にもないので描けません`);
}
const targets = values.slug ? [values.slug] : allowed;

/** @type {Record<string, string>} slug → 描いたときのコードの指紋 */
const manifest = JSON.parse(await readFile(manifestPath, "utf8").catch(() => "{}"));

const cardPath = (slug) => path.join(root, "public", workCardFile(slug));
const exists = (file) => stat(file).then(() => true, () => false);

/** 公開されている作品を読む。消えた・非公開になった作品は null */
async function fetchPublicWork(slug) {
  const res = await fetch(`${SITE}/api/works/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`作品 ${slug} を読めませんでした(${res.status})`);
  const work = await res.json();
  return work.slug === slug && (work.visibility ?? "public") === "public" && work.source ? work : null;
}

async function bundleRenderer() {
  const result = await build({
    configFile: false,
    logLevel: "warn",
    build: {
      write: false,
      minify: true,
      lib: { entry: path.join(here, "card-entry.ts"), formats: ["iife"], name: "workCard", fileName: () => "card.js" },
    },
  });
  const output = (Array.isArray(result) ? result[0] : result).output;
  return output.find((chunk) => chunk.type === "chunk").code;
}

async function removeCard(slug, why) {
  delete manifest[slug];
  await rm(cardPath(slug), { force: true });
  console.log(`${slug}: ${why}ので、カードを消しました`);
}

// 描く必要のある作品を先に決める(全部そのままなら、ブラウザを起こさない)
const todo = [];
for (const slug of targets) {
  // 公開の日時より前の作品は API から読めない。コードを渡されなければ、いまあるカードに触らない
  if (!values.source && isBeforeRelease(slug)) continue;
  const work = values.source ? { source: await readFile(values.source, "utf8") } : await fetchPublicWork(slug);
  if (!work) {
    await removeCard(slug, "公開されていない");
    continue;
  }
  const hash = sourceHash(work.source);
  if (!values.force && manifest[slug] === hash && (await exists(cardPath(slug)))) continue;
  todo.push({ slug, hash, source: work.source });
}

// どちらの一覧からも外した作品のカードは残さない(作品を 1 つだけ指定したときは、ほかの作品には触らない)
if (!values.slug) {
  for (const slug of Object.keys(manifest)) {
    if (!allowed.includes(slug)) await removeCard(slug, "queue.json と releases.ts から外れた");
  }
}

if (todo.length > 0) {
  // GPU のない環境でも同じ絵になるよう、ソフトウェアの WebGL(SwiftShader)で描く(x-weekly/render.mjs と同じ)
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  try {
    const page = await browser.newPage();
    page.on("console", (msg) => msg.type() === "error" && console.error("[browser]", msg.text()));
    await page.setContent("<!doctype html><html><body></body></html>");
    await page.addScriptTag({ content: await bundleRenderer() });
    await mkdir(path.dirname(cardPath("x")), { recursive: true });
    for (const { slug, hash, source } of todo) {
      const base64 = await page.evaluate(({ source, options }) => window.renderWorkCard(source, options), {
        source,
        options: { ...WORK_CARD_SIZE, quality: QUALITY },
      });
      const jpeg = Buffer.from(base64, "base64");
      await writeFile(cardPath(slug), jpeg);
      manifest[slug] = hash;
      console.log(`${slug}: ${(jpeg.length / 1024).toFixed(0)}KB`);
    }
  } finally {
    await browser.close();
  }
}

const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(manifestPath, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`描いた作品 ${todo.length} 本、カードのある作品 ${Object.keys(sorted).length} 本`);
