import { BadRequestException, ConflictException } from "@nestjs/common";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { edirMemberCapacity, edirSubscriptionPeriod, reactivateLapsedEdir } from "./entitlements.js";
import { edirMemberAddonRate, isEdirBillingInterval } from "./subscription-period.js";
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
  /** Extra details saved on the assignment's audit entry (for example the approved request's payment). */
  auditContext?: Record<string, string | number | null>;
  /** EQUB subscriptions may be paid once for the cycle or in equal round installments. */
  billingMode?: "PER_CYCLE" | "PER_ROUND";
  /** EDIR member capacity already paid for and carried into a renewed period. */
  additionalMemberCapacity?: number;
  /** Renewal charge may include the recurring member-capacity add-on. */
  priceEtb?: Prisma.Decimal;
  /** Plan terms captured when a workspace submitted its pending request. */
  requestedPlanSnapshot?: Prisma.JsonValue;
};

function requestedPlanValue<T>(snapshot: Record<string, Prisma.JsonValue> | null, key: string, fallback: T): T {
  return snapshot && Object.prototype.hasOwnProperty.call(snapshot, key) ? snapshot[key] as T : fallback;
}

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
  const requestedSnapshot = options.requestedPlanSnapshot && typeof options.requestedPlanSnapshot === "object" && !Array.isArray(options.requestedPlanSnapshot)
    ? options.requestedPlanSnapshot as Record<string, Prisma.JsonValue>
    : null;
  const requestedPrice = requestedSnapshot?.priceEtb;
  const effectivePlan = {
    ...plan,
    name: requestedPlanValue(requestedSnapshot, "name", plan.name),
    tierName: requestedPlanValue(requestedSnapshot, "tierName", plan.tierName),
    description: requestedPlanValue(requestedSnapshot, "description", plan.description),
    billingInterval: requestedPlanValue(requestedSnapshot, "billingInterval", plan.billingInterval),
    priceEtb: typeof requestedPrice === "string" || typeof requestedPrice === "number" ? new Prisma.Decimal(String(requestedPrice)) : plan.priceEtb,
    memberLimit: requestedPlanValue(requestedSnapshot, "memberLimit", plan.memberLimit),
    maxPoolEtb: (() => { const value = requestedPlanValue(requestedSnapshot, "maxPoolEtb", plan.maxPoolEtb?.toFixed(2) ?? null); return value === null ? null : new Prisma.Decimal(String(value)); })(),
    participantLimit: requestedPlanValue(requestedSnapshot, "participantLimit", plan.participantLimit),
    cycleFrequency: requestedPlanValue(requestedSnapshot, "cycleFrequency", plan.cycleFrequency),
    maxTenureYears: requestedPlanValue(requestedSnapshot, "maxTenureYears", plan.maxTenureYears),
    includedSms: requestedPlanValue(requestedSnapshot, "includedSms", plan.includedSms),
    features: requestedPlanValue(requestedSnapshot, "features", plan.features),
  };
  if (scope.productCode === "EQUB")
    await assertEqubPlanCapacityFitsCurrentUsage(tx, scope.tenantId, scope.equbCycleId, effectivePlan.participantLimit);
  const planEntitlements: Record<string, Prisma.JsonValue> = {
    participantLimit: effectivePlan.participantLimit,
    maxPoolEtb: effectivePlan.maxPoolEtb?.toFixed(2) ?? null,
    cycleFrequency: effectivePlan.cycleFrequency,
  };
  const expectedInterval = scope.productCode === "EQUB" ? "PER_CYCLE" : null;
  if (expectedInterval ? effectivePlan.billingInterval !== expectedInterval : !isEdirBillingInterval(effectivePlan.billingInterval)) {
    throw new BadRequestException(`The selected plan does not have a valid ${scope.productCode} billing interval.`);
  }
  if (scope.productCode === "EDIR") {
    const carriedMemberCapacity = Math.max(0, options.additionalMemberCapacity ?? 0);
    await assertEdirPlanCapacityFitsCurrentUsage(
      tx,
      scope.tenantId,
      scope.edirWorkspaceId,
      effectivePlan.memberLimit === null ? null : effectivePlan.memberLimit + carriedMemberCapacity,
    );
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
  const assignedPrice = options.priceEtb ?? effectivePlan.priceEtb;
  const target = scope.productCode === "EDIR"
    ? { tenantId: scope.tenantId, productCode: scope.productCode, edirWorkspaceId: scope.edirWorkspaceId, status: "ACTIVE" }
    : { tenantId: scope.tenantId, productCode: scope.productCode, equbCycleId: scope.equbCycleId, status: "ACTIVE" };
  await tx.platformSubscription.updateMany({ where: target, data: { status: "ENDED", endedAt: now } });

  const planSnapshot = {
    ...(requestedSnapshot ?? {}),
    planId: effectivePlan.planId,
    productCode: effectivePlan.productCode,
    tierName: effectivePlan.tierName,
    name: effectivePlan.name,
    description: effectivePlan.description,
    billingInterval: effectivePlan.billingInterval,
    priceEtb: assignedPrice.toFixed(2),
    memberLimit: effectivePlan.memberLimit,
    ...(scope.productCode === "EDIR" && (options.additionalMemberCapacity ?? 0) > 0
      ? { additionalMemberCapacity: Math.floor(options.additionalMemberCapacity!) }
      : {}),
    maxPoolEtb: effectivePlan.maxPoolEtb?.toFixed(2) ?? null,
    participantLimit: effectivePlan.participantLimit,
    cycleFrequency: effectivePlan.cycleFrequency,
    maxTenureYears: effectivePlan.maxTenureYears,
    includedSms: effectivePlan.includedSms,
    features: effectivePlan.features,
  } satisfies Prisma.InputJsonObject;

  const assignment = await tx.platformSubscription.create({
    data: {
      tenantId: scope.tenantId,
      productCode: scope.productCode,
      planId: plan.planId,
      edirWorkspaceId: scope.productCode === "EDIR" ? scope.edirWorkspaceId : null,
      equbCycleId: scope.productCode === "EQUB" ? scope.equbCycleId : null,
      billingInterval: effectivePlan.billingInterval,
      billingMode,
      priceEtb: assignedPrice,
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
        basePriceEtb: plan.priceEtb.toFixed(2),
        priceEtb: assignedPrice.toFixed(2),
        ...(scope.productCode === "EDIR" ? { additionalMemberCapacity: Math.max(0, options.additionalMemberCapacity ?? 0) } : {}),
        scopeId,
        periodStart: (options.periodStart ?? now).toISOString(),
        ...(options.auditContext ?? {}),
      },
    },
  });
  return { assignment, plan: effectivePlan };
}

/** Create or refresh one installment per active position. Committed installments are immutable. */
export async function createEqubRoundInstallments(
  tx: Prisma.TransactionClient,
  tenantId: string,
  cycleId: string,
  roundCount: number,
  firstDueAt: Date,
) {
  if (!Number.isInteger(roundCount) || roundCount < 1)
    throw new BadRequestException("This cycle must have at least one round before installment billing can start.");
  // Serialize schedule creation with assignments, setup edits, payments, and round generation.
  await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenantId}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
  const assignment = await tx.platformSubscription.findFirst({
    where: { tenantId, equbCycleId: cycleId, productCode: "EQUB", status: "ACTIVE" },
    select: { subscriptionId: true, billingMode: true, priceEtb: true, startedAt: true },
  });
  if (!assignment || assignment.billingMode !== "PER_ROUND") return;
  const planCents = BigInt(assignment.priceEtb.mul(100).toFixed(0));
  if (planCents <= 0n) throw new ConflictException("Round-based payments require a plan price greater than ETB 0.00.");
  await tx.$queryRaw`SELECT subscription_id FROM platform.subscription_assignment WHERE tenant_id=${tenantId}::uuid AND subscription_id=${assignment.subscriptionId}::uuid FOR UPDATE`;
  const existing = await tx.platformSubscriptionInstallment.findMany({
    where: { tenantId, subscriptionId: assignment.subscriptionId },
    orderBy: { installmentNo: "asc" },
    select: {
      installmentId: true, installmentNo: true, amountEtb: true, dueAfterRound: true, dueAt: true, status: true,
      paymentMethod: true, paymentDate: true, evidenceFileId: true, submittedAt: true, submittedByUserId: true,
      reviewedAt: true, reviewedByUserId: true, reviewNote: true, paidAt: true, paidByUserId: true,
      paymentReference: true, notes: true,
    },
  });
  const committed = existing.filter((row) => row.status === "PAID" || row.status === "SUBMITTED" || row.status === "COVERED");
  // Retain committed rows even if the active position count was reduced. Their
  // submitted evidence and approval history must never be rewritten or deleted.
  const targetCount = Math.max(roundCount, ...committed.map((row) => row.installmentNo));
  const remainingSlots = targetCount - committed.length;
  const committedCents = committed.reduce((sum, row) => sum + BigInt(row.amountEtb.mul(100).toFixed(0)), 0n);
  const approvedCents = existing
    .filter((row) => row.status === "PAID")
    .reduce((sum, row) => sum + BigInt(row.amountEtb.mul(100).toFixed(0)), 0n);
  const remainingCents = planCents - committedCents;
  const divisor = BigInt(Math.max(remainingSlots, 1));
  const perInstallmentEtb = remainingSlots > 0 && remainingCents > 0n ? (remainingCents + 50n * divisor) / (100n * divisor) : 0n;
  if (remainingSlots > 0 && remainingCents > 0n && perInstallmentEtb < 1n)
    throw new ConflictException(`The remaining plan balance is too low to charge at least ETB 1 across ${remainingSlots} unpaid installments.`);
  const installmentAmount = new Prisma.Decimal(perInstallmentEtb.toString());
  const balanceCovered = planCents - approvedCents <= 0n;
  const awaitingApprovalCoversBalance = !balanceCovered && remainingCents <= 0n;
  const existingByNo = new Map(existing.map((row) => [row.installmentNo, row]));
  const opened = await tx.equbContributionScheduleItem.aggregate({
    where: { tenantId, equbCycleId: cycleId, status: { notIn: ["CANCELLED", "VOID"] } },
    _max: { dueSessionNo: true },
  });
  const openedRounds = opened._max.dueSessionNo ?? 0;
  for (let index = 0; index < targetCount; index += 1) {
    const installmentNo = index + 1;
    const row = existingByNo.get(installmentNo);
    if (row?.status === "PAID" || row?.status === "SUBMITTED") continue;
    // Do not create zero-value scheduled payments while a submitted payment may
    // cover the balance. Approval/rejection refreshes this schedule with the
    // final amount and marks genuinely covered rows separately.
    if (awaitingApprovalCoversBalance && !row) continue;
    const dueAfterRound = index;
    const priorInstallmentStatus = existingByNo.get(installmentNo - 1)?.status;
    const shouldBeDue = installmentNo === 1 || (installmentNo <= openedRounds + 1
      && (priorInstallmentStatus === "PAID" || priorInstallmentStatus === "COVERED"));
    const status: "COVERED" | "REJECTED" | "DUE" | "SCHEDULED" = balanceCovered
      ? "COVERED"
      : row?.status === "REJECTED" ? "REJECTED" : shouldBeDue ? "DUE" : "SCHEDULED";
    const dueAt = installmentNo === 1 ? (row?.dueAt ?? firstDueAt) : shouldBeDue ? (row?.dueAt ?? new Date()) : null;
    const data = balanceCovered ? {
      amountEtb: new Prisma.Decimal(0), dueAfterRound, dueAt, status,
      paymentMethod: null, paymentDate: null, evidenceFileId: null, submittedAt: null,
      submittedByUserId: null, reviewedAt: null, reviewedByUserId: null, reviewNote: null,
      paidAt: null, paidByUserId: null, paymentReference: null,
      notes: "Covered by previously approved subscription payments.",
    } : row?.status === "REJECTED" ? {
      amountEtb: awaitingApprovalCoversBalance ? row.amountEtb : installmentAmount, dueAfterRound, dueAt, status,
      paymentMethod: null, paymentDate: null, evidenceFileId: null, submittedAt: null,
      submittedByUserId: null, reviewedAt: row.reviewedAt, reviewedByUserId: row.reviewedByUserId,
      reviewNote: row.reviewNote, paidAt: null, paidByUserId: null, paymentReference: null,
      notes: row.notes,
    } : {
      amountEtb: awaitingApprovalCoversBalance && row ? row.amountEtb : installmentAmount, dueAfterRound, dueAt, status,
      paymentMethod: null, paymentDate: null, evidenceFileId: null, submittedAt: null,
      submittedByUserId: null, reviewedAt: null, reviewedByUserId: null, reviewNote: null,
      paidAt: null, paidByUserId: null, paymentReference: null,
      notes: awaitingApprovalCoversBalance
        ? "No additional amount is scheduled while a submitted payment is awaiting approval."
        : row ? null : "A separate payment and platform approval are required for this round.",
    };
    if (row) {
      const unchanged = row.amountEtb.equals(installmentAmount)
        && row.dueAfterRound === dueAfterRound
        && row.status === status
        && (row.dueAt?.getTime() ?? null) === (dueAt?.getTime() ?? null);
      if (!unchanged) await tx.platformSubscriptionInstallment.update({ where: { installmentId: row.installmentId }, data });
    } else {
      await tx.platformSubscriptionInstallment.create({
        data: { tenantId, subscriptionId: assignment.subscriptionId, installmentNo, ...data },
      });
    }
  }
  const obsoleteIds = existing.filter((row) => row.installmentNo > targetCount && row.status !== "PAID" && row.status !== "SUBMITTED" && row.status !== "COVERED").map((row) => row.installmentId);
  if (obsoleteIds.length) {
    await tx.platformSubscriptionInstallment.deleteMany({ where: { tenantId, installmentId: { in: obsoleteIds } } });
  }
  return true;
}

/**
 * What renewing an EDIR's current plan would cost now: the plan's catalog price
 * plus member capacity already paid for and carried into the new period.
 * Throws a ConflictException when the plan cannot be renewed.
 */
export async function edirRenewalQuote(
  tx: Prisma.TransactionClient,
  tenantId: string,
  edirWorkspaceId: string,
  now = new Date(),
) {
  const period = await edirSubscriptionPeriod(tx, tenantId, edirWorkspaceId, now);
  if (!period) throw new ConflictException("This EDIR has no subscription plan to renew. Assign a plan first.");
  const snapshot = period.assignment.planSnapshot;
  const baseMemberLimit = snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)
    && typeof snapshot.memberLimit === "number"
    ? snapshot.memberLimit
    : null;
  const memberCapacity = await edirMemberCapacity(tx, tenantId, edirWorkspaceId, now);
  const additionalMemberCapacity = baseMemberLimit !== null && memberCapacity.maximum !== null
    ? Math.max(0, memberCapacity.maximum - baseMemberLimit)
    : 0;
  const plan = await tx.platformSubscriptionPlan.findFirst({ where: { planId: period.assignment.planId, productCode: "EDIR", status: "ACTIVE" }, select: { priceEtb: true } });
  if (!plan) throw new ConflictException("The current EDIR plan is no longer active and cannot be renewed.");
  const settings = await tx.platformSubscriptionPricingSettings.findUnique({ where: { settingId: 1 }, select: { edirAdditionalMemberMonthlyEtb: true, edirAdditionalMemberYearlyEtb: true } });
  const memberUnitPrice = edirMemberAddonRate(settings, period.assignment.billingInterval);
  if (additionalMemberCapacity > 0 && (!memberUnitPrice || memberUnitPrice.lessThanOrEqualTo(0)))
    throw new ConflictException("Set the global price for additional EDIR members before renewing this plan.");
  const renewalPrice = plan.priceEtb.add((memberUnitPrice ?? new Prisma.Decimal(0)).mul(additionalMemberCapacity)).toDecimalPlaces(2);
  return { period, planId: period.assignment.planId, additionalMemberCapacity, basePrice: plan.priceEtb, renewalPrice };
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
  const { period, additionalMemberCapacity, basePrice, renewalPrice } = await edirRenewalQuote(tx, tenantId, edirWorkspaceId, now);
  const periodStart = period.expiresAt && period.expiresAt > now ? period.expiresAt : now;
  return assignSubscriptionPlan(
    tx,
    actorUserId,
    { productCode: "EDIR", tenantId, edirWorkspaceId },
    period.assignment.planId,
    now,
    { periodStart, auditAction: "EDIR_SUBSCRIPTION_RENEWED", additionalMemberCapacity, priceEtb: renewalPrice },
  ).then((result) => ({ ...result, additionalMemberCapacity, basePriceEtb: basePrice.toFixed(2), renewalPriceEtb: renewalPrice.toFixed(2) }));
}
