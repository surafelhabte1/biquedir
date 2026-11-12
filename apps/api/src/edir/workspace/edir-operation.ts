import { randomUUID } from "node:crypto";
import { enrichAuditContext } from "../../bootstrap/audit-helpers.js";
import {
  ForbiddenException,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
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
        await tx.$executeRaw`SELECT set_config('app.edir_workspace_id', ${workspaceId}, true)`;
        const workspace = await tx.edirWorkspace.findFirst({
          where: { tenantId: resolved.tenant.tenantId, edirWorkspaceId: workspaceId },
          select: { status: true },
        });
        if (!workspace || workspace.status === "DECOMMISSIONED") throw new NotFoundException();
        if (workspace.status === "SUSPENDED" && !permissionCode.endsWith("_READ")) {
          throw new ConflictException("This EDIR is suspended. Contact platform administration to reactivate it.");
        }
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
export async function audit(
  tx: TenantTransaction,
  tenantId: string,
  actor: string,
  resourceType: string,
  resourceId: string,
  action: string,
  details: Prisma.InputJsonObject = {},
) {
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
      contextJson: enrichAuditContext(details),
    },
  });
}
