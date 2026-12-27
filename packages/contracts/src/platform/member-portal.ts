import type { ProductCode } from "./product.ts";

export interface EdirMemberDashboard {
  product: "EDIR";
  personName: string;
  memberName: string;
  memberships: {
    workspaceName: string;
    memberNumber: string;
    status: string;
    joinedAt: string;
    familyCount: number;
    headLifeStatus: "ALIVE" | "DECEASED";
    aliveFamilyCount: number;
    deceasedFamilyCount: number;
    openBenefitCases: number;
    benefitCases?: {
      caseId: string;
      eventId: string | null;
      subjectName: string;
      benefitType: string;
      openedAt: string;
    }[];
  }[];
  contributionSummary: {
    currency: string;
    obligationCount: number;
    openCount: number;
    overdueCount: number;
    scheduledAmount: string;
    paidAmount: string;
    outstandingAmount: string;
    nextDueDate: string | null;
  }[];
  otherObligationSummary?: { openCount: number; outstandingAmount: string };
  contributions: { dueDate: string; createdAt: string; amount: string; paidAmount: string; outstandingAmount: string; currency: string; status: string; workspaceName: string; obligationType?: string; reason?: string | null }[];
  upcomingMeetings: {
    meetingId: string;
    workspaceId: string;
    workspaceName: string;
    title: string;
    meetingType: string;
    scheduledAt: string;
    location: string | null;
  }[];
}

export interface EqubMemberDashboard {
  product: "EQUB";
  personName: string;
  memberName: string;
  participations: {
    cycleName: string;
    cycleStatus: string;
    positionNumber: number;
    status: string;
    turnNumber: number | null;
  }[];
  contributions: { dueDate: string | null; amount: string; currency: string; status: string; cycleName: string }[];
}

export interface EdirMemberFamilyPage {
  personName: string;
  memberName: string;
  memberships: {
    membershipId: string;
    workspaceId: string;
    memberNumber: string;
    registeredAt: string;
    workspaceName: string;
    status: string;
    headLifeStatus: "ALIVE" | "DECEASED";
    currentHeadName: string;
    currentHeadEffectiveFrom: string;
    householdPhone?: string | null;
    /** Signed in with the original head's account after a successor took over. */
    viewOnly?: boolean;
    formerHouseholdHeads: {
      successionId: string;
      name: string;
      effectiveTo: string;
      phone?: string | null;
    }[];
    customSupportTypes: { id: string; name: string }[];
    familyMembers: {
      relationshipId: string;
      name: string;
      relationshipType: string;
      effectiveFrom: string;
      effectiveTo: string | null;
      status: string;
      lifeStatus: "ALIVE" | "DECEASED";
      phone?: string | null;
    }[];
    requests: {
      requestId: string;
      relatedPersonName: string;
      relationshipType: string;
      effectiveFrom: string;
      status: "PENDING" | "APPROVED" | "REJECTED";
      submittedAt: string;
      reviewNote: string | null;
    }[];
  }[];
}

export type MemberPortalDashboard = EdirMemberDashboard | EqubMemberDashboard;
export type MemberPortalProduct = Extract<ProductCode, "EDIR" | "EQUB">;
