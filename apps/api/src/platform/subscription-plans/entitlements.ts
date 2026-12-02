import { ConflictException } from "@nestjs/common";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { subscriptionPeriodEnd } from "./subscription-period.js";
import { notifyPlatformAdmins } from "../notifications/platform-notifications.js";

type Db = Prisma.TransactionClient;

function snapshotObject(value: Prisma.JsonValue): Record<string, Prisma.JsonValue> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, Prisma.JsonValue>
    : null;
}

function numeric(value: Prisma.JsonValue | undefined): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function activePlan(db: Db, scope: { tenantId: string; edirWorkspaceId: string } | { tenantId: string; equbCycleId: string }) {
  const row = "edirWorkspaceId" in scope
    ? await db.platformSubscription.findFirst({
        where: { tenantId: scope.tenantId, edirWorkspaceId: scope.edirWorkspaceId, productCode: "EDIR", status: "ACTIVE" },
        orderBy: { startedAt: "desc" }, select: { planSnapshot: true },
      })
    : await db.platformSubscription.findFirst({
        where: { tenantId: scope.tenantId, equbCycleId: scope.equbCycleId, productCode: "EQUB", status: "ACTIVE" },
        orderBy: { startedAt: "desc" }, select: { planSnapshot: true },
      });
  return row ? snapshotObject(row.planSnapshot) : null;
}

/** Enforces an assigned EDIR plan's active membership cap. No assignment keeps legacy workspaces unchanged. */
export async function assertEdirMemberCapacity(
  db: Db,
  tenantId: string,
  workspaceId: string,
  additionalActiveMembers: number,
  asOf = new Date(),
) {
  const capacity = await edirMemberCapacity(db, tenantId, workspaceId, asOf);
  if (capacity.maximum === null) return capacity;
  if (capacity.activeCount + additionalActiveMembers > capacity.maximum) {
    throw new ConflictException(`This EDIR plan allows up to ${capacity.maximum} active members. Increase the plan limit before adding more members.`);
  }
  const projected = capacity.activeCount + additionalActiveMembers;
  if (additionalActiveMembers > 0 && projected >= Math.ceil(capacity.maximum * MEMBER_LIMIT_WARNING_SHARE)) {
    // Once per EDIR per limit: an upgrade conversation before registrations get blocked.
    const workspace = await db.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId }, select: { name: true } });
    await notifyPlatformAdmins({
      eventType: "PLATFORM_MEMBER_LIMIT_NEAR", product: "EDIR", tenantId, workspaceId,
      dedupeKey: `member-limit:${workspaceId}:${capacity.maximum}`,
      payload: { organizationName: workspace?.name ?? "", activeMembers: projected, maximum: capacity.maximum },
    });
  }
  return capacity;
}

/** Platform admins are told once an EDIR reaches this share of its plan member limit. */
const MEMBER_LIMIT_WARNING_SHARE = 0.9;

export async function edirMemberCapacity(db: Db, tenantId: string, workspaceId: string, asOf = new Date()) {
  const [plan, activeCount] = await Promise.all([
    activePlan(db, { tenantId, edirWorkspaceId: workspaceId }),
    db.edirMembership.count({ where: { tenantId, edirWorkspaceId: workspaceId, currentStatus: "ACTIVE" } }),
  ]);
  const asOfDate = asOf.toISOString().slice(0, 10);
  const maxYears = numeric(plan?.maxTenureYears);
  const addYears = (value: string, years: number) => {
    const [year, month, day] = value.split("-").map(Number);
    const nextYear = year + years;
    const lastDay = new Date(Date.UTC(nextYear, month, 0)).getUTCDate();
    return `${nextYear}-${String(month).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
  };
  return {
    activeCount,
    maximum: numeric(plan?.memberLimit),
    // Maximum EDIR age sets only the earliest accepted joining date. Joining dates
    // may be in the future, so there is deliberately no upper bound.
    minimumRegistrationDate: maxYears !== null ? addYears(asOfDate, -maxYears) : null,
    maximumRegistrationDate: null,
  };
}

export function edirRegistrationDateViolation(
  capacity: { minimumRegistrationDate: string | null; maximumRegistrationDate: string | null },
  registrationDate: string,
) {
  if (capacity.minimumRegistrationDate && registrationDate < capacity.minimumRegistrationDate)
    return `Member registration date must be on or after ${capacity.minimumRegistrationDate} under this EDIR plan.`;
  if (capacity.maximumRegistrationDate && registrationDate > capacity.maximumRegistrationDate)
    return `Member registration date must be on or before ${capacity.maximumRegistrationDate} under this EDIR plan.`;
  return null;
}

/**
 * The current EDIR assignment and when its paid period ends. A renewal bought early
 * starts when the previous period ends, so `startedAt` may be in the future.
 */
export async function edirSubscriptionPeriod(db: Db, tenantId: string, workspaceId: string, now = new Date()) {
  const assignment = await db.platformSubscription.findFirst({
    where: { tenantId, edirWorkspaceId: workspaceId, productCode: "EDIR", status: "ACTIVE" },
    orderBy: { startedAt: "desc" },
    select: { subscriptionId: true, planId: true, startedAt: true, billingInterval: true, planSnapshot: true },
  });
  if (!assignment) return null;
  const expiresAt = subscriptionPeriodEnd(assignment.startedAt, assignment.billingInterval);
  const graceEndsAt = expiresAt ? new Date(expiresAt.getTime() + SUBSCRIPTION_GRACE_DAYS * 86_400_000) : null;
  return {
    assignment,
    expiresAt,
    graceEndsAt,
    /** The paid period is over: the EDIR is read-only (grace period) or lapsed. */
    expired: expiresAt !== null && now >= expiresAt,
    /** The grace period is over too: the EDIR is suspended until the plan is renewed. */
    lapsed: graceEndsAt !== null && now >= graceEndsAt,
  };
}

/** Days after expiry during which the EDIR stays readable before it is suspended. */
export const SUBSCRIPTION_GRACE_DAYS = 10;

/** Stored in the EDIR's profileJson so reactivation on renewal never undoes a manual suspension. */
export const SUBSCRIPTION_LAPSED_REASON = "SUBSCRIPTION_LAPSED";

export function isSubscriptionLapseSuspension(workspace: { status: string; profileJson: Prisma.JsonValue }) {
  return workspace.status === "SUSPENDED" && snapshotObject(workspace.profileJson)?.suspensionReason === SUBSCRIPTION_LAPSED_REASON;
}

/** Blocks changes to an EDIR whose plan period has ended. Workspaces without a plan keep legacy behaviour. */
export async function assertEdirSubscriptionCurrent(db: Db, tenantId: string, workspaceId: string, now = new Date()) {
  const period = await edirSubscriptionPeriod(db, tenantId, workspaceId, now);
  if (period?.expired) {
    const day = (value: Date) => value.toISOString().slice(0, 10);
    throw new ConflictException(`This EDIR's subscription plan expired on ${day(period.expiresAt!)}. The EDIR is read-only and will be suspended on ${day(period.graceEndsAt!)} unless the plan is renewed.`);
  }
}

/**
 * Suspends an ACTIVE EDIR once its grace period has passed. Idempotent; returns true
 * when the EDIR is (now) suspended for a lapsed subscription.
 */
export async function suspendEdirIfLapsed(db: Db, tenantId: string, workspaceId: string, now = new Date()) {
  const workspace = await db.edirWorkspace.findFirst({
    where: { tenantId, edirWorkspaceId: workspaceId },
    select: { status: true, profileJson: true },
  });
  if (!workspace) return false;
  if (isSubscriptionLapseSuspension(workspace)) return true;
  if (workspace.status !== "ACTIVE") return false;
  const period = await edirSubscriptionPeriod(db, tenantId, workspaceId, now);
  if (!period?.lapsed) return false;
  const profile = snapshotObject(workspace.profileJson) ?? {};
  const updated = await db.edirWorkspace.updateMany({
    // Only flip a still-ACTIVE row, so concurrent callers suspend it once.
    where: { tenantId, edirWorkspaceId: workspaceId, status: "ACTIVE" },
    data: { status: "SUSPENDED", profileJson: { ...profile, suspensionReason: SUBSCRIPTION_LAPSED_REASON } as Prisma.InputJsonObject },
  });
  if (updated.count === 1) {
    await db.auditAuditEvent.create({
      data: {
        tenantId,
        domain: "PLATFORM",
        resourceType: "EDIR_WORKSPACE",
        resourceId: workspaceId,
        action: "EDIR_SUSPENDED_SUBSCRIPTION_LAPSED",
        correlationId: randomUUID(),
        contextJson: {
          workspaceId,
          expiredAt: period.expiresAt!.toISOString(),
          graceEndedAt: period.graceEndsAt!.toISOString(),
          graceDays: SUBSCRIPTION_GRACE_DAYS,
        },
      },
    });
  }
  return true;
}

/** Reactivates an EDIR that was suspended only because its plan lapsed (called after renewal or a new plan). */
export async function reactivateLapsedEdir(db: Db, tenantId: string, workspaceId: string, actorUserId: string) {
  const workspace = await db.edirWorkspace.findFirst({
    where: { tenantId, edirWorkspaceId: workspaceId },
    select: { status: true, profileJson: true },
  });
  if (!workspace || !isSubscriptionLapseSuspension(workspace)) return false;
  const { suspensionReason: _reason, ...profile } = snapshotObject(workspace.profileJson) ?? {};
  await db.edirWorkspace.update({
    where: { edirWorkspaceId: workspaceId },
    data: { status: "ACTIVE", profileJson: profile as Prisma.InputJsonObject },
  });
  await db.auditAuditEvent.create({
    data: {
      tenantId,
      actorUserId,
      effectiveActorUserId: actorUserId,
      domain: "PLATFORM",
      resourceType: "EDIR_WORKSPACE",
      resourceId: workspaceId,
      action: "EDIR_REACTIVATED_SUBSCRIPTION_RENEWED",
      correlationId: randomUUID(),
      contextJson: { workspaceId },
    },
  });
  return true;
}

/** SMS sent this calendar month (Addis Ababa time) for one EDIR, counted the same way the subscription page shows it. */
export async function edirSmsUsedThisMonth(db: Db, tenantId: string, workspaceId: string, now = new Date()) {
  const rows = await db.$queryRaw<{ used: number }[]>`
    SELECT count(DISTINCT recipient.recipient_snapshot_id)::int AS used
    FROM comms.delivery_attempt attempt
    JOIN comms.recipient_snapshot recipient
      ON recipient.tenant_id = attempt.tenant_id
      AND recipient.recipient_snapshot_id = attempt.recipient_snapshot_id
    JOIN comms.communication_event communication
      ON communication.tenant_id = recipient.tenant_id
      AND communication.communication_event_id = recipient.communication_event_id
    LEFT JOIN edir.contribution_schedule schedule
      ON communication.source_entity_type = 'EDIR_CONTRIBUTION_SCHEDULE'
      AND schedule.tenant_id = communication.tenant_id
      AND schedule.schedule_id = communication.source_entity_id
    LEFT JOIN edir.meeting meeting
      ON communication.source_entity_type = 'EDIR_MEETING'
      AND meeting.tenant_id = communication.tenant_id
      AND meeting.edir_meeting_id = communication.source_entity_id
    LEFT JOIN edir.death_event death_event
      ON communication.source_entity_type = 'EDIR_DEATH_EVENT'
      AND death_event.tenant_id = communication.tenant_id
      AND death_event.death_event_id = communication.source_entity_id
    WHERE attempt.tenant_id = ${tenantId}::uuid
      AND attempt.channel = 'SMS'
      AND attempt.status NOT IN ('FAILED', 'CANCELLED', 'VOID')
      AND attempt.attempted_at >= date_trunc('month', ${now}::timestamptz AT TIME ZONE 'Africa/Addis_Ababa') AT TIME ZONE 'Africa/Addis_Ababa'
      AND communication.source_domain = 'EDIR'
      AND (
        schedule.edir_workspace_id = ${workspaceId}::uuid
        OR meeting.edir_workspace_id = ${workspaceId}::uuid
        OR death_event.edir_workspace_id = ${workspaceId}::uuid
      )`;
  return rows[0]?.used ?? 0;
}

/**
 * Creates the SMS delivery attempts for an EDIR message within the plan's monthly
 * allowance. A plan with an extra-SMS price allows overage (it is billable); a plan
 * without one stops at the allowance and the remaining recipients are recorded as
 * CANCELLED with SMS_ALLOWANCE_EXCEEDED, so they are visible but never sent or counted.
 * Nothing is sent while the plan is expired. No plan, or no allowance on the plan,
 * keeps the previous unlimited behaviour.
 */
export async function queueEdirSms(
  db: Db,
  tenantId: string,
  workspaceId: string,
  recipientSnapshotIds: string[],
  now = new Date(),
) {
  if (!recipientSnapshotIds.length) return { queued: 0, skipped: 0 };
  // Serialize SMS queuing per EDIR so two messages cannot both use the last of the allowance.
  await db.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspaceId}::uuid FOR UPDATE`;
  const period = await edirSubscriptionPeriod(db, tenantId, workspaceId, now);
  const plan = period ? snapshotObject(period.assignment.planSnapshot) : null;
  const allowance = numeric(plan?.includedSms);
  const overageAllowed = numeric(plan?.extraSmsPriceEtb) !== null;
  let sendable = recipientSnapshotIds.length;
  let skipReason = { errorCode: "SMS_ALLOWANCE_EXCEEDED", errorDetail: "The EDIR plan's monthly SMS allowance is used up." };
  if (period?.expired) {
    // Scheduled reminders can still be generated while expired; they are recorded but not sent.
    sendable = 0;
    skipReason = { errorCode: "SUBSCRIPTION_EXPIRED", errorDetail: "The EDIR subscription plan has expired." };
  } else if (allowance !== null && !overageAllowed) {
    const used = await edirSmsUsedThisMonth(db, tenantId, workspaceId, now);
    sendable = Math.max(0, Math.min(sendable, allowance - used));
  }
  const queuedIds = recipientSnapshotIds.slice(0, sendable);
  const skippedIds = recipientSnapshotIds.slice(sendable);
  await db.commsDeliveryAttempt.createMany({
    data: [
      ...queuedIds.map((recipientSnapshotId) => ({ tenantId, recipientSnapshotId, channel: "SMS", status: "QUEUED" })),
      ...skippedIds.map((recipientSnapshotId) => ({
        tenantId, recipientSnapshotId, channel: "SMS", status: "CANCELLED", ...skipReason,
      })),
    ],
  });
  if (skippedIds.length && skipReason.errorCode === "SMS_ALLOWANCE_EXCEEDED") {
    // Once per EDIR per month: tell platform admins the allowance ran out.
    const month = new Date(now.getTime() + 3 * 3_600_000).toISOString().slice(0, 7);
    const workspace = await db.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId }, select: { name: true } });
    await notifyPlatformAdmins({
      eventType: "PLATFORM_SMS_ALLOWANCE_USED_UP", product: "EDIR", tenantId, workspaceId,
      dedupeKey: `sms-allowance:${workspaceId}:${month}`,
      payload: { organizationName: workspace?.name ?? "", allowance, skipped: skippedIds.length, month },
    });
  }
  return { queued: queuedIds.length, skipped: skippedIds.length };
}

/**
 * Checks an EDIR against a plan's minimums before the plan is assigned or renewed:
 * the minimum number of active memberships and the minimum EDIR age, where the age is
 * measured from the earliest membership joining date (the same basis the maximum age uses).
 */
export async function assertEdirPlanMinimums(
  db: Db,
  tenantId: string,
  workspaceId: string,
  plan: { minMemberCount: number | null; minTenureYears: number | null },
  now = new Date(),
) {
  if (plan.minMemberCount !== null) {
    const activeCount = await db.edirMembership.count({ where: { tenantId, edirWorkspaceId: workspaceId, currentStatus: "ACTIVE" } });
    if (activeCount < plan.minMemberCount)
      throw new ConflictException(`This plan needs at least ${plan.minMemberCount} active members; this EDIR has ${activeCount}. Choose a plan for a smaller EDIR.`);
  }
  if (plan.minTenureYears !== null && plan.minTenureYears > 0) {
    const earliest = await db.edirMembership.findFirst({
      where: { tenantId, edirWorkspaceId: workspaceId, currentStatus: "ACTIVE" },
      orderBy: { joinDate: "asc" },
      select: { joinDate: true },
    });
    const today = now.toISOString().slice(0, 10);
    const [year, month, day] = today.split("-").map(Number);
    const lastDay = new Date(Date.UTC(year - plan.minTenureYears, month, 0)).getUTCDate();
    const latestQualifyingDate = `${year - plan.minTenureYears}-${String(month).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
    const earliestDate = earliest?.joinDate ? earliest.joinDate.toISOString().slice(0, 10) : null;
    if (!earliestDate || earliestDate > latestQualifyingDate)
      throw new ConflictException(`This plan is for EDIRs at least ${plan.minTenureYears} year${plan.minTenureYears === 1 ? "" : "s"} old (earliest member joined on or before ${latestQualifyingDate}). Choose a plan for a younger EDIR.`);
  }
}

/** Returns the assigned EQUB plan's immutable limits, or null for legacy cycles without a plan. */
export async function equbPlanEntitlements(db: Db, tenantId: string, cycleId: string) {
  return activePlan(db, { tenantId, equbCycleId: cycleId });
}

export function assertEqubCycleFrequency(plan: Record<string, Prisma.JsonValue> | null, frequencyCode: string) {
  const allowed = equbAllowedCycleFrequencies(plan);
  if (allowed && !allowed.includes(frequencyCode)) {
    const tier = plan?.cycleFrequency;
    const label = tier === "MONTHLY_BIWEEKLY" ? "monthly or bi-weekly" : "daily or weekly";
    throw new ConflictException(`This EQUB plan supports ${label} cycles. Choose a matching cycle frequency or change the assigned plan.`);
  }
}

/** Frequency options permitted by an EQUB plan; null means unrestricted. */
export function equbAllowedCycleFrequencies(plan: Record<string, Prisma.JsonValue> | null): string[] | null {
  const tier = plan?.cycleFrequency;
  if (tier === "MONTHLY_BIWEEKLY") return ["BIWEEKLY", "MONTHLY", "BIMONTHLY", "QUARTERLY"];
  if (tier === "DAILY_WEEKLY") return ["DAILY", "WEEKLY", "TRIWEEKLY"];
  return null;
}

export function equbPlanParticipantLimit(plan: Record<string, Prisma.JsonValue> | null) {
  return numeric(plan?.participantLimit);
}

/** Keeps cycle position capacity within its assigned participant plan limit. */
export function assertEqubPlanPositionLimit(
  plan: Record<string, Prisma.JsonValue> | null,
  maximumPositions: number | undefined,
  activePositions = 0,
  contributionAmount?: string,
) {
  if (!plan || maximumPositions === undefined) return;
  const participantLimit = equbPlanParticipantLimit(plan);
  if (participantLimit !== null && maximumPositions > participantLimit) {
    throw new ConflictException(`This EQUB plan allows up to ${participantLimit} participants. Set maximum positions to ${participantLimit} or less.`);
  }
  if (maximumPositions < activePositions) {
    throw new ConflictException(`Maximum positions cannot be lower than the ${activePositions} positions already active in this cycle.`);
  }
  const maximumPool = equbPlanPoolBounds(plan).maximum;
  if (maximumPool !== null && contributionAmount && Number(contributionAmount) > 0) {
    const poolLimitedPositions = Math.floor(maximumPool / Number(contributionAmount));
    if (maximumPositions > poolLimitedPositions) {
      throw new ConflictException(`At ETB ${Number(contributionAmount).toFixed(2)} per round, this plan's maximum pool allows up to ${poolLimitedPositions} positions.`);
    }
  }
}

export function equbPlanMinimumParticipants(plan: Record<string, Prisma.JsonValue> | null) {
  return numeric(plan?.minMemberCount);
}

export function equbPlanPoolBounds(plan: Record<string, Prisma.JsonValue> | null) {
  return { minimum: numeric(plan?.minPoolEtb), maximum: numeric(plan?.maxPoolEtb) };
}

/** Enforces plan pool limits against one round's savings and active positions. */
export function assertEqubCyclePoolAmount(
  plan: Record<string, Prisma.JsonValue> | null,
  contributionAmount: string,
  activePositions: number,
  maximumPositions?: number,
) {
  if (!plan) return;
  const bounds = equbPlanPoolBounds(plan);
  const amount = new Prisma.Decimal(contributionAmount);
  const plannedPositions = Math.max(activePositions, maximumPositions ?? 0);
  const maximumPoolAmount = amount.mul(plannedPositions);
  if (plannedPositions > 0 && bounds.maximum !== null && maximumPoolAmount.greaterThan(bounds.maximum)) {
    throw new ConflictException(`The cycle pot cannot exceed ETB ${bounds.maximum.toFixed(2)} for this EQUB plan.`);
  }
}
