import { Prisma, type TenantTransaction } from "@biquedir/database";
import { hasTemplateValues, isValidTemplateText, readTemplateContent, renderTemplate } from "../platform/notifications/notification-template.catalog.js";

export async function renderSmsTemplate(
  tx: TenantTransaction,
  templateCode: string,
  fallback: string,
  values: Record<string, unknown>,
) {
  const template = await tx.platformNotificationTemplate.findUnique({ where: { templateCode } });
  if (!template?.isActive || !Array.isArray(template.channels) || !template.channels.includes("SMS")) return fallback;
  const body = readTemplateContent(template.translations).smsBody;
  if (!body) return fallback;
  const variables = Array.isArray(template.variables) ? template.variables.filter((item): item is string => typeof item === "string") : [];
  if (!isValidTemplateText(body, variables) || !hasTemplateValues(body, values)) return fallback;
  return renderTemplate(body, values, variables);
}

export interface SmsRecipient {
  userId: string;
  /** Normalized E.164 phone. Callers pass only recipients that have one. */
  phone: string;
  /** e.g. "EQUB_PARTICIPANT", "EQUB_OFFICER", "EDIR_MEMBER". */
  roleContext?: string;
}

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

/**
 * Queue one SMS communication event for later delivery by SmsDispatchScheduler.
 *
 * Writes the exact same three-row shape the EDIR services already use:
 *   comms.communication_event  (holds the ready `message` in content_payload)
 *   comms.recipient_snapshot   (one per recipient, address_value = phone)
 *   comms.delivery_attempt     (channel "SMS", status "QUEUED")
 *
 * Call it INSIDE the business transaction that performed the action, so the notification is
 * written atomically with the change that triggered it. Returns the number of recipients queued.
 */
export async function queueSms(
  tx: TenantTransaction,
  params: {
    tenantId: string;
    sourceDomain: "EQUB" | "EDIR";
    sourceEntityType: string;
    sourceEntityId: string;
    eventType: string;
    subject: string;
    message: string;
    recipients: SmsRecipient[];
    createdByUserId?: string | null;
    extraPayload?: Record<string, unknown>;
    templateVariables?: Record<string, unknown>;
    templateCode?: string;
  },
): Promise<number> {
  const recipients = params.recipients.filter((r) => r.phone);
  const message = await renderSmsTemplate(tx, params.templateCode ?? params.eventType, params.message, params.templateVariables ?? params.extraPayload ?? {});
  const event = await tx.commsCommunicationEvent.create({
    data: {
      tenantId: params.tenantId,
      sourceDomain: params.sourceDomain,
      sourceEntityType: params.sourceEntityType,
      sourceEntityId: params.sourceEntityId,
      eventType: params.eventType,
      subject: params.subject,
      contentPayload: { message, ...(params.extraPayload ?? {}) } as Prisma.InputJsonValue,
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
  await tx.commsDeliveryAttempt.createMany({
    data: snapshots.map(({ recipientSnapshotId }) => ({
      tenantId: params.tenantId,
      recipientSnapshotId,
      channel: "SMS",
      status: "QUEUED",
    })),
  });
  return snapshots.length;
}
