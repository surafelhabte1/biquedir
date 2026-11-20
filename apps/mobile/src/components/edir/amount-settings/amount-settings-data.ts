import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  amountSettingsPath,
  emptyAmountSettings,
  type ContributionSchedule,
  type CustomAmountGroup,
  type FixedAmountSettings,
} from "./types";

export type AmountSettingsScope = { tenantId: string; workspaceId: string };

export const amountSettingsQueryKey = ({ tenantId, workspaceId }: AmountSettingsScope) =>
  ["edir-amount-settings", tenantId, workspaceId] as const;

const scopeReady = (scope: AmountSettingsScope) =>
  Boolean(scope.tenantId && scope.workspaceId);

export function useFixedAmountSettings(scope: AmountSettingsScope, enabled = true) {
  return useQuery({
    queryKey: [...amountSettingsQueryKey(scope), "amounts"],
    queryFn: async () => {
      const data = await apiRequest<Partial<FixedAmountSettings> | null>(
        `${amountSettingsPath(scope.tenantId, scope.workspaceId)}/financial-amount-settings`,
      );
      return {
        ...emptyAmountSettings,
        ...data,
        obligationAmounts: { ...emptyAmountSettings.obligationAmounts, ...data?.obligationAmounts },
        penaltyAmounts: { ...emptyAmountSettings.penaltyAmounts, ...data?.penaltyAmounts },
        supportAmounts: { ...emptyAmountSettings.supportAmounts, ...data?.supportAmounts },
        customObligationAmounts: data?.customObligationAmounts ?? [],
        customSupportAmounts: data?.customSupportAmounts ?? [],
      } satisfies FixedAmountSettings;
    },
    enabled: enabled && scopeReady(scope),
    retry: false,
  });
}

export function useContributionSchedule(scope: AmountSettingsScope, enabled = true) {
  return useQuery({
    queryKey: [...amountSettingsQueryKey(scope), "schedule"],
    queryFn: async () => {
      const data = await apiRequest<{ schedule?: ContributionSchedule | null }>(
        `${amountSettingsPath(scope.tenantId, scope.workspaceId)}/contributions`,
      );
      return data?.schedule ?? null;
    },
    enabled: enabled && scopeReady(scope),
    retry: false,
  });
}

export function useInvalidateAmountSettings(scope: AmountSettingsScope) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: amountSettingsQueryKey(scope) });
}

export function saveContributionSchedule(
  scope: AmountSettingsScope,
  payload: unknown,
) {
  return apiRequest<ContributionSchedule>(
    `${amountSettingsPath(scope.tenantId, scope.workspaceId)}/contribution-schedule`,
    { method: "POST", data: payload },
  );
}

export function saveAmountSection(scope: AmountSettingsScope, payload: unknown) {
  return apiRequest(
    `${amountSettingsPath(scope.tenantId, scope.workspaceId)}/financial-amount-settings`,
    { method: "PATCH", data: payload },
  );
}

export function deleteCustomAmount(
  scope: AmountSettingsScope,
  group: CustomAmountGroup,
  id: string,
) {
  return apiRequest(
    `${amountSettingsPath(scope.tenantId, scope.workspaceId)}/financial-amount-settings/custom/${encodeURIComponent(group)}/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}
