import type { Text } from "../learn/types";

// /genuary に並べる、Genuary 2027 の 31 日ぶんの「出発点」。
// お題の文はここに写さず、公式のページ(https://genuary.art/themes)へリンクする。title と idea は、
// その日を GLSL の関数 1 つで始めるならどうするか、というこのサイトの案。
// コードは完成品ではなく、数字を変えたくなる短さにする(全体で 25 行くらいまで)。書き方はレッスンと同じで、
// //ja: と //en: のコメントは見る人の言語のほうだけが残る(lib/learn/source)。
// 静止画は time = 2 の 1 コマなので、そこで絵になるようにしておく。

export interface GenuaryDay {
  day: number;
  title: Text;
  /** 始め方を 1〜2 文で */
  idea: Text;
  /** もっと知りたいときに読む回(/learn/<slug>) */
  lesson: string;
  source: string;
}

const HASH = `float hash(vec2 q) {
  return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453);
}`;

const NOISE = `${HASH}

float noise(vec2 q) {
  vec2 i = floor(q), f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}`;

export const GENUARY_DAYS: readonly GenuaryDay[] = [
  {
    day: 1,
    title: { en: "A circle drawn by hand", ja: "手で描いたような円" },
    idea: {
      en: "Draw the same circle five times and let each one wobble. Tune the wobble until it looks like your own hand.",
      ja: "同じ円を 5 回描いて、1 本ずつゆらします。自分の手つきに見えるまで、ゆれの数字を直してみてください。",
    },
    lesson: "circles-and-distance",
    source: `
vec4 render(vec2 uv, vec2 p) {
  float a = atan(p.y, p.x);
  float ink = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    float wobble = 0.05 * sin(a + k * 2.4 + time * 0.3); //ja: 大きなゆれ //en: the big wobble
    wobble += 0.015 * sin(a * 3.0 + k * 4.1);            //ja: 小さなゆれ //en: the small one
    float d = abs(length(p) - 0.62 - wobble);
    ink = max(ink, 0.8 * smoothstep(0.014, 0.004, d));
  }
  vec3 paper = vec3(0.96, 0.94, 0.89);
  return vec4(mix(paper, vec3(0.13, 0.16, 0.3), ink), 1.0);
}`,
  },
  {
    day: 2,
    title: { en: "Liquid chrome", ja: "とろけるクローム" },
    idea: {
      en: "Melt a few circles together, read the slope of the surface, and color it with a sky-over-ground ramp. That ramp is the whole trick of early-2000s chrome.",
      ja: "いくつかの円を溶かしてつなげ、面の傾きに「空と地面」の色を当てます。2000 年ごろのクロームは、ほぼこの色の並びだけでできています。",
    },
    lesson: "normals-and-lighting",
    source: `
float height(vec2 q) {
  float sum = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    vec2 c = vec2(0.8 * sin(time * 0.4 + k * 1.9), 0.45 * cos(time * 0.5 + k * 2.7));
    sum += exp(-9.0 * dot(q - c, q - c));
  }
  return sum;
}

vec4 render(vec2 uv, vec2 p) {
  float h = height(p);
  float dy = (height(p + vec2(0.0, 0.01)) - h) / 0.01;
  float tilt = 0.5 - 0.22 * dy + 0.15 * p.y; //ja: 0.5 が地平線 //en: 0.5 is the horizon
  vec3 sky = mix(vec3(1.0), vec3(0.15, 0.4, 0.95), smoothstep(0.5, 1.0, tilt));
  vec3 ground = mix(vec3(0.75, 0.8, 0.95), vec3(0.08, 0.06, 0.2), smoothstep(0.0, 0.5, tilt));
  vec3 chrome = tilt > 0.5 ? sky : ground;
  vec3 back = mix(vec3(1.0, 0.55, 0.8), vec3(0.55, 0.65, 1.0), uv.y);
  return vec4(mix(back, chrome, smoothstep(0.42, 0.45, h)), 1.0);
}`,
  },
  {
    day: 3,
    title: { en: "Smooth minimum, a tool to keep", ja: "なめらかな最小値という道具" },
    idea: {
      en: "min() joins two shapes with a hard crease. smin() melts them. Learn this one function today and you will use it all month.",
      ja: "min() は 2 つの形をカクッとつなぎ、smin() は溶かしてつなぎます。今日この関数を 1 つ覚えると、1 か月ずっと使えます。",
    },
    lesson: "combining-shapes",
    source: `
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

vec4 render(vec2 uv, vec2 p) {
  float x = 0.5 + 0.2 * cos(time * 0.9);
  float left = length(p + vec2(x, 0.0)) - 0.4;
  float right = length(p - vec2(x, 0.0)) - 0.4;
  float d = smin(left, right, 0.5); //ja: 0.5 を 0.01 にすると min と同じ //en: try 0.01: it becomes min()
  float rings = smoothstep(0.35, 0.45, abs(fract(d * 9.0 - time * 0.2) - 0.5));
  vec3 outside = mix(vec3(0.07, 0.1, 0.2), vec3(0.2, 0.32, 0.55), rings);
  vec3 inside = mix(vec3(1.0, 0.72, 0.3), vec3(1.0, 0.45, 0.25), rings);
  return vec4(mix(inside, outside, smoothstep(0.0, 0.01, d)), 1.0);
}`,
  },
  {
    day: 4,
    title: { en: "A picture made of dots", ja: "点でできた絵" },
    idea: {
      en: "Cut the screen into cells and draw one dot in each. The dot takes its color from a picture you never show directly.",
      ja: "画面をマス目に切って、1 マスに点を 1 つ描きます。点の色は、直接は見せない「もとの絵」から取ります。",
    },
    lesson: "repetition",
    source: `
${HASH}

//ja: 点が色をひろう、もとの絵。ここを描きかえる
//en: the hidden picture the dots sample. Repaint this
vec3 painting(vec2 q) {
  float hill = 0.25 * sin(q.x * 2.0 + time * 0.3) - 0.2;
  vec3 sky = mix(vec3(1.0, 0.8, 0.45), vec3(0.3, 0.55, 0.85), q.y);
  vec3 field = mix(vec3(0.15, 0.4, 0.3), vec3(0.6, 0.7, 0.25), q.y + 1.0);
  return q.y > hill ? sky : field;
}

vec4 render(vec2 uv, vec2 p) {
  vec2 q = p * 22.0;
  vec2 id = floor(q);
  vec3 color = painting((id + 0.5) / 22.0);
  color += 0.35 * (vec3(hash(id), hash(id + 5.0), hash(id + 9.0)) - 0.5);
  float size = 0.3 + 0.18 * hash(id + 3.0);
  float dot1 = smoothstep(size, size - 0.1, length(fract(q) - 0.5));
  return vec4(mix(vec3(0.97, 0.95, 0.9), color, dot1), 1.0);
}`,
  },
  {
    day: 5,
    title: { en: "Blocks, parks and a river", ja: "街区と公園と川" },
    idea: {
      en: "Give every row its own block width, and the gaps between blocks become streets. One hash decides which blocks are parks.",
      ja: "行ごとに区画の幅を変えると、すき間が道に見えてきます。どの区画を公園にするかは、乱数 1 つで決めます。",
    },
    lesson: "randomness",
    source: `
${HASH}

vec4 render(vec2 uv, vec2 p) {
  vec2 q = p * 5.0 + vec2(time * 0.15, 0.0);
  q += 0.12 * q.yx;                                   //ja: 街を少し傾ける //en: tilt the city a little
  float row = floor(q.y);
  float width = 0.6 + 1.2 * hash(vec2(row, 1.0));     //ja: 区画の幅 //en: block width
  vec2 cell = vec2(q.x / width + hash(vec2(row, 2.0)), q.y);
  vec2 f = fract(cell);
  vec2 edge = min(f, 1.0 - f) * vec2(width, 1.0);
  float block = smoothstep(0.06, 0.08, min(edge.x, edge.y));
  float kind = hash(floor(cell));
  vec3 land = kind < 0.18 ? vec3(0.72, 0.85, 0.62) : vec3(0.91, 0.89, 0.84) - 0.05 * kind;
  vec3 color = mix(vec3(1.0), land, block);
  float river = abs(p.y + 0.35 * sin(p.x * 1.6 + 0.6) + 0.1);
  return vec4(mix(vec3(0.6, 0.79, 0.92), color, smoothstep(0.13, 0.14, river)), 1.0);
}`,
  },
  {
    day: 6,
    title: { en: "Let the noise decide", ja: "ノイズに任せる" },
    idea: {
      en: "Stack a few layers of noise and only choose the colors. Where the land rises and the water settles is not up to you.",
      ja: "ノイズを何層か重ねて、自分は色だけを決めます。どこが陸になり、どこに水がたまるかは、ノイズしだいです。",
    },
    lesson: "fbm",
    source: `
${NOISE}

vec4 render(vec2 uv, vec2 p) {
  vec2 q = p * 1.6 + vec2(time * 0.05, 3.0); //ja: 3.0 を変えると別の島になる //en: change 3.0 for a new island
  float land = 0.0;
  float size = 0.5;
  for (int i = 0; i < 6; i++) {
    land += size * noise(q);
    q = q * 2.0 + 7.3;
    size *= 0.5;
  }
  vec3 water = mix(vec3(0.05, 0.16, 0.3), vec3(0.3, 0.62, 0.68), smoothstep(0.2, 0.48, land));
  vec3 earth = mix(vec3(0.85, 0.76, 0.55), vec3(0.24, 0.38, 0.26), smoothstep(0.48, 0.62, land));
  earth = mix(earth, vec3(0.95), smoothstep(0.66, 0.74, land));
  vec3 color = land < 0.48 ? water : earth;
  color *= 0.9 + 0.1 * smoothstep(0.1, 0.2, abs(fract(land * 22.0) - 0.5));
  return vec4(color, 1.0);
}`,
  },
  {
    day: 7,
    title: { en: "Two circles taking turns", ja: "かわるがわる話す 2 つの円" },
    idea: {
      en: "One circle sends out rings, then waits while the other answers. Turn-taking is just one sine wave and its opposite.",
      ja: "片方の円が波を出し、もう片方が答えるあいだは待ちます。順番に話す動きは、サイン波とその逆の 2 つだけで作れます。",
    },
    lesson: "time-and-motion",
    source: `
vec3 voice(vec2 q, float loud, vec3 color) {
  float d = length(q);
  float rings = smoothstep(0.6, 1.0, sin(d * 30.0 - time * 6.0));
  float reach = exp(-2.2 * d) * loud;
  float body = smoothstep(0.01, 0.0, d - 0.16 - 0.04 * loud);
  return color * (body + 1.4 * rings * reach);
}

vec4 render(vec2 uv, vec2 p) {
  float turn = 0.5 + 0.5 * sin(time * 1.2); //ja: 1 なら左、0 なら右が話す //en: 1: left speaks, 0: right
  turn = smoothstep(0.2, 0.8, turn);
  vec3 color = vec3(0.05, 0.06, 0.11);
  color += voice(p + vec2(0.75, 0.0), turn, vec3(1.0, 0.55, 0.35));
  color += voice(p - vec2(0.75, 0.0), 1.0 - turn, vec3(0.35, 0.75, 1.0));
  return vec4(color, 1.0);
}`,
  },
  {
    day: 8,
    title: { en: "A rule, and the tile that refuses", ja: "ルールと、従わないタイル" },
    idea: {
      en: "Fill a wall with instructions: one line per square, four directions. Then let one square ignore them.",
      ja: "「1 マスに線を 1 種類、向きは 4 通り」という指示で壁を埋めます。そして 1 マスだけ、指示を無視させます。",
    },
    lesson: "repetition",
    source: `
vec4 render(vec2 uv, vec2 p) {
  vec2 q = p * 2.5 + 0.5;
  vec2 id = floor(q);
  vec2 f = fract(q) - 0.5;
  float kind = mod(id.x + 2.0 * id.y, 4.0);
  float angle = kind * 0.7854;                    //ja: 45 度ずつ回す //en: 45 degrees per step
  vec3 ink = vec3(0.12);
  if (id == vec2(1.0, 0.0)) {                     //ja: 従わないマス //en: the square that refuses
    angle = time * 0.8 + 6.0 * length(f);
    ink = vec3(0.95, 0.25, 0.15);
  }
  float x = f.x * cos(angle) + f.y * sin(angle);
  float line = smoothstep(0.32, 0.4, abs(fract(x * 9.0) - 0.5));
  vec2 edge = abs(f);
  line = max(line, step(0.49, max(edge.x, edge.y)));
  return vec4(mix(vec3(0.96, 0.95, 0.92), ink, line), 1.0);
}`,
  },
  {
    day: 9,
    title: { en: "Strings you can pluck", ja: "さわれる弦" },
    idea: {
      en: "Shaders make no sound, but they can look like an instrument. Move the cursor across the strings and the nearest ones shake.",
      ja: "シェーダーは音を出せませんが、楽器の見た目なら作れます。カーソルで弦をなでると、近い弦がふるえます。",
    },
    lesson: "mouse-and-attention",
    source: `
vec4 render(vec2 uv, vec2 p) {
  vec3 color = mix(vec3(0.16, 0.08, 0.05), vec3(0.34, 0.18, 0.1), uv.y);
  color *= smoothstep(0.28, 0.3, length(p)) * 0.6 + 0.4;
  for (int i = 0; i < 7; i++) {
    float k = float(i) - 3.0;
    float x = k * 0.2;
    float near = exp(-30.0 * (mouse.x - x) * (mouse.x - x)); //ja: カーソルに近いほど 1 //en: 1 near the cursor
    float shape = cos(p.y * 1.5708);                         //ja: 両端は動かない //en: the ends stay fixed
    float shake = 0.04 * near * shape * sin(time * (30.0 + 4.0 * k));
    float d = abs(p.x - x - shake);
    vec3 string = mix(vec3(0.85, 0.8, 0.7), vec3(1.0, 0.75, 0.3), near);
    color = mix(color, string, smoothstep(0.012, 0.006, d));
  }
  return vec4(color, 1.0);
}`,
  },
  {
    day: 10,
    title: { en: "One line that closes on itself", ja: "ひと筆で閉じる線" },
    idea: {
      en: "In polar coordinates a single line can loop around the center and meet its own start. Whole numbers keep it closed.",
      ja: "極座標なら、1 本の線が中心を回って自分の始まりに戻ってきます。整数をかけるかぎり、線はとぎれません。",
    },
    lesson: "polar-coordinates",
    source: `
vec4 render(vec2 uv, vec2 p) {
  float a = atan(p.y, p.x);
  float r = 0.58;
  r += 0.16 * sin(a * 7.0 + time * 0.4);  //ja: 7.0 は整数のまま変える //en: keep 7.0 a whole number
  r += 0.08 * sin(a * 3.0 - time * 0.7);
  r += 0.02 * sin(a * 16.0);
  float d = abs(length(p) - r) * 0.55;
  float line = smoothstep(0.013, 0.006, d);
  return vec4(mix(vec3(0.95, 0.93, 0.88), vec3(0.1, 0.12, 0.25), line), 1.0);
}`,
  },
  {
    day: 11,
    title: { en: "Stripes with something hidden", ja: "何かをかくしたしま模様" },
    idea: {
      en: "Shift the stripes by half a step inside a shape and draw no outline. Squint, or step back, and the shape appears.",
      ja: "形の内側だけ、しまを半分ずらします。輪郭は描きません。目を細めるか、少し離れると形が見えてきます。",
    },
    lesson: "shaping-functions",
    source: `
vec4 render(vec2 uv, vec2 p) {
  vec2 q = p - vec2(0.12 * sin(time * 0.5), 0.0);
  float moon = max(length(q) - 0.62, 0.5 - length(q - vec2(0.3, 0.15))); //ja: かくす形 //en: the hidden shape
  float shift = moon < 0.0 ? 0.5 : 0.0;
  float x = (p.x + p.y) * 9.0 + shift;
  float stripe = smoothstep(0.2, 0.3, abs(fract(x) - 0.5));
  return vec4(mix(vec3(0.93, 0.36, 0.28), vec3(0.98, 0.91, 0.8), stripe), 1.0);
}`,
  },
  {
    day: 12,
    title: { en: "A feed that never ends", ja: "終わらないフィード" },
    idea: {
      en: "fract() repeats the card, floor() gives each one a number, and time does the scrolling. The bottom never comes.",
      ja: "fract() がカードをくり返し、floor() が 1 枚ずつに番号を付け、time がスクロールします。いちばん下は来ません。",
    },
    lesson: "sdf-2d",
    source: `
${HASH}

float box(vec2 q, vec2 size, float corner) {
  vec2 d = abs(q) - size + corner;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - corner;
}

vec4 render(vec2 uv, vec2 p) {
  float y = p.y * 1.4 - time * 0.6;          //ja: 0.6 はスクロールの速さ //en: 0.6 is the scroll speed
  float id = floor(y);
  vec2 q = vec2(p.x, fract(y) - 0.5);
  vec3 hue = 0.6 + 0.4 * cos(6.28 * (hash(vec2(id, 1.0)) + vec3(0.0, 0.33, 0.67)));
  vec3 color = vec3(0.92, 0.93, 0.95);
  color = mix(color, vec3(1.0), smoothstep(0.01, 0.0, box(q, vec2(0.75, 0.44), 0.08)));
  color = mix(color, hue, smoothstep(0.01, 0.0, box(q - vec2(-0.4, 0.0), vec2(0.28, 0.34), 0.05)));
  for (int i = 0; i < 3; i++) {
    float w = 0.12 + 0.18 * hash(vec2(id, float(i) + 2.0));
    float bar = box(q - vec2(-0.02 + w, 0.22 - 0.2 * float(i)), vec2(w, 0.05), 0.05);
    color = mix(color, vec3(0.8, 0.82, 0.87), smoothstep(0.01, 0.0, bar));
  }
  return vec4(color, 1.0);
}`,
  },
  {
    day: 13,
    title: { en: "Your hand is the seed", ja: "乱数の種は、あなたの手" },
    idea: {
      en: "Take time out of the shader and feed the hash from the cursor only. Nothing changes until a person moves.",
      ja: "time を使わず、乱数の種をカーソルの位置だけから作ります。人が動かすまで、何も変わりません。",
    },
    lesson: "randomness",
    source: `
${HASH}

vec4 render(vec2 uv, vec2 p) {
  vec2 seed = floor(mouse * 12.0);              //ja: 手の位置を種にする //en: your hand, as a number
  vec2 q = p * 6.0;
  vec2 id = floor(q);
  vec2 f = fract(q) - 0.5;
  float turn = floor(4.0 * hash(id + seed));    //ja: 0〜3 のどれか //en: 0, 1, 2 or 3
  if (turn == 1.0) f = vec2(-f.y, f.x);
  if (turn == 2.0) f = -f;
  if (turn == 3.0) f = vec2(f.y, -f.x);
  float quarter = smoothstep(1.0, 0.98, length(f + 0.5));
  float pick = hash(id + seed + 40.0);
  vec3 a = pick < 0.33 ? vec3(0.95, 0.42, 0.3) : pick < 0.66 ? vec3(0.17, 0.38, 0.6) : vec3(0.97, 0.76, 0.3);
  return vec4(mix(vec3(0.95, 0.92, 0.85), a, quarter), 1.0);
}`,
  },
  {
    day: 14,
    title: { en: "Weaving on a loom", ja: "機織り" },
    idea: {
      en: "A loom is a grid of over and under, thousands of years before pixels. mod() decides which thread is on top.",
      ja: "機織りは「上を通るか、下を通るか」のマス目です。ピクセルより何千年も前からあります。どちらの糸が上かは mod() で決めます。",
    },
    lesson: "repetition",
    source: `
vec4 render(vec2 uv, vec2 p) {
  vec2 q = p * 14.0 + vec2(0.0, time * 0.5);
  vec2 id = floor(q);
  vec2 f = fract(q) - 0.5;
  float over = step(mod(id.x + id.y, 4.0), 1.5);       //ja: 綾織り。4.0 と 1.5 を変える //en: a twill. Change 4.0 and 1.5
  float across = over > 0.5 ? f.x : f.y;
  float along = over > 0.5 ? f.y : f.x;
  float roundness = sqrt(max(0.0, 1.0 - 4.4 * across * across));
  float shade = roundness * (0.75 + 0.25 * cos(along * 3.14));
  vec3 warp = mod(id.x, 8.0) < 4.0 ? vec3(0.7, 0.24, 0.17) : vec3(0.9, 0.8, 0.6);
  vec3 weft = mod(id.y, 12.0) < 3.0 ? vec3(0.15, 0.25, 0.38) : vec3(0.85, 0.72, 0.5);
  return vec4((over > 0.5 ? warp : weft) * (0.25 + 0.8 * shade), 1.0);
}`,
  },
  {
    day: 15,
    title: { en: "Streaks that look sorted", ja: "並べ替えたように見える筋" },
    idea: {
      en: "A shader sees one pixel at a time, so it cannot really sort. Fake it: cut each column at random heights and fill every piece with a smooth ramp.",
      ja: "シェーダーは 1 ピクセルずつしか見られないので、本当の並べ替えはできません。列をばらばらの高さで切り、1 切れずつなめらかな濃淡で塗って、それらしく見せます。",
    },
    lesson: "value-noise",
    source: `
${NOISE}

vec4 render(vec2 uv, vec2 p) {
  float column = floor(uv.x * 160.0);
  float slow = noise(vec2(column * 0.06, time * 0.3));
  float cut = 0.25 + 0.5 * slow + 0.12 * hash(vec2(column, 1.0)); //ja: 切る高さ //en: where to cut
  float t = uv.y < cut ? uv.y / cut : (uv.y - cut) / (1.0 - cut);
  t = uv.y < cut ? t * t : 1.0 - t;
  vec3 low = vec3(0.1, 0.05, 0.25);
  vec3 mid = vec3(0.9, 0.3, 0.4);
  vec3 high = vec3(1.0, 0.88, 0.6);
  vec3 color = mix(low, mid, smoothstep(0.0, 0.6, t));
  color = mix(color, high, smoothstep(0.55, 1.0, t));
  return vec4(color, 1.0);
}`,
  },
  {
    day: 16,
    title: { en: "Ink meant for paper", ja: "紙に出すための線" },
    idea: {
      en: "Use only black lines on white, then save a still and print it. The shader is the plate; the paper is the piece.",
      ja: "白地に黒い線だけで描き、静止画に書き出して印刷します。シェーダーは版で、作品は紙のほうです。",
    },
    lesson: "shaping-functions",
    source: `
vec4 render(vec2 uv, vec2 p) {
  float hills = 0.0;
  hills += 0.5 * exp(-3.0 * dot(p - vec2(-0.5, 0.1), p - vec2(-0.5, 0.1)));
  hills += 0.4 * exp(-5.0 * dot(p - vec2(0.6, -0.2), p - vec2(0.6, -0.2)));
  hills += 0.05 * sin(p.x * 5.0 + p.y * 3.0);
  float y = (p.y + hills) * 26.0;                //ja: 26.0 は線の数 //en: 26.0 sets how many lines
  float slope = length(vec2(dFdx(y), dFdy(y)));  //ja: 線の太さをそろえる //en: keeps the line width even
  float line = smoothstep(1.6 * slope, 0.6 * slope, abs(fract(y) - 0.5));
  vec2 frame = abs(p) - vec2(1.2, 0.85);
  line *= step(max(frame.x, frame.y), 0.0);
  return vec4(vec3(1.0 - 0.95 * line), 1.0);
}`,
  },
  {
    day: 17,
    title: { en: "Where a grid meets water", ja: "マス目と水面が出会うところ" },
    idea: {
      en: "Write two small pictures with nothing in common, then spend your time on the border. That is where they meet.",
      ja: "共通点のない小さな絵を 2 つ書いて、時間は境目に使います。2 つが出会うのはそこです。",
    },
    lesson: "mixing-colors",
    source: `
vec3 grid(vec2 q) {
  vec2 f = abs(fract(q * 6.0) - 0.5);
  float line = step(0.44, max(f.x, f.y));
  return mix(vec3(0.95, 0.93, 0.87), vec3(0.85, 0.3, 0.2), line);
}

vec3 water(vec2 q) {
  float w = sin(length(q - vec2(1.2, 0.4)) * 28.0 - time * 2.0);
  w += sin(length(q - vec2(0.7, -0.9)) * 22.0 - time * 1.6);
  return mix(vec3(0.03, 0.15, 0.3), vec3(0.35, 0.75, 0.85), 0.5 + 0.25 * w);
}

vec4 render(vec2 uv, vec2 p) {
  float border = p.x + 0.18 * sin(p.y * 5.0 + time) + 0.06 * sin(p.y * 13.0 - time);
  float cells = floor(p.y * 6.0) + floor(p.x * 6.0);
  border += 0.12 * mod(cells, 2.0);             //ja: マス目が水にくいこむ //en: the grid bites into the water
  return vec4(mix(grid(p), water(p), smoothstep(-0.02, 0.02, border)), 1.0);
}`,
  },
  {
    day: 18,
    title: { en: "Roads between the cells", ja: "セルのあいだの道" },
    idea: {
      en: "Scatter points and find the places that are equally far from two of them. Those borders already look like a road map.",
      ja: "点をばらまいて、2 つの点から同じ距離にある場所を探します。その境目が、もう道路地図に見えます。",
    },
    lesson: "voronoi",
    source: `
vec2 hash2(vec2 q) {
  return fract(sin(vec2(dot(q, vec2(127.1, 311.7)), dot(q, vec2(269.5, 183.3)))) * 43758.5453);
}

float road(vec2 q) {
  vec2 id = floor(q), f = fract(q);
  float near = 9.0, second = 9.0;
  for (int y = -1; y < 2; y++) {
    for (int x = -1; x < 2; x++) {
      vec2 g = vec2(float(x), float(y));
      float d = length(g + 0.15 + 0.7 * hash2(id + g) - f);
      if (d < near) { second = near; near = d; }
      else if (d < second) second = d;
    }
  }
  return second - near;                                //ja: 0 なら境目 //en: 0 on a border
}

vec4 render(vec2 uv, vec2 p) {
  vec2 q = p + vec2(time * 0.04, 0.0);
  float street = road(q * 6.0);
  float highway = road(q * 1.7 + 4.0);
  vec3 color = vec3(0.13, 0.15, 0.2);
  color = mix(vec3(0.33, 0.37, 0.46), color, smoothstep(0.05, 0.08, street));
  color = mix(vec3(0.98, 0.72, 0.25), color, smoothstep(0.035, 0.05, highway));
  return vec4(color, 1.0);
}`,
  },
  {
    day: 19,
    title: { en: "A pattern that gets interrupted", ja: "割りこまれる模様" },
    idea: {
      en: "Set up something calm and orderly. Every few seconds, throw the rule away and follow a new one.",
      ja: "まず、静かで整った模様を作ります。そして何秒かごとに、そのルールを捨てて別のルールに従わせます。",
    },
    lesson: "timeline",
    source: `
${HASH}

vec4 render(vec2 uv, vec2 p) {
  float beat = time + 1.3;
  float scene = floor(beat / 3.0);                       //ja: 3 秒で場面が変わる //en: a new scene every 3 seconds
  float order = step(0.45, fract(beat / 3.0));           //ja: 0 のあいだ、割りこむ //en: 0 while interrupted
  vec2 q = p * 5.0;
  vec2 id = floor(q);
  float calm = smoothstep(0.36, 0.33, length(fract(q) - 0.5));
  float row = floor(uv.y * 24.0);
  float jump = 2.0 * hash(vec2(row, scene + floor(beat * 8.0)));
  float shout = step(0.5, hash(vec2(floor((p.x + jump) * 6.0), row + scene)));
  vec3 quiet = mix(vec3(0.9, 0.92, 0.95), vec3(0.3, 0.42, 0.6), calm);
  vec3 loud = mix(vec3(0.05), vec3(1.0, 0.25, 0.35), shout);
  float window = step(0.5, hash(vec2(floor(uv.y * 6.0), scene + 3.0)));
  return vec4(mix(loud, quiet, max(order, window)), 1.0);
}`,
  },
  {
    day: 20,
    title: { en: "Characters out of bits", ja: "ビットでできた文字" },
    idea: {
      en: "Each character is a 3 by 5 bitmap packed into one number. Pick a denser one where the picture is brighter.",
      ja: "文字は 3 × 5 の点の並びで、数字 1 つに詰めてあります。明るいところほど、点の多い文字を選びます。",
    },
    lesson: "performance-and-size",
    source: `
//ja: 数字 n の i 番目のビット(0 か 1)
//en: bit number i of n, 0 or 1
float bit(float n, float i) {
  return mod(floor(n / floor(exp2(i) + 0.5)), 2.0);
}

vec4 render(vec2 uv, vec2 p) {
  vec2 q = p * vec2(20.0, 12.0);
  vec2 id = floor(q) + 0.5;
  vec2 c = id / vec2(20.0, 12.0);
  float light = 0.5 + 0.5 * sin(length(c) * 7.0 - time * 1.5) * cos(c.x * 2.0);
  float glyph = 0.0;                   //ja: 空白 //en: space
  if (light > 0.15) glyph = 2.0;       // .
  if (light > 0.35) glyph = 1040.0;    // :
  if (light > 0.5) glyph = 1488.0;     // +
  if (light > 0.65) glyph = 23213.0;   // X
  if (light > 0.85) glyph = 24445.0;   // #
  vec2 cell = floor(fract(q) * vec2(5.0, 7.0)) - 1.0;
  float inside = step(0.0, cell.x) * step(cell.x, 2.0) * step(0.0, cell.y) * step(cell.y, 4.0);
  float on = inside * bit(glyph, cell.x + 3.0 * cell.y);
  return vec4(mix(vec3(0.02, 0.06, 0.04), vec3(0.4, 1.0, 0.6), on * (0.4 + 0.6 * light)), 1.0);
}`,
  },
  {
    day: 21,
    title: { en: "Cut a solid with a plane", ja: "立体を平面で切る" },
    idea: {
      en: "Write a 3D distance function, but only ever look at one flat sheet of it. Move the sheet and the slice changes.",
      ja: "3D の距離関数を書いて、そのうちの平らな 1 枚だけを見ます。その 1 枚を動かすと、切り口が変わっていきます。",
    },
    lesson: "shapes-3d",
    source: `
//ja: ドーナツと球を合わせた立体
//en: a solid: a torus and a ball
float solid(vec3 q) {
  float torus = length(vec2(length(q.xz) - 0.75, q.y)) - 0.25;
  float ball = length(q) - 0.38;
  return min(torus, ball);
}

vec4 render(vec2 uv, vec2 p) {
  float tilt = 0.6 * sin(time * 0.4) + 0.3;      //ja: 切る面の傾き //en: tilt of the cutting plane
  vec3 q = vec3(p.x, p.y * cos(tilt), p.y * sin(tilt) + 0.2 * sin(time * 0.7));
  float d = solid(q);
  float lines = smoothstep(0.3, 0.42, abs(fract(d * 14.0) - 0.5));
  vec3 outside = mix(vec3(0.94, 0.94, 0.9), vec3(0.72, 0.78, 0.8), lines);
  vec3 inside = mix(vec3(0.95, 0.45, 0.3), vec3(0.75, 0.25, 0.2), lines);
  vec3 color = mix(inside, outside, smoothstep(0.0, 0.008, d));
  color *= smoothstep(0.004, 0.012, abs(d));
  return vec4(color, 1.0);
}`,
  },
  {
    day: 22,
    title: { en: "A formula to poke at", ja: "つついてみたい式" },
    idea: {
      en: "Fold, flip, shift, repeat. Four lines make a world nobody could sketch in advance. Change one number and try to guess first.",
      ja: "折って、裏返して、ずらして、くり返す。4 行だけで、前もって描けない世界になります。数字を 1 つ変える前に、どうなるか予想してみてください。",
    },
    lesson: "fractals",
    source: `
vec4 render(vec2 uv, vec2 p) {
  vec2 z = p * 1.1;
  float trap = 9.0;
  float glow = 0.0;
  for (int i = 0; i < 8; i++) {
    z = abs(z);                                       //ja: 折る //en: fold
    z = z / dot(z, z);                                //ja: 裏返す //en: turn inside out
    z -= vec2(0.8 + 0.04 * sin(time * 0.4), 0.4);     //ja: ずらす //en: shift
    trap = min(trap, length(z - vec2(0.3, 0.2)));
    glow += exp(-3.0 * abs(z.x));
  }
  vec3 color = 0.55 + 0.45 * cos(glow * 1.1 + vec3(0.2, 1.1, 2.2));
  color *= smoothstep(0.0, 0.35, trap);
  return vec4(color, 1.0);
}`,
  },
  {
    day: 23,
    title: { en: "A beat you can see", ja: "目で見るリズム" },
    idea: {
      en: "Draw a step sequencer: four rows, eight steps, one playhead. Put your live-coded track on next to it and match the tempo.",
      ja: "4 段・8 ステップのリズムの表と、動いていく再生位置を描きます。ライブコーディングの曲を横で流して、テンポを合わせてみてください。",
    },
    lesson: "timeline",
    source: `
${HASH}

vec4 render(vec2 uv, vec2 p) {
  float bpm = 120.0;                               //ja: 曲のテンポに合わせる //en: match your track
  float step1 = time * bpm / 60.0 * 2.0;
  vec2 q = vec2((p.x + 1.4) / 2.8 * 8.0, (p.y + 0.7) / 1.4 * 4.0);
  vec2 id = floor(q);
  vec2 f = abs(fract(q) - 0.5);
  float inside = step(0.0, id.x) * step(id.x, 7.0) * step(0.0, id.y) * step(id.y, 3.0);
  float hit = step(0.55, hash(id + 2.0));          //ja: 2.0 を変えると別のリズム //en: 2.0 picks the rhythm
  float age = mod(step1 - id.x, 8.0);              //ja: 鳴ってからの長さ //en: steps since it played
  float flash = hit * exp(-1.3 * age);
  vec3 tone = 0.55 + 0.45 * cos(id.y * 1.3 + vec3(0.0, 2.0, 4.0));
  float pad = smoothstep(0.42, 0.4, max(f.x, f.y)) * inside;
  vec3 color = mix(vec3(0.16, 0.17, 0.22), tone * 0.55, hit) + tone * flash;
  return vec4(mix(vec3(0.06, 0.06, 0.09), color, pad), 1.0);
}`,
  },
  {
    day: 24,
    title: { en: "Stripes that make a ball", ja: "しまだけで球に見せる" },
    idea: {
      en: "Op art needs no shading. Bend a checkerboard with a lens and flat black and white starts to bulge.",
      ja: "オプアートに影はいりません。市松模様をレンズのようにゆがめるだけで、平らな白と黒がふくらんで見えます。",
    },
    lesson: "domain-warping",
    source: `
vec4 render(vec2 uv, vec2 p) {
  vec2 c = vec2(0.35 * sin(time * 0.5), 0.2 * cos(time * 0.4));
  float d = length(p - c);
  float bulge = 1.0 - 0.75 * exp(-3.0 * d * d);   //ja: 0.75 はふくらみの強さ //en: 0.75 is the strength
  vec2 q = (p - c) * bulge * 7.0;
  vec2 s = sin(q * 3.1416);
  float check = s.x * s.y;
  float soft = fwidth(check);
  return vec4(vec3(smoothstep(-soft, soft, check)), 1.0);
}`,
  },
  {
    day: 25,
    title: { en: "Confetti on a dark carpet", ja: "暗いじゅうたんの紙ふぶき" },
    idea: {
      en: "Scatter bright arcs and bars on navy, one per tile, each turned at random. Four colors are enough; add a little fiber.",
      ja: "紺色の上に、明るい弧と棒を 1 マスに 1 つずつ、ばらばらの向きで置きます。色は 4 つで十分。毛足を少し足します。",
    },
    lesson: "transforms",
    source: `
${HASH}

vec3 thread(float n) {
  if (n < 0.25) return vec3(0.93, 0.35, 0.32);
  if (n < 0.5) return vec3(0.98, 0.75, 0.25);
  if (n < 0.75) return vec3(0.2, 0.68, 0.66);
  return vec3(0.6, 0.45, 0.8);
}

vec4 render(vec2 uv, vec2 p) {
  vec2 q = p * 4.0 + vec2(time * 0.2, 0.0);       //ja: 動く歩道の速さ //en: moving-walkway speed
  vec2 id = floor(q);
  vec2 f = fract(q) - 0.5;
  float a = 6.2832 * hash(id);
  f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f;
  float arc = max(abs(length(f) - 0.28) - 0.06, -f.y);
  float bar = max(abs(f.x) - 0.32, abs(f.y) - 0.06);
  float d = hash(id + 7.0) < 0.6 ? arc : bar;
  vec3 color = mix(thread(hash(id + 3.0)), vec3(0.09, 0.12, 0.25), smoothstep(0.0, 0.02, d));
  color *= 0.82 + 0.3 * hash(floor(q * 40.0));
  return vec4(color, 1.0);
}`,
  },
  {
    day: 26,
    title: { en: "Two clocks in one picture", ja: "1 枚の中の 2 つの時計" },
    idea: {
      en: "Give the big shape time * 0.1 and the small ones time * 3.0. Neither looks fast or slow until the other is there.",
      ja: "大きな形には time * 0.1、小さな形には time * 3.0 を渡します。もう片方があるから、速くも遅くも見えます。",
    },
    lesson: "time-and-motion",
    source: `
vec4 render(vec2 uv, vec2 p) {
  float slow = time * 0.1;                                 //ja: 遅い時計 //en: the slow clock
  float fast = time * 3.0;                                 //ja: 速い時計 //en: the fast clock
  vec2 moon = vec2(0.5 * sin(slow + 0.6), 0.12);
  float d = length(p - moon) - 0.55;
  vec3 color = mix(vec3(0.98, 0.84, 0.66), vec3(0.2, 0.18, 0.36), smoothstep(0.0, 0.01, d));
  color = mix(color, vec3(0.09, 0.09, 0.2), smoothstep(0.0, -0.01, p.y + 0.45 + 0.05 * sin(p.x * 3.0 + slow)));
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float x = mod(fast * (0.3 + 0.03 * k) + k * 0.77, 4.4) - 2.2;
    float y = 0.75 * sin(k * 2.3) + 0.06 * sin(fast * 2.0 + k);
    vec2 q = p - vec2(x, y);
    float bird = abs(q.y - 0.3 * abs(q.x) * (1.0 + 0.6 * sin(fast * 3.0 + k)));
    bird = max(bird - 0.008, abs(q.x) - 0.07);
    color = mix(color, vec3(0.95, 0.35, 0.3), smoothstep(0.008, 0.0, bird));
  }
  return vec4(color, 1.0);
}`,
  },
  {
    day: 27,
    title: { en: "A grid that gives up", ja: "あきらめるマス目" },
    idea: {
      en: "Start from a perfect grid on the left and add noise to the coordinates as you go right. The lines do not change; space does.",
      ja: "左は完璧なマス目で、右へ行くほど座標にノイズを足します。線はそのままで、空間のほうがゆがみます。",
    },
    lesson: "domain-warping",
    source: `
${NOISE}

vec4 render(vec2 uv, vec2 p) {
  float give = smoothstep(0.15, 1.0, uv.x);                       //ja: 右ほど 1 //en: 1 toward the right
  vec2 push = vec2(noise(p * 2.5 + time * 0.3), noise(p * 2.5 + 9.0 - time * 0.3)) - 0.5;
  vec2 q = (p + 0.9 * give * push) * 8.0;                         //ja: 0.9 はゆがみの強さ //en: 0.9 is the strength
  vec2 w = fwidth(q);
  vec2 g = abs(fract(q) - 0.5);
  vec2 line = smoothstep(0.5 - 1.8 * w, vec2(0.5) - 0.6 * w, g);
  float ink = max(line.x, line.y);
  return vec4(mix(vec3(0.1, 0.22, 0.42), vec3(0.92, 0.95, 1.0), ink), 1.0);
}`,
  },
  {
    day: 28,
    title: { en: "Lines in a current", ja: "流れの中の線" },
    idea: {
      en: "Draw plain horizontal lines, then lift each point by noise that drifts with time. The lines move; you never move them.",
      ja: "まっすぐな横線を引き、時間で流れるノイズで各点を持ち上げます。線そのものは動かしていないのに、動いて見えます。",
    },
    lesson: "value-noise",
    source: `
${NOISE}

vec4 render(vec2 uv, vec2 p) {
  float lift = noise(vec2(p.x * 1.5 - time * 0.4, p.y * 1.2 + time * 0.15));
  lift += 0.4 * noise(vec2(p.x * 4.0 - time * 0.8, p.y * 2.0));
  float y = (p.y + 0.55 * lift) * 16.0;            //ja: 16.0 は線の数 //en: 16.0 sets how many lines
  float line = abs(fract(y) - 0.5) / fwidth(y);
  float ink = smoothstep(2.4, 1.0, line);
  vec3 tone = mix(vec3(0.2, 0.75, 0.8), vec3(1.0, 0.5, 0.45), smoothstep(0.3, 1.0, lift));
  return vec4(vec3(0.04, 0.06, 0.12) + tone * ink, 1.0);
}`,
  },
  {
    day: 29,
    title: { en: "Small enough to read at a glance", ja: "ひと目で読める小ささ" },
    idea: {
      en: "Here the code sits next to the picture, so make both worth looking at. Delete a line. Does the picture survive?",
      ja: "ここではコードと絵が並んで見えるので、両方を見せるつもりで書きます。1 行消してみてください。絵は残りますか。",
    },
    lesson: "performance-and-size",
    source: `
vec4 render(vec2 uv, vec2 p) {
  vec3 c = p.xyx * 3.0;
  for (int i = 0; i < 6; i++)
    c += sin(c.yzx * 1.7 + time * 0.4) * 0.8; //ja: 1.7 か 0.8 を変える //en: change 1.7 or 0.8
  return vec4(0.55 + 0.45 * cos(c.x + vec3(0.0, 0.7, 1.4)), 1.0);
}`,
  },
  {
    day: 30,
    title: { en: "Each copy a little worse", ja: "写すたびに少しくずれる" },
    idea: {
      en: "Draw a frame, step inside it, and draw it again smaller, turned and faded. Eight copies are enough to lose the original.",
      ja: "枠を描き、その中に入って、小さく、傾けて、うすくしてまた描きます。8 回も写せば、もとの絵は分からなくなります。",
    },
    lesson: "transforms",
    source: `
vec4 render(vec2 uv, vec2 p) {
  vec3 color = vec3(0.95, 0.93, 0.88);
  vec2 q = p;
  float a = 0.12 + 0.05 * sin(time * 0.5);           //ja: 写すたびの傾き //en: how much each copy turns
  mat2 turn = mat2(cos(a), -sin(a), sin(a), cos(a));
  for (int i = 0; i < 9; i++) {
    float k = float(i) / 9.0;
    vec2 d = abs(q) - vec2(1.2, 0.8);
    float edge = max(d.x, d.y);
    float hill = q.y + 0.35 - 0.2 * sin(q.x * 3.0);
    float sun = length(q - vec2(0.75, 0.42)) - 0.18;
    vec3 page = hill < 0.0 ? vec3(0.12, 0.3, 0.42) : vec3(0.5, 0.75, 0.85);
    page = mix(page, vec3(1.0, 0.5, 0.25), smoothstep(0.012, 0.0, sun));
    page = mix(page, vec3(0.8, 0.76, 0.7), k);          //ja: 写すたびに色あせる //en: every copy fades
    page = mix(page, vec3(1.0), step(-0.05, edge));
    color = mix(color, page, smoothstep(0.012, 0.0, edge));
    q = turn * (q + vec2(0.12, 0.08)) * 1.3;            //ja: 1.3 は縮む割合 //en: 1.3 is how much it shrinks
    q += 0.06 * k * sin(q.yx * 6.0);                    //ja: ゆがみ //en: and warps
  }
  return vec4(color, 1.0);
}`,
  },
  {
    day: 31,
    title: { en: "The last sunset", ja: "最後の夕日" },
    idea: {
      en: "One huge sun, one horizon, and ground that cracks toward you. Slow everything down; it is the last day.",
      ja: "大きすぎる太陽と、地平線と、手前へ割れていく地面。最後の日なので、何もかもゆっくり動かします。",
    },
    lesson: "materials-and-atmosphere",
    source: `
${NOISE}

vec4 render(vec2 uv, vec2 p) {
  float horizon = -0.25;
  float low = 0.35 * sin(time * 0.05);                            //ja: 0.05 は沈む速さ //en: 0.05 is how fast it sets
  float sun = length(p - vec2(0.0, 0.1 - low)) - 0.6;
  float haze = noise(vec2(p.x * 1.5 + time * 0.05, p.y * 9.0));
  vec3 color = mix(vec3(0.95, 0.35, 0.15), vec3(0.12, 0.03, 0.12), smoothstep(-0.2, 1.0, p.y + 0.2 * haze));
  color = mix(vec3(1.0, 0.8, 0.45), color, smoothstep(-0.02, 0.02, sun + 0.015 * haze));
  color += vec3(0.6, 0.2, 0.05) * exp(-4.0 * max(sun, 0.0));
  if (p.y < horizon) {
    float depth = 0.35 / (horizon - p.y);                       //ja: 遠いほど大きい //en: larger with distance
    vec2 ground = vec2(p.x * depth, depth + time * 0.05) * 3.0;
    float crack = abs(noise(ground) - 0.5) + 0.5 * abs(noise(ground * 2.7) - 0.5);
    float glow = exp(-16.0 * crack);
    color = mix(vec3(0.07, 0.03, 0.05), vec3(1.0, 0.45, 0.1), glow / (1.0 + 0.15 * depth * depth));
    color += vec3(0.5, 0.18, 0.05) * exp(-14.0 * (horizon - p.y));
  }
  return vec4(color, 1.0);
}`,
  },
];
