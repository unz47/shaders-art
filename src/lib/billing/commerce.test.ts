import { describe, expect, it } from "vitest";
import { canSellLive, type CommerceInfo, isBillingEnabled } from "./commerce";

const empty: CommerceInfo = { seller: null, manager: null, address: null, phone: null, email: null };
const filled: CommerceInfo = { ...empty, email: "support@example.com" };

describe("canSellLive", () => {
  it("問い合わせ先のメールアドレスが入っていれば売れる", () => {
    expect(canSellLive(empty)).toBe(false);
    expect(canSellLive({ ...empty, email: "not-an-email" })).toBe(false);
    expect(canSellLive(filled)).toBe(true);
  });
});

describe("isBillingEnabled", () => {
  it("Stripe の鍵が無ければ出さない(本番のいまの状態)", () => {
    expect(isBillingEnabled(null, filled)).toBe(false);
  });

  it("本番の鍵でも、特定商取引法の表記と利用規約の有料プランの条がそろうまでは出さない", () => {
    expect(isBillingEnabled({ testMode: false }, empty, true)).toBe(false);
    expect(isBillingEnabled({ testMode: false }, filled, false)).toBe(false);
    expect(isBillingEnabled({ testMode: false }, filled, true)).toBe(true);
  });

  it("テストモードの鍵(ローカル)なら、表記がそろっていなくても出す", () => {
    expect(isBillingEnabled({ testMode: true }, empty, false)).toBe(true);
  });
});
