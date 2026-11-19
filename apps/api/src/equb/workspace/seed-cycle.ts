import type { Prisma } from "@biquedir/database";
import { EqubValidation } from "@biquedir/validation";

type Tx = Prisma.TransactionClient;

/**
 * Opens a workspace's first cycle as READY with rules seeded from the establishment
 * profile. Every EQUB workspace gets one so the landing always has a cycle to show.
 * When an officer user id is given (e.g. the secretary at registration), they are
 * enrolled as the first member so they appear in the roster; the officer then adds
 * the rest and activates.
 */
export async function seedWorkspaceFirstCycle(tx: Tx, tenantId: string, workspaceId: string, profileJson: unknown, enrollUserId?: string) {
  const p = (profileJson && typeof profileJson === "object" ? profileJson : {}) as Record<string, unknown>;
  const freq = typeof p.frequencyCode === "string" ? p.frequencyCode : undefined;
  const intervalDays = typeof p.frequencyIntervalDays === "number" ? p.frequencyIntervalDays : undefined;
  const rules = EqubValidation.RulesSchema.parse({
    contributionAmount: typeof p.contributionAmount === "string" ? p.contributionAmount : "1",
    currency: "ETB",
    frequencyCode: freq ?? "MONTHLY",
    ...(freq === "CUSTOM" && intervalDays ? { frequencyIntervalDays: intervalDays } : {}),
    ...(typeof p.memberCapacity === "number" ? { memberCapacity: p.memberCapacity } : {}),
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
    const participation = await tx.equbCycleParticipation.create({
      data: { tenantId, equbCycleId: cycle.equbCycleId, userId: enrollUserId, participationNo: 1, contributionFraction: 1, currentStatus: "ACTIVE" },
      select: { cycleParticipationId: true },
    });
    await tx.equbParticipationHistory.create({
      data: { tenantId, cycleParticipationId: participation.cycleParticipationId, status: "ACTIVE", positionNo: 1, effectiveAt: new Date(), changedByUserId: enrollUserId, reason: "Enrolled on cycle creation" },
    });
  }
  return cycle.equbCycleId;
}
