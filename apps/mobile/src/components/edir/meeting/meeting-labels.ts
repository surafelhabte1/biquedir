import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const meetingTypes = {
  GENERAL_ASSEMBLY: en.edir.meeting.generalAssembly,
  COMMITTEE: en.edir.meeting.committee,
  SPECIAL: en.edir.meeting.specialMeeting,
  OTHER: en.edir.meeting.other,
} as const;

const meetingStatuses = {
  SCHEDULED: en.edir.meeting.scheduled,
  HELD: en.edir.meeting.held,
  CLOSED: en.edir.meeting.statusClosed,
  CANCELLED: en.edir.meeting.statusCancelled,
} as const;

const decisionTypes = {
  GENERAL: en.edir.governance.decisionTypes.general,
  RESOLUTION: en.edir.governance.decisionTypes.resolution,
  POLICY: en.edir.governance.decisionTypes.policy,
  FINANCIAL: en.edir.governance.decisionTypes.financial,
  MEMBERSHIP: en.edir.governance.decisionTypes.membership,
  OTHER: en.edir.governance.decisionTypes.other,
} as const;

export function meetingTypeLabel(value: string) {
  const key = meetingTypes[value as keyof typeof meetingTypes];
  return key ? i18n.t(translateKey(key)) : value.replaceAll("_", " ");
}

export function meetingStatusLabel(value: string) {
  const key = meetingStatuses[value as keyof typeof meetingStatuses];
  return key ? i18n.t(translateKey(key)) : value.replaceAll("_", " ");
}

export function decisionTypeLabel(value: string) {
  const key = decisionTypes[value as keyof typeof decisionTypes];
  return key ? i18n.t(translateKey(key)) : value.replaceAll("_", " ");
}
