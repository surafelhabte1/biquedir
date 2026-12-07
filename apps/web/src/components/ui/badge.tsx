import { T } from "../../i18n/t";

const TONE: Record<string, string> = {
  ACTIVE: "success", PAID: "success", FINISHED: "success", APPROVED: "success", READY_TO_PAY: "success",
  UNPAID: "warning", AWAITING_SIGNATURES: "warning", PENDING: "warning", SETUP: "warning", MISSED: "warning",
  PART_PAID: "info", IN_REVIEW: "info", PARTIALLY_PAID: "info",
  TOP_UP_DUE: "warning",
};

const LABEL: Record<string, string> = {
  PART_PAID: "Part paid",
  TOP_UP_DUE: "Additional payment due",
  READY_TO_PAY: "Ready to pay",
  AWAITING_SIGNATURES: "Awaiting signatures",
  IN_REVIEW: "In review",
  PARTIALLY_PAID: "Part paid",
  NOT_SCHEDULED: "Not scheduled",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = TONE[status] ?? "neutral";
  const text = label ?? LABEL[status] ?? status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " ");
  return <span data-slot="badge" className={`ui-badge ui-badge--${tone}`}><T text={text} /></span>;
}
