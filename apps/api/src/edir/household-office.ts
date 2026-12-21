import type { TenantTransaction } from "@biquedir/database";
import { OFFICER_ROLES } from "../platform/roles/officer-roles.js";

/**
 * An office belongs to the person who held it, not to the household. When a household
 * head who is an officer dies or is replaced, their office ends here: their officer role
 * assignments (admin access and officer notifications) and their open entries in this
 * EDIR's office-holder register. The household is not given the office; whoever heads it
 * next is a member until an officer appoints them.
 *
 * Ends the assignments directly rather than through setOfficerRole, so it also works when
 * the actor recording the death or succession is the head themselves.
 * Returns the offices that were ended (empty when the person held none).
 */
export async function endHouseholdHeadOffice(
  tx: TenantTransaction,
  tenantId: string,
  workspace: string,
  userId: string,
  now: Date,
): Promise<string[]> {
  const officerRoles = await tx.platformRole.findMany({
    where: { tenantId, roleCode: { in: [...OFFICER_ROLES] } },
    select: { roleId: true, roleCode: true },
  });
  const held = officerRoles.length
    ? await tx.platformRoleAssignment.findMany({
        where: {
          tenantId,
          userId,
          roleId: { in: officerRoles.map((role) => role.roleId) },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        select: { roleAssignmentId: true, roleId: true },
      })
    : [];
  if (held.length) {
    await tx.platformRoleAssignment.updateMany({
      where: { roleAssignmentId: { in: held.map((row) => row.roleAssignmentId) } },
      data: { effectiveTo: now },
    });
  }
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  await tx.edirOfficeHolderAssignment.updateMany({
    where: { tenantId, edirWorkspaceId: workspace, userId, OR: [{ effectiveTo: null }, { effectiveTo: { gt: today } }] },
    data: { effectiveTo: today },
  });
  const codes = new Map(officerRoles.map((role) => [role.roleId, role.roleCode]));
  return [...new Set(held.map((row) => codes.get(row.roleId)!).filter(Boolean))];
}
