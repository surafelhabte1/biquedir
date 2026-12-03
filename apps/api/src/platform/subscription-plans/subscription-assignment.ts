import { BadRequestException, ConflictException } from "@nestjs/common";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { edirSubscriptionPeriod, reactivateLapsedEdir } from "./entitlements.js";
import {
  assertEdirPlanCapacityFitsCurrentUsage,
  assertEqubCycleFrequency,
  assertEqubCyclePoolAmount,
  assertEqubPlanCapacityFitsCurrentUsage,
  assertEqubPlanPositionLimit,
} from "./entitlements.js";

type AssignmentScope =
  | { productCode: "EDIR"; tenantId: string; edirWorkspaceId: string }
  | { productCode: "EQUB"; tenantId: string; equbCycleId: string };

type AssignmentOptions = {
  /** When the new period begins; defaults to now. A renewal bought early starts when the current period ends. */
  periodStart?: Date;
  /** Audit action; defaults to `<PRODUCT>_SUBSCRIPTION_PLAN_ASSIGNED`. */
  auditAction?: string;
  /** EQUB subscriptions may be paid once for the cycle or in equal round installments. */
  billingMode?: "PER_CYCLE" | "PER_ROUND";
};

/** Assign an active catalog plan while preserving the plan details and price at assignment time. */
export async function assignSubscriptionPlan(
  tx: Prisma.TransactionClient,
  actorUserId: string,
  scope: AssignmentScope,
  planId: string,
  now = new Date(),
  options: AssignmentOptions = {},
) {
  // Serialize plan changes with member enrollment and cycle configuration so
  // capacity and cycle checks always see one stable assignment.
  if (scope.productCode === "EDIR") {
    await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${scope.tenantId}::uuid AND edir_workspace_id=${scope.edirWorkspaceId}::uuid FOR UPDATE`;
  } else {
    await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${scope.tenantId}::uuid AND equb_cycle_id=${scope.equbCycleId}::uuid FOR UPDATE`;
  }
  const plan = await tx.platformSubscriptionPlan.findFirst({
    where: { planId, productCode: scope.productCode, status: "ACTIVE" },
  });
  if (!plan) throw new ConflictException(`Choose an active ${scope.productCode} subscription plan.`);
  if (scope.productCode === "EQUB")
    await assertEqubPlanCapacityFitsCurrentUsage(tx, scope.tenantId, scope.equbCycleId, plan.participantLimit);
  const planEntitlements: Record<string, Prisma.JsonValue> = {
    participantLimit: plan.participantLimit,
    maxPoolEtb: plan.maxPoolEtb?.toFixed(2) ?? null,
    cycleFrequency: plan.cycleFrequency,
  };
  const expectedInterval = scope.productCode === "EQUB" ? "PER_CYCLE" : null;
  if (expectedInterval ? plan.billingInterval !== expectedInterval : !["MONTHLY", "YEARLY"].includes(plan.billingInterval)) {
    throw new BadRequestException(`The selected plan does not have a valid ${scope.productCode} billing interval.`);
  }
  if (scope.productCode === "EDIR") {
    await assertEdirPlanCapacityFitsCurrentUsage(tx, scope.tenantId, scope.edirWorkspaceId, plan.memberLimit);
  } else {
    const latestRules = await tx.equbCycleRuleSnapshot.findFirst({
      where: { tenantId: scope.tenantId, equbCycleId: scope.equbCycleId },
      orderBy: { versionNo: "desc" },
      select: { rulePayload: true },
    });
    // New cycles are validated against their copied rules by the cycle-request
    // approval flow immediately after assignment. Existing cycles can be checked here.
    if (latestRules?.rulePayload && typeof latestRules.rulePayload === "object" && !Array.isArray(latestRules.rulePayload)) {
      const rules = latestRules.rulePayload as Record<string, Prisma.JsonValue>;
      if (typeof rules.frequencyCode === "string") assertEqubCycleFrequency(planEntitlements, rules.frequencyCode);
      if (typeof rules.contributionAmount === "string") {
        const activePositions = await tx.equbCycleParticipation.count({ where: { tenantId: scope.tenantId, equbCycleId: scope.equbCycleId, currentStatus: "ACTIVE" } });
        const maximumPositions = typeof rules.memberCapacity === "number" ? rules.memberCapacity : undefined;
        assertEqubCyclePoolAmount(planEntitlements, rules.contributionAmount, activePositions, maximumPositions);
        assertEqubPlanPositionLimit(planEntitlements, maximumPositions, activePositions, rules.contributionAmount);
      }
    }
  }
  const billingMode = scope.productCode === "EQUB" ? options.billingMode ?? "PER_CYCLE" : "PER_CYCLE";
  const target = scope.productCode === "EDIR"
    ? { tenantId: scope.tenantId, productCode: scope.productCode, edirWorkspaceId: scope.edirWorkspaceId, status: "ACTIVE" }
    : { tenantId: scope.tenantId, productCode: scope.productCode, equbCycleId: scope.equbCycleId, status: "ACTIVE" };
  await tx.platformSubscription.updateMany({ where: target, data: { status: "ENDED", endedAt: now } });

  const planSnapshot = {
    planId: plan.planId,
    productCode: plan.productCode,
    tierName: plan.tierName,
    name: plan.name,
    description: plan.description,
    billingInterval: plan.billingInterval,
    priceEtb: plan.priceEtb.toFixed(2),
    memberLimit: plan.memberLimit,
    maxPoolEtb: plan.maxPoolEtb?.toFixed(2) ?? null,
    participantLimit: plan.participantLimit,
    cycleFrequency: plan.cycleFrequency,
    maxTenureYears: plan.maxTenureYears,
    includedSms: plan.includedSms,
    extraSmsPriceEtb: plan.extraSmsPriceEtb?.toFixed(2) ?? null,
    features: plan.features,
  } satisfies Prisma.InputJsonObject;

  const assignment = await tx.platformSubscription.create({
    data: {
      tenantId: scope.tenantId,
      productCode: scope.productCode,
      planId: plan.planId,
      edirWorkspaceId: scope.productCode === "EDIR" ? scope.edirWorkspaceId : null,
      equbCycleId: scope.productCode === "EQUB" ? scope.equbCycleId : null,
      billingInterval: plan.billingInterval,
      billingMode,
      priceEtb: plan.priceEtb,
      planSnapshot,
      status: "ACTIVE",
      startedAt: options.periodStart ?? now,
      assignedByUserId: actorUserId,
    },
  });
  // A new or renewed plan ends a suspension caused by the previous plan lapsing.
  // A suspension made by platform administration for any other reason stays as it is.
  if (scope.productCode === "EDIR") await reactivateLapsedEdir(tx, scope.tenantId, scope.edirWorkspaceId, actorUserId);
  const scopeId = scope.productCode === "EDIR" ? scope.edirWorkspaceId : scope.equbCycleId;
  const organizationName: string | undefined = scope.productCode === "EDIR"
    ? (await tx.edirWorkspace.findFirst({ where: { tenantId: scope.tenantId, edirWorkspaceId: scope.edirWorkspaceId }, select: { name: true } }))?.name
    : undefined;
  const equbScope = scope.productCode === "EQUB"
    ? await tx.equbCycle.findFirst({ where: { tenantId: scope.tenantId, equbCycleId: scope.equbCycleId }, select: { name: true, equbWorkspaceRef: { select: { name: true } } } })
    : null;
  await tx.auditAuditEvent.create({
    data: {
      tenantId: scope.tenantId,
      actorUserId,
      effectiveActorUserId: actorUserId,
      domain: "PLATFORM",
      resourceType: "SUBSCRIPTION_ASSIGNMENT",
      resourceId: assignment.subscriptionId,
      action: options.auditAction ?? `${scope.productCode}_SUBSCRIPTION_PLAN_ASSIGNED`,
      correlationId: randomUUID(),
      contextJson: {
        productCode: scope.productCode,
        organizationName: organizationName ?? equbScope?.equbWorkspaceRef.name ?? "Unknown organization",
        ...(equbScope ? { cycleName: equbScope.name } : {}),
        planId: plan.planId,
        planName: plan.name,
        tierName: plan.tierName,
        billingInterval: plan.billingInterval,
        billingMode,
        priceEtb: plan.priceEtb.toFixed(2),
        scopeId,
        periodStart: (options.periodStart ?? now).toISOString(),
      },
    },
  });
  return { assignment, plan };
}

/** Split the plan price into one installment per configured Max positions slot. */
export async function createEqubRoundInstallments(
  tx: Prisma.TransactionClient,
  tenantId: string,
  cycleId: string,
  roundCount: number,
  firstDueAt: Date,
) {
  if (!Number.isInteger(roundCount) || roundCount < 1)
    throw new BadRequestException("This cycle must have at least one round before installment billing can start.");
  const assignment = await tx.platformSubscription.findFirst({
    where: { tenantId, equbCycleId: cycleId, productCode: "EQUB", status: "ACTIVE" },
    select: { subscriptionId: true, billingMode: true, priceEtb: true },
  });
  if (!assignment || assignment.billingMode !== "PER_ROUND") return;
  const cents = BigInt(assignment.priceEtb.mul(100).toFixed(0));
  if (cents <= 0n) throw new ConflictException("Round-based payments require a plan price greater than ETB 0.00.");
  if (cents % BigInt(roundCount) !== 0n)
    throw new ConflictException(`The plan price must divide evenly into ${roundCount} round payments. Update the plan price or use per-cycle billing.`);
  const installmentAmount = new Prisma.Decimal((cents / BigInt(roundCount)).toString()).div(100);
  await tx.platformSubscriptionInstallment.createMany({
    data: Array.from({ length: roundCount }, (_, index) => ({
      tenantId,
      subscriptionId: assignment.subscriptionId,
      installmentNo: index + 1,
      amountEtb: installmentAmount,
      dueAfterRound: index,
      dueAt: index === 0 ? firstDueAt : null,
      status: index === 0 ? "DUE" : "SCHEDULED",
    })),
    skipDuplicates: true,
  });
}

/**
 * Renews an EDIR's current plan for one more billing period. Renewing before the
 * period ends adds the new period after it, so no paid days are lost; renewing
 * after it has expired starts the new period today. The plan's current catalog
 * details and price apply, so an archived plan cannot be renewed.
 */
export async function renewEdirSubscription(
  tx: Prisma.TransactionClient,
  actorUserId: string,
  tenantId: string,
  edirWorkspaceId: string,
  now = new Date(),
) {
  await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${edirWorkspaceId}::uuid FOR UPDATE`;
  const period = await edirSubscriptionPeriod(tx, tenantId, edirWorkspaceId, now);
  if (!period) throw new ConflictException("This EDIR has no subscription plan to renew. Assign a plan first.");
  const periodStart = period.expiresAt && period.expiresAt > now ? period.expiresAt : now;
  return assignSubscriptionPlan(
    tx,
    actorUserId,
    { productCode: "EDIR", tenantId, edirWorkspaceId },
    period.assignment.planId,
    now,
    { periodStart, auditAction: "EDIR_SUBSCRIPTION_RENEWED" },
  );
}
