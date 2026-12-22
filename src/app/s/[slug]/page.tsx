import type { Metadata } from "next";
import { cache } from "react";
import { JsonLd } from "@/components/JsonLd";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { isPublicWork } from "@/lib/moderation";
import { scanAllWorks, toPublicWork } from "@/lib/server/db";
import { memoFor } from "@/lib/server/memo";
import { getWorkRow } from "@/lib/server/moderation";
import { workCardImage } from "@/lib/server/workCards";
import { pageMetadata } from "@/lib/site";
import { workData } from "@/lib/structuredData";
import { localizedDescription } from "@/lib/workDescription";
import { localizeLesson, type LessonLink } from "@/lib/learn/localize";
import { lessonsForTags } from "@/lib/learn/workLessons";
import type { Work, WorkSummary } from "@/lib/works";
import { relatedWorks } from "@/lib/worksQuery";
import { WorkDetail } from "./WorkDetail";

// SSR なので slug は全部リクエスト時に解決する(投稿された作品もそのまま開ける)。
// 公開の作品は、サーバーで読んで作品名・作者・説明・コードを HTML に入れる(検索エンジンや AI が
// JavaScript を動かさずに読めるように)。見ている人との関係(作者か・通報したか)と、非公開の作品(作者と運営にだけ
// 見える)は、これまでどおり WorkDetail がブラウザから /api/works/:slug で取る。

interface Params {
  params: Promise<{ slug: string }>;
}

/** 公開の作品だけを返す。メタデータとページで 2 回読まないよう、1 回のリクエストの中では覚えておく */
const getPublicWork = cache(async (slug: string): Promise<Work | null> => {
  try {
    const row = await getWorkRow(slug, { consistent: false });
    // 表の行は型の無い Record なので、一覧(lib/server/db の scanAllWorks)や /api/works/:slug と同じく Work として扱う
    return row && isPublicWork(row) ? (toPublicWork(row) as unknown as Work) : null;
  } catch (error) {
    // 表が読めなくても作品ページは出す(中身はブラウザが API から取る)
    console.error("work page", error);
    return null;
  }
});

// 検索結果と、X や Discord にリンクを貼ったときのカードに、作品名と作者を出す。
// カードの絵は、先に描いてある作品ならその作品の絵、無ければサイト共通の画像(lib/server/workCards)。
// 公開していない作品(作者の非公開・通報や運営による非公開)は名前を出さず、検索にも載せない
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const [work, locale, t] = await Promise.all([getPublicWork(slug), getLocale(), getDictionary()]);
  if (!work) return { robots: { index: false } };
  const title = oneLine(work.title, 100) || "Untitled";
  const author = oneLine(work.author, 60) || "Anonymous";
  const bytes = typeof work.bytes === "number" ? work.bytes : 0;
  // 説明は、そのページの言語のほうだけを出す(運営の作品は「日本語 / English」と並べて書いてある)
  const about = oneLine(localizedDescription(work.description, locale), 140);
  const byline = `${title} by ${author}`;
  return pageMetadata({
    locale,
    path: `/s/${slug}`,
    title: byline,
    description: about ? `${about} — ${t.meta.work(author, bytes)}` : t.meta.work(author, bytes),
    type: "article",
    image: workCardImage(work, byline) ?? undefined,
  });
}

// 作品ページはいちばん外から直接来られるページなので、開くたびに表の全体を読まないよう 60 秒だけ覚えておく。
// そのあいだに非公開になった作品は、並んでいても開けば「見つかりません」になる
const readWorks = memoFor(scanAllWorks, 60_000);

/** この作品の次に見てもらう、ほかの作品。読めなければ出さないだけで、作品ページはそのまま出す */
async function getRelatedWorks(work: Work): Promise<WorkSummary[]> {
  try {
    return relatedWorks(await readWorks(), work).map(toPublicWork);
  } catch (error) {
    console.error("related works", error);
    return [];
  }
}

function oneLine(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/[\r\n\u2028\u2029]+/g, " ").trim().slice(0, max) : "";
}

export default async function WorkPage({ params }: Params) {
  const { slug } = await params;
  const [work, locale] = await Promise.all([getPublicWork(slug), getLocale()]);
  // この作品の技法を学べる回。サーバーで HTML に入れて、検索エンジンや AI にも作品と講座のつながりが伝わるようにする
  const lessons: LessonLink[] = work
    ? lessonsForTags(work.tags).flatMap((lessonSlug) => {
        const lesson = localizeLesson(lessonSlug, locale);
        return lesson ? [{ slug: lesson.slug, number: lesson.number, title: lesson.title }] : [];
      })
    : [];
  const related = work ? await getRelatedWorks(work) : [];
  return (
    <>
      {work && <JsonLd data={workData(locale, work)} />}
      {/* 「ほかの作品」から次の作品ページへ移ったとき、前の作品の状態を残さないよう slug ごとに作り直す */}
      <WorkDetail key={slug} slug={slug} initial={work} lessons={lessons} related={related} />
    </>
  );
}
