import type { ReportedWork, ReportReason } from "@/lib/moderation";
import type { MockWork } from "@/mocks/works/data";
import type { SubmissionInput } from "@/lib/submission";
import { queryForUrl, type HomeSelection, type WorksPage, type WorksSort } from "@/lib/worksQuery";

// 既定は同じアプリの Route Handler(/api)。本番も CDK がビルド時に "/api" を渡す。
// モックに戻したいときは NEXT_PUBLIC_API_MOCK=1 pnpm dev で上書きする。
const BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api";

/** API が失敗した(2xx 以外が返った)。文言は画面の言語で出すので、ここではステータスだけを持つ */
export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`API responded ${status}`);
    this.name = "ApiError";
  }
}

/** 詳細。GLSL 本体(source)を持つ */
export type Work = MockWork;
/** 一覧の 1 件ぶん。ホバー再生用に source も含む(詳細と同じ形) */
export type WorkSummary = Work;

/** 公開作品の一覧を、(q があれば絞り込んで)並べて 1 ページぶん(lib/worksQuery) */
export async function getWorks({
  sort,
  page,
  q = "",
}: {
  sort: WorksSort;
  page: number;
  q?: string;
}): Promise<WorksPage<WorkSummary>> {
  const params = new URLSearchParams({ sort, page: String(page) });
  if (q) params.set("q", queryForUrl(q));
  const res = await fetch(`${BASE}/works?${params}`);
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as WorksPage<WorkSummary>;
}

/** Home に出す作品(今日の 1 点・Collection・New) */
export async function getHome(): Promise<HomeSelection<WorkSummary>> {
  const res = await fetch(`${BASE}/home`);
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as HomeSelection<WorkSummary>;
}

/** 作品ページを見ている人と作品の関係。作者・運営の操作や「通報済み」の出し分けに使う */
export interface WorkViewer {
  signedIn: boolean;
  owner: boolean;
  admin: boolean;
  reported: boolean;
}

/** 詳細。viewer はモックや古い API では無いことがある(無ければ、ログインしていない人として扱う) */
export type WorkDetail = Work & { viewer?: WorkViewer };

export async function getWork(slug: string): Promise<WorkDetail | null> {
  // 見ている人によって中身が変わる(作者・運営には非公開の作品も返る)ので、キャッシュを使わない
  const res = await fetch(`${BASE}/works/${encodeURIComponent(slug)}`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as WorkDetail;
}

/** 作者が公開・非公開を切り替える */
export async function setWorkVisibility(slug: string, visibility: "public" | "private"): Promise<void> {
  const res = await fetch(`/api/works/${encodeURIComponent(slug)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visibility }),
  });
  if (!res.ok) throw new ApiError(res.status);
}

/** 作品を消す(作者か運営)。元に戻せない */
export async function deleteWork(slug: string): Promise<void> {
  const res = await fetch(`/api/works/${encodeURIComponent(slug)}`, { method: "DELETE" });
  if (!res.ok) throw new ApiError(res.status);
}

/** 通報する(要ログイン)。同じ作品への 2 回目も成功として返る */
export async function reportWork(slug: string, input: { reason: ReportReason; note: string }): Promise<void> {
  const res = await fetch(`/api/works/${encodeURIComponent(slug)}/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new ApiError(res.status);
}

/** 運営: 通報があるか非公開にされている作品。運営でなければ null */
export async function getReportedWorks(): Promise<ReportedWork[] | null> {
  const res = await fetch("/api/admin/reports", { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status);
  return ((await res.json()) as { items: ReportedWork[] }).items;
}

/** 運営: 非公開にする(hide)・確認して戻す(restore) */
export async function moderateWork(slug: string, action: "hide" | "restore"): Promise<void> {
  const res = await fetch(`/api/admin/works/${encodeURIComponent(slug)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
  if (!res.ok) throw new ApiError(res.status);
}

/**
 * ログイン中の人の作品(非公開も含む、新しい順)。未ログインなら null。
 * セッションのクッキーを送るため、投稿と同じく常に同じオリジンの /api に送る。
 */
export async function getMyWorks(): Promise<WorkSummary[] | null> {
  const res = await fetch("/api/me/works", { cache: "no-store" });
  if (res.status === 401) return null;
  if (!res.ok) throw new ApiError(res.status);
  const { items } = (await res.json()) as { items: WorkSummary[] };
  return items;
}

/** ログイン中の人のお気に入り(新しくお気に入りにした順)。未ログインなら null */
export async function getMyFavorites(): Promise<WorkSummary[] | null> {
  const res = await fetch("/api/me/favorites", { cache: "no-store" });
  if (res.status === 401) return null;
  if (!res.ok) throw new ApiError(res.status);
  const { items } = (await res.json()) as { items: WorkSummary[] };
  return items;
}

/** お気に入りにする(on)・外す。何度送っても同じ結果になる */
export async function setFavorite(slug: string, on: boolean): Promise<{ favorited: boolean; favoriteCount: number }> {
  const res = await fetch(`/api/works/${encodeURIComponent(slug)}/favorite`, { method: on ? "POST" : "DELETE" });
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as { favorited: boolean; favoriteCount: number };
}

export type SubmitResult = { ok: true; slug: string } | { ok: false; status: number; errors: string[] };

/**
 * 投稿(要ログイン)。セッションのクッキーを送るため、NEXT_PUBLIC_API_BASE ではなく
 * 常に同じオリジンの /api に送る。
 */
export async function submitWork(input: SubmissionInput): Promise<SubmitResult> {
  const res = await fetch("/api/works", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as { slug?: string; message?: string; errors?: string[] };
  if (res.ok && data.slug) return { ok: true, slug: data.slug };
  // 文言はサーバーが依頼の言語で返す。何も返らなかったときは、画面がステータスから出す
  return { ok: false, status: res.status, errors: data.errors ?? (data.message ? [data.message] : []) };
}
