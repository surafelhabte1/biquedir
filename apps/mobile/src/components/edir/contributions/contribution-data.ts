import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { loadEdirData } from "../data";
import {
  contributionPeriods,
  penaltyFeeCategories,
  pendingRequestsByObligation,
  type ContributionsPage,
} from "./types";

export type ContributionScope = { tenantId: string; workspaceId: string };

const workspacePrefix = ({ tenantId, workspaceId }: ContributionScope) =>
  `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}`;

export const contributionsQueryKey = ({ tenantId, workspaceId }: ContributionScope) =>
  ["edir-contributions", tenantId, workspaceId] as const;

export function useContributions(scope: ContributionScope, enabled = true) {
  const query = useQuery({
    queryKey: contributionsQueryKey(scope),
    queryFn: () => apiRequest<ContributionsPage>(`${workspacePrefix(scope)}/contributions`),
    enabled: enabled && Boolean(scope.tenantId && scope.workspaceId),
    retry: false,
  });
  // Derived lookups shared by every contribution screen.
  const index = useMemo(() => {
    const data = query.data;
    return {
      periods: contributionPeriods(data?.obligations ?? []),
      pending: pendingRequestsByObligation(data?.paymentRequests),
      obligations: data?.obligations ?? [],
      paymentRequests: data?.paymentRequests ?? [],
      latePenaltyAmount: data?.amountSettings?.penaltyAmounts?.LATE_CONTRIBUTION ?? "",
      penaltyCategories: penaltyFeeCategories(data?.obligations ?? []),
      members: data?.members ?? [],
      obligationAmounts: data?.amountSettings?.obligationAmounts ?? {},
      customObligationAmounts: data?.amountSettings?.customObligationAmounts ?? [],
      schedule: data?.schedule ?? null,
      nextContributionDate: data?.nextContributionDate ?? null,
      nextContributionBlockedBySubscription:
        data?.nextContributionBlockedBySubscription ?? false,
      eligibleMembers: (data?.members ?? []).filter((member) =>
        data?.eligibleMembershipIds?.includes(member.membershipId),
      ),
      advancePayments: data?.advancePayments ?? [],
      advancePaymentMembershipIds: new Set(
        (data?.advancePayments ?? []).map((payment) => payment.membershipId),
      ),
    };
  }, [query.data]);
  return { ...query, index };
}

export function useInvalidateContributions(scope: ContributionScope) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: contributionsQueryKey(scope) });
}

// Resolves the selected Edir workspace + permissions for the nested
// contribution routes (the tab itself gets these from EdirWorkspaceRoute).
export function useEdirWorkspaceContext() {
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const query = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  return {
    tenantId: tenantId ?? "",
    workspaceId: query.data?.workspace?.workspaceId ?? "",
    actions: query.data?.actions ?? null,
    query,
  };
}

export function recordContributionPayment(scope: ContributionScope, payload: unknown) {
  return apiRequest(`${workspacePrefix(scope)}/contributions/payments`, {
    method: "POST",
    data: payload,
  });
}

export function reviewPaymentRequest(
  scope: ContributionScope,
  requestId: string,
  payload: unknown,
) {
  return apiRequest(
    `${workspacePrefix(scope)}/payment-requests/${encodeURIComponent(requestId)}`,
    { method: "PATCH", data: payload },
  );
}

export function createObligation(scope: ContributionScope, payload: unknown) {
  return apiRequest<{ createdCount?: number }>(`${workspacePrefix(scope)}/obligations`, {
    method: "POST",
    data: payload,
  });
}

export function generateNextContribution(scope: ContributionScope) {
  return apiRequest<{ createdCount?: number; periodStart?: string | null }>(
    `${workspacePrefix(scope)}/contributions/generate-next`,
    { method: "POST", data: {} },
  );
}

export function recordAdvancePayment(
  scope: ContributionScope,
  payload: unknown,
) {
  return apiRequest<{ createdCount?: number }>(
    `${workspacePrefix(scope)}/contributions/advance-payments`,
    { method: "POST", data: payload },
  );
}

export function addObligationMembers(
  scope: ContributionScope,
  batchId: string,
  payload: unknown,
) {
  return apiRequest<{ createdCount?: number }>(
    `${workspacePrefix(scope)}/obligation-batches/${encodeURIComponent(batchId)}/members`,
    { method: "POST", data: payload },
  );
}

export function updateObligationBatch(
  scope: ContributionScope,
  batchId: string,
  payload: unknown,
) {
  return apiRequest<{ updatedCount: number }>(
    `${workspacePrefix(scope)}/obligation-batches/${encodeURIComponent(batchId)}`,
    { method: "PATCH", data: payload },
  );
}

export function cancelPenaltyBatch(
  scope: ContributionScope,
  batchId: string,
) {
  return apiRequest<{ cancelledCount: number }>(
    `${workspacePrefix(scope)}/obligation-batches/${encodeURIComponent(batchId)}`,
    { method: "DELETE", suppressGlobalErrorToast: true },
  );
}

export function removeObligationMember(
  scope: ContributionScope,
  obligationId: string,
) {
  return apiRequest<{ obligationId: string; removed: boolean }>(
    `${workspacePrefix(scope)}/obligations/${encodeURIComponent(obligationId)}`,
    { method: "DELETE", suppressGlobalErrorToast: true },
  );
}
