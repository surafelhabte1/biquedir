import { ConflictException } from "@nestjs/common";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { addisCalendarDate } from "../../bootstrap/time.js";
import { smsPeriodLabel, smsUsesSubscriptionTerm, subscriptionPeriodEnd } from "./subscription-period.js";
import { notifyPlatformAdmins } from "../notifications/platform-notifications.js";

type Db = Prisma.TransactionClient;
export type EdirSubscriptionFeature =
  | "penaltyAndRegularFeeTracking"
  | "fullTreasury"
  | "deathPayoutTracking"
  | "budgetForecasting"
  | "monthlyCollectionReports"
  | "assemblyReports"
  | "customCommitteeReports"
  | "basicAuditHistory"
  | "immutableFinancialHistory"
  | "forensicAuditHistory"
  | "selfServiceImport"
  | "urgentFuneralBroadcasts";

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

export function edirSmsPeriodStart(now = new Date(), billingInterval = "MONTHLY", subscriptionStartedAt?: Date) {
  if (smsUsesSubscriptionTerm(billingInterval) && subscriptionStartedAt) return subscriptionStartedAt;
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Africa/Addis_Ababa", year: "numeric", month: "2-digit" }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  // Addis Ababa is UTC+3. The local month's first midnight is the prior day's 21:00 UTC.
  return new Date(Date.UTC(year, month - 1, 1) - 3 * 60 * 60 * 1000);
}

export function edirSmsPeriodKey(now = new Date(), billingInterval = "MONTHLY", subscriptionStartedAt?: Date) {
  // Term keys ("Y:" kept for existing yearly add-ons) are tied to the period's start date.
  if (smsUsesSubscriptionTerm(billingInterval) && subscriptionStartedAt) return `Y:${subscriptionStartedAt.toISOString().slice(0, 10)}`;
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Africa/Addis_Ababa", year: "numeric", month: "2-digit" }).formatToParts(now);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}`;
}

async function activePlan(db: Db, scope: { tenantId: string; edirWorkspaceId: string } | { tenantId: string; equbCycleId: string }, now = new Date()) {
  const row = "edirWorkspaceId" in scope
    ? await db.platformSubscription.findFirst({
        where: { tenantId: scope.tenantId, edirWorkspaceId: scope.edirWorkspaceId, productCode: "EDIR", status: "ACTIVE" },
        orderBy: { startedAt: "desc" }, select: { subscriptionId: true, planSnapshot: true, startedAt: true, billingInterval: true },
      })
    : await db.platformSubscription.findFirst({
        where: { tenantId: scope.tenantId, equbCycleId: scope.equbCycleId, productCode: "EQUB", status: "ACTIVE" },
        orderBy: { startedAt: "desc" }, select: { subscriptionId: true, planSnapshot: true, startedAt: true, billingInterval: true },
      });
  if (!row) return null;
  const snapshot = snapshotObject(row.planSnapshot);
  if (!snapshot) return null;
  const additions = await db.platformSubscriptionPlanRequest.findMany({
    where: {
      tenantId: scope.tenantId,
      requestType: "CAPACITY_ADDON",
      status: "APPROVED",
      ...( "edirWorkspaceId" in scope ? { edirWorkspaceId: scope.edirWorkspaceId } : { assignedSubscriptionId: row.subscriptionId }),
    },
    select: { assignedSubscriptionId: true, memberCapacityAdded: true, participantCapacityAdded: true, smsCapacityAdded: true, capacityPeriodKey: true },
  });
  const currentPeriodKey = edirSmsPeriodKey(now, row.billingInterval, row.startedAt);
  return {
    ...snapshot,
    additionalMemberCapacity: (numeric(snapshot.additionalMemberCapacity) ?? 0) + additions.reduce((total, item) => total + (item.assignedSubscriptionId === row.subscriptionId ? item.memberCapacityAdded : 0), 0),
    additionalParticipantCapacity: additions.reduce((total, item) => total + (item.assignedSubscriptionId === row.subscriptionId ? item.participantCapacityAdded : 0), 0),
    // EDIR SMS purchases cover the named calendar month, even if the EDIR
    // switches plans during that month. EQUB purchases remain tied to a cycle.
    additionalSmsCapacity: additions.reduce((total, item) => total + (
      "equbCycleId" in scope
        ? item.assignedSubscriptionId === row.subscriptionId && item.capacityPeriodKey === null ? item.smsCapacityAdded : 0
        : item.capacityPeriodKey === currentPeriodKey || (!smsUsesSubscriptionTerm(row.billingInterval) && item.capacityPeriodKey === currentPeriodKey.slice(0, 7)) ? item.smsCapacityAdded : 0
    ), 0),
  } as Record<string, Prisma.JsonValue>;
}

/** Server-side feature gate. Workspaces without an assigned plan retain legacy access. */
export async function assertEdirFeature(db: Db, tenantId: string, workspaceId: string, feature: EdirSubscriptionFeature) {
  const plan = await activePlan(db, { tenantId, edirWorkspaceId: workspaceId });
  if (!plan) return;
  const features = snapshotObject(plan.features as Prisma.JsonValue) ?? {};
  let included = typeof features[feature] === "boolean" ? features[feature] === true : undefined;
  // Keep plans created before the canonical feature keys were introduced working
  // according to their stored legacy feature settings.
  if (included === undefined) {
    const tier = typeof plan.tierName === "string" ? plan.tierName : "Basic";
    const standard = tier === "Standard" || tier === "Premium";
    const premium = tier === "Premium";
    switch (feature) {
      case "penaltyAndRegularFeeTracking": included = features.duesAndFines !== false; break;
      case "fullTreasury": included = features.financeLevel === "FULL_TREASURY" || features.financeLevel === "MULTI_ACCOUNT" || standard; break;
      case "deathPayoutTracking": included = features.deathPayoutTracking === true || tier === "Basic" || standard; break;
      case "budgetForecasting": included = premium; break;
      case "monthlyCollectionReports": included = true; break;
      case "assemblyReports": included = features.reportLevel === "GENERAL_ASSEMBLY" || features.reportLevel === "CUSTOM_COMMITTEE" || standard; break;
      case "customCommitteeReports": included = features.reportLevel === "CUSTOM_COMMITTEE" || premium; break;
      case "basicAuditHistory": included = true; break;
      case "immutableFinancialHistory": included = features.auditLevel === "IMMUTABLE_FINANCIAL" || features.auditLevel === "FORENSIC" || standard; break;
      case "forensicAuditHistory": included = features.auditLevel === "FORENSIC" || premium; break;
      case "selfServiceImport": included = features.memberImport === "SELF_SERVICE" || (!features.memberImport && !standard); break;
      case "urgentFuneralBroadcasts": included = features.smsCapability === "URGENT_FUNERAL_BROADCASTS" || premium; break;
      default: included = false;
    }
  }
  if (!included) {
    const labels: Record<EdirSubscriptionFeature, string> = {
      penaltyAndRegularFeeTracking: "Penalty and regular fee tracking",
      fullTreasury: "Full income and expense audit",
      deathPayoutTracking: "Death payout tracking",
      budgetForecasting: "Budget forecasting",
      monthlyCollectionReports: "Monthly collection reports",
      assemblyReports: "Assembly reports",
      customCommitteeReports: "Custom committee reports",
      basicAuditHistory: "Basic audit history",
      immutableFinancialHistory: "Immutable financial history",
      forensicAuditHistory: "Forensic audit history",
      selfServiceImport: "Self-service member import",
      urgentFuneralBroadcasts: "Urgent funeral broadcasts",
    };
    throw new ConflictException(`${labels[feature]} is not included in this EDIR plan. Contact platform administration to change the plan.`);
  }
}

/** Null means the plan does not impose an audit retention cutoff. */
export async function edirAuditRetentionDays(db: Db, tenantId: string, workspaceId: string) {
  const plan = await activePlan(db, { tenantId, edirWorkspaceId: workspaceId });
  const features = snapshotObject(plan?.features as Prisma.JsonValue) ?? {};
  const days = numeric(features.auditRetentionDays);
  return days !== null && days > 0 ? Math.floor(days) : null;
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
    throw new ConflictException(`This EDIR plan allows up to ${capacity.maximum} members. Increase the plan limit before adding more members.`);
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

/** Prevents assigning a plan that is already below the EDIR's current member usage (active and inactive). */
export async function assertEdirPlanCapacityFitsCurrentUsage(
  db: Db,
  tenantId: string,
  workspaceId: string,
  planMemberLimit: number | null,
) {
  if (planMemberLimit === null) return;
  const memberCount = await countedEdirMembers(db, tenantId, workspaceId);
  if (memberCount > planMemberLimit) {
    throw new ConflictException(`This EDIR already has ${memberCount} members. The selected plan allows ${planMemberLimit}; choose a plan that covers current usage.`);
  }
}

/** Platform admins are told once an EDIR reaches this share of its plan member limit. */
const MEMBER_LIMIT_WARNING_SHARE = 0.9;

/**
 * Members that use a place in the plan. Inactive members keep their place: deactivating
 * someone does not free capacity, and activating them again does not use more. Only a
 * deleted member frees their place.
 */
function countedEdirMembers(db: Db, tenantId: string, workspaceId: string) {
  return db.edirMembership.count({ where: { tenantId, edirWorkspaceId: workspaceId } });
}

export async function edirMemberCapacity(db: Db, tenantId: string, workspaceId: string, asOf = new Date()) {
  const [plan, activeCount] = await Promise.all([
    activePlan(db, { tenantId, edirWorkspaceId: workspaceId }),
    // Named activeCount for the existing contract; it counts every member that holds a place.
    countedEdirMembers(db, tenantId, workspaceId),
  ]);
  const asOfDate = addisCalendarDate(asOf);
  const maxYears = numeric(plan?.maxTenureYears);
  const addYears = (value: string, years: number) => {
    const [year, month, day] = value.split("-").map(Number);
    const nextYear = year + years;
    const lastDay = new Date(Date.UTC(nextYear, month, 0)).getUTCDate();
    return `${nextYear}-${String(month).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
  };
  return {
    activeCount,
    maximum: plan && numeric(plan.memberLimit) !== null
      ? numeric(plan.memberLimit)! + (numeric(plan.additionalMemberCapacity) ?? 0)
      : null,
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

/** SMS sent in the active EDIR allowance period: Addis calendar month, or the 3-month, 6-month or yearly subscription term. */
export async function edirSmsUsedThisPeriod(
  db: Db,
  tenantId: string,
  workspaceId: string,
  billingInterval = "MONTHLY",
  subscriptionStartedAt?: Date,
  now = new Date(),
) {
  const periodStart = edirSmsPeriodStart(now, billingInterval, subscriptionStartedAt);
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
      AND attempt.status NOT IN ('FAILED', 'CANCELLED', 'VOID', 'SKIPPED')
      AND attempt.attempted_at >= ${periodStart}::timestamptz
      AND communication.source_domain = 'EDIR'
      AND (
        communication.content_payload->>'edirWorkspaceId' = ${workspaceId}
        OR
        schedule.edir_workspace_id = ${workspaceId}::uuid
        OR meeting.edir_workspace_id = ${workspaceId}::uuid
        OR death_event.edir_workspace_id = ${workspaceId}::uuid
      )`;
  return rows[0]?.used ?? 0;
}

/**
 * Creates the SMS delivery attempts for an EDIR message within its monthly or yearly
 * allowance, including add-ons approved for the active subscription period.
 * Remaining recipients are recorded as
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
  const plan = period ? await activePlan(db, { tenantId, edirWorkspaceId: workspaceId }, now) : null;
  const baseAllowance = numeric(plan?.includedSms);
  const allowance = baseAllowance === null ? null : baseAllowance + (numeric(plan?.additionalSmsCapacity) ?? 0);
  let sendable = recipientSnapshotIds.length;
  const interval = period?.assignment.billingInterval ?? "MONTHLY";
  const subscriptionStartedAt = period?.assignment.startedAt;
  const periodKey = edirSmsPeriodKey(now, interval, subscriptionStartedAt);
  const periodLabel = smsPeriodLabel(interval);
  let skipReason = { errorCode: "SMS_ALLOWANCE_EXCEEDED", errorDetail: `The EDIR plan's SMS allowance for this ${periodLabel} is used up.` };
  if (period && plan) {
    const sources = await db.$queryRaw<Array<{ sourceEntityType: string | null }>>`
      SELECT DISTINCT communication.source_entity_type AS "sourceEntityType"
      FROM comms.recipient_snapshot recipient
      JOIN comms.communication_event communication
        ON communication.tenant_id = recipient.tenant_id
        AND communication.communication_event_id = recipient.communication_event_id
      WHERE recipient.tenant_id = ${tenantId}::uuid
        AND recipient.recipient_snapshot_id = ANY(${recipientSnapshotIds}::uuid[])
    `;
    const urgentBroadcast = sources.some((row) => row.sourceEntityType === "EDIR_DEATH_EVENT");
    const features = snapshotObject(plan.features as Prisma.JsonValue) ?? {};
    const urgentIncluded = typeof features.urgentFuneralBroadcasts === "boolean"
      ? features.urgentFuneralBroadcasts
      : features.smsCapability === "URGENT_FUNERAL_BROADCASTS" || plan.tierName === "Premium";
    if (urgentBroadcast && !urgentIncluded) {
      sendable = 0;
      skipReason = { errorCode: "FEATURE_NOT_INCLUDED", errorDetail: "Urgent funeral broadcasts are not included in this EDIR plan." };
    }
  }
  if (period?.expired) {
    // Scheduled reminders can still be generated while expired; they are recorded but not sent.
    sendable = 0;
    skipReason = { errorCode: "SUBSCRIPTION_EXPIRED", errorDetail: "The EDIR subscription plan has expired." };
  } else if (sendable > 0 && allowance !== null) {
    const used = await edirSmsUsedThisPeriod(db, tenantId, workspaceId, interval, subscriptionStartedAt, now);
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
    // Once per EDIR per allowance period: tell platform admins the allowance ran out.
    const workspace = await db.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId }, select: { name: true } });
    await notifyPlatformAdmins({
      eventType: "PLATFORM_SMS_ALLOWANCE_USED_UP", product: "EDIR", tenantId, workspaceId,
      dedupeKey: `sms-allowance:${workspaceId}:${periodKey}`,
      payload: { organizationName: workspace?.name ?? "", allowance, skipped: skippedIds.length, period: periodLabel, periodKey },
    });
  }
  return { queued: queuedIds.length, skipped: skippedIds.length };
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
  const base = numeric(plan?.participantLimit);
  return base === null ? null : base + (numeric(plan?.additionalParticipantCapacity) ?? 0);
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

export function equbPlanPoolBounds(plan: Record<string, Prisma.JsonValue> | null) {
  return { maximum: numeric(plan?.maxPoolEtb) };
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

/** Detects prior financial activity before changing/removing an existing roster position. */
export async function equbPerRoundMaximumPositionsLocked(
  db: Db,
  tenantId: string,
  cycleId: string,
  knownSubscriptionId?: string,
) {
  const assignment = knownSubscriptionId
    ? { subscriptionId: knownSubscriptionId }
    : await db.platformSubscription.findFirst({
        where: { tenantId, equbCycleId: cycleId, productCode: "EQUB", status: "ACTIVE", billingMode: "PER_ROUND" },
        select: { subscriptionId: true },
      });
  if (!assignment) return false;
  const [firstInstallment, generatedRound] = await Promise.all([
    db.platformSubscriptionInstallment.findFirst({
      where: {
        tenantId,
        subscriptionId: assignment.subscriptionId,
        installmentNo: 1,
        OR: [{ status: { in: ["SUBMITTED", "PAID"] } }, { submittedAt: { not: null } }],
      },
      select: { installmentId: true },
    }),
    db.equbContributionScheduleItem.findFirst({
      where: { tenantId, equbCycleId: cycleId, dueSessionNo: { gt: 0 } },
      select: { equbObligationId: true },
    }),
  ]);
  return Boolean(firstInstallment || generatedRound);
}

/** Prevents an assigned EQUB plan from being below its cycle's live position usage. */
export async function assertEqubPlanCapacityFitsCurrentUsage(
  db: Db,
  tenantId: string,
  cycleId: string,
  planParticipantLimit: number | null,
) {
  if (planParticipantLimit === null) return;
  const participants = await db.equbCycleParticipation.findMany({
    where: { tenantId, equbCycleId: cycleId, currentStatus: "ACTIVE" },
    distinct: ["userId"],
    select: { userId: true },
  });
  if (participants.length > planParticipantLimit) {
    throw new ConflictException(`This cycle already has ${participants.length} active participants. The selected plan allows ${planParticipantLimit}; choose a plan that covers current usage.`);
  }
}
