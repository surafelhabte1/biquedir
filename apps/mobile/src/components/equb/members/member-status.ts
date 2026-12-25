import type { Tone } from "@/src/components/ui/design-kit";
import type { EqubParticipation } from "./types";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";

export const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

// Payout progress shown on the right of each row; members who left show "Left".
export function memberStatus(member: EqubParticipation): {
  label: string;
  tone: Tone;
} {
  if (member.currentStatus !== "ACTIVE") {
    return { label: tr(en.equb.members.statusLeft), tone: "danger" };
  }
  switch (member.payoutStatus) {
    case "PAID":
      return { label: tr(en.equb.members.statusPaidOut), tone: "success" };
    case "PARTIALLY_PAID":
      return { label: tr(en.equb.members.statusPartPaid), tone: "primary" };
    case "AUTHORIZED":
      return { label: tr(en.equb.members.statusAwaiting), tone: "warning" };
    case "ORDER_ASSIGNED":
      return { label: tr(en.equb.members.orderAssigned), tone: "primary" };
    default:
      return { label: tr(en.equb.members.statusPending), tone: "neutral" };
  }
}
