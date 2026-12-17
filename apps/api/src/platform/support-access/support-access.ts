import { ConflictException, ForbiddenException } from "@nestjs/common";
import type { TenantTransaction } from "@biquedir/database";
import { administratorPermissions, type ProductDomain } from "../roles/administrator-permissions.js";

/**
 * Support access lets a platform administrator work inside one EDIR or EQUB for a
 * limited time, after one of its officers approves. The administrator keeps signing
 * in with their own platform account: approval gives that account a tenant access
 * and a role assignment that both end when the access expires or is ended.
 */
export type SupportProduct = ProductDomain;
export type SupportAccessLevel = "VIEW_ONLY" | "VIEW_AND_EDIT";

export const SUPPORT_MAX_DAYS = 7;
export const SUPPORT_ROLE_LABEL = "Platform support";

export function supportRoleCode(product: SupportProduct, level: SupportAccessLevel) {
  return `${product}_SUPPORT_${level === "VIEW_ONLY" ? "VIEW" : "EDIT"}`;
}

export function isSupportRoleCode(code: string | null | undefined) {
  return !!code && /^(EDIR|EQUB)_SUPPORT_(VIEW|EDIT)$/.test(code.toUpperCase());
}

/** View only gets read permissions and workspace entry; view and edit gets what officers get. */
function supportPermissions(product: SupportProduct, level: SupportAccessLevel) {
  const all = administratorPermissions[product];
  return level === "VIEW_AND_EDIT" ? all : all.filter((code) => code.endsWith("_READ") || code.endsWith("_WORKSPACE_ACCESS"));
}

/** The tenant's support role for this product and level, created on first use with exactly its permissions. */
export async function ensureSupportRole(tx: TenantTransaction, tenantId: string, product: SupportProduct, level: SupportAccessLevel) {
  const roleCode = supportRoleCode(product, level);
  const existing = await tx.platformRole.findFirst({ where: { tenantId, roleCode }, select: { roleId: true, status: true } });
  const role = existing ?? await tx.platformRole.create({
    data: {
      ownerScope: "TENANT",
      tenantId,
      roleCode,
      name: level === "VIEW_ONLY" ? "Platform support (view only)" : "Platform support (view and edit)",
      domainScope: product,
    },
    select: { roleId: true, status: true },
  });
  if (role.status !== "ACTIVE") await tx.platformRole.update({ where: { roleId: role.roleId }, data: { status: "ACTIVE" } });
  const codes = supportPermissions(product, level);
  const permissions = await tx.platformPermission.findMany({ where: { permissionCode: { in: codes } }, select: { permissionId: true } });
  if (permissions.length !== codes.length)
    throw new ConflictException(`Required ${product} permissions are not installed. Contact the system administrator.`);
  // Keep the role at exactly this set, so a view-only role can never pick up write permissions.
  await tx.platformRolePermission.deleteMany({ where: { roleId: role.roleId, permissionId: { notIn: permissions.map(({ permissionId }) => permissionId) } } });
  await tx.platformRolePermission.createMany({
    data: permissions.map(({ permissionId }) => ({ roleId: role.roleId, permissionId })),
    skipDuplicates: true,
  });
  return role.roleId;
}

/** The support grant the user holds in this organization right now, if any. */
export async function activeSupportGrant(tx: TenantTransaction, tenantId: string, userId: string, now = new Date()) {
  return tx.platformSupportAccessGrant.findFirst({
    where: { tenantId, operatorUserId: userId, revokedAt: null, startsAt: { lte: now }, expiresAt: { gt: now } },
    select: { supportGrantId: true, supportCaseId: true },
  });
}

/**
 * Some actions stay with the organization's own officers even during support access:
 * deleting members and approving or paying out money.
 */
export async function assertNotSupportAccess(tx: TenantTransaction, tenantId: string, userId: string, action: string) {
  if (await activeSupportGrant(tx, tenantId, userId))
    throw new ForbiddenException(`Platform support cannot ${action}. Ask one of the organization's officers to do it.`);
}

/**
 * Support windows in this organization, for labelling audit entries made during
 * support access as "Platform support" (they carry no officer role of their own).
 */
export async function supportWindows(tx: TenantTransaction, tenantId: string) {
  const rows = await tx.platformSupportAccessGrant.findMany({
    where: { tenantId },
    select: { operatorUserId: true, startsAt: true, expiresAt: true, revokedAt: true },
  });
  return (actorUserId: string | null | undefined, at: Date) =>
    !!actorUserId && rows.some((row) => row.operatorUserId === actorUserId && row.startsAt <= at && at < (row.revokedAt && row.revokedAt < row.expiresAt ? row.revokedAt : row.expiresAt));
}
