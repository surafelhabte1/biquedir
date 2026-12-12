"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/client";
import {
  DEFAULT_PRIMARY_THEME, DEFAULT_SIDEBAR_THEME, PRIMARY_THEMES, PRIMARY_THEME_COOKIE, SIDEBAR_THEMES, SIDEBAR_THEME_COOKIE, THEME_CHANGE_EVENT,
  toPrimaryTheme, toSidebarTheme, type PrimaryTheme, type SidebarTheme,
} from "../../theme/theme-options";

/** Header menu for the primary colour and the sidebar background. Saved on this browser for a year. */
export function ThemeSwitch() {
  const t = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [primary, setPrimary] = useState<PrimaryTheme>(DEFAULT_PRIMARY_THEME);
  const [sidebar, setSidebar] = useState<SidebarTheme>(DEFAULT_SIDEBAR_THEME);

  // The server already put the saved theme on <html>; read it back from there.
  useEffect(() => {
    setPrimary(toPrimaryTheme(document.documentElement.dataset.primary));
    setSidebar(toSidebarTheme(document.documentElement.dataset.sidebar));
  }, []);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function apply(name: "primary" | "sidebar", cookie: string, value: string) {
    document.documentElement.dataset[name] = value;
    document.cookie = `${cookie}=${value}; path=/; max-age=31536000; samesite=lax`;
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }

  function choosePrimary(value: PrimaryTheme) {
    setPrimary(value);
    apply("primary", PRIMARY_THEME_COOKIE, value);
  }

  function chooseSidebar(value: SidebarTheme) {
    setSidebar(value);
    apply("sidebar", SIDEBAR_THEME_COOKIE, value);
  }

  const isDefault = primary === DEFAULT_PRIMARY_THEME && sidebar === DEFAULT_SIDEBAR_THEME;

  return (
    <div ref={rootRef} className="theme-switch">
      <button
        type="button"
        className="theme-switch-trigger"
        aria-label={t("Theme")}
        title={t("Theme")}
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4c0-4.5-4-8.2-9-8.2Z" />
          <circle cx="7.5" cy="11" r="1.2" />
          <circle cx="10.5" cy="7.2" r="1.2" />
          <circle cx="15" cy="7.6" r="1.2" />
        </svg>
        <span className="theme-switch-dot" aria-hidden="true" />
      </button>
      {open && <div className="theme-switch-menu" role="dialog" aria-label={t("Theme")}>
        <div className="theme-switch-section">
          <p className="theme-switch-heading" id="theme-switch-primary">{t("Primary color")}</p>
          <div className="theme-switch-swatches" role="group" aria-labelledby="theme-switch-primary">
            {PRIMARY_THEMES.map(theme => <button
              key={theme.id}
              type="button"
              className="theme-switch-swatch"
              aria-pressed={primary === theme.id}
              aria-label={t(theme.label)}
              title={t(theme.label)}
              style={{ "--swatch": theme.swatch } as React.CSSProperties}
              onClick={() => choosePrimary(theme.id)}
            />)}
          </div>
        </div>
        <div className="theme-switch-section">
          <p className="theme-switch-heading" id="theme-switch-sidebar">{t("Sidebar")}</p>
          <div className="theme-switch-sidebars" role="group" aria-labelledby="theme-switch-sidebar">
            {SIDEBAR_THEMES.map(theme => <button
              key={theme.id}
              type="button"
              className={`theme-switch-sidebar theme-switch-sidebar--${theme.id}`}
              aria-pressed={sidebar === theme.id}
              style={theme.swatch ? { "--swatch": theme.swatch } as React.CSSProperties : undefined}
              onClick={() => chooseSidebar(theme.id)}
            >
              <span className="theme-switch-sidebar-preview" aria-hidden="true"><span /><span /><span /></span>
              <span className="theme-switch-sidebar-label">{t(theme.label)}</span>
            </button>)}
          </div>
        </div>
        <button
          type="button"
          className="theme-switch-reset"
          disabled={isDefault}
          onClick={() => { choosePrimary(DEFAULT_PRIMARY_THEME); chooseSidebar(DEFAULT_SIDEBAR_THEME); }}
        >
          {t("Reset to default")}
        </button>
      </div>}
    </div>
  );
}
