import { Controller, ForbiddenException, Get, Header, NotFoundException, Param, Post, Query, Req, UnauthorizedException } from "@nestjs/common";
import { auth, Permissions, TenantContext } from "@biquedir/auth";
import { withTenantTransaction } from "@biquedir/database";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 30;

/**
 * The signed-in user's own in-app notifications for one organization. Every query
 * is scoped to the caller's user id inside the tenant's RLS transaction, so a user
 * can only see or mark their own notifications.
 */
@Controller("api/notifications")
export class NotificationsController {
  private async user(request: { headers: IncomingHttpHeaders }, tenantId: string) {
    if (!UUID.test(tenantId)) throw new NotFoundException();
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      const context = await TenantContext.resolveAuthenticatedTenantContext(session.user.id, tenantId);
      if (!context.userId) throw new ForbiddenException();
      return context.userId;
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Get(":tenantId")
  @Header("Cache-Control", "no-store")
  async list(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Query("beforeCreatedAt") beforeCreatedAt?: string, @Query("beforeNotificationId") beforeNotificationId?: string) {
    const userId = await this.user(request, tenantId);
    const hasCursor = beforeCreatedAt !== undefined || beforeNotificationId !== undefined;
    const cursorDate = beforeCreatedAt ? new Date(beforeCreatedAt) : null;
    if (hasCursor && (!beforeCreatedAt || !beforeNotificationId || !UUID.test(beforeNotificationId) || !cursorDate || !Number.isFinite(cursorDate.getTime()))) throw new NotFoundException();
    return withTenantTransaction(tenantId, async (tx) => {
      const [pageRows, unreadCount] = await Promise.all([
        tx.commsInAppNotification.findMany({
          where: { tenantId, userId, ...(hasCursor ? { OR: [{ createdAt: { lt: cursorDate! } }, { createdAt: cursorDate!, notificationId: { lt: beforeNotificationId! } }] } : {}) },
          orderBy: [{ createdAt: "desc" }, { notificationId: "desc" }],
          take: PAGE_SIZE + 1,
          select: { notificationId: true, eventType: true, workspaceId: true, payload: true, createdAt: true, readAt: true },
        }),
        tx.commsInAppNotification.count({ where: { tenantId, userId, readAt: null } }),
      ]);
      const hasMore = pageRows.length > PAGE_SIZE;
      const rows = pageRows.slice(0, PAGE_SIZE);
      return {
        unreadCount,
        hasMore,
        notifications: rows.map((row) => ({
          notificationId: row.notificationId,
          eventType: row.eventType,
          workspaceId: row.workspaceId,
          payload: row.payload,
          createdAt: row.createdAt.toISOString(),
          readAt: row.readAt?.toISOString() ?? null,
        })),
      };
    });
  }

  @Post(":tenantId/read-all")
  @Header("Cache-Control", "no-store")
  async readAll(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string) {
    const userId = await this.user(request, tenantId);
    return withTenantTransaction(tenantId, async (tx) => {
      const result = await tx.commsInAppNotification.updateMany({ where: { tenantId, userId, readAt: null }, data: { readAt: new Date() } });
      return { updated: result.count };
    });
  }

  @Post(":tenantId/:notificationId/read")
  @Header("Cache-Control", "no-store")
  async read(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Param("notificationId") notificationId: string) {
    if (!UUID.test(notificationId)) throw new NotFoundException();
    const userId = await this.user(request, tenantId);
    return withTenantTransaction(tenantId, async (tx) => {
      const result = await tx.commsInAppNotification.updateMany({ where: { tenantId, userId, notificationId, readAt: null }, data: { readAt: new Date() } });
      return { updated: result.count };
    });
  }
}
