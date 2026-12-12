// /edit の Pre-publish checks の「Frame time」を測る。
// renderer.render() は GPU に命令を積むだけで、描き終わりを待たない。前後の performance.now() の差は
// 命令を積む時間(どの作品でも 0.1 ms ほど)にしかならず、重いシェーダーでも基準を通ってしまう。
// そこで、ときどき 1 コマだけ readPixels で GPU の描き終わりを待って、その時間を測る。
// readPixels で待つと、そのコマだけ CPU が止まるので、毎コマではなく間を空けて測る。

/** 何 ms ごとに 1 コマ測るか */
export const FRAME_TIME_SAMPLE_INTERVAL_MS = 500;

/** 中央値をとるために残す測定の数。1 回だけ遅いコマ(GC やタブの切り替え)に引きずられないように */
export const FRAME_TIME_SAMPLE_COUNT = 5;

/** 測った値を足し、古いものを捨てて、いまの中央値を返す */
export function pushFrameTimeSample(samples: number[], ms: number, keep = FRAME_TIME_SAMPLE_COUNT): number {
  samples.push(ms);
  while (samples.length > keep) samples.shift();
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid] ?? ms;
  return sorted.length % 2 === 1 ? upper : ((sorted[mid - 1] ?? upper) + upper) / 2;
}

/**
 * GPU の描き終わりまで含めて、draw() の 1 回ぶんの時間を測る。
 * 前のコマの仕事が残っているとその分まで数えてしまうので、先に一度待ってから測り始める。
 * readPixels は、それまでに積んだ描画がすべて終わるまで戻らない(1 画素だけ読むので転送は小さい)。
 */
export function measureGpuFrame(gl: WebGLRenderingContext | WebGL2RenderingContext, draw: () => void, now = () => performance.now()): number {
  const pixel = new Uint8Array(4);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  const start = now();
  draw();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  return now() - start;
}
