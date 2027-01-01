// 公開する日時を決めてある作品。その日時までは、公開にしてあっても作者と運営にだけ見せる(lib/moderation の isPublicWork)。
// 過ぎたあとは何もしない。公開・非公開は、ほかの作品と同じく作者の設定(visibility)で決まる。
// 運営の企画(Genuary)のために、運営の作品だけをここに手で足す。使い方は README の「決めた日に公開する」。
// scripts/work-cards/render.mjs が Node からこのファイルをそのまま読み込むので、"@/…" の import と、
// 型を消すだけでは動かない書き方(enum など)を使わない。

/** slug → 公開する日時。Genuary はお題の日の 0 時(UTC)= 日本時間の 9 時 */
export const RELEASES: Readonly<Record<string, string>> = {
  "pointillist-sunset-acd165": "2027-01-04T00:00:00.000Z",
  "one-line-spiral-d22634": "2027-01-10T00:00:00.000Z",
  "secret-heart-4f3e9b": "2027-01-11T00:00:00.000Z",
  "gyroid-slice-503bd0": "2027-01-21T00:00:00.000Z",
  "xor-rings-b58ded": "2027-01-24T00:00:00.000Z",
  "moving-walkway-carpet-9ff45c": "2027-01-25T00:00:00.000Z",
  "seven-lines-0945de": "2027-01-29T00:00:00.000Z",
};

/** 公開する日時(ISO)。決めていない作品は null。slug は URL から来るので、Object の持ち物("constructor" など)は引かない */
export function releaseAt(slug: string | undefined): string | null {
  return slug !== undefined && Object.hasOwn(RELEASES, slug) ? RELEASES[slug]! : null;
}

/** まだ公開の日時になっていないか */
export function isBeforeRelease(slug: string | undefined, now: number = Date.now()): boolean {
  const at = releaseAt(slug);
  return at !== null && now < Date.parse(at);
}

/**
 * 日付を、表に入れた日ではなく公開した日にそろえる。そろえないと、公開したときに「新しい順」の途中に入り、
 * 作品ページや検索エンジンにも登録した日が出る
 */
export function withReleaseDate<T extends object>(work: T): T {
  const { slug, createdAt } = work as { slug?: unknown; createdAt?: unknown };
  const at = typeof slug === "string" ? releaseAt(slug) : null;
  return at !== null && typeof createdAt === "string" && createdAt < at ? { ...work, createdAt: at } : work;
}
