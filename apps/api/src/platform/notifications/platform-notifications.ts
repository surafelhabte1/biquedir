import { prisma, type Prisma } from "@biquedir/database";
import { hasTemplateValues, isValidTemplateText, readTemplateContent, renderTemplate } from "./notification-template.catalog.js";

/** Event types shown to platform administrators. */
export type PlatformEventType =
  | "PLATFORM_REGISTRATION_SUBMITTED"
  | "PLATFORM_REGISTRATION_REVIEWED"
  | "PLATFORM_REGISTRATION_DELETED"
  | "PLATFORM_CYCLE_REQUESTED"
  | "PLATFORM_CYCLE_REQUEST_REVIEWED"
  | "PLATFORM_SUBSCRIPTION_EXPIRING"
  | "PLATFORM_SUBSCRIPTION_EXPIRED"
  | "PLATFORM_WORKSPACE_SUSPENDED"
  | "PLATFORM_SMS_ALLOWANCE_USED_UP"
  | "PLATFORM_MEMBER_LIMIT_NEAR"
  | "PLATFORM_PLAN_ASSIGNED"
  | "PLATFORM_SUBSCRIPTION_PLAN_REQUESTED"
  | "PLATFORM_CAPACITY_ADDON_REQUESTED"
  | "PLATFORM_SUBSCRIPTION_RENEWED"
  | "PLATFORM_EQUB_INSTALLMENT_SUBMITTED"
  | "PLATFORM_WORKSPACE_STATUS_CHANGED"
  | "PLATFORM_WORKSPACE_DELETED";

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * Sends a notification to every active platform administrator (optionally not the
 * admin who did the action). With a dedupeKey, each admin receives it at most once,
 * so daily checks and repeated triggers never repeat a notification.
 *
 * Failures are logged and swallowed: a notification must never block the action.
 */
export async function notifyPlatformAdmins(
  input: {
    eventType: PlatformEventType;
    payload: Record<string, unknown>;
    product?: "EDIR" | "EQUB" | null;
    tenantId?: string | null;
    workspaceId?: string | null;
    dedupeKey?: string | null;
    exceptUserId?: string | null;
  },
  db: Db = prisma,
) {
  try {
    // Use the API event time for relative notification labels so the timestamp
    // matches the request/action clock rather than a potentially skewed DB clock.
    const createdAt = new Date();
    let payload = input.payload;
    const template = await db.platformNotificationTemplate.findUnique({
      where: { templateCode: input.eventType },
      select: { isActive: true, channels: true, variables: true, translations: true },
    });
    if (template?.isActive && Array.isArray(template.channels) && template.channels.includes("IN_APP")) {
      const variables = Array.isArray(template.variables)
        ? template.variables.filter((item): item is string => typeof item === "string")
        : [];
      const content = readTemplateContent(template.translations);
      if (content.inAppTitle && content.inAppBody
        && isValidTemplateText(content.inAppTitle, variables)
        && isValidTemplateText(content.inAppBody, variables)
        && hasTemplateValues(content.inAppTitle, input.payload)
        && hasTemplateValues(content.inAppBody, input.payload)) {
        payload = { ...input.payload, _templateText: {
          title: renderTemplate(content.inAppTitle, input.payload, variables),
          body: renderTemplate(content.inAppBody, input.payload, variables),
        } };
      }
    }
    return await db.$executeRaw`
      INSERT INTO platform.admin_notification (user_id, event_type, product, tenant_id, workspace_id, payload, dedupe_key, created_at)
      SELECT admin_id, ${input.eventType}, ${input.product ?? null}, ${input.tenantId ?? null}::uuid, ${input.workspaceId ?? null}::uuid,
             ${JSON.stringify(payload)}::jsonb, ${input.dedupeKey ?? null}, ${createdAt}
        FROM platform.platform_admin_user_ids() AS admin_id
       WHERE ${input.exceptUserId ?? null}::uuid IS NULL OR admin_id <> ${input.exceptUserId ?? null}::uuid
      ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`;
  } catch (error) {
    console.error("Could not create platform notification", input.eventType, error);
    return 0;
  }
}
