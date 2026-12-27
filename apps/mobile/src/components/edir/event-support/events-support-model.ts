import type { SearchableListItem } from "@/src/components/common/workspace-members";

export type EventPerson = {
  userId: string;
  name: string;
  relationship: string;
  reported?: boolean;
};

export type EventMembership = {
  membershipId: string;
  memberNumber: string;
  memberName: string;
  currentHeadName?: string | null;
  workspaceName?: string;
  people: EventPerson[];
  /** Member portal: false when this account is not the current household head. */
  canReport?: boolean;
};

export type DeathEvent = {
  eventId: string;
  membershipId: string | null;
  subjectUserId: string;
  canRemove?: boolean;
  memberNumber: string;
  memberName?: string;
  householdNameWhenRecorded?: string | null;
  subjectName: string;
  dateOfDeath: string | null;
  description?: string | null;
  reportedAt: string;
  status: string;
};

export type SupportCase = {
  caseId: string;
  eventId: string | null;
  membershipId: string;
  memberNumber: string;
  memberName?: string;
  subjectName: string;
  benefitType: string;
  eligibilityStatus: string;
  status: string;
  openedAt: string;
  paidAmount?: string;
  remainingAmount?: string;
  approval: {
    decision: string;
    amount: string | null;
    currency: string;
    note?: string | null;
  } | null;
  fulfillments: {
    type: string;
    amount: string | null;
    currency: string;
    date: string | null;
    status: string;
    reference: string | null;
    paymentMethod?: string;
    evidence?: {
      fileId: string;
      filename: string;
      mediaType: string;
    } | null;
  }[];
};

export type EventAssistance = {
  eventId: string;
  assignmentId: string;
  membershipId: string;
  memberNumber: string;
  memberName: string;
  assignmentRole?: "COORDINATOR" | "MEMBER";
  activityType: string;
  scheduledDate: string | null;
  createdAt: string;
  note: string | null;
  status: string;
};

export type BenefitPageData = {
  serverDate?: string;
  permissions?: {
    canCancelReports?: boolean;
  };
  memberships: EventMembership[];
  events: DeathEvent[];
  cases: SupportCase[];
  eventAssistance?: EventAssistance[];
  amountSettings?: {
    supportAmounts: Record<string, string>;
    customSupportAmounts?: { id: string; name: string; amount: string }[];
  };
};

export type BenefitMemberSearchPage = {
  page: number;
  pageSize: number;
  total: number;
  memberships: EventMembership[];
};

export type EventGroup = SearchableListItem & {
  kind: "EVENT_GROUP";
  membershipId: string | null;
  memberNumber: string;
  eventCount: number;
  events: DeathEvent[];
};

export type SupportCaseRow = SearchableListItem &
  SupportCase & { kind: "SUPPORT_CASE" };

export const formatLabel = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLocaleLowerCase()
    .split(" ")
    .map((word) => (word ? word[0]!.toLocaleUpperCase() + word.slice(1) : word))
    .join(" ");

export function configuredSupportAmount(
  event: DeathEvent | undefined,
  memberships: EventMembership[],
  amountSettings: BenefitPageData["amountSettings"],
) {
  const member = memberships.find(
    (item) => item.membershipId === event?.membershipId,
  );
  const relationship =
    member?.people.find((person) => person.userId === event?.subjectUserId)
      ?.relationship ?? "HEAD_OF_HOUSEHOLD";
  if (relationship.startsWith("CUSTOM_SUPPORT:")) {
    const customId = relationship.slice("CUSTOM_SUPPORT:".length);
    return Number(
      amountSettings?.customSupportAmounts?.find((item) => item.id === customId)
        ?.amount ?? 0,
    );
  }

  return Number(
    amountSettings?.supportAmounts[relationship] ??
      amountSettings?.supportAmounts.HEAD_OF_HOUSEHOLD ??
      0,
  );
}

export function reportHasFinancialSupport(
  data: BenefitPageData,
  eventId: string,
) {
  return data.cases.some(
    (item) =>
      item.eventId === eventId &&
      (item.approval?.decision === "APPROVED" || item.fulfillments.length > 0),
  );
}

export function workspaceBase(tenantId: string, workspaceId: string) {
  return `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}`;
}
