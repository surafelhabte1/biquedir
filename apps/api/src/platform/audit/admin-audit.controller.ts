import { Controller, ForbiddenException, Get, Header, UnauthorizedException, Req } from "@nestjs/common";
import { auth, authorizeSelectedPlatformContext, Permissions } from "@biquedir/auth";
import { prisma } from "@biquedir/database";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";

@Controller("api/platform/admin-audit")
export class AdminAuditController {
  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: { headers: IncomingHttpHeaders }) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      await authorizeSelectedPlatformContext(session.user.id);
    } catch (error) {
      if (error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
    const events = await prisma.auditAuditEvent.findMany({
      where: {
        OR: [
          { domain: "PLATFORM" },
          { contextJson: { path: ["performedByRole"], string_contains: "Platform" } },
        ],
      },
      orderBy: [{ occurredAt: "desc" }, { auditEventId: "desc" }],
      take: 500,
      select: {
        auditEventId: true,
        action: true,
        resourceType: true,
        resourceId: true,
        occurredAt: true,
        contextJson: true,
        actorUserRef: { select: { authUser: { select: { name: true, email: true } }, loginIdentifier: true } },
        tenantRef: { select: { name: true } },
      },
    });
    return events.map((event) => {
      const details = event.contextJson && typeof event.contextJson === "object" && !Array.isArray(event.contextJson)
        ? event.contextJson as Record<string, unknown>
        : {};
      return {
        id: event.auditEventId,
        action: event.action,
        resourceType: event.resourceType,
        resourceId: event.resourceId,
        occurredAt: event.occurredAt.toISOString(),
        performedByName: typeof details.performedByName === "string" ? details.performedByName : event.actorUserRef?.authUser?.name ?? "Platform administrator",
        performedByRole: typeof details.performedByRole === "string" ? details.performedByRole : "Platform Administrator",
        performedByEmail: typeof details.performedByEmail === "string" ? details.performedByEmail : event.actorUserRef?.authUser?.email ?? event.actorUserRef?.loginIdentifier ?? null,
        scope: typeof details.scope === "string" ? details.scope : (event.tenantRef?.name ?? "Platform"),
        ipAddress: typeof details.ipAddress === "string" ? details.ipAddress : typeof details.ip === "string" ? details.ip : null,
        userAgent: typeof details.userAgent === "string" ? details.userAgent : typeof details.user_agent === "string" ? details.user_agent : null,
        details,
      };
    });
  }
}
