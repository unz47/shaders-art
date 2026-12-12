import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { Duration, RemovalPolicy, Stack } from "aws-cdk-lib";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { Code, Function as LambdaFunction, Runtime } from "aws-cdk-lib/aws-lambda";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { HostedZone, MxRecord } from "aws-cdk-lib/aws-route53";
import { BlockPublicAccess, Bucket, BucketEncryption } from "aws-cdk-lib/aws-s3";
import { EmailIdentity, Identity, ReceiptRuleSet } from "aws-cdk-lib/aws-ses";
import { Lambda as LambdaAction, S3 as S3Action } from "aws-cdk-lib/aws-ses-actions";
import { AwsCustomResource, AwsCustomResourcePolicy, PhysicalResourceId } from "aws-cdk-lib/custom-resources";
import { Construct } from "constructs";

export interface ContactMailProps {
  /** 例: shaders-art.com。Route 53 のホストゾーンが同じアカウントにあること */
  domainName: string;
  /** 受け取るアドレスの @ より前。特定商取引法の表記の問い合わせ先(PR #65 の課金で使う) */
  localPart: string;
  /** 転送先(カンマ区切り)。SES がサンドボックスの間は、SES で確認済みのアドレスだけに送れる */
  forwardTo: string;
}

const MAIL_PREFIX = "inbox/";

// <localPart>@<domainName> でメールを受け取り、運営のアドレスへ転送する。
//
//   送り手 → MX(inbound-smtp.<region>.amazonaws.com)→ SES の受信ルール
//     → S3 に生のメールを置く → Lambda が From を書き換えて SES で送り直す → 運営
//
// 受信の仕組みは SES の「受信ルールセット」。CloudFormation では「どのルールセットを使うか(有効化)」を
// 決められないので、カスタムリソースで SetActiveReceiptRuleSet を呼ぶ。有効にできるルールセットは
// リージョンに 1 つだけなので、ほかのルールセットを使い始めたらここを見直す。
export class ContactMail extends Construct {
  readonly address: string;

  constructor(scope: Construct, id: string, props: ContactMailProps) {
    super(scope, id);
    const { region } = Stack.of(this);
    this.address = `${props.localPart}@${props.domainName}`;

    const zone = HostedZone.fromLookup(this, "Zone", { domainName: props.domainName });

    // ドメインを SES で確認する(DKIM の CNAME を Route 53 に書く)。受信にも、From を
    // contact@<ドメイン> にして送るのにも要る
    new EmailIdentity(this, "Identity", { identity: Identity.publicHostedZone(zone) });

    new MxRecord(this, "Mx", {
      zone,
      values: [{ priority: 10, hostName: `inbound-smtp.${region}.amazonaws.com` }],
    });

    // 届いたメールの原本。転送に失敗しても、ここから読める。90 日で消す
    const bucket = new Bucket(this, "Inbox", {
      encryption: BucketEncryption.S3_MANAGED,
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      lifecycleRules: [{ expiration: Duration.days(90) }],
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const forwarder = new LambdaFunction(this, "Forwarder", {
      runtime: Runtime.NODEJS_22_X,
      handler: "index.handler",
      code: Code.fromAsset(path.join(path.dirname(fileURLToPath(import.meta.url)), "../lambda/contact-mail-forward")),
      timeout: Duration.seconds(30),
      memorySize: 256,
      logGroup: new LogGroup(this, "ForwarderLogs", { retention: RetentionDays.ONE_MONTH, removalPolicy: RemovalPolicy.DESTROY }),
      environment: {
        MAIL_BUCKET: bucket.bucketName,
        MAIL_PREFIX,
        FORWARD_FROM: this.address,
        FORWARD_TO: props.forwardTo,
      },
    });
    bucket.grantRead(forwarder);
    forwarder.addToRolePolicy(
      // 送れるのは From が contact@<ドメイン> のときだけ(このアカウントのほかの確認済み ID では送れない)
      new PolicyStatement({
        actions: ["ses:SendRawEmail", "ses:SendEmail"],
        resources: ["*"],
        conditions: { StringEquals: { "ses:FromAddress": this.address } },
      }),
    );

    const ruleSet = new ReceiptRuleSet(this, "RuleSet", {
      rules: [
        {
          recipients: [this.address],
          scanEnabled: true,
          actions: [
            new S3Action({ bucket, objectKeyPrefix: MAIL_PREFIX }),
            new LambdaAction({ function: forwarder }),
          ],
        },
      ],
    });

    const activate = {
      service: "SES",
      action: "setActiveReceiptRuleSet",
      parameters: { RuleSetName: ruleSet.receiptRuleSetName },
      physicalResourceId: PhysicalResourceId.of(`active-${ruleSet.receiptRuleSetName}`),
    };
    new AwsCustomResource(this, "ActivateRuleSet", {
      onCreate: activate,
      onUpdate: activate,
      // 消すときは有効なルールセットを外す(RuleSetName を渡さないと「なし」になる)
      onDelete: { service: "SES", action: "setActiveReceiptRuleSet", parameters: {} },
      policy: AwsCustomResourcePolicy.fromSdkCalls({ resources: AwsCustomResourcePolicy.ANY_RESOURCE }),
      installLatestAwsSdk: false,
    });
  }
}
