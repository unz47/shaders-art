import { describe, expect, it, vi } from "vitest";
import { measureGpuFrame, pushFrameTimeSample } from "./frameTime";

describe("pushFrameTimeSample", () => {
  it("中央値を返し、1 回だけ遅いコマに引きずられない", () => {
    const samples: number[] = [];
    pushFrameTimeSample(samples, 2);
    pushFrameTimeSample(samples, 3);
    expect(pushFrameTimeSample(samples, 40)).toBe(3);
  });

  it("偶数個のときは真ん中 2 つの平均", () => {
    const samples: number[] = [];
    pushFrameTimeSample(samples, 2);
    expect(pushFrameTimeSample(samples, 4)).toBe(3);
  });

  it("決めた数より古い測定は捨てる", () => {
    const samples: number[] = [];
    for (const ms of [100, 100, 1, 1, 1]) pushFrameTimeSample(samples, ms, 3);
    expect(samples).toEqual([1, 1, 1]);
  });
});

describe("measureGpuFrame", () => {
  it("描く前に一度待ち、描いたあとにもう一度待って、その間を測る", () => {
    const calls: string[] = [];
    const gl = {
      RGBA: 0x1908,
      UNSIGNED_BYTE: 0x1401,
      readPixels: vi.fn(() => calls.push("wait")),
    } as unknown as WebGL2RenderingContext;
    let t = 0;
    const now = () => {
      calls.push(`now:${t}`);
      return t;
    };
    const ms = measureGpuFrame(
      gl,
      () => {
        calls.push("draw");
        t += 12;
      },
      now,
    );
    expect(ms).toBe(12);
    expect(calls).toEqual(["wait", "now:0", "draw", "wait", "now:12"]);
  });
});
