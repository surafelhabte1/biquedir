import { withPlatformUserDiscoveryTransaction, withTenantTransaction } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { queueSms, type SmsRecipient } from "../../comms/emit-sms.js";

type RecipientRow = { tenantId: string; userId: string; phone: string };

/** Queue one platform-level SMS per phone, independent of tenant SMS allowances. */
export async function queueMaintenanceSms(
  actorUserId: string,
  message: string,
  eventType: "PLATFORM_MAINTENANCE_SCHEDULED" | "PLATFORM_MAINTENANCE_STARTED",
) {
  const recipients = await withPlatformUserDiscoveryTransaction(actorUserId, (tx) => tx.$queryRaw<RecipientRow[]>`
    SELECT DISTINCT ON (platform.normalize_phone(user_account.phone))
           tenant_access.tenant_id AS "tenantId",
           user_account.user_id AS "userId",
           platform.normalize_phone(user_account.phone) AS phone
      FROM platform.tenant_access AS tenant_access
      JOIN platform.user_account AS user_account ON user_account.user_id = tenant_access.user_id
     WHERE tenant_access.access_status = 'ACTIVE'
       AND tenant_access.effective_from <= now()
       AND (tenant_access.effective_to IS NULL OR tenant_access.effective_to > now())
       AND user_account.account_status = 'ACTIVE'
       AND platform.normalize_phone(user_account.phone) IS NOT NULL
     ORDER BY platform.normalize_phone(user_account.phone), tenant_access.tenant_id
  `);

  const byTenant = new Map<string, SmsRecipient[]>();
  for (const recipient of recipients) {
    const group = byTenant.get(recipient.tenantId) ?? [];
    group.push({ userId: recipient.userId, phone: recipient.phone });
    byTenant.set(recipient.tenantId, group);
  }
  const sourceEntityId = randomUUID();
  let queued = 0;
  for (const [tenantId, tenantRecipients] of byTenant) {
    queued += await withTenantTransaction(tenantId, (tx) => queueSms(tx, {
      tenantId,
      sourceDomain: "PLATFORM",
      sourceEntityType: "PLATFORM_MAINTENANCE",
      sourceEntityId,
      eventType,
      subject: "BIQUEDIR system maintenance",
      message,
      recipients: tenantRecipients,
      createdByUserId: actorUserId,
    }));
  }
  return queued;
}
