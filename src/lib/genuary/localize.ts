import type { Locale } from "../i18n/locale";
import { findLesson } from "../learn/course";
import type { LessonLink } from "../learn/localize";
import { localizeSource } from "../learn/source";
import { GENUARY_DAYS } from "./days";

// 31 日ぶんの出発点を、見る人の言語だけの形にする(サーバーで呼んで、結果だけをブラウザに渡す)

export interface LocalizedGenuaryDay {
  day: number;
  title: string;
  idea: string;
  lesson: LessonLink;
  source: string;
}

export function localizeGenuary(locale: Locale): LocalizedGenuaryDay[] {
  return GENUARY_DAYS.map(({ day, title, idea, lesson, source }) => {
    const found = findLesson(lesson);
    if (!found) throw new Error(`genuary day ${day}: unknown lesson ${lesson}`);
    return {
      day,
      title: title[locale],
      idea: idea[locale],
      lesson: { slug: lesson, number: found.number, title: found.lesson.title[locale] },
      source: localizeSource(source, locale),
    };
  });
}
