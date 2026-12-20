import { INDEXNOW_KEY } from "@/lib/server/indexNow";

// IndexNow の鍵のファイル(/<鍵>.txt)。中身は鍵そのもの。検索エンジンがここを読んで、
// 作品の更新の知らせ(lib/server/indexNow)がこのサイトの持ち主から来たことを確かめる。
// public/ に置くと CloudFront の振り分けが 1 つ増えるので、/llms.txt と同じくここで返す。
export const dynamic = "force-static";

export function GET() {
  return new Response(INDEXNOW_KEY, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
