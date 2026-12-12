import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { auth, Permissions, TenantContext } from "@biquedir/auth";
import {
  withAuthUserTransaction,
  withPlatformUserTransaction,
  withTenantTransaction,
} from "@biquedir/database";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXPO_PUSH_TOKEN = /^(Exponent|Expo)PushToken\[[^\]]{1,200}\]$/;
const PAGE_SIZE = 30;

/**
 * The signed-in user's own in-app notifications for one organization. Every query
 * is scoped to the caller's user id inside the tenant's RLS transaction, so a user
 * can only see or mark their own notifications.
 */
@Controller("api/notifications")
export class NotificationsController {
  private async authenticatedUserId(request: { headers: IncomingHttpHeaders }) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    if (!UUID.test(session.user.id)) throw new ForbiddenException();
    const account = await withAuthUserTransaction(session.user.id, (tx) =>
      tx.platformUserAccount.findUnique({
        where: { authUserId: session.user.id },
        select: { userId: true },
      }),
    );
    if (!account) throw new ForbiddenException();
    return account.userId;
  }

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

  @Post("push-token")
  @Header("Cache-Control", "no-store")
  async registerPushToken(
    @Req() request: { headers: IncomingHttpHeaders },
    @Body() body: { token?: unknown; platform?: unknown },
  ) {
    const token = body?.token;
    const platform = body?.platform;
    if (
      typeof token !== "string" ||
      !EXPO_PUSH_TOKEN.test(token) ||
      (platform !== "ios" && platform !== "android")
    ) {
      throw new BadRequestException("A valid Expo push token and device platform are required.");
    }

    const userId = await this.authenticatedUserId(request);
    await withPlatformUserTransaction(userId, async (tx) => {
      // A token belongs to one signed-in BIQUEDIR account at a time. This
      // authenticated operation also replaces stale ownership after account changes.
      await tx.$executeRaw`SELECT set_config('app.push_dispatch', 'true', true)`;
      await tx.platformMobilePushToken.upsert({
        where: { expoPushToken: token },
        create: {
          userId,
          expoPushToken: token,
          platform,
          isActive: true,
        },
        update: {
          userId,
          platform,
          isActive: true,
          updatedAt: new Date(),
        },
      });
    });
    return { registered: true };
  }

  @Delete("push-token")
  @Header("Cache-Control", "no-store")
  async unregisterPushToken(
    @Req() request: { headers: IncomingHttpHeaders },
    @Body() body: { token?: unknown },
  ) {
    const token = body?.token;
    if (typeof token !== "string" || !EXPO_PUSH_TOKEN.test(token)) {
      throw new BadRequestException("A valid Expo push token is required.");
    }
    const userId = await this.authenticatedUserId(request);
    const result = await withPlatformUserTransaction(userId, (tx) =>
      tx.platformMobilePushToken.deleteMany({
        where: { userId, expoPushToken: token },
      }),
    );
    return { unregistered: result.count > 0 };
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

  @Get(":tenantId/unread-count")
  @Header("Cache-Control", "no-store")
  async unreadCount(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
  ) {
    const userId = await this.user(request, tenantId);
    const unreadCount = await withTenantTransaction(tenantId, (tx) =>
      tx.commsInAppNotification.count({
        where: { tenantId, userId, readAt: null },
      }),
    );
    return { unreadCount };
  }

  @Get(":tenantId/:notificationId")
  @Header("Cache-Control", "no-store")
  async detail(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Param("notificationId") notificationId: string,
  ) {
    if (!UUID.test(notificationId)) throw new NotFoundException();
    const userId = await this.user(request, tenantId);
    const notification = await withTenantTransaction(tenantId, (tx) =>
      tx.commsInAppNotification.findFirst({
        where: { tenantId, userId, notificationId },
        select: {
          notificationId: true,
          eventType: true,
          workspaceId: true,
          payload: true,
          createdAt: true,
          readAt: true,
        },
      }),
    );
    if (!notification) throw new NotFoundException();
    return {
      ...notification,
      createdAt: notification.createdAt.toISOString(),
      readAt: notification.readAt?.toISOString() ?? null,
    };
  }

  @Delete(":tenantId/:notificationId")
  @Header("Cache-Control", "no-store")
  async remove(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Param("notificationId") notificationId: string,
  ) {
    if (!UUID.test(notificationId)) throw new NotFoundException();
    const userId = await this.user(request, tenantId);
    const result = await withTenantTransaction(tenantId, (tx) =>
      tx.commsInAppNotification.deleteMany({
        where: { tenantId, userId, notificationId },
      }),
    );
    if (result.count === 0) throw new NotFoundException();
    return { deleted: true };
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
