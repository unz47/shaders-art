"use client";

import Link from "@/components/Link";
import { useRef, useState } from "react";
import { Avatar } from "@frost-ui/react/atoms/avatar";
import { buttonVariants } from "@frost-ui/react/atoms/button";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@frost-ui/react/organisms/menu";
import { MoonIcon, SearchIcon } from "@/components/icons";
import { LanguageMenu } from "@/components/LanguageSwitch";
import { MobileTabBar } from "@/components/MobileTabBar";
import { SearchBox } from "@/components/SearchBox";
import { avatarBackground, avatarInitial } from "@/lib/avatar";
import { useBillingEnabled } from "@/lib/billing/BillingFlag";
import { useI18n, useLocalize, usePagePath } from "@/lib/i18n/client";
import { loginHref, type SessionUser, useSession } from "@/lib/useSession";

// 仕様: Figma "Home / Desktop 1440" > Header(node 10:245)
// 全幅 sticky・高さ 64px・下線・左にロゴ+ナビ・右に検索/言語/テーマ切り替え。検索は /works?q=… に送る
// 言語の切り替えは Figma に無いが、フッターの無い作品ページと /edit からも切り替えられるよう、テーマの隣に足した。
// Rooms は行き先が未設計のため削除。
// 投稿にはログインが要る(2026-09-27 の方針)。未ログインなら Sign in、ログイン中なら
// アバター(押すとメールアドレス・お気に入り・自分の作品・プランと支払い・Sign out のメニュー)を一番右に出す。
// 「プランと支払い」は課金を出せるときだけ(lib/billing/commerce の isBillingEnabled)。
// 閲覧はログイン不要。作品を作る入口はナビの Edit だけにする(Submit ボタンは同じ行き先なので外した)。
// Learn は 0 から学ぶコース(/learn)。
const NAV = [
  { href: "/", label: "Gallery" },
  { href: "/edit", label: "Edit" },
  { href: "/learn", label: "Learn" },
] as const;

export function Header({
  showSearch = true,
  searchQuery = "",
}: {
  showSearch?: boolean;
  /** 検索欄に入れておく言葉(/works の検索結果を出しているとき) */
  searchQuery?: string;
}) {
  // 作品詳細ページ(/s/...)と「すべての作品」(/works)も Gallery の一部として扱い、現在地の下線を出す
  const pathname = usePagePath();
  const localize = useLocalize();
  const galleryActive = pathname === "/" || pathname.startsWith("/s/") || pathname.startsWith("/works");
  const active: Record<(typeof NAV)[number]["label"], boolean> = {
    Gallery: galleryActive,
    Edit: pathname.startsWith("/edit"),
    Learn: pathname.startsWith("/learn"),
  };
  const session = useSession();
  const { t } = useI18n();

  // 初期値は layout.tsx の先読みスクリプトが既に適用した data-theme から読む
  // (SSR時は document が無いので light 決め打ち。ずれても下の suppressHydrationWarning で吸収)
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // プライベートブラウジングなどで localStorage が使えなくても、切り替え自体は動かす
    }
  }

  return (
    <>
      <header className="sticky top-0 z-10 flex h-16 items-center gap-sp-md border-b border-border-subtle bg-bg-base px-sp-md backdrop-blur sm:px-sp-xl">
        <div className="flex items-center gap-sp-sm sm:gap-sp-xl">
          <Link href="/" className="flex items-center gap-sp-xs pl-1 transition-colors hover:opacity-70">
            <span className="h-[2px] w-3.5 bg-accent-default" />
            <span className="font-serif text-lg italic tracking-tight text-text-primary">shaders.art</span>
          </Link>
          <nav className="hidden items-center gap-sp-md text-sm sm:flex">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`border-b-2 pb-1 text-text-primary transition-colors hover:text-accent-default ${
                  active[item.label] ? "border-accent-default" : "border-transparent"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="ml-auto flex items-center gap-sp-sm">
          {showSearch && (
            <>
              {/* 検索語が変わったら(「すべての作品を見る」で消したときなど)入力欄も合わせる */}
              <div className="hidden w-60 md:block">
                <SearchBox key={searchQuery} defaultValue={searchQuery} shortcut />
              </div>
              {/* 狭い画面では検索欄が場所を取ってヘッダーがはみ出すので、虫めがねだけにして /works の検索欄に送る
                  (スマホ幅では下のタブバーに Search があるので出さない) */}
              <Link
                href="/works"
                aria-label={t.header.search}
                className="hidden size-8 items-center justify-center rounded-control border border-border-subtle text-text-secondary transition-colors hover:text-text-primary sm:flex md:hidden"
              >
                <SearchIcon />
              </Link>
            </>
          )}
          <LanguageMenu />
          {/* アイコンは文字色(currentColor)で描くので、ダークモードでも背景に沈まない。入っているときは月を塗る */}
          <button
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            aria-label={t.header.themeToggle}
            suppressHydrationWarning
            className={`flex size-8 items-center justify-center rounded-control border border-border-subtle text-text-primary transition-colors hover:bg-bg-raised ${
              theme === "dark" ? "bg-bg-raised" : "bg-bg-base"
            }`}
          >
            <MoonIcon filled={theme === "dark"} />
          </button>
          {session.status === "ready" && session.user && <AccountMenu user={session.user} />}
          {session.status === "ready" && session.configured && !session.user && (
            // Route Handler へのフルページ遷移なので <Link> ではなく <a>
            <a href={loginHref(localize(pathname), "header")} className={buttonVariants({ variant: "primary", size: "sm" })}>
              Sign in
            </a>
          )}
        </div>
      </header>
      {/* スマホ幅ではナビのリンクが入りきらないので、画面の下のタブバーに出す。
          header の backdrop-blur は中の fixed の基準になってしまうので、header の外に置く */}
      <MobileTabBar />
    </>
  );
}

function AccountMenu({ user }: { user: SessionUser }) {
  // ログアウトは POST(GET だとプリフェッチなどで勝手に発火しうる)。メニューの中身は
  // ポップアップとして別の場所に描かれるので、フォームはメニューの外に置いて送る
  const logoutForm = useRef<HTMLFormElement>(null);
  const { t } = useI18n();
  const billing = useBillingEnabled();

  return (
    <>
      <form ref={logoutForm} action="/api/auth/logout" method="post" hidden />
      <Menu>
        <MenuTrigger
          aria-label={t.header.account}
          className="rounded-full transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-default"
        >
          <Avatar
            size="sm"
            src={user.picture ?? undefined}
            alt=""
            fallback={avatarInitial(user.email)}
            className="text-white"
            style={{ backgroundImage: avatarBackground(user.email) }}
          />
        </MenuTrigger>
        <MenuContent align="end">
          <MenuGroup>
            <MenuGroupLabel>{t.header.signedIn}</MenuGroupLabel>
            <div className="max-w-64 truncate px-sp-sm pb-sp-xs text-sm text-text-primary">
              {user.email ?? t.header.noEmail}
            </div>
          </MenuGroup>
          <MenuSeparator />
          <MenuItem render={<Link href="/me/favorites" />}>{t.header.favorites}</MenuItem>
          <MenuItem render={<Link href="/me" />}>{t.header.myWorks}</MenuItem>
          {billing && <MenuItem render={<Link href="/me/billing" />}>{t.header.billing}</MenuItem>}
          <MenuItem onClick={() => logoutForm.current?.requestSubmit()}>Sign out</MenuItem>
        </MenuContent>
      </Menu>
    </>
  );
}
