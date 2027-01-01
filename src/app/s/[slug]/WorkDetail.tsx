"use client";

import Link from "@/components/Link";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Badge } from "@frost-ui/react/atoms/badge";
import { Button, buttonVariants } from "@frost-ui/react/atoms/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@frost-ui/react/organisms/menu";
import { useToast } from "@frost-ui/react/organisms/toast";
import { CodeBlock } from "@/components/CodeBlock";
import { FavoriteButton } from "@/components/FavoriteButton";
import { Header } from "@/components/Header";
import { ShaderStage } from "@/components/ShaderStage";
import { ShaderThumbnail } from "@/components/ShaderThumbnail";
import { HiddenNotice, ReportButton, WorkManageMenu } from "@/components/WorkModeration";
import { embedSnippet, stageUrlForSource, stageUrlForWork } from "@/lib/stageUrl";
import { localizedDescription } from "@/lib/workDescription";
import { useEditorHref } from "@/lib/useEditorHref";
import { useI18n, useLocalize } from "@/lib/i18n/client";
import { isPublicWork } from "@/lib/moderation";
import { isBeforeRelease } from "@/lib/releases";
import { findLicense, licenseUrl } from "@/lib/submission";
import { getWork, type WorkDetail as Work, type WorkSummary } from "@/lib/works";
import { worksHref } from "@/lib/worksQuery";
import type { LessonLink } from "@/lib/learn/localize";

// 仕様: Figma "Shader / Desktop 1440"(node 41:513)。/edit と同じ「左にコード・
// 右に描画」の構え。右側は ShaderStage(Three.js)で実際に GLSL を動かす。
// attention(ホバーで演出が変わる仕組み)は Home のカード側の仕様なので、
// このページでは扱わない(0 固定)。

type State = { status: "loading" } | { status: "missing" } | { status: "found"; work: Work };

/**
 * initial … サーバー(page.tsx)で読んでおいた公開の作品。最初からこれを描き、見ている人との関係(viewer)は
 * ブラウザで /api/works/:slug から取って足す。非公開の作品やサーバーで読めなかったときは null で、読み込み中から始める
 */
export function WorkDetail({
  slug,
  initial,
  lessons = [],
  related = [],
}: {
  slug: string;
  initial: Work | null;
  /** この作品の技法を学べる回(タグから引く。lib/learn/workLessons) */
  lessons?: LessonLink[];
  /** この作品の次に見てもらう、ほかの作品(lib/worksQuery の relatedWorks) */
  related?: WorkSummary[];
}) {
  const [state, setState] = useState<State>(initial ? { status: "found", work: initial } : { status: "loading" });
  const toast = useToast();
  const { locale, t } = useI18n();
  const localize = useLocalize();

  useEffect(() => {
    let cancelled = false;
    void getWork(slug).then((work) => {
      if (!cancelled) setState(work ? { status: "found", work } : { status: "missing" });
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // 配信背景・埋め込み用の URL。公開作品は slug の URL、非公開作品はほかの人が開けないので
  // コードを URL に入れる(圧縮が非同期なので、コピーのクリックより前に作っておく)
  const [stageUrl, setStageUrl] = useState<string | null>(null);
  useEffect(() => {
    if (state.status !== "found") return;
    const { work } = state;
    const origin = window.location.origin;
    let cancelled = false;
    const url =
      // 運営や通報で非公開になった作品も、ほかの人は slug の URL を開けない
      !isPublicWork(work)
        ? stageUrlForSource(origin, work.source)
        : Promise.resolve(stageUrlForWork(origin, work.slug));
    void url.then((value) => {
      if (!cancelled) setStageUrl(value);
    });
    return () => {
      cancelled = true;
    };
  }, [state]);

  // 「エディタで開く」の行き先。コードを # に入れて /edit に渡す(学習の「/edit で開く」と同じ)
  const editorHref = useEditorHref(state.status === "found" ? state.work.source : null);

  const copyText = useCallback(
    (text: string, title: string, description: string) => {
      void navigator.clipboard
        .writeText(text)
        .then(() => toast.add({ title, description }))
        .catch(() => toast.add({ title: t.work.copyFailed, priority: "high" }));
    },
    [toast, t],
  );

  if (state.status === "loading") {
    return (
      <div className="flex min-h-dvh flex-col">
        <Header />
        <div className="grid flex-1 place-items-center text-sm text-text-muted">{t.work.loading}</div>
      </div>
    );
  }

  if (state.status === "missing") {
    return (
      <div className="flex min-h-dvh flex-col">
        <Header />
        <div className="grid flex-1 place-items-center text-sm text-text-muted">{t.work.notFound}</div>
      </div>
    );
  }

  const { work } = state;

  // 投稿 API は ISO の日時、初期データは日付だけで入っているので、日付部分だけ見せる
  const published = work.createdAt.slice(0, 10);
  const license = findLicense(work.license);
  const licenseLabel = license ? t.license[license.id].label : work.license;
  const spec: [string, ReactNode][] = [
    [
      t.work.visibility,
      work.hiddenBy === "reports"
        ? t.moderation.admin.hiddenByReports
        : work.hiddenBy
          ? t.moderation.hiddenNotice
          : work.visibility === "private"
            ? t.common.private
            : isBeforeRelease(work.slug)
              ? t.common.scheduled
              : t.work.public,
    ],
    ["Size", `${work.bytes} B`],
    [
      "License",
      // 標準は利用規約の該当箇所へ、CC はクリエイティブ・コモンズの説明ページへ
      license ? (
        license.url.startsWith("/") ? (
          <Link href={license.url} className="underline underline-offset-2 hover:text-text-secondary">
            {licenseLabel}
          </Link>
        ) : (
          <a
            href={licenseUrl(license, locale)}
            target="_blank"
            rel="noopener"
            className="underline underline-offset-2 hover:text-text-secondary"
          >
            {licenseLabel}
          </a>
        )
      ) : (
        work.license
      ),
    ],
    ["Published", published],
  ];

  return (
    // md 以上は画面の高さに収めて「左にコード・右に描画」。md 未満(スマホ)は縦に積んでページごとスクロールし、
    // 「題名 → 作品 → 説明 → コード」の順に見せる(左の欄を display: contents にして、中身を order で並べ替える)。
    // 高さはスマホ幅の下のタブバー(--tabbar-h)の分を引く
    <div className="flex flex-col md:h-[calc(100dvh-var(--tabbar-h))] md:overflow-hidden">
      <Header />
      <div className="flex flex-1 flex-col md:flex-row md:overflow-hidden">
        {/* 左: コード */}
        <div className="flex min-w-0 flex-1 flex-col max-md:contents md:overflow-hidden">
          {/* md 以上は 1 行(題名 … ボタン)。スマホ幅は「題名と ♡」を作品の上に、ほかのボタンは説明の下(コードの上)に分ける */}
          <div className="flex items-center gap-3 border-b border-border-subtle px-6 py-3 max-md:contents">
            <div className="flex min-w-0 flex-1 items-center gap-3 max-md:order-1 max-md:px-4 max-md:pt-4">
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-sm font-medium text-text-primary max-md:text-lg">{work.title}</h1>
                <p className="text-xs tracking-wide text-text-secondary">
                  {work.author} · {published}
                </p>
              </div>
              <FavoriteButton work={work} variant="inline" />
            </div>
            <div className="flex items-center gap-3 max-md:order-3 max-md:flex-wrap max-md:gap-2 max-md:px-4 max-md:pb-4">
              <WorkManageMenu work={work} onChange={(next) => setState({ status: "found", work: next })} />
              <ReportButton
                work={work}
                onReported={() =>
                  setState({ status: "found", work: { ...work, viewer: work.viewer && { ...work.viewer, reported: true } } })
                }
              />
              <Menu>
                <MenuTrigger render={<Button variant="ghost" size="sm" disabled={!stageUrl} />}>{t.work.streamEmbed}</MenuTrigger>
                <MenuContent align="end">
                  <MenuItem
                    onClick={() =>
                      stageUrl &&
                      copyText(
                        stageUrl,
                        t.work.stageUrlCopied,
                        t.work.stageUrlHint,
                      )
                    }
                  >
                    {t.work.copyStageUrl}
                  </MenuItem>
                  <MenuItem
                    onClick={() =>
                      stageUrl &&
                      copyText(
                        embedSnippet(stageUrl, work.title),
                        t.work.embedCopied,
                        t.work.embedHint,
                      )
                    }
                  >
                    {t.work.copyEmbed}
                  </MenuItem>
                </MenuContent>
              </Menu>
              <Button
                variant="ghost"
                size="sm"
                className="max-md:-order-1"
                // コードはそのまま読めるのでコピーも止めないが、サイトの外での使い方はライセンスに従ってもらう
                onClick={() =>
                  copyText(
                    work.source,
                    t.work.copied,
                    license ? t.work.copiedUnder(licenseLabel, t.license[license.id].reuse) : t.work.codeCopied,
                  )
                }
              >
                {t.work.copyCode}
              </Button>
              {/* # 以降は /edit が開いたときに読むので、クライアント側の遷移ではなく普通のリンクで開く */}
              {/* スマホ幅では、いちばん押してほしいボタンなので先頭に出す(その次がコードのコピー) */}
              <a
                href={localize(editorHref)}
                className={`${buttonVariants({ variant: "primary", size: "sm" })} max-md:-order-2`}
              >
                {t.work.openInEditor}
              </a>
            </div>
          </div>
          <div className="max-md:order-1">
            <HiddenNotice work={work} />
          </div>
          <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-2 font-mono text-[11px] text-text-muted max-md:order-4 max-md:border-t md:px-6">
            <span className="flex-1">main.glsl</span>
            <span>vec4 render(vec2 uv, vec2 p)</span>
          </div>
          <MobileCollapsibleCode source={work.source} />
        </div>

        {/* 右: ステージ(実際に GLSL を描画) */}
        <div className="flex w-full flex-col gap-4 p-4 max-md:order-2 max-md:pt-3 md:max-w-[45%] md:overflow-auto md:border-l md:border-border-subtle">
          <ShaderStage source={work.source} bytes={work.bytes} />

          <div className="flex flex-col gap-2">
            <p className="text-sm text-text-secondary">{localizedDescription(work.description, locale)}</p>
            <div className="flex flex-wrap gap-2">
              {/* 先読みしない。タグのリンク先は ?q= だけが違う同じページなので、まとめて先読みすると、
                  開いたときに別のタグの題名がタブに出る(作品ページから検索したときも) */}
              {work.tags.map((tag) => (
                <Link key={tag} href={worksHref({ sort: "new", q: `#${tag}` })} prefetch={false} className="hover:opacity-80">
                  <Badge>#{tag}</Badge>
                </Link>
              ))}
            </div>
            {related.length > 0 && (
              <nav aria-labelledby="more-works" className="mt-2 flex flex-col gap-2 border-t border-border-subtle pt-3">
                <h2 id="more-works" className="text-xs tracking-wide text-text-muted">
                  {t.work.moreWorks}
                </h2>
                <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {related.map((other) => (
                    <li key={other.slug}>
                      <Link href={`/s/${other.slug}/`} className="group flex flex-col gap-1.5">
                        <div className="relative aspect-[16/10] overflow-hidden rounded-[10px]">
                          <ShaderThumbnail source={other.source} thumbnail={other.thumbnail} alt="" />
                        </div>
                        <span className="truncate text-xs text-text-primary transition-colors group-hover:text-accent-default">
                          {other.title}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            {lessons.length > 0 && (
              <nav aria-labelledby="work-lessons" className="mt-2 flex flex-col gap-1 border-t border-border-subtle pt-3">
                <h2 id="work-lessons" className="text-xs tracking-wide text-text-muted">
                  {t.work.learnTechniques}
                </h2>
                <ul className="flex flex-col gap-1 text-sm">
                  {lessons.map((lesson) => (
                    <li key={lesson.slug}>
                      <Link href={`/learn/${lesson.slug}`} className="text-text-primary underline-offset-2 hover:underline">
                        {lesson.number}. {lesson.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            <dl className="flex flex-col text-xs">
              {spec.map(([k, v]) => (
                <div key={k} className="flex items-baseline gap-3 border-t border-border-subtle py-2">
                  <dt className="flex-1 tracking-wide text-text-muted">{k}</dt>
                  <dd className="font-mono text-text-primary">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}

/** スマホ幅で最初に見せるコードの行数。これより数行長いだけなら畳まない */
const COLLAPSED_LINES = 16;

/**
 * スマホ幅では、コードは最初の 16 行だけ見せて「コードをすべて表示」で開く。作品を見に来た人が、
 * 長いコードを延々とスクロールしなくて済むように。md 以上は今までどおり全部を欄の中でスクロールして読む
 */
function MobileCollapsibleCode({ source }: { source: string }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const lines = source.split("\n").length;
  const collapsed = !expanded && lines > COLLAPSED_LINES + 4;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col max-md:order-4">
      {/* 畳んでいるときは、外側の箱で切る(CodeBlock の中でスクロールさせると、ページのスクロールと取り合う)。
          高さは 16 行(22px ずつ)と上下の余白 */}
      <div className={`flex min-h-0 flex-1 flex-col ${collapsed ? "max-md:block max-md:max-h-96 max-md:overflow-hidden" : ""}`}>
        <CodeBlock source={source} />
      </div>
      {collapsed && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center bg-linear-to-b from-transparent to-bg-base pb-4 pt-16 md:hidden">
          <Button variant="secondary" size="sm" onClick={() => setExpanded(true)}>
            {t.work.showAllCode(lines)}
          </Button>
        </div>
      )}
    </div>
  );
}
