"use client";

import { useState } from "react";
import { ApplicationHeader } from "./application-header";
import { PrimaryNavigation } from "./primary-navigation";
import type { NavigationItem } from "./navigation";
import { I18nProvider, useT } from "../../i18n/client";

/**
 * `englishOnly` keeps a section (Platform Administration) in English and hides
 * the language switch, whatever language the browser has chosen.
 */
export function ApplicationShell({ englishOnly = false, ...props }: ShellProps & { englishOnly?: boolean }) {
  if (englishOnly) return <I18nProvider locale="en"><div lang="en" className="language-scope"><ShellLayout {...props} showLanguageSwitch={false} /></div></I18nProvider>;
  return <ShellLayout {...props} showLanguageSwitch />;
}

type ShellProps = {
  context: string; organization?: string; profileName?: string | null; profileRole?: string; profilePhone?: string | null; profileAvailable?: boolean; navigation: NavigationItem[]; children: React.ReactNode; pageTitle?: string; showSidebar?: boolean; switchTo?: { label: string; href: string } | undefined; switchOrganizationHref?: string;
};

function ShellLayout({ context, organization, profileName = null, profileRole = "", profilePhone = null, profileAvailable = false, navigation, children, pageTitle = "Overview", showSidebar = true, switchTo, switchOrganizationHref, showLanguageSwitch }: ShellProps & { showLanguageSwitch: boolean }) {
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
          showLanguageSwitch={showLanguageSwitch}
        />
        <main id="main-content" className="application-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
