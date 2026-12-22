import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { prisma, withTenantTransaction } from "@biquedir/database";
import { sendSms } from "./sms-sender.js";
import { smsTestBodyEnabled, smsTestRecipients } from "./sms-test-mode.js";
import { hasUnsupportedSmsMarkup } from "../platform/notifications/notification-template.catalog.js";

const SWEEP_INTERVAL_MS = 20_000;
const BATCH_PER_TENANT = 100;
// A claimed row stuck in SENDING longer than this (e.g. the process crashed mid-send) is
// returned to QUEUED on the next sweep so it is not lost.
const STALE_SENDING_MS = 5 * 60_000;

/**
 * Drains queued SMS from the comms ledger and sends them through AfroMessage.
 *
 * Business flows write comms.delivery_attempt rows at status "QUEUED" inside their own
 * transaction. This sweep is the only place that performs the external send, deliberately
 * outside any business transaction, so a slow or failing provider never holds a database
 * connection or blocks the action that queued the message.
 *
 * Per sweep, per active tenant:
 *   1. If the tenant has SMS disabled (comms.notification_preference), mark its QUEUED SMS
 *      attempts SKIPPED and move on. Absent preference = enabled (default on).
 *   2. Reclaim stale SENDING rows back to QUEUED.
 *   3. Claim a batch of QUEUED rows (flip to SENDING) and read recipient + message.
 *   4. Send each via sendSms() outside the transaction.
 *   5. Finalize each: SENT (+ providerReference) or FAILED (+ errorDetail).
 */
@Injectable()
export class SmsDispatchScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SmsDispatchScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private warnedNoKey = false;
  private announcedTestMode = false;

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
    // No provider key configured: SMS is "off" (dev/staging). Leave attempts QUEUED so they
    // send once a key is added; warn once so it is not noisy.
    if (!process.env.AFROMESSAGE_API_KEY) {
      if (!this.warnedNoKey) {
        this.logger.warn("AFROMESSAGE_API_KEY is not set — SMS dispatch is paused; events remain queued.");
        this.warnedNoKey = true;
      }
      return;
    }
    if (!this.announcedTestMode) {
      const recipients = smsTestRecipients();
      if (recipients || smsTestBodyEnabled())
        this.logger.warn(`SMS test mode: ${recipients ? `only ${recipients.size} test number(s) are texted` : "all numbers are texted"}${smsTestBodyEnabled() ? "; every SMS uses the test body" : ""}.`);
      this.announcedTestMode = true;
    }
    this.running = true;
    try {
      const tenants = await prisma.platformTenant.findMany({
        where: { lifecycleStatus: "ACTIVE" },
        select: { tenantId: true },
      });
      for (const { tenantId } of tenants) {
        try {
          await this.sweepTenant(tenantId);
        } catch (error) {
          this.logger.error(
            `SMS dispatch failed for tenant ${tenantId}.`,
            error instanceof Error ? error.stack : String(error),
          );
        }
      }
    } catch (error) {
      this.logger.error(
        "SMS dispatch sweep failed.",
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.running = false;
    }
  }

  private async sweepTenant(tenantId: string) {
    const claimed = await withTenantTransaction(tenantId, async (tx) => {
      // 1. Tenant-level SMS gate (userId null = whole-tenant default). Absent = enabled.
      const preference = await tx.commsNotificationPreference.findFirst({
        where: { tenantId, userId: null, channel: "SMS" },
        select: { enabled: true },
      });
      if (preference && !preference.enabled) {
        await tx.commsDeliveryAttempt.updateMany({
          where: {
            tenantId, channel: "SMS", status: "QUEUED",
            recipientSnapshotRef: { is: { communicationEventRef: { is: { sourceDomain: { not: "PLATFORM" } } } } },
          },
          data: { status: "SKIPPED" },
        });
      }

      // 2. Reclaim stale SENDING rows (crash recovery).
      await tx.commsDeliveryAttempt.updateMany({
        where: { tenantId, channel: "SMS", status: "SENDING", attemptedAt: { lt: new Date(Date.now() - STALE_SENDING_MS) } },
        data: { status: "QUEUED" },
      });

      // 3. Claim a batch.
      const rows = await tx.commsDeliveryAttempt.findMany({
        where: { tenantId, channel: "SMS", status: "QUEUED" },
        take: BATCH_PER_TENANT,
        select: {
          deliveryAttemptId: true,
          recipientSnapshotRef: {
            select: {
              addressValue: true,
              communicationEventRef: { select: { subject: true, contentPayload: true } },
            },
          },
        },
      });
      if (!rows.length) return [] as { id: string; to: string; message: string }[];
      await tx.commsDeliveryAttempt.updateMany({
        where: { deliveryAttemptId: { in: rows.map((r) => r.deliveryAttemptId) }, status: "QUEUED" },
        data: { status: "SENDING", attemptedAt: new Date() },
      });
      return rows.map((r) => ({
        id: r.deliveryAttemptId,
        to: r.recipientSnapshotRef.addressValue,
        message: messageText(r.recipientSnapshotRef.communicationEventRef),
      }));
    });

    if (!claimed.length) return;

    // 4. Send each OUTSIDE the transaction.
    const results = await Promise.all(
      claimed.map(async (item) => {
        if (!item.message || hasUnsupportedSmsMarkup(item.message)) {
          return { id: item.id, data: { status: "FAILED", errorDetail: item.message ? "SMS body contains unsupported template markup." : "Empty message payload." } };
        }
        try {
          const res = await sendSms({ to: item.to, message: item.message });
          if (res.notTestRecipient) {
            return { id: item.id, data: { status: "SKIPPED", errorCode: "NOT_TEST_RECIPIENT", errorDetail: "SMS test mode: this number is not in SMS_TEST_RECIPIENTS." } };
          }
          if (res.skipped) {
            // Key vanished mid-sweep — leave it to retry next time.
            return { id: item.id, data: { status: "QUEUED" } };
          }
          return {
            id: item.id,
            data: { status: "SENT", providerReference: res.providerReference ?? null, deliveredAt: new Date() },
          };
        } catch (error) {
          return {
            id: item.id,
            data: { status: "FAILED", errorDetail: (error instanceof Error ? error.message : String(error)).slice(0, 500) },
          };
        }
      }),
    );

    // 5. Finalize (sequential within one transaction — a single tx holds one connection).
    await withTenantTransaction(tenantId, async (tx) => {
      for (const r of results) {
        await tx.commsDeliveryAttempt.update({ where: { deliveryAttemptId: r.id }, data: r.data });
      }
    });

    const sent = results.filter((r) => r.data.status === "SENT").length;
    const failed = results.filter((r) => r.data.status === "FAILED").length;
    const skipped = results.filter((r) => r.data.status === "SKIPPED").length;
    if (sent || failed || skipped) {
      this.logger.log(`SMS dispatch for tenant ${tenantId}: ${sent} sent, ${failed} failed${skipped ? `, ${skipped} skipped (not a test number)` : ""}.`);
    }
  }
}

function messageText(event: { subject: string | null; contentPayload: unknown }): string {
  const payload = event.contentPayload;
  if (payload && typeof payload === "object" && "message" in payload) {
    const message = (payload as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return event.subject ?? "";
}
