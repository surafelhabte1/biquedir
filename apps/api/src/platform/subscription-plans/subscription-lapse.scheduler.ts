import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { prisma, withTenantTransaction } from "@biquedir/database";
import { edirSubscriptionPeriod, suspendEdirIfLapsed } from "./entitlements.js";
import { notifyPlatformAdmins } from "../notifications/platform-notifications.js";

/** Platform admins are told when an EDIR plan has this many days or fewer left. */
const EXPIRY_WARNING_DAYS = 10;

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
        select: { tenantId: true, tenantCode: true },
      });
      for (const { tenantId, tenantCode } of tenants) {
        try {
          const workspaces = await withTenantTransaction(tenantId, (tx) =>
            tx.edirWorkspace.findMany({
              where: { tenantId, status: "ACTIVE", subscriptionAssignments: { some: { status: "ACTIVE" } } },
              select: { edirWorkspaceId: true, name: true },
            }),
          );
          for (const { edirWorkspaceId, name } of workspaces) {
            const now = new Date();
            const period = await withTenantTransaction(tenantId, (tx) => edirSubscriptionPeriod(tx, tenantId, edirWorkspaceId, now));
            const suspended = await withTenantTransaction(tenantId, (tx) => suspendEdirIfLapsed(tx, tenantId, edirWorkspaceId, now));
            if (suspended) this.logger.log(`Suspended EDIR ${edirWorkspaceId}: subscription grace period ended.`);
            await this.notifyAdmins(tenantId, tenantCode, edirWorkspaceId, name, period, suspended, now);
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

  /**
   * Tells platform admins when an EDIR plan is about to end, has ended (read-only grace
   * period) or the EDIR was suspended. Each stage is sent once per subscription period.
   */
  private async notifyAdmins(
    tenantId: string,
    tenantCode: string,
    workspaceId: string,
    organizationName: string,
    period: Awaited<ReturnType<typeof edirSubscriptionPeriod>>,
    suspended: boolean,
    now: Date,
  ) {
    if (!period?.expiresAt) return;
    const periodKey = `${workspaceId}:${period.expiresAt.toISOString()}`;
    const common = { product: "EDIR" as const, tenantId, workspaceId };
    const payload = { organizationName, organizationCode: tenantCode.slice(-8), expiresAt: period.expiresAt.toISOString(), graceEndsAt: period.graceEndsAt?.toISOString() ?? null };
    if (suspended) {
      await notifyPlatformAdmins({ ...common, eventType: "PLATFORM_WORKSPACE_SUSPENDED", dedupeKey: `edir-suspended:${periodKey}`, payload: { ...payload, reason: "SUBSCRIPTION_LAPSED" } });
    } else if (period.expired) {
      await notifyPlatformAdmins({ ...common, eventType: "PLATFORM_SUBSCRIPTION_EXPIRED", dedupeKey: `edir-expired:${periodKey}`, payload });
    } else {
      const daysRemaining = Math.ceil((period.expiresAt.getTime() - now.getTime()) / 86_400_000);
      if (daysRemaining <= EXPIRY_WARNING_DAYS) {
        await notifyPlatformAdmins({ ...common, eventType: "PLATFORM_SUBSCRIPTION_EXPIRING", dedupeKey: `edir-expiring:${periodKey}`, payload: { ...payload, daysRemaining } });
      }
    }
  }
}
