import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type { TenantTransaction } from "@biquedir/database";
import { SharedValidation } from "@biquedir/validation";

export const EQUB_FINISHED_STATUSES = [
  "COMPLETED",
  "CLOSED",
  "CANCELLED",
  "ARCHIVED",
  "FINISHED",
];

export async function assertEqubCycleWritable(
  tx: TenantTransaction,
  tenant: string,
  workspaceId: string,
  cycleId: string,
): Promise<void> {
  if (!SharedValidation.UuidSchema.safeParse(cycleId).success) {
    throw new BadRequestException();
  }
  const rows = await tx.$queryRaw<Array<{ lifecycleStatus: string }>>`
    SELECT lifecycle_status AS "lifecycleStatus"
    FROM equb.cycle
    WHERE tenant_id = ${tenant}::uuid
      AND equb_workspace_id = ${workspaceId}::uuid
      AND equb_cycle_id = ${cycleId}::uuid
    FOR UPDATE
  `;
  const cycle = rows[0];
  if (!cycle) throw new NotFoundException();
  if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus.toUpperCase())) {
    throw new ConflictException("Only ready or active EQUB cycles can be modified.");
  }
}

/**
 * Member scoping for EQUB cycles. A member (someone whose only active role in the
 * workspace is EQUB_MEMBER) may see and open only the cycles they belong to; officers
 * (chairperson/secretary/collector, or any non-member role) see everything.
 */
export async function isEqubMemberOnly(
  tx: TenantTransaction,
  tenant: string,
  actor: string,
  workspaceId: string,
): Promise<boolean> {
  const now = new Date();
  const roles = await tx.platformRoleAssignment.findMany({
    where: {
      userId: actor,
      tenantId: tenant,
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      roleRef: { status: "ACTIVE" },
      AND: [{ OR: [{ resourceId: workspaceId, resourceType: "EQUB_WORKSPACE" }, { resourceId: null }] }],
    },
    select: { roleRef: { select: { roleCode: true } } },
  });
  if (!roles.length) return false;
  return roles.every(({ roleRef }) => roleRef.roleCode.toUpperCase() === "EQUB_MEMBER");
}

/** The subset of the given cycle ids that this user participates in — as a position holder or a share holder. */
export async function equbParticipatedCycleIds(
  tx: TenantTransaction,
  tenant: string,
  actor: string,
  candidateIds: string[],
): Promise<Set<string>> {
  if (!candidateIds.length) return new Set();
  const [held, shares] = await Promise.all([
    tx.equbCycleParticipation.findMany({
      where: { tenantId: tenant, userId: actor, currentStatus: "ACTIVE", equbCycleId: { in: candidateIds } },
      select: { equbCycleId: true },
    }),
    tx.equbPositionShareHolder.findMany({
      where: { tenantId: tenant, userId: actor, currentStatus: "ACTIVE", primaryRef: { is: { currentStatus: "ACTIVE", equbCycleId: { in: candidateIds } } } },
      select: { primaryRef: { select: { equbCycleId: true } } },
    }),
  ]);
  return new Set([
    ...held.map((row) => row.equbCycleId),
    ...shares.map((row) => row.primaryRef.equbCycleId),
  ]);
}

/** Throws if a member-only user tries to reach a cycle they do not belong to. Officers pass. */
export async function assertEqubCycleMembership(
  tx: TenantTransaction,
  tenant: string,
  actor: string,
  workspaceId: string,
  cycleId: string,
): Promise<void> {
  if (!(await isEqubMemberOnly(tx, tenant, actor, workspaceId))) return;
  const mine = await equbParticipatedCycleIds(tx, tenant, actor, [cycleId]);
  if (!mine.has(cycleId)) throw new ForbiddenException("You are not a member of this EQUB cycle.");
}
