import { APIError, RateLimitError } from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { encodeSseEvent, validateAiEditRequest, type AiEditEvent } from "@/lib/aiEdit";
import type { Dictionary } from "@/lib/i18n";
import { getDictionary } from "@/lib/i18n/server";
import { type AiUsageStatus, aiCostUsd, creditsForCost, quotaBlock, quotaMessage } from "@/lib/aiQuota";
import { findAiModel, requiresPro } from "@/lib/aiModels";
import {
  AiAbortedError,
  AiFirstResponseTimeoutError,
  availableModels,
  getAiConfig,
  runAiEdit,
} from "@/lib/server/ai";
import { countsTowardFreePool, getAiLimits, getAiUsage, recordAiCost, recordAiRequest } from "@/lib/server/aiUsage";
import { getSession, isSameOriginRequest } from "@/lib/server/session";
import { billingEnabled } from "@/lib/server/stripe";

// POST /api/ai/edit(要ログイン)→ text/event-stream
//   event: text  … 返答文の断片
//   event: done  … 返答全文と、提案されたコード全文(と静的チェックの結果)
//   event: error … 途中で失敗した
// 返答を少しずつ返すため、Lambda の応答はストリーミングにしてある(infra/lib/nextjs-site.ts)。
// CloudFront はオリジンから 30 秒何も届かないと接続を切るが、モデルが考えている間は文字が
// 出てこないので、そのあいだも ping を送り続ける。
// モデルから最初の反応が 10 秒来なければ「混み合っています」で諦める(lib/server/ai の FIRST_RESPONSE_TIMEOUT_MS)。
// 1 人あたり・無料の人全体の上限と使用量の記録は lib/server/aiUsage(issue #43)。
// Pro(issue #42)は上限が広く、Claude も選べる(lib/aiModels の requiresPro)。課金を出すまでは、全員これまでどおり。

const KEEPALIVE_MS = 10_000;

/** 混み合っているときに Bedrock(AWS SDK)が返すエラー */
const BUSY_ERRORS = new Set(["ThrottlingException", "ServiceUnavailableException", "ModelNotReadyException"]);

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ message: "forbidden" }, { status: 403 });
  // 文言は依頼の言語で返す(Cookie → Accept-Language → 英語)
  const t = await getDictionary();
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ message: t.api.jsonOnly }, { status: 415 });
  }

  const session = await getSession();
  if (!session) return NextResponse.json({ message: t.ai.loginNeeded }, { status: 401 });

  const cfg = getAiConfig();
  if (!cfg) return NextResponse.json({ message: t.ai.notConfigured }, { status: 503 });

  const parsed = validateAiEditRequest(await request.json().catch(() => null), t);
  if (!parsed.ok) return NextResponse.json({ message: t.ai.badRequest, errors: parsed.errors }, { status: 400 });
  // 一覧にあっても、設定が済んでいないモデル(Claude Platform on AWS のワークスペースが無い Claude)は使えない
  const chosen = parsed.value.model;
  if (chosen !== null && !availableModels(cfg).some((m) => m.id === chosen)) {
    return NextResponse.json({ message: t.ai.modelUnavailable }, { status: 400 });
  }

  // 1 人あたりの上限と、無料の人全体の上限(issue #43)。達していたら依頼を受けない。
  // 使用量を読めないときも、原価を守るため受けない
  const now = new Date();
  let usage: AiUsageStatus;
  try {
    usage = await getAiUsage(session, getAiLimits(), now, await billingEnabled());
    // Claude は Pro だけ(運営は Pro と同じに扱われる)。課金を出していない間は、これまでどおり誰でも選べる
    const chosenModel = findAiModel(chosen);
    if (usage.billing && chosenModel && requiresPro(chosenModel) && usage.plan !== "pro") {
      return NextResponse.json({ message: t.ai.proModelOnly, quota: "pro-model" }, { status: 403 });
    }
    const blocked = quotaBlock(usage);
    if (blocked) {
      // どれくらい断っているか(上限が厳しすぎないか)を Logs Insights で見られるようにする
      console.log(JSON.stringify({ msg: "ai-blocked", user: session.sub, reason: blocked, plan: usage.plan }));
      return NextResponse.json({ message: quotaMessage(blocked, usage, t), quota: blocked }, { status: 429 });
    }
    await recordAiRequest(session.sub, now, countsTowardFreePool(usage));
  } catch (error) {
    console.error("[ai/edit] usage", error);
    return NextResponse.json({ message: t.ai.unexpected }, { status: 503 });
  }

  const encoder = new TextEncoder();
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());
  let closed = false;

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (chunk: string) => {
        if (!closed) controller.enqueue(encoder.encode(chunk));
      };
      const send = (event: AiEditEvent) => write(encodeSseEvent(event));
      const ping = setInterval(() => write(": ping\n\n"), KEEPALIVE_MS);

      try {
        // 選ばれたモデル(lib/aiModels で確かめ済み)。選ばれていなければ既定(AI_MODEL)
        const model = parsed.value.model ?? cfg.model;
        const outcome = await runAiEdit({ ...cfg, model }, parsed.value, {
          t,
          onText: (text) => send({ type: "text", text }),
          signal: abort.signal,
        });
        // 途中で切れた・断られたときも、使ったトークンの分は数える。AI 欄が残りを読み直すので、記録してから返す。
        // 記録に失敗しても答えは返す(依頼の回数はもう数えてある)
        const costUsd = outcome.tokens ? aiCostUsd(outcome.model, outcome.tokens) : null;
        const credits = costUsd === null ? 0 : creditsForCost(costUsd);
        if (costUsd !== null) {
          await recordAiCost(session.sub, now, usage, { credits, costUsd }).catch((error: unknown) =>
            console.error("[ai/edit] usage", error),
          );
        }
        send(outcome.event);
        // 原価は CloudWatch Logs Insights で集計できる(README の「AI の使用量」)
        console.log(
          JSON.stringify({
            msg: "ai-edit",
            user: session.sub,
            model: outcome.model,
            stop: outcome.stopReason,
            usage: outcome.usage,
            credits,
            costUsd,
          }),
        );
      } catch (error) {
        if (error instanceof AiAbortedError) {
          // ブラウザが止めた(接続を切った)。返す相手はいないが、使ったトークンは届かないので、見積もった分を数える
          // (止め続けて上限をすり抜けられないように)
          const costUsd = aiCostUsd(error.model, error.estimatedTokens);
          const credits = creditsForCost(costUsd);
          await recordAiCost(session.sub, now, usage, { credits, costUsd }).catch((e: unknown) =>
            console.error("[ai/edit] usage", e),
          );
          console.log(
            JSON.stringify({
              msg: "ai-edit",
              user: session.sub,
              model: error.model,
              stop: "aborted",
              estimated: error.estimatedTokens,
              credits,
              costUsd,
            }),
          );
        } else if (error instanceof AiFirstResponseTimeoutError) {
          // モデルが反応しない。どのモデルでどれくらい起きるかを Logs Insights で見られるようにする
          console.log(JSON.stringify({ msg: "ai-timeout", user: session.sub, model: error.model }));
          send({ type: "error", message: t.ai.busy });
        } else if (!abort.signal.aborted) {
          console.error("[ai/edit] failed", error);
          send({ type: "error", message: errorMessage(error, t) });
        }
      } finally {
        clearInterval(ping);
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
    cancel() {
      // ブラウザが接続を切った(停止ボタンなど)
      closed = true;
      abort.abort();
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}

function errorMessage(error: unknown, t: Dictionary): string {
  const busy = error instanceof RateLimitError || (error instanceof Error && BUSY_ERRORS.has(error.name));
  if (busy) return t.ai.busy;
  if (error instanceof APIError) return t.ai.apiFailed;
  return t.ai.unexpected;
}
