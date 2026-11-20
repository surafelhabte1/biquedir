import { randomUUID } from "node:crypto";
import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Header, NotFoundException, Param, Patch, Post, Req } from "@nestjs/common";
import { Prisma, prisma } from "@biquedir/database";
import { PlatformValidation } from "@biquedir/validation";
import { EDIR_SUBSCRIPTION_FEATURE_CATALOG } from "@biquedir/validation/platform";
import type { IncomingHttpHeaders } from "node:http";
import { requirePlatformAdmin } from "../platform-admin.js";

type Request = { headers: IncomingHttpHeaders };
type PlanRow = Prisma.PlatformSubscriptionPlanGetPayload<{}>;

function snapshot(plan: PlanRow) {
  return {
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
    status: plan.status,
    createdByUserId: plan.createdByUserId,
  };
}

@Controller("api/platform/subscription-plans")
export class PlatformSubscriptionPlanController {
  @Get("feature-catalog")
  @Header("Cache-Control", "no-store")
  async featureCatalog(@Req() request: Request) {
    await requirePlatformAdmin(request.headers);
    return EDIR_SUBSCRIPTION_FEATURE_CATALOG;
  }

  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: Request) {
    await requirePlatformAdmin(request.headers);
    const plans = await prisma.platformSubscriptionPlan.findMany({ orderBy: [{ productCode: "asc" }, { createdAt: "desc" }] });
    return plans.map((plan) => ({ ...snapshot(plan), createdAt: plan.createdAt.toISOString(), updatedAt: plan.updatedAt.toISOString() }));
  }

  @Get(":planId/subscribers")
  @Header("Cache-Control", "no-store")
  async subscribers(@Req() request: Request, @Param("planId") planId: string) {
    await requirePlatformAdmin(request.headers);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(planId)) throw new BadRequestException("Invalid plan.");
    const plan = await prisma.platformSubscriptionPlan.findUnique({ where: { planId }, select: { planId: true } });
    if (!plan) throw new NotFoundException("Subscription plan not found.");
    const assignments = await prisma.platformSubscription.findMany({
      where: { planId, status: "ACTIVE" },
      orderBy: [{ startedAt: "desc" }, { createdAt: "desc" }],
      select: {
        subscriptionId: true,
        productCode: true,
        billingInterval: true,
        priceEtb: true,
        startedAt: true,
        tenantRef: { select: { name: true } },
        edirWorkspaceRef: { select: { name: true } },
        equbCycleRef: { select: { name: true, equbWorkspaceRef: { select: { name: true } } } },
      },
    });
    return assignments.map((assignment) => ({
      subscriptionId: assignment.subscriptionId,
      productCode: assignment.productCode,
      organizationName: assignment.edirWorkspaceRef?.name ?? assignment.equbCycleRef?.equbWorkspaceRef.name ?? assignment.tenantRef.name,
      cycleName: assignment.equbCycleRef?.name ?? null,
      billingInterval: assignment.billingInterval,
      priceEtb: assignment.priceEtb.toFixed(2),
      startedAt: assignment.startedAt.toISOString(),
    }));
  }

  @Post()
  @Header("Cache-Control", "no-store")
  async create(@Req() request: Request, @Body() body: unknown) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    const parsed = PlatformValidation.SubscriptionPlanSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the subscription plan details.");
    const input = parsed.data;
    return prisma.$transaction(async (tx) => {
      const plan = await tx.platformSubscriptionPlan.create({
        data: {
          productCode: input.productCode, name: input.name, description: input.description || null,
          tierName: input.tierName ?? null,
          billingInterval: input.billingInterval, priceEtb: input.priceEtb,
          minMemberCount: input.minMemberCount ?? null, memberLimit: input.memberLimit,
          minPoolEtb: input.minPoolEtb ?? null, maxPoolEtb: input.maxPoolEtb ?? null,
          participantLimit: input.participantLimit, cycleFrequency: input.cycleFrequency ?? null,
          minTenureYears: input.minTenureYears ?? null, maxTenureYears: input.maxTenureYears ?? null,
          includedSms: input.includedSms ?? null, extraSmsPriceEtb: input.extraSmsPriceEtb ?? null,
          features: (input.features ?? {}) as Prisma.InputJsonValue,
          createdByUserId: actorUserId, updatedByUserId: actorUserId,
        },
      });
      await tx.auditAuditEvent.create({ data: {
        actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM", resourceType: "SUBSCRIPTION_PLAN", resourceId: plan.planId,
        action: "SUBSCRIPTION_PLAN_CREATED", correlationId: randomUUID(), contextJson: { after: snapshot(plan) },
      } });
      return { ...snapshot(plan), createdAt: plan.createdAt.toISOString(), updatedAt: plan.updatedAt.toISOString() };
    });
  }

  @Patch(":planId")
  @Header("Cache-Control", "no-store")
  async update(@Req() request: Request, @Param("planId") planId: string, @Body() body: unknown) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(planId)) throw new BadRequestException("Invalid plan.");
    const parsed = PlatformValidation.SubscriptionPlanSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the subscription plan details.");
    const input = parsed.data;
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT plan_id FROM platform.subscription_plan WHERE plan_id=${planId}::uuid FOR UPDATE`;
      const existing = await tx.platformSubscriptionPlan.findUnique({ where: { planId } });
      if (!existing) throw new NotFoundException("Subscription plan not found.");
      const plan = await tx.platformSubscriptionPlan.update({ where: { planId }, data: {
        productCode: input.productCode, name: input.name, description: input.description || null,
        tierName: input.tierName ?? null,
        billingInterval: input.billingInterval, priceEtb: input.priceEtb,
        minMemberCount: input.minMemberCount ?? null, memberLimit: input.memberLimit,
        minPoolEtb: input.minPoolEtb ?? null, maxPoolEtb: input.maxPoolEtb ?? null,
        participantLimit: input.participantLimit, cycleFrequency: input.cycleFrequency ?? null,
        minTenureYears: input.minTenureYears ?? null, maxTenureYears: input.maxTenureYears ?? null,
        includedSms: input.includedSms ?? null, extraSmsPriceEtb: input.extraSmsPriceEtb ?? null,
        features: (input.features ?? {}) as Prisma.InputJsonValue,
        updatedByUserId: actorUserId, updatedAt: new Date(),
      } });
      await tx.auditAuditEvent.create({ data: {
        actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM", resourceType: "SUBSCRIPTION_PLAN", resourceId: plan.planId,
        action: "SUBSCRIPTION_PLAN_UPDATED", correlationId: randomUUID(), contextJson: { before: snapshot(existing), after: snapshot(plan) },
      } });
      return { ...snapshot(plan), createdAt: plan.createdAt.toISOString(), updatedAt: plan.updatedAt.toISOString() };
    });
  }

  @Patch(":planId/status")
  @Header("Cache-Control", "no-store")
  async changeStatus(@Req() request: Request, @Param("planId") planId: string, @Body() body: unknown) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(planId)) throw new BadRequestException("Invalid plan.");
    const parsed = PlatformValidation.SubscriptionPlanStatusSchema.safeParse(body && typeof body === "object" ? (body as Record<string, unknown>).status : undefined);
    if (!parsed.success) throw new BadRequestException("Plan status must be ACTIVE or ARCHIVED.");
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT plan_id FROM platform.subscription_plan WHERE plan_id=${planId}::uuid FOR UPDATE`;
      const existing = await tx.platformSubscriptionPlan.findUnique({ where: { planId } });
      if (!existing) throw new NotFoundException("Subscription plan not found.");
      if (existing.status === parsed.data) throw new ConflictException(`Plan is already ${parsed.data.toLowerCase()}.`);
      const plan = await tx.platformSubscriptionPlan.update({ where: { planId }, data: { status: parsed.data, updatedByUserId: actorUserId, updatedAt: new Date() } });
      await tx.auditAuditEvent.create({ data: {
        actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM", resourceType: "SUBSCRIPTION_PLAN", resourceId: plan.planId,
        action: parsed.data === "ARCHIVED" ? "SUBSCRIPTION_PLAN_ARCHIVED" : "SUBSCRIPTION_PLAN_ACTIVATED", correlationId: randomUUID(), contextJson: { before: snapshot(existing), after: snapshot(plan) },
      } });
      return { ...snapshot(plan), createdAt: plan.createdAt.toISOString(), updatedAt: plan.updatedAt.toISOString() };
    });
  }

  @Delete(":planId")
  @Header("Cache-Control", "no-store")
  async remove(@Req() request: Request, @Param("planId") planId: string) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(planId)) throw new BadRequestException("Invalid plan.");
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT plan_id FROM platform.subscription_plan WHERE plan_id=${planId}::uuid FOR UPDATE`;
      const existing = await tx.platformSubscriptionPlan.findUnique({ where: { planId } });
      if (!existing) throw new NotFoundException("Subscription plan not found.");
      if (!existing.createdByUserId) throw new ConflictException("Built-in plan templates cannot be deleted.");
      await tx.platformSubscriptionPlan.delete({ where: { planId } });
      await tx.auditAuditEvent.create({ data: {
        actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM", resourceType: "SUBSCRIPTION_PLAN", resourceId: planId,
        action: "SUBSCRIPTION_PLAN_DELETED", correlationId: randomUUID(), contextJson: { before: snapshot(existing), after: null },
      } });
      return { deleted: true, planId };
    });
  }
}
