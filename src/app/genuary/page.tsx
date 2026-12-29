import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { localizeGenuary } from "@/lib/genuary/localize";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { scanAllWorks, toPublicWork } from "@/lib/server/db";
import { pageMetadata } from "@/lib/site";
import { genuaryData } from "@/lib/structuredData";
import type { WorkSummary } from "@/lib/works";
import { queryWorks } from "@/lib/worksQuery";
import { GenuaryPage } from "./GenuaryPage";

// /genuary … Genuary 2027(1 月の 1 か月、毎日のお題でコードの作品を作る催し)の、31 日ぶんの出発点。
// #genuary2027 のタグが付いた投稿があれば、下に並べる(まだ無ければ見出しごと出さない)。

const TAG = "genuary2027";
const WORKS_SHOWN = 8;
const CARD = { url: "/thumbs/genuary-2027.jpg", width: 1200, height: 630 };

export async function generateMetadata(): Promise<Metadata> {
  const [locale, t] = await Promise.all([getLocale(), getDictionary()]);
  return pageMetadata({
    locale,
    path: "/genuary",
    title: t.genuary.metaTitle,
    description: t.genuary.description,
    image: { ...CARD, alt: t.genuary.metaTitle },
  });
}

export default async function Page() {
  const [locale, t, works] = await Promise.all([getLocale(), getDictionary(), readWorks()]);
  const days = localizeGenuary(locale);
  return (
    <>
      <JsonLd data={genuaryData(locale, t, days)} />
      <GenuaryPage days={days} works={works} />
    </>
  );
}

async function readWorks(): Promise<WorkSummary[]> {
  try {
    const tagged = (await scanAllWorks()).filter((work) => work.tags.includes(TAG));
    return queryWorks(tagged, { sort: "new", page: 1 }).items.slice(0, WORKS_SHOWN).map(toPublicWork);
  } catch (error) {
    // 表が読めなくても、出発点は出す
    console.error("genuary page", error);
    return [];
  }
}
