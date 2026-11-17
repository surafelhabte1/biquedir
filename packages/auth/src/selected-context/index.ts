import { prisma, withAuthUserTransaction, withTenantTransaction } from "@biquedir/database";
import type { SelectedTenantContext, SelectedPlatformContext, ProductCode } from "@biquedir/contracts";
import { resolveAuthenticatedTenantContext } from "../tenant-context/index.ts";
import { hasPlatformEntryAuthority } from "../authorization/index.ts";
import { AuthorizationDeniedError } from "../permissions/index.ts";
import { authorizedProductWorkspaces } from "./authorized-workspaces.ts";

/** Requested context is untrusted input; discovery results are never consulted. */
export async function authorizeSelectedTenantContext(
  authUserId: string,
  tenantId: string,
  product: ProductCode,
  requestedWorkspaceId?: string,
  now: Date = new Date(),
): Promise<SelectedTenantContext> {
  const tenant = await resolveAuthenticatedTenantContext(authUserId, tenantId, now);
  return withTenantTransaction(tenant.tenantId, async (tx) => {
    const metadata = await tx.platformTenant.findFirst({
      where: { tenantId: tenant.tenantId, lifecycleStatus: "ACTIVE" },
      select: { tenantId: true, name: true },
    });
    if (!metadata) throw new AuthorizationDeniedError();
    const workspaces = await authorizedProductWorkspaces(tenant, product, `${product}_WORKSPACE_ACCESS`, now, tx);
    const selectedWorkspace = requestedWorkspaceId
      ? workspaces.find((workspace) => workspace.workspaceId === requestedWorkspaceId)
      : workspaces.length === 1 ? workspaces[0] : undefined;
    if (requestedWorkspaceId && !selectedWorkspace) throw new AuthorizationDeniedError();
    if (!workspaces.length) throw new AuthorizationDeniedError();
    return {
      tenantId: metadata.tenantId,
      tenantName: metadata.name,
      userId: tenant.userId,
      product,
      audience: selectedWorkspace?.audience ?? (workspaces.every((workspace) => workspace.audience === "MEMBER") ? "MEMBER" : "ADMIN"),
      role: selectedWorkspace?.role ?? "MEMBER",
      ...(selectedWorkspace?.membershipRole ? { membershipRole: selectedWorkspace.membershipRole } : {}),
      workspaces: workspaces.map(({ workspaceId, name, audience, status, role, membershipRole }) => ({ workspaceId, name, audience, status, role, ...(membershipRole ? { membershipRole } : {}) })),
      ...(selectedWorkspace ? { workspaceId: selectedWorkspace.workspaceId, workspaceName: selectedWorkspace.name } : {}),
    };
  });
}

export async function authorizeSelectedPlatformContext(
  authUserId: string,
  now: Date = new Date(),
): Promise<SelectedPlatformContext> {
  const user = await withAuthUserTransaction(authUserId, (tx) =>
    tx.platformUserAccount.findUnique({
      where: { authUserId },
      select: { userId: true, accountStatus: true },
    }));
  if (!user || user.accountStatus !== "ACTIVE" || !(await hasPlatformEntryAuthority(user.userId, now))) {
    throw new AuthorizationDeniedError();
  }
  return { context: "PLATFORM" };
}
