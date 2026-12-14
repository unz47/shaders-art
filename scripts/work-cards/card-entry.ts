// render.mjs がブラウザ(Playwright)に読み込ませる入口。書き出しメニューの PNG と同じ描き方(renderStill)で 1 コマを描く。
// 描く時刻は一覧のサムネイルと同じ(STILL_TIME)にして、カードと一覧で同じ絵になるようにする。
// Playwright にはバイト列を直接返せないので、base64 の文字列にして返す。
import { renderStillBlob } from "../../src/lib/renderStill";
import { STILL_TIME } from "../../src/lib/stillRenderer";

interface CardOptions {
  width: number;
  height: number;
  /** JPEG の画質(0〜1) */
  quality: number;
}

declare global {
  interface Window {
    renderWorkCard: (source: string, options: CardOptions) => Promise<string>;
  }
}

window.renderWorkCard = async (source, { width, height, quality }) => {
  const blob = await renderStillBlob(source, { width, height, time: STILL_TIME }, "image/jpeg", quality);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
};
