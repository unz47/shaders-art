import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n/server";
import { billingEnabled } from "@/lib/server/stripe";
import { MyBilling } from "./MyBilling";

// /me/billing … 自分のプランと支払い(issue #42)。本人だけが見るページ。中身はブラウザで取る(MyBilling)。
// Stripe Checkout から戻ってくる先でもある(?checkout=success&session_id=…)。
// 課金を出せるようになるまで(lib/billing/commerce の isBillingEnabled)は 404。
export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.billing.title, robots: { index: false } };
}

export default async function MyBillingPage() {
  if (!(await billingEnabled())) notFound();
  return (
    <Suspense>
      <MyBilling />
    </Suspense>
  );
}
