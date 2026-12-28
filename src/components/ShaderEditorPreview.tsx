"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { FRAME_TIME_SAMPLE_INTERVAL_MS, measureGpuFrame, pushFrameTimeSample } from "@/lib/frameTime";
import { buildFragmentShader, formatShaderLog, VERTEX_SHADER } from "@/lib/glsl";
import { useI18n } from "@/lib/i18n/client";

export interface ShaderEditorStats {
  fps: number;
  elapsed: number;
  frameTimeMs: number;
  error: string | null;
}

// /edit のライブプレビュー。ShaderStage/ShaderThumbnailと同じ土台(Three.js +
// src/lib/glsl.ts)だが、ここでは:
//   - attentionはホバーではなく外部(スライダー)から直接与えられる
//   - 実測フレーム時間・実際のGLSLコンパイルエラーメッセージを親に報告する
//     (Pre-publish checksパネルに使うため)
export function ShaderEditorPreview({
  source,
  playing,
  attention,
  resetToken,
  onStats,
  speed = 1,
  measureFrameTime = false,
  params,
}: {
  source: string;
  playing: boolean;
  attention: number;
  resetToken: number;
  onStats: (stats: ShaderEditorStats) => void;
  /** 再生速度の倍率(配信背景の /stage で ?speed= から渡す) */
  speed?: number;
  /**
   * Frame time を GPU の描き終わりまで含めて測るか(/edit の Pre-publish checks だけが使う)。
   * 測るコマは CPU が GPU を待つので、使わない画面(/stage、トップ、学習のページ)では測らない
   */
  measureFrameTime?: boolean;
  /**
   * source の中で宣言した float の uniform に渡す値(名前 → 値)。値だけが変わったときは、コンパイルし直さずに
   * 次のコマから使う。名前の組は source と一緒にしか変えない
   */
  params?: Record<string, number>;
}) {
  const { t } = useI18n();
  // ログが空のときの文言。描画のエフェクトは source が変わったときだけやり直すので、言語は ref で渡す
  const compileFailedRef = useRef(t.preview.compileFailed);
  useEffect(() => {
    compileFailedRef.current = t.preview.compileFailed;
  }, [t]);
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  const playingRef = useRef(playing);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  const attentionRef = useRef(attention);
  useEffect(() => {
    attentionRef.current = attention;
  }, [attention]);

  const speedRef = useRef(speed);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  const paramsRef = useRef(params);
  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  const onStatsRef = useRef(onStats);
  useEffect(() => {
    onStatsRef.current = onStats;
  }, [onStats]);

  const elapsedRef = useRef(0);
  useEffect(() => {
    elapsedRef.current = 0;
  }, [resetToken]);

  // p と同じ座標系(中心原点・アスペクト補正済み)でのカーソル位置。
  // sourceが変わって描画をやり直しても、カーソル位置はリセットしない
  const mouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setError(null);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    let errored = false;
    let errorMessage: string | null = null;
    // 一度でも描いたか(最初に描くコマはコンパイルを含むので、Frame time はその次から測る)
    let compiled = false;
    // 実際のGLSLコンパイラのエラーログを使う。行番号は、前に足した行(uniform の宣言など)を除いた
    // 作品のコードの中での行番号に直す(コード欄の行番号と合うように)
    renderer.debug.onShaderError = (gl, _program, glVertexShader, glFragmentShader) => {
      errored = true;
      const fragmentLog = gl.getShaderInfoLog(glFragmentShader);
      const log = fragmentLog
        ? formatShaderLog(fragmentLog, gl.getShaderSource(glFragmentShader))
        : gl.getShaderInfoLog(glVertexShader) || "";
      errorMessage = log.trim() || compileFailedRef.current;
      console.error(log);
    };

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const paramUniforms = Object.fromEntries(
      Object.entries(paramsRef.current ?? {}).map(([name, value]) => [name, { value }]),
    );
    const uniforms = {
      ...paramUniforms,
      time: { value: 0 },
      attention: { value: attentionRef.current },
      resolution: { value: new THREE.Vector2(1, 1) },
      mouse: { value: new THREE.Vector2(mouseRef.current.x, mouseRef.current.y) },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: buildFragmentShader(source),
      uniforms,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    scene.add(quad);

    function resize() {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      uniforms.resolution.value.set(w, h);
      // サイズを変えると canvas の中身が消える。次のフレームを待つと消えた状態が一瞬見えて
      // 点滅するので(Pre-publish checks の開閉アニメーション中など)、その場で描き直す
      if (!errored) {
        renderer.render(scene, camera);
        compiled = true;
      }
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    function handlePointerMove(e: PointerEvent) {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const u = (e.clientX - rect.left) / rect.width;
      // DOMのY(下向き)とGLSLのuv.y(上向き、Three.jsのPlaneGeometry既定)は逆なので反転する
      const v = 1 - (e.clientY - rect.top) / rect.height;
      let mx = (u - 0.5) * 2;
      const my = (v - 0.5) * 2;
      mx *= rect.width / rect.height;
      mouseRef.current.x = mx;
      mouseRef.current.y = my;
    }
    container.addEventListener("pointermove", handlePointerMove);

    let raf = 0;
    let last = performance.now();
    let fpsAcc = 0;
    let fpsFrames = 0;
    let fpsLast = last;
    let statsLast = last;
    let fps = 0;

    let lastFrameTimeMs = 0;
    // 描けるようになったらすぐ測る(0 のままだと、測る前に Frame time のチェックが通って見える)。
    // 最初に描くコマ(resize() か tick)はコンパイルを含むので測らず、その次から測る
    let frameTimeLast = -Infinity;
    const frameTimeSamples: number[] = [];

    function tick(now: number) {
      raf = requestAnimationFrame(tick);
      const dt = (now - last) / 1000;
      last = now;

      // errored の判定は render() を呼んだ結果(onShaderErrorが同期的に発火する)
      // なので、チェックをrender()より前に置くと「エラーが起きた直後のtick」で
      // 古い(エラー無し)状態を報告してしまう。render()を試したあとにまとめて
      // 報告することで、エラーが発生したtickでも正しい状態が伝わるようにする。
      if (!errored) {
        if (playingRef.current) {
          elapsedRef.current += dt * speedRef.current;
        }
        uniforms.time.value = elapsedRef.current;
        uniforms.attention.value = attentionRef.current;
        for (const [name, uniform] of Object.entries(paramUniforms)) {
          uniform.value = paramsRef.current?.[name] ?? uniform.value;
        }
        uniforms.mouse.value.set(mouseRef.current.x, mouseRef.current.y);

        fpsAcc += dt;
        fpsFrames++;
        if (now - fpsLast > 500) {
          fps = Math.round(fpsFrames / fpsAcc);
          fpsAcc = 0;
          fpsFrames = 0;
          fpsLast = now;
        }

        // Frame time は GPU の描き終わりまで含めて測る(lib/frameTime)。待つコマは CPU が止まるので、
        // 間を空けて 1 コマだけ測り、ほかのコマはふつうに描く
        if (measureFrameTime && compiled && now - frameTimeLast > FRAME_TIME_SAMPLE_INTERVAL_MS) {
          frameTimeLast = now;
          const ms = measureGpuFrame(renderer.getContext(), () => renderer.render(scene, camera));
          lastFrameTimeMs = pushFrameTimeSample(frameTimeSamples, ms);
        } else {
          renderer.render(scene, camera);
          compiled = true;
        }
      }

      if (now - statsLast > 100) {
        onStatsRef.current({
          fps: errored ? 0 : fps,
          elapsed: elapsedRef.current,
          frameTimeMs: errored ? 0 : lastFrameTimeMs,
          error: errorMessage,
        });
        setError(errorMessage);
        statsLast = now;
      }
    }
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      container.removeEventListener("pointermove", handlePointerMove);
      material.dispose();
      quad.geometry.dispose();
      renderer.dispose();
      // WebGL のコンテキストは GC まで残り、ブラウザが同時に持てる数(16 ほど)を食う。コードを変えるたびに
      // 作り直す /edit や、プレビューが 10 個ほど並ぶ学習のページで上限に当たらないよう、すぐに手放す
      renderer.forceContextLoss();
      container.removeChild(renderer.domElement);
    };
  }, [source, measureFrameTime]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full [&>canvas]:h-full [&>canvas]:w-full" />
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-bg-base p-6 text-center">
          <p className="text-sm font-medium text-danger-solid">{t.preview.compileError}</p>
          <p className="max-w-full whitespace-pre-wrap font-mono text-xs text-text-primary">{error}</p>
        </div>
      )}
    </div>
  );
}
