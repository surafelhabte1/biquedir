import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Header, NotFoundException, Param, Patch, Post, Query, Req, Res } from "@nestjs/common";
import { Prisma, prisma, withTenantTransaction } from "@biquedir/database";
import { PlatformValidation } from "@biquedir/validation";
import { EDIR_SUBSCRIPTION_FEATURE_CATALOG } from "@biquedir/validation/platform";
import type { IncomingHttpHeaders, ServerResponse } from "node:http";
import { requirePlatformAdmin } from "../platform-admin.js";
import { assignSubscriptionPlan, createEqubRoundInstallments, renewEdirSubscription } from "./subscription-assignment.js";
import { assertEdirSubscriptionCurrent, edirSmsPeriodKey } from "./entitlements.js";
import { subscriptionPeriodEnd } from "./subscription-period.js";
import { createInAppNotifications, edirOfficerUserIds, equbOfficerUserIds } from "../notifications/in-app.js";
import { PlatformFilesService } from "../files/files.service.js";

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
    memberLimit: plan.memberLimit,
    maxPoolEtb: plan.maxPoolEtb?.toFixed(2) ?? null,
    participantLimit: plan.participantLimit,
    cycleFrequency: plan.cycleFrequency,
    maxTenureYears: plan.maxTenureYears,
    includedSms: plan.includedSms,
    features: plan.features,
    status: plan.status,
    createdByUserId: plan.createdByUserId,
  };
}

@Controller("api/platform/subscription-plans")
export class PlatformSubscriptionPlanController {
  private readonly files = new PlatformFilesService();

  @Get("addon-pricing")
  @Header("Cache-Control", "no-store")
  async addonPricing(@Req() request: Request) {
    await requirePlatformAdmin(request.headers);
    const settings = await prisma.platformSubscriptionPricingSettings.findUnique({ where: { settingId: 1 } });
    return {
      edirAdditionalMemberMonthlyEtb: settings?.edirAdditionalMemberMonthlyEtb?.toFixed(2) ?? null,
      edirAdditionalMemberYearlyEtb: settings?.edirAdditionalMemberYearlyEtb?.toFixed(2) ?? null,
      edirAdditionalSmsPriceEtb: settings?.edirAdditionalSmsPriceEtb?.toFixed(4) ?? null,
      equbAdditionalParticipantEtb: settings?.equbAdditionalParticipantEtb?.toFixed(2) ?? null,
      equbAdditionalSmsPriceEtb: settings?.equbAdditionalSmsPriceEtb?.toFixed(4) ?? null,
    };
  }

  @Patch("addon-pricing")
  @Header("Cache-Control", "no-store")
  async updateAddonPricing(@Req() request: Request, @Body() body: unknown) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    const schema = PlatformValidation.SubscriptionAddonPricingSchema;
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the add-on rates.");
    const data = parsed.data;
    return prisma.$transaction(async (tx) => {
      const before = await tx.platformSubscriptionPricingSettings.findUnique({ where: { settingId: 1 } });
      const row = await tx.platformSubscriptionPricingSettings.upsert({
        where: { settingId: 1 },
        create: { settingId: 1, ...data, updatedByUserId: actorUserId, updatedAt: new Date() },
        update: { ...data, updatedByUserId: actorUserId, updatedAt: new Date() },
      });
      const present = (value: typeof row | typeof before) => value ? {
        edirAdditionalMemberMonthlyEtb: value.edirAdditionalMemberMonthlyEtb?.toFixed(2) ?? null,
        edirAdditionalMemberYearlyEtb: value.edirAdditionalMemberYearlyEtb?.toFixed(2) ?? null,
        edirAdditionalSmsPriceEtb: value.edirAdditionalSmsPriceEtb?.toFixed(4) ?? null,
        equbAdditionalParticipantEtb: value.equbAdditionalParticipantEtb?.toFixed(2) ?? null,
        equbAdditionalSmsPriceEtb: value.equbAdditionalSmsPriceEtb?.toFixed(4) ?? null,
      } : null;
      await tx.auditAuditEvent.create({ data: {
        actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM", resourceType: "SUBSCRIPTION_PRICING", resourceId: null,
        action: "SUBSCRIPTION_ADDON_PRICING_UPDATED", correlationId: randomUUID(), contextJson: { settingId: 1, before: present(before), after: present(row) },
      } });
      return present(row);
    });
  }

  @Get("feature-catalog")
  @Header("Cache-Control", "no-store")
  async featureCatalog(@Req() request: Request) {
    await requirePlatformAdmin(request.headers);
    return EDIR_SUBSCRIPTION_FEATURE_CATALOG;
  }

  @Get("requests")
  @Header("Cache-Control", "no-store")
  async planRequests(@Req() request: Request, @Query("status") requestedStatus?: string) {
    await requirePlatformAdmin(request.headers);
    const includeReviewed = requestedStatus?.toUpperCase() === "ALL";
    const rows = await prisma.$queryRaw<Array<{
      requestId: string; tenantId: string; tenantName: string; productCode: "EDIR" | "EQUB"; requestType: string;
      workspaceId: string; workspaceName: string; cycleId: string | null; cycleName: string | null;
      planId: string; planName: string; tierName: string | null; billingInterval: string; billingMode: string; amountEtb: string;
      paymentMethod: string; paymentDate: Date; paymentReference: string | null; evidenceFileId: string | null;
      evidenceFilename: string | null; evidenceMediaType: string | null; note: string | null;
      memberCapacityAdded: number; participantCapacityAdded: number; smsCapacityAdded: number; submittedAt: Date; submittedByName: string | null;
      status: "PENDING" | "APPROVED" | "REJECTED"; reviewedAt: Date | null; reviewNote: string | null;
    }>>`
      SELECT r.request_id AS "requestId", r.tenant_id AS "tenantId", t.name AS "tenantName", r.product_code AS "productCode", r.request_type AS "requestType",
        COALESCE(ew.edir_workspace_id, eqw.equb_workspace_id) AS "workspaceId",
        COALESCE(ew.name, eqw.name) AS "workspaceName", ec.equb_cycle_id AS "cycleId", ec.name AS "cycleName",
        r.plan_id AS "planId", COALESCE(r.requested_plan_snapshot->>'name', p.name) AS "planName",
        COALESCE(NULLIF(r.requested_plan_snapshot->>'tierName', ''), p.tier_name) AS "tierName",
        COALESCE(r.requested_plan_snapshot->>'billingInterval', p.billing_interval) AS "billingInterval", r.billing_mode AS "billingMode",
        r.amount_etb::text AS "amountEtb", r.payment_method AS "paymentMethod", r.payment_date AS "paymentDate",
        r.payment_reference AS "paymentReference", r.evidence_file_id AS "evidenceFileId", f.filename AS "evidenceFilename",
        f.media_type AS "evidenceMediaType", r.note, r.member_capacity_added AS "memberCapacityAdded", r.participant_capacity_added AS "participantCapacityAdded", r.sms_capacity_added AS "smsCapacityAdded", r.submitted_at AS "submittedAt",
        r.status, r.reviewed_at AS "reviewedAt", r.review_note AS "reviewNote",
        NULLIF(trim(concat_ws(' ', u.given_name, u.father_name, u.grandfather_name)), '') AS "submittedByName"
      FROM platform.subscription_plan_request r
      JOIN platform.tenant t ON t.tenant_id = r.tenant_id
      JOIN platform.subscription_plan p ON p.plan_id = r.plan_id
      LEFT JOIN edir.workspace ew ON ew.edir_workspace_id = r.edir_workspace_id
      LEFT JOIN equb.cycle ec ON ec.equb_cycle_id = r.equb_cycle_id
      LEFT JOIN equb.workspace eqw ON eqw.equb_workspace_id = ec.equb_workspace_id
      LEFT JOIN records.file_object f ON f.file_id = r.evidence_file_id
      LEFT JOIN platform.user_account u ON u.user_id = r.submitted_by_user_id
      WHERE (${includeReviewed} OR r.status = 'PENDING')
      ORDER BY r.submitted_at DESC
      LIMIT ${includeReviewed ? 500 : 100}`;
    return rows.map((row) => ({ ...row, amountEtb: row.amountEtb, paymentDate: row.paymentDate.toISOString(), submittedAt: row.submittedAt.toISOString(), reviewedAt: row.reviewedAt?.toISOString() ?? null }));
  }

  @Get("requests/:requestId/evidence")
  @Header("Cache-Control", "no-store")
  async planRequestEvidence(@Req() request: Request, @Param("requestId") requestId: string, @Res() response: ServerResponse) {
    const file = await this.files.locateSubscriptionPlanRequestEvidence(request.headers, requestId);
    response.setHeader("Content-Type", file.mediaType);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Content-Disposition", `inline; filename="${file.filename.replace(/[^\w.\-]/g, "_")}"`);
    createReadStream(file.path).pipe(response);
  }

  @Post("requests/:requestId/review")
  @Header("Cache-Control", "no-store")
  async reviewPlanRequest(@Req() request: Request, @Param("requestId") requestId: string, @Body() body: unknown) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new BadRequestException("Invalid subscription plan request.");
    const input = body && typeof body === "object" ? body as Record<string, unknown> : {};
    const decision = input.decision === "APPROVE" ? "APPROVE" : input.decision === "REJECT" ? "REJECT" : null;
    const reviewNote = typeof input.reviewNote === "string" ? input.reviewNote.trim() : "";
    if (!decision || reviewNote.length > 500) throw new BadRequestException("Choose approve or reject and provide a review note of at most 500 characters.");
    const queued = await prisma.platformSubscriptionPlanRequest.findUnique({ where: { requestId }, select: { tenantId: true } });
    if (!queued) throw new NotFoundException("Subscription plan request not found.");
    return withTenantTransaction(queued.tenantId, async (tx) => {
      await tx.$queryRaw`SELECT request_id FROM platform.subscription_plan_request WHERE tenant_id=${queued.tenantId}::uuid AND request_id=${requestId}::uuid FOR UPDATE`;
      const current = await tx.platformSubscriptionPlanRequest.findFirst({ where: { tenantId: queued.tenantId, requestId, status: "PENDING" } });
      if (!current) throw new ConflictException("This subscription plan request has already been reviewed.");
      if (current.productCode === "EDIR") {
        if (!current.edirWorkspaceId) throw new ConflictException("This EDIR request has no workspace scope.");
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${current.tenantId}::uuid AND edir_workspace_id=${current.edirWorkspaceId}::uuid FOR UPDATE`;
      } else {
        if (!current.equbCycleId) throw new ConflictException("This EQUB request has no cycle scope.");
        await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${current.tenantId}::uuid AND equb_cycle_id=${current.equbCycleId}::uuid FOR UPDATE`;
      }
      const reviewedAt = new Date();
      let assignedSubscriptionId: string | null = null;
      let reviewedCapacityPeriodKey: string | null = null;
      let workspaceId = current.edirWorkspaceId ?? "";
      let workspaceName = "";
      let cycleStatus: string | null = null;
      if (current.productCode === "EDIR") {
        const workspace = await tx.edirWorkspace.findFirst({ where: { tenantId: current.tenantId, edirWorkspaceId: current.edirWorkspaceId! }, select: { name: true } });
        if (!workspace) throw new NotFoundException("EDIR workspace not found.");
        workspaceName = workspace.name;
      } else {
        const cycle = await tx.equbCycle.findFirst({ where: { tenantId: current.tenantId, equbCycleId: current.equbCycleId! }, select: { equbWorkspaceId: true, lifecycleStatus: true, name: true, equbWorkspaceRef: { select: { name: true } } } });
        if (!cycle) throw new NotFoundException("EQUB cycle not found.");
        workspaceId = cycle.equbWorkspaceId;
        workspaceName = `${cycle.equbWorkspaceRef.name} Â· ${cycle.name}`;
        cycleStatus = cycle.lifecycleStatus;
      }
      const requestedSnapshot = current.requestedPlanSnapshot && typeof current.requestedPlanSnapshot === "object" && !Array.isArray(current.requestedPlanSnapshot)
        ? current.requestedPlanSnapshot as Record<string, Prisma.JsonValue> : {};
      const requestedName = typeof requestedSnapshot.name === "string" ? requestedSnapshot.name : current.planId;
      let planName = typeof requestedSnapshot.tierName === "string" ? requestedSnapshot.tierName : requestedName;
      let expiresAt: string | null = null;
      const renewal = current.requestType === "RENEWAL";
      if (decision === "APPROVE" && renewal) {
        if (current.productCode !== "EDIR") throw new ConflictException("Plan renewal applies only to EDIR.");
        workspaceId = current.edirWorkspaceId!;
        const activeSubscription = await tx.platformSubscription.findFirst({ where: { tenantId: current.tenantId, edirWorkspaceId: workspaceId, productCode: "EDIR", status: "ACTIVE" }, orderBy: { startedAt: "desc" }, select: { planId: true } });
        if (!activeSubscription || activeSubscription.planId !== current.planId) throw new ConflictException("The subscription changed while this renewal request was waiting. Reject it and ask the EDIR to submit a new request.");
        const renewed = await renewEdirSubscription(tx, actorUserId, current.tenantId, workspaceId, reviewedAt);
        assignedSubscriptionId = renewed.assignment.subscriptionId;
        planName = renewed.plan.tierName ?? renewed.plan.name;
        expiresAt = subscriptionPeriodEnd(renewed.assignment.startedAt, renewed.assignment.billingInterval)?.toISOString() ?? null;
      } else if (decision === "APPROVE" && current.requestType === "CAPACITY_ADDON") {
        if (current.productCode === "EDIR") {
          workspaceId = current.edirWorkspaceId!;
          await assertEdirSubscriptionCurrent(tx, current.tenantId, workspaceId, reviewedAt);
          const workspace = await tx.edirWorkspace.findFirst({ where: { tenantId: current.tenantId, edirWorkspaceId: workspaceId }, select: { name: true } });
          workspaceName = workspace?.name ?? "EDIR";
        } else {
          const cycle = await tx.equbCycle.findFirst({ where: { tenantId: current.tenantId, equbCycleId: current.equbCycleId! }, select: { equbWorkspaceId: true, lifecycleStatus: true, name: true, equbWorkspaceRef: { select: { name: true } } } });
          if (!cycle) throw new NotFoundException("EQUB cycle not found.");
          if (["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"].includes(cycle.lifecycleStatus)) throw new ConflictException("This EQUB cycle is finished. Capacity add-ons apply only to an active cycle.");
          workspaceId = cycle.equbWorkspaceId;
          workspaceName = `${cycle.equbWorkspaceRef.name} · ${cycle.name}`;
        }
        const activeSubscription = current.productCode === "EDIR"
          ? await tx.platformSubscription.findFirst({ where: { tenantId: current.tenantId, edirWorkspaceId: current.edirWorkspaceId!, productCode: "EDIR", status: "ACTIVE" }, orderBy: { startedAt: "desc" }, select: { subscriptionId: true, planId: true, billingInterval: true, startedAt: true } })
          : await tx.platformSubscription.findFirst({ where: { tenantId: current.tenantId, equbCycleId: current.equbCycleId!, productCode: "EQUB", status: "ACTIVE" }, orderBy: { startedAt: "desc" }, select: { subscriptionId: true, planId: true, billingInterval: true, startedAt: true } });
        if (!activeSubscription || activeSubscription.planId !== current.planId) throw new ConflictException("The subscription changed while this capacity request was waiting. Reject it and submit a new request.");
        assignedSubscriptionId = activeSubscription.subscriptionId;
        if (current.productCode === "EDIR" && current.smsCapacityAdded > 0)
          reviewedCapacityPeriodKey = edirSmsPeriodKey(reviewedAt, activeSubscription.billingInterval, activeSubscription.startedAt);
        planName = typeof requestedSnapshot.tierName === "string" ? requestedSnapshot.tierName : requestedName;
      } else if (decision === "APPROVE") {
        if (current.productCode === "EQUB") {
          if (["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"].includes(cycleStatus ?? "")) throw new ConflictException("This EQUB cycle is finished. Choose a plan when requesting the next cycle.");
          const roundsGenerated = Boolean(await tx.equbContributionScheduleItem.findFirst({ where: { tenantId: current.tenantId, equbCycleId: current.equbCycleId!, dueSessionNo: { gt: 0 }, status: { notIn: ["CANCELLED", "VOID"] } }, select: { equbObligationId: true } }));
          if (roundsGenerated) throw new ConflictException("EQUB plans cannot be changed after the first round is generated. Reject this request; capacity add-ons remain available.");
        }
        const scope = current.productCode === "EDIR"
          ? { productCode: "EDIR" as const, tenantId: current.tenantId, edirWorkspaceId: current.edirWorkspaceId! }
          : { productCode: "EQUB" as const, tenantId: current.tenantId, equbCycleId: current.equbCycleId! };
        const assignmentResult = await assignSubscriptionPlan(tx, actorUserId, scope, current.planId, reviewedAt, { billingMode: current.billingMode as "PER_CYCLE" | "PER_ROUND", requestedPlanSnapshot: current.requestedPlanSnapshot, auditAction: `${current.productCode}_SUBSCRIPTION_PLAN_REQUEST_APPROVED`, auditContext: { requestId, requestType: current.requestType, amountEtb: current.amountEtb.toFixed(2), paymentMethod: current.paymentMethod, paymentDate: current.paymentDate.toISOString(), paymentReference: current.paymentReference ?? null, reviewNote: reviewNote || null } });
        assignedSubscriptionId = assignmentResult.assignment.subscriptionId;
        planName = assignmentResult.plan.tierName ?? assignmentResult.plan.name;
        if (current.productCode === "EDIR") {
          workspaceId = current.edirWorkspaceId!;
          const workspace = await tx.edirWorkspace.findFirst({ where: { tenantId: current.tenantId, edirWorkspaceId: workspaceId }, select: { name: true } });
          workspaceName = workspace?.name ?? "EDIR";
          expiresAt = subscriptionPeriodEnd(assignmentResult.assignment.startedAt, assignmentResult.assignment.billingInterval)?.toISOString() ?? null;
        } else {
          const cycle = await tx.equbCycle.findFirst({ where: { tenantId: current.tenantId, equbCycleId: current.equbCycleId! }, select: { equbWorkspaceId: true, name: true, equbWorkspaceRef: { select: { name: true } } } });
          if (!cycle) throw new NotFoundException("EQUB cycle not found.");
          workspaceId = cycle.equbWorkspaceId;
          workspaceName = `${cycle.equbWorkspaceRef.name} · ${cycle.name}`;
          if (current.billingMode === "PER_ROUND") {
            const activeParticipants = (await tx.equbCycleParticipation.findMany({ where: { tenantId: current.tenantId, equbCycleId: current.equbCycleId!, currentStatus: "ACTIVE" }, distinct: ["userId"], select: { userId: true } })).length;
            if (activeParticipants < 1) throw new ConflictException("The cycle needs at least one active participant before a per-round plan can be approved.");
            await createEqubRoundInstallments(tx, current.tenantId, current.equbCycleId!, activeParticipants, reviewedAt);
            const firstInstallment = await tx.platformSubscriptionInstallment.findFirst({ where: { tenantId: current.tenantId, subscriptionId: assignedSubscriptionId, installmentNo: 1 }, select: { installmentId: true } });
            if (!firstInstallment) throw new ConflictException("The first per-round payment could not be initialized.");
            await tx.platformSubscriptionInstallment.update({
              where: { installmentId: firstInstallment.installmentId },
              data: {
                amountEtb: current.amountEtb, status: "PAID", paymentMethod: current.paymentMethod,
                paymentDate: current.paymentDate, paymentReference: current.paymentReference, evidenceFileId: current.evidenceFileId,
                submittedAt: current.submittedAt, submittedByUserId: current.submittedByUserId,
                reviewedAt, reviewedByUserId: actorUserId, paidAt: reviewedAt, paidByUserId: actorUserId,
                notes: current.note,
              },
            });
            await createEqubRoundInstallments(tx, current.tenantId, current.equbCycleId!, activeParticipants, reviewedAt);
          }
        }
      }
      await tx.platformSubscriptionPlanRequest.update({
        where: { requestId },
        data: {
          status: decision === "APPROVE" ? "APPROVED" : "REJECTED", reviewedAt, reviewedByUserId: actorUserId,
          reviewNote: reviewNote || null, assignedSubscriptionId,
          ...(decision === "APPROVE" && current.requestType === "CAPACITY_ADDON" && current.productCode === "EDIR" && current.smsCapacityAdded > 0
            ? { capacityPeriodKey: reviewedCapacityPeriodKey }
            : {}),
        },
      });
      // An approved plan change is already recorded by the plan assignment's entry
      // (with the request's payment details), so it isn't written twice.
      const recordedByAssignment = decision === "APPROVE" && !renewal && current.requestType !== "CAPACITY_ADDON";
      if (!recordedByAssignment) await tx.auditAuditEvent.create({ data: {
        tenantId: current.tenantId, actorUserId, effectiveActorUserId: actorUserId, domain: current.productCode,
        resourceType: "SUBSCRIPTION_PLAN_REQUEST", resourceId: requestId,
        action: `${current.productCode}_${current.requestType === "CAPACITY_ADDON" ? "SUBSCRIPTION_CAPACITY_ADDON" : renewal ? "SUBSCRIPTION_RENEWAL" : "SUBSCRIPTION_PLAN"}_REQUEST_${decision === "APPROVE" ? "APPROVED" : "REJECTED"}`,
        correlationId: randomUUID(),
        contextJson: { performedByRole: "Platform Admin", before: { status: "PENDING" }, after: { requestType: current.requestType, status: decision === "APPROVE" ? "APPROVED" : "REJECTED", planName, amountEtb: current.amountEtb.toFixed(2), billingMode: current.billingMode, paymentMethod: current.paymentMethod, paymentDate: current.paymentDate.toISOString(), paymentReference: current.paymentReference, memberCapacityAdded: current.memberCapacityAdded, participantCapacityAdded: current.participantCapacityAdded, smsCapacityAdded: current.smsCapacityAdded, reviewNote: reviewNote || null, assignedSubscriptionId } },
      } });
      const recipients = current.productCode === "EDIR"
        ? await edirOfficerUserIds(tx, current.tenantId, workspaceId)
        : await equbOfficerUserIds(tx, current.tenantId, workspaceId);
      const notificationRecipients = [...recipients, current.submittedByUserId];
      if (decision === "APPROVE") {
        await createInAppNotifications(tx, {
          tenantId: current.tenantId, sourceDomain: current.productCode as "EDIR" | "EQUB", workspaceId,
          eventType: current.requestType === "CAPACITY_ADDON"
            ? current.productCode === "EDIR" ? "EDIR_CAPACITY_ADDON_APPROVED" : "EQUB_CAPACITY_ADDON_APPROVED"
            : current.productCode === "EDIR" ? "EDIR_PLAN_UPDATED" : "EQUB_SUBSCRIPTION_PLAN_UPDATED",
          userIds: notificationRecipients,
          payload: { planName, expiresAt, renewed: renewal, cycleId: current.equbCycleId, cycleName: current.productCode === "EQUB" ? workspaceName.split(" · ").slice(1).join(" · ") : undefined, memberCapacityAdded: current.memberCapacityAdded, participantCapacityAdded: current.participantCapacityAdded, smsCapacityAdded: current.smsCapacityAdded },
        });
      } else {
        await createInAppNotifications(tx, {
          tenantId: current.tenantId, sourceDomain: current.productCode as "EDIR" | "EQUB", workspaceId,
          eventType: current.requestType === "CAPACITY_ADDON"
            ? current.productCode === "EDIR" ? "EDIR_CAPACITY_ADDON_REJECTED" : "EQUB_CAPACITY_ADDON_REJECTED"
            : current.productCode === "EDIR" ? "EDIR_SUBSCRIPTION_PLAN_REJECTED" : "EQUB_SUBSCRIPTION_PLAN_REJECTED",
          userIds: notificationRecipients,
          payload: { planName: planName || current.planId, reviewNote: reviewNote || null, cycleId: current.equbCycleId },
        });
      }
      return { requestId, status: decision === "APPROVE" ? "APPROVED" : "REJECTED", assignedSubscriptionId, planName, workspaceName, workspaceId, expiresAt };
    });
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
          memberLimit: input.memberLimit,
          maxPoolEtb: input.maxPoolEtb ?? null,
          participantLimit: input.participantLimit, cycleFrequency: input.cycleFrequency ?? null,
          maxTenureYears: input.maxTenureYears ?? null,
          includedSms: input.includedSms ?? null,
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
        memberLimit: input.memberLimit,
        maxPoolEtb: input.maxPoolEtb ?? null,
        participantLimit: input.participantLimit, cycleFrequency: input.cycleFrequency ?? null,
        maxTenureYears: input.maxTenureYears ?? null,
        includedSms: input.includedSms ?? null,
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
