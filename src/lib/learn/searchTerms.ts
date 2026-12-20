import type { Locale } from "../i18n/locale";
import { LESSONS } from "./course";

// 各回の、検索で使われる技法の名前。ページの見出しは読みやすさを優先した言い方(例: Smooth noise)にしてあるが、
// 検索される言葉は技法の名前(例: value noise)なので、検索結果とタブに出る題名(<title>)にだけ、かっこで添える。
// 題名がすでに技法の名前になっている回(Domain warping、Raymarching、Fractals など)には付けない。
// 足すときは、Search Console の言葉の一覧で実際に検索されている言い方を優先する。
export const SEARCH_TERMS: Record<string, Record<Locale, string>> = {
  coordinates: { en: "UV coordinates", ja: "UV 座標" },
  transforms: { en: "rotate, scale, translate", ja: "回転・拡大・移動" },
  randomness: { en: "hash functions", ja: "ハッシュ関数" },
  "value-noise": { en: "Value noise", ja: "バリューノイズ" },
  "light-and-glow": { en: "glow", ja: "グロー" },
  "mouse-and-attention": { en: "mouse input", ja: "マウス入力" },
  "shapes-3d": { en: "3D SDF", ja: "3D の距離関数" },
  "infinite-space": { en: "domain repetition", ja: "空間の繰り返し" },
  "shadows-and-ao": { en: "soft shadows, AO", ja: "ソフトシャドウと AO" },
  "materials-and-atmosphere": { en: "fog", ja: "フォグ" },
  timeline: { en: "animation timeline", ja: "タイムライン" },
  "performance-and-size": { en: "shader optimization", ja: "最適化" },
};

const KNOWN = new Set(LESSONS.map((lesson) => lesson.slug));

/** 検索結果に出す回の題名。技法の名前があれば「題名 (技法の名前)」 */
export function lessonSearchTitle(slug: string, title: string, locale: Locale): string {
  if (!KNOWN.has(slug) || !Object.hasOwn(SEARCH_TERMS, slug)) return title;
  const term = SEARCH_TERMS[slug]![locale];
  return title.toLowerCase().includes(term.toLowerCase()) ? title : `${title} (${term})`;
}
