import { describe, expect, it } from "vitest";
import { LESSONS } from "./course";
import { lessonsForTags, TAG_LESSONS } from "./workLessons";

describe("TAG_LESSONS", () => {
  it("行き先はどれも実在する回", () => {
    const slugs = new Set(LESSONS.map((lesson) => lesson.slug));
    for (const [tag, slug] of Object.entries(TAG_LESSONS)) expect(slugs.has(slug), `${tag} → ${slug}`).toBe(true);
  });
});

describe("lessonsForTags", () => {
  it("知っているタグだけを、講座の順に返す", () => {
    // Ink Bloom のタグ。noise(第 12 回)→ fbm(第 13 回)→ domain-warping(第 14 回)の順
    expect(lessonsForTags(["domain-warping", "fbm", "noise"])).toEqual(["value-noise", "fbm", "domain-warping"]);
    expect(lessonsForTags(["synthwave", "stream-background"])).toEqual([]);
  });

  it("同じ回は 1 度だけ。大文字や前後の空白は気にしない", () => {
    expect(lessonsForTags(["polar", " Kaleidoscope ", "spiral"])).toEqual(["polar-coordinates"]);
  });

  it("多くても max 個まで", () => {
    expect(lessonsForTags(["noise", "fbm", "domain-warping", "raymarching", "3d"])).toHaveLength(3);
    expect(lessonsForTags(["noise", "fbm", "domain-warping"], 2)).toEqual(["value-noise", "fbm"]);
  });

  it("Object がもともと持っている名前のタグでは何も返さない", () => {
    expect(lessonsForTags(["constructor", "toString", "__proto__"])).toEqual([]);
  });
});
