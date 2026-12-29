import { describe, expect, it } from "vitest";
import { findLesson } from "../learn/course";
import { localizeSource } from "../learn/source";
import { ja } from "../i18n/ja";
import { sourceErrors } from "../submission";
import { GENUARY_DAYS } from "./days";
import { localizeGenuary } from "./localize";
import { genuaryDay, isGenuarySeason } from "./season";

// シェーダーが本当にコンパイルできるかはブラウザでしか確かめられないので、ここでは投稿と同じ静的なチェックだけを通す

describe("Genuary の出発点", () => {
  it("1 日から 31 日まで、順番にそろっている", () => {
    expect(GENUARY_DAYS.map((d) => d.day)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
    for (const locale of ["en", "ja"] as const) {
      expect(new Set(GENUARY_DAYS.map((d) => d.title[locale])).size).toBe(31);
    }
  });

  it.each(GENUARY_DAYS.map((d) => [d.day, d] as const))("%i 日目: 文がそろい、コードが投稿のルールを守る", (_day, d) => {
    for (const text of [d.title, d.idea]) {
      expect(text.en.trim()).not.toBe("");
      expect(text.ja.trim()).not.toBe("");
    }
    expect(findLesson(d.lesson), d.lesson).not.toBeNull();
    const en = localizeSource(d.source, "en");
    const jaSource = localizeSource(d.source, "ja");
    expect(sourceErrors(en, ja.submission)).toEqual([]);
    // コメント以外は、どちらの言語でも同じコード
    const code = (source: string) => source.split("\n").map((line) => line.replace(/\/\/.*$/, "").trimEnd());
    expect(code(jaSource)).toEqual(code(en));
    // 「最初に変えてみる数字」を書いたコメントが、どちらの言語にもある
    expect(en).toContain("// ");
    expect(jaSource).not.toMatch(/\/\/(ja|en):/);
    // 出発点なので、短く保つ
    expect(en.split("\n").length).toBeLessThanOrEqual(30);
  });

  it("見る人の言語に絞れる", () => {
    const days = localizeGenuary("en");
    expect(days).toHaveLength(31);
    expect(days[3]?.lesson).toMatchObject({ slug: "repetition", number: 9 });
    expect(JSON.stringify(days)).not.toMatch(/[ぁ-んァ-ヶ]/);
  });
});

describe("Genuary の時期", () => {
  it("2027 年 1 月の間だけ、見ている人の時計で何日目かを返す", () => {
    expect(genuaryDay(new Date(2026, 11, 31, 23, 59).getTime())).toBeNull();
    expect(genuaryDay(new Date(2027, 0, 1, 0, 0).getTime())).toBe(1);
    expect(genuaryDay(new Date(2027, 0, 31, 23, 59).getTime())).toBe(31);
    expect(genuaryDay(new Date(2027, 1, 1, 0, 0).getTime())).toBeNull();
    expect(genuaryDay(new Date(2028, 0, 4).getTime())).toBeNull();
  });

  it("帯は 12/20 から、世界のどこでも 1/31 が終わるまで出す", () => {
    expect(isGenuarySeason(Date.UTC(2026, 11, 19))).toBe(false);
    expect(isGenuarySeason(Date.UTC(2026, 11, 30))).toBe(true);
    expect(isGenuarySeason(Date.UTC(2027, 1, 1, 11))).toBe(true);
    expect(isGenuarySeason(Date.UTC(2027, 1, 1, 12))).toBe(false);
  });
});
