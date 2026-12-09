import { Prisma } from "@biquedir/database";
import { EqubValidation } from "@biquedir/validation";

type Tx = Prisma.TransactionClient;

/**
 * Opens a workspace's first cycle as READY with rules seeded from the establishment
 * profile. Every EQUB workspace gets one so the landing always has a cycle to show.
 * When an officer user id is given (e.g. the secretary at registration), they are
 * enrolled as the first member so they appear in the roster; the officer then adds
 * the rest and activates.
 */
export async function seedWorkspaceFirstCycle(tx: Tx, tenantId: string, workspaceId: string, profileJson: unknown, enrollUserId?: string, defaultFrequencyCode?: string) {
  const p = (profileJson && typeof profileJson === "object" ? profileJson : {}) as Record<string, unknown>;
  const freq = typeof p.frequencyCode === "string" ? p.frequencyCode : undefined;
  const intervalDays = typeof p.frequencyIntervalDays === "number" ? p.frequencyIntervalDays : undefined;
  const legacyRegistrationRound = typeof p.memberCarryForwardLeadRounds === "number"
    ? p.memberCarryForwardLeadRounds
    : undefined;
  const registrationRoundSetting = typeof p.memberCarryForwardOpenRoundNo === "number"
    ? { memberCarryForwardOpenRoundNo: p.memberCarryForwardOpenRoundNo }
    : legacyRegistrationRound !== undefined && typeof p.memberCapacity === "number"
      ? { memberCarryForwardOpenRoundNo: Math.max(1, p.memberCapacity - legacyRegistrationRound + 1) }
      : legacyRegistrationRound !== undefined
        ? { memberCarryForwardLeadRounds: legacyRegistrationRound }
        : {};
  const rules = EqubValidation.RulesSchema.parse({
    contributionAmount: typeof p.contributionAmount === "string" ? p.contributionAmount : "1",
    currency: "ETB",
    frequencyCode: defaultFrequencyCode ?? freq ?? "MONTHLY",
    ...(freq === "CUSTOM" && intervalDays ? { frequencyIntervalDays: intervalDays } : {}),
    ...(typeof p.memberCapacity === "number" ? { memberCapacity: p.memberCapacity } : {}),
    ...registrationRoundSetting,
    ...(typeof p.hospitalityContribution === "string" ? { hospitalityContribution: p.hospitalityContribution } : {}),
    ...(typeof p.meetingDay === "string" ? { meetingDay: p.meetingDay } : {}),
    ...(typeof p.meetingTime === "string" ? { meetingTime: p.meetingTime } : {}),
    ...(typeof p.venue === "string" ? { venue: p.venue } : {}),
    ...(p.drawMode === "PER_ROUND" || p.drawMode === "UPFRONT" ? { drawMode: p.drawMode } : {}),
    allowMultiplePositions: true,
    penaltyType: "NONE",
  });
  const cycle = await tx.equbCycle.create({
    data: { tenantId, equbWorkspaceId: workspaceId, name: "Cycle 1", lifecycleStatus: "READY" },
    select: { equbCycleId: true },
  });
  await tx.equbCycleRuleSnapshot.create({
    data: {
      tenantId,
      equbCycleId: cycle.equbCycleId,
      versionNo: 1,
      contributionAmount: rules.contributionAmount,
      currency: rules.currency,
      frequencyCode: rules.frequencyCode,
      expectedTurnCount: rules.expectedTurnCount,
      selectionMethod: rules.selectionMethod ?? "DRAW",
      penaltyRules: rules.penalties ? { description: rules.penalties } : {},
      rulePayload: { ...rules } as Prisma.InputJsonValue,
    },
  });
  if (enrollUserId) {
    await enrollCyclePositionOne(tx, tenantId, cycle.equbCycleId, enrollUserId);
  }
  return cycle.equbCycleId;
}

/** Keep a requested frequency when allowed; otherwise seed a plan-compatible first cycle. */
export async function defaultCycleFrequencyForPlan(tx: Tx, planId: string, profileJson?: unknown): Promise<string> {
  const profile = profileJson && typeof profileJson === "object" ? profileJson as Record<string, unknown> : {};
  const requested = typeof profile.frequencyCode === "string" ? profile.frequencyCode : undefined;
  const plan = await tx.platformSubscriptionPlan.findFirst({
    where: { planId, productCode: "EQUB", status: "ACTIVE" },
    select: { cycleFrequency: true },
  });
  if (plan?.cycleFrequency === "DAILY_WEEKLY") {
    const allowed = ["DAILY", "WEEKLY", "TRIWEEKLY"];
    return requested && allowed.includes(requested) ? requested : "WEEKLY";
  }
  if (plan?.cycleFrequency === "MONTHLY_BIWEEKLY") {
    const allowed = ["BIWEEKLY", "MONTHLY", "BIMONTHLY", "QUARTERLY"];
    return requested && allowed.includes(requested) ? requested : "MONTHLY";
  }
  return requested ?? "MONTHLY";
}

/**
 * Enrols a user as position 1 of a cycle with the matching history row. Used when a
 * cycle is created so its officer (the secretary) always appears in the roster — both
 * for a workspace's first cycle and for each later cycle opened from a request.
 */
export async function enrollCyclePositionOne(tx: Tx, tenantId: string, cycleId: string, userId: string) {
  const participation = await tx.equbCycleParticipation.create({
    data: { tenantId, equbCycleId: cycleId, userId, participationNo: 1, contributionFraction: 1, currentStatus: "ACTIVE" },
    select: { cycleParticipationId: true },
  });
  await tx.equbParticipationHistory.create({
    data: { tenantId, cycleParticipationId: participation.cycleParticipationId, status: "ACTIVE", positionNo: 1, effectiveAt: new Date(), changedByUserId: userId, reason: "Enrolled on cycle creation" },
  });
}

/**
 * Carries the predecessor cycle's continuing members (those an officer ticked, see
 * continue_next_cycle) into a newly created cycle. Users already enrolled in the new cycle
 * (e.g. the secretary at position 1) are skipped, and a user holding several positions is carried
 * once. Returns how many members were carried.
 */
export async function carryForwardMembers(
  tx: Tx,
  tenantId: string,
  newCycleId: string,
  predecessorCycleId: string,
  excludeUserIds: string[],
  actorUserId: string,
): Promise<number> {
  const continuing = await tx.equbCycleParticipation.findMany({
    where: { tenantId, equbCycleId: predecessorCycleId, continueNextCycle: true, currentStatus: "ACTIVE" },
    orderBy: { participationNo: "asc" },
    select: { userId: true },
  });
  const seen = new Set(excludeUserIds);
  const toCarry: string[] = [];
  for (const row of continuing) {
    if (seen.has(row.userId)) continue;
    seen.add(row.userId);
    toCarry.push(row.userId);
  }
  if (!toCarry.length) return 0;
  const max = await tx.equbCycleParticipation.aggregate({
    where: { tenantId, equbCycleId: newCycleId },
    _max: { participationNo: true },
  });
  let next = (max._max.participationNo ?? 0) + 1;
  for (const userId of toCarry) {
    const participation = await tx.equbCycleParticipation.create({
      data: { tenantId, equbCycleId: newCycleId, userId, participationNo: next, contributionFraction: 1, currentStatus: "ACTIVE", carriedOver: true },
      select: { cycleParticipationId: true },
    });
    await tx.equbParticipationHistory.create({
      data: { tenantId, cycleParticipationId: participation.cycleParticipationId, status: "ACTIVE", positionNo: next, effectiveAt: new Date(), changedByUserId: actorUserId, reason: "Carried over from previous cycle" },
    });
    next += 1;
  }
  return toCarry.length;
}

/**
 * EQUB bylaws are scoped per cycle (the bylaw document's workspace_id holds the equb cycle id),
 * so every new cycle starts its own version history at 1. On cycle creation we seed the new
 * cycle's bylaws from the predecessor's active bylaw as a fresh version 1 — carrying the content
 * forward (like members and rules) without the predecessor's prior versions. Returns whether a
 * bylaw was carried.
 */
export async function carryForwardBylaws(
  tx: Tx,
  tenantId: string,
  newCycleId: string,
  predecessorCycleId: string,
  actorUserId: string,
): Promise<boolean> {
  const prevDoc = await tx.platformBylawDocument.findUnique({
    where: { tenantId_product_workspaceId: { tenantId, product: "EQUB", workspaceId: predecessorCycleId } },
    select: { title: true, activeVersionId: true },
  });
  if (!prevDoc?.activeVersionId) return false;
  const active = await tx.platformBylawVersion.findUnique({
    where: { bylawVersionId: prevDoc.activeVersionId },
    include: { articles: { orderBy: { sortOrder: "asc" } } },
  });
  if (!active) return false;
  // Never duplicate: if the new cycle already has a bylaw document, leave it untouched.
  const existing = await tx.platformBylawDocument.findUnique({
    where: { tenantId_product_workspaceId: { tenantId, product: "EQUB", workspaceId: newCycleId } },
    select: { bylawDocumentId: true },
  });
  if (existing) return false;
  const doc = await tx.platformBylawDocument.create({
    data: { tenantId, product: "EQUB", workspaceId: newCycleId, title: prevDoc.title, createdByUserId: actorUserId },
    select: { bylawDocumentId: true },
  });
  const version = await tx.platformBylawVersion.create({
    data: {
      bylawDocumentId: doc.bylawDocumentId,
      tenantId,
      versionNumber: 1,
      status: "ACTIVE",
      effectiveFrom: new Date(),
      preamble: (active.preamble as Prisma.InputJsonValue) ?? Prisma.DbNull,
      createdByUserId: actorUserId,
    },
    select: { bylawVersionId: true },
  });
  if (active.articles.length) {
    await tx.platformBylawArticle.createMany({
      data: active.articles.map((a, i) => ({
        bylawVersionId: version.bylawVersionId,
        tenantId,
        articleNumber: a.articleNumber,
        title: a.title,
        body: a.body as Prisma.InputJsonValue,
        sortOrder: a.sortOrder ?? i,
      })),
    });
  }
  await tx.platformBylawDocument.update({
    where: { bylawDocumentId: doc.bylawDocumentId },
    data: { activeVersionId: version.bylawVersionId },
  });
  return true;
}
