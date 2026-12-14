import type { CardImage } from "../site";
import manifest from "./workCards.json";
import { sourceHash, WORK_CARD_SIZE, workCardFile } from "./workCardSpec";

// 作品ごとのリンクのカード。X や Discord に作品のリンクを貼ったとき、サイト共通の画像ではなく作品の絵を出す。
// 絵は scripts/work-cards/render.mjs が先に描いて public/cards/ に置いてある(サーバーでは WebGL を動かせない)。
// workCards.json は「どの作品のカードがあるか」と「描いたときのコードの指紋」。カードのない作品は共通の画像のまま。

/** slug → カードを描いたときのコードの指紋 */
const RENDERED: Record<string, string> = manifest;

/** 「絵が古い」という警告を出した作品。作品ページが開かれるたびに出さないよう、Lambda のインスタンスごとに 1 作品 1 回にする */
const warned = new Set<string>();

/**
 * その作品のカードの画像。無ければ null(呼ぶ側はサイト共通の画像を使う)。
 * alt は画像を出せない場面で読まれる文(作品名と作者)
 */
export function workCardImage(work: { slug: string; source: string }, alt: string): CardImage | null {
  // slug は URL から来る。"constructor" のような名前で Object の持ち物を引かないよう、自分の持ち物だけを見る
  if (!Object.hasOwn(RENDERED, work.slug)) return null;
  const rendered = RENDERED[work.slug]!;
  // 描き直すと指紋が変わるので URL も変わり、X などが覚えている古い絵と入れ替わる
  const card: CardImage = { url: `/${workCardFile(work.slug)}?v=${rendered}`, ...WORK_CARD_SIZE, alt };
  if (sourceHash(work.source) !== rendered && !warned.has(work.slug)) {
    // カードを描いたあとで、作品のコードが書き換えられている。絵は少し古いかもしれないが、そのまま出す。
    // 直すのは色や速さのような小さな手直しが多く、古い絵でも、どの作品も同じ共通の画像に戻すよりその作品らしい。
    // 描き直しを忘れていることには、ログで気づけるようにする(README の「作品ごとのリンクのカード」)
    warned.add(work.slug);
    console.warn(JSON.stringify({ msg: "card-stale", slug: work.slug, rendered }));
  }
  return card;
}
