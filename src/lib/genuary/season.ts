// Genuary 2027 の日付とリンク。/genuary の「今日」と、トップの帯を出す時期に使う。
// ブラウザの部品からも読むので、31 日ぶんのコードや講座のデータは import しない(まるごと配信に入ってしまう)。

const START_YEAR = 2027;

/** 見ている人の時計で、Genuary の何日目か(1〜31)。期間の外なら null */
export function genuaryDay(now: number): number | null {
  const date = new Date(now);
  return date.getFullYear() === START_YEAR && date.getMonth() === 0 ? date.getDate() : null;
}

// 帯はサーバーで出すか決めるので、見る人の時差は分からない。世界のどこかがまだ 1/31 のうち(UTC で 2/1 12:00 まで)は出す
const SEASON_START = Date.UTC(2026, 11, 20);
const SEASON_END = Date.UTC(2027, 1, 1, 12);

export function isGenuarySeason(now = Date.now()): boolean {
  return now >= SEASON_START && now < SEASON_END;
}

/** 公式のお題のページの、その日のところ */
export function genuaryThemeUrl(day: number): string {
  return `https://genuary.art/themes#jan${day}`;
}
