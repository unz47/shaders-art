// 週に 1 回の X の投稿(.github/workflows/x-weekly.yml)で使う、副作用のない部品。
// どの作品を出すか、投稿の文面、X の文字数の数え方、OAuth の署名をここに置き、lib.test.mjs で確かめる。
// post.mjs(X の鍵を持つジョブ)からも読むので、Node に入っているもの以外は import しない。
import { createHmac } from "node:crypto";

export const SITE = "https://shaders-art.com";

/** 投稿のリンクに付ける utm_source。手で書く投稿(x)と分けて数える */
export const UTM_SOURCE = "x-auto";

/** 最初の投稿の週(2026-12-06 の日曜)。ここから何週目かで、出す作品を順に回す */
const FIRST_WEEK = Date.UTC(2026, 11, 6);
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** 投稿の上限(X の数え方で 280)。日本語は 1 文字 2、URL は長さによらず 23 */
export const X_MAX_LENGTH = 280;
const X_URL_LENGTH = 23;

/**
 * 出す候補を、古い順に並べる。運営(author)の公開作品だけにする。
 * 新しい作品は末尾に足されるので、並びが大きく入れ替わらない
 */
export function candidates(works, author) {
  return works
    .filter((w) => w.author === author && (w.visibility ?? "public") === "public")
    .sort((a, b) => (a.createdAt === b.createdAt ? a.slug.localeCompare(b.slug) : a.createdAt < b.createdAt ? -1 : 1));
}

/** now の週に出す作品。最初の週から 1 週ごとに 1 つずつ進み、最後まで行ったら最初に戻る */
export function pickWork(list, now) {
  if (list.length === 0) throw new Error("投稿できる作品がありません");
  const week = Math.floor((now.getTime() - FIRST_WEEK) / WEEK_MS);
  const index = ((week % list.length) + list.length) % list.length;
  return list[index];
}

/** X が数える文字数(twitter-text の v3 の重み)。URL は 23 として数える */
export function xLength(text) {
  let length = 0;
  const withoutUrls = text.replace(/https?:\/\/\S+/g, () => {
    length += X_URL_LENGTH;
    return "";
  });
  for (const char of withoutUrls) {
    const code = char.codePointAt(0);
    const light =
      code <= 0x10ff ||
      (code >= 0x2000 && code <= 0x200d) ||
      (code >= 0x2010 && code <= 0x201f) ||
      (code >= 0x2032 && code <= 0x2037);
    length += light ? 1 : 2;
  }
  return length;
}

/**
 * 作品の説明から、日本語の部分を取り出す。説明は「日本語 / English」の形で書いてある。
 * attention(配信ソフトから動かす値)の話は、X で初めて見る人には分からないので落とす
 */
export function japaneseSentences(description) {
  const ja = (description ?? "").split(" / ")[0].trim();
  return ja
    .split(/(?<=。)/)
    .map((s) => s.trim())
    .filter((s) => s && !/attention/i.test(s));
}

export function workUrl(slug) {
  return `${SITE}/ja/s/${encodeURIComponent(slug)}?utm_source=${UTM_SOURCE}`;
}

/** 投稿の文面。説明は、上限に収まるところまで文単位で入れる */
export function buildPostText(work) {
  const head = `今週の作品は「${work.title}」です。`;
  const tail = ["コードはすべて公開していて、ブラウザでそのまま書き換えられます。", "#GLSL #shader", workUrl(work.slug)].join("\n");
  const compose = (sentences) => [head, sentences.join(""), "", tail].filter((line, i) => i !== 1 || line).join("\n");

  const sentences = japaneseSentences(work.description);
  while (sentences.length > 0 && xLength(compose(sentences)) > X_MAX_LENGTH) sentences.pop();
  const text = compose(sentences);
  if (xLength(text) > X_MAX_LENGTH) throw new Error(`文面が長すぎます(${xLength(text)} / ${X_MAX_LENGTH})`);
  return text;
}

// RFC 3986 の percent-encoding(encodeURIComponent は !'()* を残すので、それも符号にする)
const percent = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * OAuth 1.0a(HMAC-SHA1)の Authorization ヘッダー。署名には URL の query だけを入れる。
 * X API v2 は本文を JSON か multipart で送るので、本文は署名に入らない
 */
export function oauthHeader(method, url, keys, { nonce, timestamp }) {
  const u = new URL(url);
  const oauth = {
    oauth_consumer_key: keys.consumerKey,
    oauth_nonce: nonce,
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(timestamp),
    oauth_token: keys.token,
    oauth_version: "1.0",
  };
  const params = [...Object.entries(oauth), ...u.searchParams.entries()]
    .map(([k, v]) => [percent(k), percent(v)])
    .sort(([ak, av], [bk, bv]) => (ak === bk ? (av < bv ? -1 : 1) : ak < bk ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const base = [method.toUpperCase(), percent(`${u.origin}${u.pathname}`), percent(params)].join("&");
  const signature = createHmac("sha1", `${percent(keys.consumerSecret)}&${percent(keys.tokenSecret)}`)
    .update(base)
    .digest("base64");
  return `OAuth ${Object.entries({ ...oauth, oauth_signature: signature })
    .map(([k, v]) => `${percent(k)}="${percent(v)}"`)
    .join(", ")}`;
}
