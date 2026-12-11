import { type Prisma } from "@biquedir/database";
import { queueSms } from "../../comms/emit-sms.js";

/** Queue a platform-level SMS to active platform administrators without consuming tenant SMS allowance. */
export async function notifyPlatformAdminsBySms(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    workspaceId: string;
    cycleId: string;
    installmentId: string;
    actorUserId: string;
    organizationName: string;
    cycleName: string;
    installmentNo: number;
    amount: string;
  },
) {
  try {
    const recipients = await tx.$queryRaw<Array<{ userId: string; phone: string }>>`
      SELECT user_id AS "userId", phone
      FROM platform.platform_admin_contacts()
      WHERE user_id <> ${input.actorUserId}::uuid
    `;
    if (!recipients.length) return 0;
    const templateVariables = {
      organizationName: input.organizationName,
      cycleName: input.cycleName,
      installmentNo: input.installmentNo,
      amount: input.amount,
      currency: "ETB",
    };
    return await queueSms(tx, {
      tenantId: input.tenantId,
      sourceDomain: "PLATFORM",
      sourceEntityType: "EQUB_SUBSCRIPTION_INSTALLMENT",
      sourceEntityId: input.installmentId,
      eventType: "PLATFORM_EQUB_INSTALLMENT_SUBMITTED",
      subject: "EQUB round payment awaiting approval",
      message: `${input.organizationName}: round ${input.installmentNo} payment for ${input.cycleName} is awaiting approval. Amount: ETB ${input.amount}.`,
      recipients,
      createdByUserId: input.actorUserId,
      extraPayload: { workspaceId: input.workspaceId, cycleId: input.cycleId, installmentNo: input.installmentNo },
      templateVariables,
    });
  } catch (error) {
    console.error("Could not queue platform EQUB installment SMS", error);
    return 0;
  }
}
