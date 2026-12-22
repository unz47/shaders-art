/**
 * load の結果を ttlMs のあいだ覚えておく関数を作る。同じ Lambda のインスタンスの中だけで効く。
 * 読み込み中に重なった呼び出しは、同じ 1 回の読み込みを待つ。失敗は覚えず、次の呼び出しで読み直す
 */
export function memoFor<T>(load: () => Promise<T>, ttlMs: number, now: () => number = Date.now): () => Promise<T> {
  let cached: { at: number; value: Promise<T> } | null = null;
  return () => {
    if (cached && now() - cached.at < ttlMs) return cached.value;
    const entry = { at: now(), value: load() };
    cached = entry;
    entry.value.catch(() => {
      if (cached === entry) cached = null;
    });
    return entry.value;
  };
}
