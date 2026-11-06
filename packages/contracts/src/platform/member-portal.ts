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
    openBenefitCases: number;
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
  contributions: { dueDate: string; amount: string; paidAmount: string; outstandingAmount: string; currency: string; status: string; workspaceName: string }[];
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
    memberNumber: string;
    workspaceName: string;
    status: string;
    familyMembers: {
      relationshipId: string;
      name: string;
      relationshipType: string;
      effectiveFrom: string;
      effectiveTo: string | null;
      status: string;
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
