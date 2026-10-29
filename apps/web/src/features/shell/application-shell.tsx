import { ApplicationHeader } from "./application-header";
import { PrimaryNavigation } from "./primary-navigation";
import type { NavigationItem } from "./navigation";

export function ApplicationShell({ context, organization, canSwitch, switchLabel, navigation, children, pageTitle = "Overview" }: {
  context: string; organization?: string; canSwitch: boolean; switchLabel?: string; navigation: NavigationItem[]; children: React.ReactNode; pageTitle?: string;
}) {
  return <div className="application-shell"><a className="skip-link" href="#main-content">Skip to content</a><ApplicationHeader context={context} organization={organization} canSwitch={canSwitch} switchLabel={switchLabel} /><div className="application-body"><PrimaryNavigation context={context} items={navigation} /><main id="main-content" className="application-content" tabIndex={-1}>{pageTitle && <h1>{pageTitle}</h1>}{children}</main></div></div>;
}
