import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { prisma, withTenantTransaction } from "@biquedir/database";
import { queueSms } from "../../comms/emit-sms.js";

const SWEEP_INTERVAL_MS = 60_000;

@Injectable()
export class EqubContributionReminderScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EqubContributionReminderScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  onModuleInit() {
    this.timer = setInterval(() => void this.queueDueReminders(), SWEEP_INTERVAL_MS);
    this.timer.unref();
    void this.queueDueReminders();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async queueDueReminders() {
    if (this.running) return;
    this.running = true;
    try {
      const tenants = await prisma.platformTenant.findMany({
        where: { tenantType: "EQUB", lifecycleStatus: "ACTIVE" },
        select: { tenantId: true },
      });
      const now = new Date();
      const ethiopianDate = new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

      for (const { tenantId } of tenants) {
        try {
          const cycles = await withTenantTransaction(tenantId, tx => tx.equbCycle.findMany({
            where: { lifecycleStatus: "ACTIVE", equbWorkspaceRef: { is: { status: "ACTIVE" } } },
            select: { equbCycleId: true, equbWorkspaceId: true, name: true },
          }));
          for (const cycle of cycles) {
            const queued = await withTenantTransaction(tenantId, async tx => {
              // Serialize scheduler instances for this cycle; the outbox event itself
              // is the durable once-per-obligation reminder marker.
              const locked = await tx.$queryRaw<Array<{ equbCycleId: string }>>`
                SELECT equb_cycle_id AS "equbCycleId" FROM equb.cycle
                WHERE tenant_id = ${tenantId}::uuid AND equb_cycle_id = ${cycle.equbCycleId}::uuid
                  AND lifecycle_status = 'ACTIVE' FOR UPDATE`;
              if (!locked.length) return 0;
              const due = await tx.$queryRaw<Array<{
                obligationId: string; roundNo: number; cycleName: string; dueDate: string; amount: string; currency: string;
                userId: string; phone: string;
              }>>`
                SELECT si.equb_obligation_id AS "obligationId", si.due_session_no AS "roundNo",
                  c.name AS "cycleName", si.due_date::text AS "dueDate",
                  GREATEST(si.amount - COALESCE(paid.amount, 0), 0)::numeric(19,2)::text AS amount,
                  trim(si.currency) AS currency, holder.user_id AS "userId", u.phone AS phone
                FROM equb.contribution_schedule_item si
                JOIN equb.cycle c ON c.tenant_id = si.tenant_id AND c.equb_cycle_id = si.equb_cycle_id
                  AND c.lifecycle_status = 'ACTIVE'
                JOIN equb.cycle_participation cp ON cp.tenant_id = si.tenant_id
                  AND cp.cycle_participation_id = si.cycle_participation_id AND cp.current_status = 'ACTIVE'
                CROSS JOIN LATERAL (
                  SELECT cp.user_id WHERE cp.user_id IS NOT NULL
                  UNION
                  SELECT sh.user_id FROM equb.position_share_holder sh
                  WHERE sh.tenant_id = si.tenant_id AND sh.equb_cycle_id = si.equb_cycle_id
                    AND sh.primary_participation_id = cp.cycle_participation_id
                    AND sh.current_status = 'ACTIVE' AND sh.user_id IS NOT NULL
                ) holder
                JOIN platform.user_account u ON u.user_id = holder.user_id
                  AND u.account_status = 'ACTIVE' AND u.phone IS NOT NULL
                LEFT JOIN LATERAL (
                  SELECT sum(a.allocated_amount) AS amount
                  FROM finance.payment_allocation a
                  JOIN finance.payment p ON p.tenant_id = a.tenant_id AND p.payment_id = a.payment_id
                  WHERE a.tenant_id = si.tenant_id AND a.obligation_identity_id = si.obligation_identity_id
                    AND p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
                ) paid ON true
                WHERE si.tenant_id = ${tenantId}::uuid AND si.equb_cycle_id = ${cycle.equbCycleId}::uuid
                  AND si.due_date = ${ethiopianDate}::date - 2 AND si.status NOT IN ('CANCELLED','VOID')
                  AND si.amount > COALESCE(paid.amount, 0)
                  AND NOT EXISTS (
                    SELECT 1 FROM equb.saving_payment_request request
                    WHERE request.tenant_id = si.tenant_id AND request.equb_cycle_id = si.equb_cycle_id
                      AND request.cycle_participation_id = cp.cycle_participation_id
                      AND request.status = 'PENDING'
                      AND request.allocations_json @> jsonb_build_array(jsonb_build_object('obligationId', si.equb_obligation_id::text))
                  )`;
              let count = 0;
              for (const item of due) {
                const exists = await tx.commsCommunicationEvent.findFirst({
                  where: {
                    tenantId, sourceDomain: "EQUB", sourceEntityType: "EQUB_CONTRIBUTION_OBLIGATION",
                    sourceEntityId: item.obligationId, eventType: "EQUB_CONTRIBUTION_DUE_REMINDER",
                  },
                  select: { communicationEventId: true },
                });
                if (exists) continue;
                count += await queueSms(tx, {
                  tenantId,
                  sourceDomain: "EQUB",
                  equbCycleId: cycle.equbCycleId,
                  sourceEntityType: "EQUB_CONTRIBUTION_OBLIGATION",
                  sourceEntityId: item.obligationId,
                  eventType: "EQUB_CONTRIBUTION_DUE_REMINDER",
                  subject: `EQUB contribution due: ${item.cycleName}`,
                  message: `Reminder: your ${item.cycleName} Round ${item.roundNo} contribution due ${item.dueDate} is still unpaid. Amount: ${item.currency} ${item.amount}.`,
                  recipients: [{ userId: item.userId, phone: item.phone, roleContext: "EQUB_PARTICIPANT" }],
                  templateVariables: { cycleName: item.cycleName, roundNo: item.roundNo, amount: item.amount, currency: item.currency, dueDate: item.dueDate },
                  extraPayload: { cycleId: cycle.equbCycleId, roundNo: item.roundNo, amount: item.amount, currency: item.currency, dueDate: item.dueDate, reminderDate: ethiopianDate },
                });
              }
              return count;
            });
            if (queued) this.logger.log(`Queued ${queued} EQUB contribution reminder SMS event(s) for ${cycle.name}.`);
          }
        } catch (error) {
          this.logger.error(`Could not queue EQUB payment reminders for tenant ${tenantId}.`, error instanceof Error ? error.stack : String(error));
        }
      }
    } catch (error) {
      this.logger.error("EQUB contribution reminder sweep failed.", error instanceof Error ? error.stack : String(error));
    } finally {
      this.running = false;
    }
  }
}
