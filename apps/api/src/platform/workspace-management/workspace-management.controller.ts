import { randomUUID } from "node:crypto";
import { addisInstantDayStart } from "../../bootstrap/time.js";
import {
  BadRequestException,
  ConflictException,
  Controller,
  Delete,
  Get,
  Header,
  NotFoundException,
  Patch,
  Param,
  Post,
  Body,
  Query,
  Req,
} from "@nestjs/common";
import { Prisma, prisma, setResolvedTenantContext, withPlatformUserTransaction, withTenantTransaction } from "@biquedir/database";
import type { IncomingHttpHeaders } from "node:http";
import { EdirValidation, EqubValidation, PlatformValidation } from "@biquedir/validation";
import { generateOrganizationCode } from "./workspace-code.js";
import { approveRegistration } from "../registration/approve-registration.js";
import { enrollCyclePositionOne, carryForwardMembers, carryForwardBylaws, defaultCycleFrequencyForPlan, seedWorkspaceFirstCycle } from "../../equb/workspace/seed-cycle.js";
import { registrationRules } from "../../edir/rules/registration-rules.js";
import { ensureEdirRoleCatalog } from "../roles/officer-roles.js";
import { requirePlatformAdmin } from "../platform-admin.js";
import { assignSubscriptionPlan, createEqubRoundInstallments, renewEdirSubscription } from "../subscription-plans/subscription-assignment.js";
import { assertEqubCycleFrequency, assertEqubCyclePoolAmount, assertEqubPlanPositionLimit, edirSubscriptionPeriod, equbPlanEntitlements, isSubscriptionLapseSuspension } from "../subscription-plans/entitlements.js";
import { edirMemberAddonRate, subscriptionPeriodEnd } from "../subscription-plans/subscription-period.js";
import { notifyPlatformAdmins } from "../notifications/platform-notifications.js";
import { createInAppNotifications, edirOfficerUserIds, equbOfficerUserIds } from "../notifications/in-app.js";
import { queueSms } from "../../comms/emit-sms.js";

type Request = { headers: IncomingHttpHeaders };
type Product = "EDIR" | "EQUB";

function workspaceContact(product: Product, value: unknown) {
  const parsed = product === "EDIR"
    ? EdirValidation.WorkspaceProfileSchema.safeParse(value)
    : EqubValidation.ProfileSchema.safeParse(value);
  if (!parsed.success) return {};
  return {
    description: parsed.data.description,
  };
}

async function activeChairpersonPhone(tx: Prisma.TransactionClient, tenantId: string) {
  const rows = await tx.$queryRaw<{ phone: string | null }[]>`
    SELECT account.phone
    FROM platform.role_assignment assignment
    JOIN platform.role role_ref ON role_ref.role_id = assignment.role_id AND role_ref.status = 'ACTIVE'
    JOIN platform.user_account account ON account.user_id = assignment.user_id AND account.account_status = 'ACTIVE'
    WHERE assignment.tenant_id = ${tenantId}::uuid
      AND role_ref.role_code = 'CHAIRPERSON'
      AND assignment.effective_from <= NOW()
      AND (assignment.effective_to IS NULL OR assignment.effective_to > NOW())
    ORDER BY assignment.effective_from DESC
    LIMIT 1`;
  return rows[0]?.phone ?? undefined;
}

/**
 * Each EDIR's own chairperson: its active member household holding the
 * chairperson office (the current head after a succession). Read from the
 * membership, so it doesn't depend on role-assignment start times.
 */
async function edirChairpersonPhones(tx: Prisma.TransactionClient, tenantId: string) {
  const rows = await tx.$queryRaw<{ workspaceId: string; phone: string | null }[]>`
    SELECT DISTINCT ON (m.edir_workspace_id) m.edir_workspace_id AS "workspaceId", account.phone
    FROM edir.membership m
    JOIN platform.user_account account ON account.user_id = COALESCE(m.current_head_user_id, m.user_id) AND account.account_status = 'ACTIVE'
    WHERE m.tenant_id = ${tenantId}::uuid AND m.member_role = 'CHAIRPERSON' AND m.current_status = 'ACTIVE' AND account.phone IS NOT NULL
    ORDER BY m.edir_workspace_id, m.join_date DESC`;
  return new Map(rows.map((row) => [row.workspaceId, row.phone!]));
}

/** The chairperson phone entered when the EDIR was registered. */
/** Runs `task` for every item with at most `limit` running at once; results keep the input order. */
async function mapWithLimit<T, R>(items: readonly T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function registeredChairpersonPhone(profile: unknown) {
  const administrator = profile && typeof profile === "object" && !Array.isArray(profile) ? (profile as { administrator?: { phone?: unknown } }).administrator : undefined;
  return typeof administrator?.phone === "string" && administrator.phone.trim() ? administrator.phone.trim() : undefined;
}

@Controller("api/platform/workspaces")
export class PlatformWorkspaceManagementController {
  private async actor(request: Request) {
    return requirePlatformAdmin(request.headers);
  }

  private product(value: string): Product {
    if (value !== "EDIR" && value !== "EQUB") throw new BadRequestException("Product must be EDIR or EQUB.");
    return value;
  }

  private validUuid(value: string) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }

  private async createWorkspaceInTenant(
    tx: Prisma.TransactionClient,
    actorUserId: string,
    product: Product,
    tenant: { tenantId: string; name: string; tenantCode: string },
    name: string,
    profile: Prisma.InputJsonValue,
    subscriptionPlanId: string,
    equbBillingMode: "PER_CYCLE" | "PER_ROUND" = "PER_CYCLE",
  ) {
    const { tenantId } = tenant;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${product + "_WORKSPACE:" + tenantId}, 0))::text`;
    const organizationCode = await generateOrganizationCode(tx, product);
    const row = product === "EDIR"
      ? await tx.edirWorkspace.create({ data: { tenantId, name, organizationCode, status: "ACTIVE", profileJson: profile }, select: { edirWorkspaceId: true, name: true, organizationCode: true, status: true, createdAt: true } })
      : await tx.equbWorkspace.create({ data: { tenantId, name, organizationCode, status: "ACTIVE", profileJson: profile }, select: { equbWorkspaceId: true, name: true, organizationCode: true, status: true, createdAt: true } });
    const id = product === "EDIR" ? (row as { edirWorkspaceId: string }).edirWorkspaceId : (row as { equbWorkspaceId: string }).equbWorkspaceId;
    if (product === "EDIR") {
      await ensureEdirRoleCatalog(tx, tenantId);
      await tx.edirRuleVersion.create({
        data: {
          tenantId,
          edirWorkspaceId: id,
          versionNo: 1,
          effectiveFrom: addisInstantDayStart(),
          status: "ACTIVE",
          rulePayload: registrationRules as unknown as Prisma.InputJsonValue,
          createdByUserId: actorUserId,
        },
      });
      await assignSubscriptionPlan(tx, actorUserId, { productCode: "EDIR", tenantId, edirWorkspaceId: id }, subscriptionPlanId);
    } else {
      const defaultFrequency = await defaultCycleFrequencyForPlan(tx, subscriptionPlanId, profile);
      const firstCycleId = await seedWorkspaceFirstCycle(tx, tenantId, id, profile, undefined, defaultFrequency);
      await assignSubscriptionPlan(tx, actorUserId, { productCode: "EQUB", tenantId, equbCycleId: firstCycleId }, subscriptionPlanId, new Date(), { billingMode: equbBillingMode });
    }
    await tx.auditAuditEvent.create({
      data: {
        tenantId,
        actorUserId,
        effectiveActorUserId: actorUserId,
        domain: product,
        resourceType: `${product}_WORKSPACE`,
        resourceId: id,
        action: `${product}_WORKSPACE_CREATED_BY_PLATFORM`,
        correlationId: randomUUID(),
        contextJson: { source: "platform-admin", tenantCode: tenant.tenantCode },
      },
    });
    return {
      id,
      tenantId,
      tenantName: tenant.name,
      tenantCode: tenant.tenantCode,
      name: row.name,
      organizationCode: row.organizationCode ?? undefined,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      ...workspaceContact(product, profile),
      chairpersonPhone: await activeChairpersonPhone(tx, tenantId),
    };
  }

  @Get(":product")
  @Header("Cache-Control", "no-store")
  async list(@Req() request: Request, @Param("product") value: string) {
    await this.actor(request);
    const product = this.product(value);
    const tenantRows = await prisma.platformTenant.findMany({
      select: { tenantId: true, tenantType: true, edirWorkspaceCapacity: true, name: true, tenantCode: true, lifecycleStatus: true },
      orderBy: { name: "asc" },
    });
    const tenants: { tenantId: string; name: string; tenantCode: string; canCreate: boolean; capacity: number | null; workspaceCount: number }[] = [];
    const workspaces: { id: string; tenantId: string; tenantName: string; tenantCode: string; name: string; organizationCode?: string; status: string; createdAt: string; description?: string; chairpersonPhone?: string; suspensionReason?: "SUBSCRIPTION_LAPSED"; subscriptionPlan?: { planId: string; name: string; tierName: string | null; billingInterval: string; priceEtb: string; basePriceEtb: string; additionalMemberCapacity: number; renewalPriceEtb: string | null; startedAt: string; expiresAt: string | null } }[] = [];

    const productTenants = tenantRows.filter((tenant) => tenant.tenantType === product && tenant.lifecycleStatus !== "DECOMMISSIONED");
    const registrationRequestsPromise = prisma.platformRegistrationRequest.findMany({
      where: { productCode: product, status: "PENDING" },
      select: {
        registrationRequestId: true,
        workspaceName: true,
        description: true,
        administratorPhone: true,
        submittedAt: true,
      },
      orderBy: { submittedAt: "desc" },
    });
    // Each tenant needs its own RLS transaction; run a few at a time instead of one after another.
    const tenantResults = await mapWithLimit(productTenants, 4, (tenant) => withTenantTransaction(tenant.tenantId, async (tx) => {
        if (product === "EDIR") {
          const [rows, assignments, memberAddons, addonPricing, chairpersonPhone, chairByWorkspace] = await Promise.all([
            tx.edirWorkspace.findMany({
              where: { tenantId: tenant.tenantId, status: { not: "DECOMMISSIONED" } },
              select: { edirWorkspaceId: true, name: true, organizationCode: true, status: true, createdAt: true, profileJson: true },
              orderBy: { createdAt: "desc" },
            }),
            tx.platformSubscription.findMany({
              where: { tenantId: tenant.tenantId, productCode: "EDIR", status: "ACTIVE", edirWorkspaceId: { not: null } },
              select: { subscriptionId: true, edirWorkspaceId: true, planId: true, billingInterval: true, priceEtb: true, startedAt: true, planSnapshot: true, planRef: { select: { name: true, tierName: true, priceEtb: true } } },
              orderBy: { startedAt: "desc" },
            }),
            tx.platformSubscriptionPlanRequest.findMany({
              where: { tenantId: tenant.tenantId, productCode: "EDIR", requestType: "CAPACITY_ADDON", status: "APPROVED" },
              select: { assignedSubscriptionId: true, memberCapacityAdded: true },
            }),
            tx.platformSubscriptionPricingSettings.findUnique({
              where: { settingId: 1 },
              select: { edirAdditionalMemberMonthlyEtb: true, edirAdditionalMemberYearlyEtb: true },
            }),
            activeChairpersonPhone(tx, tenant.tenantId),
            edirChairpersonPhones(tx, tenant.tenantId),
          ]);
          const planByWorkspace = new Map(assignments.map((item) => {
            const snapshot = item.planSnapshot && typeof item.planSnapshot === "object" && !Array.isArray(item.planSnapshot)
              ? item.planSnapshot as Record<string, unknown>
              : {};
            const carriedMembers = typeof snapshot.additionalMemberCapacity === "number" ? snapshot.additionalMemberCapacity : 0;
            const additionalMemberCapacity = carriedMembers + memberAddons.reduce((sum, addon) => sum + (addon.assignedSubscriptionId === item.subscriptionId ? addon.memberCapacityAdded : 0), 0);
            const memberRate = edirMemberAddonRate(addonPricing, item.billingInterval);
            const renewalPriceEtb = additionalMemberCapacity > 0 && (!memberRate || memberRate.lessThanOrEqualTo(0))
              ? null
              : item.planRef.priceEtb.add((memberRate ?? new Prisma.Decimal(0)).mul(additionalMemberCapacity)).toFixed(2);
            return [item.edirWorkspaceId!, { planId: item.planId, name: item.planRef.name, tierName: item.planRef.tierName, billingInterval: item.billingInterval, priceEtb: item.priceEtb.toFixed(2), basePriceEtb: item.planRef.priceEtb.toFixed(2), additionalMemberCapacity, renewalPriceEtb, startedAt: item.startedAt.toISOString(), expiresAt: subscriptionPeriodEnd(item.startedAt, item.billingInterval)?.toISOString() ?? null }] as const;
          }).reverse());
          return {
            entitled: tenant.lifecycleStatus === "ACTIVE",
            canCreate: tenant.lifecycleStatus === "ACTIVE",
            capacity: tenant.edirWorkspaceCapacity,
            workspaceCount: rows.length,
            rows: rows.map((row) => ({ id: row.edirWorkspaceId, name: row.name, organizationCode: row.organizationCode ?? undefined, status: row.status, ...(isSubscriptionLapseSuspension(row) ? { suspensionReason: "SUBSCRIPTION_LAPSED" as const } : {}), createdAt: row.createdAt.toISOString(), ...workspaceContact("EDIR", row.profileJson), chairpersonPhone: chairByWorkspace.get(row.edirWorkspaceId) ?? registeredChairpersonPhone(row.profileJson) ?? chairpersonPhone, subscriptionPlan: planByWorkspace.get(row.edirWorkspaceId) })),
          };
        }
        const [rows, chairpersonPhone] = await Promise.all([
          tx.equbWorkspace.findMany({
            where: { tenantId: tenant.tenantId, status: { not: "DECOMMISSIONED" } },
            select: { equbWorkspaceId: true, name: true, organizationCode: true, status: true, createdAt: true, profileJson: true },
            orderBy: { createdAt: "desc" },
          }),
          activeChairpersonPhone(tx, tenant.tenantId),
        ]);
        return {
          entitled: tenant.lifecycleStatus === "ACTIVE",
          canCreate: tenant.lifecycleStatus === "ACTIVE",
          capacity: null,
          workspaceCount: rows.length,
          rows: rows.map((row) => ({ id: row.equbWorkspaceId, name: row.name, organizationCode: row.organizationCode ?? undefined, status: row.status, createdAt: row.createdAt.toISOString(), ...workspaceContact("EQUB", row.profileJson), chairpersonPhone: chairpersonPhone ?? registeredChairpersonPhone(row.profileJson) })),
        };
      }));
    productTenants.forEach((tenant, index) => {
      const result = tenantResults[index]!;
      if (result.entitled) tenants.push({ tenantId: tenant.tenantId, name: tenant.name, tenantCode: tenant.tenantCode, canCreate: result.canCreate, capacity: result.capacity, workspaceCount: result.workspaceCount });
      workspaces.push(...result.rows.map((row) => ({ ...row, tenantId: tenant.tenantId, tenantName: tenant.name, tenantCode: tenant.tenantCode })));
    });
    const registrationRequests = await registrationRequestsPromise;
    return {
      tenants,
      workspaces,
      registrationRequests: registrationRequests.map((request) => ({
        id: request.registrationRequestId,
        name: request.workspaceName,
        description: request.description ?? undefined,
        chairpersonPhone: request.administratorPhone,
        status: "PENDING",
        submittedAt: request.submittedAt.toISOString(),
      })),
    };
  }

  @Post(":product/registrations/:requestId/approve")
  @Header("Cache-Control", "no-store")
  async approveRegistrationRequest(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("requestId") requestId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
      throw new BadRequestException("Invalid registration request.");
    }
    const parsed = PlatformValidation.SubscriptionPlanAssignmentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Choose a subscription plan before approving this registration.");
    const registrationName = (await prisma.platformRegistrationRequest.findUnique({ where: { registrationRequestId: requestId }, select: { workspaceName: true } }))?.workspaceName ?? "";
    const result = await withPlatformUserTransaction(actorUserId, (tx) => approveRegistration(tx, actorUserId, product, requestId, parsed.data.planId, parsed.data.billingMode));
    await notifyPlatformAdmins({ eventType: "PLATFORM_REGISTRATION_REVIEWED", product, exceptUserId: actorUserId, payload: { requestId, organizationName: registrationName, decision: "APPROVED" } });
    return result;
  }

  @Patch(":product/registrations/:requestId/status")
  @Header("Cache-Control", "no-store")
  async changeRegistrationStatus(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("requestId") requestId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new BadRequestException("Invalid registration request.");
    if (!body || typeof body !== "object" || (body as Record<string, unknown>).status !== "REJECTED") {
      throw new BadRequestException("A pending registration can only be rejected or approved.");
    }
    const registrationName = (await prisma.platformRegistrationRequest.findUnique({ where: { registrationRequestId: requestId }, select: { workspaceName: true } }))?.workspaceName ?? "";
    const result = await withPlatformUserTransaction(actorUserId, async (tx) => {
      await tx.$queryRaw`SELECT registration_request_id FROM platform.registration_request WHERE registration_request_id=${requestId}::uuid AND product_code=${product} FOR UPDATE`;
      const result = await tx.platformRegistrationRequest.updateMany({
        where: { registrationRequestId: requestId, productCode: product, status: "PENDING" },
        data: { status: "REJECTED", reviewedAt: new Date(), reviewNotes: "Rejected by platform administration.", passwordHash: null },
      });
      if (result.count !== 1) throw new ConflictException("This registration has already been reviewed.");
      await tx.auditAuditEvent.create({
        data: {
          actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: "REGISTRATION_REQUEST", resourceId: requestId,
          action: `${product}_REGISTRATION_REJECTED`, correlationId: randomUUID(),
          contextJson: {},
        },
      });
      return { requestId, status: "REJECTED" };
    });
    await notifyPlatformAdmins({ eventType: "PLATFORM_REGISTRATION_REVIEWED", product, exceptUserId: actorUserId, payload: { requestId, organizationName: registrationName, decision: "REJECTED" } });
    return result;
  }

  @Delete(":product/registrations/:requestId")
  @Header("Cache-Control", "no-store")
  async deletePendingRegistration(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("requestId") requestId: string,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new BadRequestException("Invalid registration request.");
    const registrationName = (await prisma.platformRegistrationRequest.findUnique({ where: { registrationRequestId: requestId }, select: { workspaceName: true } }))?.workspaceName ?? "";
    const result = await withPlatformUserTransaction(actorUserId, async (tx) => {
      await tx.$queryRaw`SELECT registration_request_id FROM platform.registration_request WHERE registration_request_id=${requestId}::uuid AND product_code=${product} FOR UPDATE`;
      const result = await tx.platformRegistrationRequest.deleteMany({
        where: { registrationRequestId: requestId, productCode: product, status: "PENDING" },
      });
      if (result.count !== 1) throw new ConflictException("Only pending registration requests can be deleted.");
      await tx.auditAuditEvent.create({
        data: {
          actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: "REGISTRATION_REQUEST", resourceId: requestId,
          action: `${product}_REGISTRATION_REQUEST_DELETED`, correlationId: randomUUID(),
          contextJson: {},
        },
      });
      return { requestId, deleted: true };
    });
    await notifyPlatformAdmins({ eventType: "PLATFORM_REGISTRATION_DELETED", product, exceptUserId: actorUserId, payload: { requestId, organizationName: registrationName } });
    return result;
  }

  @Post(":product/workspaces/:tenantId/:workspaceId/subscription")
  @Header("Cache-Control", "no-store")
  async assignEdirWorkspaceSubscription(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    if (this.product(value) !== "EDIR") throw new BadRequestException("Workspace-level subscription assignment applies only to EDIR. EQUB subscriptions are assigned per cycle.");
    if (!this.validUuid(tenantId) || !this.validUuid(workspaceId)) throw new BadRequestException("Invalid EDIR workspace.");
    const parsed = PlatformValidation.SubscriptionPlanAssignmentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Choose an active monthly or yearly EDIR plan.");
    const result = await withTenantTransaction(tenantId, async (tx) => {
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspaceId}::uuid FOR UPDATE`;
      const workspace = await tx.edirWorkspace.findFirst({
        where: { tenantId, edirWorkspaceId: workspaceId, status: { not: "DECOMMISSIONED" } },
        select: { edirWorkspaceId: true },
      });
      if (!workspace) throw new NotFoundException("EDIR workspace not found.");
      const { assignment, plan } = await assignSubscriptionPlan(
        tx,
        actorUserId,
        { productCode: "EDIR", tenantId, edirWorkspaceId: workspaceId },
        parsed.data.planId,
        new Date(),
      );
      await createInAppNotifications(tx, { tenantId, workspaceId, eventType: "EDIR_PLAN_UPDATED", userIds: await edirOfficerUserIds(tx, tenantId, workspaceId), payload: { planName: plan.name, expiresAt: subscriptionPeriodEnd(assignment.startedAt, assignment.billingInterval)?.toISOString() ?? null, renewed: false } });
      return {
        workspaceId,
        subscriptionPlan: {
          planId: plan.planId,
          name: plan.name,
          tierName: plan.tierName,
          billingInterval: assignment.billingInterval,
          priceEtb: assignment.priceEtb.toFixed(2),
          startedAt: assignment.startedAt.toISOString(),
          expiresAt: subscriptionPeriodEnd(assignment.startedAt, assignment.billingInterval)?.toISOString() ?? null,
        },
      };
    });
    await notifyPlatformAdmins({ eventType: "PLATFORM_PLAN_ASSIGNED", product: "EDIR", tenantId, workspaceId, exceptUserId: actorUserId, payload: { organizationName: await this.organizationName("EDIR", tenantId, workspaceId), planName: result.subscriptionPlan.name, expiresAt: result.subscriptionPlan.expiresAt, renewed: false } });
    return result;
  }

  /** Renews an EDIR's current plan for another billing period (see renewEdirSubscription). */
  @Post(":product/workspaces/:tenantId/:workspaceId/subscription/renew")
  @Header("Cache-Control", "no-store")
  async renewEdirWorkspaceSubscription(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
  ) {
    const actorUserId = await this.actor(request);
    if (this.product(value) !== "EDIR") throw new BadRequestException("Plan renewal applies only to EDIR. EQUB plans cover one cycle.");
    if (!this.validUuid(tenantId) || !this.validUuid(workspaceId)) throw new BadRequestException("Invalid EDIR workspace.");
    const result = await withTenantTransaction(tenantId, async (tx) => {
      const workspace = await tx.edirWorkspace.findFirst({
        where: { tenantId, edirWorkspaceId: workspaceId, status: { not: "DECOMMISSIONED" } },
        select: { edirWorkspaceId: true },
      });
      if (!workspace) throw new NotFoundException("EDIR workspace not found.");
      const renewal = await renewEdirSubscription(tx, actorUserId, tenantId, workspaceId);
      const { assignment, plan } = renewal;
      await createInAppNotifications(tx, { tenantId, workspaceId, eventType: "EDIR_PLAN_UPDATED", userIds: await edirOfficerUserIds(tx, tenantId, workspaceId), payload: { planName: plan.name, expiresAt: subscriptionPeriodEnd(assignment.startedAt, assignment.billingInterval)?.toISOString() ?? null, renewed: true } });
      return {
        workspaceId,
        subscriptionPlan: {
          planId: plan.planId,
          name: plan.name,
          tierName: plan.tierName,
          billingInterval: assignment.billingInterval,
          priceEtb: assignment.priceEtb.toFixed(2),
          basePriceEtb: renewal.basePriceEtb,
          additionalMemberCapacity: renewal.additionalMemberCapacity,
          renewalPriceEtb: renewal.renewalPriceEtb,
          startedAt: assignment.startedAt.toISOString(),
          expiresAt: subscriptionPeriodEnd(assignment.startedAt, assignment.billingInterval)?.toISOString() ?? null,
        },
      };
    });
    await notifyPlatformAdmins({ eventType: "PLATFORM_SUBSCRIPTION_RENEWED", product: "EDIR", tenantId, workspaceId, exceptUserId: actorUserId, payload: { organizationName: await this.organizationName("EDIR", tenantId, workspaceId), planName: result.subscriptionPlan.name, expiresAt: result.subscriptionPlan.expiresAt, renewed: true } });
    return result;
  }

  @Patch(":product/workspaces/:tenantId/:workspaceId/status")
  @Header("Cache-Control", "no-store")
  async changeWorkspaceStatus(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!this.validUuid(tenantId) || !this.validUuid(workspaceId)) throw new BadRequestException("Invalid organization.");
    const status = body && typeof body === "object" ? (body as Record<string, unknown>).status : undefined;
    if (status !== "ACTIVE" && status !== "SUSPENDED") throw new BadRequestException("Status must be ACTIVE or SUSPENDED.");
    const result = await withTenantTransaction(tenantId, async (tx) => {
      let currentStatus: string | undefined;
      if (product === "EDIR") {
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspaceId}::uuid FOR UPDATE`;
        currentStatus = (await tx.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId }, select: { status: true } }))?.status;
      } else {
        await tx.$queryRaw`SELECT equb_workspace_id FROM equb.workspace WHERE tenant_id=${tenantId}::uuid AND equb_workspace_id=${workspaceId}::uuid FOR UPDATE`;
        currentStatus = (await tx.equbWorkspace.findFirst({ where: { tenantId, equbWorkspaceId: workspaceId }, select: { status: true } }))?.status;
      }
      if (!currentStatus) throw new NotFoundException("Organization not found.");
      if (currentStatus === "DECOMMISSIONED") throw new ConflictException("A deleted organization cannot be reactivated.");
      if (currentStatus === status) throw new ConflictException(`Organization is already ${status.toLowerCase()}.`);
      if (product === "EDIR" && status === "ACTIVE" && (await edirSubscriptionPeriod(tx, tenantId, workspaceId))?.lapsed) {
        // Activating without a current plan would only be undone by the lapse scheduler.
        throw new ConflictException("This EDIR's subscription plan has lapsed. Renew the plan or assign a new one; that reactivates the EDIR.");
      }
      if (product === "EDIR" && status === "ACTIVE") {
        const activeRule = await tx.edirRuleVersion.findFirst({
          where: { tenantId, edirWorkspaceId: workspaceId, status: "ACTIVE" },
          select: { edirRuleVersionId: true },
        });
        if (!activeRule && currentStatus === "SETUP") {
          const versions = await tx.edirRuleVersion.count({ where: { tenantId, edirWorkspaceId: workspaceId } });
          if (versions) throw new ConflictException("This EDIR has historical rules but no active rule version. Resolve its registration rules before activation.");
          await tx.edirRuleVersion.create({
            data: {
              tenantId, edirWorkspaceId: workspaceId, versionNo: 1, effectiveFrom: addisInstantDayStart(), status: "ACTIVE",
              rulePayload: registrationRules as unknown as Prisma.InputJsonValue,
              createdByUserId: actorUserId,
            },
          });
        } else if (!activeRule) {
          throw new ConflictException("This EDIR has no active registration rules and cannot be reactivated.");
        }
      }
      if (product === "EDIR") await tx.edirWorkspace.update({ where: { edirWorkspaceId: workspaceId }, data: { status: status as string, updatedAt: new Date() } });
      else await tx.equbWorkspace.update({ where: { equbWorkspaceId: workspaceId }, data: { status: status as string, updatedAt: new Date() } });
      await tx.auditAuditEvent.create({
        data: {
          tenantId, actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: `${product}_WORKSPACE`, resourceId: workspaceId,
          action: `${product}_WORKSPACE_${status}`, correlationId: randomUUID(),
          contextJson: { priorStatus: currentStatus, status },
        },
      });
      return { tenantId, workspaceId, status };
    });
    await notifyPlatformAdmins({ eventType: "PLATFORM_WORKSPACE_STATUS_CHANGED", product, tenantId, workspaceId, exceptUserId: actorUserId, payload: { organizationName: await this.organizationName(product, tenantId, workspaceId), status: result.status } });
    return result;
  }

  @Delete(":product/workspaces/:tenantId/:workspaceId")
  @Header("Cache-Control", "no-store")
  async deleteWorkspace(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!this.validUuid(tenantId) || !this.validUuid(workspaceId)) throw new BadRequestException("Invalid organization.");
    const deletedName = await this.organizationName(product, tenantId, workspaceId);
    const result = await withTenantTransaction(tenantId, async (tx) => {
      // This is a platform-admin action operating on tenant-owned rows. Keep both
      // scopes set so workspace RLS and platform audit attribution are satisfied.
      await setResolvedTenantContext(tx, tenantId, actorUserId);
      await tx.$queryRaw`SELECT tenant_id FROM platform.tenant WHERE tenant_id=${tenantId}::uuid FOR UPDATE`;
      const tenant = await tx.platformTenant.findFirst({ where: { tenantId, tenantType: product }, select: { lifecycleStatus: true } });
      if (!tenant) throw new NotFoundException("Organization not found.");
      let currentStatus: string | undefined;
      if (product === "EDIR") {
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspaceId}::uuid FOR UPDATE`;
        currentStatus = (await tx.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId }, select: { status: true } }))?.status;
      } else {
        await tx.$queryRaw`SELECT equb_workspace_id FROM equb.workspace WHERE tenant_id=${tenantId}::uuid AND equb_workspace_id=${workspaceId}::uuid FOR UPDATE`;
        currentStatus = (await tx.equbWorkspace.findFirst({ where: { tenantId, equbWorkspaceId: workspaceId }, select: { status: true } }))?.status;
      }
      if (!currentStatus) throw new NotFoundException("Organization not found.");
      if (currentStatus === "DECOMMISSIONED") throw new ConflictException("Organization is already deleted.");
      if (product === "EQUB" && currentStatus === "ACTIVE") {
        throw new ConflictException("An active EQUB cannot be deleted.");
      }
      if (product === "EDIR") {
        await tx.edirWorkspace.update({ where: { edirWorkspaceId: workspaceId }, data: { status: "DECOMMISSIONED", updatedAt: new Date() } });
      } else {
        await tx.equbWorkspace.update({ where: { equbWorkspaceId: workspaceId }, data: { status: "DECOMMISSIONED", updatedAt: new Date() } });
      }
      const remainingWorkspaces = product === "EDIR"
        ? await tx.edirWorkspace.count({ where: { tenantId, status: { not: "DECOMMISSIONED" } } })
        : await tx.equbWorkspace.count({ where: { tenantId, status: { not: "DECOMMISSIONED" } } });
      const tenantDecommissioned = remainingWorkspaces === 0;
      if (tenantDecommissioned) {
        await tx.platformTenant.update({ where: { tenantId }, data: { lifecycleStatus: "DECOMMISSIONED", updatedAt: new Date() } });
      }
      await tx.auditAuditEvent.create({
        data: {
          tenantId, actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: `${product}_WORKSPACE`, resourceId: workspaceId,
          action: `${product}_WORKSPACE_DECOMMISSIONED`, correlationId: randomUUID(),
          contextJson: { priorStatus: currentStatus, tenantDecommissioned, remainingWorkspaces },
        },
      });
      return { tenantId, workspaceId, deleted: true, removedFromDirectory: true };
    });
    await notifyPlatformAdmins({ eventType: "PLATFORM_WORKSPACE_DELETED", product, tenantId, workspaceId, exceptUserId: actorUserId, payload: { organizationName: deletedName } });
    return result;
  }

  @Patch(":product/entitlements/:tenantId")
  @Header("Cache-Control", "no-store")
  async updateEdirCapacity(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    if (this.product(value) !== "EDIR") throw new BadRequestException("Capacity can only be configured for EDIR.");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) throw new BadRequestException("Invalid organization.");
    if (!body || typeof body !== "object") throw new BadRequestException();
    const capacity = (body as Record<string, unknown>).capacity;
    if (typeof capacity !== "number" || !Number.isSafeInteger(capacity) || capacity < 0 || capacity > 100000) {
      throw new BadRequestException("Capacity must be a whole number between 0 and 100,000.");
    }

    return withTenantTransaction(tenantId, async (tx) => {
      const now = new Date();
      const tenant = await tx.platformTenant.findFirst({
        where: { tenantId, tenantType: "EDIR", lifecycleStatus: "ACTIVE" },
        select: { tenantId: true, tenantCode: true, edirWorkspaceCapacity: true },
      });
      if (!tenant) throw new BadRequestException("The selected organization is not an active EDIR tenant.");

      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"EDIR_WORKSPACE:" + tenantId}, 0))::text`;
      const workspaceCount = await tx.edirWorkspace.count({ where: { tenantId } });
      if (capacity < workspaceCount) {
        throw new ConflictException(`Capacity cannot be lower than the ${workspaceCount} existing EDIR workspace(s).`);
      }
      await tx.platformTenant.update({
        where: { tenantId },
        data: { edirWorkspaceCapacity: capacity },
      });
      await tx.auditAuditEvent.create({
        data: {
          tenantId,
          actorUserId,
          effectiveActorUserId: actorUserId,
          domain: "PLATFORM",
          resourceType: "TENANT",
          resourceId: tenantId,
          action: "EDIR_WORKSPACE_CAPACITY_CHANGED",
          correlationId: randomUUID(),
          contextJson: { tenantCode: tenant.tenantCode, capacity, workspaceCount },
        },
      });
      return { tenantId, capacity, workspaceCount };
    });
  }

  @Post(":product")
  @Header("Cache-Control", "no-store")
  async create(
    @Req() request: Request,
    @Param("product") value: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!body || typeof body !== "object") throw new BadRequestException();
    const input = body as Record<string, unknown>;
    const tenantId = typeof input.tenantId === "string" ? input.tenantId : "";
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const planSelection = PlatformValidation.SubscriptionPlanAssignmentSchema.safeParse({ planId: input.planId, billingMode: input.billingMode });
    if (!planSelection.success) throw new BadRequestException("Choose an active subscription plan before creating this organization.");
    if (tenantId && !this.validUuid(tenantId)) {
      throw new BadRequestException("Choose an organization and enter a name between 2 and 200 characters.");
    }
    const parsed = product === "EDIR"
      ? EdirValidation.WorkspaceCreate.safeParse({ name, profile: input.profile })
      : EqubValidation.CreateWorkspaceSchema.safeParse({ name, profile: input.profile });
    if (!parsed.success) throw new BadRequestException(`${product} and admin names must be 2-200 characters. Phone must use 09/07 plus 8 digits, or +2517/+2519 plus 8 digits. Description is optional and limited to 1000 characters.`);
    const profile = parsed.data.profile;

    if (tenantId) {
      return withTenantTransaction(tenantId, async (tx) => {
        const tenant = await tx.platformTenant.findFirst({
          where: { tenantId, tenantType: product, lifecycleStatus: "ACTIVE" },
          select: { tenantId: true, tenantType: true, name: true, tenantCode: true },
        });
        if (!tenant) throw new BadRequestException(`The selected organization is not an active ${product} tenant.`);
        return this.createWorkspaceInTenant(tx, actorUserId, product, tenant, name, profile, planSelection.data.planId, planSelection.data.billingMode);
      });
    }

    const profileDetails = profile as { description?: string; administrator?: { name?: string; phone?: string } };
    const administratorPhone = profileDetails.administrator?.phone;
    if (!administratorPhone) throw new BadRequestException("Enter the chairperson's phone number.");
    return withPlatformUserTransaction(actorUserId, async (tx) => {
      // Use the same approval provisioning path as a submitted registration.
      // This links the secretary's account, grants tenant access, assigns the
      // officer role, creates the tenant/workspace and seeds the first EQUB cycle.
      const registration = await tx.platformRegistrationRequest.create({
        data: {
          productCode: product,
          workspaceName: name,
          description: profileDetails.description ?? null,
          administratorName: profileDetails.administrator?.name || null,
          administratorPhone,
        },
        select: { registrationRequestId: true },
      });
      return approveRegistration(tx, actorUserId, product, registration.registrationRequestId, planSelection.data.planId, planSelection.data.billingMode);
    });
  }

  @Get(":product/tenants/:tenantId/cycles")
  @Header("Cache-Control", "no-store")
  async tenantCycles(@Req() request: Request, @Param("product") value: string, @Param("tenantId") tenantId: string) {
    await this.actor(request);
    if (this.product(value) !== "EQUB") throw new BadRequestException("Cycles apply only to EQUB.");
    if (!this.validUuid(tenantId)) throw new BadRequestException("Invalid organization.");
    return withTenantTransaction(tenantId, async (tx) => {
      const cycles = await tx.$queryRaw<Array<{ equbCycleId: string; name: string; lifecycleStatus: string; equbWorkspaceId: string; workspaceName: string; startsOn: Date | null; endsOn: Date | null; createdAt: Date; contributionAmount: string | null; maximumPositions: number | null; activePositions: number; participantCount: number; chairpersonName: string | null; chairpersonPhone: string | null; finishedRounds: number; collectionRoundsTotal: number; currentCollectionRound: number | null; subscriptionId: string | null; subscriptionPlanName: string | null; subscriptionTierName: string | null; billingInterval: string | null; billingMode: string | null; priceEtb: string | null }>>`
        SELECT cy.equb_cycle_id AS "equbCycleId", cy.name, cy.lifecycle_status AS "lifecycleStatus",
          cy.equb_workspace_id AS "equbWorkspaceId", w.name AS "workspaceName",
          cy.starts_on AS "startsOn", cy.ends_on AS "endsOn", cy.created_at AS "createdAt",
          sa.subscription_id AS "subscriptionId", sa.plan_snapshot->>'name' AS "subscriptionPlanName", sa.plan_snapshot->>'tierName' AS "subscriptionTierName",
          sa.billing_interval AS "billingInterval", sa.billing_mode AS "billingMode", sa.price_etb::text AS "priceEtb",
          settings.contribution_amount AS "contributionAmount", settings.maximum_positions AS "maximumPositions",
          COALESCE(roster.active_positions, 0)::int AS "activePositions",
          COALESCE(roster.participant_count, 0)::int AS "participantCount",
          chairperson.name AS "chairpersonName", chairperson.phone AS "chairpersonPhone",
          COALESCE(progress.finished_rounds, 0)::int AS "finishedRounds",
          COALESCE(progress.rounds_total, 0)::int AS "collectionRoundsTotal",
          progress.current_round AS "currentCollectionRound"
        FROM equb.cycle cy
        JOIN equb.workspace w ON w.equb_workspace_id = cy.equb_workspace_id
        LEFT JOIN platform.subscription_assignment sa ON sa.equb_cycle_id = cy.equb_cycle_id AND sa.status = 'ACTIVE'
        LEFT JOIN LATERAL (
          SELECT contribution_amount::text AS contribution_amount,
            NULLIF(rule_payload->>'memberCapacity', '')::int AS maximum_positions
          FROM equb.cycle_rule_snapshot
          WHERE tenant_id = cy.tenant_id AND equb_cycle_id = cy.equb_cycle_id
          ORDER BY version_no DESC LIMIT 1
        ) settings ON true
        LEFT JOIN LATERAL (
          SELECT count(*) FILTER (WHERE current_status = 'ACTIVE')::int AS active_positions,
            count(DISTINCT user_id) FILTER (WHERE current_status = 'ACTIVE')::int AS participant_count
          FROM equb.cycle_participation
          WHERE tenant_id = cy.tenant_id AND equb_cycle_id = cy.equb_cycle_id
        ) roster ON true
        LEFT JOIN LATERAL (
          SELECT concat_ws(' ', account.given_name, account.father_name, account.grandfather_name) AS name,
            account.phone
          FROM platform.role_assignment assignment
          JOIN platform.role role_ref ON role_ref.role_id = assignment.role_id AND role_ref.status = 'ACTIVE'
          JOIN platform.user_account account ON account.user_id = assignment.user_id AND account.account_status = 'ACTIVE'
          WHERE assignment.tenant_id = cy.tenant_id AND role_ref.role_code = 'CHAIRPERSON'
            AND assignment.effective_from <= NOW()
            AND (assignment.effective_to IS NULL OR assignment.effective_to > NOW())
          ORDER BY assignment.effective_from DESC
          LIMIT 1
        ) chairperson ON true
        LEFT JOIN LATERAL (
          SELECT count(*) FILTER (WHERE round_progress.outstanding = 0)::int AS finished_rounds,
            count(*)::int AS rounds_total,
            min(round_progress.round_no) FILTER (WHERE round_progress.outstanding > 0)::int AS current_round
          FROM (
            SELECT si.due_session_no AS round_no,
              sum(GREATEST(si.amount - COALESCE(payment.amount, 0), 0)) AS outstanding
            FROM equb.contribution_schedule_item si
            JOIN equb.cycle_participation cp
              ON cp.cycle_participation_id = si.cycle_participation_id
              AND cp.tenant_id = si.tenant_id AND cp.current_status = 'ACTIVE'
            LEFT JOIN LATERAL (
              SELECT sum(a.allocated_amount) AS amount
              FROM finance.payment_allocation a
              JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
              WHERE a.tenant_id = si.tenant_id
                AND a.obligation_identity_id = si.obligation_identity_id
                AND pay.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
            ) payment ON true
            WHERE si.tenant_id = cy.tenant_id AND si.equb_cycle_id = cy.equb_cycle_id
              AND si.status NOT IN ('CANCELLED', 'VOID')
            GROUP BY si.due_session_no
          ) round_progress
        ) progress ON true
        WHERE cy.tenant_id = ${tenantId}::uuid
        ORDER BY cy.created_at DESC`;
      const subscriptionIds = cycles.flatMap((cycle) => cycle.subscriptionId ? [cycle.subscriptionId] : []);
      const installments = subscriptionIds.length ? await tx.platformSubscriptionInstallment.findMany({
        where: { tenantId, subscriptionId: { in: subscriptionIds } },
        orderBy: { installmentNo: "asc" },
        select: { installmentId: true, subscriptionId: true, installmentNo: true, amountEtb: true, dueAfterRound: true, dueAt: true, status: true, paidAt: true, paymentReference: true, notes: true, paymentMethod: true, paymentDate: true, evidenceFileId: true, submittedAt: true, submittedByUserId: true, submittedByRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, reviewedAt: true, reviewNote: true },
      }) : [];
      const installmentsBySubscription = new Map<string, typeof installments>();
      for (const installment of installments) installmentsBySubscription.set(installment.subscriptionId, [...(installmentsBySubscription.get(installment.subscriptionId) ?? []), installment]);
      return { cycles: cycles.map((cycle) => ({
        ...cycle,
        priceEtb: cycle.priceEtb,
        startsOn: cycle.startsOn?.toISOString() ?? null,
        endsOn: cycle.endsOn?.toISOString() ?? null,
        createdAt: cycle.createdAt.toISOString(),
        installments: cycle.subscriptionId ? (installmentsBySubscription.get(cycle.subscriptionId) ?? []).map((installment) => ({
          ...installment,
          submittedByName: [installment.submittedByRef?.givenName, installment.submittedByRef?.fatherName, installment.submittedByRef?.grandfatherName].filter(Boolean).join(' ') || null,
          amountEtb: installment.amountEtb.toFixed(2),
          dueAt: installment.dueAt?.toISOString() ?? null,
          paidAt: installment.paidAt?.toISOString() ?? null,
        })) : [],
      })) };
    });
  }

  @Post(":product/subscriptions/:subscriptionId/installments/:installmentId/review")
  @Header("Cache-Control", "no-store")
  async reviewEqubSubscriptionInstallment(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("subscriptionId") subscriptionId: string,
    @Param("installmentId") installmentId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    if (this.product(value) !== "EQUB") throw new BadRequestException("Round installments apply only to EQUB.");
    if (!this.validUuid(subscriptionId) || !this.validUuid(installmentId)) throw new BadRequestException("Invalid installment.");
    const input = body && typeof body === "object" ? body as Record<string, unknown> : {};
    const decision = input.decision === "APPROVE" ? "APPROVE" : input.decision === "REJECT" ? "REJECT" : null;
    const reviewNote = typeof input.reviewNote === "string" ? input.reviewNote.trim() : "";
    if (!decision) throw new BadRequestException("Choose approve or reject.");
    if (reviewNote.length > 500) throw new BadRequestException("Review note is too long.");
    const existing = await prisma.platformSubscriptionInstallment.findFirst({
      where: { installmentId, subscriptionId, status: "SUBMITTED", subscriptionRef: { is: { productCode: "EQUB", billingMode: "PER_ROUND" } } },
      select: {
        tenantId: true,
        subscriptionRef: {
          select: {
            equbCycleId: true,
            equbCycleRef: { select: { equbWorkspaceId: true, name: true } },
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("This payment is not currently due or has already been recorded.");
    const cycleId = existing.subscriptionRef.equbCycleId;
    if (!cycleId) throw new ConflictException("This EQUB subscription payment has no cycle scope.");
    return withTenantTransaction(existing.tenantId, async (tx) => {
      // Use the same cycle -> installment lock order as round generation and
      // schedule recalculation to avoid a review/generation deadlock.
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${existing.tenantId}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT installment_id FROM platform.subscription_installment WHERE tenant_id=${existing.tenantId}::uuid AND installment_id=${installmentId}::uuid FOR UPDATE`;
      const changed = await tx.platformSubscriptionInstallment.updateMany({
        where: { tenantId: existing.tenantId, subscriptionId, installmentId, status: "SUBMITTED" },
        data: decision === "APPROVE"
          ? { status: "PAID", paidAt: new Date(), paidByUserId: actorUserId, reviewedAt: new Date(), reviewedByUserId: actorUserId, reviewNote: reviewNote || null }
          : { status: "REJECTED", reviewedAt: new Date(), reviewedByUserId: actorUserId, reviewNote: reviewNote || null },
      });
      if (changed.count !== 1) throw new ConflictException("This payment has already been recorded.");
      const installment = await tx.platformSubscriptionInstallment.findFirstOrThrow({ where: { tenantId: existing.tenantId, installmentId } });
      await tx.auditAuditEvent.create({
        data: {
          tenantId: existing.tenantId, actorUserId, effectiveActorUserId: actorUserId,
          domain: "PLATFORM", resourceType: "SUBSCRIPTION_INSTALLMENT", resourceId: installmentId,
          action: decision === "APPROVE" ? "EQUB_SUBSCRIPTION_INSTALLMENT_APPROVED" : "EQUB_SUBSCRIPTION_INSTALLMENT_REJECTED", correlationId: randomUUID(),
          contextJson: { subscriptionId, installmentNo: installment.installmentNo, amountEtb: installment.amountEtb.toFixed(2), paymentReference: installment.paymentReference, paymentMethod: installment.paymentMethod, reviewNote: reviewNote || null },
        },
      });
      if (decision === "APPROVE" && installment.submittedByUserId) {
        const submitter = await tx.platformUserAccount.findFirst({
          where: { userId: installment.submittedByUserId, accountStatus: "ACTIVE", phone: { not: null } },
          select: { userId: true, phone: true },
        });
        if (submitter?.phone && cycleId) {
          await queueSms(tx, {
            tenantId: existing.tenantId,
            sourceDomain: "EQUB",
            equbCycleId: cycleId,
            sourceEntityType: "EQUB_SUBSCRIPTION_INSTALLMENT",
            sourceEntityId: installmentId,
            eventType: "EQUB_SUBSCRIPTION_INSTALLMENT_APPROVED",
            subject: "EQUB subscription payment approved",
            message: `Subscription payment approved for Round ${installment.installmentNo}. Amount: ETB ${installment.amountEtb.toFixed(2)}.`,
            recipients: [{ userId: submitter.userId, phone: submitter.phone, roleContext: "EQUB_OFFICER" }],
            createdByUserId: actorUserId,
            extraPayload: { subscriptionId, installmentNo: installment.installmentNo, amount: installment.amountEtb.toFixed(2), currency: "ETB" },
            templateVariables: { installmentNo: installment.installmentNo, amount: installment.amountEtb.toFixed(2), currency: "ETB", cycleName: existing.subscriptionRef.equbCycleRef?.name ?? "EQUB" },
          });
        }
      }
      const cycle = existing.subscriptionRef.equbCycleRef;
      if (cycle) {
        const activePositions = await tx.equbCycleParticipation.count({
          where: { tenantId: existing.tenantId, equbCycleId: cycleId, currentStatus: "ACTIVE" },
        });
        if (activePositions > 0) await createEqubRoundInstallments(tx, existing.tenantId, cycleId, activePositions, new Date());
        await createInAppNotifications(tx, {
          tenantId: existing.tenantId,
          sourceDomain: "EQUB",
          workspaceId: cycle.equbWorkspaceId,
          eventType: decision === "APPROVE" ? "EQUB_SUBSCRIPTION_INSTALLMENT_APPROVED" : "EQUB_SUBSCRIPTION_INSTALLMENT_REJECTED",
          userIds: await equbOfficerUserIds(tx, existing.tenantId, cycle.equbWorkspaceId),
          payload: {
            cycleId,
            cycleName: cycle.name,
            installmentNo: installment.installmentNo,
            amountEtb: installment.amountEtb.toFixed(2),
            reviewNote: reviewNote || null,
          },
        });
      }
      return { installmentId, status: decision === "APPROVE" ? "PAID" : "REJECTED", reviewedAt: new Date().toISOString() };
    });
  }

  @Patch(":product/subscriptions/:subscriptionId/billing-mode")
  @Header("Cache-Control", "no-store")
  async changeEqubSubscriptionBillingMode(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("subscriptionId") subscriptionId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    if (this.product(value) !== "EQUB") throw new BadRequestException("This billing option applies only to EQUB.");
    if (!this.validUuid(subscriptionId)) throw new BadRequestException("Invalid subscription.");
    const billingMode = body && typeof body === "object" ? (body as Record<string, unknown>).billingMode : undefined;
    if (billingMode !== "PER_CYCLE" && billingMode !== "PER_ROUND") throw new BadRequestException("Choose per-cycle or per-round billing.");
    const existing = await prisma.platformSubscription.findFirst({
      where: { subscriptionId, productCode: "EQUB", status: "ACTIVE" },
      select: { tenantId: true, equbCycleId: true, billingMode: true },
    });
    if (!existing?.equbCycleId) throw new NotFoundException("Active EQUB subscription not found.");
    // Capture after the guard so the type is a plain string inside the transaction closure,
    // where TypeScript no longer carries the property narrowing from the check above.
    const equbCycleId = existing.equbCycleId;
    return withTenantTransaction(existing.tenantId, async (tx) => {
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${existing.tenantId}::uuid AND equb_cycle_id=${equbCycleId}::uuid FOR UPDATE`;
      const cycle = await tx.equbCycle.findFirst({ where: { tenantId: existing.tenantId, equbCycleId }, select: { lifecycleStatus: true } });
      if (!cycle || cycle.lifecycleStatus !== "READY") throw new ConflictException("Billing can only be changed before the cycle is activated.");
      const installmentCount = await tx.platformSubscriptionInstallment.count({ where: { tenantId: existing.tenantId, subscriptionId } });
      if (installmentCount > 0) throw new ConflictException("Billing cannot be changed after the installment schedule is created.");
      const generatedRounds = await tx.equbContributionScheduleItem.count({
        where: { tenantId: existing.tenantId, equbCycleId },
      });
      if (generatedRounds > 0) throw new ConflictException("Billing cannot be changed after a saving round has been generated.");
      const updated = await tx.platformSubscription.update({ where: { subscriptionId }, data: { billingMode } });
      await tx.auditAuditEvent.create({
        data: {
          tenantId: existing.tenantId, actorUserId, effectiveActorUserId: actorUserId,
          domain: "PLATFORM", resourceType: "SUBSCRIPTION_ASSIGNMENT", resourceId: subscriptionId,
          action: "EQUB_SUBSCRIPTION_BILLING_MODE_CHANGED", correlationId: randomUUID(),
          contextJson: { previousBillingMode: existing.billingMode, newBillingMode: billingMode, cycleId: existing.equbCycleId },
        },
      });
      return { subscriptionId, billingMode: updated.billingMode };
    });
  }

  @Patch(":product/tenants/:tenantId/cycles/:cycleId/status")
  @Header("Cache-Control", "no-store")
  async setCycleStatus(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Param("cycleId") cycleId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    if (this.product(value) !== "EQUB") throw new BadRequestException("Cycles apply only to EQUB.");
    if (!this.validUuid(tenantId) || !this.validUuid(cycleId)) throw new BadRequestException("Invalid cycle.");
    const status = body && typeof body === "object" ? (body as Record<string, unknown>).status : undefined;
    if (status !== "ACTIVE" && status !== "SUSPENDED") throw new BadRequestException("Status must be ACTIVE or SUSPENDED.");
    return withTenantTransaction(tenantId, async (tx) => {
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenantId}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      const cycle = await tx.equbCycle.findFirst({ where: { tenantId, equbCycleId: cycleId }, select: { lifecycleStatus: true, equbWorkspaceId: true } });
      if (!cycle) throw new NotFoundException("Cycle not found.");
      if (status === "SUSPENDED" && cycle.lifecycleStatus !== "ACTIVE") throw new ConflictException("Only an active cycle can be suspended.");
      if (status === "ACTIVE" && cycle.lifecycleStatus !== "SUSPENDED") throw new ConflictException("Only a suspended cycle can be resumed.");
      await tx.equbCycle.update({ where: { equbCycleId: cycleId }, data: { lifecycleStatus: status } });
      await tx.auditAuditEvent.create({
        data: {
          tenantId, actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: "EQUB_CYCLE", resourceId: cycleId,
          action: status === "SUSPENDED" ? "EQUB_CYCLE_SUSPENDED" : "EQUB_CYCLE_RESUMED", correlationId: randomUUID(),
          contextJson: { workspaceId: cycle.equbWorkspaceId, priorStatus: cycle.lifecycleStatus },
        },
      });
      return { cycleId, status };
    });
  }

  @Get(":product/cycle-requests")
  @Header("Cache-Control", "no-store")
  async listCycleRequests(
    @Req() request: Request,
    @Param("product") value: string,
    @Query("tenantId") requestedTenantId?: string,
    @Query("workspaceId") requestedWorkspaceId?: string,
    @Query("status") requestedStatus?: string,
  ) {
    await this.actor(request);
    if (this.product(value) !== "EQUB") throw new BadRequestException("Cycle requests apply only to EQUB.");
    if (requestedTenantId && !this.validUuid(requestedTenantId)) throw new BadRequestException("Invalid tenant.");
    if (requestedWorkspaceId && !this.validUuid(requestedWorkspaceId)) throw new BadRequestException("Invalid EQUB workspace.");
    const status = requestedStatus ?? "PENDING";
    if (!["ALL", "PENDING", "APPROVED", "REJECTED"].includes(status)) throw new BadRequestException("Invalid request status.");
    const tenantRows = await prisma.platformTenant.findMany({
      where: { tenantType: "EQUB", lifecycleStatus: "ACTIVE", ...(requestedTenantId ? { tenantId: requestedTenantId } : {}) },
      select: { tenantId: true, name: true, tenantCode: true },
      orderBy: { name: "asc" },
    });
    const requests: Array<{ id: string; tenantId: string; tenantName: string; workspaceId: string; workspaceName: string; status: string; requestedAt: string; reviewedAt?: string; reviewNote?: string; createdCycleId?: string; predecessorCycleId?: string }> = [];
    for (const tenant of tenantRows) {
      const rows = await withTenantTransaction(tenant.tenantId, (tx) =>
        tx.equbCycleRequest.findMany({
          where: { tenantId: tenant.tenantId, ...(requestedWorkspaceId ? { equbWorkspaceId: requestedWorkspaceId } : {}), ...(status !== "ALL" ? { status } : {}) },
          orderBy: { requestedAt: "desc" },
          select: { equbCycleRequestId: true, equbWorkspaceId: true, status: true, requestedAt: true, reviewedAt: true, reviewNote: true, createdCycleId: true, predecessorCycleId: true, equbWorkspaceRef: { select: { name: true } } },
        }));
      for (const row of rows) {
        requests.push({
          id: row.equbCycleRequestId, tenantId: tenant.tenantId, tenantName: tenant.name, status: row.status,
          workspaceId: row.equbWorkspaceId, workspaceName: row.equbWorkspaceRef.name,
          requestedAt: row.requestedAt.toISOString(), reviewedAt: row.reviewedAt?.toISOString(), reviewNote: row.reviewNote ?? undefined,
          createdCycleId: row.createdCycleId ?? undefined, predecessorCycleId: row.predecessorCycleId ?? undefined,
        });
      }
    }
    return { requests };
  }

  @Post(":product/cycle-requests/:tenantId/:requestId/approve")
  @Header("Cache-Control", "no-store")
  async approveCycleRequest(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Param("requestId") requestId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    if (this.product(value) !== "EQUB") throw new BadRequestException("Cycle requests apply only to EQUB.");
    if (!this.validUuid(tenantId) || !this.validUuid(requestId)) throw new BadRequestException("Invalid request.");
    const parsed = PlatformValidation.SubscriptionPlanAssignmentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Choose an EQUB per-cycle subscription plan before approving this cycle.");
    const result = await withTenantTransaction(tenantId, async (tx) => {
      await tx.$queryRaw`SELECT equb_cycle_request_id FROM equb.cycle_request WHERE tenant_id=${tenantId}::uuid AND equb_cycle_request_id=${requestId}::uuid FOR UPDATE`;
      const req = await tx.equbCycleRequest.findFirst({ where: { tenantId, equbCycleRequestId: requestId } });
      if (!req) throw new NotFoundException("Request not found.");
      if (req.status !== "PENDING") throw new ConflictException("This request has already been reviewed.");
      const open = await tx.equbCycle.findFirst({
        where: { tenantId, equbWorkspaceId: req.equbWorkspaceId, lifecycleStatus: { notIn: ["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"] } },
        select: { equbCycleId: true },
      });
      if (open) throw new ConflictException("The workspace already has an unfinished cycle.");
      // Carry the finished cycle's rules forward; the chairperson is enrolled as the
      // first member (as in a brand-new equb) and adds the rest of the roster.
      const source = req.predecessorCycleId ?? (await tx.equbCycle.findFirst({ where: { tenantId, equbWorkspaceId: req.equbWorkspaceId }, orderBy: { createdAt: "desc" }, select: { equbCycleId: true } }))?.equbCycleId;
      if (!source) throw new ConflictException("No previous cycle to copy rules from.");
      const snapshot = await tx.equbCycleRuleSnapshot.findFirst({ where: { tenantId, equbCycleId: source }, orderBy: { versionNo: "desc" } });
      if (!snapshot) throw new ConflictException("The previous cycle has no configuration to copy.");
      const count = await tx.equbCycle.count({ where: { tenantId, equbWorkspaceId: req.equbWorkspaceId } });
      const cycle = await tx.equbCycle.create({
        data: { tenantId, equbWorkspaceId: req.equbWorkspaceId, name: `Cycle ${count + 1}`, lifecycleStatus: "READY", predecessorCycleId: source },
      });
      await assignSubscriptionPlan(tx, actorUserId, { productCode: "EQUB", tenantId, equbCycleId: cycle.equbCycleId }, parsed.data.planId, req.requestedAt, { billingMode: parsed.data.billingMode, periodStart: req.requestedAt });
      // The new cycle copies the previous cycle's rules, so check them against the plan
      // chosen now; otherwise a mismatch would only surface when the cycle is started.
      const copiedRules = EqubValidation.RulesSchema.safeParse(snapshot.rulePayload);
      if (!copiedRules.success) throw new ConflictException("The previous cycle's configuration is invalid and cannot be copied.");
      const newPlan = await equbPlanEntitlements(tx, tenantId, cycle.equbCycleId);
      try {
        assertEqubCycleFrequency(newPlan, copiedRules.data.frequencyCode);
        assertEqubCyclePoolAmount(newPlan, copiedRules.data.contributionAmount, 1, copiedRules.data.memberCapacity);
        assertEqubPlanPositionLimit(newPlan, copiedRules.data.memberCapacity, 1, copiedRules.data.contributionAmount);
      } catch (cause) {
        if (cause instanceof ConflictException)
          throw new ConflictException(`The previous cycle's settings do not fit the chosen plan: ${cause.message} Choose a matching plan.`);
        throw cause;
      }
      await tx.equbCycleRuleSnapshot.create({
        data: {
          tenantId, equbCycleId: cycle.equbCycleId, versionNo: 1,
          contributionAmount: snapshot.contributionAmount, currency: snapshot.currency,
          frequencyCode: snapshot.frequencyCode, expectedTurnCount: snapshot.expectedTurnCount,
          selectionMethod: snapshot.selectionMethod, penaltyRules: snapshot.penaltyRules as Prisma.InputJsonValue,
          rulePayload: snapshot.rulePayload as Prisma.InputJsonValue,
        },
      });
      const chairperson = await tx.$queryRaw<Array<{ userId: string }>>`
        SELECT ra.user_id AS "userId"
          FROM platform.role_assignment ra
          JOIN platform.role r ON r.role_id = ra.role_id
         WHERE ra.tenant_id = ${tenantId}::uuid
           AND r.role_code = 'CHAIRPERSON' AND r.status = 'ACTIVE'
           AND ra.effective_from <= NOW()
           AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
         LIMIT 1`;
      if (chairperson[0]) await enrollCyclePositionOne(tx, tenantId, cycle.equbCycleId, chairperson[0].userId);
      // Carry over the members the officer ticked to continue on the predecessor cycle.
      await carryForwardMembers(tx, tenantId, cycle.equbCycleId, source, chairperson[0] ? [chairperson[0].userId] : [], actorUserId);
      // Seed the new cycle's bylaws from the predecessor's active bylaw as a fresh version 1.
      await carryForwardBylaws(tx, tenantId, cycle.equbCycleId, source, actorUserId);
      await tx.equbCycleRequest.update({
        where: { equbCycleRequestId: requestId },
        data: { status: "APPROVED", reviewedByUserId: actorUserId, reviewedAt: new Date(), createdCycleId: cycle.equbCycleId },
      });
      await tx.auditAuditEvent.create({
        data: {
          tenantId, actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: "EQUB_CYCLE_REQUEST", resourceId: requestId,
          action: "EQUB_CYCLE_REQUEST_APPROVED", correlationId: randomUUID(),
          contextJson: { workspaceId: req.equbWorkspaceId, createdCycleId: cycle.equbCycleId, predecessorCycleId: source },
        },
      });
      await createInAppNotifications(tx, { tenantId, sourceDomain: "EQUB", workspaceId: req.equbWorkspaceId, eventType: "EQUB_CYCLE_REQUEST_APPROVED", userIds: await equbOfficerUserIds(tx, tenantId, req.equbWorkspaceId), payload: { cycleId: cycle.equbCycleId, cycleName: cycle.name } });
      return { requestId, status: "APPROVED", createdCycleId: cycle.equbCycleId };
    });
    const approvedWorkspace = await this.cycleRequestWorkspace(tenantId, requestId);
    await notifyPlatformAdmins({ eventType: "PLATFORM_CYCLE_REQUEST_REVIEWED", product: "EQUB", tenantId, workspaceId: approvedWorkspace, exceptUserId: actorUserId, payload: { requestId, organizationName: approvedWorkspace ? await this.organizationName("EQUB", tenantId, approvedWorkspace) : "", decision: "APPROVED" } });
    return result;
  }

  @Post(":product/cycle-requests/:tenantId/:requestId/reject")
  @Header("Cache-Control", "no-store")
  async rejectCycleRequest(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Param("requestId") requestId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    if (this.product(value) !== "EQUB") throw new BadRequestException("Cycle requests apply only to EQUB.");
    if (!this.validUuid(tenantId) || !this.validUuid(requestId)) throw new BadRequestException("Invalid request.");
    const note = body && typeof body === "object" ? String((body as Record<string, unknown>).reviewNote ?? "").trim() : "";
    if (!note) throw new BadRequestException("Give a reason for rejecting the request.");
    const result = await withTenantTransaction(tenantId, async (tx) => {
      await tx.$queryRaw`SELECT equb_cycle_request_id FROM equb.cycle_request WHERE tenant_id=${tenantId}::uuid AND equb_cycle_request_id=${requestId}::uuid FOR UPDATE`;
      const req = await tx.equbCycleRequest.findFirst({ where: { tenantId, equbCycleRequestId: requestId } });
      if (!req) throw new NotFoundException("Request not found.");
      if (req.status !== "PENDING") throw new ConflictException("This request has already been reviewed.");
      await tx.equbCycleRequest.update({
        where: { equbCycleRequestId: requestId },
        data: { status: "REJECTED", reviewedByUserId: actorUserId, reviewedAt: new Date(), reviewNote: note.slice(0, 1000) },
      });
      await tx.auditAuditEvent.create({
        data: {
          tenantId, actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: "EQUB_CYCLE_REQUEST", resourceId: requestId,
          action: "EQUB_CYCLE_REQUEST_REJECTED", correlationId: randomUUID(),
          contextJson: { workspaceId: req.equbWorkspaceId },
        },
      });
      await createInAppNotifications(tx, { tenantId, sourceDomain: "EQUB", workspaceId: req.equbWorkspaceId, eventType: "EQUB_CYCLE_REQUEST_REJECTED", userIds: await equbOfficerUserIds(tx, tenantId, req.equbWorkspaceId), payload: { reviewNote: note.slice(0, 300) } });
      return { requestId, status: "REJECTED" };
    });
    const rejectedWorkspace = await this.cycleRequestWorkspace(tenantId, requestId);
    await notifyPlatformAdmins({ eventType: "PLATFORM_CYCLE_REQUEST_REVIEWED", product: "EQUB", tenantId, workspaceId: rejectedWorkspace, exceptUserId: actorUserId, payload: { requestId, organizationName: rejectedWorkspace ? await this.organizationName("EQUB", tenantId, rejectedWorkspace) : "", decision: "REJECTED", reviewNote: note.slice(0, 300) } });
    return result;
  }

  /** Organization (workspace) name for notification text; empty if it cannot be read. */
  private async organizationName(product: string, tenantId: string, workspaceId: string) {
    try {
      return await withTenantTransaction(tenantId, async (tx) => product === "EDIR"
        ? (await tx.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId }, select: { name: true } }))?.name ?? ""
        : (await tx.equbWorkspace.findFirst({ where: { tenantId, equbWorkspaceId: workspaceId }, select: { name: true } }))?.name ?? "");
    } catch {
      return "";
    }
  }

  private async cycleRequestWorkspace(tenantId: string, requestId: string) {
    try {
      return await withTenantTransaction(tenantId, async (tx) => (await tx.equbCycleRequest.findFirst({ where: { tenantId, equbCycleRequestId: requestId }, select: { equbWorkspaceId: true } }))?.equbWorkspaceId ?? null);
    } catch {
      return null;
    }
  }
}
