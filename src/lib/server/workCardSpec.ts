import { createHash } from "node:crypto";

// 作品ごとのリンクのカード(X や Discord にリンクを貼ったときに出る画像)の決まりごと。
// 画像を描くスクリプト(scripts/work-cards/render.mjs)と、作品ページ(lib/server/workCards)の両方が読む。
// スクリプトは Node からこのファイルをそのまま読み込むので、ここでは "@/…" の import と、
// 型を消すだけでは動かない書き方(enum など)を使わない。

/** カードの大きさ(px)。サイト共通のカード(app/og.png)と同じ 1200×630 */
export const WORK_CARD_SIZE = { width: 1200, height: 630 };

/** カードの画像の置き場所(public/ から見たパス) */
export function workCardFile(slug: string): string {
  return `cards/${slug}.jpg`;
}

/**
 * 作品のコードの指紋(12 桁)。コードが 1 文字でも変われば変わる。
 * カードを描いたときのコードといまのコードが同じかを確かめるのと、画像の URL に付けるのに使う(描き直したら URL が変わる)
 */
export function sourceHash(source: string): string {
  return createHash("sha256").update(source).digest("hex").slice(0, 12);
}
