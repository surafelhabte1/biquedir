"use client";

import { useState } from "react";
import { ApplicationHeader } from "./application-header";
import { PrimaryNavigation } from "./primary-navigation";
import type { NavigationItem } from "./navigation";
import { useT } from "../../i18n/client";

export function ApplicationShell(props: ShellProps) {
  return <ShellLayout {...props} showLanguageSwitch />;
}

type ShellProps = {
  context: string; organization?: string; profileName?: string | null; profileRole?: string; profilePhone?: string | null; profileAvailable?: boolean; navigation: NavigationItem[]; children: React.ReactNode; pageTitle?: string; showSidebar?: boolean; switchTo?: { label: string; href: string } | undefined; switchOrganizationHref?: string; switchOrganizationLabel?: string;
};

function ShellLayout({ context, organization, profileName = null, profileRole = "", profilePhone = null, profileAvailable = false, navigation, children, pageTitle = "Overview", showSidebar = true, switchTo, switchOrganizationHref, switchOrganizationLabel, showLanguageSwitch }: ShellProps & { showLanguageSwitch: boolean }) {
  const t = useT();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  return (
    <div className="application-shell" data-sidebar-collapsed={sidebarCollapsed} data-no-sidebar={!showSidebar}>
      <a className="skip-link" href="#main-content">{t("Skip to content")}</a>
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
          switchOrganizationLabel={switchOrganizationLabel}
          showLanguageSwitch={showLanguageSwitch}
          notificationScope={context === "Platform Administration" ? "platform" : "tenant"}
        />
        <main id="main-content" className="application-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
