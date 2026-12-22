import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { Prisma, withPlatformUserTransaction } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { getRequestContext } from "../../bootstrap/request-context.js";
import { PgBackRestAdapter, PGBACKREST_STANZA } from "./pgbackrest.adapter.js";

@Injectable()
export class PlatformBackupScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PlatformBackupScheduler.name);
  private readonly pg = new PgBackRestAdapter();
  private readonly schedulerEnabled = process.env.PGBACKREST_SCHEDULER_ENABLED !== "false";
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  async onModuleInit() {
    try {
      await this.pg.initializeRepository();
      this.logger.log(`pgBackRest repository initialized for stanza '${PGBACKREST_STANZA}'.`);
    } catch (error) {
      this.logger.error("pgBackRest repository initialization failed", error instanceof Error ? error.stack : String(error));
    }
    if (!this.schedulerEnabled) {
      this.logger.log("Scheduled backups are disabled by PGBACKREST_SCHEDULER_ENABLED.");
      return;
    }
    this.timer = setInterval(() => void this.sweep(), 60_000);
    this.timer.unref();
    void this.sweep();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      await this.pg.cleanupStaleBackupRuns();
      const settings = await this.pg.claimScheduledBackup();
      if (settings?.updated_by) await this.runScheduledBackup(settings);
      const purge = await this.pg.claimScheduledPurge();
      if (purge?.updated_by) await this.runScheduledPurge(purge);
    } catch (error) {
      this.logger.error("Could not process scheduled pgBackRest backup", error instanceof Error ? error.stack : String(error));
    } finally {
      this.running = false;
    }
  }

  private async runScheduledBackup(settings: { updated_by: string; retention_days: number; full_day_of_week: number }) {
    const actor = settings.updated_by;
    const start = new Date();
    const id = randomUUID();
    const type = start.getUTCDay() === settings.full_day_of_week ? "FULL" : "DIFFERENTIAL";
    let historyCreated = false;
    try {
      await withPlatformUserTransaction(actor, async (tx) => {
        await tx.$executeRaw`INSERT INTO app.platform_backup_history (backup_id,backup_type,trigger_type,status,stanza,started_at,created_by,note) VALUES (${id}::uuid,${type},'SCHEDULED','IN_PROGRESS',${PGBACKREST_STANZA},${start},${actor}::uuid,'Scheduled backup')`;
      });
      historyCreated = true;
      const result = await this.pg.createBackup(type);
      const completed = new Date();
      await withPlatformUserTransaction(actor, async (tx) => {
        await tx.$executeRaw`UPDATE app.platform_backup_history SET status='COMPLETED',backup_type=${result.type},backup_label=${result.label},backup_size=${result.sizeBytes === null ? null : BigInt(result.sizeBytes)},database_size=${result.clusterSizeBytes === null ? null : BigInt(result.clusterSizeBytes)},completed_at=${completed},duration_ms=${completed.getTime() - start.getTime()} WHERE backup_id=${id}::uuid`;
        await this.audit(tx, actor, "PLATFORM_BACKUP_COMPLETED", id, { backupType: result.type, backupLabel: result.label, triggerType: "SCHEDULED" });
      });
    } catch (error) {
      if (historyCreated) {
        const message = error instanceof Error ? error.message.slice(0, 2000) : String(error).slice(0, 2000);
        try {
          await withPlatformUserTransaction(actor, async (tx) => {
            await this.audit(tx, actor, "PLATFORM_BACKUP_FAILED", id, { triggerType: "SCHEDULED", error: message });
            await tx.$executeRaw`DELETE FROM app.platform_backup_history WHERE backup_id=${id}::uuid`;
          });
        } catch (recordError) {
          this.logger.error("Could not audit scheduled backup failure; removing its history row anyway", recordError instanceof Error ? recordError.stack : String(recordError));
          await withPlatformUserTransaction(actor, (tx) => tx.$executeRaw`DELETE FROM app.platform_backup_history WHERE backup_id=${id}::uuid`).catch((deleteError) => this.logger.error("Could not remove failed scheduled backup history row", deleteError instanceof Error ? deleteError.stack : String(deleteError)));
        }
        await this.pg.cleanupFailedBackupArtifacts().catch((cleanupError) => this.logger.warn(`Could not clean failed scheduled backup files: ${cleanupError instanceof Error ? cleanupError.message : String(cleanupError)}`));
      }
      this.logger.error("Scheduled pgBackRest backup failed", error instanceof Error ? error.stack : String(error));
    } finally {
      await withPlatformUserTransaction(actor, (tx) => tx.$executeRaw`UPDATE app.platform_backup_settings SET lock_until=NULL WHERE singleton_key='GLOBAL'`).catch((error) => this.logger.error("Could not release scheduled backup lock", error instanceof Error ? error.stack : String(error)));
    }
  }

  private async runScheduledPurge(settings: { updated_by: string; retention_days: number }) {
    const actor = settings.updated_by;
    try {
      await this.pg.expire(settings.retention_days);
      await withPlatformUserTransaction(actor, async (tx) => {
        await tx.$executeRaw`UPDATE app.platform_backup_settings SET last_purge_at=now(),lock_until=NULL WHERE singleton_key='GLOBAL'`;
        await this.audit(tx, actor, "PLATFORM_BACKUP_RETENTION_COMPLETED", randomUUID(), { retentionDays: settings.retention_days, triggerType: "SCHEDULED" });
      });
    } catch (error) {
      this.logger.error("Scheduled backup retention cleanup failed", error instanceof Error ? error.stack : String(error));
      await withPlatformUserTransaction(actor, (tx) => tx.$executeRaw`UPDATE app.platform_backup_settings SET lock_until=NULL WHERE singleton_key='GLOBAL'`).catch((releaseError) => this.logger.error("Could not release scheduled retention lock", releaseError instanceof Error ? releaseError.stack : String(releaseError)));
    }
  }

  private async audit(tx: Prisma.TransactionClient, actor: string, action: string, id: string, details: Record<string, unknown>) {
    const request = getRequestContext();
    await tx.auditAuditEvent.create({ data: {
      tenantId: null, actorUserId: actor, effectiveActorUserId: actor, domain: "PLATFORM",
      resourceType: "PLATFORM_BACKUP", resourceId: id, action, correlationId: randomUUID(),
      contextJson: { source: "platform-backup-scheduler", ipAddress: request?.ip ?? null, userAgent: request?.userAgent ?? null, ...details } as Prisma.InputJsonValue,
    } });
  }
}
