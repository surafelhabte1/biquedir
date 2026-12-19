import { apiRequest } from "@/src/services/api";
import { useQuery } from "@tanstack/react-query";
import {
  workspaceBase,
  type BenefitMemberSearchPage,
  type BenefitPageData,
} from "./events-support-model";

export const benefitsQueryKey = (tenantId: string, workspaceId: string) =>
  ["edir-benefits", tenantId, workspaceId] as const;

export const memberBenefitsQueryKey = (tenantId: string) =>
  ["member-edir-benefits", tenantId] as const;

export function useWorkspaceEdirBenefits(
  tenantId: string,
  workspaceId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: benefitsQueryKey(tenantId, workspaceId),
    queryFn: () =>
      apiRequest<BenefitPageData>(
        `${workspaceBase(tenantId, workspaceId)}/benefits`,
      ),
    enabled: enabled && Boolean(tenantId && workspaceId),
    retry: false,
  });
}

export function useMemberEdirBenefits(tenantId: string, enabled = true) {
  return useQuery({
    queryKey: memberBenefitsQueryKey(tenantId),
    queryFn: () =>
      apiRequest<BenefitPageData>(
        `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/benefits`,
      ),
    enabled: enabled && Boolean(tenantId),
    retry: false,
  });
}

export function useBenefitMemberSearch(
  tenantId: string,
  workspaceId: string,
  search: string,
  page: number,
  enabled = true,
) {
  return useQuery({
    queryKey: ["edir-benefit-members", tenantId, workspaceId, search, page],
    queryFn: () =>
      apiRequest<BenefitMemberSearchPage>(
        `${workspaceBase(tenantId, workspaceId)}/benefit-members?q=${encodeURIComponent(search)}&page=${page}`,
      ),
    enabled: enabled && Boolean(tenantId && workspaceId),
    retry: false,
  });
}
