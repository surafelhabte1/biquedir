"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { SignOutButton } from "../auth/sign-out-button";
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

export function ApplicationHeader({ title, profileRole, profilePhone, profileAvailable, navigation, canSwitch, switchLabel = "Switch organization or product", switchTo, showMenuButton = true, onMenuClick }: { title: string; profileRole: string; profilePhone: string | null; profileAvailable: boolean; navigation: NavigationItem[]; canSwitch: boolean; switchLabel?: string; switchTo?: { label: string; href: string }; showMenuButton?: boolean; onMenuClick: () => void }) {
  const pathname = usePathname();
  const activeTitle = navigation.find((item) => pathname === item.href.split("?")[0])?.label ?? title;
  const profileSettings = navigation.find((item) => item.profileOnly);
  const [dateLabel, setDateLabel] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!profileOpen) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target)) setProfileOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setProfileOpen(false);
        profileButtonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileOpen]);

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
        {switchTo && <a className="ui-button ui-button--secondary header-switch" href={switchTo.href}>{switchTo.label}</a>}
        <div className="profile-menu" ref={profileMenuRef}>
          <button
            ref={profileButtonRef}
            className="profile-menu-trigger"
            type="button"
            aria-label="Profile options"
            aria-expanded={profileOpen}
            aria-controls="profile-menu-panel"
            title="Profile options"
            onClick={() => setProfileOpen((open) => !open)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 20c.8-3.4 3.2-5.2 7-5.2s6.2 1.8 7 5.2" />
            </svg>
          </button>
          {profileOpen && <div id="profile-menu-panel" className="profile-menu-panel" role="group" aria-label="Profile actions">
            <div className="profile-menu-identity">
              <span className="profile-menu-role">{profileRole}</span>
              <span className="profile-menu-phone">{profileAvailable ? profilePhone ?? "Not set" : "Unavailable"}</span>
            </div>
            {profileSettings && <a href={profileSettings.href} onClick={() => setProfileOpen(false)}>Tenant settings</a>}
            {canSwitch && <a href="/contexts" onClick={() => setProfileOpen(false)}>{switchLabel}</a>}
            <div className="profile-menu-signout"><SignOutButton /></div>
          </div>}
        </div>
      </div>
    </header>
  );
}
