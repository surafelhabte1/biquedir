import { randomUUID } from "node:crypto";
import type { Prisma, TenantTransaction } from "@biquedir/database";
import { getRequestContext } from "./request-context.js";

export function enrichAuditContext(contextJson: Prisma.InputJsonObject = {}): Prisma.InputJsonObject {
  const reqCtx = getRequestContext();
  return {
    ...contextJson,
    ...(reqCtx?.ip ? { ipAddress: reqCtx.ip } : {}),
    ...(reqCtx?.userAgent ? { userAgent: reqCtx.userAgent } : {}),
  };
}

export function createAuditEvent(
  tx: TenantTransaction,
  data: {
    tenantId: string;
    actorUserId: string;
    domain: string;
    resourceType: string;
    resourceId: string;
    action: string;
    contextJson?: Prisma.InputJsonObject;
  },
) {
  return tx.auditAuditEvent.create({
    data: {
      tenantId: data.tenantId,
      actorUserId: data.actorUserId,
      effectiveActorUserId: data.actorUserId,
      domain: data.domain,
      resourceType: data.resourceType,
      resourceId: data.resourceId,
      action: data.action,
      correlationId: randomUUID(),
      contextJson: enrichAuditContext(data.contextJson),
    },
  });
}
