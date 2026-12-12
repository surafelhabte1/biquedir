import { Controller, Get, Header, NotFoundException, Param, Post, Query, Req } from "@nestjs/common";
import { prisma } from "@biquedir/database";
import type { IncomingHttpHeaders } from "node:http";
import { requirePlatformAdmin } from "../platform-admin.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 30;

/** The signed-in platform administrator's own notifications. */
@Controller("api/platform/notifications")
export class PlatformNotificationsController {
  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: { headers: IncomingHttpHeaders }, @Query("beforeCreatedAt") beforeCreatedAt?: string, @Query("beforeNotificationId") beforeNotificationId?: string) {
    const userId = await requirePlatformAdmin(request.headers);
    const hasCursor = beforeCreatedAt !== undefined || beforeNotificationId !== undefined;
    const cursorDate = beforeCreatedAt ? new Date(beforeCreatedAt) : null;
    if (hasCursor && (!beforeCreatedAt || !beforeNotificationId || !UUID.test(beforeNotificationId) || !cursorDate || !Number.isFinite(cursorDate.getTime()))) throw new NotFoundException();
    const [rows, unreadCount] = await Promise.all([
      prisma.platformAdminNotification.findMany({
        where: { userId, ...(hasCursor ? { OR: [{ createdAt: { lt: cursorDate! } }, { createdAt: cursorDate!, notificationId: { lt: beforeNotificationId! } }] } : {}) },
        orderBy: [{ createdAt: "desc" }, { notificationId: "desc" }],
        take: PAGE_SIZE + 1,
        select: { notificationId: true, eventType: true, product: true, tenantId: true, workspaceId: true, payload: true, createdAt: true, readAt: true },
      }),
      prisma.platformAdminNotification.count({ where: { userId, readAt: null } }),
    ]);
    const hasMore = rows.length > PAGE_SIZE;
    const pageRows = rows.slice(0, PAGE_SIZE);
    return {
      unreadCount,
      hasMore,
      notifications: pageRows.map((row) => ({
        notificationId: row.notificationId,
        eventType: row.eventType,
        product: row.product,
        tenantId: row.tenantId,
        workspaceId: row.workspaceId,
        payload: row.payload,
        createdAt: row.createdAt.toISOString(),
        readAt: row.readAt?.toISOString() ?? null,
      })),
    };
  }

  @Get(":notificationId")
  @Header("Cache-Control", "no-store")
  async detail(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("notificationId") notificationId: string,
  ) {
    if (!UUID.test(notificationId)) throw new NotFoundException();
    const userId = await requirePlatformAdmin(request.headers);
    const notification = await prisma.platformAdminNotification.findFirst({
      where: { userId, notificationId },
      select: {
        notificationId: true,
        eventType: true,
        product: true,
        tenantId: true,
        workspaceId: true,
        payload: true,
        createdAt: true,
        readAt: true,
      },
    });
    if (!notification) throw new NotFoundException();
    return {
      ...notification,
      createdAt: notification.createdAt.toISOString(),
      readAt: notification.readAt?.toISOString() ?? null,
    };
  }

  @Post("read-all")
  @Header("Cache-Control", "no-store")
  async readAll(@Req() request: { headers: IncomingHttpHeaders }) {
    const userId = await requirePlatformAdmin(request.headers);
    const result = await prisma.platformAdminNotification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
    return { updated: result.count };
  }

  @Post(":notificationId/read")
  @Header("Cache-Control", "no-store")
  async read(@Req() request: { headers: IncomingHttpHeaders }, @Param("notificationId") notificationId: string) {
    if (!UUID.test(notificationId)) throw new NotFoundException();
    const userId = await requirePlatformAdmin(request.headers);
    const result = await prisma.platformAdminNotification.updateMany({ where: { userId, notificationId, readAt: null }, data: { readAt: new Date() } });
    return { updated: result.count };
  }
}
