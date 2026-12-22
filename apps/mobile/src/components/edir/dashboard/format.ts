// Formatting helpers for the Edir dashboard - mirrors
// apps/web/src/features/edir/demo-dashboard.tsx.
import { useTheme } from "react-native-paper";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { statusColors as darkStatusColors } from "@/src/themes/dark-theme";
import { statusColors as lightStatusColors } from "@/src/themes/light-theme";

export function money(value?: string | number | null, includeCurrency = true) {
  const amount = Number(value);
  const formattedAmount =
    Number.isFinite(amount)
      ? amount.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : "0.00";
  return includeCurrency ? `ETB ${formattedAmount}` : formattedAmount;
}

export function formatDate(value?: string | null) {
  if (!value) return "-";
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "Africa/Addis_Ababa" }).format(date)
    : value;
}

export function meetingDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Africa/Addis_Ababa",
      }).format(date)
    : "Unavailable";
}

export function financialMonth(value: string) {
  const date = new Date(`${value}-01T00:00:00.000Z`);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(date)
    : value;
}

export const roleLabel = (role: string) =>
  role === "MEMBER"
    ? i18n.t(translateKey(en.equb.member.member))
    : role.charAt(0) + role.slice(1).toLowerCase();

export const typeLabel = (value: string) =>
  value.replaceAll("_", " ").toLowerCase().replace(/^\w/, (char) => char.toUpperCase());

export type DashboardTone = "blue" | "violet" | "amber" | "green";

// Accent colours for metric tiles and attention badges, theme-aware.
export function useToneColors(tone: DashboardTone) {
  const theme = useTheme();
  const status = theme.dark ? darkStatusColors : lightStatusColors;
  switch (tone) {
    case "violet":
      return { bg: status.admin.bgColor, fg: status.admin.textColor };
    case "amber":
      return { bg: status.warning.bgColor, fg: status.warning.textColor };
    case "green":
      return { bg: status.success.bgColor, fg: status.success.textColor };
    default:
      return { bg: theme.colors.primaryContainer, fg: theme.colors.onPrimaryContainer };
  }
}
