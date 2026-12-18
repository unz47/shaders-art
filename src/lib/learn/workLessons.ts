import { LESSONS } from "./course";

// 作品のタグから、その技法を学べる学習の回を引く。作品ページに「この作品の技法を学ぶ」として出す。
// 作品を見に来た人を講座へつなぐのと、検索エンジンや AI に「この作品はこの技法で作られている」と伝えるため。
// タグは投稿する人が自由に付けるので、ここに無いタグは何にもつながない(知っている技法の名前だけを対応づける)。

/** タグ → 学習の回の slug。タグは小文字・ハイフン区切りで比べる */
export const TAG_LESSONS: Record<string, string> = {
  // 第 1 部
  "shaping-functions": "shaping-functions",
  rings: "circles-and-distance",
  circle: "circles-and-distance",
  palette: "mixing-colors",
  wave: "time-and-motion",
  animation: "time-and-motion",
  transform: "transforms",
  rotation: "transforms",
  tiling: "repetition",
  grid: "repetition",
  hexagon: "repetition",
  repetition: "repetition",
  polar: "polar-coordinates",
  kaleidoscope: "polar-coordinates",
  spiral: "polar-coordinates",
  // 第 2 部
  random: "randomness",
  hash: "randomness",
  truchet: "randomness",
  noise: "value-noise",
  "value-noise": "value-noise",
  fbm: "fbm",
  voronoi: "voronoi",
  cellular: "voronoi",
  glow: "light-and-glow",
  "domain-warping": "domain-warping",
  warp: "domain-warping",
  sdf: "sdf-2d",
  metaballs: "sdf-2d",
  // 第 3 部
  raymarching: "raymarching",
  "3d": "shapes-3d",
  tunnel: "tunnels",
  "soft-shadow": "shadows-and-ao",
  shadow: "shadows-and-ao",
  fractal: "fractals",
  julia: "fractals",
  mandelbrot: "fractals",
  // 第 4 部
  tiny: "performance-and-size",
};

const ORDER = new Map(LESSONS.map((lesson, index) => [lesson.slug, index]));

/**
 * 作品のタグから、学べる回の slug を講座の順に返す(同じ回は 1 度だけ、最大 max 個)。
 * 講座の順にするのは、基礎の回から先に並べるため
 */
export function lessonsForTags(tags: readonly string[], max = 3): string[] {
  const slugs = new Set<string>();
  for (const tag of tags) {
    const key = tag.trim().toLowerCase();
    const slug = Object.hasOwn(TAG_LESSONS, key) ? TAG_LESSONS[key] : undefined;
    if (slug && ORDER.has(slug)) slugs.add(slug);
  }
  return [...slugs].sort((a, b) => ORDER.get(a)! - ORDER.get(b)!).slice(0, max);
}
