// contact@<ドメイン> に届いたメールを、運営のアドレスへ転送する(infra/lib/contact-mail.ts)。
//
// SES の受信ルールが、まず生のメールを S3 に置き、そのあとこの関数を呼ぶ。
// 差出人のまま送り直すと、差出人のドメインの SPF / DKIM / DMARC で弾かれる。そこで From を
// contact@<ドメイン>(SES で確認済みのドメイン)に替え、元の差出人は Reply-To に移す。
// 転送先で「返信」を押せば、元の差出人に返る。
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

const s3 = new S3Client({});
const ses = new SESv2Client({});

const BUCKET = process.env.MAIL_BUCKET;
const PREFIX = process.env.MAIL_PREFIX ?? "";
const FROM = process.env.FORWARD_FROM; // 例: contact@shaders-art.com
const TO = (process.env.FORWARD_TO ?? "").split(",").map((s) => s.trim()).filter(Boolean);

// 送り直すと意味が変わる・弾かれる原因になるヘッダー。From / Reply-To は下で作り直す
const DROP_HEADERS = new Set([
  "from",
  "reply-to",
  "return-path",
  "sender",
  "dkim-signature",
  "domainkey-signature",
  "message-id",
  "to",
  "cc",
  "bcc",
]);

export const handler = async (event) => {
  const record = event.Records?.[0]?.ses;
  if (!record) return;
  const { mail, receipt } = record;

  // SES の判定でウイルスかスパムと出たものは転送しない(S3 には残る)
  if (receipt.virusVerdict?.status === "FAIL" || receipt.spamVerdict?.status === "FAIL") {
    console.log(JSON.stringify({ msg: "contact-mail-dropped", messageId: mail.messageId, spam: receipt.spamVerdict?.status, virus: receipt.virusVerdict?.status }));
    return;
  }

  // 転送先からのバウンス通知(差出人が空・MAILER-DAEMON・自分自身)を転送すると、届かない宛先との間で
  // 行き来し続ける。転送せずにログだけ残す(原本は S3 にある)
  const source = (mail.source ?? "").toLowerCase();
  if (source === "" || source.startsWith("mailer-daemon@") || source === FROM.toLowerCase()) {
    console.log(JSON.stringify({ msg: "contact-mail-bounce-skipped", messageId: mail.messageId, source: mail.source }));
    return;
  }

  const obj = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: `${PREFIX}${mail.messageId}` }));
  const raw = await obj.Body.transformToString("latin1"); // バイト列をそのまま保つ

  const sep = raw.search(/\r?\n\r?\n/);
  const head = sep === -1 ? raw : raw.slice(0, sep);
  const body = sep === -1 ? "" : raw.slice(sep);

  // 折り返された行(先頭が空白)を前の行につなげてから、ヘッダーごとに分ける
  const headers = head.split(/\r?\n(?![ \t])/);
  const headerValue = (name) =>
    headers.find((h) => h.toLowerCase().startsWith(`${name}:`))?.slice(name.length + 1).replace(/\r?\n[ \t]+/g, " ").trim();
  const originalFrom = headerValue("from") ?? mail.source;
  // 差出人が返信先を Reply-To で別に指定していれば(フォームやメーリングリスト)、そちらを使う
  const replyTo = headerValue("reply-to") || originalFrom;
  // DMARC が FAIL(From を偽っている疑い)のものも転送はするが、うっかり返信しないよう件名に印を付ける
  const spoofed = receipt.dmarcVerdict?.status === "FAIL";
  const kept = headers
    .filter((h) => !DROP_HEADERS.has(h.slice(0, h.indexOf(":")).trim().toLowerCase()))
    .map((h) => (spoofed && /^subject:/i.test(h) ? h.replace(/^subject:\s*/i, "Subject: [DMARC FAIL] ") : h));

  // 表示名は =?UTF-8?B?…?= の形のことがあり、引用符の中には入れられない。ASCII のアドレスだけを名前に使う
  const senderAddress = (originalFrom.match(/<([^>]+)>/)?.[1] ?? originalFrom).replace(/[^\x21-\x7e]/g, "").replace(/["\\]/g, "") || mail.source;
  const newHead = [
    `From: "${senderAddress} via contact" <${FROM}>`,
    `Reply-To: ${replyTo}`,
    `To: ${FROM}`,
    ...kept,
  ].join("\r\n");

  await ses.send(
    new SendEmailCommand({
      FromEmailAddress: FROM,
      Destination: { ToAddresses: TO },
      Content: { Raw: { Data: Buffer.from(newHead + body, "latin1") } },
    }),
  );
  console.log(JSON.stringify({ msg: "contact-mail-forwarded", messageId: mail.messageId, spoofed }));
};
