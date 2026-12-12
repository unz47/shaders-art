// render.mjs がブラウザ(Playwright)に読み込ませる入口。エディタの「GIF」書き出しと同じ renderGif を使う。
// Playwright にはバイト列を直接返せないので、base64 の文字列にして返す。
import { renderGif, type GifOptions } from "../../src/lib/renderGif";

declare global {
  interface Window {
    renderWorkGif: (source: string, options: Omit<GifOptions, "onProgress">) => Promise<string>;
  }
}

window.renderWorkGif = async (source, options) => {
  const blob = await renderGif(source, options);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
};
