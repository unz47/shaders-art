import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import queue from "../../../scripts/x-weekly/queue.json";
import { RELEASES } from "../releases";
import manifest from "./workCards.json";
import { WORK_CARD_SIZE, workCardFile } from "./workCardSpec";

// 描いてあるカード(public/cards)と、その一覧(workCards.json)が食い違っていないかを確かめる。
// 食い違うのは、画像だけ・一覧だけを手で足し引きしたとき。scripts/work-cards/render.mjs を回せばそろう。

const publicDir = path.join(process.cwd(), "public");
const slugs = Object.keys(manifest);

/** JPEG の幅と高さ。SOF(0xC0〜0xCF のうち 0xC4・0xC8・0xCC 以外)の区画に入っている */
function jpegSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.readUInt16BE(0) !== 0xffd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1]!;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
    }
    offset += 2 + bytes.readUInt16BE(offset + 2);
  }
  return null;
}

describe("作品ごとのカード(public/cards と workCards.json)", () => {
  it("一覧にある作品の画像だけが置いてある", () => {
    const files = readdirSync(path.join(publicDir, "cards")).sort();
    expect(files).toEqual(slugs.map((slug) => path.basename(workCardFile(slug))).sort());
  });

  it("カードがあるのは、運営が中身を確かめた作品(queue.json)と、公開の日時を決めた運営の作品(lib/releases)だけ", () => {
    const allowed = new Set([...queue, ...Object.keys(RELEASES)]);
    expect(slugs.filter((slug) => !allowed.has(slug))).toEqual([]);
  });

  it("公開の日時を決めた作品には、先にカードを描いてある", () => {
    expect(Object.keys(RELEASES).filter((slug) => !slugs.includes(slug))).toEqual([]);
  });

  it("どの画像も 1200×630 の JPEG で、500KB に収まる", () => {
    for (const slug of slugs) {
      const bytes = readFileSync(path.join(publicDir, workCardFile(slug)));
      expect(jpegSize(bytes), slug).toEqual(WORK_CARD_SIZE);
      expect(bytes.length, slug).toBeLessThan(500 * 1024);
    }
  });

  it("指紋は 12 桁の 16 進数", () => {
    for (const hash of Object.values(manifest)) expect(hash).toMatch(/^[0-9a-f]{12}$/);
  });
});
