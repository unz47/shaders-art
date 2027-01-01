import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RELEASES } from "../releases";
import { db } from "./db";
import { visibleWork } from "./favorites";
import { addReport } from "./moderation";

// 公開の日時より前の作品は、表では「公開」になっている。表の条件だけを見ていると、slug を知っている人が
// お気に入りや通報(3 件で自動で非公開)をできてしまうので、そこも止まることを確かめる

const SLUG = "pointillist-sunset-acd165";
const AT = Date.parse(RELEASES[SLUG]!);

beforeEach(() => {
  vi.stubEnv("TABLE_NAME", "works");
  vi.useFakeTimers({ now: AT - 1 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("公開の日時より前の作品", () => {
  it("お気に入りにできるのは作者だけ。過ぎたら、公開の作品と同じ条件に戻る", () => {
    expect(visibleWork("me", SLUG).condition).not.toContain("visibility");
    vi.setSystemTime(AT);
    expect(visibleWork("me", SLUG)).toEqual(visibleWork("me", "aurora"));
  });

  it("条件の式に出てくる値だけを渡す(余ると DynamoDB がエラーにする)", () => {
    for (const slug of [SLUG, "aurora"]) {
      const { condition, values } = visibleWork("me", slug);
      expect([...new Set(condition.match(/:\w+/g))].sort()).toEqual(Object.keys(values).sort());
    }
  });

  it("ほかの人の通報は「無い作品」として断り、表には何も書かない", async () => {
    const send = vi.spyOn(db, "send").mockImplementation(async () => ({ Item: { slug: SLUG, visibility: "public", authorId: "me" } }));
    expect(await addReport("other", SLUG, { reason: "spam", note: "" })).toBe("not-found");
    expect(send).toHaveBeenCalledTimes(1);
    expect(await addReport("me", SLUG, { reason: "spam", note: "" })).toBe("own");
  });
});
