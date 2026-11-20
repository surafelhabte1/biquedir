import { apiRequest } from "@/src/services/api";
import { useQuery } from "@tanstack/react-query";
import type { Dashboard } from "../../../../../../packages/contracts/src/edir";

export type EdirDashboard = Dashboard;

export const edirDashboardQueryKey = (tenantId: string, workspaceId: string) =>
  ["edir-dashboard", tenantId, workspaceId] as const;

export function useEdirDashboard(tenantId: string, workspaceId: string, enabled = true) {
  return useQuery({
    queryKey: edirDashboardQueryKey(tenantId, workspaceId),
    queryFn: async () => {
      const data = await apiRequest<Dashboard>(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/dashboard`,
      );
      // Tolerate an API that has not been restarted onto the current contract.
      return {
        ...data,
        paymentReviewItems: data.paymentReviewItems ?? [],
        familyRequestItems: data.familyRequestItems ?? [],
        benefitCaseItems: data.benefitCaseItems ?? [],
        unpaidObligationItems: data.unpaidObligationItems ?? [],
        upcomingMeetings: data.upcomingMeetings ?? [],
        recentMembers: data.recentMembers ?? [],
        monthlyFinancialTotals: data.monthlyFinancialTotals ?? [],
      } satisfies Dashboard;
    },
    enabled: enabled && Boolean(tenantId && workspaceId),
    retry: false,
  });
}
