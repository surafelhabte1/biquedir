"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ApplicationHeader } from "./application-header";
import { ContentSkeleton } from "../../components/ui/skeleton";
import { skeletonVariantFor } from "./route-skeleton";
import { PrimaryNavigation } from "./primary-navigation";
import type { NavigationItem } from "./navigation";
import { useT } from "../../i18n/client";
import { toShortWorkspaceHref } from "../../lib/workspace-url";
import { WorkspaceLinksProvider, type WorkspaceLinks } from "./workspace-links";

const SIDEBAR_COLLAPSED_KEY = "biquedir-sidebar-collapsed";

export function ApplicationShell(props: ShellProps) {
  return <ShellLayout {...props} showLanguageSwitch />;
}

type ShellProps = {
  context: string; organization?: string; profileName?: string | null; profileRole?: string; profilePhone?: string | null; profileAvailable?: boolean; navigation: NavigationItem[]; children: React.ReactNode; pageTitle?: string; showSidebar?: boolean; switchTo?: { label: string; href: string } | undefined; switchOrganizationHref?: string; switchOrganizationLabel?: string;
  /** The user's workspace codes, so links can use the short /edir/ED_0037/... form. */
  workspaceLinks?: WorkspaceLinks;
};

const NO_WORKSPACE_LINKS: WorkspaceLinks = { codes: [] };

function ShellLayout({ context, organization, profileName = null, profileRole = "", profilePhone = null, profileAvailable = false, navigation: longNavigation, children, pageTitle = "Overview", showSidebar = true, switchTo: longSwitchTo, switchOrganizationHref: longSwitchOrganizationHref, switchOrganizationLabel, showLanguageSwitch, workspaceLinks = NO_WORKSPACE_LINKS }: ShellProps & { showLanguageSwitch: boolean }) {
  const t = useT();
  // Menu links use the short /edir/ED_0037/... form, so they match the address bar.
  const shortHref = (href: string) => toShortWorkspaceHref(href, workspaceLinks.codes, workspaceLinks.current);
  const navigation = useMemo(
    () => longNavigation.map((item) => ({ ...item, href: toShortWorkspaceHref(item.href, workspaceLinks.codes, workspaceLinks.current) })),
    [longNavigation, workspaceLinks],
  );
  const switchTo = longSwitchTo ? { ...longSwitchTo, href: shortHref(longSwitchTo.href) } : undefined;
  const switchOrganizationHref = longSwitchOrganizationHref ? shortHref(longSwitchOrganizationHref) : undefined;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Each page renders its own shell, so a page switch mounts a new one. Remember the collapsed
  // sidebar for this tab and apply it before paint, so it doesn't spring open on every page.
  useLayoutEffect(() => {
    if (sessionStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1") setSidebarCollapsed(true);
  }, []);
  function toggleSidebar() {
    setSidebarCollapsed(value => {
      sessionStorage.setItem(SIDEBAR_COLLAPSED_KEY, value ? "0" : "1");
      return !value;
    });
  }

  // While another page loads, this shell stays on screen and only the content area shows a
  // skeleton. The clicked link is known straight away, so the menu and title follow it too.
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  useEffect(() => { setPendingHref(null); }, [pathname, searchParams]);
  useEffect(() => {
    if (!pendingHref) return;
    // Give up on the placeholder if the navigation never finishes (offline, cancelled).
    const timer = window.setTimeout(() => setPendingHref(null), 20_000);
    const cancel = () => setPendingHref(null);
    window.addEventListener("popstate", cancel);
    return () => { window.clearTimeout(timer); window.removeEventListener("popstate", cancel); };
  }, [pendingHref]);
  function handleLinkClick(event: React.MouseEvent) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
    const url = new URL(anchor.href, window.location.href);
    // Only a different page: tabs, filters and pagination on the same page keep their own UI.
    if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
    setPendingHref(shortHref(url.pathname + url.search));
  }

  return (
    <WorkspaceLinksProvider value={workspaceLinks}>
    <div className="application-shell" data-sidebar-collapsed={sidebarCollapsed} data-no-sidebar={!showSidebar} onClickCapture={handleLinkClick}>
      <a className="skip-link" href="#main-content">{t("Skip to content")}</a>
      {showSidebar && <PrimaryNavigation
        context={context}
        brandName={organization ?? "BIQUEDIR"}
        items={navigation}
        desktopCollapsed={sidebarCollapsed}
        mobileOpen={mobileNavigationOpen}
        onDesktopToggle={toggleSidebar}
        pendingHref={pendingHref}
        onMobileClose={() => setMobileNavigationOpen(false)}
      />}
      <div className="application-main">
        <ApplicationHeader
          title={pageTitle || context}
          profileName={profileName}
          profileRole={profileRole}
          profilePhone={profilePhone}
          profileAvailable={profileAvailable}
          navigation={navigation}
          showMenuButton={showSidebar}
          onMenuClick={() => setMobileNavigationOpen(true)}
          switchTo={switchTo}
          switchOrganizationHref={switchOrganizationHref}
          switchOrganizationLabel={switchOrganizationLabel}
          showLanguageSwitch={showLanguageSwitch}
          notificationScope={context === "Platform Administration" ? "platform" : "tenant"}
          pendingHref={pendingHref}
        />
        <main id="main-content" className="application-content" tabIndex={-1} aria-busy={pendingHref ? true : undefined}>
          {pendingHref && <ContentSkeleton variant={skeletonVariantFor(pendingHref)} />}
          {/* The current page stays mounted (hidden) until the next one replaces it. */}
          <div className="application-page" style={{ display: pendingHref ? "none" : "contents" }}>{children}</div>
        </main>
      </div>
    </div>
    </WorkspaceLinksProvider>
  );
}
