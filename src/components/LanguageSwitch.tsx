"use client";

import { Menu, MenuContent, MenuGroup, MenuGroupLabel, MenuItem, MenuTrigger } from "@frost-ui/react/organisms/menu";
import { GlobeIcon } from "@/components/icons";
import { useI18n, useSetLocale } from "@/lib/i18n/client";
import { LOCALES, type Locale } from "@/lib/i18n";

// 言語の切り替え。ヘッダー右上の地球儀のメニュー(LanguageMenu)と、フッターの文字の並び(LanguageSwitch)の 2 か所に置く。
// 作品ページ(/s/…)とエディタ(/edit)にはフッターが無いので、ヘッダーの地球儀がそこでの唯一の切り替えになる。
// 言語の名前は、その言語で書く(読めない言語の中からでも自分の言語を探せるように)。
// 選んだ言語は Cookie に覚え、次からはブラウザの言語より優先する(lib/i18n/locale)。
const NAMES: Record<Locale, string> = { en: "English", ja: "日本語" };

export function LanguageSwitch() {
  const { locale, t } = useI18n();
  const setLocale = useSetLocale();
  return (
    <span role="group" aria-label={t.footer.language} className="flex items-baseline gap-sp-xs">
      {LOCALES.map((l, i) => (
        <span key={l} className="flex items-baseline gap-sp-xs">
          {i > 0 && <span className="text-text-muted">/</span>}
          <button
            type="button"
            lang={l}
            aria-pressed={l === locale}
            onClick={() => l !== locale && setLocale(l)}
            className={l === locale ? "text-text-primary" : "text-text-secondary hover:text-text-primary"}
          >
            {NAMES[l]}
          </button>
        </span>
      ))}
    </span>
  );
}

/**
 * ヘッダー右上の言語の切り替え。ボタンは文字を使わず地球儀にする(いまの言語が読めない人にも、言語の切り替えだと分かるように)。
 * スマホ幅でも出す(ナビは下のタブバーにあり、ヘッダーの右には月と地球儀とアカウントだけが並ぶので収まる)
 */
export function LanguageMenu() {
  const { t } = useI18n();
  return (
    <Menu>
      <MenuTrigger
        aria-label={t.header.language}
        title={t.header.language}
        className="flex size-8 items-center justify-center rounded-control border border-border-subtle bg-bg-base text-text-primary transition-colors hover:bg-bg-raised"
      >
        <GlobeIcon />
      </MenuTrigger>
      <MenuContent align="end">
        <LanguageMenuItems />
      </MenuContent>
    </Menu>
  );
}

/**
 * メニューの中に並べる言語の項目(見出し「言語」つき)。
 * メニューの部品に選択式の項目が無いので、いまの言語にはチェックを付けて aria-current で伝える
 */
function LanguageMenuItems() {
  const { locale, t } = useI18n();
  const setLocale = useSetLocale();
  return (
    <MenuGroup>
      <MenuGroupLabel>{t.footer.language}</MenuGroupLabel>
      {LOCALES.map((l) => (
        <MenuItem key={l} lang={l} aria-current={l === locale ? "true" : undefined} onClick={() => l !== locale && setLocale(l)}>
          <span className="flex w-full items-center justify-between gap-sp-md">
            <span className={l === locale ? "font-medium text-accent-default" : ""}>{NAMES[l]}</span>
            <span aria-hidden="true" className={l === locale ? "text-accent-default" : "invisible"}>
              ✓
            </span>
          </span>
        </MenuItem>
      ))}
    </MenuGroup>
  );
}
