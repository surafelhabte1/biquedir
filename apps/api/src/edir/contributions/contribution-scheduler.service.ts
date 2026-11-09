import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { prisma, withTenantTransaction } from "@biquedir/database";
import { EdirContributionService } from "./contribution.service.js";

const GENERATION_INTERVAL_MS = 60_000;

@Injectable()
export class EdirContributionScheduler
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(EdirContributionScheduler.name);
  private readonly contributions = new EdirContributionService();
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  onModuleInit() {
    this.timer = setInterval(
      () => void this.generateDueContributions(),
      GENERATION_INTERVAL_MS,
    );
    this.timer.unref();
    void this.generateDueContributions();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async generateDueContributions() {
    if (this.running) return;
    this.running = true;
    try {
      const tenants = await prisma.platformTenant.findMany({
        where: { tenantType: "EDIR", lifecycleStatus: "ACTIVE" },
        select: { tenantId: true },
      });

      for (const { tenantId } of tenants) {
        try {
          const workspaces = await withTenantTransaction(tenantId, async (tx) =>
            tx.edirWorkspace.findMany({
              where: { status: "ACTIVE", contributionSchedules: { some: {} } },
              select: {
                edirWorkspaceId: true,
                contributionSchedules: {
                  orderBy: { versionNo: "desc" },
                  take: 1,
                  select: { createdByUserId: true },
                },
              },
            }),
          );

          for (const workspace of workspaces) {
            const actorId = workspace.contributionSchedules[0]?.createdByUserId;
            if (!actorId) continue;
            try {
              const runAt = new Date();
              const { createdCount, remindersQueued } = await withTenantTransaction(tenantId, async (tx) => ({
                createdCount: await this.contributions.materialize(tx, tenantId, workspace.edirWorkspaceId, actorId, runAt),
                remindersQueued: await this.contributions.queueDueReminders(tx, tenantId, workspace.edirWorkspaceId, actorId, runAt),
              }));
              if (createdCount > 0) {
                this.logger.log(
                  `Generated ${createdCount} scheduled contribution obligation(s) for EDIR ${workspace.edirWorkspaceId}.`,
                );
              }
              if (remindersQueued > 0) {
                this.logger.log(`Queued ${remindersQueued} contribution reminder SMS event(s) for EDIR ${workspace.edirWorkspaceId}.`);
              }
            } catch (error) {
              this.logger.error(
                `Could not generate scheduled contributions for EDIR ${workspace.edirWorkspaceId}.`,
                error instanceof Error ? error.stack : String(error),
              );
            }
          }
        } catch (error) {
          this.logger.error(
            `Could not inspect scheduled contributions for tenant ${tenantId}.`,
            error instanceof Error ? error.stack : String(error),
          );
        }
      }
    } catch (error) {
      this.logger.error(
        "Scheduled EDIR contribution generation failed.",
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.running = false;
    }
  }
}
