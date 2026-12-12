"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Badge } from "@frost-ui/react/atoms/badge";
import { Button } from "@frost-ui/react/atoms/button";
import { buildFragmentShader, VERTEX_SHADER } from "@/lib/glsl";
import { useI18n } from "@/lib/i18n/client";

export function ShaderStage({ source, bytes }: { source: string; bytes: number }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [fps, setFps] = useState(0);
  const [error, setError] = useState(false);
  const { t } = useI18n();

  // rAF ループから最新の playing を読むための ref(state だと古い値を閉じ込めてしまうため)
  const playingRef = useRef(playing);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  const elapsedRef = useRef(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setError(false);
    elapsedRef.current = 0;
    setElapsed(0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    let errored = false;
    renderer.debug.onShaderError = (_gl, _program, _vs, fs) => {
      errored = true;
      setError(true);
      console.error(fs);
    };

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms = {
      time: { value: 0 },
      attention: { value: 0 },
      resolution: { value: new THREE.Vector2(1, 1) },
      mouse: { value: new THREE.Vector2(0, 0) },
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
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let raf = 0;
    let last = performance.now();
    let fpsAcc = 0;
    let fpsFrames = 0;
    let fpsLast = last;
    let badgeLast = last;

    function tick(now: number) {
      raf = requestAnimationFrame(tick);
      const dt = (now - last) / 1000;
      last = now;
      if (errored) return;

      if (playingRef.current) {
        elapsedRef.current += dt;
        uniforms.time.value = elapsedRef.current;
      }

      fpsAcc += dt;
      fpsFrames++;
      if (now - fpsLast > 500) {
        setFps(Math.round(fpsFrames / fpsAcc));
        fpsAcc = 0;
        fpsFrames = 0;
        fpsLast = now;
      }
      // 経過時間の表示は毎フレーム更新すると再描画が無駄に多いので間引く
      if (now - badgeLast > 100) {
        setElapsed(elapsedRef.current);
        badgeLast = now;
      }

      renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      material.dispose();
      quad.geometry.dispose();
      renderer.dispose();
      // WebGL のコンテキストは GC まで残り、ブラウザが同時に持てる数(16 ほど)を食う。dispose() だけでは
      // 手放されないので、すぐに手放す(手放さないと、一覧の静止画用に使い回している WebGL が先に捨てられる)
      renderer.forceContextLoss();
      container.removeChild(renderer.domElement);
    };
  }, [source]);

  const reset = () => {
    elapsedRef.current = 0;
    setElapsed(0);
  };

  return (
    <>
      <div
        ref={containerRef}
        // md 未満(スマホ)は縦に積んだページの中に置くので、親の高さに頼らず幅から高さを決める
        className="relative min-h-0 flex-1 overflow-hidden rounded-surface border border-border-subtle max-md:aspect-square max-md:flex-none [&>canvas]:h-full [&>canvas]:w-full"
      >
        {error && (
          <div className="absolute inset-0 grid place-items-center bg-bg-base/90 p-4 text-center text-sm text-text-muted">
            {t.preview.compileFailed}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setPlaying((p) => !p)}>
          {playing ? t.preview.pause : t.preview.play}
        </Button>
        <Button variant="ghost" size="sm" onClick={reset}>
          {t.preview.restart}
        </Button>
        <div className="flex-1" />
        <Badge>{bytes} bytes</Badge>
        <Badge>{fps} fps</Badge>
        <Badge>{elapsed.toFixed(1)} s</Badge>
      </div>
    </>
  );
}
