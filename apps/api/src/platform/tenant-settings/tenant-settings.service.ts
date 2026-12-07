import { randomUUID } from "node:crypto";
import { BadRequestException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import { withTenantTransaction, Prisma, type TenantTransaction } from "@biquedir/database";
import { PlatformValidation, SharedValidation } from "@biquedir/validation";
import { EDIR_SUBSCRIPTION_FEATURE_CATALOG } from "@biquedir/validation/platform";
import { EDIR_TENANT_SETTING_KEYS, EQUB_TENANT_SETTING_KEYS, TENANT_PROFILE_SETTING_KEYS, type TenantSettingKey, type TenantSettings } from "@biquedir/contracts/platform";
import { AuthenticationRequiredError, resolveAuthorizedRequest, resolveAuthenticatedTenantRequest } from "../identity-access/authenticated-request.js";
import { subscriptionPeriodEnd } from "../subscription-plans/subscription-period.js";
import { createEqubRoundInstallments } from "../subscription-plans/subscription-assignment.js";

type TenantProfile = { name: string; description: string | null; updatedAt: Date };
function isProfileSetting(key: TenantSettingKey): key is (typeof TENANT_PROFILE_SETTING_KEYS)[number] {
  return (TENANT_PROFILE_SETTING_KEYS as readonly string[]).includes(key);
}
function profileValue(tenant: TenantProfile, key: (typeof TENANT_PROFILE_SETTING_KEYS)[number]): string {
  switch (key) {
    case "name": return tenant.name;
    case "description": return tenant.description ?? "";
  }
}

export class TenantSettingsService {
  private async operation<T>(headers: Headers, tenantId: string, permissionCode: "TENANT_SETTINGS_READ" | "TENANT_SETTINGS_UPDATE" | "EDIR_WORKSPACE_ACCESS" | "EQUB_WORKSPACE_ACCESS" | null, work: (tx: TenantTransaction, actorId: string, authorizedTenantId: string, product: "EDIR" | "EQUB", now: Date) => Promise<T>, productScope?: "EDIR" | "EQUB", resourceId?: string): Promise<T> {
    const now = new Date();
    const request = !permissionCode ? undefined : productScope
      ? { permissionCode, domainScope: productScope, productCode: productScope, ...(resourceId ? { resourceType: `${productScope}_WORKSPACE`, resourceId } : {}) }
      : { permissionCode, domainScope: "SHARED" as const };
    try {
      const resolved = request
        ? await resolveAuthorizedRequest(headers, tenantId, request, now)
        : await resolveAuthenticatedTenantRequest(headers, tenantId, now);
      return await withTenantTransaction(resolved.tenant.tenantId, async tx => {
        const user = await tx.platformUserAccount.findUnique({ where: { userId: resolved.tenant.userId }, select: { accountStatus: true, authUserId: true } });
        const tenant = await tx.platformTenant.findFirst({ where: { tenantId: resolved.tenant.tenantId, lifecycleStatus: "ACTIVE" }, select: { tenantId: true, tenantType: true } });
        if (user?.accountStatus !== "ACTIVE" || user.authUserId !== resolved.authUserId || !tenant) {
          if (!permissionCode) throw new ForbiddenException("Your account or organization is inactive.");
          throw new Permissions.AuthorizationDeniedError();
        }
        if (tenant.tenantType !== "EDIR" && tenant.tenantType !== "EQUB") {
          if (!permissionCode) throw new ForbiddenException("This organization does not have an EDIR or EQUB workspace.");
          throw new Permissions.AuthorizationDeniedError();
        }
        if (request) await Authorization.authorizeTenantOperation(resolved.tenant, request, now, tx);
        return work(tx, resolved.tenant.userId, tenant.tenantId, tenant.tenantType, now);
      });
    } catch (error) {
      if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
      if (error instanceof TenantContext.TenantContextResolutionError) {
        if (!permissionCode) throw new ForbiddenException("Your account does not have active access to this organization.");
        throw new ForbiddenException();
      }
      if (error instanceof Permissions.AuthorizationDeniedError) {
        if (!permissionCode) throw new ForbiddenException("No active Secretary, Collector, or Chairperson role was found for this organization.");
        throw new ForbiddenException();
      }
      throw error;
    }
  }

  async read(headers: Headers, tenantId: string): Promise<TenantSettings> {
    return this.operation(headers, tenantId, "TENANT_SETTINGS_READ", async (tx, _actorId, authorizedTenantId, product) => {
      const tenant = await tx.platformTenant.findFirstOrThrow({ where: { tenantId: authorizedTenantId }, select: { name: true, description: true, updatedAt: true } });
      const stored = await tx.platformTenantSettings.findUnique({ where: { tenantId: authorizedTenantId }, select: { settings: true, updatedAt: true } });
      const productKeys: readonly TenantSettingKey[] = product === "EDIR" ? EDIR_TENANT_SETTING_KEYS : EQUB_TENANT_SETTING_KEYS;
      const settingKeys = [...TENANT_PROFILE_SETTING_KEYS, ...productKeys];
      const values = stored?.settings && typeof stored.settings === "object" && !Array.isArray(stored.settings)
        ? stored.settings as Record<string, unknown>
        : {};
      const latest = await Promise.all(settingKeys.map(async key => {
        const rows = await tx.$queryRaw<{ actor_user_id: string | null; occurred_at: Date }[]>`
          SELECT actor_user_id, occurred_at FROM audit.audit_event
          WHERE tenant_id=${authorizedTenantId}::uuid AND resource_type='TENANT_SETTING'
            AND resource_id=${authorizedTenantId}::uuid AND action='TENANT_SETTING_UPDATED'
            AND context_json->>'settingKey'=${key}
          ORDER BY occurred_at DESC, audit_event_id DESC LIMIT 1`;
        return [key, rows[0] ? { actor: rows[0].actor_user_id, at: rows[0].occurred_at } : undefined] as const;
      }));
      const latestByKey = new Map(latest);
      return {
        tenantId: authorizedTenantId,
        product,
        settings: settingKeys.map(key => ({ tenantId: authorizedTenantId, key, value: isProfileSetting(key) ? profileValue(tenant, key) : typeof values[key] === "string" ? values[key] as string : "", updatedBy: latestByKey.get(key)?.actor ?? null, updatedAt: (latestByKey.get(key)?.at ?? (isProfileSetting(key) ? tenant.updatedAt : stored?.updatedAt ?? tenant.updatedAt)).toISOString() })),
      };
    });
  }

  async readSubscription(headers: Headers, tenantId: string, requestedProduct?: string, workspaceId?: string) {
    if (requestedProduct !== "EDIR" && requestedProduct !== "EQUB") throw new BadRequestException("Choose EDIR or EQUB.");
    if (!SharedValidation.UuidSchema.safeParse(tenantId).success || (workspaceId && !SharedValidation.UuidSchema.safeParse(workspaceId).success)) throw new BadRequestException("Invalid organization.");
    // Subscription details must remain available to organization officers when
    // a plan is at capacity, including when a workspace access grant is missing.
    // Authenticate and validate tenant membership here, then enforce the officer
    // role and selected-workspace scope explicitly below.
    return this.operation(headers, tenantId, null, async (tx, actorId, authorizedTenantId, product, now) => {
      if (product !== requestedProduct) throw new BadRequestException("The requested product does not match this organization.");
      const officer = await tx.platformRoleAssignment.findFirst({
        where: {
          userId: actorId,
          tenantId: authorizedTenantId,
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          roleRef: {
            status: "ACTIVE",
            tenantId: authorizedTenantId,
            roleCode: { in: ["SECRETARY", "COLLECTOR", "CHAIRPERSON"] },
          },
          AND: [
            ...(workspaceId ? [{ OR: [
              { resourceType: null, resourceId: null },
              { resourceType: `${requestedProduct}_WORKSPACE`, resourceId: null },
              { resourceType: `${requestedProduct}_WORKSPACE`, resourceId: workspaceId },
            ] }] : []),
          ],
        },
        select: { roleAssignmentId: true, roleRef: { select: { roleCode: true } } },
      });
      let officerRole = officer?.roleRef.roleCode;
      // EDIR registration stores the secretary's office on the membership
      // itself. Older and newly approved EDIRs may not have a parallel platform
      // role-assignment row, so use that canonical membership role as fallback.
      if (!officerRole && requestedProduct === "EDIR") {
        const membership = await tx.edirMembership.findFirst({
          where: {
            tenantId: authorizedTenantId,
            userId: actorId,
            currentStatus: "ACTIVE",
            memberRole: { in: ["SECRETARY", "COLLECTOR", "CHAIRPERSON"] },
            ...(workspaceId ? { edirWorkspaceId: workspaceId } : {}),
          },
          select: { memberRole: true },
        });
        officerRole = membership?.memberRole;
      }
      if (!officerRole) throw new ForbiddenException("No active Secretary, Collector, or Chairperson role was found for this organization.");
      const tenant = await tx.platformTenant.findFirstOrThrow({ where: { tenantId: authorizedTenantId }, select: { name: true } });
      if (workspaceId) {
        const exists = product === "EDIR"
          ? await tx.edirWorkspace.findFirst({ where: { tenantId: authorizedTenantId, edirWorkspaceId: workspaceId }, select: { edirWorkspaceId: true } })
          : await tx.equbWorkspace.findFirst({ where: { tenantId: authorizedTenantId, equbWorkspaceId: workspaceId }, select: { equbWorkspaceId: true } });
        if (!exists) throw new BadRequestException("The selected workspace does not belong to this organization.");
      }
      const presentPlan = (assignment: { subscriptionId: string; planSnapshot: Prisma.JsonValue; billingInterval: string; billingMode: string; priceEtb: Prisma.Decimal; startedAt: Date; installments?: Array<{ installmentId: string; installmentNo: number; amountEtb: Prisma.Decimal; dueAfterRound: number; dueAt: Date | null; status: string; paidAt: Date | null; paymentReference: string | null; notes: string | null }> }, cycleExpiresAt?: Date | null) => {
        const snapshot = assignment.planSnapshot && typeof assignment.planSnapshot === "object" && !Array.isArray(assignment.planSnapshot)
          ? assignment.planSnapshot as Record<string, Prisma.JsonValue>
          : {};
        const features = snapshot.features && typeof snapshot.features === "object" && !Array.isArray(snapshot.features)
          ? snapshot.features as Record<string, Prisma.JsonValue>
          : {};
        const includedFeatures = EDIR_SUBSCRIPTION_FEATURE_CATALOG
          .filter(({ key }) => features[key] === true)
          .map(({ key, label }) => ({ key, label }));
        const numberValue = (value: Prisma.JsonValue | undefined) => {
          if (typeof value === "number") return value;
          if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
          return null;
        };
        return {
          assignmentId: assignment.subscriptionId,
          tierName: typeof snapshot.tierName === "string" ? snapshot.tierName : null,
          planName: typeof snapshot.name === "string" ? snapshot.name : "Subscription plan",
          billingInterval: assignment.billingInterval,
          billingMode: assignment.billingMode,
          priceEtb: assignment.priceEtb.toFixed(2),
          installments: (assignment.installments ?? []).map((item) => ({ installmentId: item.installmentId, installmentNo: item.installmentNo, amountEtb: item.amountEtb.toFixed(2), dueAfterRound: item.dueAfterRound, dueAt: item.dueAt?.toISOString() ?? null, status: item.status, paidAt: item.paidAt?.toISOString() ?? null, paymentReference: item.paymentReference, notes: item.notes })),
          startedAt: assignment.startedAt.toISOString(),
          expiresAt: (cycleExpiresAt ?? subscriptionPeriodEnd(assignment.startedAt, assignment.billingInterval))?.toISOString() ?? null,
          description: typeof snapshot.description === "string" ? snapshot.description : null,
          memberLimit: numberValue(snapshot.memberLimit),
          maxPoolEtb: numberValue(snapshot.maxPoolEtb),
          participantLimit: numberValue(snapshot.participantLimit),
          cycleFrequency: typeof snapshot.cycleFrequency === "string" ? snapshot.cycleFrequency : null,
          maxTenureYears: numberValue(snapshot.maxTenureYears),
          includedSms: numberValue(snapshot.includedSms),
          extraSmsPriceEtb: numberValue(snapshot.extraSmsPriceEtb),
          features,
          includedFeatures,
        };
      };

      if (product === "EDIR") {
        const workspaces = await tx.edirWorkspace.findMany({
          where: { tenantId: authorizedTenantId, status: { not: "DECOMMISSIONED" }, ...(workspaceId ? { edirWorkspaceId: workspaceId } : {}) },
          orderBy: { createdAt: "desc" },
          select: {
            edirWorkspaceId: true,
            name: true,
            status: true,
            subscriptionAssignments: {
              where: { status: "ACTIVE", productCode: "EDIR" },
              orderBy: { startedAt: "desc" },
              take: 1,
              select: { subscriptionId: true, planSnapshot: true, billingInterval: true, billingMode: true, priceEtb: true, startedAt: true },
            },
          },
        });
        const subscriptions = await Promise.all(workspaces.map(async (workspace) => {
          const [activeMembers, smsRows] = await Promise.all([
            tx.edirMembership.count({ where: { tenantId: authorizedTenantId, edirWorkspaceId: workspace.edirWorkspaceId, currentStatus: "ACTIVE" } }),
            tx.$queryRaw<{ used: number }[]>`
              SELECT count(DISTINCT recipient.recipient_snapshot_id)::int AS used
              FROM comms.delivery_attempt attempt
              JOIN comms.recipient_snapshot recipient
                ON recipient.tenant_id = attempt.tenant_id
                AND recipient.recipient_snapshot_id = attempt.recipient_snapshot_id
              JOIN comms.communication_event communication
                ON communication.tenant_id = recipient.tenant_id
                AND communication.communication_event_id = recipient.communication_event_id
              LEFT JOIN edir.contribution_schedule schedule
                ON communication.source_entity_type = 'EDIR_CONTRIBUTION_SCHEDULE'
                AND schedule.tenant_id = communication.tenant_id
                AND schedule.schedule_id = communication.source_entity_id
              LEFT JOIN edir.meeting meeting
                ON communication.source_entity_type = 'EDIR_MEETING'
                AND meeting.tenant_id = communication.tenant_id
                AND meeting.edir_meeting_id = communication.source_entity_id
              LEFT JOIN edir.death_event death_event
                ON communication.source_entity_type = 'EDIR_DEATH_EVENT'
                AND death_event.tenant_id = communication.tenant_id
                AND death_event.death_event_id = communication.source_entity_id
              WHERE attempt.tenant_id = ${authorizedTenantId}::uuid
                AND attempt.channel = 'SMS'
                AND attempt.status NOT IN ('FAILED', 'CANCELLED', 'VOID')
                AND attempt.attempted_at >= date_trunc('month', ${now}::timestamptz AT TIME ZONE 'Africa/Addis_Ababa') AT TIME ZONE 'Africa/Addis_Ababa'
                AND communication.source_domain = 'EDIR'
                AND (
                  schedule.edir_workspace_id = ${workspace.edirWorkspaceId}::uuid
                  OR meeting.edir_workspace_id = ${workspace.edirWorkspaceId}::uuid
                  OR death_event.edir_workspace_id = ${workspace.edirWorkspaceId}::uuid
                )`,
          ]);
          const plan = workspace.subscriptionAssignments[0] ? presentPlan(workspace.subscriptionAssignments[0]) : null;
          const smsUsedThisMonth = smsRows[0]?.used ?? 0;
          return {
            workspaceId: workspace.edirWorkspaceId,
            workspaceName: workspace.name,
            workspaceStatus: workspace.status,
            cycleId: null,
            cycleName: null,
            cycleStatus: null,
            plan: plan ? {
              ...plan,
              usage: {
                activeMembers,
                memberLimit: plan.memberLimit,
                remainingMembers: plan.memberLimit === null ? null : Math.max(0, plan.memberLimit - activeMembers),
                smsUsedThisMonth,
                smsIncluded: plan.includedSms,
                smsRemainingThisMonth: plan.includedSms === null ? null : Math.max(0, plan.includedSms - smsUsedThisMonth),
              },
            } : null,
          };
        }));
        return {
          tenantId: authorizedTenantId,
          tenantName: tenant.name,
          role: officerRole,
          product,
          billingModel: "WORKSPACE",
          subscriptions,
        };
      }

      const cycles = await tx.equbCycle.findMany({
        where: { tenantId: authorizedTenantId, ...(workspaceId ? { equbWorkspaceId: workspaceId } : {}) },
        orderBy: { createdAt: "desc" },
        select: {
          equbCycleId: true,
          name: true,
          lifecycleStatus: true,
          endsOn: true,
          equbWorkspaceId: true,
          equbWorkspaceRef: { select: { name: true } },
          subscriptionAssignments: {
            where: { status: "ACTIVE", productCode: "EQUB" },
            orderBy: { startedAt: "desc" },
            take: 1,
            select: { subscriptionId: true, planSnapshot: true, billingInterval: true, billingMode: true, priceEtb: true, startedAt: true, installments: { orderBy: { installmentNo: "asc" }, select: { installmentId: true, installmentNo: true, amountEtb: true, dueAfterRound: true, dueAt: true, status: true, paidAt: true, paymentReference: true, notes: true } } },
          },
        },
      });
      const cycleSubscriptions = await Promise.all(cycles.map(async (cycle) => {
        const activeParticipants = await tx.equbCycleParticipation.count({ where: { tenantId: authorizedTenantId, equbCycleId: cycle.equbCycleId, currentStatus: "ACTIVE" } });
        let assignment = cycle.subscriptionAssignments[0];
        if (assignment?.billingMode === "PER_ROUND" && cycle.lifecycleStatus === "ACTIVE") {
          const snapshot = await tx.equbCycleRuleSnapshot.findFirst({
            where: { tenantId: authorizedTenantId, equbCycleId: cycle.equbCycleId },
            orderBy: { versionNo: "desc" },
            select: { rulePayload: true },
          });
          const rules = snapshot?.rulePayload && typeof snapshot.rulePayload === "object" && !Array.isArray(snapshot.rulePayload)
            ? snapshot.rulePayload as Record<string, Prisma.JsonValue>
            : {};
          const maxPositions = typeof rules.memberCapacity === "number" ? rules.memberCapacity : null;
          if (maxPositions !== null && maxPositions > 0) {
            const scheduleReady = await createEqubRoundInstallments(tx, authorizedTenantId, cycle.equbCycleId, maxPositions, assignment.startedAt);
            if (scheduleReady) {
              const installments = await tx.platformSubscriptionInstallment.findMany({
                where: { tenantId: authorizedTenantId, subscriptionId: assignment.subscriptionId },
                orderBy: { installmentNo: "asc" },
                select: { installmentId: true, installmentNo: true, amountEtb: true, dueAfterRound: true, dueAt: true, status: true, paidAt: true, paymentReference: true, notes: true },
              });
              assignment = { ...assignment, installments };
            }
          }
        }
        const plan = assignment
          ? presentPlan(assignment, cycle.endsOn ? new Date(`${cycle.endsOn.toISOString().slice(0, 10)}T20:59:59.999Z`) : null)
          : null;
        return {
          workspaceId: cycle.equbWorkspaceId,
          workspaceName: cycle.equbWorkspaceRef.name,
          workspaceStatus: null,
          cycleId: cycle.equbCycleId,
          cycleName: cycle.name,
          cycleStatus: cycle.lifecycleStatus,
          plan: plan ? {
            ...plan,
            usage: {
              activeParticipants,
              participantLimit: plan.participantLimit,
              remainingParticipants: plan.participantLimit === null ? null : Math.max(0, plan.participantLimit - activeParticipants),
            },
          } : null,
        };
      }));
      return {
        tenantId: authorizedTenantId,
        tenantName: tenant.name,
        role: officerRole,
        product,
        billingModel: "PER_CYCLE",
        subscriptions: cycleSubscriptions,
      };
    }, requestedProduct, workspaceId);
  }

  async update(headers: Headers, tenantId: string, input: unknown) {
    return this.operation(headers, tenantId, "TENANT_SETTINGS_UPDATE", async (tx, actorId, authorizedTenantId, product, now) => {
      if (!SharedValidation.UuidSchema.safeParse(tenantId).success) throw new BadRequestException();
      const parsed = PlatformValidation.TenantSettingUpdateSchema.safeParse(input);
      if (!parsed.success) throw new BadRequestException("Invalid tenant setting value.");
      const { key } = parsed.data;
      const profileKey = isProfileSetting(key);
      const productKeys: readonly string[] = product === "EDIR" ? EDIR_TENANT_SETTING_KEYS : EQUB_TENANT_SETTING_KEYS;
      if (!profileKey && !productKeys.includes(key)) throw new BadRequestException("This setting is not available for the tenant's product.");
      const value = parsed.data.value as string;
      if (!profileKey) {
        const stored = await tx.platformTenantSettings.findUnique({ where: { tenantId: authorizedTenantId }, select: { settings: true, updatedAt: true } });
        const currentValues = stored?.settings && typeof stored.settings === "object" && !Array.isArray(stored.settings)
          ? stored.settings as Record<string, unknown>
          : {};
        const previousValue = typeof currentValues[key] === "string" ? currentValues[key] as string : "";
        const normalizedValue = value.trim();
        if (previousValue === normalizedValue) {
          const prior = await tx.$queryRaw<{ actor_user_id: string | null; occurred_at: Date }[]>`
            SELECT actor_user_id, occurred_at FROM audit.audit_event
            WHERE tenant_id=${authorizedTenantId}::uuid AND resource_type='TENANT_SETTING'
              AND resource_id=${authorizedTenantId}::uuid AND action='TENANT_SETTING_UPDATED'
              AND context_json->>'settingKey'=${key}
            ORDER BY occurred_at DESC, audit_event_id DESC LIMIT 1`;
          return { tenantId: authorizedTenantId, key, value: previousValue, updatedBy: prior[0]?.actor_user_id ?? null, updatedAt: (prior[0]?.occurred_at ?? stored?.updatedAt ?? now).toISOString(), changed: false };
        }
        const updated = await tx.platformTenantSettings.upsert({
          where: { tenantId: authorizedTenantId },
          create: { tenantId: authorizedTenantId, settings: { [key]: normalizedValue }, updatedAt: now },
          update: { settings: { ...currentValues, [key]: normalizedValue } as Prisma.InputJsonValue, updatedAt: now },
          select: { updatedAt: true },
        });
        await tx.auditAuditEvent.create({ data: { tenantId: authorizedTenantId, actorUserId: actorId, effectiveActorUserId: actorId, domain: "PLATFORM", resourceType: "TENANT_SETTING", resourceId: authorizedTenantId, action: "TENANT_SETTING_UPDATED", correlationId: randomUUID(), contextJson: { product, settingKey: key, previousValue, newValue: normalizedValue } } });
        return { tenantId: authorizedTenantId, key, value: normalizedValue, updatedBy: actorId, updatedAt: updated.updatedAt.toISOString(), changed: true };
      }
      const current = await tx.platformTenant.findFirstOrThrow({ where: { tenantId: authorizedTenantId }, select: { name: true, description: true, updatedAt: true } });
      const previousValue = profileValue(current, key);
      const normalizedValue = value.trim();
      if (previousValue === normalizedValue) {
        const prior = await tx.$queryRaw<{ actor_user_id: string | null; occurred_at: Date }[]>`
          SELECT actor_user_id, occurred_at FROM audit.audit_event
          WHERE tenant_id=${authorizedTenantId}::uuid AND resource_type='TENANT_SETTING'
            AND resource_id=${authorizedTenantId}::uuid AND action='TENANT_SETTING_UPDATED'
            AND context_json->>'settingKey'=${key}
          ORDER BY occurred_at DESC, audit_event_id DESC LIMIT 1`;
        return { tenantId: authorizedTenantId, key, value: previousValue, updatedBy: prior[0]?.actor_user_id ?? null, updatedAt: (prior[0]?.occurred_at ?? current.updatedAt).toISOString(), changed: false };
      }
      const updateData = key === "name"
        ? { name: normalizedValue, updatedAt: now }
        : { description: normalizedValue || null, updatedAt: now };
      const updated = await tx.platformTenant.update({ where: { tenantId: authorizedTenantId }, data: updateData, select: { name: true, description: true, updatedAt: true } });
      await tx.auditAuditEvent.create({ data: { tenantId: authorizedTenantId, actorUserId: actorId, effectiveActorUserId: actorId, domain: "PLATFORM", resourceType: "TENANT_SETTING", resourceId: authorizedTenantId, action: "TENANT_SETTING_UPDATED", correlationId: randomUUID(), contextJson: { settingKey: key, previousValue, newValue: normalizedValue } } });
      return { tenantId: authorizedTenantId, key, value: profileValue(updated, key), updatedBy: actorId, updatedAt: updated.updatedAt.toISOString(), changed: true };
    });
  }
}
