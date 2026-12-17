import { BadRequestException, ConflictException, Controller, Get, Header, Post, Body, Req } from "@nestjs/common";
import { Prisma, prisma, withPlatformUserDiscoveryTransaction, withPlatformUserTransaction } from "@biquedir/database";
import type { IncomingHttpHeaders } from "node:http";
import { randomUUID } from "node:crypto";
import { getRequestContext } from "../../bootstrap/request-context.js";
import { requirePlatformAdmin } from "../platform-admin.js";
import { queueMaintenanceSms } from "./maintenance-notifications.js";
import { auditActorName } from "../audit/actor-name.js";

type MaintenanceRow = {
  singleton_key: string;
  enabled: boolean;
  scheduled_at: Date | null;
  enabled_at: Date | null;
  duration_minutes: number | null;
  reason: string | null;
  channels: string[];
  enabled_by_user_id: string | null;
  updated_at: Date;
};
type MaintenanceRequest = { headers: IncomingHttpHeaders };
const VALID_CHANNELS = new Set(["IN_APP", "SMS"]);

function shape(row: MaintenanceRow | undefined) {
  if (!row) throw new Error("Global maintenance settings were not initialized.");
  return {
    enabled: row.enabled,
    scheduledAt: row.scheduled_at?.toISOString() ?? null,
    enabledAt: row.enabled_at?.toISOString() ?? null,
    durationMinutes: row.duration_minutes,
    endsAt: row.enabled_at && row.duration_minutes !== null
      ? new Date(row.enabled_at.getTime() + row.duration_minutes * 60_000).toISOString()
      : null,
    reason: row.reason,
    channels: Array.isArray(row.channels) ? row.channels : [],
    updatedAt: row.updated_at.toISOString(),
  };
}

function validateDetails(body: unknown) {
  const value = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : {};
  const reason = typeof value.reason === "string" ? value.reason.trim() : "";
  const durationMinutes = Number(value.durationMinutes);
  if (reason.length < 2 || reason.length > 500) throw new BadRequestException("Enter a maintenance reason (2–500 characters).");
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 10080) throw new BadRequestException("Duration must be between 1 minute and 7 days.");
  const channelsInput = Array.isArray(value.channels) ? value.channels : ["IN_APP"];
  if (channelsInput.some((channel) => typeof channel !== "string" || !VALID_CHANNELS.has(channel))) throw new BadRequestException("Select supported notification channels.");
  return { reason, durationMinutes, channels: [...new Set(channelsInput as string[])] };
}

@Controller("api/maintenance")
export class PublicMaintenanceController {
  @Get("status")
  @Header("Cache-Control", "no-store")
  async status() {
    const rows = await prisma.$queryRaw<MaintenanceRow[]>`SELECT * FROM app.system_maintenance WHERE singleton_key = 'GLOBAL'`;
    return shape(rows[0]);
  }
}

@Controller("api/platform/maintenance")
export class MaintenanceController {
  @Get("admin-status")
  @Header("Cache-Control", "no-store")
  async adminStatus(@Req() request: MaintenanceRequest) {
    await requirePlatformAdmin(request.headers);
    return { platformOperator: true };
  }

  @Get("status")
  @Header("Cache-Control", "no-store")
  async status(@Req() request: MaintenanceRequest) {
    await requirePlatformAdmin(request.headers);
    const rows = await prisma.$queryRaw<MaintenanceRow[]>`SELECT * FROM app.system_maintenance WHERE singleton_key = 'GLOBAL'`;
    return shape(rows[0]);
  }

  /** Past maintenance actions (scheduled, started, extended, ended), newest first. */
  @Get("history")
  @Header("Cache-Control", "no-store")
  async history(@Req() request: MaintenanceRequest) {
    const actor = await requirePlatformAdmin(request.headers);
    const events = await withPlatformUserDiscoveryTransaction(actor, (tx) => tx.auditAuditEvent.findMany({
      where: { domain: "PLATFORM", resourceType: "PLATFORM_MAINTENANCE" },
      orderBy: [{ occurredAt: "desc" }, { auditEventId: "desc" }],
      take: 200,
      select: {
        auditEventId: true,
        action: true,
        occurredAt: true,
        contextJson: true,
        actorUserRef: { select: { authUser: { select: { name: true, email: true } }, givenName: true, fatherName: true, grandfatherName: true, loginIdentifier: true } },
      },
    }));
    return events.map((event) => {
      const details = event.contextJson && typeof event.contextJson === "object" && !Array.isArray(event.contextJson)
        ? event.contextJson as Record<string, unknown>
        : {};
      const text = (key: string) => typeof details[key] === "string" ? details[key] as string : null;
      const number = (key: string) => typeof details[key] === "number" ? details[key] as number : null;
      return {
        id: event.auditEventId,
        action: event.action.replace(/^PLATFORM_MAINTENANCE_/, ""),
        occurredAt: event.occurredAt.toISOString(),
        performedByName: auditActorName(details.performedByName, event.actorUserRef, "Platform administrator"),
        reason: text("reason"),
        scheduledAt: text("scheduledAt"),
        durationMinutes: number("durationMinutes") ?? number("newDurationMinutes"),
        additionalMinutes: number("additionalMinutes"),
        channels: Array.isArray(details.channels) ? details.channels.filter((item): item is string => typeof item === "string") : [],
        wasEnabled: typeof details.wasEnabled === "boolean" ? details.wasEnabled : null,
      };
    });
  }

  @Post("schedule")
  async schedule(@Req() request: MaintenanceRequest, @Body() body: unknown) {
    const actor = await requirePlatformAdmin(request.headers);
    const details = validateDetails(body);
    const value = body as Record<string, unknown>;
    const scheduledAt = typeof value.scheduledAt === "string" ? new Date(value.scheduledAt) : new Date(NaN);
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) throw new BadRequestException("Choose a future start time.");
    const state = await withPlatformUserTransaction(actor, async (tx) => {
      const rows = await tx.$queryRaw<MaintenanceRow[]>`
        UPDATE app.system_maintenance
           SET enabled = false, scheduled_at = ${scheduledAt}, enabled_at = NULL,
               duration_minutes = ${details.durationMinutes}, reason = ${details.reason},
               channels = ${details.channels}::text[], enabled_by_user_id = ${actor}::uuid,
               updated_at = now()
         WHERE singleton_key = 'GLOBAL' AND enabled = false
        RETURNING *`;
      if (!rows[0]) throw new ConflictException("End active maintenance before scheduling another window.");
      await this.audit(tx, actor, "PLATFORM_MAINTENANCE_SCHEDULED", { ...details, scheduledAt: scheduledAt.toISOString() });
      return shape(rows[0]);
    });
    if (state.channels.includes("SMS")) {
      const localStart = new Intl.DateTimeFormat("en-ET", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" }).format(scheduledAt);
      void queueMaintenanceSms(actor, `BIQUEDIR maintenance is scheduled for ${localStart}. ${details.reason}`, "PLATFORM_MAINTENANCE_SCHEDULED").catch((error) => console.error("Could not queue maintenance SMS", error));
    }
    return state;
  }

  @Post("start")
  async start(@Req() request: MaintenanceRequest, @Body() body: unknown) {
    const actor = await requirePlatformAdmin(request.headers);
    const details = validateDetails(body);
    const state = await withPlatformUserTransaction(actor, async (tx) => {
      const rows = await tx.$queryRaw<MaintenanceRow[]>`
        UPDATE app.system_maintenance
           SET enabled = true, scheduled_at = NULL, enabled_at = now(),
               duration_minutes = ${details.durationMinutes}, reason = ${details.reason},
               channels = ${details.channels}::text[], enabled_by_user_id = ${actor}::uuid,
               updated_at = now()
         WHERE singleton_key = 'GLOBAL' AND enabled = false
        RETURNING *`;
      if (!rows[0]) throw new ConflictException("Maintenance is already active.");
      await this.audit(tx, actor, "PLATFORM_MAINTENANCE_STARTED", details);
      return shape(rows[0]);
    });
    if (state.channels.includes("SMS")) void queueMaintenanceSms(actor, `BIQUEDIR maintenance has started. ${details.reason}`, "PLATFORM_MAINTENANCE_STARTED").catch((error) => console.error("Could not queue maintenance SMS", error));
    return state;
  }

  @Post("extend")
  async extend(@Req() request: MaintenanceRequest, @Body() body: unknown) {
    const actor = await requirePlatformAdmin(request.headers);
    const value = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : {};
    const additionalMinutes = Number(value.additionalMinutes);
    if (!Number.isInteger(additionalMinutes) || additionalMinutes < 1 || additionalMinutes > 10080) throw new BadRequestException("Extension must be between 1 minute and 7 days.");
    const state = await withPlatformUserTransaction(actor, async (tx) => {
      const rows = await tx.$queryRaw<MaintenanceRow[]>`
        UPDATE app.system_maintenance
           SET duration_minutes = GREATEST(duration_minutes,
               FLOOR(EXTRACT(EPOCH FROM (now() - enabled_at)) / 60)::integer) + ${additionalMinutes},
               updated_at = now()
         WHERE singleton_key = 'GLOBAL' AND enabled = true
        RETURNING *`;
      if (!rows[0]) throw new ConflictException("Maintenance is not active.");
      await this.audit(tx, actor, "PLATFORM_MAINTENANCE_EXTENDED", { additionalMinutes, newDurationMinutes: rows[0].duration_minutes });
      return shape(rows[0]);
    });
    return state;
  }

  @Post("end")
  async end(@Req() request: MaintenanceRequest) {
    const actor = await requirePlatformAdmin(request.headers);
    return withPlatformUserTransaction(actor, async (tx) => {
      const previous = await tx.$queryRaw<MaintenanceRow[]>`
        SELECT * FROM app.system_maintenance
         WHERE singleton_key = 'GLOBAL' AND (enabled = true OR scheduled_at IS NOT NULL)
         FOR UPDATE`;
      if (!previous[0]) throw new ConflictException("There is no active or scheduled maintenance to end.");
      const rows = await tx.$queryRaw<MaintenanceRow[]>`
        UPDATE app.system_maintenance
           SET enabled = false, scheduled_at = NULL, enabled_at = NULL,
               duration_minutes = NULL, reason = NULL, channels = ARRAY[]::text[],
               enabled_by_user_id = NULL, updated_at = now()
         WHERE singleton_key = 'GLOBAL'
        RETURNING *`;
      await this.audit(tx, actor, "PLATFORM_MAINTENANCE_ENDED", {
        wasEnabled: previous[0].enabled,
        scheduledAt: previous[0].scheduled_at?.toISOString() ?? null,
        enabledAt: previous[0].enabled_at?.toISOString() ?? null,
        durationMinutes: previous[0].duration_minutes,
        reason: previous[0].reason,
      });
      return shape(rows[0]);
    });
  }

  private async audit(tx: Prisma.TransactionClient, actorUserId: string, action: string, details: Record<string, unknown>) {
    const request = getRequestContext();
    await tx.auditAuditEvent.create({ data: {
      tenantId: null,
      actorUserId,
      effectiveActorUserId: actorUserId,
      domain: "PLATFORM",
      resourceType: "PLATFORM_MAINTENANCE",
      action,
      correlationId: randomUUID(),
      contextJson: { source: "platform-admin", ipAddress: request?.ip ?? null, userAgent: request?.userAgent ?? null, ...details } as Prisma.InputJsonValue,
    } });
  }
}
