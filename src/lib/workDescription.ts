import type { Locale } from "./i18n/locale";

// 作品の説明を、見ている人の言語で出す。
// 説明の欄は 1 つしか無いので、運営の作品は「日本語 / English」の形で 2 つの言語を並べて書いてある
// (X の週 1 投稿も同じ決まりで日本語を取り出す。scripts/x-weekly/lib.mjs の japaneseSentences)。
// そのまま出すと、英語のページでも日本語から始まり、リンクのカードでは英語が途中で切れる。
// この形でない説明(片方の言語だけ、利用者が自由に書いたもの)は、そのまま出す。

/** ひらがな・カタカナ・漢字 */
const JAPANESE = /[぀-ヿ㐀-鿿]/;
const SEPARATOR = " / ";

/**
 * 「日本語 / English」を 2 つに分ける。その形でなければ null。
 * " / " は文の中にも出てきうる(「sin / cos」など)ので、前が日本語を含み、後ろが日本語を含まない切れ目だけを区切りとみなす
 */
export function splitBilingual(description: string): Record<Locale, string> | null {
  for (let at = description.indexOf(SEPARATOR); at !== -1; at = description.indexOf(SEPARATOR, at + SEPARATOR.length)) {
    const ja = description.slice(0, at).trim();
    const en = description.slice(at + SEPARATOR.length).trim();
    if (ja && en && JAPANESE.test(ja) && !JAPANESE.test(en)) return { ja, en };
  }
  return null;
}

/** その言語の説明。2 つの言語を並べた形でなければ、書いてあるとおり */
export function localizedDescription(description: string | null | undefined, locale: Locale): string {
  const text = (description ?? "").trim();
  return splitBilingual(text)?.[locale] ?? text;
}
