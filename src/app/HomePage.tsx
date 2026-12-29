"use client";

import Link from "@/components/Link";
import { useEffect, useState } from "react";
import { buttonVariants } from "@frost-ui/react/atoms/button";
import { EmptyState, EmptyStateDescription, EmptyStateTitle } from "@frost-ui/react/molecules/empty-state";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { HomeTweak } from "@/components/HomeTweak";
import { LessonCard } from "@/components/learn/LessonCard";
import { TodaysPick } from "@/components/TodaysPick";
import { WORK_GRID, WorkCard } from "@/components/WorkCard";
import { WorkTile } from "@/components/WorkTile";
import { useFavorites } from "@/lib/useFavorites";
import { useI18n } from "@/lib/i18n/client";
import type { OutlineLesson } from "@/lib/learn/localize";
import { ApiError, getHome, type WorkSummary } from "@/lib/works";
import { HOME_LATEST_COUNT, worksHref, type HomeSelection } from "@/lib/worksQuery";

// 仕様: Figma「Home 一覧の見せ方」案 A+B ①(採用)。運営の「収蔵」はやめ、お気に入りに一本化した。
//   Genuary の時期(12/20〜1/31)だけ、/genuary への帯
//   1 段目: 今日の 1 点(横 3 列 × 縦 2 段・常に再生)と、その横に 2 つ
//   数字を変えると、絵が変わる: つまみで動かせるコード(components/HomeTweak)
//   Your favorites: ログイン中の人のお気に入り(1 つ以上あるときだけ)。「すべて見る」は /me/favorites
//   Popular: お気に入りの多い作品のモザイク(大小のタイル)。「すべて見る」は /works?sort=popular
//   New: 新しい順のカード 8 つ(1 段目に出した作品は除く)。「すべて見る」は /works?sort=new
//   Learn: 講座の回を 4 つ。「すべて見る」は /learn
// 作品が少ないうちは、モザイクを大小のない同じ大きさのタイルにする(大小の組み合わせは 6 つで組んである)。

/** モザイクの 6 つの大きさ(広い画面のとき)。1 つ目が縦 2 段、2 つ目が横 2 列、残りは 1 マス */
const MOSAIC_SPANS = ["lg:row-span-2", "lg:col-span-2", "", "", "", ""];
const UNIFORM_COLUMNS = ["", "lg:grid-cols-1", "lg:grid-cols-2", "lg:grid-cols-3", "lg:grid-cols-4"];
/** Your favorites に並べる数(1 段) */
const FAVORITES_ON_HOME = 4;

function SectionHeading({ title, note, href }: { title: string; note: string; href: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-baseline gap-2.5">
      <h2 className="text-base font-medium text-text-primary">{title}</h2>
      <span className="min-w-0 flex-1 truncate text-[13px] text-text-muted">{note}</span>
      <Link href={href} className="text-[13px] text-text-secondary transition-colors hover:text-text-primary">
        {t.common.seeAll}
      </Link>
    </div>
  );
}

function Mosaic({ works }: { works: WorkSummary[] }) {
  if (works.length >= MOSAIC_SPANS.length) {
    return (
      <div className="grid auto-rows-[180px] grid-cols-2 gap-4 lg:auto-rows-[260px] lg:grid-cols-4">
        {works.slice(0, MOSAIC_SPANS.length).map((work, i) => (
          <WorkTile key={work.slug} work={work} className={MOSAIC_SPANS[i]} />
        ))}
      </div>
    );
  }
  const shown = works.slice(0, 4);
  return (
    <div className={`grid auto-rows-[180px] grid-cols-2 gap-4 lg:auto-rows-[260px] ${UNIFORM_COLUMNS[shown.length]}`}>
      {shown.map((work) => (
        // 2 列のとき、数が奇数なら最後の 1 つを横いっぱいにして穴を作らない
        <WorkTile key={work.slug} work={work} className="max-lg:last:odd:col-span-2" />
      ))}
    </div>
  );
}

/** 今日の 1 点の横に置く 2 つ。お気に入りの多い作品から。足りなければ新しい作品で埋める */
function sideWorks(home: HomeSelection<WorkSummary>): WorkSummary[] {
  const used = new Set([home.pick?.slug]);
  const side: WorkSummary[] = [];
  for (const work of [...home.popular, ...home.latest]) {
    if (side.length === 2) break;
    if (used.has(work.slug)) continue;
    used.add(work.slug);
    side.push(work);
  }
  return side;
}

/**
 * initialHome … サーバー(app/page.tsx)で選んでおいた作品。検索エンジンや AI が JavaScript を動かさずに読めるように
 * HTML に入れる。サーバーで読めなかったときは null で、そのときだけブラウザから /api/home を取る
 */
export function HomePage({
  initialHome,
  lessons,
  genuary,
}: {
  initialHome: HomeSelection<WorkSummary> | null;
  lessons: OutlineLesson[];
  /** Genuary の時期か。その間だけ、/genuary への帯を出す */
  genuary: boolean;
}) {
  const [home, setHome] = useState<HomeSelection<WorkSummary> | null>(initialHome);
  const [error, setError] = useState<unknown>(null);
  const favorites = useFavorites();
  const { t } = useI18n();

  useEffect(() => {
    if (initialHome) return;
    getHome().then(setHome, (e: unknown) => setError(e));
  }, [initialHome]);

  const side = home ? sideWorks(home) : [];
  const sideSlugs = new Set(side.map((work) => work.slug));
  const mosaic = home?.popular.filter((work) => !sideSlugs.has(work.slug)) ?? [];
  const latest =
    home?.latest
      .filter((work) => work.slug !== home.pick?.slug && !sideSlugs.has(work.slug))
      .slice(0, HOME_LATEST_COUNT) ?? [];
  const myFavorites = favorites.status === "ready" ? favorites.items : [];

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      {/* スマホ幅は左右の余白を詰めて、作品を大きく見せる */}
      <main className="flex flex-1 flex-col gap-10 px-4 pt-6 sm:gap-14 sm:px-sp-xl sm:pt-8">
        {/* サイトの一言と、次に押すもの 2 つ。はじめて来た人が、何のサイトかと、どこから始めればよいかが分かるように。
            トップに着いた人の 3 分の 2 が 1 ページで帰っていた(2026-11-18〜12-06)ので、小さな 1 行の文字から見出しとボタンにした。
            作品が 1 画面目に入るよう、見出し・説明・ボタンの 3 段に抑える */}
        <section className="-mb-4 flex flex-col gap-sp-md sm:-mb-6">
          <div className="flex max-w-3xl flex-col gap-2">
            <h1 className="text-xl font-medium tracking-tight text-balance text-text-primary sm:text-2xl">{t.home.heading}</h1>
            <p className="text-sm leading-6 text-pretty text-text-secondary">{t.home.intro}</p>
          </div>
          <div className="flex flex-wrap gap-sp-sm">
            <Link href="/learn/first-shader" className={buttonVariants({ variant: "primary" })}>
              {t.home.startCourse}
            </Link>
            <Link href="/edit" className={buttonVariants({ variant: "secondary" })}>
              {t.home.openEditor}
            </Link>
          </div>
        </section>

        {genuary && (
          <Link
            href="/genuary"
            className="group -mb-4 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 rounded-xl border border-border-subtle bg-bg-raised px-4 py-3 transition-colors hover:border-accent-default sm:-mb-6"
          >
            <span className="text-sm font-medium text-text-primary">{t.genuary.banner}</span>
            <span className="text-sm text-text-secondary">
              {t.genuary.bannerText}{" "}
              <span aria-hidden="true" className="inline-block transition-transform group-hover:translate-x-0.5">
                →
              </span>
            </span>
          </Link>
        )}

        {home === null && error === null && (
          <div aria-hidden="true" className="h-[456px] animate-pulse rounded-2xl bg-bg-raised" />
        )}
        {error !== null && (
          <EmptyState>
            <EmptyStateTitle>{t.common.loadFailed}</EmptyStateTitle>
            {error instanceof ApiError && <EmptyStateDescription>{t.common.requestFailed(error.status)}</EmptyStateDescription>}
          </EmptyState>
        )}
        {home?.total === 0 && (
          <EmptyState>
            <EmptyStateTitle>{t.common.noWorksYet}</EmptyStateTitle>
          </EmptyState>
        )}

        {home?.pick && (
          <section aria-label={t.home.todaysPick} className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:grid-rows-[220px_220px]">
            <TodaysPick
              work={home.pick}
              className={`col-span-2 aspect-[4/3] sm:aspect-video lg:row-span-2 lg:aspect-auto ${
                side.length > 0 ? "lg:col-span-3" : "lg:col-span-4"
              }`}
            />
            {side.map((work) => (
              <WorkTile
                key={work.slug}
                work={work}
                className={`aspect-[16/10] lg:aspect-auto ${side.length === 1 ? "col-span-2 lg:col-span-1 lg:row-span-2" : ""}`}
              />
            ))}
          </section>
        )}

        <HomeTweak />

        {home && myFavorites.length > 0 && (
          <section className="flex flex-col gap-5">
            <SectionHeading title="Your favorites" note={t.home.yourFavorites(myFavorites.length)} href="/me/favorites" />
            <div className={`${WORK_GRID} lg:grid-cols-4`}>
              {myFavorites.slice(0, FAVORITES_ON_HOME).map((work) => (
                <WorkCard key={work.slug} work={work} />
              ))}
            </div>
          </section>
        )}

        {mosaic.length > 0 && (
          <section className="flex flex-col gap-5">
            <SectionHeading title="Popular" note={t.home.popular} href={worksHref({ sort: "popular" })} />
            <Mosaic works={mosaic} />
          </section>
        )}

        {home && latest.length > 0 && (
          <section className="flex flex-col gap-5">
            <SectionHeading title="New" note={t.home.latest(home.total)} href={worksHref({ sort: "new" })} />
            <div className={`${WORK_GRID} lg:grid-cols-4`}>
              {latest.map((work) => (
                <WorkCard key={work.slug} work={work} />
              ))}
            </div>
            {/* 見出しの横の「すべて見る」は、下までスクロールした人(特にスマホ)の目に入らないので、一覧の下にも置く */}
            {home.total > latest.length && (
              <Link
                href={worksHref({ sort: "new" })}
                className={`${buttonVariants({ variant: "secondary" })} self-center max-sm:w-full`}
              >
                {t.works.showAll}
              </Link>
            )}
          </section>
        )}

        <section className="flex flex-col gap-5">
          <SectionHeading title="Learn" note={t.home.course} href="/learn" />
          <div className={`${WORK_GRID} lg:grid-cols-4`}>
            {lessons.map((lesson) => (
              <Link key={lesson.slug} href={`/learn/${lesson.slug}`} className="group flex flex-col gap-3">
                <LessonCard lesson={lesson} />
              </Link>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
