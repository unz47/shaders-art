"use client";

import { useState } from "react";
import { buttonVariants } from "@frost-ui/react/atoms/button";
import { Slider } from "@frost-ui/react/atoms/slider";
import { LazyShaderPreview } from "@/components/LazyShaderPreview";
import Link from "@/components/Link";
import {
  formatTweak,
  TWEAK_INITIAL,
  TWEAK_LIVE_SOURCE,
  TWEAK_PARAMS,
  TWEAK_PIECES,
  tweakSource,
  tweakUniforms,
} from "@/lib/homeTweak";
import { useI18n, useLocalize } from "@/lib/i18n/client";
import { useEditorHref } from "@/lib/useEditorHref";
import { useReducedMotion } from "@/lib/useReducedMotion";

// トップの「数字を変えると、絵が変わる」。つまみを動かすと、横のコードの数字と絵が一緒に変わる。
// はじめて来た人が、登録も移動もせずに「コードが絵になる」を試せるように置く。続きは、いまの数字のまま /edit で書ける。
export function HomeTweak() {
  const { t } = useI18n();
  const localize = useLocalize();
  const reducedMotion = useReducedMotion();
  const [values, setValues] = useState(TWEAK_INITIAL);
  const editorHref = useEditorHref(tweakSource(values));

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-medium text-text-primary">{t.home.tweak.title}</h2>
        <p className="text-[13px] leading-5 text-text-muted">{t.home.tweak.note}</p>
      </div>
      <div className="grid overflow-hidden rounded-2xl border border-border-subtle bg-bg-base md:grid-cols-2">
        <LazyShaderPreview
          source={TWEAK_LIVE_SOURCE}
          params={tweakUniforms(values)}
          playing={!reducedMotion}
          className="aspect-[4/3] md:order-2 md:aspect-auto md:min-h-[26rem]"
        />
        <div className="flex min-w-0 flex-col gap-5 p-4 sm:p-6">
          <div className="flex flex-col gap-3">
            {TWEAK_PARAMS.map(({ key, min, max, step }) => (
              <div key={key} className="flex items-center gap-sp-md">
                <span className="w-20 shrink-0 text-sm text-text-secondary">{t.home.tweak.params[key]}</span>
                <Slider
                  value={values[key]}
                  min={min}
                  max={max}
                  step={step}
                  onValueChange={(value) => {
                    const next = Array.isArray(value) ? value[0] : value;
                    if (typeof next === "number") setValues((current) => ({ ...current, [key]: next }));
                  }}
                  aria-label={t.home.tweak.params[key]}
                  className="flex-1"
                />
                <span className="w-9 shrink-0 text-right font-mono text-xs tabular-nums text-text-primary">
                  {formatTweak(values[key])}
                </span>
              </div>
            ))}
          </div>
          <pre
            // 横に長い行は、キーボードでも送れるようにする
            tabIndex={0}
            aria-label={t.learn.playground.code}
            className="overflow-x-auto rounded-lg border border-border-subtle bg-bg-raised p-3 font-mono text-[11px] leading-5 sm:p-4 sm:text-xs text-text-secondary"
          >
            <code>
              {TWEAK_PIECES.map((piece, i) =>
                "key" in piece ? (
                  <span key={i} className="rounded-[4px] bg-accent-default/15 px-1 font-medium text-text-primary">
                    {formatTweak(values[piece.key])}
                  </span>
                ) : (
                  piece.text
                ),
              )}
            </code>
          </pre>
          <div className="mt-auto flex flex-wrap gap-sp-sm">
            <a href={localize(editorHref)} className={buttonVariants({ variant: "primary" })}>
              {t.home.tweak.openEditor}
            </a>
            <Link href="/learn/polar-coordinates" className={buttonVariants({ variant: "secondary" })}>
              {t.home.tweak.learn}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
