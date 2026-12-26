import { randomUUID } from "node:crypto";
import { enrichAuditContext } from "../../bootstrap/audit-helpers.js";
import {
  ForbiddenException,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import {
  Authorization,
  Permissions,
  TenantContext,
  authorizedProductWorkspaces,
} from "@biquedir/auth";
import { activeSupportGrant } from "../../platform/support-access/support-access.js";
import { householdHeadOf } from "../household-access.js";
import {
  Prisma,
  withTenantTransaction,
  type TenantTransaction,
} from "@biquedir/database";
import { SharedValidation } from "@biquedir/validation";
import {
  AuthenticationRequiredError,
  resolveAuthorizedRequest,
} from "../../platform/identity-access/authenticated-request.js";
import {
  assertEdirSubscriptionCurrent,
  isSubscriptionLapseSuspension,
  suspendEdirIfLapsed,
} from "../../platform/subscription-plans/entitlements.js";
export async function edirOperation<T>(
  headers: Headers,
  tenantId: string,
  permissionCode: string,
  workspaceId: string | undefined,
  work: (
    tx: TenantTransaction,
    actor: string,
    tenant: string,
    now: Date,
    context: TenantContext.AuthenticatedTenantContext,
  ) => Promise<T>,
) {
  const now = new Date();
  const request = {
    permissionCode,
    domainScope: "EDIR" as const,
    productCode: "EDIR" as const,
    ...(workspaceId
      ? { resourceType: "EDIR_WORKSPACE", resourceId: workspaceId }
      : {}),
  };
  try {
    const resolved = await resolveAuthorizedRequest(
      headers,
      tenantId,
      request,
      now,
    );
    return await withTenantTransaction(resolved.tenant.tenantId, async (tx) => {
      const user = await tx.platformUserAccount.findUnique({
        where: { userId: resolved.tenant.userId },
      });
      const tenant = await tx.platformTenant.findFirst({
        where: {
          tenantId: resolved.tenant.tenantId,
          lifecycleStatus: "ACTIVE",
        },
      });
      if (
        !tenant ||
        user?.accountStatus !== "ACTIVE" ||
        user.authUserId !== resolved.authUserId
      )
        throw new Permissions.AuthorizationDeniedError();
      await Authorization.authorizeTenantOperation(
        resolved.tenant,
        request,
        now,
        tx,
      );
      if (
        workspaceId &&
        !SharedValidation.UuidSchema.safeParse(workspaceId).success
      )
        throw new BadRequestException();
      if (workspaceId) {
        const accessibleWorkspaces = await authorizedProductWorkspaces(
          resolved.tenant,
          "EDIR",
          "EDIR_WORKSPACE_ACCESS",
          now,
          tx,
        );
        if (!accessibleWorkspaces.some((workspace) => workspace.workspaceId === workspaceId))
          throw new Permissions.AuthorizationDeniedError();
        await tx.$executeRaw`SELECT set_config('app.edir_workspace_id', ${workspaceId}, true)`;
        // Treat the EDIR as suspended the moment its grace period passes. The request below
        // is refused, which rolls this change back; the subscription scheduler persists it.
        await suspendEdirIfLapsed(tx, resolved.tenant.tenantId, workspaceId, now);
        const workspace = await tx.edirWorkspace.findFirst({
          where: { tenantId: resolved.tenant.tenantId, edirWorkspaceId: workspaceId },
          select: { status: true, profileJson: true },
        });
        if (!workspace || workspace.status === "DECOMMISSIONED") throw new NotFoundException();
        if (isSubscriptionLapseSuspension(workspace)) {
          throw new ForbiddenException("This EDIR is suspended because its subscription plan was not renewed. Contact platform administration to renew the plan.");
        }
        // EDIR_WORKSPACE_ACCESS only loads the page context (available actions), so it reads too.
        const readOnly = permissionCode.endsWith("_READ") || permissionCode === "EDIR_WORKSPACE_ACCESS";
        if (workspace.status === "SUSPENDED" && !readOnly) {
          throw new ConflictException("This EDIR is suspended. Contact platform administration to reactivate it.");
        }
        // An expired plan works like a suspension: everything stays readable, nothing changes until renewal.
        if (!readOnly)
          await assertEdirSubscriptionCurrent(tx, resolved.tenant.tenantId, workspaceId, now);
      }
      return work(
        tx,
        resolved.tenant.userId,
        resolved.tenant.tenantId,
        now,
        resolved.tenant,
      );
    });
  } catch (error) {
    if (error instanceof AuthenticationRequiredError)
      throw new UnauthorizedException();
    if (
      error instanceof Permissions.AuthorizationDeniedError ||
      error instanceof TenantContext.TenantContextResolutionError
    )
      throw new ForbiddenException();
    throw error;
  }
}
export async function ownedWorkspace(
  tx: TenantTransaction,
  tenantId: string,
  workspaceId: string,
) {
  const value = await tx.edirWorkspace.findFirst({
    where: { tenantId, edirWorkspaceId: workspaceId },
  });
  if (!value) throw new NotFoundException();
  return value;
}
// Member, family and one-off obligation management is open to every EDIR officer
// (chairperson, secretary, collector). Platform support inside an approved window passes too;
// its view-only/view-and-edit level is still enforced by the permission checks, and the
// actions support may never take are blocked separately by assertNotSupportAccess.
const EDIR_OFFICER_ROLES = ["CHAIRPERSON", "SECRETARY", "COLLECTOR"];
async function hasEdirRole(
  tx: TenantTransaction,
  context: TenantContext.AuthenticatedTenantContext,
  workspaceId: string,
  now: Date,
  roleCodes: string[],
) {
  const assignments = await tx.platformRoleAssignment.findMany({
    where: {
      tenantId: context.tenantId,
      userId: context.userId,
      tenantAccessId: context.tenantAccessId,
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      roleRef: { status: "ACTIVE", roleCode: { in: roleCodes } },
    },
    select: {
      domainScope: true,
      resourceType: true,
      resourceId: true,
      roleRef: { select: { domainScope: true } },
    },
  });
  const officer = assignments.some((assignment) => {
    const scopeMatches = (scope: string | null) =>
      scope === null || scope === "EDIR";
    const resourceMatches =
      assignment.resourceType === null
        ? assignment.resourceId === null
        : assignment.resourceType === "EDIR_WORKSPACE" &&
          (assignment.resourceId === null ||
            assignment.resourceId === workspaceId);
    return (
      scopeMatches(assignment.domainScope) &&
      scopeMatches(assignment.roleRef.domainScope) &&
      resourceMatches
    );
  });
  return officer;
}
export async function isEdirOfficer(
  tx: TenantTransaction,
  context: TenantContext.AuthenticatedTenantContext,
  workspaceId: string,
  now: Date,
) {
  return (
    (await hasEdirRole(tx, context, workspaceId, now, EDIR_OFFICER_ROLES)) ||
    !!(await activeSupportGrant(tx, context.tenantId, context.userId, now))
  );
}
export async function requireEdirOfficer(
  tx: TenantTransaction,
  context: TenantContext.AuthenticatedTenantContext,
  workspaceId: string,
  now: Date,
) {
  if (!(await isEdirOfficer(tx, context, workspaceId, now))) {
    throw new ForbiddenException(
      "Only the EDIR chairperson, secretary or collector can perform this operation.",
    );
  }
}
export async function requireEdirChairperson(
  tx: TenantTransaction,
  context: TenantContext.AuthenticatedTenantContext,
  workspaceId: string,
  now: Date,
) {
  if (
    !(await hasEdirRole(tx, context, workspaceId, now, ["CHAIRPERSON"])) &&
    !(await activeSupportGrant(tx, context.tenantId, context.userId, now))
  ) {
    throw new ForbiddenException(
      "Only the EDIR chairperson can perform this operation.",
    );
  }
}
export async function edirActorRoleLabel(
  tx: TenantTransaction,
  tenantId: string,
  actor: string,
  workspaceId: string,
) {
  const role = await tx.edirMembership.findFirst({
    // The household the actor heads now: their own, or one they took over as successor.
    where: { tenantId, edirWorkspaceId: workspaceId, ...householdHeadOf(actor) },
    select: { memberRole: true },
  });
  return role?.memberRole === "SECRETARY" ? "Secretary"
    : role?.memberRole === "CHAIRPERSON" ? "Chairperson"
    : role?.memberRole === "COLLECTOR" ? "Collector"
    : role?.memberRole === "MEMBER" ? "Member"
    : undefined;
}

export async function audit(
  tx: TenantTransaction,
  tenantId: string,
  actor: string,
  resourceType: string,
  resourceId: string,
  action: string,
  details: Prisma.InputJsonObject = {},
) {
  const configuredWorkspace = await tx.$queryRaw<Array<{ workspaceId: string | null }>>`
    SELECT NULLIF(current_setting('app.edir_workspace_id', true), '') AS "workspaceId"
  `;
  const workspaceId = configuredWorkspace[0]?.workspaceId;
  const roleLabel = workspaceId ? await edirActorRoleLabel(tx, tenantId, actor, workspaceId) : undefined;
  await tx.auditAuditEvent.create({
    data: {
      tenantId,
      actorUserId: actor,
      effectiveActorUserId: actor,
      domain: "EDIR",
      resourceType,
      resourceId,
      action,
      correlationId: randomUUID(),
      contextJson: enrichAuditContext({
        ...(workspaceId ? { workspaceId } : {}),
        ...details,
        ...(roleLabel ? { performedByRole: roleLabel } : {}),
      }),
    },
  });
}
