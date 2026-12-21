import type { EdirMemberDashboard } from "../../../../../../packages/contracts/src/platform/member-portal";

// Use the aggregate summaries, not the API's limited recent-payment list.
export function memberOverviewSummary(dashboard: EdirMemberDashboard) {
  const financialDataAvailable =
    dashboard.otherObligationSummary !== undefined &&
    dashboard.contributions.every(
      (item) => typeof item.obligationType === "string",
    );
  const contributions = financialDataAvailable
    ? dashboard.contributionSummary
    : [];
  return {
    financialDataAvailable,
    hasContributions: contributions.length > 0,
    activeMemberships: dashboard.memberships.filter(
      (item) => item.status === "ACTIVE",
    ).length,
    householdMembers: dashboard.memberships.reduce(
      (sum, item) => sum + item.familyCount,
      0,
    ),
    aliveMembers: dashboard.memberships.reduce(
      (sum, item) => sum + item.aliveFamilyCount,
      0,
    ),
    deceasedMembers: dashboard.memberships.reduce(
      (sum, item) => sum + item.deceasedFamilyCount,
      0,
    ),
    openCases: dashboard.memberships.reduce(
      (sum, item) => sum + item.openBenefitCases,
      0,
    ),
    caseDetailsAvailable: dashboard.memberships.every((item) =>
      Array.isArray(item.benefitCases),
    ),
    cases: dashboard.memberships.flatMap((membership) =>
      (membership.benefitCases ?? []).map((item) => ({
        ...item,
        workspaceName: membership.workspaceName,
      })),
    ),
    unpaidCount: contributions.reduce((sum, item) => sum + item.openCount, 0),
    scheduled: contributions.reduce(
      (sum, item) => sum + (Number(item.scheduledAmount) || 0),
      0,
    ),
    paid: contributions.reduce(
      (sum, item) => sum + (Number(item.paidAmount) || 0),
      0,
    ),
    outstanding: contributions.reduce(
      (sum, item) => sum + (Number(item.outstandingAmount) || 0),
      0,
    ),
    nextDueDate: contributions
      .map((item) => item.nextDueDate)
      .filter((date): date is string => Boolean(date))
      .sort()[0],
    penaltyCount: dashboard.otherObligationSummary?.openCount ?? 0,
    penaltyBalance: dashboard.otherObligationSummary?.outstandingAmount ?? "0",
    recentFees: financialDataAvailable
      ? dashboard.contributions
          .filter((item) => item.obligationType !== "REGULAR_CONTRIBUTION")
          .sort(
            (left, right) =>
              Date.parse(right.createdAt) - Date.parse(left.createdAt),
          )
          .slice(0, 5)
      : [],
  };
}
