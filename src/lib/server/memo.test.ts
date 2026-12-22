import { describe, expect, it, vi } from "vitest";
import { memoFor } from "./memo";

describe("memoFor", () => {
  it("期限の中では 1 回だけ読み、過ぎたら読み直す", async () => {
    let now = 0;
    const load = vi.fn(async () => load.mock.calls.length);
    const read = memoFor(load, 1000, () => now);
    expect(await Promise.all([read(), read()])).toEqual([1, 1]);
    now = 999;
    expect(await read()).toBe(1);
    now = 1000;
    expect(await read()).toBe(2);
  });

  it("失敗は覚えず、次の呼び出しで読み直す", async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("down")).mockResolvedValue("ok");
    const read = memoFor(load, 1000, () => 0);
    await expect(read()).rejects.toThrow("down");
    expect(await read()).toBe("ok");
  });
});
