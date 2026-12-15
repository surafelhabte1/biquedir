import { Controller, Get, Header, Req } from "@nestjs/common";
import { withPlatformUserDiscoveryTransaction } from "@biquedir/database";
import type { IncomingHttpHeaders } from "node:http";
import { requirePlatformAdmin } from "../platform-admin.js";
import { auditActorName } from "./actor-name.js";
import { isPlatformReviewOfRequest, withoutDuplicateApprovals } from "./subscription-audit.js";

@Controller("api/platform/admin-audit")
export class AdminAuditController {
  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: { headers: IncomingHttpHeaders }) {
    const platformUserId = await requirePlatformAdmin(request.headers);
    const events = await withPlatformUserDiscoveryTransaction(platformUserId, (tx) => tx.auditAuditEvent.findMany({
      where: {
        OR: [
          { domain: "PLATFORM" },
          { contextJson: { path: ["source"], string_contains: "platform-admin" } },
          { contextJson: { path: ["performedByRole"], string_contains: "Platform" } },
          // Subscription decisions are stored against the tenant's product domain
          // so they also appear in that organization's audit log. Include those
          // review actions here as well because they were performed by platform
          // administrators and otherwise disappear from the platform audit view.
          { resourceType: "SUBSCRIPTION_PLAN_REQUEST", action: { endsWith: "_APPROVED" } },
          { resourceType: "SUBSCRIPTION_PLAN_REQUEST", action: { endsWith: "_REJECTED" } },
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
        actorUserId: true,
        contextJson: true,
        actorUserRef: { select: { authUser: { select: { name: true, email: true } }, givenName: true, fatherName: true, grandfatherName: true, loginIdentifier: true } },
        tenantRef: { select: { name: true } },
      },
    }));
    return withoutDuplicateApprovals(events).map((event) => {
      const details = event.contextJson && typeof event.contextJson === "object" && !Array.isArray(event.contextJson)
        ? event.contextJson as Record<string, unknown>
        : {};
      return {
        id: event.auditEventId,
        action: event.action,
        resourceType: event.resourceType,
        resourceId: event.resourceId,
        occurredAt: event.occurredAt.toISOString(),
        performedByName: auditActorName(details.performedByName, event.actorUserRef, "Platform administrator"),
        performedByRole: isPlatformReviewOfRequest(event) ? "Platform Admin" : typeof details.performedByRole === "string" ? details.performedByRole : "Platform Administrator",
        performedByEmail: typeof details.performedByEmail === "string" ? details.performedByEmail : event.actorUserRef?.authUser?.email ?? event.actorUserRef?.loginIdentifier ?? null,
        scope: typeof details.scope === "string" ? details.scope : (event.tenantRef?.name ?? "Platform"),
        ipAddress: typeof details.ipAddress === "string" ? details.ipAddress : typeof details.ip === "string" ? details.ip : null,
        userAgent: typeof details.userAgent === "string" ? details.userAgent : typeof details.user_agent === "string" ? details.user_agent : null,
        details,
      };
    });
  }
}
