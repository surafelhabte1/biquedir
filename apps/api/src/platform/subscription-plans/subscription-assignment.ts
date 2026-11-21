import { BadRequestException, ConflictException } from "@nestjs/common";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";

type AssignmentScope =
  | { productCode: "EDIR"; tenantId: string; edirWorkspaceId: string }
  | { productCode: "EQUB"; tenantId: string; equbCycleId: string };

/** Assign an active catalog plan while preserving the plan details and price at assignment time. */
export async function assignSubscriptionPlan(
  tx: Prisma.TransactionClient,
  actorUserId: string,
  scope: AssignmentScope,
  planId: string,
  now = new Date(),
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
  const expectedInterval = scope.productCode === "EQUB" ? "PER_CYCLE" : null;
  if (expectedInterval ? plan.billingInterval !== expectedInterval : !["MONTHLY", "YEARLY"].includes(plan.billingInterval)) {
    throw new BadRequestException(`The selected plan does not have a valid ${scope.productCode} billing interval.`);
  }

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
    minMemberCount: plan.minMemberCount,
    memberLimit: plan.memberLimit,
    minPoolEtb: plan.minPoolEtb?.toFixed(2) ?? null,
    maxPoolEtb: plan.maxPoolEtb?.toFixed(2) ?? null,
    participantLimit: plan.participantLimit,
    cycleFrequency: plan.cycleFrequency,
    minTenureYears: plan.minTenureYears,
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
      priceEtb: plan.priceEtb,
      planSnapshot,
      status: "ACTIVE",
      startedAt: now,
      assignedByUserId: actorUserId,
    },
  });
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
      action: `${scope.productCode}_SUBSCRIPTION_PLAN_ASSIGNED`,
      correlationId: randomUUID(),
      contextJson: {
        productCode: scope.productCode,
        organizationName: organizationName ?? equbScope?.equbWorkspaceRef.name ?? "Unknown organization",
        ...(equbScope ? { cycleName: equbScope.name } : {}),
        planId: plan.planId,
        planName: plan.name,
        tierName: plan.tierName,
        billingInterval: plan.billingInterval,
        priceEtb: plan.priceEtb.toFixed(2),
        scopeId,
      },
    },
  });
  return { assignment, plan };
}
