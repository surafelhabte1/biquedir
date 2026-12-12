"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ProfileDropdown } from "./profile-dropdown";
import { navigationLabel, type NavigationItem } from "./navigation";
import { useLocale, useT } from "../../i18n/client";
import { formatEthiopian } from "../../i18n/ethiopian";
import { LanguageSwitch } from "../../i18n/language-switch";
import { NotificationBell } from "./notification-bell";
import { ThemeSwitch } from "./theme-switch";


export function ApplicationHeader({ title, profileName, profileRole, profilePhone, profileAvailable, navigation, showMenuButton = true, onMenuClick, switchTo, switchOrganizationHref, switchOrganizationLabel, showLanguageSwitch = false, notificationScope = "tenant", pendingHref = null }: { title: string; profileName?: string | null; profileRole: string; profilePhone: string | null; profileAvailable: boolean; navigation: NavigationItem[]; showMenuButton?: boolean; onMenuClick: () => void; switchTo?: { label: string; href: string }; switchOrganizationHref?: string; switchOrganizationLabel?: string; showLanguageSwitch?: boolean; notificationScope?: "tenant" | "platform"; pendingHref?: string | null }) {
  const t = useT();
  const locale = useLocale();
  const currentPathname = usePathname();
  const currentSearchParams = useSearchParams();
  // While another page loads, the title already follows the link that was clicked.
  const [pendingPath, pendingQuery] = pendingHref ? pendingHref.split("?") : [];
  const pathname = pendingHref ? pendingPath! : currentPathname;
  const searchParams = pendingHref ? new URLSearchParams(pendingQuery ?? "") : currentSearchParams;
  // Several tabs can share a route and differ only by query (e.g. Overview vs History both
  // open the cycles view, with/without a cycle). Match on path AND query, and let the most
  // specific item win, so the header shows the right tab instead of always the first one.
  const activeItem = (() => {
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
    return matches[0];
  })();
  const [dateLabel, setDateLabel] = useState("");

  useEffect(() => {
    const updateDate = () => setDateLabel(formatEthiopian(new Date(), locale, "weekdayDate"));
    updateDate();
    const timer = window.setInterval(updateDate, 60_000);
    return () => window.clearInterval(timer);
  }, [locale]);

  return (
    <header className="application-header">
      <div className="header-title-group">
        {showMenuButton && <button className="mobile-navigation-toggle" type="button" aria-label={t("Open sidebar")} onClick={onMenuClick}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>}
        <div className="header-title-copy">
          <h1>{activeItem ? navigationLabel(activeItem, t) : t(title)}</h1>
          {dateLabel && <time className="header-date">{dateLabel}</time>}
        </div>
      </div>
      <div className="header-actions">
        <ThemeSwitch />
        {showLanguageSwitch && <LanguageSwitch />}
        <NotificationBell scope={notificationScope} />
        {switchTo && <a className="header-switch-link" href={switchTo.href} aria-label={t(switchTo.label)} title={t(switchTo.label)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 7h12l-3-3M17 17H5l3 3" /></svg>
          <span aria-hidden="true">{switchTo.label.replace(/^Switch to\s*/i, "")}</span>
        </a>}
        <ProfileDropdown
          name={profileName}
          phone={profileAvailable ? profilePhone : null}
          role={profileRole}
          switchOrganizationHref={switchOrganizationHref}
          switchOrganizationLabel={switchOrganizationLabel}
        />
      </div>
    </header>
  );
}
