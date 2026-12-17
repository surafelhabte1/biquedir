import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
import { getApiOrigin } from "../../lib/api-origin.ts";
export interface EdirPageData {
  workspaces: EdirContracts.Workspace[];
  workspace: EdirContracts.Workspace | null;
  hasMore: boolean;
  actions: EdirContracts.AvailableActions;
  members: EdirContracts.MembershipPage | null;
  message?: string;
}
const noActions: EdirContracts.AvailableActions = {
  readBylaws: false,
  manageBylaws: false,
  readContributions: false,
  configureContributionSchedule: false,
  recordContributions: false,
  manageOneOffObligations: false,
  readFamily: false,
  manageFamily: false,
  readWorkspaces: false,
  establish: false,
  configure: false,
  readMembers: false,
  register: false,
  importHouseholds: false,
  updateMembers: false,
  findPerson: false,
  createPerson: false,
  readMeetings: false,
  manageMeetings: false,
  readGovernance: false,
  manageGovernance: false,
};
export async function loadEdirPage(
  cookie: string,
  tenantId: string,
  requestedWorkspace?: string,
  after?: string,
): Promise<EdirPageData> {
  const data: EdirPageData = {
    workspaces: [],
    workspace: null,
    hasMore: false,
    actions: noActions,
    members: null,
  };
  const prefix = `${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces`;
  async function read<T>(path: string): Promise<T | null> {
    const response = await fetch(`${prefix}${path}`, {
      headers: { cookie },
      cache: "no-store",
    });
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) throw new Error("EDIR unavailable.");
    return response.json() as Promise<T>;
  }
  try {
    const actions = await read<EdirContracts.AvailableActions>(
      requestedWorkspace ? `/available-actions?workspaceId=${encodeURIComponent(requestedWorkspace)}` : "/available-actions",
    );
    if (!actions) {
      data.message =
        "Your session or access has changed. Sign in again or choose another context.";
      return data;
    }
    data.actions = actions;
    if (!actions.readWorkspaces) {
      data.message =
        "You don't have access to Edir records. Contact your organization administrator.";
      return data;
    }
    const collection = await read<{
      workspaces: EdirContracts.Workspace[];
      hasMore: boolean;
    }>("");
    if (!collection) {
      data.message =
        "Your access to Edir records has changed. Refresh or contact your administrator.";
      return data;
    }
    data.workspaces = collection.workspaces;
    data.hasMore = collection.hasMore;
    data.workspace = requestedWorkspace
      ? (data.workspaces.find((w) => w.workspaceId === requestedWorkspace) ??
        null)
      : (data.workspaces[0] ?? null);
    if (requestedWorkspace && !data.workspace) {
      data.message =
        "The selected Edir is not available in this view. Choose an available Edir.";
      return data;
    }
    if (!data.workspace) return data;
    const scoped = await read<EdirContracts.AvailableActions>(
      `/available-actions?workspaceId=${encodeURIComponent(data.workspace.workspaceId)}`,
    );
    if (!scoped) {
      data.actions = noActions;
      data.message =
        "Your access has changed. Refresh or choose another context.";
      return data;
    }
    data.actions = scoped;
    if (data.workspace.status === "ACTIVE" && scoped.readMembers) {
      try {
        data.members = await read<EdirContracts.MembershipPage>(
          `/${encodeURIComponent(data.workspace.workspaceId)}/memberships?limit=20${after ? `&after=${encodeURIComponent(after)}` : ""}`,
        );
      } catch {
        data.message =
          "We couldn't load members. Please refresh and try again.";
      }
    }
    return data;
  } catch {
    data.actions = noActions;
    data.message =
      "We couldn't load Edir information. Please refresh and try again.";
    return data;
  }
}
