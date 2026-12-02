// 週に 1 回の X の投稿の、前半。今週の作品を選び、GIF と文面を作って <out>/ に置く。
// 投稿(post.mjs)とは分けてあり、ここは X の鍵を持たない(依存のパッケージが動くのはこちらだけ)。
// 出す作品は queue.json の順。最初の週(2026-12-06)より前は何も作らずに終わる。
//
//   node scripts/x-weekly/render.mjs [--slug <slug>] [--out <dir>]
//
// 環境変数: SLUG(--slug と同じ。queue.json にある作品だけ)、
//           CHROMIUM_PATH(使う Chrome / Chromium の場所。GitHub Actions ではランナーの /usr/bin/google-chrome。
//                         Playwright の版が想定する Chromium とは版が違うので、ランナーの更新で合わなくなることがある)
// GitHub Actions では、投稿するものを作ったときだけ出力 ready=true を立てる(post ジョブはそれを見て動く)。
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { build } from "vite";
import { buildPostText, SITE, weeklyOrder, workUrl } from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({ options: { slug: { type: "string" }, out: { type: "string", default: "x-weekly-out" } } });
const slug = values.slug || process.env.SLUG || "";
const queue = JSON.parse(await readFile(path.join(here, "queue.json"), "utf8"));

// X の GIF の上限は 15MB。大きすぎたら、小さく短くして作り直す
const MAX_BYTES = 14 * 1024 * 1024;
const GIF_TRIES = [
  { width: 480, height: 480, seconds: 4 },
  { width: 400, height: 400, seconds: 3 },
  { width: 320, height: 320, seconds: 3 },
];
const FPS = 20;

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
      lib: { entry: path.join(here, "gif-entry.ts"), formats: ["iife"], name: "workGif", fileName: () => "gif.js" },
    },
  });
  const output = (Array.isArray(result) ? result[0] : result).output;
  return output.find((chunk) => chunk.type === "chunk").code;
}

async function renderGif(work, script) {
  // CI には GPU がないので、ソフトウェアの WebGL(SwiftShader)で描く
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  try {
    const page = await browser.newPage();
    page.on("console", (msg) => msg.type() === "error" && console.error("[browser]", msg.text()));
    await page.setContent("<!doctype html><html><body></body></html>");
    await page.addScriptTag({ content: script });
    for (const size of GIF_TRIES) {
      const started = Date.now();
      const base64 = await page.evaluate(
        ({ source, options }) => window.renderWorkGif(source, options),
        { source: work.source, options: { ...size, fps: FPS, startTime: 1 } },
      );
      const gif = Buffer.from(base64, "base64");
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`GIF ${size.width}x${size.height} ${size.seconds}s: ${(gif.length / 1024 / 1024).toFixed(1)}MB(${seconds} 秒)`);
      if (gif.length <= MAX_BYTES) return gif;
    }
    throw new Error("GIF が X の上限(15MB)に収まりませんでした");
  } finally {
    await browser.close();
  }
}

if (slug && !queue.includes(slug)) throw new Error(`${slug} は queue.json にないので投稿できません`);
const order = slug ? [slug] : weeklyOrder(queue, new Date());
if (!order) {
  console.log("最初の週(2026-12-06)より前なので、投稿しません");
  process.exit(0);
}
let work = null;
for (const candidate of order) {
  work = await fetchPublicWork(candidate);
  if (work) break;
  console.log(`${candidate} は公開されていないので、次の作品にします`);
}
if (!work) throw new Error("queue.json の作品が 1 つも公開されていません");
console.log(`今週の作品: ${work.title}(${work.slug})`);

const text = buildPostText(work);
const gif = await renderGif(work, await bundleRenderer());

await mkdir(values.out, { recursive: true });
await writeFile(path.join(values.out, "post.gif"), gif);
await writeFile(
  path.join(values.out, "post.json"),
  JSON.stringify({ slug: work.slug, title: work.title, url: workUrl(work.slug), text }, null, 2),
);
console.log(`\n--- 文面 ---\n${text}\n------------`);
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, "ready=true\n");
