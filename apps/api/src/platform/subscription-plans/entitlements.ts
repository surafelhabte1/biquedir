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
