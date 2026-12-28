"use client";

import { ShaderThumbnail } from "@/components/ShaderThumbnail";
import { useI18n } from "@/lib/i18n/client";
import type { OutlineLesson } from "@/lib/learn/localize";

// 学習の 1 回のカードの中身(絵・何回目か・題名・一言)。目次(/learn)とトップで使う。
// リンクにするかは使う側で決める(本文の無い回はリンクにしない)。リンクには group を付けると題名の色が変わる
export function LessonCard({ lesson, finished = false }: { lesson: OutlineLesson; finished?: boolean }) {
  const { t } = useI18n();
  return (
    <>
      <div className="relative aspect-[16/10] overflow-hidden rounded-[10px] bg-bg-raised">
        {lesson.ready && lesson.cover && <ShaderThumbnail source={lesson.cover} thumbnail="" alt={lesson.title} />}
        {!lesson.ready && (
          <span className="absolute inset-0 grid place-items-center text-xs text-text-muted">{t.learn.comingSoon}</span>
        )}
        {finished && (
          <span className="absolute right-2 top-2 rounded-full bg-bg-base/90 px-2 py-0.5 text-xs font-medium text-text-primary backdrop-blur">
            ✓ {t.learn.done}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-xs tabular-nums text-text-muted">
          {t.learn.lessonNumber(lesson.number)} · {t.learn.minutes(lesson.minutes)}
        </p>
        <h3 className="text-[15px] font-medium text-text-primary transition-colors group-hover:text-accent-default">
          {lesson.title}
        </h3>
        <p className="text-sm leading-6 text-text-secondary">{lesson.summary}</p>
      </div>
    </>
  );
}
