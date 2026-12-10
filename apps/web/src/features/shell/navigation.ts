import type { Translate } from "../../i18n/translate";

export interface NavigationItem {
  label: string;
  /** Optional member-specific Amharic wording while keeping the English label unchanged. */
  amLabel?: string;
  href: string;
  icon: "dashboard" | "people" | "book" | "calendar" | "payments" | "users" | "settings" | "contribution" | "payout" | "expense" | "income" | "support" | "amounts" | "history" | "rotation";
  group?: string;
  profileOnly?: boolean;
}

export function navigationLabel(item: NavigationItem, t: Translate) {
  return t.locale === "am" && item.amLabel ? item.amLabel : t(item.label);
}
