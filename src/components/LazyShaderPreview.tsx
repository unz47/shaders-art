"use client";

import { useEffect, useRef, useState } from "react";
import { ShaderEditorPreview } from "@/components/ShaderEditorPreview";
import { useI18n } from "@/lib/i18n/client";

const noop = () => {};

/**
 * 画面の近くにあるときだけ描くプレビュー。離れたら WebGL ごと捨てる(ブラウザが同時に持てる WebGL の数には
 * 上限があり、画面の外で描き続けると電池も使う)。学習の各回と、トップの「数字を変えると、絵が変わる」で使う
 */
export function LazyShaderPreview({
  source,
  playing = true,
  resetToken = 0,
  attention = 0,
  params,
  className = "aspect-[4/3]",
}: {
  source: string;
  playing?: boolean;
  resetToken?: number;
  attention?: number;
  params?: Record<string, number>;
  /** 縦横の比や高さ */
  className?: string;
}) {
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver((entries) => setNear(entries.some((entry) => entry.isIntersecting)), {
      rootMargin: "300px 0px",
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={rootRef} className={`relative w-full overflow-hidden bg-neutral-950 ${className}`}>
      {near ? (
        <ShaderEditorPreview
          source={source}
          playing={playing}
          attention={attention}
          resetToken={resetToken}
          onStats={noop}
          params={params}
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center font-mono text-[11px] tracking-wide text-neutral-500">
          {t.learn.playground.offscreen}
        </div>
      )}
    </div>
  );
}
