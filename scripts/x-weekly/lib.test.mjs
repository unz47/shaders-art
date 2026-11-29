import { describe, expect, it } from "vitest";
import { buildPostText, japaneseSentences, oauthHeader, weeklyOrder, X_MAX_LENGTH, xLength } from "./lib.mjs";

const work = (slug, _createdAt, extra = {}) => ({ slug, title: slug, description: "", ...extra });

describe("weeklyOrder", () => {
  const queue = ["a", "b", "c"];
  // 日曜 21 時(日本時間)= 日曜 12 時(UTC)
  const sunday = (month, day) => new Date(Date.UTC(2026, month, day, 12));

  it("最初の週は先頭、1 週ごとに次へ進み、最後まで行ったら戻る", () => {
    expect(weeklyOrder(queue, sunday(11, 6))).toEqual(["a", "b", "c"]);
    expect(weeklyOrder(queue, sunday(11, 13))).toEqual(["b", "c", "a"]);
    expect(weeklyOrder(queue, sunday(11, 20))).toEqual(["c", "a", "b"]);
    expect(weeklyOrder(queue, sunday(11, 27))).toEqual(["a", "b", "c"]);
  });

  it("実行が遅れても同じ週のうちは同じ作品", () => {
    expect(weeklyOrder(queue, new Date(Date.UTC(2026, 11, 13, 23, 30)))[0]).toBe("b");
  });

  it("最初の週より前は投稿しない", () => {
    expect(weeklyOrder(queue, sunday(10, 29))).toBeNull();
  });

  it("末尾に足しても、一巡するまでの割り当ては変わらない", () => {
    expect(weeklyOrder([...queue, "d"], sunday(11, 13))[0]).toBe("b");
    expect(weeklyOrder([...queue, "d"], sunday(11, 27))[0]).toBe("d");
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
