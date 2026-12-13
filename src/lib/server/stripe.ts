import { GetParametersCommand, SSMClient } from "@aws-sdk/client-ssm";
import Stripe from "stripe";
import { isBillingEnabled } from "../billing/commerce";
import { type CheckoutItem, PRICES } from "../billing/plans";

// Stripe の設定(issue #42)。秘密鍵と webhook の署名の鍵は、
//   ローカル … .env.local の STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET(テストモードの鍵)
//   本番   … SSM パラメータストアの SecureString(STRIPE_SSM_PREFIX の下の secret-key / webhook-secret)
// から読む。本番で Lambda の環境変数に直接入れないのは、CloudFormation のテンプレートに鍵が残るため。
// どちらも無ければ課金は「未設定」として扱い、料金ページは買うボタンを出さない(Pro の判定は記録だけで動く)。

export interface StripeConfig {
  stripe: Stripe;
  webhookSecret: string | null;
  /** テストモードの鍵(sk_test_…)か。画面に「テスト中」と出すのに使う */
  testMode: boolean;
}

const NOT_CONFIGURED_RETRY_MS = 5 * 60 * 1000;
// レイアウト(全ページ)がこの結果を待つことがあるので、SSM が応答しないときに描画を止めないよう短く切る(切れたら「未設定」)
const ssm = new SSMClient({ requestHandler: { requestTimeout: 2000, connectionTimeout: 1000 }, maxAttempts: 1 });
let cached: { config: StripeConfig | null; at: number } | null = null;
let loading: Promise<StripeConfig | null> | null = null;

export async function getStripeConfig(): Promise<StripeConfig | null> {
  // 設定があれば Lambda のインスタンスが生きている間は使い回す。無ければ 5 分おきに読み直す(後から入れたとき用)
  if (cached && (cached.config || Date.now() - cached.at < NOT_CONFIGURED_RETRY_MS)) return cached.config;
  loading ??= loadStripeConfig()
    .catch((error: unknown) => {
      console.error("[stripe] config", error);
      return null;
    })
    .then((config) => {
      cached = { config, at: Date.now() };
      loading = null;
      return config;
    });
  return loading;
}

async function loadStripeConfig(): Promise<StripeConfig | null> {
  const fromEnv = process.env.STRIPE_SECRET_KEY;
  if (fromEnv) return toConfig(fromEnv, process.env.STRIPE_WEBHOOK_SECRET || null);

  const prefix = process.env.STRIPE_SSM_PREFIX;
  if (!prefix) return null;
  const names = { secretKey: `${prefix}/secret-key`, webhookSecret: `${prefix}/webhook-secret` };
  const { Parameters = [] } = await ssm.send(
    new GetParametersCommand({ Names: Object.values(names), WithDecryption: true }),
  );
  const value = (name: string) => Parameters.find((p) => p.Name === name)?.Value || null;
  const secretKey = value(names.secretKey);
  if (!secretKey) return null;
  const config = toConfig(secretKey, value(names.webhookSecret));
  // テストモードの鍵は、売る条件(commerce の isBillingEnabled)を通らずに課金を見せてしまう。
  // 本番(SSM)では受け付けず「未設定」にする。テストモードはローカルの .env.local でだけ使う
  if (config.testMode) {
    console.error("[stripe] SSM にテストモードの鍵が入っています。本番では使いません");
    return null;
  }
  return config;
}

function toConfig(secretKey: string, webhookSecret: string | null): StripeConfig {
  // API のバージョンは SDK に固定されたもの(stripe@23 なら 2026-09-30)。SDK を上げるときに合わせて確かめる
  const stripe = new Stripe(secretKey, { appInfo: { name: "shaders.art" }, maxNetworkRetries: 2 });
  return { stripe, webhookSecret, testMode: secretKey.startsWith("sk_test_") || secretKey.startsWith("rk_test_") };
}

/** 課金を利用者に見せてよいか(lib/billing/commerce の isBillingEnabled)。ページ・レイアウト・API で使う */
export async function billingEnabled(): Promise<boolean> {
  // 本番(.env の鍵が無い)で、表記と規約がそろっていなければ、鍵が何であっても false。
  // 全ページのレイアウトが待つので、そのときは SSM を読みに行かない
  if (!process.env.STRIPE_SECRET_KEY && !isBillingEnabled({ testMode: false })) return false;
  return isBillingEnabled(await getStripeConfig());
}

const PRICE_CACHE_MS = 10 * 60 * 1000;
let priceCache: { ids: Map<string, string>; at: number } | null = null;

/** 買うものの Stripe の価格 ID。lookup key で引く(価格 ID を環境変数で持たずに済むように)。無ければ null */
export async function priceIdFor(config: StripeConfig, item: CheckoutItem): Promise<string | null> {
  if (!priceCache || Date.now() - priceCache.at > PRICE_CACHE_MS) {
    const { data } = await config.stripe.prices.list({
      lookup_keys: Object.values(PRICES).map((p) => p.lookupKey),
      active: true,
      limit: 10,
    });
    priceCache = { ids: new Map(data.flatMap((p) => (p.lookup_key ? [[p.lookup_key, p.id] as const] : []))), at: Date.now() };
  }
  return priceCache.ids.get(PRICES[item].lookupKey) ?? null;
}
