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

  onModuleInit() {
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
      const settings = await this.pg.claimScheduledBackup();
      if (!settings?.updated_by) return;
      const actor = settings.updated_by;
      const start = new Date();
      const id = randomUUID();
      const day = start.getUTCDay();
      const type = day === settings.full_day_of_week ? "FULL" : "DIFFERENTIAL";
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
        if (settings.auto_purge) {
          try { await this.pg.expire(settings.retention_days); }
          catch (error) { this.logger.error("Scheduled backup retention cleanup failed", error instanceof Error ? error.stack : String(error)); }
        }
      } catch (error) {
        if (historyCreated) await withPlatformUserTransaction(actor, async (tx) => {
          const message = error instanceof Error ? error.message.slice(0, 2000) : String(error).slice(0, 2000);
          await tx.$executeRaw`UPDATE app.platform_backup_history SET status='FAILED',completed_at=now(),duration_ms=${Date.now() - start.getTime()},error_message=${message} WHERE backup_id=${id}::uuid`;
          await this.audit(tx, actor, "PLATFORM_BACKUP_FAILED", id, { triggerType: "SCHEDULED", error: message });
        }).catch((recordError) => this.logger.error("Could not record scheduled backup failure", recordError instanceof Error ? recordError.stack : String(recordError)));
        this.logger.error("Scheduled pgBackRest backup failed", error instanceof Error ? error.stack : String(error));
      } finally {
        await withPlatformUserTransaction(actor, (tx) => tx.$executeRaw`UPDATE app.platform_backup_settings SET lock_until=NULL WHERE singleton_key='GLOBAL'`).catch((error) => this.logger.error("Could not release scheduled backup lock", error instanceof Error ? error.stack : String(error)));
      }
    } catch (error) {
      this.logger.error("Could not process scheduled pgBackRest backup", error instanceof Error ? error.stack : String(error));
    } finally {
      this.running = false;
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
