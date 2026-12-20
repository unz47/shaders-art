import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { scanAllWorks, toPublicWork } from "@/lib/server/db";
import { pageMetadata } from "@/lib/site";
import { worksData } from "@/lib/structuredData";
import type { WorkSummary } from "@/lib/works";
import { parsePage, parseQuery, parseSort, queryWorks, type WorksPage as Page } from "@/lib/worksQuery";
import { WorksBrowser } from "./WorksBrowser";

// /works … すべての作品と、作品の検索結果。並び替え(?sort=)・ページ(?page=)・検索語(?q=)は URL で持つ。
// Home の「すべて見る」(New → sort=new、Popular → sort=popular)と、ヘッダーの検索欄から来る。
// 一覧はサーバーで読んで HTML に入れる(/api/works と同じ lib/worksQuery)。読めなかったときだけブラウザが /api/works から取る。
// 並び替えとページ違いは同じページなので、正規の URL は /works にする。検索結果は検索エンジンに載せない。
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export async function generateMetadata({ searchParams }: PageProps<"/works">): Promise<Metadata> {
  const [params, locale, t] = await Promise.all([searchParams, getLocale(), getDictionary()]);
  const q = parseQuery(first(params.q));
  return {
    ...pageMetadata({ locale, path: "/works", title: q ? t.works.searchTitle(q) : t.works.title, description: t.meta.works }),
    ...(q ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function WorksPage({ searchParams }: PageProps<"/works">) {
  const params = await searchParams;
  const sort = parseSort(first(params.sort));
  const page = parsePage(first(params.page));
  const q = parseQuery(first(params.q));
  const [initial, locale, t] = await Promise.all([readWorks({ sort, page, q }), getLocale(), getDictionary()]);
  return (
    <>
      {/* 構造化データは、正規の URL(/works)と同じ中身のとき(新しい順の 1 ページ目)だけ付ける。
          並び替えや 2 ページ目以降は正規の URL が /works のままなので、付けると同じ URL の中身が揺れて見える。
          検索結果は検索エンジンに載せないので付けない */}
      {!q && sort === "new" && page === 1 && initial && initial.items.length > 0 && (
        <JsonLd data={worksData(locale, t, initial.items)} />
      )}
      <WorksBrowser sort={sort} page={page} q={q} initial={initial} />
    </>
  );
}

async function readWorks(query: Parameters<typeof queryWorks>[1]): Promise<Page<WorkSummary> | null> {
  try {
    const result = queryWorks(await scanAllWorks(), query);
    return { ...result, items: result.items.map(toPublicWork) };
  } catch (error) {
    console.error("works page", error);
    return null;
  }
}
