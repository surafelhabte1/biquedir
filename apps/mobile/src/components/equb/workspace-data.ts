import { apiRequest } from "@/src/services/api";
import type {
  EqubCycle,
  EqubCycleOverview,
  EqubWorkspace,
} from "../../../../../packages/contracts/src/equb";

export type EqubWorkspaceData = EqubWorkspace;

export type EqubAvailableActions = {
  readCycles: boolean;
  configureCycles: boolean;
  // Running the draw, as on the web.
  activateCycles: boolean;
  readParticipants: boolean;
  createParticipants: boolean;
  readSavings: boolean;
  manageSavingRecords: boolean;
  readPersons: boolean;
  createPersons: boolean;
};

export type EqubWorkspaceDataResult = {
  workspace: EqubWorkspaceData | null;
  actions: EqubAvailableActions;
  cycle: EqubCycle | null;
  overview: EqubCycleOverview | null;
};

type WorkspacePage = { items: EqubWorkspaceData[] };
type CurrentCycle = { cycle: EqubCycle | null };

export function availableActions(
  workspace: EqubWorkspaceData | null,
): EqubAvailableActions {
  const allowed = new Set(workspace?.allowedActions ?? []);
  return {
    readCycles: allowed.has("EQUB_CYCLE_READ"),
    configureCycles: allowed.has("EQUB_CYCLE_CONFIGURE"),
    activateCycles: allowed.has("EQUB_CYCLE_ACTIVATE"),
    readParticipants: allowed.has("EQUB_PARTICIPATION_READ"),
    createParticipants: allowed.has("EQUB_PARTICIPATION_CREATE"),
    readSavings: allowed.has("EQUB_SAVING_READ"),
    manageSavingRecords: allowed.has("EQUB_SAVING_RECORD"),
    readPersons: allowed.has("PERSON_READ"),
    createPersons: allowed.has("PERSON_CREATE"),
  };
}

export const workspacePath = (tenantId: string, workspaceId?: string) =>
  `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces${
    workspaceId ? `/${encodeURIComponent(workspaceId)}` : ""
  }`;

export async function loadEqubWorkspace(
  tenantId: string,
): Promise<EqubWorkspaceDataResult> {
  const base = workspacePath(tenantId);

  const collection = await apiRequest<WorkspacePage>(base);

  const firstWorkspace = collection.items[0];
  if (!firstWorkspace) {
    return {
      workspace: null,
      actions: availableActions(null),
      cycle: null,
      overview: null,
    };
  }

  const workspace = await apiRequest<EqubWorkspaceData>(
    workspacePath(tenantId, firstWorkspace.equbWorkspaceId),
  );
  const actions = availableActions(workspace);
  if (!actions.readCycles) {
    return { workspace, actions, cycle: null, overview: null };
  }

  const { cycle } = await apiRequest<CurrentCycle>(
    `${workspacePath(tenantId, workspace.equbWorkspaceId)}/current-cycle`,
  );
  const overview = cycle
    ? await apiRequest<EqubCycleOverview>(
        `${workspacePath(tenantId, workspace.equbWorkspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}/overview`,
      )
    : null;

  return { workspace, actions, cycle, overview };
}
