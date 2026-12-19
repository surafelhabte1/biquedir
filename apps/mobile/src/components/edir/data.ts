import { apiRequest } from "@/src/services/api";
import type {
  AvailableActions,
  Membership,
  MembershipPage,
  Workspace,
} from "../../../../../packages/contracts/src/edir";
import type { EdirData } from "./types";

export type MeetingMember = {
  membershipId: string;
  memberNumber: string;
  name: string;
  phone: string | null;
  avatarUri?: string | null;
};

export type MeetingAttendance = {
  membershipId: string;
  memberNumber: string;
  memberName: string;
  status: string;
  avatarUri?: string | null;
};

export type EdirMeeting = {
  meetingId: string;
  title: string;
  meetingType: string;
  scheduledAt: string | null;
  heldAt: string | null;
  location: string | null;
  agenda: string | null;
  notes: string | null;
  status: string;
  attendance: MeetingAttendance[];
};

export type MeetingData = {
  members: MeetingMember[];
  meetings: EdirMeeting[];
};

export type GovernanceDecision = {
  decisionId: string;
  meetingId: string | null;
  meetingTitle: string | null;
  decisionType: string;
  decisionText: string;
  effectiveDate: string | null;
  createdAt: string;
};

export type EdirCommittee = {
  committeeId: string;
  name: string;
  status: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
};

export type EdirCommitteeMember = {
  membershipId: string;
  memberNumber: string;
  memberName: string;
  status: string;
  avatarUri?: string | null;
};

export type EdirCommitteeDetail = EdirCommittee & {
  members: EdirCommitteeMember[];
};

export type OfficeHolder = {
  assignmentId: string;
  officeCode: string;
  membershipId: string | null;
  memberNumber: string | null;
  memberName: string;
  committeeId: string | null;
  committeeName: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
};

export type GovernanceData = {
  decisions: GovernanceDecision[];
  committees: EdirCommittee[];
  officeHolders: OfficeHolder[];
  amountSettings?: { penaltyAmounts?: Record<string, string> };
};

function workspaceBase(tenantId: string, workspaceId: string) {
  return `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}`;
}

export async function loadEdirData(
  tenantId: string,
  selectedWorkspaceId?: string,
): Promise<EdirData> {
  const base = `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces`;
  const availableActionsUrl = selectedWorkspaceId
    ? `${base}/available-actions?workspaceId=${encodeURIComponent(selectedWorkspaceId)}`
    : `${base}/available-actions`;
  const availableActions = await apiRequest<AvailableActions>(
    availableActionsUrl,
  );
  if (!availableActions.readWorkspaces) {
    return {
      workspace: null,
      actions: availableActions,
      members: null,
      serverDate: null,
      serverNow: null,
      serverNowReceivedAt: null,
    };
  }

  const collection = await apiRequest<{
    workspaces: Workspace[];
    hasMore: boolean;
    serverDate: string;
    serverNow: string;
  }>(base);
  const serverNowReceivedAt = Date.now();
  const workspace = selectedWorkspaceId
    ? collection.workspaces.find(
        (candidate) => candidate.workspaceId === selectedWorkspaceId,
      ) ?? null
    : collection.workspaces[0] ?? null;
  if (selectedWorkspaceId && !workspace) {
    throw new Error("The selected Edir workspace is unavailable.");
  }
  if (!workspace) {
    return {
      workspace: null,
      actions: availableActions,
      members: null,
      serverDate: collection.serverDate,
      serverNow: collection.serverNow,
      serverNowReceivedAt,
    };
  }

  const actions =
    selectedWorkspaceId === workspace.workspaceId
      ? availableActions
      : await apiRequest<AvailableActions>(
          `${base}/available-actions?workspaceId=${encodeURIComponent(workspace.workspaceId)}`,
        );
  const members = actions.readMembers
    ? await loadMembershipDirectoryPage(
        tenantId,
        workspace.workspaceId,
        1,
        1,
      )
    : null;

  return {
    workspace,
    actions,
    members,
    serverDate: collection.serverDate,
    serverNow: collection.serverNow,
    serverNowReceivedAt,
  };
}

export function loadMeetingData(tenantId: string, workspaceId: string) {
  return apiRequest<MeetingData>(
    `${workspaceBase(tenantId, workspaceId)}/meetings`,
  );
}

export function loadGovernanceData(tenantId: string, workspaceId: string) {
  return apiRequest<GovernanceData>(
    `${workspaceBase(tenantId, workspaceId)}/governance`,
  );
}

export function loadCommittee(
  tenantId: string,
  workspaceId: string,
  committeeId: string,
) {
  return apiRequest<EdirCommitteeDetail>(
    `${workspaceBase(tenantId, workspaceId)}/governance/committees/${encodeURIComponent(committeeId)}`,
  );
}

export function scheduleMeeting(
  tenantId: string,
  workspaceId: string,
  body: unknown,
) {
  return apiRequest<{
    meetingId: string;
    status: string;
    recipientsQueued: number;
  }>(`${workspaceBase(tenantId, workspaceId)}/meetings`, {
    method: "POST",
    data: body,
  });
}

export function addMeetingMembers(
  tenantId: string,
  workspaceId: string,
  meetingId: string,
  body: unknown,
) {
  return apiRequest<{ meetingId: string; addedCount: number; recipientsQueued: number }>(
    `${workspaceBase(tenantId, workspaceId)}/meetings/${encodeURIComponent(meetingId)}/members`,
    { method: "POST", data: body },
  );
}

export function updateMeetingMembers(
  tenantId: string,
  workspaceId: string,
  meetingId: string,
  body: { membershipIds: string[] },
) {
  return apiRequest<{
    meetingId: string;
    addedCount: number;
    removedCount: number;
    recipientsQueued: number;
  }>(
    `${workspaceBase(tenantId, workspaceId)}/meetings/${encodeURIComponent(meetingId)}/members`,
    { method: "PATCH", data: body },
  );
}

export function recordMeetingAttendance(
  tenantId: string,
  workspaceId: string,
  meetingId: string,
  body: unknown,
) {
  return apiRequest<{
    meetingId: string;
    recordedCount: number;
    status: string;
  }>(
    `${workspaceBase(tenantId, workspaceId)}/meetings/${encodeURIComponent(meetingId)}/attendance`,
    { method: "POST", data: body },
  );
}

export function closeMeeting(
  tenantId: string,
  workspaceId: string,
  meetingId: string,
) {
  return apiRequest<{ meetingId: string; status: string }>(
    `${workspaceBase(tenantId, workspaceId)}/meetings/${encodeURIComponent(meetingId)}/close`,
    { method: "PATCH", data: {} },
  );
}

export function cancelMeeting(tenantId: string, workspaceId: string, meetingId: string) {
  return apiRequest<{ meetingId: string; status: string }>(
    `${workspaceBase(tenantId, workspaceId)}/meetings/${encodeURIComponent(meetingId)}/cancel`,
    { method: "PATCH", data: {} },
  );
}

export function createGovernanceDecision(
  tenantId: string,
  workspaceId: string,
  body: unknown,
) {
  return apiRequest<{ decisionId: string }>(
    `${workspaceBase(tenantId, workspaceId)}/governance/decisions`,
    { method: "POST", data: body },
  );
}

export function deleteGovernanceDecision(tenantId: string, workspaceId: string, decisionId: string) {
  return apiRequest<{ decisionId: string }>(
    `${workspaceBase(tenantId, workspaceId)}/governance/decisions/${encodeURIComponent(decisionId)}`,
    { method: "DELETE" },
  );
}

export function createCommittee(
  tenantId: string,
  workspaceId: string,
  body: unknown,
) {
  return apiRequest<{ committeeId: string }>(
    `${workspaceBase(tenantId, workspaceId)}/governance/committees`,
    { method: "POST", data: body },
  );
}

export function updateCommittee(
  tenantId: string,
  workspaceId: string,
  committeeId: string,
  body: unknown,
) {
  return apiRequest<{ committeeId: string }>(
    `${workspaceBase(tenantId, workspaceId)}/governance/committees/${encodeURIComponent(committeeId)}`,
    { method: "PATCH", data: body },
  );
}

export function updateCommitteeMembers(
  tenantId: string,
  workspaceId: string,
  committeeId: string,
  body: { membershipIds: string[] },
) {
  return apiRequest<{
    committeeId: string;
    addedCount: number;
    removedCount: number;
  }>(
    `${workspaceBase(tenantId, workspaceId)}/governance/committees/${encodeURIComponent(committeeId)}/members`,
    { method: "PATCH", data: body },
  );
}

export function deleteCommittee(
  tenantId: string,
  workspaceId: string,
  committeeId: string,
) {
  return apiRequest<{ committeeId: string }>(
    `${workspaceBase(tenantId, workspaceId)}/governance/committees/${encodeURIComponent(committeeId)}`,
    { method: "DELETE" },
  );
}

export function assignOfficeHolder(
  tenantId: string,
  workspaceId: string,
  body: unknown,
) {
  return apiRequest<{ assignmentId: string }>(
    `${workspaceBase(tenantId, workspaceId)}/governance/office-holders`,
    { method: "POST", data: body },
  );
}

export function updateOfficeHolder(
  tenantId: string,
  workspaceId: string,
  assignmentId: string,
  body: unknown,
) {
  return apiRequest<{ assignmentId: string }>(
    `${workspaceBase(tenantId, workspaceId)}/governance/office-holders/${encodeURIComponent(assignmentId)}`,
    { method: "PATCH", data: body },
  );
}

export function endOfficeHolder(
  tenantId: string,
  workspaceId: string,
  assignmentId: string,
  body: unknown,
) {
  return apiRequest<{ assignmentId: string }>(
    `${workspaceBase(tenantId, workspaceId)}/governance/office-holders/${encodeURIComponent(assignmentId)}/end`,
    { method: "PATCH", data: body },
  );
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

export async function loadMembershipDirectoryPage(
  tenantId: string,
  workspaceId: string,
  page: number,
  limit: number,
  search?: string,
  status?: "ACTIVE" | "INACTIVE",
): Promise<MembershipPage> {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (search?.trim()) query.set("search", search.trim());
  if (status) query.set("status", status);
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
