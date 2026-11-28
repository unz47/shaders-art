import { describe, expect, it } from "vitest";
import { buildPostText, candidates, japaneseSentences, oauthHeader, pickWork, X_MAX_LENGTH, xLength } from "./lib.mjs";

const work = (slug, createdAt, extra = {}) => ({ slug, createdAt, author: "tomoya", title: slug, description: "", ...extra });

describe("candidates", () => {
  it("運営の公開作品だけを古い順に並べる", () => {
    const list = candidates(
      [
        work("b", "2026-11-24T00:00:00Z"),
        work("guest", "2026-11-01T00:00:00Z", { author: "Anonymous" }),
        work("hidden", "2026-11-02T00:00:00Z", { visibility: "private" }),
        work("a", "2026-09-15"),
      ],
      "tomoya",
    );
    expect(list.map((w) => w.slug)).toEqual(["a", "b"]);
  });
});

describe("pickWork", () => {
  const list = [work("a", "1"), work("b", "2"), work("c", "3")];
  // 日曜 21 時(日本時間)= 日曜 12 時(UTC)
  const sunday = (day) => new Date(Date.UTC(2026, 11, day, 12));

  it("最初の週は先頭、1 週ごとに次へ進み、最後まで行ったら戻る", () => {
    expect(pickWork(list, sunday(6)).slug).toBe("a");
    expect(pickWork(list, sunday(13)).slug).toBe("b");
    expect(pickWork(list, sunday(20)).slug).toBe("c");
    expect(pickWork(list, sunday(27)).slug).toBe("a");
  });

  it("実行が遅れても同じ週のうちは同じ作品", () => {
    expect(pickWork(list, new Date(Date.UTC(2026, 11, 13, 14, 30))).slug).toBe("b");
  });

  it("最初の週より前でも落ちない", () => {
    expect(pickWork(list, sunday(1)).slug).toBe("c");
  });
});

describe("xLength", () => {
  it("英数字は 1、日本語は 2、URL は 23 と数える", () => {
    expect(xLength("abc")).toBe(3);
    expect(xLength("作品")).toBe(4);
    expect(xLength("見て https://shaders-art.com/ja/s/very-long-slug-name?utm_source=x-auto")).toBe(4 + 1 + 23);
  });
});

describe("japaneseSentences", () => {
  it("日本語の部分を文に分け、attention の文を落とす", () => {
    expect(
      japaneseSentences("配信の背景向け。格子が流れる。attention で格子が速くなる。 / A synthwave backdrop."),
    ).toEqual(["配信の背景向け。", "格子が流れる。"]);
  });
});

describe("oauthHeader", () => {
  it("X の解説ページ「Creating a signature」の例と同じ署名になる", () => {
    // 例では本文(status、include_entities)も署名に入るので、ここでは同じ値を query に置いて確かめる
    const url =
      "https://api.twitter.com/1.1/statuses/update.json?include_entities=true&status=" +
      encodeURIComponent("Hello Ladies + Gentlemen, a signed OAuth request!");
    const header = oauthHeader(
      "POST",
      url,
      {
        consumerKey: "xvz1evFS4wEEPTGEFPHBog",
        consumerSecret: "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw",
        token: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb",
        tokenSecret: "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE",
      },
      { nonce: "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg", timestamp: 1318622958 },
    );
    expect(header).toContain(`oauth_signature="${encodeURIComponent("hCtSmYh+iHYCEqBWrE7C7hYmtUk=")}"`);
    expect(header).not.toContain("include_entities");
  });
});

describe("buildPostText", () => {
  it("題名・説明・URL が入り、上限に収まる", () => {
    const text = buildPostText(
      work("neon-horizon", "1", { title: "Neon Horizon", description: "配信の背景向け。地平線に太陽が沈む。 / en" }),
    );
    expect(text).toContain("「Neon Horizon」");
    expect(text).toContain("配信の背景向け。地平線に太陽が沈む。");
    expect(text).toContain("https://shaders-art.com/ja/s/neon-horizon?utm_source=x-auto");
    expect(xLength(text)).toBeLessThanOrEqual(X_MAX_LENGTH);
  });

  it("説明が長いときは、収まるところまで文を削る", () => {
    const long = Array.from({ length: 20 }, (_, i) => `とても長い説明の文がここに入る${i}。`).join("");
    const text = buildPostText(work("x", "1", { title: "X", description: long }));
    expect(xLength(text)).toBeLessThanOrEqual(X_MAX_LENGTH);
    expect(text).toContain("とても長い説明の文がここに入る0。");
    expect(text).not.toContain("とても長い説明の文がここに入る19。");
  });

  it("説明がなくても組み立てられる", () => {
    expect(buildPostText(work("x", "1", { title: "X" }))).toMatch(/^今週の作品は「X」です。\n\nコード/);
  });
});
