"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { navigationLabel, type NavigationItem } from "./navigation";
import { useT } from "../../i18n/client";

function NavigationIcon({ name }: { name: NavigationItem["icon"] }) {
  const paths: Record<NavigationItem["icon"], React.ReactNode> = {
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="5" rx="1.5" /><rect x="13" y="10" width="8" height="11" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /></>,
    people: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    book: <><path d="M12 7v14" /><path d="M3 18V5a2 2 0 0 1 2-2h3a4 4 0 0 1 4 4 4 4 0 0 1 4-4h3a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-4a3 3 0 0 0-3 2 3 3 0 0 0-3-2H5a2 2 0 0 1-2-2Z" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /><path d="m9 16 2 2 4-4" /></>,
    payments: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 8v6M23 11h-6" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" transform="translate(-1 -1)" /></>,
    contribution: <><circle cx="12" cy="12" r="8" /><path d="M12 8v8M9.5 10a2.5 2 0 0 1 2.5-1.5c1.4 0 2.2.7 2.2 1.6 0 2-4.4 1-4.4 3 0 .9.9 1.6 2.2 1.6a2.5 2 0 0 0 2.5-1.5" /></>,
    payout: <><path d="M3 7h13a2 2 0 0 1 2 2v1" /><path d="M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H8" /><circle cx="16" cy="14" r="1.5" /></>,
    expense: <><path d="M6 2h9l3 3v17l-2.5-1.5L13 22l-2.5-1.5L8 22l-2-1.5V2Z" /><path d="M9 7h6M9 11h6M9 15h4" /></>,
    income: <><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" /></>,
    support: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /><path d="M12 18s-3-1.8-3-3.7a1.8 1.8 0 0 1 3-1.2 1.8 1.8 0 0 1 3 1.2C15 16.2 12 18 12 18Z" /></>,
    amounts: <><path d="M12 3v18M5 8h14M8 21h8" /><path d="m7 8-3 6a3 3 0 0 0 6 0L7 8ZM17 8l-3 6a3 3 0 0 0 6 0l-3-6Z" /></>,
    history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
    rotation: <><path d="M20 7h-6V1" /><path d="M4 17h6v6" /><path d="M5.6 8A7 7 0 0 1 18 5l2 2M4 17l2 2a7 7 0 0 0 12.4-3" /></>,
  };

  return <svg className="navigation-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[name]}</svg>;
}

export function PrimaryNavigation({ context, brandName, items, desktopCollapsed, mobileOpen, onDesktopToggle, onMobileClose, pendingHref = null }: { pendingHref?: string | null; context: string; brandName: string; items: NavigationItem[]; desktopCollapsed: boolean; mobileOpen: boolean; onDesktopToggle: () => void; onMobileClose: () => void }) {
  const t = useT();
  const currentPathname = usePathname();
  const currentSearch = useSearchParams();
  // While another page loads, the clicked item is already the highlighted one.
  const [pendingPath, pendingQuery] = pendingHref ? pendingHref.split("?") : [];
  const pathname = pendingHref ? pendingPath! : currentPathname;
  const currentCycle = pendingHref ? new URLSearchParams(pendingQuery ?? "").get("cycle") : currentSearch.get("cycle");

  // Match on path plus the cycle query, so "All cycles" and the per-cycle items don't both light up.
  function isActive(href: string) {
    const [path, queryString] = href.split("?");
    if (pathname !== path) return false;
    const itemCycle = queryString ? new URLSearchParams(queryString).get("cycle") : null;
    return itemCycle === currentCycle;
  }

  const visible = items.filter(item => !item.profileOnly);
  const ungrouped = visible.filter(item => !item.group);
  const groups = [...new Set(visible.filter(item => item.group).map(item => item.group as string))];

  const renderItem = (item: NavigationItem) => {
    const label = navigationLabel(item, t);
    return (
    <li key={item.href}>
      <Link href={item.href} title={label} aria-label={label} aria-current={isActive(item.href) ? "page" : undefined} onClick={onMobileClose}>
        <NavigationIcon name={item.icon} /><span className="navigation-label">{label}</span>
      </Link>
    </li>
    );
  };

  return (
    <>
      {mobileOpen && <button className="sidebar-backdrop" type="button" aria-label={t("Close sidebar")} onClick={onMobileClose} />}
      <aside className="primary-navigation" data-mobile-open={mobileOpen} data-desktop-collapsed={desktopCollapsed}>
        <div className="sidebar-brand">
          <Link href="/" title={brandName} className="sidebar-brand-copy">
            <span className="brand-mark" aria-hidden="true">B</span>
            <span className="sidebar-brand-text">
              <span className="sidebar-platform-name">{brandName}</span>
              <span className="sidebar-context">{t(context)}</span>
            </span>
          </Link>
          <button className="desktop-navigation-toggle" type="button" aria-label={desktopCollapsed ? t("Expand sidebar") : t("Collapse sidebar")} aria-expanded={!desktopCollapsed} title={desktopCollapsed ? t("Expand sidebar") : t("Collapse sidebar")} onClick={onDesktopToggle}>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 4v16" />
              {desktopCollapsed ? <path d="m14 9 3 3-3 3" /> : <path d="m15 15-3-3 3-3" />}
            </svg>
          </button>
        </div>
        <nav className="sidebar-navigation" aria-label={t("{context} primary navigation", { context: t(context) })}>
          {ungrouped.length > 0 && <ul>{ungrouped.map(renderItem)}</ul>}
          {groups.map(group => (
            <div className="sidebar-group" key={group}>
              <p className="sidebar-group-label">{t(group)}</p>
              <ul>{visible.filter(item => item.group === group).map(renderItem)}</ul>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
