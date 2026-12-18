import { describe, expect, it } from "vitest";
import { LOGIN_REASONS, parseLoginReason } from "./loginReason";
import { loginHref } from "./useSession";

describe("parseLoginReason", () => {
  it("知っている理由はそのまま返す", () => {
    for (const reason of LOGIN_REASONS) expect(parseLoginReason(reason)).toBe(reason);
  });

  it("知らない値・無い値は other(ログに任意の文字列を書かせない)", () => {
    for (const value of [null, undefined, "", "PUBLISH", "publish ", "x".repeat(500), 1, {}]) {
      expect(parseLoginReason(value)).toBe("other");
    }
  });
});

describe("loginHref", () => {
  it("戻り先と理由をクエリに入れる", () => {
    const url = new URL(loginHref("/ja/s/ink-bloom?x=1", "favorite"), "https://example.com");
    expect(url.pathname).toBe("/api/auth/login");
    expect(url.searchParams.get("returnTo")).toBe("/ja/s/ink-bloom?x=1");
    expect(url.searchParams.get("reason")).toBe("favorite");
  });
});
