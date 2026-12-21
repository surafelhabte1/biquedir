type JsonObject = Record<string, unknown>;

export type PushMessage = {
  to: string;
  sound: "default";
  title: string;
  body: string;
  priority: "high";
  channelId: "default";
  data: {
    notificationId: string;
    eventType: string;
    tenantId?: string;
    workspaceId?: string;
    product?: string;
    platformNotification?: true;
  };
};

export type PushSendResult =
  | { status: "SENT"; providerReference?: string }
  | { status: "FAILED"; errorCode?: string; errorDetail: string };

const EVENT_TITLES: Record<string, string> = {
  EDIR_TIRUMBA_REPORTED: "Tirumba notice",
  EDIR_CONTRIBUTION_DUE_REMINDER: "Contribution due today",
  EDIR_MEETING_SCHEDULED: "Meeting scheduled",
  EDIR_PAYMENT_REQUEST_SUBMITTED: "Payment to review",
  EDIR_PAYMENT_REQUEST_APPROVED: "Payment approved",
  EDIR_PAYMENT_REQUEST_REJECTED: "Payment not approved",
  EDIR_PAYMENT_RECORDED: "Payment recorded",
  EDIR_PENALTY_FEE_ASSIGNED: "Penalty fee assigned",
  EDIR_PENALTY_FEE_REMOVED: "Penalty fee removed",
  EDIR_FAMILY_REQUEST_SUBMITTED: "Family request to review",
  EDIR_FAMILY_REQUEST_APPROVED: "Family request approved",
  EDIR_FAMILY_REQUEST_REJECTED: "Family request not approved",
  EDIR_DEATH_REPORTED_BY_MEMBER: "Death reported",
  EDIR_DEATH_REPORT_CONFIRMED: "Death report confirmed",
  EDIR_DEATH_REPORT_REJECTED: "Death report not accepted",
  EDIR_SUPPORT_APPROVED: "Support approved",
  EDIR_SUPPORT_REJECTED: "Support not approved",
  EDIR_SUPPORT_DELIVERED: "Support delivered",
  EDIR_ACTIVITY_ASSIGNED: "Activity assigned",
  EDIR_PLAN_UPDATED: "EDIR plan updated",
  EDIR_SUBSCRIPTION_PLAN_REJECTED: "Subscription request not approved",
  EDIR_CAPACITY_ADDON_APPROVED: "Capacity add-on approved",
  EDIR_CAPACITY_ADDON_REJECTED: "Capacity add-on not approved",
  EQUB_PAYMENT_REQUEST_SUBMITTED: "Payment to review",
  EQUB_PAYMENT_REQUEST_APPROVED: "Payment approved",
  EQUB_PAYMENT_REQUEST_REJECTED: "Payment not approved",
  EQUB_PAYMENT_RECORDED: "Payment recorded",
  EQUB_SUBSCRIPTION_INSTALLMENT_APPROVED: "Round payment approved",
  EQUB_SUBSCRIPTION_INSTALLMENT_REJECTED: "Round payment not approved",
  EQUB_ROUND_OPENED: "A new round is open",
  EQUB_PENALTY_ADDED: "New penalty",
  EQUB_PENALTY_WAIVED: "Penalty waived",
  EQUB_ROUND_MISSED: "Round marked missed",
  EQUB_YOU_WON: "You won the round",
  EQUB_WINNER_ANNOUNCED: "Round winner announced",
  EQUB_SIGNATURE_NEEDED: "Your signature is needed",
  EQUB_PAYOUT_PAID: "Payout paid",
  EQUB_TURN_SOLD: "Turn sold",
  EQUB_TURN_BOUGHT: "Turn bought",
  EQUB_SUBSCRIPTION_PLAN_UPDATED: "Subscription plan approved",
  EQUB_SUBSCRIPTION_PLAN_REJECTED: "Subscription request not approved",
  EQUB_CAPACITY_ADDON_APPROVED: "Capacity add-on approved",
  EQUB_CAPACITY_ADDON_REJECTED: "Capacity add-on not approved",
  EQUB_CYCLE_REQUEST_APPROVED: "New cycle approved",
  EQUB_CYCLE_REQUEST_REJECTED: "New cycle not approved",
  EQUB_NEXT_CYCLE_MEMBER_ADDED: "Added to next EQUB registration",
  EQUB_NEXT_CYCLE_MEMBER_REMOVED: "Next EQUB registration updated",
  SUPPORT_ACCESS_REQUESTED: "Platform support asks for access",
  SUPPORT_ACCESS_ENDED: "Platform support access ended",
  EDIR_PROFILE_PHOTO_REQUESTED: "New profile photo to approve",
  EDIR_PROFILE_PHOTO_APPROVED: "Profile photo approved",
  EDIR_PROFILE_PHOTO_REJECTED: "Profile photo not approved",
  EQUB_PROFILE_PHOTO_REQUESTED: "New profile photo to approve",
  EQUB_PROFILE_PHOTO_APPROVED: "Profile photo approved",
  EQUB_PROFILE_PHOTO_REJECTED: "Profile photo not approved",
  PLATFORM_REGISTRATION_SUBMITTED: "Organization registration submitted",
  PLATFORM_REGISTRATION_REVIEWED: "Organization registration reviewed",
  PLATFORM_REGISTRATION_DELETED: "Organization registration deleted",
  PLATFORM_CYCLE_REQUESTED: "New cycle requested",
  PLATFORM_CYCLE_REQUEST_REVIEWED: "Cycle request reviewed",
  PLATFORM_SUBSCRIPTION_EXPIRING: "Subscription expiring",
  PLATFORM_SUBSCRIPTION_EXPIRED: "Subscription expired",
  PLATFORM_WORKSPACE_SUSPENDED: "Workspace suspended",
  PLATFORM_SMS_ALLOWANCE_USED_UP: "SMS allowance used up",
  PLATFORM_MEMBER_LIMIT_NEAR: "Member limit nearly reached",
  PLATFORM_PLAN_ASSIGNED: "Plan assigned",
  PLATFORM_SUBSCRIPTION_PLAN_REQUESTED: "Subscription plan requested",
  PLATFORM_CAPACITY_ADDON_REQUESTED: "Capacity add-on requested",
  PLATFORM_SUBSCRIPTION_RENEWED: "Subscription renewed",
  PLATFORM_EQUB_INSTALLMENT_SUBMITTED: "EQUB installment submitted",
  PLATFORM_WORKSPACE_STATUS_CHANGED: "Workspace status changed",
  PLATFORM_WORKSPACE_DELETED: "Workspace deleted",
  PLATFORM_SUPPORT_ACCESS_APPROVED: "Support access approved",
  PLATFORM_SUPPORT_ACCESS_REJECTED: "Support access rejected",
  PLATFORM_SUPPORT_ACCESS_ENDED: "Support access ended",
};

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function titleFromEvent(eventType: string): string {
  const knownTitle = EVENT_TITLES[eventType];
  if (knownTitle) return knownTitle;
  return eventType
    .replace(/^(EDIR|EQUB|PLATFORM)_/, "")
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function createPushMessage(input: {
  token: string;
  notificationId: string;
  eventType: string;
  payload: unknown;
  tenantId?: string | null;
  workspaceId?: string | null;
  product?: string | null;
  platformNotification?: boolean;
}): PushMessage {
  const payload = isObject(input.payload) ? input.payload : {};
  const templateText = isObject(payload._templateText) ? payload._templateText : {};
  const title = stringValue(templateText.title) ?? titleFromEvent(input.eventType);
  const body =
    stringValue(templateText.body) ?? "Open BIQUEDIR to view this update.";

  return {
    to: input.token,
    sound: "default",
    title: title.slice(0, 100),
    body: body.slice(0, 240),
    priority: "high",
    channelId: "default",
    data: {
      notificationId: input.notificationId,
      eventType: input.eventType,
      ...(input.tenantId ? { tenantId: input.tenantId } : {}),
      ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
      ...(input.product ? { product: input.product } : {}),
      ...(input.platformNotification ? { platformNotification: true as const } : {}),
    },
  };
}

type ExpoTicket = {
  status: "ok" | "error";
  id?: string;
  message?: string;
  details?: { error?: string };
};

function parseTickets(value: unknown, expected: number): ExpoTicket[] {
  if (!isObject(value) || !Array.isArray(value.data) || value.data.length !== expected) {
    throw new Error("Expo Push Service returned an invalid ticket response.");
  }
  return value.data.map((item) => {
    if (!isObject(item) || (item.status !== "ok" && item.status !== "error")) {
      throw new Error("Expo Push Service returned an invalid ticket.");
    }
    return {
      status: item.status,
      ...(typeof item.id === "string" ? { id: item.id } : {}),
      ...(typeof item.message === "string" ? { message: item.message } : {}),
      ...(isObject(item.details) && typeof item.details.error === "string"
        ? { details: { error: item.details.error } }
        : {}),
    };
  });
}

async function sendBatch(messages: PushMessage[]): Promise<ExpoTicket[]> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.EXPO_ACCESS_TOKEN) {
    headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
  }
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers,
    body: JSON.stringify(messages),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Expo Push Service returned HTTP ${response.status}.`);
  }
  return parseTickets(await response.json(), messages.length);
}

/** Sends in Expo's supported batch size and keeps results aligned with input messages. */
export async function sendExpoPushMessages(
  messages: PushMessage[],
): Promise<PushSendResult[]> {
  const batches: PushMessage[][] = [];
  for (let index = 0; index < messages.length; index += 100) {
    batches.push(messages.slice(index, index + 100));
  }

  const batchResults = await Promise.all(
    batches.map(async (batch) => {
      try {
        return (await sendBatch(batch)).map((ticket): PushSendResult =>
          ticket.status === "ok"
            ? {
                status: "SENT",
                ...(ticket.id ? { providerReference: ticket.id } : {}),
              }
            : {
                status: "FAILED",
                ...(ticket.details?.error
                  ? { errorCode: ticket.details.error }
                  : {}),
                errorDetail:
                  ticket.message ?? "Expo Push Service rejected the notification.",
              },
        );
      } catch (error) {
        const detail = (error instanceof Error ? error.message : String(error)).slice(
          0,
          500,
        );
        return batch.map(
          (): PushSendResult => ({ status: "FAILED", errorDetail: detail }),
        );
      }
    }),
  );
  return batchResults.flat();
}
