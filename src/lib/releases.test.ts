import { afterEach, describe, expect, it, vi } from "vitest";
import { isPublicWork } from "./moderation";
import { isBeforeRelease, releaseAt, RELEASES, withReleaseDate } from "./releases";

const SLUG = "pointillist-sunset-acd165";
const AT = Date.parse(RELEASES[SLUG]!);

afterEach(() => vi.useRealTimers());

describe("RELEASES", () => {
  it("日時は ISO(UTC)で、そのまま文字として比べられる形になっている", () => {
    for (const at of Object.values(RELEASES)) expect(new Date(at).toISOString()).toBe(at);
  });
});

describe("isBeforeRelease", () => {
  it("決めた日時になるまでは true、ちょうどその時刻から false", () => {
    expect(isBeforeRelease(SLUG, AT - 1)).toBe(true);
    expect(isBeforeRelease(SLUG, AT)).toBe(false);
  });

  it("日時を決めていない作品と、Object の持ち物の名前は、いつも false", () => {
    for (const slug of [undefined, "aurora", "constructor", "__proto__"]) {
      expect(releaseAt(slug)).toBeNull();
      expect(isBeforeRelease(slug, 0)).toBe(false);
    }
  });
});

describe("isPublicWork と公開の日時", () => {
  it("日時までは公開にしてあっても見せず、過ぎたら作者の設定どおりにする", () => {
    vi.useFakeTimers({ now: AT - 1 });
    expect(isPublicWork({ slug: SLUG, visibility: "public" })).toBe(false);
    vi.setSystemTime(AT);
    expect(isPublicWork({ slug: SLUG, visibility: "public" })).toBe(true);
    expect(isPublicWork({ slug: SLUG, visibility: "private" })).toBe(false);
    expect(isPublicWork({ slug: SLUG, visibility: "public", hiddenBy: "operator" })).toBe(false);
  });

  it("filter にそのまま渡しても、添字を時刻と取り違えない", () => {
    vi.useFakeTimers({ now: AT });
    const works = Array.from({ length: 3 }, () => ({ slug: SLUG, visibility: "public" }));
    expect(works.filter(isPublicWork)).toHaveLength(3);
  });
});

describe("withReleaseDate", () => {
  it("登録した日を公開する日にそろえ、ほかの作品と、公開のあとの日付には触らない", () => {
    expect(withReleaseDate({ slug: SLUG, createdAt: "2027-01-01T11:00:00.000Z" }).createdAt).toBe(RELEASES[SLUG]);
    const later = { slug: SLUG, createdAt: "2027-02-01T00:00:00.000Z" };
    expect(withReleaseDate(later)).toBe(later);
    const other = { slug: "aurora", createdAt: "2026-09-01" };
    expect(withReleaseDate(other)).toBe(other);
  });
});
