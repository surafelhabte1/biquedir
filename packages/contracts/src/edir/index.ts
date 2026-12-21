/**
 * Domain contract boundary.
 *
 * Contracts are added here only when the corresponding application
 * capability is implemented. This package must not depend on Prisma
 * or on another business domain's contracts.
 */
export interface RegistrationRules {
  membership: {
    initialStatus: "ACTIVE";
    memberNumberAssignment: "MANUAL" | "SYSTEM_SEQUENTIAL";
    memberNumberUniqueness: "WORKSPACE";
    joiningDateRequired: true;
  };
}
export interface Workspace {
  workspaceId: string;
  name: string;
  status: string;
  organizationCode?: string;
  profile?: {
    description?: string;
    administrator?: { name: string; phone: string };
  };
  rule: {
    version: number;
    effectiveFrom: string;
    status: string;
    payload: RegistrationRules;
  } | null;
}
export type MembershipRole =
  | "SECRETARY"
  | "COLLECTOR"
  | "CHAIRPERSON"
  | "MEMBER";
export interface Membership {
  membershipId: string;
  /** Present for a household whose head was replaced by a successor. */
  householdPhones?: { successorPhone: string | null; originalPhone: string | null } | null;
  /** The successor now heading the household, when the original head was replaced. */
  currentHead?: { userId: string; givenName: string; fatherName: string | null; grandfatherName: string | null; profilePhotoUpdatedAt: string | null } | null;
  /** Set after an edit changed the sign-in phone: the member must verify it by OTP. */
  phoneVerificationRequired?: boolean;
  workspaceId: string;
  userId: string;
  memberNumber: string;
  status: string;
  joinDate: string;
  headLifeStatus: "ALIVE" | "DECEASED";
  canEdit?: boolean;
  roleEditable?: boolean;
  /** Officer view: no family member was ever added and nothing is recorded, so the member can be deleted (role permitting). */
  deletable?: boolean;
  role: MembershipRole;
  person: {
    givenName: string;
    fatherName: string | null;
    grandfatherName: string | null;
    avatarUri?: string | null;
    phone?: string | null;
    alternatePhone?: string | null;
    email?: string | null;
    identityType?: string | null;
    identityValue?: string | null;
    /** When the approved profile photo last changed; null when there is none. */
    profilePhotoUpdatedAt?: string | null;
  };
}
export interface MembershipPage {
  memberships: Membership[];
  hasMore: boolean;
  nextCursor: string | null;
  totalCount?: number;
  capacity?: {
    activeCount: number;
    maximum: number | null;
    minimumRegistrationDate: string | null;
    maximumRegistrationDate: string | null;
  };
  page?: number;
  pageSize?: number;
}

export interface MembershipImportResult {
  imported: Array<{
    householdKey: string;
    membershipId: string;
    memberNumber: string;
    name: string;
    familyMemberCount: number;
  }>;
  totalMembers: number;
  totalFamilyMembers: number;
}
export interface Dashboard {
  activeMembers: number;
  inactiveMembers: number;
  familyMembers: number;
  openObligations: number;
  outstandingAmount: string;
  pendingPaymentReviews: number;
  pendingFamilyRequests: number;
  openBenefitCases: number;
  paymentReviewItems: {
    requestId: string;
    memberNumber: string;
    memberName: string;
    type: string;
    amount: string;
    submittedAt: string;
  }[];
  familyRequestItems: {
    requestId: string;
    membershipId: string;
    memberNumber: string;
    memberName: string;
    relatedPersonName: string;
    relationshipType: string;
    submittedAt: string;
  }[];
  benefitCaseItems: {
    caseId: string;
    eventId: string | null;
    membershipId: string;
    memberNumber: string;
    memberName: string;
    subjectName: string;
    benefitType: string;
    openedAt: string;
  }[];
  unpaidObligationItems: {
    obligationId: string;
    memberNumber: string;
    memberName: string;
    type: string;
    amount: string;
    dueDate: string;
  }[];
  upcomingMeetings: {
    meetingId: string;
    title: string;
    meetingType: string;
    scheduledAt: string;
  }[];
  recentMembers: {
    membershipId: string;
    memberNumber: string;
    name: string;
    role: Membership["role"];
    joinedAt: string;
  }[];
  monthlyFinancialTotals: { month: string; income: string; expenses: string }[];
  yearIncomeTotal: string;
  yearExpenseTotal: string;
  /** Year to date, for obligations already due: what was billed against what was paid. */
  collectionYearToDate?: { contributionExpected: string; contributionCollected: string; penaltyCharged: string; penaltyPaid: string };
  /** The same financial summary in the Ethiopian calendar (year from Meskerem 1, Ethiopian months; month keys like "2019-03"). */
  ethiopianYear?: {
    year: number;
    startDate: string;
    incomeTotal: string;
    expenseTotal: string;
    /** Newest month first. */
    months: { month: string; income: string; expenses: string }[];
    collection: { contributionExpected: string; contributionCollected: string; penaltyCharged: string; penaltyPaid: string };
  };
  subscriptionExpiry: {
    startedAt: string;
    expiresAt: string;
    daysRemaining: number;
    /** After expiry the EDIR is read-only until this moment, then it is suspended. */
    graceEndsAt: string;
    graceDaysRemaining: number;
  } | null;
}
/** Presentation hints only: never substitute for fresh operation authorization. */
export interface AvailableActions {
  readBylaws: boolean;
  manageBylaws: boolean;
  readContributions: boolean;
  configureContributionSchedule: boolean;
  recordContributions: boolean;
  manageOneOffObligations?: boolean;
  readMeetings: boolean;
  manageMeetings: boolean;
  readGovernance: boolean;
  manageGovernance: boolean;
  readFamily: boolean;
  manageFamily: boolean;
  readWorkspaces: boolean;
  establish: boolean;
  configure: boolean;
  readMembers: boolean;
  register: boolean;
  importHouseholds?: boolean;
  updateMembers: boolean;
  findPerson: boolean;
  createPerson: boolean;
}
export type FamilyType = "SPOUSE" | "CHILD" | "FATHER" | "MOTHER";
export interface FamilyRelationship {
  relationshipId: string;
  membershipId: string;
  relatedUserId: string;
  relationshipType: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  lifeStatus: "ALIVE" | "DECEASED";
  person: Membership["person"];
}
export interface FamilyPage {
  relationships: FamilyRelationship[];
  headLifeStatus: "ALIVE" | "DECEASED";
  hasMore: boolean;
  nextCursor: string | null;
  totalFamilyMembers: number;
  currentHead: {
    userId: string;
    person: Membership["person"];
    phone: string | null;
  };
  successionHistory: {
    successionId: string;
    previousHeadUserId: string;
    successorUserId: string;
    previousHeadName: string;
    successorName: string;
    previousPhone: string | null;
    successorPhone: string | null;
    effectiveAt: string;
    recordedAt: string;
  }[];
}
export interface FamilyDetail extends FamilyRelationship {
  history: {
    status: string;
    effectiveFrom: string;
    effectiveTo: string | null;
    recordedAt: string;
  }[];
}
export interface FamilyRelationshipRequest {
  requestId: string;
  membershipId: string;
  requesterUserId: string;
  relatedPersonName: string;
  /** The family member's phone as requested; null when they have no phone. */
  relatedPersonPhone: string | null;
  relationshipType: FamilyType;
  effectiveFrom: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  submittedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
}
export interface FamilyRelationshipRequestPage {
  requests: FamilyRelationshipRequest[];
  totalPending: number;
}
export interface BylawSummary {
  bylawVersionId: string;
  workspaceId: string;
  version: number;
  revision: number;
  title: string;
  status: "DRAFT" | "EFFECTIVE" | "SUPERSEDED";
  adoptionDate: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  createdByUserId: string;
  adoptedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface BylawPage {
  versions: BylawSummary[];
  current: BylawSummary | null;
  hasMore: boolean;
  nextCursor: string | null;
}
export interface BylawDetail extends BylawSummary {
  body: string;
  history: {
    action: string;
    revision: number;
    actorUserId: string;
    recordedAt: string;
  }[];
  historyHasMore: boolean;
}
export type ContributionInterval =
  | "WEEKLY"
  | "MONTHLY"
  | "QUARTERLY"
  | "YEARLY"
  | "CUSTOM";
export interface ContributionSchedule {
  version: number;
  amount: string;
  currency: string;
  interval: ContributionInterval;
  customIntervalDays: number | null;
  effectiveFrom: string;
  latestEffectiveFrom?: string;
  firstDueDate?: string;
  collectionTime: string;
}
export interface FinancialEntry {
  obligationId: string;
  membershipId: string;
  memberNumber: string;
  memberName: string;
  type: string;
  reason: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  dueDate: string;
  amount: string;
  allocatedAmount: string;
  outstandingAmount: string;
  currency: string;
  status: string;
}
