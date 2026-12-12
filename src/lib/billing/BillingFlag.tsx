"use client";

import { createContext, type ReactNode, useContext } from "react";

// 課金を利用者に見せてよいか(lib/billing/commerce の isBillingEnabled)を、サーバー(app/layout)からブラウザの部品に渡す。
// フッターの Pricing と特定商取引法の表記、アカウントメニューの「プランと支払い」は、これが true のときだけ出す。
const BillingFlagContext = createContext(false);

export function BillingFlagProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <BillingFlagContext.Provider value={enabled}>{children}</BillingFlagContext.Provider>;
}

export function useBillingEnabled(): boolean {
  return useContext(BillingFlagContext);
}
