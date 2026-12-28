import { describe, expect, it } from "vitest";
import { TWEAK_INITIAL, TWEAK_LIVE_SOURCE, TWEAK_PARAMS, tweakSource, tweakUniforms, type TweakValues } from "./homeTweak";
import { ja } from "./i18n/ja";
import { sourceErrors } from "./submission";

describe("homeTweak", () => {
  it("最初の値・いちばん小さい値・いちばん大きい値のどれでも、投稿の決まりに合うコードになる", () => {
    const at = (pick: "initial" | "min" | "max") =>
      tweakSource(Object.fromEntries(TWEAK_PARAMS.map((p) => [p.key, p[pick]])) as TweakValues);
    for (const pick of ["initial", "min", "max"] as const) expect(sourceErrors(at(pick), ja.submission)).toEqual([]);
  });

  it("数字は float の書き方で入り、印は残らない", () => {
    const source = tweakSource({ petals: 5, rings: 3.5, twist: 0 });
    expect(source).toContain("angle * 5.0");
    expect(source).toContain("dist * 3.5");
    expect(source).toContain("petals * 0.0");
    expect(source).not.toMatch(/\{\w+\}/);
  });

  it("動いている絵のコードの uniform は、渡す値と名前がそろっている", () => {
    const declared = [...TWEAK_LIVE_SOURCE.matchAll(/uniform float (\w+);/g)].map((m) => m[1]);
    expect(Object.keys(tweakUniforms(TWEAK_INITIAL))).toEqual(declared);
    // 宣言だけでなく、式の中でも使っている
    for (const name of declared) expect(TWEAK_LIVE_SOURCE.split(name!).length).toBeGreaterThan(2);
  });
});
