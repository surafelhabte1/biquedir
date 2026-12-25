import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { PersonIdentity } from "../../../../../../packages/contracts/src/platform/person";
import { workspacePath } from "../workspace-data";
import type {
  EqubParticipantDetail,
  EqubActivationReadiness,
  EqubContributionHistoryItem,
  EqubParticipantPage,
  EqubParticipation,
  MemberResolution,
  MembersScope,
} from "./types";

export const membersQueryKey = ({
  tenantId,
  workspaceId,
  cycleId,
}: MembersScope) =>
  ["equb-participants", tenantId, workspaceId, cycleId] as const;

const cyclePath = ({ tenantId, workspaceId, cycleId }: MembersScope) =>
  `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;

const participantPath = (scope: MembersScope, participationId: string) =>
  `${cyclePath(scope)}/participants/${encodeURIComponent(participationId)}`;

export type ParticipantQuery = {
  page: number;
  pageSize: number;
  search?: string;
  status?: string;
  payoutStatus?: string;
};

export function useParticipants(
  scope: MembersScope,
  query: ParticipantQuery,
  enabled = true,
) {
  return useQuery({
    queryKey: [...membersQueryKey(scope), "page", query],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(query.page),
        pageSize: String(query.pageSize),
        search: query.search ?? "",
        status: query.status ?? "ALL",
        payoutStatus: query.payoutStatus ?? "ALL",
      });
      return apiRequest<EqubParticipantPage>(
        `${cyclePath(scope)}/participants?${params}`,
      );
    },
    enabled,
    retry: false,
  });
}

// Every position in the cycle, used to show which numbers are taken.
export function useAllParticipants(
  scope: MembersScope,
  enabled = true,
  status = "ACTIVE",
) {
  return useQuery({
    queryKey: [...membersQueryKey(scope), "all", status],
    queryFn: async () => {
      // The API serves at most 100 rows a page.
      const items: EqubParticipation[] = [];
      for (let page = 1; ; page++) {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: "100",
          status,
          payoutStatus: "ALL",
        });
        const result = await apiRequest<EqubParticipantPage>(
          `${cyclePath(scope)}/participants?${params}`,
        );
        items.push(...result.items);
        if (items.length >= result.totalItems || result.items.length === 0)
          break;
      }
      return items;
    },
    enabled,
    retry: false,
  });
}

export function useReadiness(scope: MembersScope, enabled = true) {
  return useQuery({
    queryKey: [...membersQueryKey(scope), "readiness"],
    queryFn: () =>
      apiRequest<EqubActivationReadiness>(
        `${cyclePath(scope)}/activation-readiness`,
      ),
    enabled,
    retry: false,
  });
}

export function useParticipant(scope: MembersScope, participationId: string) {
  return useQuery({
    queryKey: [...membersQueryKey(scope), "detail", participationId],
    queryFn: () =>
      apiRequest<EqubParticipantDetail>(
        participantPath(scope, participationId),
      ),
    enabled: Boolean(participationId),
    retry: false,
  });
}

export function useContributionHistory(
  scope: MembersScope,
  participationId: string,
) {
  return useQuery({
    queryKey: [...membersQueryKey(scope), "contributions", participationId],
    queryFn: () =>
      apiRequest<EqubContributionHistoryItem[]>(
        `${participantPath(scope, participationId)}/contributions`,
      ),
    enabled: Boolean(participationId),
    retry: false,
  });
}

export function useInvalidateMembers(scope: MembersScope) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: membersQueryKey(scope) }),
      // The workspace overview and draw count members too.
      queryClient.invalidateQueries({
        queryKey: ["equb-workspace", scope.tenantId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["equb-draw", scope.tenantId],
      }),
    ]);
}

export const resolveMember = (scope: MembersScope, phone: string) =>
  apiRequest<MemberResolution>(
    `/api/platform/tenants/${encodeURIComponent(scope.tenantId)}/members/resolve/equb`,
    { method: "POST", data: { phone, scopeId: scope.cycleId } },
  );

export const createPerson = (
  scope: MembersScope,
  body: Record<string, unknown>,
) =>
  apiRequest<PersonIdentity>(
    `/api/platform/tenants/${encodeURIComponent(scope.tenantId)}/persons`,
    {
      method: "POST",
      data: body,
    },
  );

export const enrollParticipant = (
  scope: MembersScope,
  body: Record<string, unknown>,
) =>
  apiRequest<EqubParticipation>(`${cyclePath(scope)}/participants`, {
    method: "POST",
    data: body,
  });

export const enrollImportedParticipant = (
  scope: MembersScope,
  body: Record<string, unknown>,
) =>
  apiRequest<EqubParticipation>(`${cyclePath(scope)}/participants/import`, {
    method: "POST",
    data: body,
  });

const put = (
  scope: MembersScope,
  participationId: string,
  suffix: string,
  data: unknown,
) =>
  apiRequest(`${participantPath(scope, participationId)}/${suffix}`, {
    method: "PUT",
    data,
  });

export const updateProfile = (
  scope: MembersScope,
  participationId: string,
  body: Record<string, unknown>,
) => put(scope, participationId, "profile", body);

export const transferOwnership = (
  scope: MembersScope,
  participationId: string,
  password: string,
) =>
  apiRequest<{ success: true }>(`${cyclePath(scope)}/ownership/transfer`, {
    method: "POST",
    data: { participationId, password },
  });

/** Choosing a position another member holds swaps the two. */
export const updatePosition = (
  scope: MembersScope,
  participationId: string,
  participationNo: number,
) => put(scope, participationId, "position", { participationNo });

export const updateShares = (
  scope: MembersScope,
  participationId: string,
  body: {
    contributionFraction: number;
    shareHolders: { name: string; contributionFraction: number }[];
  },
) => put(scope, participationId, "shares", body);

export const updatePositionCount = (
  scope: MembersScope,
  participationId: string,
  positionCount: number,
) => put(scope, participationId, "positions", { positionCount });

export const reactivateParticipant = (
  scope: MembersScope,
  participationId: string,
) => put(scope, participationId, "reactivate", {});

export const deactivateParticipant = (
  scope: MembersScope,
  participationId: string,
) =>
  apiRequest<{ returnAmount: string; currency: string }>(
    participantPath(scope, participationId),
    {
      method: "DELETE",
    },
  );

export const removeParticipant = (
  scope: MembersScope,
  participationId: string,
) =>
  apiRequest(`${participantPath(scope, participationId)}/remove`, {
    method: "POST",
    // The API rejects a POST with no JSON body (400), so always send one.
    data: {},
  });
