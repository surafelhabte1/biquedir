"use client";

import { useState } from "react";
import { ApplicationHeader } from "./application-header";
import { PrimaryNavigation } from "./primary-navigation";
import type { NavigationItem } from "./navigation";

export function ApplicationShell({ context, organization, profileRole, profilePhone, profileAvailable, canSwitch, switchLabel, navigation, children, pageTitle = "Overview" }: {
  context: string; organization?: string; profileRole: string; profilePhone: string | null; profileAvailable: boolean; canSwitch: boolean; switchLabel?: string; navigation: NavigationItem[]; children: React.ReactNode; pageTitle?: string;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  return (
    <div className="application-shell" data-sidebar-collapsed={sidebarCollapsed}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <PrimaryNavigation
        context={context}
        brandName={organization ?? "BIQUEDIR"}
        items={navigation}
        desktopCollapsed={sidebarCollapsed}
        mobileOpen={mobileNavigationOpen}
        onDesktopToggle={() => setSidebarCollapsed(value => !value)}
        onMobileClose={() => setMobileNavigationOpen(false)}
      />
      <div className="application-main">
        <ApplicationHeader
          title={pageTitle || context}
          profileRole={profileRole}
          profilePhone={profilePhone}
          profileAvailable={profileAvailable}
          navigation={navigation}
          canSwitch={canSwitch}
          switchLabel={switchLabel}
          onMenuClick={() => setMobileNavigationOpen(true)}
        />
        <main id="main-content" className="application-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
