"use client";

import { buttonVariants } from "@frost-ui/react/atoms/button";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { LazyShaderPreview } from "@/components/LazyShaderPreview";
import Link from "@/components/Link";
import { ShaderThumbnail } from "@/components/ShaderThumbnail";
import { WORK_GRID, WorkCard } from "@/components/WorkCard";
import type { LocalizedGenuaryDay } from "@/lib/genuary/localize";
import { genuaryDay, genuaryThemeUrl } from "@/lib/genuary/season";
import { useI18n, useLocalize } from "@/lib/i18n/client";
import { useEditorHref } from "@/lib/useEditorHref";
import { useNow } from "@/lib/useNow";
import { useReducedMotion } from "@/lib/useReducedMotion";
import type { WorkSummary } from "@/lib/works";

const TEXT_LINK = "underline decoration-border-subtle underline-offset-4 transition-colors hover:text-text-primary hover:decoration-current";

// /genuary の中身。上に今日の出発点(期間の外なら 1 日目)を動く絵とコードで大きく出し、その下に 31 日ぶんのカード。
// カードの絵は一覧のサムネと同じく、画面に入ったら 1 コマだけ描き、マウスを乗せると動く。
export function GenuaryPage({ days, works }: { days: LocalizedGenuaryDay[]; works: WorkSummary[] }) {
  const { t } = useI18n();
  // 日付は見ている人の時計で決めるので、サーバーで描くときは 1 日目にしておく
  const now = useNow();
  const today = now === null ? null : genuaryDay(now);
  const featured = days[(today ?? 1) - 1];

  return (
    <div className="flex min-h-dvh flex-col">
      <Header showSearch={false} />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-14 px-4 pt-8 sm:px-sp-xl sm:pt-10">
        <section className="flex max-w-3xl flex-col gap-4">
          <p className="text-xs font-medium tracking-wide text-accent-default">{t.genuary.eyebrow}</p>
          <h1 className="text-3xl font-medium tracking-tight text-balance text-text-primary sm:text-5xl">{t.genuary.title}</h1>
          <p className="max-w-[42rem] text-base leading-8 text-pretty text-text-secondary">{t.genuary.intro}</p>
          <p className="text-[13px] leading-6 text-text-muted">
            {t.genuary.unofficial}{" "}
            <a href="https://genuary.art/themes" target="_blank" rel="noopener" className={TEXT_LINK}>
              {t.genuary.officialThemes}
            </a>
          </p>
        </section>

        {featured && <Featured day={featured} isToday={today !== null} />}

        <section className="flex flex-col gap-6">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-xl font-medium text-text-primary">{t.genuary.allDays}</h2>
            <span className="text-[13px] text-text-muted max-sm:hidden">{t.genuary.allDaysNote}</span>
          </div>
          <ol className="grid grid-cols-1 gap-x-sp-lg gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {days.map((day) => (
              // 見出し(sticky)に隠れないよう、#day-4 で飛んできたときの余白を取る
              <li key={day.day} id={`day-${day.day}`} className="flex scroll-mt-20 flex-col gap-3">
                <DayCard day={day} isToday={day.day === today} />
              </li>
            ))}
          </ol>
        </section>

        <section className="flex max-w-3xl flex-col gap-4 border-t border-border-subtle pt-8">
          <h2 className="text-xl font-medium text-text-primary">{t.genuary.howTitle}</h2>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-[15px] leading-7 text-text-secondary marker:text-text-muted">
            {t.genuary.how.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>

        {works.length > 0 && (
          <section className="flex flex-col gap-5">
            <h2 className="text-xl font-medium text-text-primary">{t.genuary.works}</h2>
            <div className={`${WORK_GRID} lg:grid-cols-4`}>
              {works.map((work) => (
                <WorkCard key={work.slug} work={work} />
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}

function DayMeta({ day }: { day: LocalizedGenuaryDay }) {
  const { t } = useI18n();
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-6 text-text-muted">
      <Link href={`/learn/${day.lesson.slug}`} className={TEXT_LINK}>
        {t.genuary.lesson(day.lesson.number, day.lesson.title)}
      </Link>
      <a
        href={genuaryThemeUrl(day.day)}
        target="_blank"
        rel="noopener"
        aria-label={t.genuary.themeFor(day.day)}
        className={TEXT_LINK}
      >
        {t.genuary.theme}
      </a>
    </p>
  );
}

function Featured({ day, isToday }: { day: LocalizedGenuaryDay; isToday: boolean }) {
  const { t } = useI18n();
  const localize = useLocalize();
  const reducedMotion = useReducedMotion();
  const href = useEditorHref(day.source);
  return (
    <section className="grid overflow-hidden rounded-2xl border border-border-subtle bg-bg-base lg:grid-cols-2">
      <LazyShaderPreview
        source={day.source}
        playing={!reducedMotion}
        className="aspect-[4/3] lg:aspect-auto lg:min-h-[30rem]"
      />
      <div className="flex min-w-0 flex-col gap-4 p-4 sm:p-6">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium tabular-nums text-accent-default">
            {isToday ? t.genuary.today(day.day) : t.genuary.day(day.day)}
          </p>
          <h2 className="text-2xl font-medium text-balance text-text-primary">{day.title}</h2>
          <p className="text-[15px] leading-7 text-pretty text-text-secondary">{day.idea}</p>
        </div>
        <pre
          // 横に長い行は、キーボードでも送れるようにする
          tabIndex={0}
          aria-label={t.learn.playground.code}
          className="max-h-80 overflow-auto rounded-lg border border-border-subtle bg-bg-raised p-3 font-mono text-[11px] leading-5 text-text-secondary sm:p-4 sm:text-xs"
        >
          <code>{day.source}</code>
        </pre>
        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3">
          <a href={localize(href)} className={buttonVariants({ variant: "primary" })}>
            {t.genuary.openEditor}
          </a>
          <DayMeta day={day} />
        </div>
      </div>
    </section>
  );
}

function DayCard({ day, isToday }: { day: LocalizedGenuaryDay; isToday: boolean }) {
  const { t } = useI18n();
  const localize = useLocalize();
  const href = localize(useEditorHref(day.source));
  return (
    <>
      {/* 絵と題名はどちらもエディタへのリンク。読み上げが重ならないよう、絵のほうは飛ばす */}
      <a
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        className={`relative block aspect-[16/10] overflow-hidden rounded-[10px] bg-bg-raised ${
          isToday ? "outline-2 outline-offset-2 outline-accent-default" : ""
        }`}
      >
        <ShaderThumbnail source={day.source} thumbnail="" alt="" />
      </a>
      <div className="flex flex-col gap-1.5">
        <p className={`text-xs tabular-nums ${isToday ? "font-medium text-accent-default" : "text-text-muted"}`}>
          {isToday ? t.genuary.today(day.day) : t.genuary.day(day.day)}
        </p>
        <h3 className="text-[17px] font-medium text-text-primary">{day.title}</h3>
        <p className="text-sm leading-6 text-pretty text-text-secondary">{day.idea}</p>
      </div>
      <div className="mt-auto flex flex-col items-start gap-2 pt-1">
        <a
          href={href}
          aria-label={t.genuary.openEditorFor(day.day)}
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          {t.genuary.openEditor}
        </a>
        <DayMeta day={day} />
      </div>
    </>
  );
}
