// トップの「数字を変えると、絵が変わる」で使うシェーダー。
// ひな形は 1 つで、{petals} のような印のところに
//   - 画面に見せるコード・/edit に渡すコードでは、つまみの数字(tweakSource)
//   - 動いている絵では、uniform の名前(TWEAK_LIVE_SOURCE)
// を入れる。数字を変えるたびにコンパイルし直さなくてよいので、つまみに合わせてなめらかに変わる。

export type TweakKey = "petals" | "rings" | "twist";
export type TweakValues = Record<TweakKey, number>;

export interface TweakParam {
  key: TweakKey;
  min: number;
  max: number;
  step: number;
  initial: number;
}

/** 並びはコードに出てくる順。petals は整数だけ。端数だと、角度が一周するところ(左側)に継ぎ目が出る */
export const TWEAK_PARAMS: readonly TweakParam[] = [
  { key: "petals", min: 1, max: 16, step: 1, initial: 6 },
  { key: "twist", min: 0, max: 4, step: 0.1, initial: 1.2 },
  { key: "rings", min: 1, max: 16, step: 0.5, initial: 7 },
];

export const TWEAK_INITIAL = Object.fromEntries(TWEAK_PARAMS.map((p) => [p.key, p.initial])) as TweakValues;

// スマホの幅でも、3 つの数字が横に送らずに見えるよう、1 行を短くしておく
const TEMPLATE = `vec4 render(vec2 uv, vec2 p) {
  float angle = atan(p.y, p.x);
  float dist = length(p);

  float petals = sin(angle * {petals} + time);
  float twist = petals * {twist};
  float wave = sin(dist * {rings} - time + twist);

  vec3 hue = dist * 0.3 + vec3(0.5, 0.6, 0.75);
  vec3 color = 0.5 + 0.5 * cos(6.28 * hue + wave);
  return vec4(color * (0.6 + 0.4 * wave), 1.0);
}`;

/** コードを、ふつうの文字と、つまみの付いた数字に分けたもの(画面で数字だけ色を付けるため) */
export type TweakPiece = { text: string } | { key: TweakKey };

const isKey = (value: string): value is TweakKey => TWEAK_PARAMS.some((p) => p.key === value);

export const TWEAK_PIECES: readonly TweakPiece[] = TEMPLATE.split(/\{(\w+)\}/).map((part, i) =>
  i % 2 === 1 && isKey(part) ? { key: part } : { text: part },
);

/** GLSL の float として書いた数字。整数でも 6.0 と書く(6 だと float とのかけ算でエラーになる) */
export function formatTweak(value: number): string {
  return value.toFixed(1);
}

function fill(toText: (key: TweakKey) => string): string {
  return TWEAK_PIECES.map((piece) => ("key" in piece ? toText(piece.key) : piece.text)).join("");
}

/** 数字を入れたコード。そのまま /edit に渡せて、投稿もできる形 */
export function tweakSource(values: TweakValues): string {
  return fill((key) => formatTweak(values[key]));
}

const uniformName = (key: TweakKey) => `tweak_${key}`;

/** 動いている絵のコード。数字は tweakUniforms で渡す */
export const TWEAK_LIVE_SOURCE = [
  ...TWEAK_PARAMS.map((p) => `uniform float ${uniformName(p.key)};`),
  fill(uniformName),
].join("\n");

export function tweakUniforms(values: TweakValues): Record<string, number> {
  return Object.fromEntries(TWEAK_PARAMS.map((p) => [uniformName(p.key), values[p.key]]));
}
