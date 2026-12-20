import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { INDEXNOW_KEY, indexNowBody, notifyIndexNow, workUrls } from "./indexNow";

describe("IndexNow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("鍵は 32 桁の 16 進数で、/<鍵>.txt を返すルートがある", () => {
    expect(INDEXNOW_KEY).toMatch(/^[0-9a-f]{32}$/);
    expect(existsSync(path.join(process.cwd(), "src/app", `${INDEXNOW_KEY}.txt`, "route.ts"))).toBe(true);
  });

  it("作品の英語・日本語のページと、作品一覧を知らせる", () => {
    expect(workUrls("ink-bloom")).toEqual([
      "https://shaders-art.com/s/ink-bloom",
      "https://shaders-art.com/ja/s/ink-bloom",
      "https://shaders-art.com/works",
      "https://shaders-art.com/ja/works",
    ]);
    expect(indexNowBody(["https://shaders-art.com/s/x"])).toEqual({
      host: "shaders-art.com",
      key: INDEXNOW_KEY,
      keyLocation: `https://shaders-art.com/${INDEXNOW_KEY}.txt`,
      urlList: ["https://shaders-art.com/s/x"],
    });
  });

  it("本番でなければ送らない", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await notifyIndexNow("ink-bloom");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("本番では送り、失敗しても例外を投げない", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(notifyIndexNow("ink-bloom")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.indexnow.org/indexnow");
    expect(JSON.parse(init.body).urlList[0]).toBe("https://shaders-art.com/s/ink-bloom");
  });
});
