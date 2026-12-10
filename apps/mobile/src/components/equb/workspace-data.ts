import { apiRequest } from "@/src/services/api";
import type {
  EqubCycle,
  EqubCycleOverview,
  EqubWorkspace,
} from "../../../../../packages/contracts/src/equb";
import type { HistoricalEqubCycleContext } from "@/src/store/tenant.store";

export type EqubWorkspaceData = EqubWorkspace;

export type EqubAvailableActions = {
  readCycles: boolean;
  configureCycles: boolean;
  createCycles: boolean;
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
  currentCycle: EqubCycle | null;
  overview: EqubCycleOverview | null;
  isHistorical: boolean;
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
    createCycles: allowed.has("EQUB_CYCLE_CREATE"),
    activateCycles: allowed.has("EQUB_CYCLE_ACTIVATE"),
    readParticipants: allowed.has("EQUB_PARTICIPATION_READ"),
    createParticipants: allowed.has("EQUB_PARTICIPATION_CREATE"),
    readSavings: allowed.has("EQUB_SAVING_READ"),
    manageSavingRecords: allowed.has("EQUB_SAVING_RECORD"),
    readPersons: allowed.has("PERSON_READ"),
    createPersons: allowed.has("PERSON_CREATE"),
  };
}

export function actionsForCycleContext(
  actions: EqubAvailableActions,
  isHistorical: boolean,
): EqubAvailableActions {
  if (!isHistorical) return actions;
  return {
    ...actions,
    configureCycles: false,
    createCycles: false,
    activateCycles: false,
    createParticipants: false,
    manageSavingRecords: false,
    createPersons: false,
  };
}

export const workspacePath = (tenantId: string, workspaceId?: string) =>
  `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces${
    workspaceId ? `/${encodeURIComponent(workspaceId)}` : ""
  }`;

export async function loadEqubWorkspace(
  tenantId: string,
  historicalContext?: HistoricalEqubCycleContext,
  selectedWorkspaceId?: string,
  memberView = false,
): Promise<EqubWorkspaceDataResult> {
  const base = workspacePath(tenantId);

  const collection = await apiRequest<WorkspacePage>(base);

  const firstWorkspace = selectedWorkspaceId
    ? collection.items.find(
        (item) => item.equbWorkspaceId === selectedWorkspaceId,
      )
    : collection.items[0];
  if (selectedWorkspaceId && !firstWorkspace) {
    throw new Error("The selected EQUB workspace is no longer available.");
  }
  if (!firstWorkspace) {
    return {
      workspace: null,
      actions: availableActions(null),
      cycle: null,
      currentCycle: null,
      overview: null,
      isHistorical: false,
    };
  }

  const workspace = await apiRequest<EqubWorkspaceData>(
    workspacePath(tenantId, firstWorkspace.equbWorkspaceId),
  );
  const actions = availableActions(workspace);
  const historicalCycleId =
    historicalContext?.tenantId === tenantId &&
    historicalContext.workspaceId === workspace.equbWorkspaceId
      ? historicalContext.cycleId
      : undefined;
  const isHistorical = historicalCycleId !== undefined;
  if (!actions.readCycles) {
    return {
      workspace,
      actions,
      cycle: null,
      currentCycle: null,
      overview: null,
      isHistorical,
    };
  }

  const { cycle: currentCycle } = await apiRequest<CurrentCycle>(
    `${workspacePath(tenantId, workspace.equbWorkspaceId)}/current-cycle`,
  );
  const cycle =
    historicalCycleId && historicalCycleId !== currentCycle?.equbCycleId
      ? await apiRequest<EqubCycle>(
          `${workspacePath(tenantId, workspace.equbWorkspaceId)}/cycles/${encodeURIComponent(historicalCycleId)}`,
        )
      : currentCycle;
  const overview = cycle && !memberView
    ? await apiRequest<EqubCycleOverview>(
        `${workspacePath(tenantId, workspace.equbWorkspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}/overview`,
      )
    : null;

  return { workspace, actions, cycle, currentCycle, overview, isHistorical };
}
