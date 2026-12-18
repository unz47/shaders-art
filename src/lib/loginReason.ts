// ログインに送った理由。ログインの手前で人が離れているか(ログインが壁になっているか)を数えるために、
// ログインへのリンクに付けて、サーバーのログ(login-start / login-done)に残す。README の「アクセス解析」。
// ブラウザ(loginHref)とサーバー(/api/auth/login・callback)の両方が読むので、ここでは何も import しない。

export const LOGIN_REASONS = [
  /** ヘッダーの Sign in */
  "header",
  /** エディタの投稿(セッションが切れていて、投稿の途中で送られた場合も) */
  "publish",
  /** エディタの「AI と作る」 */
  "ai",
  /** お気に入りの ♡ */
  "favorite",
  /** 作品の通報 */
  "report",
  /** 自分の作品・お気に入りの一覧のページ */
  "my-page",
  /** 料金のページと、プランと支払いのページ */
  "pricing",
] as const;

export type LoginReason = (typeof LOGIN_REASONS)[number];

/** URL やクッキーから来た値を、知っている理由に絞る。知らない値・無い値は "other" */
export function parseLoginReason(value: unknown): LoginReason | "other" {
  return typeof value === "string" && (LOGIN_REASONS as readonly string[]).includes(value)
    ? (value as LoginReason)
    : "other";
}
