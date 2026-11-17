"use client";

import { useState } from "react";
import { ApplicationHeader } from "./application-header";
import { PrimaryNavigation } from "./primary-navigation";
import type { NavigationItem } from "./navigation";

export function ApplicationShell({ context, organization, profileName = null, profileRole = "", profilePhone = null, profileAvailable = false, navigation, children, pageTitle = "Overview", showSidebar = true, switchTo, switchOrganizationHref }: {
  context: string; organization?: string; profileName?: string | null; profileRole?: string; profilePhone?: string | null; profileAvailable?: boolean; navigation: NavigationItem[]; children: React.ReactNode; pageTitle?: string; showSidebar?: boolean; switchTo?: { label: string; href: string } | undefined; switchOrganizationHref?: string;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  return (
    <div className="application-shell" data-sidebar-collapsed={sidebarCollapsed} data-no-sidebar={!showSidebar}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      {showSidebar && <PrimaryNavigation
        context={context}
        brandName={organization ?? "BIQUEDIR"}
        items={navigation}
        desktopCollapsed={sidebarCollapsed}
        mobileOpen={mobileNavigationOpen}
        onDesktopToggle={() => setSidebarCollapsed(value => !value)}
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
        />
        <main id="main-content" className="application-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
