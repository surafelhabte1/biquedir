import { Prisma, type TenantTransaction } from "@biquedir/database";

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
  },
): Promise<number> {
  const recipients = params.recipients.filter((r) => r.phone);
  const event = await tx.commsCommunicationEvent.create({
    data: {
      tenantId: params.tenantId,
      sourceDomain: params.sourceDomain,
      sourceEntityType: params.sourceEntityType,
      sourceEntityId: params.sourceEntityId,
      eventType: params.eventType,
      subject: params.subject,
      contentPayload: { message: params.message, ...(params.extraPayload ?? {}) } as Prisma.InputJsonValue,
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
