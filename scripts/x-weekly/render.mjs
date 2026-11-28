// 週に 1 回の X の投稿の、前半。今週の作品を選び、GIF と文面を作って <out>/ に置く。
// 投稿(post.mjs)とは分けてあり、ここは X の鍵を持たない(依存のパッケージが動くのはこちらだけ)。
//
//   node scripts/x-weekly/render.mjs [--slug <slug>] [--out <dir>]
//
// 環境変数: SLUG(--slug と同じ)、X_WEEKLY_AUTHOR(候補にする作者。既定は tomoya)、
//           CHROMIUM_PATH(手元で、Playwright が入れたものとは別の Chromium を使うとき)
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { build } from "vite";
import { buildPostText, candidates, pickWork, SITE, workUrl } from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({ options: { slug: { type: "string" }, out: { type: "string", default: "x-weekly-out" } } });
const slug = values.slug || process.env.SLUG || "";
const author = process.env.X_WEEKLY_AUTHOR || "tomoya";

// X の GIF の上限は 15MB。大きすぎたら、小さく短くして作り直す
const MAX_BYTES = 14 * 1024 * 1024;
const GIF_TRIES = [
  { width: 480, height: 480, seconds: 4 },
  { width: 400, height: 400, seconds: 3 },
  { width: 320, height: 320, seconds: 3 },
];
const FPS = 20;

async function fetchPublicWorks() {
  const works = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${SITE}/api/works?sort=new&page=${page}`);
    if (!res.ok) throw new Error(`作品の一覧を読めませんでした(${res.status})`);
    const body = await res.json();
    works.push(...body.items);
    if (page >= body.pageCount) return works;
  }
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

const works = await fetchPublicWorks();
const list = candidates(works, author);
const work = slug ? works.find((w) => w.slug === slug) : pickWork(list, new Date());
if (!work) throw new Error(`作品が見つかりません: ${slug}`);
console.log(`今週の作品: ${work.title}(${work.slug})。候補 ${list.length} 本`);

const text = buildPostText(work);
const gif = await renderGif(work, await bundleRenderer());

await mkdir(values.out, { recursive: true });
await writeFile(path.join(values.out, "post.gif"), gif);
await writeFile(
  path.join(values.out, "post.json"),
  JSON.stringify({ slug: work.slug, title: work.title, url: workUrl(work.slug), text }, null, 2),
);
console.log(`\n--- 文面 ---\n${text}\n------------`);
