import { BadRequestException, ConflictException, Controller, Get, Header, Logger, NotFoundException, Post, Req, Body, Param, Query, ServiceUnavailableException } from "@nestjs/common";
import { Prisma, withPlatformUserDiscoveryTransaction, withPlatformUserTransaction } from "@biquedir/database";
import type { IncomingHttpHeaders } from "node:http";
import { randomUUID } from "node:crypto";
import { getRequestContext } from "../../bootstrap/request-context.js";
import { requirePlatformAdmin } from "../platform-admin.js";
import { PgBackRestAdapter, PGBACKREST_STANZA, type PgBackup } from "./pgbackrest.adapter.js";

type Request = { headers: IncomingHttpHeaders };
type BackupHistoryRow = { backup_id: string; backup_type: string; trigger_type: string; status: string; stanza: string; backup_label: string | null; backup_size: bigint | null; database_size: bigint | null; started_at: Date; completed_at: Date | null; duration_ms: number | null; created_by: string | null; note: string | null; error_message: string | null };
type RestoreRow = { restore_id: string; target_timestamp: Date; status: string; snapshot_path: string | null; requested_by: string; approved_by: string | null; reason: string; rejected_reason: string | null; started_at: Date; approved_at: Date | null; completed_at: Date | null; diff_report: unknown; error_message: string | null };
type SettingsRow = { enabled: boolean; schedule_hour_utc: number; purge_hour_utc: number; full_day_of_week: number; retention_days: number; auto_purge: boolean; updated_at: Date };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function backupShape(row: BackupHistoryRow) {
  return {
    id: row.backup_id, label: row.backup_label ?? "Backup in progress", type: row.backup_type,
    status: row.status, triggerType: row.trigger_type, sizeBytes: row.backup_size?.toString() ?? null,
    clusterSizeBytes: row.database_size?.toString() ?? null, startedAt: row.started_at.toISOString(),
    completedAt: row.completed_at?.toISOString() ?? null, durationMs: row.duration_ms,
    createdBy: row.created_by, note: row.note, error: row.error_message,
  };
}

function restoreShape(row: RestoreRow) {
  const diffReport = row.diff_report && typeof row.diff_report === "object" && !Array.isArray(row.diff_report)
    ? Object.fromEntries(Object.entries(row.diff_report as Record<string, unknown>).filter(([key]) => key !== "_tables" && key !== "rowLevel"))
    : row.diff_report;
  return {
    restoreId: row.restore_id, targetTimestamp: row.target_timestamp.toISOString(), status: row.status,
    requestedBy: row.requested_by, approvedBy: row.approved_by, reason: row.reason,
    rejectedReason: row.rejected_reason, startedAt: row.started_at.toISOString(),
    approvedAt: row.approved_at?.toISOString() ?? null, completedAt: row.completed_at?.toISOString() ?? null,
    diffReport, error: row.error_message,
  };
}

@Controller("api/platform/backups")
export class PlatformBackupsController {
  private readonly logger = new Logger(PlatformBackupsController.name);
  private readonly pg = new PgBackRestAdapter();
  private readonly stagingJobs = new Map<string, { controller: AbortController; done: Promise<void> }>();

  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: Request) {
    const actor = await requirePlatformAdmin(request.headers);
    await this.pg.cleanupStaleBackupRuns().catch((error) => this.logger.warn(`Could not clean stale backup attempts: ${error instanceof Error ? error.message : String(error)}`));
    const [status, histories, settings, restores] = await Promise.all([
      this.pg.availability(),
      withPlatformUserDiscoveryTransaction(actor, (tx) => tx.$queryRaw<BackupHistoryRow[]>`SELECT * FROM app.platform_backup_history WHERE status = 'COMPLETED' ORDER BY started_at DESC LIMIT 100`),
      withPlatformUserDiscoveryTransaction(actor, (tx) => tx.$queryRaw<SettingsRow[]>`SELECT enabled, schedule_hour_utc, purge_hour_utc, full_day_of_week, retention_days, auto_purge, updated_at FROM app.platform_backup_settings WHERE singleton_key='GLOBAL'`),
      withPlatformUserDiscoveryTransaction(actor, (tx) => tx.$queryRaw<RestoreRow[]>`SELECT * FROM app.platform_restore_history ORDER BY started_at DESC LIMIT 100`),
    ]);
    const historyByLabel = new Map(histories.filter((row) => row.backup_label).map((row) => [row.backup_label!, backupShape(row)]));
    const backupItems = status.backups.flatMap((backup) => {
      const history = historyByLabel.get(backup.label);
      return history ? [this.mergeBackup(backup, history)] : [];
    });
    const backupSettings = settings[0];
    return {
      configured: status.available,
      stanzaInitialized: status.initialized,
      stanza: status.stanza,
      pgBackRestVersion: status.version,
      backups: backupItems.sort((a, b) => (b.startedAt ?? "").localeCompare(a.startedAt ?? "")),
      latestArchivedWal: status.latestWal,
      recoveryWindow: status.recoveryWindow,
      settings: backupSettings ? {
        enabled: backupSettings.enabled, scheduleHourUtc: backupSettings.schedule_hour_utc, purgeHourUtc: backupSettings.purge_hour_utc,
        fullDayOfWeek: backupSettings.full_day_of_week, retentionDays: backupSettings.retention_days,
        autoPurge: backupSettings.auto_purge, updatedAt: backupSettings.updated_at.toISOString(),
      } : null,
      restores: restores.map(restoreShape),
    };
  }

  @Post("run")
  async run(@Req() request: Request, @Body() body: { type?: unknown; note?: unknown }) {
    const actor = await requirePlatformAdmin(request.headers);
    const type = body?.type;
    if (type !== "FULL" && type !== "DIFFERENTIAL" && type !== "INCREMENTAL") throw new BadRequestException("Select a valid backup type.");
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : null;
    await this.acquireOperationLock(actor);
    const id = randomUUID();
    const startedAt = new Date();
    let historyCreated = false;
    try {
      await withPlatformUserTransaction(actor, async (tx) => {
        await tx.$executeRaw`INSERT INTO app.platform_backup_history (backup_id, backup_type, trigger_type, status, stanza, started_at, created_by, note) VALUES (${id}::uuid, ${type}, 'MANUAL', 'IN_PROGRESS', ${PGBACKREST_STANZA}, ${startedAt}, ${actor}::uuid, ${note})`;
      });
      historyCreated = true;
      const result = await this.pg.createBackup(type);
      const completedAt = new Date();
      await withPlatformUserTransaction(actor, async (tx) => {
        await tx.$executeRaw`UPDATE app.platform_backup_history SET status='COMPLETED', backup_type=${result.type}, backup_label=${result.label}, backup_size=${result.sizeBytes === null ? null : BigInt(result.sizeBytes)}, database_size=${result.clusterSizeBytes === null ? null : BigInt(result.clusterSizeBytes)}, completed_at=${completedAt}, duration_ms=${completedAt.getTime() - startedAt.getTime()} WHERE backup_id=${id}::uuid`;
        await this.audit(tx, actor, "PLATFORM_BACKUP_COMPLETED", id, { backupType: result.type, backupLabel: result.label, note });
      });
      return { status: "COMPLETED", backup: result };
    } catch (error) {
      if (historyCreated) {
        const message = this.errorMessage(error);
        try {
          await withPlatformUserTransaction(actor, async (tx) => {
            await this.audit(tx, actor, "PLATFORM_BACKUP_FAILED", id, { backupType: type, error: message });
            await tx.$executeRaw`DELETE FROM app.platform_backup_history WHERE backup_id=${id}::uuid`;
          });
        } catch (recordError) {
          this.logger.error("Could not audit failed backup; removing its history row anyway", recordError instanceof Error ? recordError.stack : String(recordError));
          await withPlatformUserTransaction(actor, (tx) => tx.$executeRaw`DELETE FROM app.platform_backup_history WHERE backup_id=${id}::uuid`).catch((deleteError) => this.logger.error("Could not remove failed backup history row", deleteError instanceof Error ? deleteError.stack : String(deleteError)));
        }
        await this.pg.cleanupFailedBackupArtifacts().catch((cleanupError) => this.logger.warn(`Could not clean failed backup files: ${cleanupError instanceof Error ? cleanupError.message : String(cleanupError)}`));
      }
      throw error;
    } finally {
      await this.releaseOperationLock(actor);
    }
  }

  @Get("recovery/window")
  @Header("Cache-Control", "no-store")
  async recoveryWindow(@Req() request: Request) {
    await requirePlatformAdmin(request.headers);
    return this.pg.recoveryWindow();
  }

  @Get("recovery/plan")
  @Header("Cache-Control", "no-store")
  async recoveryPlan(@Req() request: Request, @Query("target") targetText?: string) {
    await requirePlatformAdmin(request.headers);
    return this.pg.recoveryPlan(new Date(targetText ?? NaN));
  }

  @Post("recovery/preview")
  async previewTarget(@Req() request: Request, @Body() body: { targetTimestamp?: unknown }) {
    await requirePlatformAdmin(request.headers);
    const target = new Date(typeof body?.targetTimestamp === "string" ? body.targetTimestamp : NaN);
    return this.pg.recoveryPlan(target);
  }

  @Get("recovery/:restoreId")
  @Header("Cache-Control", "no-store")
  async recoveryDetails(@Req() request: Request, @Param("restoreId") restoreId: string) {
    const actor = await requirePlatformAdmin(request.headers);
    if (!UUID.test(restoreId)) throw new BadRequestException("A valid recovery ID is required.");
    const rows = await withPlatformUserDiscoveryTransaction(actor, (tx) => tx.$queryRaw<RestoreRow[]>`SELECT * FROM app.platform_restore_history WHERE restore_id=${restoreId}::uuid`);
    const row = rows[0];
    if (!row) throw new NotFoundException("Recovery request was not found.");
    const details = restoreShape(row);
    return {
      ...details,
      canCancel: ["STAGING", "AWAITING_APPROVAL", "APPROVED"].includes(row.status),
      canApprove: row.status === "AWAITING_APPROVAL",
      canApply: row.status === "APPROVED",
    };
  }

  @Post("recovery/stage")
  async stage(@Req() request: Request, @Body() body: { targetTimestamp?: unknown; reason?: unknown }) {
    const actor = await requirePlatformAdmin(request.headers);
    const target = new Date(typeof body?.targetTimestamp === "string" ? body.targetTimestamp : NaN);
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 3 || reason.length > 500) throw new BadRequestException("Enter a recovery reason between 3 and 500 characters.");
    const plan = await this.pg.recoveryPlan(target);
    if (!plan.reachable) throw new BadRequestException(plan.reason ?? "The selected recovery time is unavailable.");
    await this.acquireOperationLock(actor);
    const restoreId = randomUUID();
    const startedAt = new Date();
    try {
      const active = await withPlatformUserDiscoveryTransaction(actor, (tx) => tx.$queryRaw<Array<{ restore_id: string }>>`SELECT restore_id FROM app.platform_restore_history WHERE status IN ('STAGING','AWAITING_APPROVAL','APPROVED','APPLYING') LIMIT 1`);
      if (active[0]) throw new ConflictException("Resolve the existing staged recovery before creating another.");
      await withPlatformUserTransaction(actor, (tx) => tx.$executeRaw`INSERT INTO app.platform_restore_history (restore_id,target_timestamp,status,requested_by,reason,started_at) VALUES (${restoreId}::uuid,${target},'STAGING',${actor}::uuid,${reason},${startedAt})`);
      const controller = new AbortController();
      const done = this.completeStaging(actor, restoreId, target, reason, plan.baseBackup, controller.signal)
        .finally(async () => {
          this.stagingJobs.delete(restoreId);
          await this.releaseOperationLock(actor).catch((error) => this.logger.error("Could not release recovery operation lock", error instanceof Error ? error.stack : String(error)));
        });
      this.stagingJobs.set(restoreId, { controller, done });
      return { restoreId, status: "STAGING", targetTimestamp: target.toISOString(), reason };
    } catch (error) {
      await this.releaseOperationLock(actor).catch(() => undefined);
      throw error;
    }
  }

  @Post("recovery/:restoreId/cancel")
  async cancel(@Req() request: Request, @Param("restoreId") restoreId: string) {
    const actor = await requirePlatformAdmin(request.headers);
    if (!UUID.test(restoreId)) throw new BadRequestException("A valid recovery ID is required.");
    const current = await withPlatformUserDiscoveryTransaction(actor, (tx) => tx.$queryRaw<RestoreRow[]>`SELECT * FROM app.platform_restore_history WHERE restore_id=${restoreId}::uuid`);
    const row = current[0];
    if (!row) throw new NotFoundException("Recovery request was not found.");
    if (!["STAGING", "AWAITING_APPROVAL", "APPROVED"].includes(row.status)) throw new ConflictException("This recovery can no longer be canceled.");

    const job = this.stagingJobs.get(restoreId);
    if (job) {
      job.controller.abort();
      await job.done;
    }
    await this.pg.discardRestore(restoreId, row.snapshot_path);
    await withPlatformUserTransaction(actor, async (tx) => {
      const deleted = await tx.$queryRaw<RestoreRow[]>`DELETE FROM app.platform_restore_history WHERE restore_id=${restoreId}::uuid AND status IN ('STAGING','AWAITING_APPROVAL','APPROVED') RETURNING *`;
      if (!deleted[0]) throw new ConflictException("This recovery can no longer be canceled.");
      await this.audit(tx, actor, "PLATFORM_RESTORE_CANCELED", restoreId, { targetTimestamp: row.target_timestamp.toISOString(), reason: row.reason });
    });
    return { restoreId, status: "CANCELED" };
  }

  private async completeStaging(actor: string, restoreId: string, target: Date, reason: string, baseBackup: string | null, signal: AbortSignal) {
    let snapshotPath: string | null = null;
    try {
      const staged = await this.pg.stageRestore(target, restoreId, signal);
      snapshotPath = staged.snapshotPath;
      signal.throwIfAborted();
      const diffReport = { baseBackup, recoveryWindow: await this.pg.recoveryWindow(), targetTimestamp: target.toISOString(), tablesCompared: staged.tables.length, tablesWithRowCountDifferences: staged.changedTables, differences: staged.differences.slice(0, 250), _tables: staged.tables };
      signal.throwIfAborted();
      await withPlatformUserTransaction(actor, async (tx) => {
        const updated = await tx.$executeRaw`UPDATE app.platform_restore_history SET status='AWAITING_APPROVAL', snapshot_path=${staged.snapshotPath}, diff_report=${JSON.stringify(diffReport)}::jsonb WHERE restore_id=${restoreId}::uuid AND status='STAGING'`;
        if (updated !== 1) throw new ConflictException("This recovery was canceled before staging completed.");
        await this.audit(tx, actor, "PLATFORM_RESTORE_STAGED", restoreId, { targetTimestamp: target.toISOString(), reason, tablesWithRowCountDifferences: staged.changedTables });
      });
    } catch (error) {
      if (snapshotPath) await this.pg.deleteSnapshot(snapshotPath);
      if (signal.aborted) return;
      await withPlatformUserTransaction(actor, (tx) => tx.$executeRaw`UPDATE app.platform_restore_history SET status='FAILED',completed_at=now(),error_message=${this.errorMessage(error)} WHERE restore_id=${restoreId}::uuid AND status='STAGING'`).catch(() => undefined);
    }
  }

  @Post("recovery/:restoreId/approve")
  async approve(@Req() request: Request, @Param("restoreId") restoreId: string, @Body() body: { note?: unknown }) {
    const actor = await requirePlatformAdmin(request.headers);
    if (!UUID.test(restoreId)) throw new BadRequestException("A valid recovery ID is required.");
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : null;
    return withPlatformUserTransaction(actor, async (tx) => {
      const rows = await tx.$queryRaw<RestoreRow[]>`UPDATE app.platform_restore_history SET status='APPROVED', approved_by=${actor}::uuid, approved_at=now(), diff_report=COALESCE(diff_report,'{}'::jsonb) || ${JSON.stringify({ approvalNote: note })}::jsonb WHERE restore_id=${restoreId}::uuid AND status='AWAITING_APPROVAL' RETURNING *`;
      if (!rows[0]) throw new ConflictException("This recovery request is no longer awaiting review.");
      await this.audit(tx, actor, "PLATFORM_RESTORE_APPROVED", restoreId, { approvalNote: note });
      return restoreShape(rows[0]);
    });
  }

  @Post("recovery/:restoreId/reject")
  async reject(@Req() request: Request, @Param("restoreId") restoreId: string, @Body() body: { reason?: unknown }) {
    const actor = await requirePlatformAdmin(request.headers);
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (!UUID.test(restoreId) || reason.length < 3 || reason.length > 500) throw new BadRequestException("Provide a recovery ID and rejection reason.");
    const row = await withPlatformUserTransaction(actor, async (tx) => {
      const rows = await tx.$queryRaw<RestoreRow[]>`UPDATE app.platform_restore_history SET status='REJECTED', rejected_reason=${reason}, completed_at=now() WHERE restore_id=${restoreId}::uuid AND status IN ('AWAITING_APPROVAL','APPROVED') RETURNING *`;
      if (!rows[0]) throw new ConflictException("This recovery request is no longer awaiting review.");
      await this.audit(tx, actor, "PLATFORM_RESTORE_REJECTED", restoreId, { reason });
      return rows[0];
    });
    if (row.snapshot_path) await this.pg.deleteSnapshot(row.snapshot_path);
    return restoreShape(row);
  }

  @Post("recovery/:restoreId/promote")
  async promote(@Req() request: Request, @Param("restoreId") restoreId: string) {
    const actor = await requirePlatformAdmin(request.headers);
    if (!UUID.test(restoreId)) throw new BadRequestException("A valid recovery ID is required.");
    const rows = await withPlatformUserDiscoveryTransaction(actor, (tx) => tx.$queryRaw<RestoreRow[]>`SELECT * FROM app.platform_restore_history WHERE restore_id=${restoreId}::uuid AND status='APPROVED'`);
    const restore = rows[0];
    if (!restore?.snapshot_path) throw new ConflictException("An approved staged recovery is required.");
    await this.acquireOperationLock(actor);
    let snapshotApplied = false;
    let differenceCount = 0;
    try {
      const applying = await withPlatformUserTransaction(actor, (tx) => tx.$executeRaw`UPDATE app.platform_restore_history SET status='APPLYING' WHERE restore_id=${restoreId}::uuid AND status='APPROVED'`);
      if (applying !== 1) throw new ConflictException("This recovery request is no longer approved.");
      const diffReport = restore.diff_report && typeof restore.diff_report === "object" ? restore.diff_report as Record<string, unknown> : {};
      const differences = Array.isArray(diffReport.differences) ? diffReport.differences as Array<{ table: string }> : [];
      const tables = Array.isArray(diffReport._tables) ? diffReport._tables as string[] : await this.pg.readAllRestoreTables();
      await this.pg.applySnapshot(restore.snapshot_path, tables);
      snapshotApplied = true;
      differenceCount = differences.length;
      await this.completeAppliedRecovery(actor, restoreId, restore.target_timestamp, differenceCount);
      await this.pg.deleteSnapshot(restore.snapshot_path);
      return { restoreId, status: "COMPLETED" };
    } catch (error) {
      if (snapshotApplied) {
        try {
          await this.completeAppliedRecovery(actor, restoreId, restore.target_timestamp, differenceCount);
          await this.pg.deleteSnapshot(restore.snapshot_path);
          return { restoreId, status: "COMPLETED" };
        } catch (finalizeError) {
          this.logger.error("Recovery data was applied, but finalization failed", finalizeError instanceof Error ? finalizeError.stack : String(finalizeError));
          throw new ServiceUnavailableException("Recovery data was applied, but its completion status could not be saved.");
        }
      }
      await withPlatformUserTransaction(actor, (tx) => tx.$executeRaw`UPDATE app.platform_restore_history SET status='APPROVED',error_message=${this.errorMessage(error)} WHERE restore_id=${restoreId}::uuid`);
      throw error;
    } finally {
      await this.releaseOperationLock(actor);
    }
  }

  @Post("settings")
  async updateSettings(@Req() request: Request, @Body() body: { enabled?: unknown; scheduleHourUtc?: unknown; purgeHourUtc?: unknown; fullDayOfWeek?: unknown; retentionDays?: unknown; autoPurge?: unknown }) {
    const actor = await requirePlatformAdmin(request.headers);
    if (typeof body.enabled !== "boolean" || typeof body.autoPurge !== "boolean" || typeof body.scheduleHourUtc !== "number" || !Number.isInteger(body.scheduleHourUtc) || body.scheduleHourUtc < 0 || body.scheduleHourUtc > 23 || typeof body.purgeHourUtc !== "number" || !Number.isInteger(body.purgeHourUtc) || body.purgeHourUtc < 0 || body.purgeHourUtc > 23 || typeof body.fullDayOfWeek !== "number" || !Number.isInteger(body.fullDayOfWeek) || body.fullDayOfWeek < 0 || body.fullDayOfWeek > 6 || typeof body.retentionDays !== "number" || !Number.isInteger(body.retentionDays) || body.retentionDays < 1 || body.retentionDays > 3650) throw new BadRequestException("Backup schedule or retention values are invalid.");
    return withPlatformUserTransaction(actor, async (tx) => {
      const rows = await tx.$queryRaw<SettingsRow[]>`UPDATE app.platform_backup_settings SET enabled=${body.enabled},schedule_hour_utc=${Number(body.scheduleHourUtc)},purge_hour_utc=${Number(body.purgeHourUtc)},full_day_of_week=${Number(body.fullDayOfWeek)},retention_days=${Number(body.retentionDays)},auto_purge=${body.autoPurge},updated_by=${actor}::uuid,updated_at=now() WHERE singleton_key='GLOBAL' RETURNING enabled,schedule_hour_utc,purge_hour_utc,full_day_of_week,retention_days,auto_purge,updated_at`;
      await this.audit(tx, actor, "PLATFORM_BACKUP_SETTINGS_UPDATED", actor, { ...body });
      const value = rows[0];
      return { enabled: value.enabled, scheduleHourUtc: value.schedule_hour_utc, purgeHourUtc: value.purge_hour_utc, fullDayOfWeek: value.full_day_of_week, retentionDays: value.retention_days, autoPurge: value.auto_purge, updatedAt: value.updated_at.toISOString() };
    });
  }

  private mergeBackup(backup: PgBackup, row: ReturnType<typeof backupShape>) {
    return { ...row, ...backup, id: row.id, status: row.status, triggerType: row.triggerType, note: row.note, error: row.error };
  }

  private async completeAppliedRecovery(actor: string, restoreId: string, targetTimestamp: Date, differenceCount: number) {
    await withPlatformUserTransaction(actor, async (tx) => {
      await tx.$executeRaw`UPDATE app.platform_restore_history SET status='COMPLETED',completed_at=now(),error_message=NULL WHERE restore_id=${restoreId}::uuid`;
      await this.audit(tx, actor, "PLATFORM_RESTORE_APPLIED", restoreId, { targetTimestamp: targetTimestamp.toISOString(), tablesWithRowCountDifferences: differenceCount });
    });
  }

  private async acquireOperationLock(actor: string) {
    const claimed = await withPlatformUserTransaction(actor, (tx) => tx.$queryRaw<Array<{ singleton_key: string }>>`UPDATE app.platform_backup_settings AS settings
      SET lock_until=now()+interval '8 hours'
      WHERE settings.singleton_key='GLOBAL'
        AND (
          settings.lock_until IS NULL
          OR (
            settings.lock_until <= now()+interval '8 hours'-interval '2 minutes'
            AND NOT EXISTS (SELECT 1 FROM app.platform_backup_history WHERE status='IN_PROGRESS')
            AND NOT EXISTS (SELECT 1 FROM app.platform_restore_history WHERE status IN ('STAGING','APPLYING'))
          )
        )
      RETURNING settings.singleton_key`);
    if (!claimed[0]) throw new ConflictException("Another backup or recovery operation is in progress.");
  }

  private async releaseOperationLock(actor: string) {
    await withPlatformUserTransaction(actor, (tx) => tx.$executeRaw`UPDATE app.platform_backup_settings SET lock_until=NULL WHERE singleton_key='GLOBAL'`);
  }

  private async audit(tx: Prisma.TransactionClient, actorUserId: string, action: string, entityId: string, details: Record<string, unknown>) {
    const context = getRequestContext();
    await tx.auditAuditEvent.create({ data: {
      tenantId: null, actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
      resourceType: action.startsWith("PLATFORM_RESTORE") ? "PLATFORM_RESTORE" : "PLATFORM_BACKUP",
      resourceId: UUID.test(entityId) ? entityId : null,
      action, correlationId: randomUUID(),
      contextJson: { source: "platform-admin", ipAddress: context?.ip ?? null, userAgent: context?.userAgent ?? null, ...details } as Prisma.InputJsonValue,
    } });
  }

  private errorMessage(error: unknown) { return error instanceof Error ? error.message.slice(0, 2000) : String(error).slice(0, 2000); }
}
