import { apiRequest } from "@/src/services/api";
import type { WorkspaceResolution } from "../../../../../../packages/contracts/src/platform/workspace-resolution";
import {
  isCycleFinished,
  type EqubCycle,
  type EqubParticipantPage,
  type EqubParticipation,
  type MembersScope,
} from "./types";
import { workspacePath } from "../workspace-data";

type CyclePage = { items: EqubCycle[]; nextCursor?: string };

export type MemberImportSource =
  | {
      id: string;
      kind: "CYCLE";
      tenantId: string;
      workspaceId: string;
      cycle: EqubCycle;
      name: string;
      details: string;
    }
  | {
      id: string;
      kind: "ORGANIZATION";
      tenantId: string;
      workspaceId: string;
      name: string;
      details: string;
    };

const cyclePath = (tenantId: string, workspaceId: string, cycleId: string) =>
  `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;

async function fetchAllCycles(tenantId: string, workspaceId: string) {
  const base = `${workspacePath(tenantId, workspaceId)}/cycles`;
  const cycles: EqubCycle[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;

  do {
    const page = await apiRequest<CyclePage>(
      `${base}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
    );
    cycles.push(...page.items);
    if (!page.nextCursor) break;
    if (seenCursors.has(page.nextCursor)) {
      throw new Error("Cycle history returned a repeated pagination cursor.");
    }
    seenCursors.add(page.nextCursor);
    cursor = page.nextCursor;
  } while (true);

  return cycles;
}

export async function loadMemberImportSources(
  scope: MembersScope,
  workspaceName: string,
  canReadCycles: boolean,
) {
  const [resolution, cycles] = await Promise.all([
    apiRequest<WorkspaceResolution>("/api/platform/workspace-resolution"),
    canReadCycles ? fetchAllCycles(scope.tenantId, scope.workspaceId) : [],
  ]);

  const closedCycles = cycles.filter(isCycleFinished);
  const cycleSources: MemberImportSource[] = closedCycles.map((cycle) => ({
    id: `cycle:${cycle.equbCycleId}`,
    kind: "CYCLE",
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    cycle,
    name: cycle.name,
    details: `${workspaceName} · ${cycle.lifecycleStatus}`,
  }));
  const organizationSources: MemberImportSource[] =
    resolution.workspaces
      .filter(
        (workspace) =>
          workspace.product === "EQUB" &&
          workspace.tenantId !== scope.tenantId,
      )
      .map((workspace) => ({
        id: `organization:${workspace.tenantId}:${workspace.workspaceId}`,
        kind: "ORGANIZATION" as const,
        tenantId: workspace.tenantId,
        workspaceId: workspace.workspaceId,
        name: workspace.tenantName,
        details: workspace.workspaceName,
      }));

  return [...cycleSources, ...organizationSources];
}

async function fetchOrganizationMembers(source: MemberImportSource) {
  const base = workspacePath(source.tenantId, source.workspaceId);
  const current = await apiRequest<{ cycle: EqubCycle | null }>(
    `${base}/current-cycle`,
  );
  let currentMembers: EqubParticipation[] | undefined;
  if (current.cycle) {
    currentMembers = await fetchCycleMembers(
      source.tenantId,
      source.workspaceId,
      current.cycle.equbCycleId,
    );
    if (currentMembers.length) {
      return { cycle: current.cycle, members: currentMembers };
    }
  }

  const cycles = await fetchAllCycles(source.tenantId, source.workspaceId);
  const closedCycles = cycles
    .filter(isCycleFinished)
    .filter((cycle) => cycle.equbCycleId !== current.cycle?.equbCycleId);

  const fallbackCycle =
    closedCycles[0] ?? current.cycle ?? cycles[0];
  if (!fallbackCycle) {
    return { cycle: undefined, members: [] as EqubParticipation[] };
  }
  if (fallbackCycle.equbCycleId === current.cycle?.equbCycleId) {
    return { cycle: fallbackCycle, members: currentMembers ?? [] };
  }
  const members = await fetchCycleMembers(
    source.tenantId,
    source.workspaceId,
    fallbackCycle.equbCycleId,
  );
  return { cycle: fallbackCycle, members };
}

async function fetchCycleMembers(
  tenantId: string,
  workspaceId: string,
  cycleId: string,
) {
  const items: EqubParticipation[] = [];
  const base = `${cyclePath(tenantId, workspaceId, cycleId)}/participants`;

  for (let page = 1; ; page += 1) {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "100",
      status: "ALL",
      payoutStatus: "ALL",
    });
    const result = await apiRequest<EqubParticipantPage>(`${base}?${params}`);
    items.push(...result.items);
    if (items.length >= result.totalItems || result.items.length === 0) break;
  }

  const uniqueByUser = new Map<string, EqubParticipation>();
  for (const member of items) {
    if (!uniqueByUser.has(member.userId)) uniqueByUser.set(member.userId, member);
  }
  return [...uniqueByUser.values()];
}

export async function loadImportSourceMembers(source: MemberImportSource) {
  if (source.kind === "ORGANIZATION") {
    return fetchOrganizationMembers(source);
  }

  const members = await fetchCycleMembers(
    source.tenantId,
    source.workspaceId,
    source.cycle.equbCycleId,
  );
  return { cycle: source.cycle, members };
}
