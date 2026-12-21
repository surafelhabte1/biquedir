import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import type {
  ContributionInterval,
  Obligation,
  PaymentRequest,
} from "./types";
import type { FixedAmountSettings } from "../amount-settings/types";

type MemberContributionResponse = {
  personName: string;
  schedules: {
    workspaceId: string;
    workspaceName: string;
    version: number;
    amount: string;
    currency: string;
    interval: ContributionInterval;
    customIntervalDays: number | null;
    effectiveFrom: string;
    firstDueDate: string;
    nextContributionDate: string | null;
    collectionTime: string;
  }[];
  amountSettings: {
    workspaceId: string;
    settings: FixedAmountSettings;
  }[];
  obligations: (Omit<Obligation, "allocatedAmount"> & {
    allocatedAmount?: string;
    paidAmount?: string;
  })[];
  paymentRequests: PaymentRequest[];
};

export type MemberContributionData = {
  personName: string;
  schedules: MemberContributionResponse["schedules"];
  amountSettings: MemberContributionResponse["amountSettings"];
  obligations: Obligation[];
  paymentRequests: PaymentRequest[];
};

export const memberContributionsQueryKey = (tenantId: string) =>
  ["edir-member-contributions", tenantId] as const;

export function useMemberContributions(tenantId: string, enabled = true) {
  const query = useQuery({
    queryKey: memberContributionsQueryKey(tenantId),
    queryFn: async () => {
      const response = await apiRequest<MemberContributionResponse>(
        `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/contributions`,
      );
      return {
        ...response,
        obligations: response.obligations.map((obligation) => ({
          ...obligation,
          allocatedAmount:
            obligation.allocatedAmount ?? obligation.paidAmount ?? "0",
        })),
      } satisfies MemberContributionData;
    },
    enabled: enabled && Boolean(tenantId),
    retry: false,
  });

  const index = useMemo(() => {
    const data = query.data;
    const obligations = data?.obligations ?? [];
    const paymentRequests = data?.paymentRequests ?? [];
    const pending = new Map<string, PaymentRequest[]>();
    for (const request of paymentRequests) {
      if (request.status !== "PENDING") continue;
      const existing = pending.get(request.obligationId) ?? [];
      existing.push(request);
      pending.set(request.obligationId, existing);
    }
    return { obligations, paymentRequests, pending };
  }, [query.data]);

  return { ...query, index };
}

export function createMemberPaymentRequest(tenantId: string, payload: unknown) {
  return apiRequest(
    `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/payment-requests`,
    { method: "POST", data: payload },
  );
}

export function useInvalidateMemberContributions(tenantId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: memberContributionsQueryKey(tenantId),
    });
}
