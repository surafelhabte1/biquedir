import {
  Ambulance,
  CalendarX2,
  Clock,
  HandHeart,
  PartyPopper,
  Receipt,
  type LucideIcon,
} from "lucide-react-native";
import type { Tone } from "@/src/components/ui/design-kit";
import {
  isOverdue,
  obligationTypeName,
  type Obligation,
  type PaymentStatus,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

/** "300" or "1,250.5" */
export const amount = (value?: string | number | null) => {
  const number = Number(value);
  return (Number.isFinite(number) ? number : 0).toLocaleString("en", {
    maximumFractionDigits: 2,
  });
};

export const toDate = (value: string) =>
  new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);

/** "Jan 5, 2027" */
export const longDate = (value: string | null) => {
  if (!value) return "—";
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

/** "Dec 31" */
export const shortDate = (value: string) => {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/** "December 2026": the month the contribution covers. */
export const periodTitle = (obligation: Obligation) => {
  const date = toDate(obligation.periodStart ?? obligation.dueDate);
  if (Number.isNaN(date.getTime())) return obligation.dueDate;
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
};

export function statusVisual(
  obligation: Obligation,
  status: PaymentStatus,
): { tone: Tone; label: string } {
  if (obligation.status === "CANCELLED")
    return {
      tone: "neutral",
      label: tr(en.edir.contributions.cancelledStatus),
    };
  if (status === "PAID")
    return { tone: "success", label: tr(en.edir.contributions.paid3) };
  if (status === "PENDING")
    return { tone: "warning", label: tr(en.edir.contributions.inReview) };
  if (isOverdue(obligation))
    return { tone: "danger", label: tr(en.edir.contributions.overdue) };
  if (status === "PARTIAL")
    return { tone: "warning", label: tr(en.edir.contributions.partial) };
  return { tone: "danger", label: tr(en.edir.contributions.unpaid) };
}

export const isLatePenalty = (obligation: Obligation) =>
  obligation.type === "PENALTY" &&
  /^Late payment penalty/i.test(obligation.reason ?? "");

/** Icon and colour for a one-time fee, by what it is for. */
export function feeVisual(obligation: Obligation): {
  icon: LucideIcon;
  tone: Tone;
} {
  if (isLatePenalty(obligation)) return { icon: Clock, tone: "danger" };
  switch (obligation.type) {
    case "PENALTY":
      return { icon: CalendarX2, tone: "warning" };
    case "ACCIDENT":
      return { icon: Ambulance, tone: "danger" };
    case "DONATION":
      return { icon: HandHeart, tone: "success" };
    case "EVENT":
      return { icon: PartyPopper, tone: "primary" };
    default:
      return { icon: Receipt, tone: "neutral" };
  }
}

/** Custom fee types store "Name: details" in the reason. */
export function feeTitle(obligation: Obligation) {
  if (isLatePenalty(obligation))
    return tr(en.edir.contributions.lateContribution);
  const custom = obligation.reason?.match(/^([^:]{1,60}):\s/)?.[1]?.trim();
  return custom || obligationTypeName(obligation.type, obligation.reason);
}

export const paidOf = (obligation: Obligation) =>
  Number(
    obligation.allocatedAmount ??
      Math.max(
        0,
        Number(obligation.amount) - Number(obligation.outstandingAmount),
      ),
  ) || 0;

/** Cancelled obligations keep their amount but nothing is owed on them. */
export const isCancelled = (obligation: Obligation) =>
  obligation.status === "CANCELLED" || obligation.status === "VOID";
