import { Prisma, type TenantTransaction } from "@biquedir/database";
import { equbPlanEntitlements, queueEdirSms } from "../platform/subscription-plans/entitlements.js";
import { hasTemplateValues, isGenericTemplateText, isValidTemplateText, readTemplateContent, renderTemplate, upgradeLegacyTemplate } from "../platform/notifications/notification-template.catalog.js";
export interface SmsRecipient {
  userId: string;
  /** Normalized E.164 phone. Callers pass only recipients that have one. */
  phone: string;
  /** e.g. "EQUB_PARTICIPANT", "EQUB_OFFICER", "EDIR_MEMBER". */
  roleContext?: string;
}

type QueueSmsCommonParams = {
  tenantId: string;
  sourceEntityType: string;
  sourceEntityId: string;
  eventType: string;
  subject: string;
  message: string;
  recipients: SmsRecipient[];
  createdByUserId?: string | null;
  extraPayload?: Record<string, unknown>;
  templateCode?: string;
  templateVariables?: Record<string, unknown>;
};

type QueueSmsParams = QueueSmsCommonParams & (
  | { sourceDomain: "PLATFORM"; equbCycleId?: never; edirWorkspaceId?: never }
  | { sourceDomain: "EQUB"; equbCycleId: string; edirWorkspaceId?: never }
  | { sourceDomain: "EDIR"; edirWorkspaceId: string; equbCycleId?: never }
);

/** Fixed plain-text payment wording shared across payment SMS events. */
export function paymentSmsText(
  action: "recorded" | "approved" | "sent",
  amount: string | number,
  currency = "ETB",
): string {
  const label = {
    recorded: "Payment recorded.",
    approved: "Payment approved.",
    sent: "Payout sent.",
  }[action];
  return `${label} Amount: ${currency.trim()} ${new Prisma.Decimal(amount).toFixed(2)}.`;
}

/** Render an active platform-managed SMS template, falling back to the event copy. */
export async function renderSmsTemplate(
  tx: TenantTransaction,
  templateCode: string,
  fallback: string,
  values: Record<string, unknown>,
): Promise<string> {
  const template = await tx.platformNotificationTemplate.findUnique({
    where: { templateCode },
    select: { isActive: true, channels: true, variables: true, translations: true },
  });
  if (!template?.isActive || !Array.isArray(template.channels) || !template.channels.includes("SMS")) return fallback;
  const { content, variables: allowedVariables } = upgradeLegacyTemplate(
    templateCode,
    readTemplateContent(template.translations),
    Array.isArray(template.variables) ? template.variables.filter((item): item is string => typeof item === "string") : [],
  );
  const smsBody = content.smsBody;
  if (!smsBody || isGenericTemplateText(templateCode, smsBody) || !isValidTemplateText(smsBody, allowedVariables) || !hasTemplateValues(smsBody, values)) return fallback;
  return renderTemplate(smsBody, values, allowedVariables) || fallback;
}

/**
 * Queue one SMS communication event for later delivery by SmsDispatchScheduler.
 *
 * Writes the exact same three-row shape the EDIR services already use:
 *   comms.communication_event  (holds the ready `message` in content_payload)
 *   comms.recipient_snapshot   (one per recipient, address_value = phone)
 *   comms.delivery_attempt     (channel "SMS", status "QUEUED")
 *
 * Call it INSIDE the business transaction that performed the action, so the notification is
 * written atomically with the change that triggered it. PLATFORM messages bypass tenant SMS
 * allowances; EDIR and EQUB messages follow their subscription allowance rules.
 */
export async function queueSms(
  tx: TenantTransaction,
  params: QueueSmsParams,
): Promise<number> {
  const recipients = params.recipients.filter((r) => r.phone);
  const smsTemplateCode = params.templateCode ?? (params.templateVariables ? params.eventType : undefined);
  const message = smsTemplateCode
    ? await renderSmsTemplate(tx, smsTemplateCode, params.message, params.templateVariables ?? {})
    : params.message;
  if (params.sourceDomain === "EDIR" && !params.edirWorkspaceId) {
    throw new Error("EDIR SMS must include its workspace ID for subscription allowance enforcement.");
  }
  if (params.sourceDomain === "EQUB" && !params.equbCycleId) {
    throw new Error("EQUB SMS must include its cycle ID for subscription allowance enforcement.");
  }
  if (params.sourceDomain === "EQUB" && params.equbCycleId) {
    await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${params.tenantId}::uuid AND equb_cycle_id=${params.equbCycleId}::uuid FOR UPDATE`;
  }
  const event = await tx.commsCommunicationEvent.create({
    data: {
      tenantId: params.tenantId,
      sourceDomain: params.sourceDomain,
      sourceEntityType: params.sourceEntityType,
      sourceEntityId: params.sourceEntityId,
      eventType: params.eventType,
      subject: params.subject,
      contentPayload: { message, ...(params.equbCycleId ? { equbCycleId: params.equbCycleId } : {}), ...(params.edirWorkspaceId ? { edirWorkspaceId: params.edirWorkspaceId } : {}), ...(params.extraPayload ?? {}) } as Prisma.InputJsonValue,
      status: recipients.length ? "QUEUED" : "NO_RECIPIENTS",
      createdByUserId: params.createdByUserId ?? null,
    },
    select: { communicationEventId: true },
  });
  if (!recipients.length) return 0;
  const snapshots = await tx.commsRecipientSnapshot.createManyAndReturn({
    data: recipients.map((r) => ({
      tenantId: params.tenantId,
      communicationEventId: event.communicationEventId,
      userId: r.userId,
      addressValue: r.phone,
      recipientRoleContext: r.roleContext ?? null,
    })),
    select: { recipientSnapshotId: true },
  });
  if (params.sourceDomain === "EDIR" && params.edirWorkspaceId) {
    const result = await queueEdirSms(tx, params.tenantId, params.edirWorkspaceId, snapshots.map(({ recipientSnapshotId }) => recipientSnapshotId));
    return result.queued;
  }
  let sendableCount = snapshots.length;
  let skipCode = "SMS_ALLOWANCE_EXCEEDED";
  let skipDetail = "The EQUB plan's cycle SMS allowance has been used.";
  if (params.sourceDomain === "EQUB" && params.equbCycleId) {
    const plan = await equbPlanEntitlements(tx, params.tenantId, params.equbCycleId);
    const allowanceValue = plan?.includedSms;
    // Legacy assignments without an SMS allowance remain unaffected. New EQUB
    // plans require a per-cycle allowance and snapshot it when assigned.
    const baseAllowance = typeof allowanceValue === "number" && Number.isFinite(allowanceValue) ? allowanceValue : null;
    const allowance = baseAllowance === null ? null : baseAllowance + (typeof plan?.additionalSmsCapacity === "number" ? plan.additionalSmsCapacity : 0);
    if (allowance !== null) {
        const usedRows = await tx.$queryRaw<Array<{ used: number }>>`
          SELECT count(DISTINCT recipient.recipient_snapshot_id)::int AS used
          FROM comms.delivery_attempt attempt
          JOIN comms.recipient_snapshot recipient ON recipient.tenant_id=attempt.tenant_id AND recipient.recipient_snapshot_id=attempt.recipient_snapshot_id
          JOIN comms.communication_event communication ON communication.tenant_id=recipient.tenant_id AND communication.communication_event_id=recipient.communication_event_id
          WHERE attempt.tenant_id=${params.tenantId}::uuid AND attempt.channel='SMS'
            AND attempt.status NOT IN ('FAILED','CANCELLED','VOID','SKIPPED')
            AND communication.source_domain='EQUB'
            AND communication.content_payload->>'equbCycleId'=${params.equbCycleId}`;
        sendableCount = Math.max(0, Math.min(snapshots.length, allowance - (usedRows[0]?.used ?? 0)));
    }
  }
  await tx.commsDeliveryAttempt.createMany({
    data: snapshots.map(({ recipientSnapshotId }, index) => index < sendableCount ? ({
      tenantId: params.tenantId, recipientSnapshotId, channel: "SMS", status: "QUEUED",
    }) : ({
      tenantId: params.tenantId, recipientSnapshotId, channel: "SMS", status: "CANCELLED",
      errorCode: skipCode, errorDetail: skipDetail,
    })),
  });
  return sendableCount;
}
