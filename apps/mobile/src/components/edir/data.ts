import { apiRequest } from "@/src/services/api";
import type {
  AvailableActions,
  Membership,
  MembershipPage,
  Workspace,
} from "../../../../../packages/contracts/src/edir";
import type { EdirData } from "./types";

export async function loadEdirData(tenantId: string): Promise<EdirData> {
  const base = `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces`;
  const availableActions = await apiRequest<AvailableActions>(
    `${base}/available-actions`,
  );
  if (!availableActions.readWorkspaces) {
    return {
      workspace: null,
      actions: availableActions,
      members: null,
      serverDate: null,
    };
  }

  const collection = await apiRequest<{
    workspaces: Workspace[];
    hasMore: boolean;
    serverDate: string;
  }>(base);
  const workspace = collection.workspaces[0] ?? null;
  if (!workspace) {
    return {
      workspace: null,
      actions: availableActions,
      members: null,
      serverDate: collection.serverDate,
    };
  }

  const actions = await apiRequest<AvailableActions>(
    `${base}/available-actions?workspaceId=${encodeURIComponent(workspace.workspaceId)}`,
  );
  const members =
    workspace.status === "ACTIVE" && actions.readMembers
      ? await apiRequest<MembershipPage>(
          `${base}/${encodeURIComponent(workspace.workspaceId)}/memberships?limit=20`,
        )
      : null;

  return { workspace, actions, members, serverDate: collection.serverDate };
}

export async function loadMembershipPage(
  tenantId: string,
  workspaceId: string,
  after?: string,
): Promise<MembershipPage> {
  const query = new URLSearchParams({ limit: "20" });
  if (after) query.set("after", after);
  return apiRequest<MembershipPage>(
    `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships?${query.toString()}`,
  );
}

export async function loadMembership(
  tenantId: string,
  workspaceId: string,
  membershipId: string,
): Promise<Membership> {
  return apiRequest<Membership>(
    `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}`,
  );
}

export async function loadMembershipForUpdate(
  tenantId: string,
  workspaceId: string,
  membershipId: string,
): Promise<Membership> {
  return apiRequest<Membership>(
    `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/edit`,
  );
}
