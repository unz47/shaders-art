import { describe, expect, it } from "vitest";
import { localizedDescription, splitBilingual } from "./workDescription";

const INK_BLOOM =
  "fBm の座標を fBm でゆがめる domain warping。水に落としたインクのように、紺と朱がゆっくり混ざり合う。 / Domain warping: fBm bent by fBm, like ink spreading through water. The cursor nudges the flow.";

describe("localizedDescription", () => {
  it("「日本語 / English」の説明は、見ている人の言語のほうだけを返す", () => {
    expect(localizedDescription(INK_BLOOM, "ja")).toBe(
      "fBm の座標を fBm でゆがめる domain warping。水に落としたインクのように、紺と朱がゆっくり混ざり合う。",
    );
    expect(localizedDescription(INK_BLOOM, "en")).toBe(
      "Domain warping: fBm bent by fBm, like ink spreading through water. The cursor nudges the flow.",
    );
  });

  it("片方の言語だけの説明は、どちらの言語でもそのまま返す", () => {
    for (const text of ["sin の位相を重ねただけの、いちばん古典的なプラズマ。", "A classic plasma made of layered sines."]) {
      expect(localizedDescription(text, "ja")).toBe(text);
      expect(localizedDescription(text, "en")).toBe(text);
    }
  });

  it("文の中の \" / \" では分けない(前が日本語、後ろが英語だけ、のときだけ分ける)", () => {
    for (const text of ["sin / cos を重ねた模様", "Layered sin / cos waves", "円と四角 / 三角の重ね合わせ"]) {
      expect(splitBilingual(text)).toBeNull();
      expect(localizedDescription(text, "en")).toBe(text);
    }
  });

  it("日本語の側に \" / \" があっても、言語の変わり目で分ける", () => {
    expect(splitBilingual("sin / cos を重ねた波。 / Layered sin / cos waves.")).toEqual({
      ja: "sin / cos を重ねた波。",
      en: "Layered sin / cos waves.",
    });
  });

  it("説明が無ければ空の文字列", () => {
    expect(localizedDescription(undefined, "en")).toBe("");
    expect(localizedDescription(null, "ja")).toBe("");
    expect(localizedDescription("  ", "ja")).toBe("");
  });
});
