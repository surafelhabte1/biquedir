import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { prisma, withTenantTransaction } from "@biquedir/database";
import { suspendEdirIfLapsed } from "./entitlements.js";

/** Lapses are measured in days, so checking every few minutes is plenty. */
const SWEEP_INTERVAL_MS = 5 * 60_000;

/**
 * Suspends EDIRs whose subscription grace period has passed, so their officers and
 * members can no longer sign in to them. Requests to an EDIR also check this on the
 * spot (see edirOperation), so the sweep only has to make the suspension stick.
 */
@Injectable()
export class SubscriptionLapseScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SubscriptionLapseScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  onModuleInit() {
    this.timer = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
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
      const tenants = await prisma.platformTenant.findMany({
        where: { tenantType: "EDIR", lifecycleStatus: "ACTIVE" },
        select: { tenantId: true },
      });
      for (const { tenantId } of tenants) {
        try {
          const workspaces = await withTenantTransaction(tenantId, (tx) =>
            tx.edirWorkspace.findMany({
              where: { tenantId, status: "ACTIVE", subscriptionAssignments: { some: { status: "ACTIVE" } } },
              select: { edirWorkspaceId: true },
            }),
          );
          for (const { edirWorkspaceId } of workspaces) {
            const now = new Date();
            const suspended = await withTenantTransaction(tenantId, (tx) => suspendEdirIfLapsed(tx, tenantId, edirWorkspaceId, now));
            if (suspended) this.logger.log(`Suspended EDIR ${edirWorkspaceId}: subscription grace period ended.`);
          }
        } catch (error) {
          this.logger.error(`Could not check subscription lapses for tenant ${tenantId}.`, error instanceof Error ? error.stack : String(error));
        }
      }
    } catch (error) {
      this.logger.error("Subscription lapse sweep failed.", error instanceof Error ? error.stack : String(error));
    } finally {
      this.running = false;
    }
  }
}
