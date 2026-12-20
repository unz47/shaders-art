import { describe, expect, it } from "vitest";
import { LESSONS } from "./course";
import { lessonSearchTitle, SEARCH_TERMS } from "./searchTerms";

describe("SEARCH_TERMS", () => {
  it("どれも実在する回で、英語と日本語の両方がある", () => {
    const slugs = new Set(LESSONS.map((lesson) => lesson.slug));
    for (const [slug, terms] of Object.entries(SEARCH_TERMS)) {
      expect(slugs.has(slug), slug).toBe(true);
      expect(terms.en.trim(), slug).not.toBe("");
      expect(terms.ja.trim(), slug).not.toBe("");
    }
  });
});

describe("lessonSearchTitle", () => {
  it("技法の名前をかっこで添える", () => {
    expect(lessonSearchTitle("value-noise", "Smooth noise", "en")).toBe("Smooth noise (Value noise)");
    expect(lessonSearchTitle("value-noise", "なめらかなノイズ", "ja")).toBe("なめらかなノイズ (バリューノイズ)");
  });

  it("技法の名前が無い回・題名にすでに入っている回・知らない回は、そのまま", () => {
    expect(lessonSearchTitle("domain-warping", "Domain warping", "en")).toBe("Domain warping");
    expect(lessonSearchTitle("timeline", "Animation timeline basics", "en")).toBe("Animation timeline basics");
    expect(lessonSearchTitle("no-such-lesson", "X", "en")).toBe("X");
    expect(lessonSearchTitle("constructor", "X", "en")).toBe("X");
  });
});
