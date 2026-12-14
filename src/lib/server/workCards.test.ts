import { describe, expect, it, vi } from "vitest";
import { workCardImage } from "./workCards";
import { sourceHash, WORK_CARD_SIZE } from "./workCardSpec";

// 本物の一覧(workCards.json)の代わりに、指紋の分かっている作品を 1 つだけ置く
const SOURCE = "vec4 render(vec2 uv, vec2 p) {\n  return vec4(uv, 0.5, 1.0);\n}\n";
const HASH = "c9286b8669d2";
vi.mock("./workCards.json", () => ({ default: { demo: "c9286b8669d2" } }));

describe("sourceHash", () => {
  it("コードから 12 桁の指紋を作る(作り方を変えると、描いてあるカードがすべて「古い」扱いになる)", () => {
    expect(sourceHash(SOURCE)).toBe(HASH);
  });

  it("コードが 1 文字でも変われば変わる", () => {
    expect(sourceHash(`${SOURCE} `)).not.toBe(HASH);
  });
});

describe("workCardImage", () => {
  it("カードのある作品は、指紋つきの URL と 1200×630 を返す", () => {
    expect(workCardImage({ slug: "demo", source: SOURCE }, "Demo by tomoya")).toEqual({
      url: `/cards/demo.jpg?v=${HASH}`,
      ...WORK_CARD_SIZE,
      alt: "Demo by tomoya",
    });
    expect(WORK_CARD_SIZE).toEqual({ width: 1200, height: 630 });
  });

  it("描いたあとでコードが変わった作品は、古い絵のカードのまま返し、作品ごとに 1 回だけ警告を残す", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const edited = { slug: "demo", source: `${SOURCE}// 色を直した` };
    const card = workCardImage(edited, "Demo by tomoya");
    // 画像は描いたときのもののままなので、URL の指紋も描いたときのもの
    expect(card?.url).toBe(`/cards/demo.jpg?v=${HASH}`);
    workCardImage(edited, "Demo by tomoya");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toEqual({ msg: "card-stale", slug: "demo", rendered: HASH });
    warn.mockRestore();
  });

  it("コードが描いたときのままなら、警告は出さない", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    workCardImage({ slug: "demo", source: SOURCE }, "Demo by tomoya");
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("カードのない作品は null(サイト共通の画像になる)", () => {
    expect(workCardImage({ slug: "someone-elses-work", source: SOURCE }, "x")).toBeNull();
  });

  it("Object がもともと持っている名前を slug にされても、カードがあることにしない", () => {
    for (const slug of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      expect(workCardImage({ slug, source: SOURCE }, "x")).toBeNull();
    }
  });
});
