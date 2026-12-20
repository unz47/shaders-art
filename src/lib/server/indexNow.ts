import { SITE_URL } from "../site";

// IndexNow(https://www.indexnow.org): 作品が出た・変わった・消えたことを、Bing などの検索エンジンにすぐ知らせる。
// 1 か所(api.indexnow.org)に送ると、参加している検索エンジン(Bing・Yandex など)に伝わる。Google は参加していない。
// ChatGPT の検索や Copilot は Bing の索引を使うので、新しい作品が AI の回答に出るまでも早くなる。
//
// 鍵は「このサイトの持ち主が送っている」ことを示す値で、秘密ではない(サイトの直下 /<鍵>.txt で誰でも読める)。
// 鍵を変えるときは、src/app/<鍵>.txt/route.ts のフォルダ名も一緒に変える(indexNow.test.ts が食い違いを見つける)。
export const INDEXNOW_KEY = "dd0f693952e583069211306114ff603c";

const ENDPOINT = "https://api.indexnow.org/indexnow";
/** 待つのは最大これだけ。投稿や削除の応答を、検索エンジンの都合で遅らせない */
const TIMEOUT_MS = 1500;

/** 作品 1 つぶんの、知らせる URL(英語と日本語の作品ページ、作品一覧) */
export function workUrls(slug: string): string[] {
  const path = `/s/${encodeURIComponent(slug)}`;
  return [`${SITE_URL}${path}`, `${SITE_URL}/ja${path}`, `${SITE_URL}/works`, `${SITE_URL}/ja/works`];
}

/** IndexNow に送る本文 */
export function indexNowBody(urls: string[]) {
  const { host } = new URL(SITE_URL);
  return { host, key: INDEXNOW_KEY, keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`, urlList: urls };
}

/** 本番(shaders-art.com を名乗るサーバー)のときだけ送る。手元・開発用・テストでは送らない */
function enabled(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    process.env.INDEXNOW_DISABLED !== "1" &&
    new URL(SITE_URL).hostname === "shaders-art.com"
  );
}

/**
 * 作品の URL を IndexNow に知らせる。失敗しても例外は投げない(投稿や削除そのものは成功させる)。
 * 応答を返したあとに動かす仕組み(after)は Lambda では保証されないので、短い時間だけ待って送る
 */
export async function notifyIndexNow(slug: string): Promise<void> {
  if (!enabled()) return;
  const urls = workUrls(slug);
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(indexNowBody(urls)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    console.log(JSON.stringify({ msg: "indexnow", status: res.status, slug }));
  } catch (error) {
    console.warn(JSON.stringify({ msg: "indexnow", status: "error", slug, error: String(error).slice(0, 120) }));
  }
}
