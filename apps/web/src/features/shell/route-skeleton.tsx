import type { ContentSkeletonVariant } from "../../components/ui/skeleton";

// Last path segment -> the shape of the page being opened.
const FORM_PAGES = new Set(["settings", "amount-settings", "configuration", "add-penalty-fee", "family", "rules", "notification-templates"]);
const CARD_PAGES = new Set(["organizations", "subscription", "available-plans", "cycles", "draw", "welcome"]);
const DASHBOARD_PAGES = new Set(["edir", "equb", "platform"]);

/** Which content skeleton to show while the page at this link loads. */
export function skeletonVariantFor(href: string): ContentSkeletonVariant {
  const path = href.split("?")[0]!;
  // Short workspace dashboard: /edir/ED_0037 or /equb/EQ-0001.
  if (/^\/(?:edir|equb)\/[^/]+\/?$/.test(path)) return "dashboard";
  const last = path.split("/").filter(Boolean).pop() ?? "";
  if (DASHBOARD_PAGES.has(last)) return "dashboard";
  if (FORM_PAGES.has(last)) return "form";
  if (CARD_PAGES.has(last)) return "cards";
  return "table";
}
