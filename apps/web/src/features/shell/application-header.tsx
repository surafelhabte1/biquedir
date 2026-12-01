"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ProfileDropdown } from "./profile-dropdown";
import type { NavigationItem } from "./navigation";
import { useLocale, useT } from "../../i18n/client";
import { LanguageSwitch } from "../../i18n/language-switch";

const ETHIOPIAN_WEEKDAYS = [
  "Ehud",
  "Segno",
  "Maksegno",
  "Rebue",
  "Hamus",
  "Arb",
  "Kidame",
] as const;

const AMHARIC_WEEKDAYS = ["እሑድ", "ሰኞ", "ማክሰኞ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ"] as const;

export function ApplicationHeader({ title, profileName, profileRole, profilePhone, profileAvailable, navigation, showMenuButton = true, onMenuClick, switchTo, switchOrganizationHref, showLanguageSwitch = false }: { title: string; profileName?: string | null; profileRole: string; profilePhone: string | null; profileAvailable: boolean; navigation: NavigationItem[]; showMenuButton?: boolean; onMenuClick: () => void; switchTo?: { label: string; href: string }; switchOrganizationHref?: string; showLanguageSwitch?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Several tabs can share a route and differ only by query (e.g. Overview vs History both
  // open the cycles view, with/without a cycle). Match on path AND query, and let the most
  // specific item win, so the header shows the right tab instead of always the first one.
  const activeTitle = (() => {
    const matches = navigation.filter((item) => {
      const [path, qs] = item.href.split("?");
      if (pathname !== path) return false;
      const params = new URLSearchParams(qs ?? "");
      for (const [key, value] of params) {
        if (searchParams.get(key) !== value) return false;
      }
      return true;
    });
    const specificity = (item: NavigationItem) => [...new URLSearchParams(item.href.split("?")[1] ?? "")].length;
    matches.sort((a, b) => specificity(b) - specificity(a));
    return matches[0]?.label ?? title;
  })();
  const [dateLabel, setDateLabel] = useState("");

  useEffect(() => {
    const weekdays = locale === "am" ? AMHARIC_WEEKDAYS : ETHIOPIAN_WEEKDAYS;
    const formatter = new Intl.DateTimeFormat(locale === "am" ? "am-ET-u-ca-ethiopic" : "en-ET-u-ca-ethiopic", {
      calendar: "ethiopic",
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
    const now = new Date();
    setDateLabel(
      formatter
        .formatToParts(now)
        .filter((part) => part.type !== "era")
        .map((part) =>
          part.type === "weekday"
            ? weekdays[now.getDay()]
            : part.value,
        )
        .join("")
        .replace(/\s+/g, " ")
        .trim(),
    );
  }, [locale]);

  return (
    <header className="application-header">
      <div className="header-title-group">
        {showMenuButton && <button className="mobile-navigation-toggle" type="button" aria-label={t("Open sidebar")} onClick={onMenuClick}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>}
        <div className="header-title-copy">
          <h1>{t(activeTitle)}</h1>
          {dateLabel && <time className="header-date">{dateLabel}</time>}
        </div>
      </div>
      <div className="header-actions">
        {showLanguageSwitch && <LanguageSwitch />}
        {switchTo && <a className="header-switch-link" href={switchTo.href}>{t(switchTo.label)}</a>}
        <ProfileDropdown
          name={profileName}
          phone={profileAvailable ? profilePhone : null}
          role={profileRole}
          switchOrganizationHref={switchOrganizationHref}
        />
      </div>
    </header>
  );
}
