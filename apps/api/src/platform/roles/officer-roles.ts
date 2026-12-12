import { ConflictException, ForbiddenException } from "@nestjs/common";
import type { TenantTransaction } from "@biquedir/database";
import { administratorPermissions, type ProductDomain } from "./administrator-permissions.js";

/**
 * Offices belong to the organization, not to one product: the same chairperson,
 * secretary and collector serve its EDIR and its EQUB. The rules lived inside the
 * EQUB service, which left EDIR with no way to appoint anyone at all.
 *
 * The configured officers manage organization membership and office assignments.
 */
export const OFFICER_ROLES = ["CHAIRPERSON", "SECRETARY", "COLLECTOR"] as const;

export type OfficerRole = (typeof OFFICER_ROLES)[number];

export function isOfficerRole(value: string | null | undefined): value is OfficerRole {
  return OFFICER_ROLES.includes((value ?? "").trim().toUpperCase() as OfficerRole);
}

/**
 * Any current officer may update another member's office. Only the chairperson
 * may update their own office.
 */
async function assertMayChangeOffice(
  tx: TenantTransaction,
  tenant: string,
  actor: string,
) {
  const held = await tx.$queryRaw<Array<{ roleCode: string }>>`
    SELECT r.role_code AS "roleCode"
      FROM platform.role_assignment ra
      JOIN platform.role r ON r.role_id = ra.role_id
     WHERE ra.tenant_id = ${tenant}::uuid AND ra.user_id = ${actor}::uuid
       AND r.role_code = ANY(${[...OFFICER_ROLES]}::text[])
       AND ra.effective_from <= NOW()
       AND (ra.effective_to IS NULL OR ra.effective_to > NOW())`;
  if (!held.length)
    throw new ForbiddenException("Only the chairperson, secretary or collector can change who holds an office.");
}

export async function isCurrentChairperson(
  tx: TenantTransaction,
  tenant: string,
  userId: string,
) {
  const held = await tx.$queryRaw<Array<{ roleCode: string }>>`
    SELECT r.role_code AS "roleCode"
      FROM platform.role_assignment ra
      JOIN platform.tenant_access ta
        ON ta.tenant_access_id = ra.tenant_access_id
        AND ta.tenant_id = ra.tenant_id
      JOIN platform.role r ON r.role_id = ra.role_id
     WHERE ra.tenant_id = ${tenant}::uuid
       AND ra.user_id = ${userId}::uuid
       AND r.role_code = 'CHAIRPERSON'
       AND r.status = 'ACTIVE'
       AND ta.access_status = 'ACTIVE'
       AND ta.effective_to IS NULL
       AND ra.effective_from <= NOW()
       AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
     LIMIT 1`;
  return held.length > 0;
}

export async function assertNotCurrentChairperson(
  tx: TenantTransaction,
  tenant: string,
  userId: string,
) {
  const role = await tx.platformRole.findFirst({
    where: { tenantId: tenant, roleCode: "CHAIRPERSON", status: "ACTIVE" },
    select: { roleId: true },
  });
  if (!role) return;
  await tx.$queryRaw`SELECT role_id FROM platform.role
    WHERE tenant_id = ${tenant}::uuid AND role_id = ${role.roleId}::uuid
    FOR UPDATE`;
  if (await isCurrentChairperson(tx, tenant, userId)) {
    throw new ConflictException("Transfer ownership before removing or deactivating the current Chairperson.");
  }
}

/**
 * Synchronizes a member's officer assignments. A member may hold several offices,
 * while each office still has one holder. Only officer assignments are touched, so
 * a membership role such as EQUB_MEMBER survives office changes.
 */
type SetOfficerRoleOptions = {
  allowedRoles?: readonly string[];
  allowPeerChanges?: boolean;
  allowDuplicateHolders?: boolean;
  allowOwnershipTransfer?: boolean;
};

export async function setOfficerRoles(
  tx: TenantTransaction,
  tenant: string,
  actor: string,
  userId: string,
  roles: readonly string[],
  options: SetOfficerRoleOptions = {},
) {
  const wanted = [...new Set(roles.map((role) => role.trim().toUpperCase()))];
  if (wanted.some((role) => !isOfficerRole(role)))
    throw new ConflictException("Choose only officer roles configured for this organization.");
  const now = new Date();

  const access = await tx.platformTenantAccess.findFirst({
    where: { tenantId: tenant, userId, accessStatus: "ACTIVE" },
    select: { tenantAccessId: true, userId: true },
  });
  if (!access) {
    if (wanted.length === 0) return;
    throw new ConflictException(
      "This member has no account in this organization yet, so they cannot hold a role. Give them access first.",
    );
  }

  const officerRoles = await tx.platformRole.findMany({
    where: { tenantId: tenant, roleCode: { in: [...OFFICER_ROLES] }, status: "ACTIVE" },
    select: { roleId: true, roleCode: true },
  });
  const targets = wanted.map((role) => {
    const target = officerRoles.find((row) => row.roleCode.toUpperCase() === role);
    if (!target)
      throw new ConflictException(`This organization has no ${role.toLowerCase()} role configured.`);
    return target;
  });
  const roleIds = officerRoles.map((role) => role.roleId).sort();
  if (roleIds.length) {
    await tx.$queryRaw`SELECT role_id FROM platform.role
      WHERE tenant_id = ${tenant}::uuid AND role_id = ANY(${roleIds}::uuid[])
      ORDER BY role_id FOR UPDATE`;
  }

  const held = await tx.platformRoleAssignment.findMany({
    where: {
      tenantId: tenant,
      tenantAccessId: access.tenantAccessId,
      roleId: { in: officerRoles.map((row) => row.roleId) },
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    select: { roleAssignmentId: true, roleId: true },
  });
  const heldRoleIds = new Set(held.map((row) => row.roleId));
  const wantedRoleIds = new Set(targets.map((row) => row.roleId));
  const chairpersonRole = officerRoles.find((role) => role.roleCode.toUpperCase() === "CHAIRPERSON");
  if (
    chairpersonRole &&
    heldRoleIds.has(chairpersonRole.roleId) &&
    !wantedRoleIds.has(chairpersonRole.roleId) &&
    !options.allowOwnershipTransfer
  ) {
    throw new ConflictException("Transfer ownership before changing the current Chairperson assignment.");
  }
  if (options.allowedRoles) {
    const allowed = new Set(options.allowedRoles.map((role) => role.toUpperCase()));
    const disabled = targets.find(
      (role) => !heldRoleIds.has(role.roleId) && !allowed.has(role.roleCode.toUpperCase()),
    );
    if (disabled)
      throw new ConflictException(`The ${disabled.roleCode.toLowerCase()} role is not enabled in this cycle's setup.`);
  }
  const changed =
    held.some((row) => !wantedRoleIds.has(row.roleId)) ||
    targets.some((row) => !heldRoleIds.has(row.roleId));
  if (!changed) return;

  if (actor === userId) {
    if (!(await isCurrentChairperson(tx, tenant, actor)))
      throw new ForbiddenException("An officer cannot change their own office; another officer must do it.");
  } else if (!options.allowPeerChanges) {
    await assertMayChangeOffice(tx, tenant, actor);
  }

  if (!options.allowDuplicateHolders) {
    for (const target of targets) {
      if (heldRoleIds.has(target.roleId)) continue;
      const existingHolder = await tx.$queryRaw<{ userId: string }[]>`
        SELECT ra.user_id AS "userId"
        FROM platform.role_assignment ra
        JOIN platform.tenant_access ta
          ON ta.tenant_access_id = ra.tenant_access_id
          AND ta.tenant_id = ra.tenant_id
        WHERE ra.tenant_id = ${tenant}::uuid
          AND ra.role_id = ${target.roleId}::uuid
          AND ra.user_id <> ${userId}::uuid
          AND ta.access_status = 'ACTIVE'
          AND ta.effective_to IS NULL
          AND ra.effective_from <= ${now}
          AND (ra.effective_to IS NULL OR ra.effective_to > ${now})
        LIMIT 1
      `;
      if (existingHolder.length)
        throw new ConflictException(`The ${target.roleCode.toLowerCase()} role is already assigned to another member.`);
    }
  }

  for (const row of held.filter((assignment) => !wantedRoleIds.has(assignment.roleId))) {
    await tx.platformRoleAssignment.update({
      where: { roleAssignmentId: row.roleAssignmentId },
      data: { effectiveTo: now },
    });
  }
  for (const target of targets.filter((role) => !heldRoleIds.has(role.roleId))) {
    await tx.platformRoleAssignment.create({
      data: {
        tenantId: tenant,
        userId: access.userId,
        tenantAccessId: access.tenantAccessId,
        roleId: target.roleId,
        assignedByUserId: actor,
      },
    });
  }
}

/** Backwards-compatible single-role update used by older member forms. */
export async function setOfficerRole(
  tx: TenantTransaction,
  tenant: string,
  actor: string,
  userId: string,
  role: string | null,
  options: SetOfficerRoleOptions = {},
) {
  const wanted = (role ?? "").trim().toUpperCase();
  return setOfficerRoles(
    tx,
    tenant,
    actor,
    userId,
    wanted && wanted !== "MEMBER" ? [wanted] : [],
    options,
  );
}

/**
 * EDIR office changes. Kept exactly as before the EQUB multi-office rewrite
 * (setOfficerRoles below): one office per member, nobody changes their own
 * office, and the chairperson can be moved by another officer without an
 * ownership-transfer step.
 *
 * Puts a member in an office, or takes them out of one. An office hangs off the
 * member's access to this organization and role_assignment.user_id cannot be
 * null, so a member with no access genuinely cannot hold one: that is reported
 * rather than passed over. Only officer assignments are touched, so a membership
 * role such as EQUB_MEMBER survives being made secretary.
 */
export async function setEdirOfficerRole(
  tx: TenantTransaction,
  tenant: string,
  actor: string,
  userId: string,
  role: string | null,
  options: { allowedRoles?: readonly string[]; allowPeerChanges?: boolean; allowDuplicateHolders?: boolean } = {},
) {
  const wanted = (role ?? "").trim().toUpperCase();
  const wantsOffice = isOfficerRole(wanted);
  if (wanted && wanted !== "MEMBER" && !wantsOffice)
    throw new ConflictException("Choose Member or an officer role configured for this organization.");
  if (wantsOffice && options.allowedRoles && !options.allowedRoles.some((allowed) => allowed.toUpperCase() === wanted))
    throw new ConflictException(`The ${wanted.toLowerCase()} role is not enabled in this cycle's setup.`);
  const now = new Date();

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

  const officerRoles = await tx.platformRole.findMany({
    where: { tenantId: tenant, roleCode: { in: [...OFFICER_ROLES] }, status: "ACTIVE" },
    select: { roleId: true, roleCode: true },
  });
  const target = wantsOffice
    ? officerRoles.find((row) => row.roleCode.toUpperCase() === wanted)
    : undefined;
  if (wantsOffice && !target)
    throw new ConflictException(`This organization has no ${wanted.toLowerCase()} role configured.`);

  // Serialize assignment changes for this office across the tenant.
  if (target) {
    await tx.$queryRaw`SELECT role_id FROM platform.role WHERE tenant_id = ${tenant}::uuid AND role_id = ${target.roleId}::uuid FOR UPDATE`;
  }

  const held = await tx.platformRoleAssignment.findMany({
    where: {
      tenantId: tenant,
      tenantAccessId: access.tenantAccessId,
      roleId: { in: officerRoles.map((row) => row.roleId) },
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    select: { roleAssignmentId: true, roleId: true },
  });
  if ((target && held.some((row) => row.roleId === target.roleId)) || (!target && held.length === 0)) return;

  if (target && !options.allowDuplicateHolders) {
    const existingHolder = await tx.$queryRaw<{ userId: string }[]>`
      SELECT ra.user_id AS "userId"
      FROM platform.role_assignment ra
      JOIN platform.tenant_access ta
        ON ta.tenant_access_id = ra.tenant_access_id
        AND ta.tenant_id = ra.tenant_id
      WHERE ra.tenant_id = ${tenant}::uuid
        AND ra.role_id = ${target.roleId}::uuid
        AND ra.user_id <> ${userId}::uuid
        AND ta.access_status = 'ACTIVE'
        AND ta.effective_to IS NULL
        AND ra.effective_from <= ${now}
        AND (ra.effective_to IS NULL OR ra.effective_to > ${now})
      LIMIT 1
    `;
    if (existingHolder.length)
      throw new ConflictException(`The ${wanted.toLowerCase()} role is already assigned to another member.`);
  }

  // Nothing is changing unless an office is being given or taken away.
  if (actor === userId)
    throw new ForbiddenException("An officer cannot change their own office; another officer must do it.");
  if (!options.allowPeerChanges) await assertMayChangeOffice(tx, tenant, actor);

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
        userId: access.userId,
        tenantAccessId: access.tenantAccessId,
        roleId: target.roleId,
        assignedByUserId: actor,
      },
    });
  }
}

export async function ensureEdirRoleCatalog(tx: TenantTransaction, tenantId: string) {
  return ensureRoleCatalog(tx, tenantId, "EDIR");
}

export async function ensureEqubRoleCatalog(tx: TenantTransaction, tenantId: string) {
  return ensureRoleCatalog(tx, tenantId, "EQUB");
}

/** Adds the product's standard officer permissions to the supplied tenant roles. */
export async function ensureOfficerRolePermissions(
  tx: TenantTransaction,
  tenantId: string,
  domain: ProductDomain,
  roleIds: readonly string[],
) {
  if (!roleIds.length) return;
  const requiredCodes = administratorPermissions[domain];
  const permissions = await tx.platformPermission.findMany({
    where: { permissionCode: { in: requiredCodes } },
    select: { permissionId: true },
  });
  if (permissions.length !== requiredCodes.length) {
    throw new ConflictException(
      `Required ${domain} officer permissions are not installed. Contact the system administrator.`,
    );
  }
  await tx.platformRolePermission.createMany({
    data: roleIds.flatMap((roleId) =>
      permissions.map(({ permissionId }) => ({ roleId, permissionId })),
    ),
    skipDuplicates: true,
  });
}

/** Ensure a demoted EDIR officer keeps the ordinary member workspace access. */
export async function ensureEdirMemberWorkspaceAccess(
  tx: TenantTransaction,
  tenantId: string,
  workspaceId: string,
  actor: string,
  userId: string,
) {
  const access = await tx.platformTenantAccess.findFirst({
    where: { tenantId, userId, accessStatus: "ACTIVE" },
    select: { tenantAccessId: true },
  });
  if (!access) throw new ConflictException("This member has no active organization access.");

  const existingRole = await tx.platformRole.findFirst({
    where: { tenantId, roleCode: "EDIR_MEMBER" },
    select: { roleId: true, status: true },
  });
  const role = existingRole
    ? await tx.platformRole.update({
        where: { roleId: existingRole.roleId },
        data: { status: "ACTIVE", domainScope: "EDIR" },
        select: { roleId: true },
      })
    : await tx.platformRole.create({
        data: {
          ownerScope: "TENANT",
          tenantId,
          roleCode: "EDIR_MEMBER",
          name: "EDIR Member",
          domainScope: "EDIR",
          status: "ACTIVE",
        },
        select: { roleId: true },
      });
  const permissions = await tx.platformPermission.findMany({
    where: { permissionCode: { in: ["EDIR_WORKSPACE_ACCESS", "EDIR_WORKSPACE_READ"] } },
    select: { permissionId: true, permissionCode: true },
  });
  if (permissions.length !== 2) throw new ConflictException("EDIR member workspace permissions are not configured.");
  await tx.platformRolePermission.createMany({
    data: permissions.map(({ permissionId }) => ({ roleId: role.roleId, permissionId })),
    skipDuplicates: true,
  });

  const activeAssignment = await tx.platformRoleAssignment.findFirst({
    where: {
      tenantId,
      userId,
      tenantAccessId: access.tenantAccessId,
      roleId: role.roleId,
      domainScope: "EDIR",
      resourceType: "EDIR_WORKSPACE",
      resourceId: workspaceId,
      effectiveFrom: { lte: new Date() },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
    },
    select: { roleAssignmentId: true },
  });
  if (!activeAssignment) {
    await tx.platformRoleAssignment.create({
      data: {
        tenantId,
        userId,
        tenantAccessId: access.tenantAccessId,
        roleId: role.roleId,
        domainScope: "EDIR",
        resourceType: "EDIR_WORKSPACE",
        resourceId: workspaceId,
        assignedByUserId: actor,
      },
    });
  }
}

/** Grant an enrolled EQUB member the role that lets them reach the workspace and their
 *  own savings/cycle. Without it they can sign in but resolve to no workspace. */
export async function ensureEqubMemberWorkspaceAccess(
  tx: TenantTransaction,
  tenantId: string,
  workspaceId: string,
  actor: string,
  userId: string,
) {
  const access = await tx.platformTenantAccess.findFirst({
    where: { tenantId, userId, accessStatus: "ACTIVE" },
    select: { tenantAccessId: true },
  });
  if (!access) throw new ConflictException("This member has no active organization access.");

  const existingRole = await tx.platformRole.findFirst({
    where: { tenantId, roleCode: "EQUB_MEMBER" },
    select: { roleId: true },
  });
  const role = existingRole
    ? await tx.platformRole.update({
        where: { roleId: existingRole.roleId },
        data: { status: "ACTIVE", domainScope: "EQUB" },
        select: { roleId: true },
      })
    : await tx.platformRole.create({
        data: { ownerScope: "TENANT", tenantId, roleCode: "EQUB_MEMBER", name: "EQUB Member", domainScope: "EQUB", status: "ACTIVE" },
        select: { roleId: true },
      });
  const codes = ["EQUB_WORKSPACE_ACCESS", "EQUB_WORKSPACE_READ", "EQUB_CYCLE_READ", "EQUB_PARTICIPATION_READ", "EQUB_SAVING_READ", "PERSON_READ"];
  const permissions = await tx.platformPermission.findMany({
    where: { permissionCode: { in: codes } },
    select: { permissionId: true },
  });
  if (permissions.length !== codes.length) throw new ConflictException("EQUB member permissions are not configured.");
  await tx.platformRolePermission.createMany({
    data: permissions.map(({ permissionId }) => ({ roleId: role.roleId, permissionId })),
    skipDuplicates: true,
  });

  const activeAssignment = await tx.platformRoleAssignment.findFirst({
    where: {
      tenantId, userId, tenantAccessId: access.tenantAccessId, roleId: role.roleId,
      domainScope: "EQUB", resourceType: "EQUB_WORKSPACE", resourceId: workspaceId,
      effectiveFrom: { lte: new Date() },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
    },
    select: { roleAssignmentId: true },
  });
  if (!activeAssignment) {
    await tx.platformRoleAssignment.create({
      data: {
        tenantId, userId, tenantAccessId: access.tenantAccessId, roleId: role.roleId,
        domainScope: "EQUB", resourceType: "EQUB_WORKSPACE", resourceId: workspaceId,
        assignedByUserId: actor,
      },
    });
  }
}

async function ensureRoleCatalog(tx: TenantTransaction, tenantId: string, domain: ProductDomain) {
  const existing = await tx.platformRole.findMany({
    where: { tenantId, roleCode: { in: [...OFFICER_ROLES] }, status: "ACTIVE" },
    select: { roleCode: true },
  });
  const present = new Set(existing.map((r) => r.roleCode.toUpperCase()));
  for (const role of OFFICER_ROLES) {
    if (!present.has(role)) {
      await tx.platformRole.create({
        data: { tenantId, ownerScope: "TENANT", roleCode: role, name: role.charAt(0) + role.slice(1).toLowerCase(), domainScope: domain },
      });
    }
  }

  const roles = await tx.platformRole.findMany({
    where: { tenantId, roleCode: { in: [...OFFICER_ROLES] }, status: "ACTIVE" },
    select: { roleId: true },
  });
  await ensureOfficerRolePermissions(tx, tenantId, domain, roles.map(({ roleId }) => roleId));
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
