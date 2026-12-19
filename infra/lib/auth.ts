import { Duration, RemovalPolicy, SecretValue, Stack } from "aws-cdk-lib";
import {
  AccountRecovery,
  FeaturePlan,
  OAuthScope,
  ProviderAttribute,
  UserPool,
  UserPoolClient,
  UserPoolClientIdentityProvider,
  UserPoolIdentityProviderGoogle,
} from "aws-cdk-lib/aws-cognito";
import { Construct } from "constructs";

export interface AuthProps {
  /** Hosted UI のドメイン接頭辞。開発用スタックでは本番と分ける */
  domainPrefix?: string;
  /**
   * 本番サイトのオリジン(例: https://dxxxx.cloudfront.net)。末尾スラッシュ無し。
   * Cognito のコールバック URL に登録する。
   *
   * CloudFront のドメインは Nextjs コンストラクトが作るまで決まらず、しかも Lambda が
   * このクライアントの ID を環境変数で受け取るため、ここで distribution を参照すると
   * 循環参照になる(Lambda → Client → Distribution → Function URL → Lambda)。
   * なので cdk.json の context `siteUrl` で文字列として渡す。初回デプロイ後に CloudFront の
   * ドメインを書き込んで再デプロイする。独自ドメインを当てたらその URL に差し替える。
   */
  siteUrl?: string;
  /**
   * Google でもログインできるようにする。true にする前に、Secrets Manager に
   * GOOGLE_OAUTH_SECRET_NAME の秘密({"clientId": "...", "clientSecret": "..."})を作っておく(README の「Google でログイン」)。
   * 秘密が無いとデプロイが失敗する
   */
  googleSignIn?: boolean;
}

/** Google の OAuth クライアントの ID と秘密を入れておく、Secrets Manager の名前 */
export const GOOGLE_OAUTH_SECRET_NAME = "shaders-art/google-oauth";

// ログイン(投稿・いいね・将来の AI 機能に必要。閲覧は不要)。
// Hosted UI + Authorization Code + PKCE。トークン交換はサーバー(Route Handler)で行い、
// トークンは httpOnly クッキーに入れるので、ブラウザの JS からは触れない。
// メールアドレスとパスワードで登録するほかに、Google でもログインできる(googleSignIn)。
// Google で入った人にも Cognito が同じ形のトークンを出すので、サイトの側は区別しない。
export class Auth extends Construct {
  readonly userPool: UserPool;
  readonly client: UserPoolClient;
  /** Hosted UI のベース URL(https://<prefix>.auth.<region>.amazoncognito.com) */
  readonly domainUrl: string;

  constructor(scope: Construct, id: string, props: AuthProps) {
    super(scope, id);

    const origins = ["http://localhost:3000", ...(props.siteUrl ? [props.siteUrl] : [])];

    this.userPool = new UserPool(this, "UserPool", {
      // Lite: 従来の Hosted UI が使え、無料枠は Essentials と同じで超過単価が安い
      featurePlan: FeaturePlan.LITE,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      accountRecovery: AccountRecovery.EMAIL_ONLY,
      // 表示名は投稿ごとの自己申告にしているので、必須属性は増やさない
      // (必須属性は作成後に変更できないため、プロフィール設計が決まるまで最小にしておく)
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const domain = this.userPool.addDomain("Domain", {
      cognitoDomain: { domainPrefix: props.domainPrefix ?? `shaders-art-${Stack.of(this).account}` },
    });
    this.domainUrl = domain.baseUrl();

    // Google の秘密は CloudFormation の動的参照({{resolve:secretsmanager:…}})で渡すので、テンプレートにも cdk.out にも値は残らない。
    // クライアント ID は秘密ではないが、同じ場所にまとめておく
    const google = props.googleSignIn
      ? new UserPoolIdentityProviderGoogle(this, "Google", {
          userPool: this.userPool,
          clientId: SecretValue.secretsManager(GOOGLE_OAUTH_SECRET_NAME, { jsonField: "clientId" }).unsafeUnwrap(),
          clientSecretValue: SecretValue.secretsManager(GOOGLE_OAUTH_SECRET_NAME, { jsonField: "clientSecret" }),
          scopes: ["openid", "email", "profile"],
          // email_verified も写す。運営かどうかは「確認済みのメールアドレス」で決めている(src/lib/moderation の isAdmin)。
          // Google が確認済みと言うアドレスなら、Cognito で確認したのと同じに扱ってよい
          // picture はヘッダーのアバターに出す(src/lib/avatar の avatarImageUrl で Google の画像だけを通す)
          attributeMapping: {
            email: ProviderAttribute.GOOGLE_EMAIL,
            emailVerified: ProviderAttribute.GOOGLE_EMAIL_VERIFIED,
            profilePicture: ProviderAttribute.GOOGLE_PICTURE,
          },
        })
      : undefined;

    this.client = this.userPool.addClient("WebClient", {
      // PKCE を使う公開クライアント。シークレットを Lambda の環境変数に平文で置かずに済む
      generateSecret: false,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [OAuthScope.OPENID, OAuthScope.EMAIL, OAuthScope.PROFILE],
        callbackUrls: origins.map((o) => `${o}/api/auth/callback`),
        logoutUrls: origins.map((o) => `${o}/`),
      },
      supportedIdentityProviders: [
        UserPoolClientIdentityProvider.COGNITO,
        ...(google ? [UserPoolClientIdentityProvider.GOOGLE] : []),
      ],
      preventUserExistenceErrors: true,
      idTokenValidity: Duration.hours(1),
      accessTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(30),
    });
    // クライアントが Google を使うと宣言する前に、Google のプロバイダーができている必要がある
    if (google) this.client.node.addDependency(google);
  }
}
