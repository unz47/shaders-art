# shaders.art

GLSL を書いて動かせる実行環境と、作品を展示する「博物館」。

- 作品は `vec4 render(vec2 uv, vec2 p)` の本体だけを書く。uniform は `time` / `resolution` / `attention` / `mouse`
- `/edit` で書いてライブプレビューし、投稿前チェック(サイズ・フレーム時間・ループ上限)を通す
- フロントは Next.js(App Router)。作品 API は同じアプリの Route Handler(`/api/works`)で、DynamoDB を読む
- 本番は AWS。CloudFront(+WAF) → Lambda(OpenNext で SSR)→ DynamoDB。IaC は `infra/`(CDK)
  - Lambda の Function URL は IAM 認証。CloudFront の Lambda@Edge が署名して呼ぶので、CloudFront(WAF)を通らない直接アクセスはできない
- `/edit` の左下に「AI と作る」パネル(要ログイン)。推論は Amazon Bedrock(既定は Qwen3 Coder。パネルでモデルを選べる)で、
  Lambda の実行ロールで呼ぶので API キーは持たない。返答はストリーミングで返す(`POST /api/ai/edit`、SSE)

## 開発

```sh
pnpm install
pnpm dev
```

`pnpm verify`(型 + lint)が緑であることが完了条件。

既定では `/api` を叩く(`next dev` でも Route Handler が動くが、DynamoDB へのアクセス権と `TABLE_NAME` が要る)。
バックエンド無しで UI だけ触りたいときは `NEXT_PUBLIC_API_MOCK=1 pnpm dev` で MSW のモックに切り替わる。

ローカルで実際のログインと投稿まで試すときは、開発用 Cognito を一度作成する。
この独立スタックは localhost 専用で、本番スタックを変更しない。

```sh
cd infra
pnpm cdk --app "node bin/dev-auth.ts" deploy ShadersArtDevAuthStack
```

出力された `UserPoolId`、`UserPoolClientId`、`CognitoDomain` をプロジェクト直下の `.env.local` に設定する。
Cognito 側には `http://localhost:3000` がコールバック先として登録済み。設定後は `pnpm dev` を再起動する。

```sh
TABLE_NAME=...            # ShadersArtStack.TableName
COGNITO_USER_POOL_ID=...  # ShadersArtDevAuthStack.UserPoolId
COGNITO_CLIENT_ID=...     # ShadersArtDevAuthStack.UserPoolClientId
COGNITO_DOMAIN=...        # ShadersArtDevAuthStack.CognitoDomain
```

Cognito の設定が無いときは Sign in ボタンが出ず、投稿はできない(閲覧はできる)。

### AI と作る

ローカルで本物の Bedrock を呼ぶときは、ログインできる状態(上の Cognito の設定)に加えて `.env.local` に次を入れ、
Bedrock を呼べる AWS の認証情報(`AWS_PROFILE` など)で `pnpm dev` を起動する。呼び出しごとに料金がかかる。

```sh
AWS_REGION=ap-northeast-1
AI_MODEL=qwen.qwen3-coder-480b-a35b-v1:0
```

`AI_MODEL` が `anthropic.` で始まれば Claude を Messages API(bedrock-mantle、権限は `bedrock-mantle:CreateInference`)で、
それ以外は Converse API(権限は `bedrock:InvokeModelWithResponseStream`)で呼ぶ(`src/lib/server/ai.ts`)。
Claude のときだけ、安全性の判定で断られたときの切り替え先を `AI_FALLBACK_MODEL` で指定できる。
このアカウントでは bedrock-mantle の Claude がどれも「is not available for this account」(403)で使えない
(AWS サポートに解除を依頼する。利用目的の申請は済んでいる)。東京の bedrock-mantle には Sonnet 4.6 と 5 系が無い(404)。

利用者はパネルの送信ボタンの左で、`src/lib/aiModels.ts` の一覧(Qwen3 Coder 480B / 30B、gpt-oss-120b、MiniMax M2.5、
Devstral 2、Kimi K2.5、Claude Sonnet 4.6 / Haiku 4.5)からモデルを選べる。サーバーは一覧に無いモデルを受け付けず、
選ばれていなければ `AI_MODEL` を使う。一覧に足すときは、東京で呼べること(`aws bedrock get-foundation-model-availability`)と、
コードブロックで答えられることを確かめる。

Claude Sonnet 4.6 / Haiku 4.5 は、Bedrock の InvokeModel(bedrock-runtime)に Messages API の形で送る(`AnthropicBedrock`)。
日本国内で処理する推論プロファイル(`jp.anthropic.…`)を通すので、権限はプロファイルと、行き先(東京・大阪)の基盤モデルに付ける。
このアカウントの Bedrock で通る Claude はこの 2 つだけで、Opus と 5 系は 403 になる(Converse でも同じ)。

Claude(Haiku 5.5 / Sonnet 5.5 / Opus 5.5)は、Bedrock ではなく **Claude Platform on AWS**(Anthropic が運営し、請求は AWS)で呼ぶ
(このアカウントの Bedrock では 5 系が使えないため)。API キーは持たず、Bedrock と同じく AWS の認証情報(SigV4)で呼ぶ。
ワークスペース ID を設定するまでは、パネルのメニューにこの 3 つは出ない(`GET /api/ai/models`)。使えるようにするには:

1. AWS コンソールの「Claude Platform on AWS」で Sign up する(AWS Marketplace の同意)。Anthropic の組織を作る
2. 東京(ap-northeast-1)にワークスペースを作り、ID(`wrkspc_…`)を控える。使いすぎないよう、ワークスペースの上限額も決めておく
3. アカウントで一度だけ `aws iam enable-outbound-web-identity-federation` を実行する
4. ローカル: `.env.local` に `ANTHROPIC_AWS_WORKSPACE_ID=wrkspc_…` を足して `pnpm dev` を起動し直す
5. 本番: `pnpm cdk deploy --all -c claudeWorkspaceId=wrkspc_…`(Lambda の環境変数と、そのワークスペースでの
   `aws-external-anthropic:CreateInference` の権限が付く)

推論が動く場所は日本に固定されない(既定は世界のどこか。リクエストごとに `inference_geo` で `us` にはできる)。

`AI_MODEL` が無いときは「AI はまだ設定されていません」と返る。`NEXT_PUBLIC_API_MOCK=1` なら AI もモック
(依頼文をコメントとして足すだけの提案)になる。

#### AI の使用量と上限

1 人あたり **月 40 クレジット**と **1 日 20 回**まで(issue #43。日本時間の月初・0 時に戻る)。
Pro は **月 600 クレジット**と **1 日 100 回**で、Claude のモデルも選べる。枠を使い切ったら追加クレジットから引く(下の「課金」)。
クレジットは実際の原価で減る(1 クレジット = 原価 ¥0.5 相当。1 ドル = 150 円で換算。`src/lib/aiQuota.ts`)。
Qwen3 Coder ならおよそ 1 回 1、Claude Sonnet 4.6 なら 2〜14。途中で切れた・断られた依頼も、使ったトークンの分は数える。
利用者が途中で止めた依頼は、使ったトークンの数が届かないので、多めに見積もった分を数える(最初の反応からの時間 × 1 秒 100 トークン)。
モデルから最初の反応が 10 秒来なければ「混み合っています」で諦める(原価はかからないとみなし、回数だけ数える)。

これとは別に、**無料の人全体の原価が月 ¥3,000** に達したら、その月は無料の人の AI を止める(運営は使える)。
人が急に増えたり、アカウントを大量に作られたりしても、運営の負担がこの額で止まる。同時に頼まれると少し超えることがある。

| 環境変数 | 意味 |
|---|---|
| `AI_MONTHLY_CREDITS` / `AI_DAILY_REQUESTS` | 1 人あたりの上限を変える(既定 40 / 20) |
| `AI_FREE_MONTHLY_BUDGET_YEN` | 無料の人全体の、1 か月の原価の上限(円。既定 3000) |
| `AI_PRO_MONTHLY_CREDITS` / `AI_PRO_DAILY_REQUESTS` | Pro の上限を変える(既定 600 / 100) |
| `AI_UNLIMITED_EMAILS` | 上限なしで使える人(運営)のメールアドレス。カンマ区切り。使用量は記録する |

本番では `pnpm cdk deploy --all -c aiUnlimitedEmails=you@example.com` で渡す(公開リポジトリなので cdk.json には書かない)。
ローカルで開発中に上限に当たらないよう、`.env.local` にも `AI_UNLIMITED_EMAILS` を入れておく。
`pnpm dev` も本番と同じ表を使うので、入れておかないと開発中の依頼が本番の「無料の人全体」の合計に入る。

使用量は作品と同じ DynamoDB の表に、ユーザーごと・月ごと(`ai-usage#<ユーザー ID>#2026-11`)・日ごと(`…#2026-11-01`)の行として残る
(依頼の回数 `requests`・クレジット `credits`・原価 `costMicroUsd`。古い行は TTL `expiresAt` で消える)。
無料の人全体の合計は `ai-usage#free#2026-11` の行。
依頼ごとの原価は CloudWatch Logs にも出るので、Logs Insights で集計できる(SSR Lambda のロググループで):

```
filter msg = "ai-edit"
| stats count(*) as requests, sum(costUsd) as usd, sum(credits) as credits by bin(1d), model
```

上限で断った回数は `"ai-blocked"`(`reason` は `monthly` / `daily` / `pool`)、モデルが反応しなかった回数は `"ai-timeout"`。
途中で止めた依頼は `"ai-edit"` の `stop` が `aborted` で、`estimated` に見積もったトークンの数が入る。

```
filter msg = "ai-blocked"
| stats count(*) as blocked, count_distinct(user) as users by bin(1d), reason
```

### 学習(/learn)

0 からシェーダーを学び、デモを作って投稿できるところまでのコース。全 30 回(4 部)、1 回 30〜60 分。ログインは要らず、
終えた回はブラウザ(localStorage)に覚える。ヘッダーのナビの Learn から入る。

全 30 回とも無料で、ログインなしで読める(課金の対象にしない。検索と告知から人を呼ぶ入口なので)。

- レッスンは `src/lib/learn/lessons/NN-slug.ts` に 1 回 1 ファイル。並び順と部の分け方は `src/lib/learn/course.ts`
- 本文は日本語と英語を並べて持つ(`{ ja, en }`)。サーバーで見る人の言語だけに絞ってからブラウザに渡す(`localize.ts`)
- ブロックは見出し・段落・箇条書き・補足・読み取り専用のコード・**書き換えられるコードとプレビュー(playground)**・
  **課題(exercise: 書き始めのコード・ヒント・見本)**。文の中で使える記法は `` `コード` ``・`**強調**`・`[リンク](/learn/slug)` だけ
- コードは字下げしたまま書いてよい(表示する前に取る)。コメントは `//ja: …` と `//en: …` を並べると、見る人の言語のほうだけが残る
  (行まるごとのコメントは日英を必ず 2 行の対にする。どちらの言語でも行番号が同じになるように。`source.ts`)
- コードは作品と同じルールを守る(`render` の形、`gl_FragCoord` 無し、`for` の上限は数値で 64 以下など)。
  `pnpm test` の `course.test.ts` が、日英のそろいと投稿の静的チェック(`sourceErrors`)を全部のコードに通す
- コンパイルできるかはブラウザでしか確かめられない。レッスンを直したら、そのページを開いて全部のプレビューが動くことを確かめる
- playground の「/edit で開く」は、コードを `/edit#src=…`(`/stage` と同じ圧縮)で渡す。`/edit` はそれを開き、
  それまでの下書きは「元に戻す」で戻せる

### 作品ごとのリンクのカード

X や Discord に作品のリンク(`/s/<slug>`)を貼ると、その作品の絵がカードに出る。カードのない作品は、サイト共通の画像(`/og.png`)のまま。

- 絵は WebGL でしか描けず、サーバー(Lambda)では描けない。手元のブラウザで先に描いて `public/cards/<slug>.jpg`(1200×630)に置き、コミットする
- 描くのは `scripts/x-weekly/queue.json` の作品(運営が中身を確かめた作品の一覧。X の週 1 投稿と同じもの)と、
  公開の日時を決めてある運営の作品(`src/lib/releases.ts`)だけ。
  投稿は誰でもできるので、確かめていない作品の絵をサイトの顔として配らない
- 作品を足した・コードを直したら、描き直してコミットする

  ```sh
  CHROMIUM_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node scripts/work-cards/render.mjs
  ```

  変わった作品だけを描く(`--slug <slug>` で 1 つだけ、`--force` で全部)。公開をやめた作品のカードは消える
- `src/lib/server/workCards.json` に、描いたときのコードの指紋が残る。画像の URL にも付くので(`?v=…`)、描き直すと URL が変わり、
  X などが覚えている古い絵と入れ替わる。作品ページは、この一覧にある作品にだけ作品の絵を出す(`src/lib/server/workCards.ts`)
- `pnpm test` の `workCardFiles.test.ts` が、画像と一覧の食い違い・大きさ(1200×630、500KB まで)を確かめる
- 作品のコードを直したのに描き直していないと、絵が古いカードが出続ける(共通の画像には戻さない)。作品ページが開かれたときに
  サーバーのログに `card-stale` が出るので、CloudWatch Logs Insights で `filter msg = "card-stale" | stats count(*) by slug` で拾える

### 決めた日に公開する(運営の作品)

Genuary のように日付の決まった企画のために、運営の作品を先に登録しておき、決めた日時に自動で公開できる。定期実行は使わず、
`isPublicWork`(`src/lib/moderation.ts`)が「日時より前なら見せない」と判定するだけ。

1. 作品を**非公開で**登録する(slug が決まる)
2. `src/lib/releases.ts` に slug と日時(UTC)を足し、カードを描いて、本番に出す

   ```sh
   CHROMIUM_PATH="…" node scripts/work-cards/render.mjs --slug <slug> --source <登録したコードのファイル>
   ```

3. 本番に出たのを確かめてから、作品ページの「管理」で公開にする。その日時までは作者と運営にだけ見え、「公開予定」と出る
   (2 より先に公開にすると、その場で公開される)

- やめるときは、その日までに作品を非公開に戻すか消す。過ぎたあとは、ほかの作品と同じく作者の設定どおりになる
- 先に置いたカードの絵(`/cards/<slug>.jpg`)と、`releases.ts` の slug・日時は、公開の日時より前でも URL やこのリポジトリから見られる。
  作品のページとコードは見られない。絵も伏せておきたい作品は、カードを公開のあとに描く
- 作品の日付は、登録した日ではなく公開した日になる。過ぎたあとも `releases.ts` の行は残す(消すと登録した日に戻る)
- 作品ページの「ほかの作品」だけは一覧を 60 秒覚えているので、最大 1 分遅れて出る

### 通報・非公開・削除

- 作者は作品ページの「管理」から、公開・非公開の切り替えと削除ができる。削除すると、その作品へのお気に入りと通報も消える
- ログインした人は、ほかの人の公開作品を「通報」できる(理由を選び、説明は任意。1 人 1 作品につき 1 回)。
  別々の人からの通報が 3 件(`REPORT_AUTO_HIDE_THRESHOLD`)に達すると、運営が見るまで自動で非公開になる
- 運営は `/admin` で、通報のあった作品と非公開にした作品を見て、非公開にする・問題なしとして戻す(通報を片付ける)。
  作品ページの「管理」からはどの作品でも消せる。運営かどうかは `ADMIN_EMAILS`(カンマ区切り)で決め、
  **確認済みの**メールアドレスだけを信じる(Cognito では未確認のまま別のアドレスに変えられるため。`AI_UNLIMITED_EMAILS` も同じ)
- 非公開(作者が非公開にした・運営や通報で非公開になった)の作品は、作者と運営にしか見えない。一覧・検索・お気に入り・
  `/stage` の slug の URL からも外れる
- 本番では `pnpm cdk deploy --all -c adminEmails=you@example.com` で渡す。ローカルでは `.env.local` に `ADMIN_EMAILS`
- 通報は作品と同じ表に `report#<作品の slug>#<ユーザー ID>` の行として入る。作品の行の `reportCount` が通報した人の数

## 課金(Pro と追加クレジット)

issue #42 の設計。閲覧・編集・投稿・配信背景は無料のまま、Learn の全 30 回も無料のまま、原価のかかる AI にだけ値段を付ける。決済は Stripe。

| | 値段(税込) | 中身 |
|---|---|---|
| 無料 | ¥0 | AI 月 40 クレジット・1 日 20 回(Claude 以外)、Learn 全 30 回 |
| Pro | ¥600 / 月、¥6,000 / 年(日本の外は US$4 / US$40) | AI 月 600 クレジット・1 日 100 回、Claude も選べる |
| 追加クレジット | ¥500 で 500(日本の外は US$3.50) | 今月の枠を使い切ったあとに使う。発行から 6 か月で失効 |

値段は `src/lib/billing/plans.ts` が正(画面の表示と、Stripe に価格を作るスクリプトの両方が読む)。
運営(`AI_UNLIMITED_EMAILS`)は払わなくても Pro と同じに使える。

**仕組み**

- 料金は `/pricing`、自分のプランは `/me/billing`(アカウントのメニューの「プランと支払い」)、特定商取引法の表記は `/legal/commerce`
- 買うボタン → `POST /api/billing/checkout` が Stripe Checkout を作る → 支払い → `/me/billing` に戻る
- 支払いの結果は 2 つの道で記録に写す(どちらが先でも、何度来ても同じ結果になる。`src/lib/server/billingSync.ts`)
  - Stripe の webhook(`POST /api/billing/webhook`。署名を確かめる)
  - 戻ってきた `/me/billing` が呼ぶ `POST /api/billing/sync`(webhook が遅れても、戻ってすぐ Pro になるように)
- 記録は作品と同じ表の `billing#<ユーザー ID>` の行(Stripe の顧客 ID・契約の写し・追加クレジット)。
  契約の状態は、通知の中身ではなく毎回 Stripe から読み直して上書きする(通知の順番が前後しても最新になる)
- 解約・支払い方法の変更・月払い ↔ 年払い・領収書は Stripe の顧客ポータル(`POST /api/billing/portal`)
- 更新の支払いに失敗しても、Stripe が再試行している間(`past_due`)は Pro のまま。再試行が尽きると Stripe が解約する
- 追加クレジットを全額返金したとき、またはチャージバックが来たときは、webhook がその購入のクレジットを取り消す(残りを 0 にする)。
  一部だけの返金では取り消さないので、残りをどうするかは運営が決めて、DynamoDB の `billing#<ユーザー ID>` の行の `packs` を手で直す
- 課金を利用者に見せるかは `isBillingEnabled`(`src/lib/billing/commerce.ts`)だけで決める。Stripe の鍵があり、テストモードの鍵か、
  本番の鍵で問い合わせ先のメールと利用規約の有料プランの条(`PAID_TERMS_IN_EFFECT`)がそろったときだけ true。false の間は、料金・表記・プランのページは 404、フッターとメニューのリンクも
  サイトマップも出さず、AI は全員を無料のプランとして扱う(Claude も選べる)。課金が無かったときと同じ

**ローカルで試す(テストモード)**

1. Stripe のダッシュボードをテストモードにして、秘密鍵(`sk_test_…`)を取る
2. 商品・価格・顧客ポータルの設定を作る(何度実行しても同じものを 2 つ作らない)

   ```sh
   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mts
   ```

3. [Stripe CLI](https://docs.stripe.com/stripe-cli) で webhook をローカルに転送する。表示された `whsec_…` を控える

   ```sh
   stripe listen --forward-to localhost:3000/api/billing/webhook
   ```

4. `.env.local` に入れて `pnpm dev` を再起動する

   ```sh
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   ```

5. `/pricing` から買う。カード番号は Stripe のテスト用の `4242 4242 4242 4242`(期限は未来の日付、CVC は何でもよい)

テストモードの間は、料金ページとプランのページに「テスト中」と出る。

**本番で売る前に**

0. 利用規約の有料プランの条(ブランチ `feat/billing-terms`)を専門家に確認してもらい、マージする。料金ページは規約の有料プランの条を指すので、
   このコミットが `PAID_TERMS_IN_EFFECT`(`src/lib/billing/commerce.ts`)を true にするまで、本番の鍵では課金を出さない
1. `src/lib/billing/commerce.ts` に問い合わせ先のメールアドレスを入れる(氏名・住所・電話番号は「請求があれば開示」で省略できる)。
   メールアドレスが入るまでは、本番の鍵(`sk_live_…`)では買うボタンが出ず、API も断る
2. 特定商取引法の表記を、専門家に確認してもらう
3. 本番の鍵で `node scripts/stripe-setup.mts` を実行する
4. ダッシュボードの「開発者 → Webhook」で宛先を作る。URL は `https://<サイト>/api/billing/webhook`、通知は
   `checkout.session.completed`・`checkout.session.async_payment_succeeded`・`customer.subscription.created`・
   `customer.subscription.updated`・`customer.subscription.deleted`・`customer.subscription.paused`・`customer.subscription.resumed`・
   `charge.refunded`・`charge.dispute.created`
5. 鍵を SSM パラメータストアに入れる。本番の鍵(`sk_live_…`)だけを入れ、テストモードの鍵は入れない(テストモードの鍵だと、規約や表記がそろわなくても課金が見えてしまう)(SecureString。Lambda はここから読む。CloudFormation に鍵を残さないため CDK では作らない)

   ```sh
   aws ssm put-parameter --region ap-northeast-1 --type SecureString --name /shaders-art/stripe/secret-key --value sk_live_...
   aws ssm put-parameter --region ap-northeast-1 --type SecureString --name /shaders-art/stripe/webhook-secret --value whsec_...
   ```

   Lambda は鍵を一度読んだら使い回す(無いときは 5 分おきに読み直す)。鍵を入れ替えたら Lambda を作り直す(デプロイし直す)
6. Stripe の「設定 → ビジネス」で、明細書に出る名前やサポートの連絡先を入れる

**ログ(CloudWatch Logs Insights)**

```
filter msg like /^billing-/
| stats count(*) by bin(1d), msg
```

`billing-checkout`(Checkout を作った)・`billing-subscription`(契約を写した。`status` 付き)・`billing-credits`(追加クレジットを足した)・
`billing-webhook`・`billing-credits-revoked`(返金・チャージバックでクレジットを取り消した)・`billing-unknown-user`(誰のものか分からない契約。ダッシュボードで手で作ったものなど)。
追加クレジットが足りずに引けなかった分は `ai-credits-unpaid`。

## デプロイ

main に入ると GitHub Actions(`.github/workflows/deploy.yml`)が `cdk deploy --all` する。手元から出すときは:

```sh
cd infra
pnpm install
pnpm cdk deploy --all
```

`cdk deploy` の中で OpenNext のビルド(`next build` → Lambda 用バンドル)まで走る。
初回は `pnpm seed`(`TABLE_NAME` を出力から渡す)で仮データを入れる。

AI と作るの既定のモデルは `infra/lib/nextjs-site.ts` の `AI_MODEL`。Lambda には、それと `src/lib/aiModels.ts` の
一覧の全部を呼ぶ権限を渡す(一覧を変えたらデプロイし直す)。Claude にするときは、ap-northeast-1 で
そのモデルの利用契約を結んでおく(`aws bedrock create-foundation-model-agreement`)。

### 本番でログインを有効にする(初回だけ 2 段階)

Cognito のコールバック URL には本番のオリジンが要るが、CloudFront のドメインはデプロイするまで
決まらない(コンストラクト間で直接参照すると循環参照になる)。なので:

1. 一度 `cdk deploy --all` する。出力の `ShadersArtStack.SiteUrl` が本番のオリジン
2. `infra/cdk.json` の `context.siteUrl` にその値を書く(`https://dxxxx.cloudfront.net`、末尾スラッシュ無し)
3. もう一度 `cdk deploy --all` する

CloudFront のドメインは作り直さない限り変わらない。独自ドメインを当てるなら、下の手順のほうが早い(2 段階が要らない)。

Cognito の確認メールは既定の送信元(1 日 50 通まで)で送っている。利用者が増えたら SES に切り替える。

### Google でログイン

メールアドレスで登録するほかに、Google でもログインできる(`infra/cdk.json` の `context.googleSignIn`)。
Cognito のログイン画面に「Continue with Google」が出る。Google で入った人にも Cognito が同じ形のトークンを出すので、サイトの側は区別しない。

初めて有効にするとき(または鍵を作り直したとき):

1. Google Cloud の「API とサービス」→「OAuth 同意画面」で、外部向けのアプリを作り、本番環境にする(スコープは openid・email・profile だけなので審査は要らない)
2. 「認証情報」→「OAuth クライアント ID」を、種類「ウェブ アプリケーション」で作る
   - 承認済みの JavaScript 生成元: `https://shaders-art-<AWS のアカウント ID>.auth.ap-northeast-1.amazoncognito.com`
   - 承認済みのリダイレクト URI: 上のドメイン + `/oauth2/idpresponse`
3. クライアント ID と秘密を Secrets Manager に入れる。秘密がシェルの履歴に残らないよう、貼り付けて読み込む

   ```sh
   read -r "GOOGLE_CLIENT_ID?Client ID: "; read -rs "GOOGLE_CLIENT_SECRET?Client secret: "; echo
   aws secretsmanager create-secret --region ap-northeast-1 --name shaders-art/google-oauth \
     --secret-string "$(jq -n --arg id "$GOOGLE_CLIENT_ID" --arg s "$GOOGLE_CLIENT_SECRET" '{clientId: $id, clientSecret: $s}')"
   unset GOOGLE_CLIENT_SECRET
   ```

   鍵を作り直したときは `create-secret` を `put-secret-value --secret-id shaders-art/google-oauth` に変えて、もう一度デプロイする
4. デプロイする(秘密が無いままデプロイすると、CloudFormation が失敗して元に戻る)

- 秘密は CloudFormation の動的参照で渡すので、テンプレートにも `cdk.out` にも値は残らない(`infra/lib/auth.ts`)
- `email_verified` も Google から写す。運営かどうかは確認済みのメールアドレスで決めているので(`src/lib/moderation` の `isAdmin`)、
  運営のメールアドレスの Google アカウントで入れば、運営として扱われる
- 同じメールアドレスでも、メールで登録したアカウントと Google で入ったアカウントは別のユーザーになる(お気に入りや作品はつながらない)

### 独自ドメイン(shaders-art.com)

1. ドメインを買い、Route 53 にホストゾーンを用意する。Route 53 で買えばホストゾーンは自動で作られる。
   ほかで買ったときは Route 53 にホストゾーンを作り、そのネームサーバー(NS)を買った先に登録する
2. `infra/cdk.json` の `context.domainName` にドメインを書く(`shaders-art.com`。`https://` は付けない)。
   `siteUrl` は空のままでよい(空なら `https://<domainName>` になる)
3. `cdk deploy --all` する。`ShadersArtWafStack`(us-east-1)が証明書を作って DNS で検証し、
   `ShadersArtStack` が CloudFront に別名と証明書を付け、A / AAAA レコードを書き込む

証明書の検証は、ホストゾーンが引けるようになってから数分かかる(その間 `cdk deploy` は待つ)。
ホストゾーンを引く(`HostedZone.fromLookup`)ので、デプロイには AWS の認証情報が要る。引いた結果は `infra/cdk.context.json` に残るが、
AWS のアカウント ID が入るのでコミットしない(`.gitignore`。GitHub Actions のデプロイはそのつど引き直す)。

### GitHub Actions からデプロイする(初回の準備)

AWS には OIDC で入る(アクセスキーは置かない)。GitHub の OIDC プロバイダはアカウントにすでにある前提。

1. 手元から、デプロイ用のロールを作る(1 回だけ。`--all` には入れていない)

   ```sh
   cd infra
   pnpm cdk --app "node bin/github-deploy.ts" deploy ShadersArtGithubDeployStack
   ```

   ロール `shaders-art-github-deploy` に直接付けるのは CDK のブートストラップのロール(`cdk-hnb659fds-*`)を引き受ける権限だけ。
   ただし CloudFormation を通して管理者と同じことができるので、信頼するのはこのリポジトリの environment `production` のジョブだけにし、
   そのジョブで動くコードも絞っている(下)
2. GitHub に environment `production` を作り、Deployment branches を `main` だけにする
3. リポジトリの Variables に `AWS_DEPLOY_ROLE_ARN`(1 の出力 `DeployRoleArn`)、`ADMIN_EMAILS`、`AI_UNLIMITED_EMAILS`、
   必要なら `CLAUDE_WORKSPACE_ID` を入れる(中身は `deploy.yml` の先頭のコメント)
4. Actions の Deploy を手で起動する(workflow_dispatch)か、main に push する

Deploy は 2 つのジョブに分かれている。`build` は AWS の認証情報を持たずに OpenNext でビルドし(`src/` のコードが動くのはここだけ)、
`deploy` はその成果物を受け取って `cdk deploy -c skipBuild=true` だけをする。`deploy` で動くのは `infra/` と `src/lib/aiModels.ts` で、
どちらも AI のレビューだけではマージされない(`.github/ai-review/human-required.txt`)。OpenNext の版は `deploy.yml` と
`infra/lib/nextjs-site.ts` の両方で固定している。

## 問い合わせのメール

`contact@<ドメイン>` に届いたメールは、運営(デプロイの `adminEmails`)へ転送する(`infra/lib/contact-mail.ts`)。
特定商取引法の表記に載せる問い合わせ先。独自ドメインと `adminEmails` の両方があるときだけ作る。

- 流れ: MX → SES の受信ルール → S3(原本。90 日で消える)→ Lambda が From を `contact@<ドメイン>` に替え、元の差出人を Reply-To にして SES で送り直す
- 転送先で「返信」を押すと、元の差出人に返る。ただし返信の差出人は自分のアドレスになる
- SES がサンドボックスの間は、SES で確認済みのアドレスにしか送れない。転送先を足したら、SES のコンソールでそのアドレスを確認する
- SES のスパム・ウイルスの判定で FAIL のものは転送しない(S3 には残る)
- 受信ルールセットはリージョンに 1 つしか有効にできない。ほかの用途で受信ルールを作るときは、このルールセットに足す

## アクセス解析

外部のサービスは使わず、自前で記録する(issue #43。Cookie なし)。ブラウザ(`src/instrumentation-client.ts`)が
ページを開いた・移ったときにパスと参照元のドメインを `POST /api/pv` に送り、SSR Lambda が CloudWatch Logs に
`"pv"` の行を出す(`src/lib/server/pageViews.ts`)。

- 記録するもの: パス(クエリと `#` の後ろ、日本語のページの頭の `/ja` は除く)、よそのサイトから来たときのドメイン `ref`、
  見ていたページの言語 `locale`(2026-11-22 までは Cookie とブラウザの言語で決めた表示の言語)、
  `device`(mobile / desktop)、訪問者 `visitor`
- `visitor` は「その月だけの秘密の値 + IP アドレス + User-Agent」のハッシュ。IP アドレスそのものは残さない。
  秘密の値は作品と同じ表の `pv-salt#2026-11` の行で、月が終わると TTL で消える。なので**訪問者の数は 1 か月の中でしか数えられない**
  (月をまたいで足したり重ねたりはできない)
- ブラウザで Global Privacy Control / Do Not Track を選んでいる人と、`NEXT_PUBLIC_API_MOCK=1` のときは送らない
- SSR Lambda のログは 13 か月で消える(`infra/lib/nextjs-site.ts`)。記録の内容と期間は利用規約の「7. 利用状況の記録」に
  書いてあるので、変えたらそちらも直す

集計は Logs Insights で(SSR Lambda のロググループ `…ServerLogs…` を選ぶ):

```
# 日ごとのページビューと訪問者
filter msg = "pv"
| stats count(*) as views, count_distinct(visitor) as visitors by bin(1d)

# 月の訪問者(期間をその月の 1 日〜末日にする)
filter msg = "pv"
| stats count_distinct(visitor) as visitors

# よく見られているページ
filter msg = "pv"
| stats count(*) as views, count_distinct(visitor) as visitors by path
| sort views desc
| limit 50

# どこから来たか
filter msg = "pv" and ispresent(ref)
| stats count(*) as views, count_distinct(visitor) as visitors by ref
| sort views desc

# どの告知から来たか(告知のリンクに ?utm_source=x などを付けておく。X のアプリは参照元を送らないので、こちらで数える)
filter msg = "pv" and ispresent(src)
| stats count_distinct(visitor) as visitors by src
| sort visitors desc

# ログインに送られた数と、ログインし終えた数(理由ごと。差が、ログインの画面で離れた数)
# reason: header / publish / ai / favorite / report / my-page / pricing / other(src/lib/loginReason.ts)
filter msg in ["login-start", "login-done", "login-fail"]
| stats count(*) as n by msg, reason
| sort reason, msg

# /stage(配信の背景・埋め込み)の使われ方
filter msg = "pv" and path like /^\/stage/
| stats count(*) as views, count_distinct(visitor) as visitors by bin(1d)

# 言語と端末
filter msg = "pv"
| stats count_distinct(visitor) as visitors by locale, device
```

`count_distinct` は件数が多いと近似値になる。

## PR のレビュー

PR を開くと、CI(`verify`)に加えてレビュー専用の Claude が差分を読み、結果を PR にコメントする(`ai-review`)。

- OK なら `ai-review` が緑になる。要修正の指摘があるか、レビューが完走しなければ赤になる。提案だけなら緑のまま
- `.github/`、`infra/`、依存の指定、認証まわりなどを触る PR は、AI が OK でも緑にならない。人間が読んでマージする
  (対象は `.github/ai-review/human-required.txt`)
- 動くのは、マージ先のブランチに `.github/workflows/ai-review.yml` がある PR だけ(いまは main 向け)
- ドラフトの PR では動かず、ready for review にしたときに動く。fork からの PR はレビューせず常に赤になる(人間がマージする)
- モデルと 1 回あたりの上限額は `.github/workflows/ai-review.yml` の `env` で変える
- 要修正になったら、修正役の Claude が指摘を直して PR のブランチに push する(`ai-fix`。2 回まで。人間行きの PR は直さない)。
  push には専用のトークン(Secrets の `AI_FIX_TOKEN`)を使う。`GITHUB_TOKEN` の push では CI とレビューが走り直さないため
