import { ConflictException } from "@nestjs/common";
import { Prisma } from "@biquedir/database";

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
  return capacity;
}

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

/** Returns the assigned EQUB plan's immutable limits, or null for legacy cycles without a plan. */
export async function equbPlanEntitlements(db: Db, tenantId: string, cycleId: string) {
  return activePlan(db, { tenantId, equbCycleId: cycleId });
}

export function assertEqubCycleFrequency(plan: Record<string, Prisma.JsonValue> | null, frequencyCode: string) {
  const tier = plan?.cycleFrequency;
  if (tier == null || tier === "CUSTOM") return;
  const monthly = ["MONTHLY", "BIWEEKLY", "BIMONTHLY", "QUARTERLY"];
  const daily = ["DAILY", "WEEKLY", "TRIWEEKLY"];
  if (tier === "MONTHLY_BIWEEKLY" && !monthly.includes(frequencyCode)
    || tier === "DAILY_WEEKLY" && !daily.includes(frequencyCode)) {
    const label = tier === "MONTHLY_BIWEEKLY" ? "monthly or bi-weekly" : "daily or weekly";
    throw new ConflictException(`This EQUB plan supports ${label} cycles. Choose a matching cycle frequency or change the assigned plan.`);
  }
}

export function equbPlanParticipantLimit(plan: Record<string, Prisma.JsonValue> | null) {
  return numeric(plan?.participantLimit);
}

export function equbPlanMinimumParticipants(plan: Record<string, Prisma.JsonValue> | null) {
  return numeric(plan?.minMemberCount);
}

export function equbPlanPoolBounds(plan: Record<string, Prisma.JsonValue> | null) {
  return { minimum: numeric(plan?.minPoolEtb), maximum: numeric(plan?.maxPoolEtb) };
}
