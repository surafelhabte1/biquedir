import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { EqubWorkspace } from "../../../../../../packages/contracts/src/equb";
import { workspacePath } from "../workspace-data";
import {
  emptyAmountSettings,
  type EqubFinancialAmountSettings,
  type SetupScope,
} from "./types";

const amountSettingsKey = ({ tenantId, workspaceId }: SetupScope) =>
  ["equb-amount-settings", tenantId, workspaceId] as const;

const assignedOfficerRolesKey = ({ tenantId, workspaceId }: SetupScope) =>
  ["equb-assigned-officer-roles", tenantId, workspaceId] as const;

const basePath = ({ tenantId, workspaceId }: SetupScope) =>
  workspacePath(tenantId, workspaceId);

export function useAssignedOfficerRoles(scope: SetupScope) {
  return useQuery({
    queryKey: assignedOfficerRolesKey(scope),
    queryFn: async () => {
      const response = await apiRequest<{ roles: string[] }>(
        `${basePath(scope)}/officer-roles`,
      );
      return response.roles;
    },
    enabled: Boolean(scope.tenantId && scope.workspaceId),
    retry: false,
  });
}

export function useEqubAmountSettings(scope: SetupScope, enabled = true) {
  return useQuery({
    queryKey: amountSettingsKey(scope),
    queryFn: async () => {
      const data = await apiRequest<Partial<EqubFinancialAmountSettings> | null>(
        `${basePath(scope)}/financial-amount-settings`,
      );
      return {
        penaltyAmounts: {
          ...emptyAmountSettings.penaltyAmounts,
          ...data?.penaltyAmounts,
        },
        feeAmounts: { ...emptyAmountSettings.feeAmounts, ...data?.feeAmounts },
        customPenaltyAmounts: data?.customPenaltyAmounts ?? [],
        customFeeAmounts: data?.customFeeAmounts ?? [],
      } satisfies EqubFinancialAmountSettings;
    },
    enabled: enabled && Boolean(scope.tenantId && scope.workspaceId),
    retry: false,
  });
}

// The workspace query (profile + current cycle) and the amount settings both
// feed the setup screen, so refresh both after a save.
export function useInvalidateSetup(scope: SetupScope) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["equb-workspace", scope.tenantId] }),
      queryClient.invalidateQueries({ queryKey: amountSettingsKey(scope) }),
    ]);
}

export function saveProfile(scope: SetupScope, payload: unknown) {
  return apiRequest<EqubWorkspace>(`${basePath(scope)}/profile`, {
    method: "PATCH",
    data: payload,
  });
}

export function activateCycle(scope: SetupScope, cycleId: string) {
  return apiRequest(
    `${basePath(scope)}/cycles/${encodeURIComponent(cycleId)}/activate`,
    { method: "POST", data: {} },
  );
}

export function saveAmountSection(scope: SetupScope, payload: unknown) {
  return apiRequest<EqubFinancialAmountSettings>(
    `${basePath(scope)}/financial-amount-settings`,
    { method: "PATCH", data: payload },
  );
}

export function deleteCustomAmount(
  scope: SetupScope,
  group: "penalty" | "fee",
  id: string,
) {
  return apiRequest(
    `${basePath(scope)}/financial-amount-settings/custom/${encodeURIComponent(group)}/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}
