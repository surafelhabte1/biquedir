"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ProfileDropdown } from "./profile-dropdown";
import type { NavigationItem } from "./navigation";

const ETHIOPIAN_WEEKDAYS = [
  "Ehud",
  "Segno",
  "Maksegno",
  "Rebue",
  "Hamus",
  "Arb",
  "Kidame",
] as const;

export function ApplicationHeader({ title, profileName, profileRole, profilePhone, profileAvailable, navigation, showMenuButton = true, onMenuClick, switchTo, switchOrganizationHref }: { title: string; profileName?: string | null; profileRole: string; profilePhone: string | null; profileAvailable: boolean; navigation: NavigationItem[]; showMenuButton?: boolean; onMenuClick: () => void; switchTo?: { label: string; href: string }; switchOrganizationHref?: string }) {
  const pathname = usePathname();
  const activeTitle = navigation.find((item) => pathname === item.href.split("?")[0])?.label ?? title;
  const [dateLabel, setDateLabel] = useState("");

  useEffect(() => {
    const formatter = new Intl.DateTimeFormat("en-ET-u-ca-ethiopic", {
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
            ? ETHIOPIAN_WEEKDAYS[now.getDay()]
            : part.value,
        )
        .join("")
        .replace(/\s+/g, " ")
        .trim(),
    );
  }, []);

  return (
    <header className="application-header">
      <div className="header-title-group">
        {showMenuButton && <button className="mobile-navigation-toggle" type="button" aria-label="Open sidebar" onClick={onMenuClick}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>}
        <div className="header-title-copy">
          <h1>{activeTitle}</h1>
          {dateLabel && <time className="header-date">{dateLabel}</time>}
        </div>
      </div>
      <div className="header-actions">
        {switchTo && <a className="header-switch-link" href={switchTo.href}>{switchTo.label}</a>}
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
