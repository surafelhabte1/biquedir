import { equbPath } from "./presentation";
import type { NavigationItem } from "../shell/navigation";

export function equbNavigation(tenantId: string, workspaceId?: string, cycleId?: string, viewingFinishedCycle = false): NavigationItem[] {
  const settings: NavigationItem = {
    label: "Tenant settings",
    href: `/workspace/${encodeURIComponent(tenantId)}/equb/settings`,
    icon: "settings",
    group: "Administration",
    profileOnly: true,
  };
  const supportAccess: NavigationItem = {
    label: "Support access",
    href: `/workspace/${encodeURIComponent(tenantId)}/equb/support-access${workspaceId ? `?equb=${encodeURIComponent(workspaceId)}` : ""}`,
    icon: "support",
    group: "Administration",
  };
  const subscription: NavigationItem = {
    label: "Subscription",
    href: `/workspace/${encodeURIComponent(tenantId)}/equb/subscription${workspaceId ? `?equb=${encodeURIComponent(workspaceId)}` : ""}`,
    icon: "payments",
    group: "Administration",
  };

  if (cycleId) {
    const link = (view: Parameters<typeof equbPath>[1], label: string, icon: NavigationItem["icon"], group?: string): NavigationItem =>
      ({ label, href: equbPath(tenantId, view, workspaceId, cycleId), icon, group });
    return [
      link("cycles", "Overview", "dashboard", "Operations"),
      link("savings", "Collections", "payments", "Operations"),
      link("draw", "Draw", "calendar", "Operations"),
      link("payouts", "Payout", "payout", "Operations"),
      link("income", "Income", "income", "Operations"),
      link("expenses", "Expenses", "expense", "Operations"),
      link("reconcile", "Reconcile and close", "amounts", "Operations"),
      link("configuration", "Setup", "settings", "Manage"),
      link("participants", "Members", "people", "Manage"),
      link("rules", "Bylaws", "book", "Manage"),
      link("audit-log", "Audit log", "book", "Manage"),
      subscription,
      { ...supportAccess, group: "Manage" },
      // History sits last in the menu, with nothing below it. When reviewing a finished cycle,
      // carry a "finished" marker (so History offers a way back to the live EQUB) and keep that
      // same cycle out of the history cards — the operator is already viewing it.
      { label: "Finished EQUB", href: equbPath(tenantId, "cycles", workspaceId, undefined, viewingFinishedCycle ? "finished" : undefined, viewingFinishedCycle ? cycleId : undefined), icon: "calendar", group: "Manage" },
      settings,
    ];
  }

  return [
    { label: "Overview", href: equbPath(tenantId, "overview", workspaceId), icon: "dashboard" },
    { label: "Finished EQUB", href: equbPath(tenantId, "cycles", workspaceId), icon: "calendar", group: "Operations" },
    { label: "Bylaws", href: equbPath(tenantId, "rules", workspaceId), icon: "book", group: "Administration" },
    { label: "Audit log", href: equbPath(tenantId, "audit-log", workspaceId), icon: "book", group: "Administration" },
    subscription,
    ...(workspaceId ? [supportAccess] : []),
    settings,
  ];
}
