import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import {
  prisma,
  withPushDispatchTransaction,
  withTenantTransaction,
  listenForPushDispatchSignals,
  type PushDispatchSignal,
} from "@biquedir/database";
import {
  createPushMessage,
  sendExpoPushMessages,
  type PushSendResult,
} from "./push-notification.js";

const SWEEP_INTERVAL_MS = 5_000;
// New notifications wake the dispatcher through the database listener, so while it is
// connected the full sweep over every tenant is only a safety net and runs less often.
const LISTENER_SWEEP_INTERVAL_MS = 60_000;
const BATCH_PER_SCOPE = 100;
// Keep most of the database pool free for page requests.
const MAX_PARALLEL_SWEEPS = 3;
const MAX_PARALLEL_SCOPE_SWEEPS = 2;
const STALE_SENDING_MS = 5 * 60_000;

type ClaimedNotification = {
  notificationId: string;
  userId: string;
  tenantId: string | null;
  workspaceId: string | null;
  eventType: string;
  payload: unknown;
  product: string | null;
  platformNotification: boolean;
};

type NotificationStatus = "SENT" | "FAILED" | "SKIPPED";

type Delivery = {
  notification: ClaimedNotification;
  token: string;
};

type DeliveryOutcome = {
  status: NotificationStatus;
  error?: string;
};

@Injectable()
export class PushDispatchScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushDispatchScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private listenerReconnectTimer: NodeJS.Timeout | undefined;
  private listenerClose: (() => Promise<void>) | undefined;
  private listenerConnecting = false;
  private periodicSweepRunning = false;
  private lastFullSweepAt = 0;
  private activeSweeps = 0;
  private stopping = false;
  private readonly runningScopes = new Map<string, number>();
  private readonly queuedScopes = new Set<string>();

  onModuleInit() {
    this.timer = setInterval(() => void this.periodicSweep(), SWEEP_INTERVAL_MS);
    this.timer.unref();
    void this.connectListener();
    void this.sweep();
  }

  async onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    if (this.listenerReconnectTimer) clearTimeout(this.listenerReconnectTimer);
    await this.listenerClose?.();
  }

  private async connectListener() {
    if (this.listenerConnecting || this.stopping) return;
    this.listenerConnecting = true;
    try {
      const close = await listenForPushDispatchSignals(
        (signal) => this.enqueueScope(signal),
        (error) => {
          this.logger.warn(
            `Push dispatch database listener disconnected: ${error.message}`,
          );
          const close = this.listenerClose;
          this.listenerClose = undefined;
          if (close) {
            void close().catch((closeError: unknown) => {
              this.logger.warn(
                "Could not close the disconnected push listener.",
                closeError instanceof Error
                  ? closeError.stack
                  : String(closeError),
              );
            });
          }
          this.scheduleListenerReconnect();
        },
      );
      if (this.stopping) {
        await close();
      } else {
        this.listenerClose = close;
      }
    } catch (error) {
      this.logger.warn(
        "Could not start the push dispatch database listener; periodic dispatch remains active.",
        error instanceof Error ? error.stack : String(error),
      );
      this.scheduleListenerReconnect();
    } finally {
      this.listenerConnecting = false;
    }
  }

  private scheduleListenerReconnect() {
    if (this.listenerReconnectTimer || this.stopping) return;
    this.listenerReconnectTimer = setTimeout(() => {
      this.listenerReconnectTimer = undefined;
      void this.connectListener();
    }, SWEEP_INTERVAL_MS);
    this.listenerReconnectTimer.unref();
  }

  private enqueueScope(signal: PushDispatchSignal) {
    const scope =
      signal.scope === "platform" ? "platform" : `tenant:${signal.tenantId}`;
    this.queuedScopes.add(scope);
    void this.drainScope(scope);
  }

  private drainScope(scope: string) {
    const runningCount = this.runningScopes.get(scope) ?? 0;
    if (
      this.activeSweeps >= MAX_PARALLEL_SWEEPS ||
      runningCount >= MAX_PARALLEL_SCOPE_SWEEPS ||
      !this.queuedScopes.delete(scope)
    ) {
      return;
    }
    this.activeSweeps += 1;
    this.runningScopes.set(scope, runningCount + 1);
    void this.sweepScope(scope)
      .then((claimedCount) => {
        if (claimedCount === BATCH_PER_SCOPE) {
          this.queuedScopes.add(scope);
        }
      })
      .catch((error: unknown) => {
        this.logger.error(
          scope === "platform"
            ? "Push notification sweep failed for platform admins."
            : `Push notification sweep failed for tenant ${scope.slice("tenant:".length)}.`,
          error instanceof Error ? error.stack : String(error),
        );
      })
      .finally(() => {
        this.activeSweeps -= 1;
        const remainingCount = (this.runningScopes.get(scope) ?? 1) - 1;
        if (remainingCount === 0) {
          this.runningScopes.delete(scope);
        } else {
          this.runningScopes.set(scope, remainingCount);
        }
        if (this.queuedScopes.has(scope)) this.drainScope(scope);
        for (const queuedScope of this.queuedScopes) {
          if (this.activeSweeps >= MAX_PARALLEL_SWEEPS) break;
          this.drainScope(queuedScope);
        }
      });
  }

  private sweepScope(scope: string) {
    return scope === "platform"
      ? this.sweepPlatformNotifications()
      : this.sweepTenant(scope.slice("tenant:".length));
  }

  private periodicSweep() {
    const interval = this.listenerClose ? LISTENER_SWEEP_INTERVAL_MS : SWEEP_INTERVAL_MS;
    if (Date.now() - this.lastFullSweepAt < interval - 1_000) return;
    return this.sweep();
  }

  private async sweep() {
    if (this.periodicSweepRunning) return;
    this.periodicSweepRunning = true;
    this.lastFullSweepAt = Date.now();
    try {
      const tenants = await prisma.platformTenant.findMany({
        where: { lifecycleStatus: "ACTIVE" },
        select: { tenantId: true },
      });
      for (const { tenantId } of tenants) {
        this.enqueueScope({ scope: "tenant", tenantId });
      }
      this.enqueueScope({ scope: "platform" });
    } catch (error) {
      this.logger.error(
        "Push notification sweep failed.",
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.periodicSweepRunning = false;
    }
  }

  private async sweepTenant(tenantId: string): Promise<number> {
    const claimed = await withTenantTransaction(tenantId, async (tx) => {
      const staleBefore = new Date(Date.now() - STALE_SENDING_MS);
      await tx.commsInAppNotification.updateMany({
        where: {
          tenantId,
          pushStatus: "SENDING",
          pushAttemptedAt: { lt: staleBefore },
        },
        data: { pushStatus: "QUEUED", pushError: null },
      });

      const rows = await tx.$queryRaw<
        Omit<ClaimedNotification, "product" | "platformNotification">[]
      >`
        SELECT notification_id AS "notificationId",
               user_id AS "userId",
               tenant_id AS "tenantId",
               workspace_id AS "workspaceId",
               event_type AS "eventType",
               payload
          FROM comms.in_app_notification
         WHERE tenant_id = ${tenantId}::uuid
           AND push_status = 'QUEUED'
         ORDER BY created_at, notification_id
         LIMIT ${BATCH_PER_SCOPE}
         FOR UPDATE SKIP LOCKED
      `;
      if (!rows.length) return [] as ClaimedNotification[];

      const claimedAt = new Date();
      await tx.commsInAppNotification.updateMany({
        where: {
          tenantId,
          notificationId: { in: rows.map((row) => row.notificationId) },
          pushStatus: "QUEUED",
        },
        data: { pushStatus: "SENDING", pushAttemptedAt: claimedAt, pushError: null },
      });
      return rows.map((row) => ({
        ...row,
        product: row.eventType.startsWith("EQUB_") ? "EQUB" : "EDIR",
        platformNotification: false,
      }));
    });

    await this.dispatch(claimed, async (outcomes) =>
      withTenantTransaction(tenantId, async (tx) => {
        for (const [notificationId, outcome] of outcomes) {
          await tx.commsInAppNotification.updateMany({
            where: { tenantId, notificationId, pushStatus: "SENDING" },
            data: {
              pushStatus: outcome.status,
              pushError: outcome.error ?? null,
            },
          });
        }
      }),
    );
    return claimed.length;
  }

  private async sweepPlatformNotifications(): Promise<number> {
    const claimed = await prisma.$transaction(async (tx) => {
      const staleBefore = new Date(Date.now() - STALE_SENDING_MS);
      await tx.platformAdminNotification.updateMany({
        where: {
          pushStatus: "SENDING",
          pushAttemptedAt: { lt: staleBefore },
        },
        data: { pushStatus: "QUEUED", pushError: null },
      });

      const rows = await tx.$queryRaw<
        Omit<ClaimedNotification, "platformNotification">[]
      >`
        SELECT notification_id AS "notificationId",
               user_id AS "userId",
               tenant_id AS "tenantId",
               workspace_id AS "workspaceId",
               event_type AS "eventType",
               payload,
               product
          FROM platform.admin_notification
         WHERE push_status = 'QUEUED'
         ORDER BY created_at, notification_id
         LIMIT ${BATCH_PER_SCOPE}
         FOR UPDATE SKIP LOCKED
      `;
      if (!rows.length) return [] as ClaimedNotification[];

      const claimedAt = new Date();
      await tx.platformAdminNotification.updateMany({
        where: {
          notificationId: { in: rows.map((row) => row.notificationId) },
          pushStatus: "QUEUED",
        },
        data: { pushStatus: "SENDING", pushAttemptedAt: claimedAt, pushError: null },
      });
      return rows.map((row) => ({ ...row, platformNotification: true }));
    });

    await this.dispatch(claimed, async (outcomes) =>
      prisma.$transaction(async (tx) => {
        for (const [notificationId, outcome] of outcomes) {
          await tx.platformAdminNotification.updateMany({
            where: { notificationId, pushStatus: "SENDING" },
            data: {
              pushStatus: outcome.status,
              pushError: outcome.error ?? null,
            },
          });
        }
      }),
    );
    return claimed.length;
  }

  private async dispatch(
    notifications: ClaimedNotification[],
    finalize: (outcomes: Map<string, DeliveryOutcome>) => Promise<void>,
  ) {
    if (!notifications.length) return;

    const userIds = [...new Set(notifications.map((item) => item.userId))];
    const tokens = await withPushDispatchTransaction((tx) =>
      tx.platformMobilePushToken.findMany({
        where: { userId: { in: userIds }, isActive: true },
        select: { userId: true, expoPushToken: true },
      }),
    );
    const tokensByUser = new Map<string, string[]>();
    for (const token of tokens) {
      const userTokens = tokensByUser.get(token.userId) ?? [];
      userTokens.push(token.expoPushToken);
      tokensByUser.set(token.userId, userTokens);
    }

    const deliveries: Delivery[] = notifications.flatMap((notification) =>
      (tokensByUser.get(notification.userId) ?? []).map((token) => ({
        notification,
        token,
      })),
    );
    if (!deliveries.length) {
      const skipped = new Map<string, DeliveryOutcome>();
      for (const notification of notifications) {
        skipped.set(notification.notificationId, { status: "SKIPPED" });
      }
      await finalize(skipped);
      return;
    }

    const messages = deliveries.map(({ notification, token }) =>
      createPushMessage({
        token,
        notificationId: notification.notificationId,
        eventType: notification.eventType,
        payload: notification.payload,
        tenantId: notification.tenantId,
        workspaceId: notification.workspaceId,
        product: notification.product,
        platformNotification: notification.platformNotification,
      }),
    );
    const results = await sendExpoPushMessages(messages);
    const byNotification = new Map<string, PushSendResult[]>();
    const invalidTokens = new Set<string>();
    deliveries.forEach((delivery, index) => {
      const result = results[index]!;
      const notificationResults =
        byNotification.get(delivery.notification.notificationId) ?? [];
      notificationResults.push(result);
      byNotification.set(delivery.notification.notificationId, notificationResults);
      if (
        result.status === "FAILED" &&
        result.errorCode === "DeviceNotRegistered"
      ) {
        invalidTokens.add(delivery.token);
      }
    });

    if (invalidTokens.size) {
      await withPushDispatchTransaction((tx) =>
        tx.platformMobilePushToken.updateMany({
          where: { expoPushToken: { in: [...invalidTokens] } },
          data: { isActive: false, updatedAt: new Date() },
        }),
      );
    }

    const finalOutcomes = new Map<string, DeliveryOutcome>();
    for (const notification of notifications) {
      const outcomes = byNotification.get(notification.notificationId) ?? [];
      const sent = outcomes.some((outcome) => outcome.status === "SENT");
      const failed = outcomes.find(
        (outcome): outcome is Extract<PushSendResult, { status: "FAILED" }> =>
          outcome.status === "FAILED",
      );
      finalOutcomes.set(
        notification.notificationId,
        sent
          ? {
              status: "SENT",
              ...(failed ? { error: failed.errorDetail.slice(0, 500) } : {}),
            }
          : {
              status: "FAILED",
              error: failed?.errorDetail.slice(0, 500) ?? "Push delivery failed.",
            },
      );
    }
    await finalize(finalOutcomes);
    const failedCount = [...finalOutcomes.values()].filter(
      (outcome) => outcome.status === "FAILED",
    ).length;
    if (failedCount) {
      this.logger.warn(
        `${failedCount} push notifications failed; delivery errors were recorded.`,
      );
    }
  }
}
