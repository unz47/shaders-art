// ヘッダーのアバター。Google でログインした人は Google のプロフィール画像を出す(avatarImageUrl)。
// 画像が無い人(メールで登録した人)と、画像を読み込めないときは、メールアドレスの頭文字と、
// メールアドレスから決まるグラデーションで描く(同じ人なら毎回同じ色になる)。

/**
 * Google のプロフィール画像を置いているホスト(lh3.googleusercontent.com など)。
 * googleusercontent.com のほかのサブドメインには、Drive などに利用者が上げた任意の内容も置かれるので通さない
 */
const GOOGLE_AVATAR_HOST = /^lh\d+\.googleusercontent\.com$/;

/**
 * ID トークンの picture から、アバターに出してよい画像の URL を返す。出せなければ null。
 * picture は Google から写した値だが、Cognito では利用者が自分の属性を書き換えられるので、
 * https の Google の画像だけを通す(任意の URL を読み込ませない)
 */
export function avatarImageUrl(picture: unknown): string | null {
  if (typeof picture !== "string" || picture.length > 2048) return null;
  try {
    const url = new URL(picture);
    return url.protocol === "https:" && GOOGLE_AVATAR_HOST.test(url.hostname) ? url.toString() : null;
  } catch {
    return null;
  }
}

/** アバターに出す 1 文字。メールアドレスが無ければ「?」 */
export function avatarInitial(email: string | null): string {
  const first = email?.trim().charAt(0) ?? "";
  return first === "" ? "?" : first.toUpperCase();
}

/** 文字列から 0〜359 の色相を決める(FNV-1a) */
export function avatarHue(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 360;
}

/** アバターの背景(CSS の background-image)。白い文字が読める明るさにしてある */
export function avatarBackground(email: string | null): string {
  const hue = avatarHue(email?.trim().toLowerCase() ?? "");
  return `linear-gradient(135deg, oklch(0.68 0.16 ${hue}), oklch(0.52 0.18 ${(hue + 60) % 360}))`;
}
