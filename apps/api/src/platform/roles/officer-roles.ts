import { ConflictException, ForbiddenException } from "@nestjs/common";
import type { Prisma, TenantTransaction } from "@biquedir/database";

/**
 * Offices belong to the organization, not to one product: the same chairperson,
 * secretary and collector serve its EDIR and its EQUB. The rules lived inside the
 * EQUB service, which left EDIR with no way to appoint anyone at all.
 *
 * There is no separate administrator: the secretary is the organization's
 * technical officer and is the one who sets the other two up.
 */
export const OFFICER_ROLES = ["CHAIRPERSON", "SECRETARY", "COLLECTOR"] as const;

/** EDIR administrators share the same authority regardless of office. */
export const EDIR_ADMIN_PERMISSION_CODES = [
  "EDIR_WORKSPACE_ACCESS",
  "EDIR_WORKSPACE_READ",
  "EDIR_MEMBERSHIP_READ",
  "EDIR_FAMILY_READ",
  "EDIR_BYLAW_READ",
  "EDIR_WORKSPACE_CREATE",
  "EDIR_RULES_CONFIGURE",
  "EDIR_MEMBERSHIP_CREATE",
  "EDIR_MEMBERSHIP_UPDATE",
  "EDIR_FAMILY_MANAGE",
  "EDIR_BYLAW_MANAGE",
  "EDIR_CONTRIBUTION_READ",
  "EDIR_CONTRIBUTION_CONFIGURE",
  "EDIR_CONTRIBUTION_RECORD",
  "EDIR_MEETING_READ",
  "EDIR_MEETING_MANAGE",
  "EDIR_GOVERNANCE_READ",
  "EDIR_GOVERNANCE_MANAGE",
  "PERSON_READ",
  "PERSON_CREATE",
] as const;

const EDIR_MEMBER_PERMISSION_CODES = [
  "EDIR_WORKSPACE_ACCESS",
  "EDIR_WORKSPACE_READ",
  "EDIR_BYLAW_READ",
] as const;

/**
 * Install the four membership role definitions for an EDIR tenant. This is
 * idempotent so it also repairs older tenants when an officer is assigned.
 */
export async function ensureEdirRoleCatalog(tx: Prisma.TransactionClient, tenantId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"EDIR_ROLE_CATALOG:" + tenantId}, 0))::text`;

  const permissionRows = await tx.platformPermission.findMany({
    where: { permissionCode: { in: [...EDIR_ADMIN_PERMISSION_CODES] } },
    select: { permissionId: true, permissionCode: true },
  });
  const permissionIds = new Map(permissionRows.map(({ permissionId, permissionCode }) => [permissionCode, permissionId]));
  const missing = EDIR_ADMIN_PERMISSION_CODES.filter((code) => !permissionIds.has(code));
  if (missing.length) {
    throw new ConflictException(`Required EDIR permissions are not installed: ${missing.join(", ")}. Contact your system administrator.`);
  }

  const definitions = [
    { code: "EDIR_MEMBER", name: "EDIR Member", domainScope: "EDIR", permissions: EDIR_MEMBER_PERMISSION_CODES },
    ...OFFICER_ROLES.map((code) => ({ code, name: code.charAt(0) + code.slice(1).toLocaleLowerCase(), domainScope: null, permissions: EDIR_ADMIN_PERMISSION_CODES })),
  ] as const;

  for (const definition of definitions) {
    const role = await tx.platformRole.findFirst({
      where: { tenantId, roleCode: definition.code },
      select: { roleId: true },
    });
    const roleRow = role
      ? await tx.platformRole.update({
          where: { roleId: role.roleId },
          data: { ownerScope: "TENANT", name: definition.name, domainScope: definition.domainScope, status: "ACTIVE" },
          select: { roleId: true },
        })
      : await tx.platformRole.create({
          data: { ownerScope: "TENANT", tenantId, roleCode: definition.code, name: definition.name, domainScope: definition.domainScope, status: "ACTIVE" },
          select: { roleId: true },
        });
    const grantedIds = definition.permissions.map((code) => permissionIds.get(code)!);
    await tx.platformRolePermission.createMany({
      data: grantedIds.map((permissionId) => ({ roleId: roleRow.roleId, permissionId })),
      skipDuplicates: true,
    });
    await tx.platformRolePermission.deleteMany({
      where: { roleId: roleRow.roleId, permissionId: { notIn: grantedIds } },
    });
  }
}

/** Keep an existing member's platform grant aligned with their EDIR role. */
export async function synchronizeEdirMembershipRole(
  tx: Prisma.TransactionClient,
  tenantId: string,
  workspaceId: string,
  userId: string,
  now = new Date(),
) {
  const membership = await tx.edirMembership.findFirst({
    where: { tenantId, edirWorkspaceId: workspaceId, userId, currentStatus: "ACTIVE" },
    select: { memberRole: true },
  });
  const memberRole = membership?.memberRole?.toUpperCase();
  const access = await tx.platformTenantAccess.findFirst({
    where: {
      tenantId,
      userId,
      accessStatus: "ACTIVE",
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    select: { tenantAccessId: true },
  });
  if (!access) return;

  const officerRoleRows = await tx.platformRole.findMany({
    where: { tenantId, roleCode: { in: [...OFFICER_ROLES] } },
    select: { roleId: true, roleCode: true },
  });
  const existingAssignments = await tx.platformRoleAssignment.findMany({
    where: {
      tenantId,
      tenantAccessId: access.tenantAccessId,
      userId,
      roleId: { in: officerRoleRows.map((row) => row.roleId) },
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    select: { roleId: true, resourceType: true, resourceId: true, roleRef: { select: { roleCode: true } } },
  });
  const assignedOfficerRole = existingAssignments.find((assignment) =>
    OFFICER_ROLES.includes(assignment.roleRef.roleCode.toUpperCase() as OfficerRole),
  )?.roleRef.roleCode.toUpperCase();
  const wantedRole = membership
    ? (memberRole && OFFICER_ROLES.includes(memberRole as OfficerRole) ? memberRole : undefined)
    : assignedOfficerRole;
  if (!wantedRole) return;

  await ensureEdirRoleCatalog(tx, tenantId);
  const role = await tx.platformRole.findFirst({
    where: { tenantId, roleCode: wantedRole, status: "ACTIVE" },
    select: { roleId: true },
  });
  if (!role) return;

  const assignments = await tx.platformRoleAssignment.findMany({
    where: {
      tenantId,
      tenantAccessId: access.tenantAccessId,
      userId,
      roleId: { in: officerRoleRows.map((row) => row.roleId) },
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    select: { roleAssignmentId: true, roleId: true, resourceType: true, resourceId: true, domainScope: true },
  });

  for (const assignment of assignments) {
    if (assignment.roleId === role.roleId) {
      if (assignment.domainScope !== "EDIR" || assignment.resourceType !== "EDIR_WORKSPACE" || assignment.resourceId !== workspaceId) {
        await tx.platformRoleAssignment.update({
          where: { roleAssignmentId: assignment.roleAssignmentId },
          data: { domainScope: "EDIR", resourceType: "EDIR_WORKSPACE", resourceId: workspaceId },
        });
      }
    } else if (
      assignment.resourceType === "EDIR_WORKSPACE" && assignment.resourceId === workspaceId
    ) {
      await tx.platformRoleAssignment.update({
        where: { roleAssignmentId: assignment.roleAssignmentId },
        data: { effectiveTo: now },
      });
    }
  }

  if (!assignments.some((assignment) =>
    assignment.roleId === role.roleId &&
    (assignment.resourceType === null || assignment.resourceType === "EDIR_WORKSPACE" && assignment.resourceId === workspaceId),
  )) {
    await tx.platformRoleAssignment.create({
      data: {
        tenantId,
        userId,
        tenantAccessId: access.tenantAccessId,
        roleId: role.roleId,
        domainScope: "EDIR",
        resourceType: "EDIR_WORKSPACE",
        resourceId: workspaceId,
      },
    });
  }
}

export type OfficerRole = (typeof OFFICER_ROLES)[number];

export function isOfficerRole(value: string | null | undefined): value is OfficerRole {
  return OFFICER_ROLES.includes((value ?? "").trim().toUpperCase() as OfficerRole);
}

/**
 * An office may only be changed by one of the other two officers. Nobody may
 * appoint or remove themselves from their own office, so a holder can neither
 * entrench themselves nor resign the duty unilaterally.
 */
async function assertMayChangeOffice(
  tx: TenantTransaction,
  tenant: string,
  actor: string,
  targetRole: string,
  targetUserId: string,
) {
  const held = await tx.$queryRaw<Array<{ roleCode: string }>>`
    SELECT r.role_code AS "roleCode"
      FROM platform.role_assignment ra
      JOIN platform.role r ON r.role_id = ra.role_id
     WHERE ra.tenant_id = ${tenant}::uuid AND ra.user_id = ${actor}::uuid
       AND r.role_code = ANY(${[...OFFICER_ROLES]}::text[])
       AND ra.effective_from <= NOW()
       AND (ra.effective_to IS NULL OR ra.effective_to > NOW())`;
  const mine = new Set(held.map((row) => row.roleCode.toUpperCase()));
  if (!mine.size)
    throw new ForbiddenException("Only the chairperson, secretary or collector can change who holds an office.");
  if (actor === targetUserId)
    throw new ForbiddenException("An officer cannot change their own office; one of the other two must do it.");
  if (mine.has(targetRole))
    throw new ForbiddenException(`The ${targetRole.toLowerCase()} cannot appoint or remove another ${targetRole.toLowerCase()}.`);
}

/**
 * Puts a member in an office, or takes them out of one. An office hangs off the
 * member's access to this organization and role_assignment.user_id cannot be
 * null, so a member with no access genuinely cannot hold one: that is reported
 * rather than passed over. Only officer assignments are touched, so a membership
 * role such as EQUB_MEMBER survives being made secretary.
 */
export async function setOfficerRole(
  tx: TenantTransaction,
  tenant: string,
  actor: string,
  userId: string,
  role: string | null,
  product: "EDIR" | "EQUB" = "EQUB",
  workspaceId?: string,
) {
  const wanted = (role ?? "").trim().toUpperCase();
  const wantsOffice = isOfficerRole(wanted);
  const now = new Date();

  if (product === "EDIR") await ensureEdirRoleCatalog(tx, tenant);

  const access = await tx.platformTenantAccess.findFirst({
    where: { tenantId: tenant, userId, accessStatus: "ACTIVE" },
    select: { tenantAccessId: true, userId: true },
  });
  if (!access) {
    if (!wantsOffice) return;
    throw new ConflictException(
      "This member has no account in this organization yet, so they cannot hold a role. Give them access first.",
    );
  }

  let officerRoles = await tx.platformRole.findMany({
    where: { tenantId: tenant, roleCode: { in: [...OFFICER_ROLES] }, status: "ACTIVE" },
    select: { roleId: true, roleCode: true },
  });
  let target = wantsOffice
    ? officerRoles.find((row) => row.roleCode.toUpperCase() === wanted)
    : undefined;
  if (wantsOffice && !target && product === "EQUB") {
    const permissionsRole = officerRoles.find((row) => row.roleCode.toUpperCase() === "SECRETARY")
      ?? officerRoles.find((row) => row.roleCode.toUpperCase() !== wanted);
    if (!permissionsRole)
      throw new ConflictException("The organization administrator role is not configured. Contact your platform administrator.");
    const createdRole = await tx.platformRole.create({
      data: {
        ownerScope: "TENANT", tenantId: tenant, roleCode: wanted,
        name: wanted.charAt(0) + wanted.slice(1).toLocaleLowerCase(), domainScope: null, status: "ACTIVE",
      },
      select: { roleId: true, roleCode: true },
    });
    const permissionGrants = await tx.platformRolePermission.findMany({
      where: { roleId: permissionsRole.roleId }, select: { permissionId: true },
    });
    if (!permissionGrants.length)
      throw new ConflictException("The organization administrator role has no permissions configured. Contact your platform administrator.");
    await tx.platformRolePermission.createMany({
      data: permissionGrants.map(({ permissionId }) => ({ roleId: createdRole.roleId, permissionId })), skipDuplicates: true,
    });
    target = createdRole;
    officerRoles = [...officerRoles, createdRole];
  }
  if (wantsOffice && !target)
    throw new ConflictException(`This organization has no ${wanted.toLowerCase()} role configured.`);

  const held = await tx.platformRoleAssignment.findMany({
    where: {
      tenantId: tenant,
      tenantAccessId: access.tenantAccessId,
      roleId: { in: officerRoles.map((row) => row.roleId) },
      ...(product === "EDIR" && workspaceId
        ? { OR: [{ resourceType: null }, { resourceType: "EDIR_WORKSPACE", resourceId: workspaceId }] }
        : {}),
      effectiveFrom: { lte: now },
      AND: [{ OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }],
    },
    select: { roleAssignmentId: true, roleId: true },
  });
  if (target && held.some((row) => row.roleId === target.roleId)) return;

  // Nothing is changing unless an office is being given or taken away.
  const losing = officerRoles.filter((row) => held.some((h) => h.roleId === row.roleId));
  if (product === "EQUB") {
    if (target) await assertMayChangeOffice(tx, tenant, actor, target.roleCode.toUpperCase(), userId);
    for (const row of losing)
      await assertMayChangeOffice(tx, tenant, actor, row.roleCode.toUpperCase(), userId);
  }

  // One office at a time, so an earlier one is ended rather than left running.
  for (const row of held) {
    await tx.platformRoleAssignment.update({
      where: { roleAssignmentId: row.roleAssignmentId },
      data: { effectiveTo: now },
    });
  }
  if (target) {
    await tx.platformRoleAssignment.create({
      data: {
        tenantId: tenant,
        ...(product === "EDIR" ? {
          domainScope: "EDIR",
          ...(workspaceId ? { resourceType: "EDIR_WORKSPACE", resourceId: workspaceId } : {}),
        } : {}),
        userId: access.userId,
        tenantAccessId: access.tenantAccessId,
        roleId: target.roleId,
        assignedByUserId: actor,
      },
    });
  }
}

/** Splits a written full name into the three parts an account stores. */
export function splitFullName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    givenName: parts[0] ?? "",
    fatherName: parts[1] ?? null,
    grandfatherName: parts.slice(2).join(" ") || null,
  };
}
