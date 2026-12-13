import { describe, expect, it } from "vitest";
import { countsTowardFreePool, freePoolShare, getAiLimits, isFreePoolExhausted } from "./aiUsage";

describe("getAiLimits", () => {
  it("環境変数が無ければ既定(月 40 クレジット・1 日 20 回)", () => {
    expect(getAiLimits({})).toEqual({
      monthlyCredits: 40,
      dailyRequests: 20,
      proMonthlyCredits: 600,
      proDailyRequests: 100,
      freeMonthlyBudgetYen: 3000,
      unlimitedEmails: [],
    });
  });

  it("上限と、上限なしの人(メールアドレスは小文字にそろえる)を変えられる", () => {
    expect(
      getAiLimits({
        AI_MONTHLY_CREDITS: "600",
        AI_DAILY_REQUESTS: "50",
        AI_FREE_MONTHLY_BUDGET_YEN: "10000",
        AI_PRO_MONTHLY_CREDITS: "1000",
        AI_PRO_DAILY_REQUESTS: "200",
        AI_UNLIMITED_EMAILS: " Owner@Example.com, ,b@example.com",
      }),
    ).toEqual({
      monthlyCredits: 600,
      dailyRequests: 50,
      proMonthlyCredits: 1000,
      proDailyRequests: 200,
      freeMonthlyBudgetYen: 10000,
      unlimitedEmails: ["owner@example.com", "b@example.com"],
    });
  });

  it("読めない値は既定に戻す", () => {
    expect(getAiLimits({ AI_MONTHLY_CREDITS: "abc", AI_DAILY_REQUESTS: "0" })).toMatchObject({ monthlyCredits: 40, dailyRequests: 20 });
  });
});

describe("isFreePoolExhausted", () => {
  it("今月の原価を 1 ドル = 150 円で円にして、上限と比べる", () => {
    // $19.99 = ¥2,998.5、$20 = ¥3,000
    expect(isFreePoolExhausted(19_990_000, 3000)).toBe(false);
    expect(isFreePoolExhausted(20_000_000, 3000)).toBe(true);
  });
});

describe("countsTowardFreePool", () => {
  it("無料のプランの人の依頼を、無料の人全体の合計に数える(追加クレジットを持っていても)", () => {
    expect(countsTowardFreePool({ unlimited: false, plan: "free" })).toBe(true);
    expect(countsTowardFreePool({ unlimited: false, plan: "pro" })).toBe(false);
    expect(countsTowardFreePool({ unlimited: true, plan: "free" })).toBe(false);
  });
});

describe("freePoolShare", () => {
  it("追加クレジットから引いた分だけ、全体の合計から外す", () => {
    expect(freePoolShare(10, 0)).toBe(1);
    expect(freePoolShare(10, 4)).toBeCloseTo(0.6);
    expect(freePoolShare(10, 10)).toBe(0);
  });

  it("クレジットが 0 の依頼(原価だけ)は全部数える。範囲の外の値は 0〜1 に収める", () => {
    expect(freePoolShare(0, 0)).toBe(1);
    expect(freePoolShare(10, 15)).toBe(0);
    expect(freePoolShare(10, -1)).toBe(1);
  });
});
