import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import {
  withTenantTransaction,
  Prisma,
  type TenantTransaction,
} from "@biquedir/database";
import { PlatformValidation, SharedValidation } from "@biquedir/validation";
import { supportRoleCode } from "../support-access/support-access.js";
import { EDIR_SUBSCRIPTION_FEATURE_CATALOG } from "@biquedir/validation/platform";
import {
  EDIR_TENANT_SETTING_KEYS,
  EQUB_TENANT_SETTING_KEYS,
  TENANT_PROFILE_SETTING_KEYS,
  type TenantSettingKey,
  type TenantSettings,
} from "@biquedir/contracts/platform";
import {
  AuthenticationRequiredError,
  resolveAuthorizedRequest,
  resolveAuthenticatedTenantRequest,
} from "../identity-access/authenticated-request.js";
import {
  edirMemberAddonRate,
  isEdirBillingInterval,
  subscriptionPeriodEnd,
} from "../subscription-plans/subscription-period.js";
import {
  assignSubscriptionPlan,
  createEqubRoundInstallments,
  edirRenewalQuote,
} from "../subscription-plans/subscription-assignment.js";
import {
  assertEdirPlanCapacityFitsCurrentUsage,
  assertEdirSubscriptionCurrent,
  assertEqubCycleFrequency,
  assertEqubCyclePoolAmount,
  assertEqubPlanCapacityFitsCurrentUsage,
  assertEqubPlanPositionLimit,
  edirSmsPeriodKey,
  edirSmsPeriodStart,
  edirSmsUsedThisPeriod,
} from "../subscription-plans/entitlements.js";
import { notifyPlatformAdmins } from "../notifications/platform-notifications.js";

type TenantProfile = {
  name: string;
  description: string | null;
  updatedAt: Date;
};
function isProfileSetting(
  key: TenantSettingKey,
): key is (typeof TENANT_PROFILE_SETTING_KEYS)[number] {
  return (TENANT_PROFILE_SETTING_KEYS as readonly string[]).includes(key);
}
function profileValue(
  tenant: TenantProfile,
  key: (typeof TENANT_PROFILE_SETTING_KEYS)[number],
): string {
  switch (key) {
    case "name":
      return tenant.name;
    case "description":
      return tenant.description ?? "";
  }
}

function planLimits(plan: {
  participantLimit: number | null;
  maxPoolEtb: Prisma.Decimal | null;
  cycleFrequency: string | null;
}) {
  return {
    participantLimit: plan.participantLimit,
    maxPoolEtb: plan.maxPoolEtb?.toFixed(2) ?? null,
    cycleFrequency: plan.cycleFrequency,
  } as Record<string, Prisma.JsonValue>;
}

function firstRoundPayment(price: Prisma.Decimal, roundCount: number) {
  const count = BigInt(Math.max(1, roundCount));
  const cents = BigInt(price.mul(100).toFixed(0));
  const wholeEtb = (cents + 50n * count) / (100n * count);
  if (wholeEtb < 1n)
    throw new ConflictException(
      "The plan price is too low to divide into positive per-round payments for this cycle.",
    );
  return new Prisma.Decimal(wholeEtb.toString());
}

async function subscriptionCapacityAddons(
  tx: TenantTransaction,
  tenantId: string,
  subscriptionId: string,
  product: "EDIR" | "EQUB",
  now: Date,
) {
  const assignment = await tx.platformSubscription.findFirst({
    where: { tenantId, subscriptionId },
    select: {
      edirWorkspaceId: true,
      planSnapshot: true,
      billingInterval: true,
      startedAt: true,
    },
  });
  const snapshot =
    assignment?.planSnapshot &&
    typeof assignment.planSnapshot === "object" &&
    !Array.isArray(assignment.planSnapshot)
      ? (assignment.planSnapshot as Record<string, Prisma.JsonValue>)
      : {};
  const carriedMembers =
    product === "EDIR" && typeof snapshot.additionalMemberCapacity === "number"
      ? snapshot.additionalMemberCapacity
      : 0;
  const rows = await tx.platformSubscriptionPlanRequest.findMany({
    where: {
      tenantId,
      requestType: "CAPACITY_ADDON",
      status: "APPROVED",
      ...(product === "EDIR" && assignment?.edirWorkspaceId
        ? { edirWorkspaceId: assignment.edirWorkspaceId }
        : { assignedSubscriptionId: subscriptionId }),
    },
    select: {
      assignedSubscriptionId: true,
      memberCapacityAdded: true,
      participantCapacityAdded: true,
      smsCapacityAdded: true,
      capacityPeriodKey: true,
    },
  });
  return rows.reduce(
    (total, row) => ({
      members:
        total.members +
        (row.assignedSubscriptionId === subscriptionId
          ? row.memberCapacityAdded
          : 0),
      participants:
        total.participants +
        (row.assignedSubscriptionId === subscriptionId
          ? row.participantCapacityAdded
          : 0),
      sms:
        total.sms +
        ((
          product === "EQUB"
            ? row.assignedSubscriptionId === subscriptionId &&
              row.capacityPeriodKey === null
            : row.capacityPeriodKey ===
              edirSmsPeriodKey(
                now,
                assignment?.billingInterval,
                assignment?.startedAt,
              )
        )
          ? row.smsCapacityAdded
          : 0),
    }),
    { members: carriedMembers, participants: 0, sms: 0 },
  );
}

async function equbSmsUsedThisCycle(
  tx: TenantTransaction,
  tenantId: string,
  cycleId: string,
) {
  const rows = await tx.$queryRaw<{ used: number }[]>`
    SELECT count(DISTINCT recipient.recipient_snapshot_id)::int AS used
    FROM comms.delivery_attempt attempt
    JOIN comms.recipient_snapshot recipient ON recipient.tenant_id=attempt.tenant_id AND recipient.recipient_snapshot_id=attempt.recipient_snapshot_id
    JOIN comms.communication_event communication ON communication.tenant_id=recipient.tenant_id AND communication.communication_event_id=recipient.communication_event_id
    WHERE attempt.tenant_id=${tenantId}::uuid AND attempt.channel='SMS'
      AND attempt.status NOT IN ('FAILED','CANCELLED','VOID','SKIPPED')
      AND communication.source_domain='EQUB' AND communication.content_payload->>'equbCycleId'=${cycleId}`;
  return rows[0]?.used ?? 0;
}

export class TenantSettingsService {
  private async operation<T>(
    headers: Headers,
    tenantId: string,
    permissionCode:
      | "TENANT_SETTINGS_READ"
      | "TENANT_SETTINGS_UPDATE"
      | "EDIR_WORKSPACE_ACCESS"
      | "EQUB_WORKSPACE_ACCESS"
      | null,
    work: (
      tx: TenantTransaction,
      actorId: string,
      authorizedTenantId: string,
      product: "EDIR" | "EQUB",
      now: Date,
    ) => Promise<T>,
    productScope?: "EDIR" | "EQUB",
    resourceId?: string,
  ): Promise<T> {
    const now = new Date();
    const request = !permissionCode
      ? undefined
      : productScope
        ? {
            permissionCode,
            domainScope: productScope,
            productCode: productScope,
            ...(resourceId
              ? { resourceType: `${productScope}_WORKSPACE`, resourceId }
              : {}),
          }
        : { permissionCode, domainScope: "SHARED" as const };
    try {
      const resolved = request
        ? await resolveAuthorizedRequest(headers, tenantId, request, now)
        : await resolveAuthenticatedTenantRequest(headers, tenantId, now);
      return await withTenantTransaction(
        resolved.tenant.tenantId,
        async (tx) => {
          const user = await tx.platformUserAccount.findUnique({
            where: { userId: resolved.tenant.userId },
            select: { accountStatus: true, authUserId: true },
          });
          const tenant = await tx.platformTenant.findFirst({
            where: {
              tenantId: resolved.tenant.tenantId,
              lifecycleStatus: "ACTIVE",
            },
            select: { tenantId: true, tenantType: true },
          });
          if (
            user?.accountStatus !== "ACTIVE" ||
            user.authUserId !== resolved.authUserId ||
            !tenant
          ) {
            if (!permissionCode)
              throw new ForbiddenException(
                "Your account or organization is inactive.",
              );
            throw new Permissions.AuthorizationDeniedError();
          }
          if (tenant.tenantType !== "EDIR" && tenant.tenantType !== "EQUB") {
            if (!permissionCode)
              throw new ForbiddenException(
                "This organization does not have an EDIR or EQUB workspace.",
              );
            throw new Permissions.AuthorizationDeniedError();
          }
          if (request)
            await Authorization.authorizeTenantOperation(
              resolved.tenant,
              request,
              now,
              tx,
            );
          return work(
            tx,
            resolved.tenant.userId,
            tenant.tenantId,
            tenant.tenantType,
            now,
          );
        },
      );
    } catch (error) {
      if (error instanceof AuthenticationRequiredError)
        throw new UnauthorizedException();
      if (error instanceof TenantContext.TenantContextResolutionError) {
        if (!permissionCode)
          throw new ForbiddenException(
            "Your account does not have active access to this organization.",
          );
        throw new ForbiddenException();
      }
      if (error instanceof Permissions.AuthorizationDeniedError) {
        if (!permissionCode)
          throw new ForbiddenException(
            "No active Secretary, Collector, or Chairperson role was found for this organization.",
          );
        throw new ForbiddenException();
      }
      throw error;
    }
  }

  private async subscriptionOfficer(
    tx: TenantTransaction,
    actorId: string,
    tenantId: string,
    product: "EDIR" | "EQUB",
    resourceId: string,
    now: Date,
    write = false,
  ) {
    // Approved platform support may read subscription details; changing the
    // plan additionally needs "view and edit" support access.
    const supportCodes = write
      ? [supportRoleCode(product, "VIEW_AND_EDIT")]
      : [supportRoleCode(product, "VIEW_ONLY"), supportRoleCode(product, "VIEW_AND_EDIT")];
    const roleAssignment = await tx.platformRoleAssignment.findFirst({
      where: {
        userId: actorId,
        tenantId,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        roleRef: {
          status: "ACTIVE",
          tenantId,
          roleCode: { in: ["SECRETARY", "COLLECTOR", "CHAIRPERSON", ...supportCodes] },
        },
        AND: [
          {
            OR: [
              { resourceType: null, resourceId: null },
              { resourceType: `${product}_WORKSPACE`, resourceId: null },
              { resourceType: `${product}_WORKSPACE`, resourceId },
            ],
          },
        ],
      },
      select: { roleRef: { select: { roleCode: true } } },
    });
    let role = roleAssignment?.roleRef.roleCode;
    if (!role && product === "EDIR") {
      role = (
        await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: resourceId,
            userId: actorId,
            currentStatus: "ACTIVE",
            memberRole: { in: ["SECRETARY", "COLLECTOR", "CHAIRPERSON"] },
          },
          select: { memberRole: true },
        })
      )?.memberRole;
    }
    if (!role) {
      if (write) {
        const viewOnlySupport = await tx.platformRoleAssignment.findFirst({
          where: {
            userId: actorId,
            tenantId,
            resourceType: `${product}_WORKSPACE`,
            resourceId,
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
            roleRef: { status: "ACTIVE", tenantId, roleCode: supportRoleCode(product, "VIEW_ONLY") },
          },
          select: { roleAssignmentId: true },
        });
        if (viewOnlySupport)
          throw new ForbiddenException(
            "Your support access is view only, so you cannot submit or cancel subscription payments. Request view and edit access, or ask one of the organization's officers to do it.",
          );
        throw new ForbiddenException(
          "Only the chairperson, secretary or collector can submit or cancel subscription payments.",
        );
      }
      throw new ForbiddenException(
        "Only the chairperson, secretary or collector can see this subscription.",
      );
    }
    return role;
  }

  private async assertRequestedPlanFits(
    tx: TenantTransaction,
    tenantId: string,
    workspaceId: string,
    cycleId: string | undefined,
    product: "EDIR" | "EQUB",
    plan: {
      memberLimit: number | null;
      participantLimit: number | null;
      maxPoolEtb: Prisma.Decimal | null;
      cycleFrequency: string | null;
    },
  ) {
    if (product === "EDIR") {
      await assertEdirPlanCapacityFitsCurrentUsage(
        tx,
        tenantId,
        workspaceId,
        plan.memberLimit,
      );
      return;
    }
    if (!cycleId) throw new BadRequestException("Choose an EQUB cycle.");
    await assertEqubPlanCapacityFitsCurrentUsage(
      tx,
      tenantId,
      cycleId,
      plan.participantLimit,
    );
    const snapshot = await tx.equbCycleRuleSnapshot.findFirst({
      where: { tenantId, equbCycleId: cycleId },
      orderBy: { versionNo: "desc" },
      select: { rulePayload: true },
    });
    if (
      !snapshot?.rulePayload ||
      typeof snapshot.rulePayload !== "object" ||
      Array.isArray(snapshot.rulePayload)
    )
      return;
    const rules = snapshot.rulePayload as Record<string, Prisma.JsonValue>;
    const limits = planLimits(plan);
    if (typeof rules.frequencyCode === "string")
      assertEqubCycleFrequency(limits, rules.frequencyCode);
    if (typeof rules.contributionAmount === "string") {
      const activeParticipants = await tx.equbCycleParticipation.findMany({
        where: { tenantId, equbCycleId: cycleId, currentStatus: "ACTIVE" },
        distinct: ["userId"],
        select: { userId: true },
      });
      const maximumPositions =
        typeof rules.memberCapacity === "number"
          ? rules.memberCapacity
          : undefined;
      assertEqubCyclePoolAmount(
        limits,
        rules.contributionAmount,
        activeParticipants.length,
        maximumPositions,
      );
      assertEqubPlanPositionLimit(
        limits,
        maximumPositions,
        activeParticipants.length,
        rules.contributionAmount,
      );
    }
  }

  async read(headers: Headers, tenantId: string): Promise<TenantSettings> {
    return this.operation(
      headers,
      tenantId,
      "TENANT_SETTINGS_READ",
      async (tx, _actorId, authorizedTenantId, product) => {
        const tenant = await tx.platformTenant.findFirstOrThrow({
          where: { tenantId: authorizedTenantId },
          select: { name: true, description: true, updatedAt: true },
        });
        const stored = await tx.platformTenantSettings.findUnique({
          where: { tenantId: authorizedTenantId },
          select: { settings: true, updatedAt: true },
        });
        const productKeys: readonly TenantSettingKey[] =
          product === "EDIR"
            ? EDIR_TENANT_SETTING_KEYS
            : EQUB_TENANT_SETTING_KEYS;
        const settingKeys = [...TENANT_PROFILE_SETTING_KEYS, ...productKeys];
        const values =
          stored?.settings &&
          typeof stored.settings === "object" &&
          !Array.isArray(stored.settings)
            ? (stored.settings as Record<string, unknown>)
            : {};
        const latest = await Promise.all(
          settingKeys.map(async (key) => {
            const rows = await tx.$queryRaw<
              { actor_user_id: string | null; occurred_at: Date }[]
            >`
          SELECT actor_user_id, occurred_at FROM audit.audit_event
          WHERE tenant_id=${authorizedTenantId}::uuid AND resource_type='TENANT_SETTING'
            AND resource_id=${authorizedTenantId}::uuid AND action='TENANT_SETTING_UPDATED'
            AND context_json->>'settingKey'=${key}
          ORDER BY occurred_at DESC, audit_event_id DESC LIMIT 1`;
            return [
              key,
              rows[0]
                ? { actor: rows[0].actor_user_id, at: rows[0].occurred_at }
                : undefined,
            ] as const;
          }),
        );
        const latestByKey = new Map(latest);
        return {
          tenantId: authorizedTenantId,
          product,
          settings: settingKeys.map((key) => ({
            tenantId: authorizedTenantId,
            key,
            value: isProfileSetting(key)
              ? profileValue(tenant, key)
              : typeof values[key] === "string"
                ? (values[key] as string)
                : "",
            updatedBy: latestByKey.get(key)?.actor ?? null,
            updatedAt: (
              latestByKey.get(key)?.at ??
              (isProfileSetting(key)
                ? tenant.updatedAt
                : (stored?.updatedAt ?? tenant.updatedAt))
            ).toISOString(),
          })),
        };
      },
    );
  }

  async readSubscription(
    headers: Headers,
    tenantId: string,
    requestedProduct?: string,
    workspaceId?: string,
  ) {
    if (requestedProduct !== "EDIR" && requestedProduct !== "EQUB")
      throw new BadRequestException("Choose EDIR or EQUB.");
    if (
      !SharedValidation.UuidSchema.safeParse(tenantId).success ||
      (workspaceId &&
        !SharedValidation.UuidSchema.safeParse(workspaceId).success)
    )
      throw new BadRequestException("Invalid organization.");
    // Subscription details must remain available to organization officers when
    // a plan is at capacity, including when a workspace access grant is missing.
    // Authenticate and validate tenant membership here, then enforce the officer
    // role and selected-workspace scope explicitly below.
    return this.operation(
      headers,
      tenantId,
      null,
      async (tx, actorId, authorizedTenantId, product, now) => {
        if (product !== requestedProduct)
          throw new BadRequestException(
            "The requested product does not match this organization.",
          );
        const addonPricing =
          await tx.platformSubscriptionPricingSettings.findUnique({
            where: { settingId: 1 },
          });
        const officer = await tx.platformRoleAssignment.findFirst({
          where: {
            userId: actorId,
            tenantId: authorizedTenantId,
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
            roleRef: {
              status: "ACTIVE",
              tenantId: authorizedTenantId,
              roleCode: {
                in: [
                  "SECRETARY",
                  "COLLECTOR",
                  "CHAIRPERSON",
                  supportRoleCode(requestedProduct, "VIEW_ONLY"),
                  supportRoleCode(requestedProduct, "VIEW_AND_EDIT"),
                ],
              },
            },
            AND: [
              ...(workspaceId
                ? [
                    {
                      OR: [
                        { resourceType: null, resourceId: null },
                        {
                          resourceType: `${requestedProduct}_WORKSPACE`,
                          resourceId: null,
                        },
                        {
                          resourceType: `${requestedProduct}_WORKSPACE`,
                          resourceId: workspaceId,
                        },
                      ],
                    },
                  ]
                : []),
            ],
          },
          select: {
            roleAssignmentId: true,
            roleRef: { select: { roleCode: true } },
          },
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
        if (!officerRole)
          throw new ForbiddenException(
            "No active Secretary, Collector, or Chairperson role was found for this organization.",
          );
        const tenant = await tx.platformTenant.findFirstOrThrow({
          where: { tenantId: authorizedTenantId },
          select: { name: true },
        });
        if (workspaceId) {
          const exists =
            product === "EDIR"
              ? await tx.edirWorkspace.findFirst({
                  where: {
                    tenantId: authorizedTenantId,
                    edirWorkspaceId: workspaceId,
                  },
                  select: { edirWorkspaceId: true },
                })
              : await tx.equbWorkspace.findFirst({
                  where: {
                    tenantId: authorizedTenantId,
                    equbWorkspaceId: workspaceId,
                  },
                  select: { equbWorkspaceId: true },
                });
          if (!exists)
            throw new BadRequestException(
              "The selected workspace does not belong to this organization.",
            );
        }
        const presentPlan = (
          assignment: {
            subscriptionId: string;
            planSnapshot: Prisma.JsonValue;
            billingInterval: string;
            billingMode: string;
            priceEtb: Prisma.Decimal;
            startedAt: Date;
            installments?: Array<{
              installmentId: string;
              installmentNo: number;
              amountEtb: Prisma.Decimal;
              dueAfterRound: number;
              dueAt: Date | null;
              status: string;
              paidAt: Date | null;
              paymentReference: string | null;
              notes: string | null;
            }>;
          },
          cycleExpiresAt?: Date | null,
          addons = { members: 0, participants: 0, sms: 0 },
        ) => {
          const snapshot =
            assignment.planSnapshot &&
            typeof assignment.planSnapshot === "object" &&
            !Array.isArray(assignment.planSnapshot)
              ? (assignment.planSnapshot as Record<string, Prisma.JsonValue>)
              : {};
          const features =
            snapshot.features &&
            typeof snapshot.features === "object" &&
            !Array.isArray(snapshot.features)
              ? (snapshot.features as Record<string, Prisma.JsonValue>)
              : {};
          const includedFeatures = EDIR_SUBSCRIPTION_FEATURE_CATALOG.filter(
            ({ key }) => features[key] === true,
          ).map(({ key, label }) => ({ key, label }));
          const numberValue = (value: Prisma.JsonValue | undefined) => {
            if (typeof value === "number") return value;
            if (
              typeof value === "string" &&
              value.trim() !== "" &&
              Number.isFinite(Number(value))
            )
              return Number(value);
            return null;
          };
          return {
            assignmentId: assignment.subscriptionId,
            tierName:
              typeof snapshot.tierName === "string" ? snapshot.tierName : null,
            planName:
              typeof snapshot.name === "string"
                ? snapshot.name
                : "Subscription plan",
            billingInterval: assignment.billingInterval,
            billingMode: assignment.billingMode,
            priceEtb: assignment.priceEtb.toFixed(2),
            installments: (assignment.installments ?? []).map((item) => ({
              installmentId: item.installmentId,
              installmentNo: item.installmentNo,
              amountEtb: item.amountEtb.toFixed(2),
              dueAfterRound: item.dueAfterRound,
              dueAt: item.dueAt?.toISOString() ?? null,
              status: item.status,
              paidAt: item.paidAt?.toISOString() ?? null,
              paymentReference: item.paymentReference,
              notes: item.notes,
            })),
            startedAt: assignment.startedAt.toISOString(),
            expiresAt:
              (
                cycleExpiresAt ??
                subscriptionPeriodEnd(
                  assignment.startedAt,
                  assignment.billingInterval,
                )
              )?.toISOString() ?? null,
            description:
              typeof snapshot.description === "string"
                ? snapshot.description
                : null,
            memberLimit:
              numberValue(snapshot.memberLimit) === null
                ? null
                : numberValue(snapshot.memberLimit)! + addons.members,
            maxPoolEtb: numberValue(snapshot.maxPoolEtb),
            participantLimit:
              numberValue(snapshot.participantLimit) === null
                ? null
                : numberValue(snapshot.participantLimit)! + addons.participants,
            cycleFrequency:
              typeof snapshot.cycleFrequency === "string"
                ? snapshot.cycleFrequency
                : null,
            maxTenureYears: numberValue(snapshot.maxTenureYears),
            includedSms:
              numberValue(snapshot.includedSms) === null
                ? null
                : numberValue(snapshot.includedSms)! + addons.sms,
            includedSmsBase: numberValue(snapshot.includedSms),
            additionalMemberCapacity: addons.members,
            additionalParticipantCapacity: addons.participants,
            additionalSmsCapacity: addons.sms,
            extraSmsPriceEtb:
              (product === "EDIR"
                ? addonPricing?.edirAdditionalSmsPriceEtb
                : addonPricing?.equbAdditionalSmsPriceEtb
              )?.toNumber() ?? null,
            additionalMemberPriceEtb:
              product === "EDIR"
                ? (edirMemberAddonRate(
                    addonPricing,
                    assignment.billingInterval,
                  )?.toNumber() ?? null)
                : null,
            additionalParticipantPriceEtb:
              product === "EQUB"
                ? (addonPricing?.equbAdditionalParticipantEtb?.toNumber() ??
                  null)
                : null,
            features,
            includedFeatures,
          };
        };

        if (product === "EDIR") {
          const workspaces = await tx.edirWorkspace.findMany({
            where: {
              tenantId: authorizedTenantId,
              status: { not: "DECOMMISSIONED" },
              ...(workspaceId ? { edirWorkspaceId: workspaceId } : {}),
            },
            orderBy: { createdAt: "desc" },
            select: {
              edirWorkspaceId: true,
              name: true,
              status: true,
              subscriptionAssignments: {
                where: { status: "ACTIVE", productCode: "EDIR" },
                orderBy: { startedAt: "desc" },
                take: 1,
                select: {
                  subscriptionId: true,
                  planSnapshot: true,
                  billingInterval: true,
                  billingMode: true,
                  priceEtb: true,
                  startedAt: true,
                },
              },
            },
          });
          const subscriptions = await Promise.all(
            workspaces.map(async (workspace) => {
              const currentAssignment = workspace.subscriptionAssignments[0];
              const smsPeriodStart = edirSmsPeriodStart(
                now,
                currentAssignment?.billingInterval,
                currentAssignment?.startedAt,
              );
              const [activeMembers, smsRows, requestHistory] =
                await Promise.all([
                  tx.edirMembership.count({
                    where: {
                      tenantId: authorizedTenantId,
                      edirWorkspaceId: workspace.edirWorkspaceId,
                    },
                  }),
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
                AND attempt.status NOT IN ('FAILED', 'CANCELLED', 'VOID', 'SKIPPED')
                AND attempt.attempted_at >= ${smsPeriodStart}::timestamptz
                AND communication.source_domain = 'EDIR'
                AND (
                  communication.content_payload->>'edirWorkspaceId' = ${workspace.edirWorkspaceId}
                  OR
                  schedule.edir_workspace_id = ${workspace.edirWorkspaceId}::uuid
                  OR meeting.edir_workspace_id = ${workspace.edirWorkspaceId}::uuid
                  OR death_event.edir_workspace_id = ${workspace.edirWorkspaceId}::uuid
                )`,
                  tx.platformSubscriptionPlanRequest.findMany({
                    where: {
                      tenantId: authorizedTenantId,
                      productCode: "EDIR",
                      edirWorkspaceId: workspace.edirWorkspaceId,
                    },
                    orderBy: { submittedAt: "desc" },
                    take: 5,
                    select: {
                      requestId: true,
                      requestType: true,
                      status: true,
                      amountEtb: true,
                      submittedAt: true,
                      reviewedAt: true,
                      reviewNote: true,
                      memberCapacityAdded: true,
                      participantCapacityAdded: true,
                      smsCapacityAdded: true,
                    },
                  }),
                ]);
              const plan = workspace.subscriptionAssignments[0]
                ? presentPlan(
                    workspace.subscriptionAssignments[0],
                    null,
                    await subscriptionCapacityAddons(
                      tx,
                      authorizedTenantId,
                      workspace.subscriptionAssignments[0].subscriptionId,
                      "EDIR",
                      now,
                    ),
                  )
                : null;
              const smsUsedThisPeriod = smsRows[0]?.used ?? 0;
              const renewal = currentAssignment
                ? await edirRenewalQuote(
                    tx,
                    authorizedTenantId,
                    workspace.edirWorkspaceId,
                    now,
                  ).then(
                    (quote) => ({
                      available: quote.period.expired,
                      planId: quote.planId,
                      amountEtb: quote.renewalPrice.toFixed(2),
                      reason: quote.period.expired
                        ? null
                        : "Renewal requests are available after the current subscription period ends.",
                    }),
                    (error: unknown) => {
                      if (error instanceof ConflictException)
                        return {
                          available: false,
                          planId: null,
                          amountEtb: null,
                          reason: error.message,
                        };
                      throw error;
                    },
                  )
                : {
                    available: false,
                    planId: null,
                    amountEtb: null,
                    reason:
                      "This EDIR has no subscription plan to renew. Assign a plan first.",
                  };
              return {
                workspaceId: workspace.edirWorkspaceId,
                renewal,
                workspaceName: workspace.name,
                workspaceStatus: workspace.status,
                cycleId: null,
                cycleName: null,
                cycleStatus: null,
                requestHistory: requestHistory.map((request) => ({
                  ...request,
                  amountEtb: request.amountEtb.toFixed(2),
                  submittedAt: request.submittedAt.toISOString(),
                  reviewedAt: request.reviewedAt?.toISOString() ?? null,
                })),
                plan: plan
                  ? {
                      ...plan,
                      usage: {
                        activeMembers,
                        memberLimit: plan.memberLimit,
                        remainingMembers:
                          plan.memberLimit === null
                            ? null
                            : Math.max(0, plan.memberLimit - activeMembers),
                        smsUsedThisPeriod,
                        smsIncluded: plan.includedSms,
                        smsRemainingThisPeriod:
                          plan.includedSms === null
                            ? null
                            : Math.max(0, plan.includedSms - smsUsedThisPeriod),
                        smsPeriod:
                          isEdirBillingInterval(
                            currentAssignment?.billingInterval,
                          )
                            ? currentAssignment.billingInterval
                            : "MONTHLY",
                      },
                    }
                  : null,
              };
            }),
          );
          return {
            tenantId: authorizedTenantId,
            tenantName: tenant.name,
            role: officerRole,
            product,
            asOf: now.toISOString(),
            billingModel: "WORKSPACE",
            subscriptions,
          };
        }

        const cycles = await tx.equbCycle.findMany({
          where: {
            tenantId: authorizedTenantId,
            ...(workspaceId ? { equbWorkspaceId: workspaceId } : {}),
          },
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
              select: {
                subscriptionId: true,
                planSnapshot: true,
                billingInterval: true,
                billingMode: true,
                priceEtb: true,
                startedAt: true,
                installments: {
                  orderBy: { installmentNo: "asc" },
                  select: {
                    installmentId: true,
                    installmentNo: true,
                    amountEtb: true,
                    dueAfterRound: true,
                    dueAt: true,
                    status: true,
                    paidAt: true,
                    paymentReference: true,
                    notes: true,
                  },
                },
              },
            },
          },
        });
        const cycleSubscriptions = await Promise.all(
          cycles.map(async (cycle) => {
            const [activeParticipants, smsRows, requestHistory] =
              await Promise.all([
                tx.equbCycleParticipation.count({
                  where: {
                    tenantId: authorizedTenantId,
                    equbCycleId: cycle.equbCycleId,
                    currentStatus: "ACTIVE",
                  },
                }),
                tx.$queryRaw<{ used: number }[]>`
            SELECT count(DISTINCT recipient.recipient_snapshot_id)::int AS used
            FROM comms.delivery_attempt attempt
            JOIN comms.recipient_snapshot recipient ON recipient.tenant_id=attempt.tenant_id AND recipient.recipient_snapshot_id=attempt.recipient_snapshot_id
            JOIN comms.communication_event communication ON communication.tenant_id=recipient.tenant_id AND communication.communication_event_id=recipient.communication_event_id
            WHERE attempt.tenant_id=${authorizedTenantId}::uuid AND attempt.channel='SMS'
              AND attempt.status NOT IN ('FAILED','CANCELLED','VOID','SKIPPED')
              AND communication.source_domain='EQUB'
              AND communication.content_payload->>'equbCycleId'=${cycle.equbCycleId}`,
                tx.platformSubscriptionPlanRequest.findMany({
                  where: {
                    tenantId: authorizedTenantId,
                    productCode: "EQUB",
                    equbCycleId: cycle.equbCycleId,
                  },
                  orderBy: { submittedAt: "desc" },
                  take: 5,
                  select: {
                    requestId: true,
                    requestType: true,
                    status: true,
                    amountEtb: true,
                    submittedAt: true,
                    reviewedAt: true,
                    reviewNote: true,
                    memberCapacityAdded: true,
                    participantCapacityAdded: true,
                    smsCapacityAdded: true,
                  },
                }),
              ]);
            let assignment = cycle.subscriptionAssignments[0];
            if (
              assignment?.billingMode === "PER_ROUND" &&
              cycle.lifecycleStatus === "ACTIVE"
            ) {
              if (activeParticipants > 0) {
                const scheduleReady = await createEqubRoundInstallments(
                  tx,
                  authorizedTenantId,
                  cycle.equbCycleId,
                  activeParticipants,
                  assignment.startedAt,
                );
                if (scheduleReady) {
                  const installments =
                    await tx.platformSubscriptionInstallment.findMany({
                      where: {
                        tenantId: authorizedTenantId,
                        subscriptionId: assignment.subscriptionId,
                      },
                      orderBy: { installmentNo: "asc" },
                      select: {
                        installmentId: true,
                        installmentNo: true,
                        amountEtb: true,
                        dueAfterRound: true,
                        dueAt: true,
                        status: true,
                        paidAt: true,
                        paymentReference: true,
                        notes: true,
                      },
                    });
                  assignment = { ...assignment, installments };
                }
              }
            }
            const plan = assignment
              ? presentPlan(
                  assignment,
                  cycle.endsOn
                    ? new Date(
                        `${cycle.endsOn.toISOString().slice(0, 10)}T20:59:59.999Z`,
                      )
                    : null,
                  await subscriptionCapacityAddons(
                    tx,
                    authorizedTenantId,
                    assignment.subscriptionId,
                    "EQUB",
                    now,
                  ),
                )
              : null;
            return {
              workspaceId: cycle.equbWorkspaceId,
              workspaceName: cycle.equbWorkspaceRef.name,
              workspaceStatus: null,
              cycleId: cycle.equbCycleId,
              cycleName: cycle.name,
              cycleStatus: cycle.lifecycleStatus,
              requestHistory: requestHistory.map((request) => ({
                ...request,
                amountEtb: request.amountEtb.toFixed(2),
                submittedAt: request.submittedAt.toISOString(),
                reviewedAt: request.reviewedAt?.toISOString() ?? null,
              })),
              plan: plan
                ? {
                    ...plan,
                    usage: {
                      activeParticipants,
                      participantLimit: plan.participantLimit,
                      remainingParticipants:
                        plan.participantLimit === null
                          ? null
                          : Math.max(
                              0,
                              plan.participantLimit - activeParticipants,
                            ),
                      smsUsedThisCycle: smsRows[0]?.used ?? 0,
                      smsIncluded: plan.includedSms,
                      smsRemainingThisCycle:
                        plan.includedSms === null
                          ? null
                          : Math.max(
                              0,
                              plan.includedSms - (smsRows[0]?.used ?? 0),
                            ),
                    },
                  }
                : null,
            };
          }),
        );
        return {
          tenantId: authorizedTenantId,
          tenantName: tenant.name,
          role: officerRole,
          product,
          asOf: now.toISOString(),
          billingModel: "PER_CYCLE",
          subscriptions: cycleSubscriptions,
        };
      },
      requestedProduct,
      workspaceId,
    );
  }

  async availableSubscriptionPlans(
    headers: Headers,
    tenantId: string,
    requestedProduct: string | undefined,
    workspaceId: string | undefined,
    cycleId?: string,
  ) {
    if (requestedProduct !== "EDIR" && requestedProduct !== "EQUB")
      throw new BadRequestException("Choose EDIR or EQUB.");
    if (
      !SharedValidation.UuidSchema.safeParse(tenantId).success ||
      !SharedValidation.UuidSchema.safeParse(workspaceId).success ||
      (cycleId && !SharedValidation.UuidSchema.safeParse(cycleId).success)
    )
      throw new BadRequestException("Invalid organization or workspace.");
    const selectedWorkspaceId = workspaceId!;
    return this.operation(
      headers,
      tenantId,
      null,
      async (tx, actorId, authorizedTenantId, product, now) => {
        if (product !== requestedProduct)
          throw new BadRequestException(
            "The requested product does not match this organization.",
          );
        await this.subscriptionOfficer(
          tx,
          actorId,
          authorizedTenantId,
          product,
          selectedWorkspaceId,
          now,
        );
        let currentCount = 0;
        let cycleRules: Record<string, Prisma.JsonValue> | null = null;
        let cycleStatus: string | null = null;
        if (product === "EDIR") {
          const workspace = await tx.edirWorkspace.findFirst({
            where: {
              tenantId: authorizedTenantId,
              edirWorkspaceId: selectedWorkspaceId,
              status: { not: "DECOMMISSIONED" },
            },
            select: { edirWorkspaceId: true },
          });
          if (!workspace || cycleId)
            throw new BadRequestException("Choose a valid EDIR workspace.");
          currentCount = await tx.edirMembership.count({
            where: {
              tenantId: authorizedTenantId,
              edirWorkspaceId: selectedWorkspaceId,
            },
          });
        } else {
          if (!cycleId) throw new BadRequestException("Choose an EQUB cycle.");
          const cycle = await tx.equbCycle.findFirst({
            where: {
              tenantId: authorizedTenantId,
              equbCycleId: cycleId,
              equbWorkspaceId: workspaceId,
            },
            select: { equbCycleId: true, lifecycleStatus: true },
          });
          if (!cycle)
            throw new BadRequestException("Choose a valid EQUB cycle.");
          cycleStatus = cycle.lifecycleStatus;
          currentCount = (
            await tx.equbCycleParticipation.findMany({
              where: {
                tenantId: authorizedTenantId,
                equbCycleId: cycleId,
                currentStatus: "ACTIVE",
              },
              distinct: ["userId"],
              select: { userId: true },
            })
          ).length;
          const rule = await tx.equbCycleRuleSnapshot.findFirst({
            where: { tenantId: authorizedTenantId, equbCycleId: cycleId },
            orderBy: { versionNo: "desc" },
            select: { rulePayload: true },
          });
          if (
            rule?.rulePayload &&
            typeof rule.rulePayload === "object" &&
            !Array.isArray(rule.rulePayload)
          )
            cycleRules = rule.rulePayload as Record<string, Prisma.JsonValue>;
        }
        const currentSubscription =
          product === "EDIR"
            ? await tx.platformSubscription.findFirst({
                where: {
                  tenantId: authorizedTenantId,
                  edirWorkspaceId: workspaceId,
                  productCode: "EDIR",
                  status: "ACTIVE",
                },
                orderBy: { startedAt: "desc" },
                select: {
                  subscriptionId: true,
                  planId: true,
                  billingMode: true,
                  billingInterval: true,
                  planSnapshot: true,
                  startedAt: true,
                },
              })
            : await tx.platformSubscription.findFirst({
                where: {
                  tenantId: authorizedTenantId,
                  equbCycleId: cycleId,
                  productCode: "EQUB",
                  status: "ACTIVE",
                },
                orderBy: { startedAt: "desc" },
                select: {
                  subscriptionId: true,
                  planId: true,
                  billingMode: true,
                  billingInterval: true,
                  planSnapshot: true,
                  startedAt: true,
                },
              });
        const roundsGenerated =
          product === "EQUB" &&
          Boolean(
            await tx.equbContributionScheduleItem.findFirst({
              where: {
                tenantId: authorizedTenantId,
                equbCycleId: cycleId,
                dueSessionNo: { gt: 0 },
                status: { notIn: ["CANCELLED", "VOID"] },
              },
              select: { equbObligationId: true },
            }),
          );
        const finishedCycle =
          product === "EQUB" &&
          ["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"].includes(
            cycleStatus ?? "",
          );
        const planChangeAllowed =
          product === "EDIR" || (!roundsGenerated && !finishedCycle);
        const currentAddons = currentSubscription
          ? await subscriptionCapacityAddons(
              tx,
              authorizedTenantId,
              currentSubscription.subscriptionId,
              product,
              now,
            )
          : { members: 0, participants: 0, sms: 0 };
        const currentSnapshot =
          currentSubscription?.planSnapshot &&
          typeof currentSubscription.planSnapshot === "object" &&
          !Array.isArray(currentSubscription.planSnapshot)
            ? (currentSubscription.planSnapshot as Record<
                string,
                Prisma.JsonValue
              >)
            : {};
        const currentSmsUsed =
          product === "EDIR"
            ? await edirSmsUsedThisPeriod(
                tx,
                authorizedTenantId,
                selectedWorkspaceId,
                currentSubscription?.billingInterval,
                currentSubscription?.startedAt,
                now,
              )
            : await equbSmsUsedThisCycle(tx, authorizedTenantId, cycleId!);
        const addonPricing =
          await tx.platformSubscriptionPricingSettings.findUnique({
            where: { settingId: 1 },
          });
        const smsUnitPrice =
          product === "EDIR"
            ? addonPricing?.edirAdditionalSmsPriceEtb
            : addonPricing?.equbAdditionalSmsPriceEtb;
        const memberUnitPrice = edirMemberAddonRate(
          addonPricing,
          currentSubscription?.billingInterval,
        );
        const participantUnitPrice = addonPricing?.equbAdditionalParticipantEtb;
        const currentLimits = {
          memberLimit:
            typeof currentSnapshot.memberLimit === "number"
              ? currentSnapshot.memberLimit + currentAddons.members
              : null,
          participantLimit:
            typeof currentSnapshot.participantLimit === "number"
              ? currentSnapshot.participantLimit + currentAddons.participants
              : null,
          includedSms:
            typeof currentSnapshot.includedSms === "number"
              ? currentSnapshot.includedSms + currentAddons.sms
              : null,
        };
        const pending = await tx.platformSubscriptionPlanRequest.findFirst({
          where: {
            tenantId: authorizedTenantId,
            productCode: product,
            status: "PENDING",
            ...(product === "EDIR"
              ? { edirWorkspaceId: workspaceId }
              : { equbCycleId: cycleId }),
          },
          orderBy: { submittedAt: "desc" },
          select: {
            requestId: true,
            planId: true,
            requestType: true,
            memberCapacityAdded: true,
            participantCapacityAdded: true,
            smsCapacityAdded: true,
            billingMode: true,
            amountEtb: true,
            status: true,
            submittedAt: true,
            paymentMethod: true,
            submittedByUserId: true,
          },
        });
        const history = await tx.platformSubscriptionPlanRequest.findMany({
          where: {
            tenantId: authorizedTenantId,
            productCode: product,
            ...(product === "EDIR"
              ? { edirWorkspaceId: workspaceId }
              : { equbCycleId: cycleId }),
            status: { not: "PENDING" },
          },
          orderBy: { submittedAt: "desc" },
          take: 5,
          select: {
            requestId: true,
            planId: true,
            requestType: true,
            memberCapacityAdded: true,
            participantCapacityAdded: true,
            smsCapacityAdded: true,
            billingMode: true,
            amountEtb: true,
            status: true,
            submittedAt: true,
            reviewedAt: true,
            reviewNote: true,
          },
        });
        const plans = await tx.platformSubscriptionPlan.findMany({
          where: { productCode: product, status: "ACTIVE" },
          orderBy: [{ tierName: "asc" }, { priceEtb: "asc" }],
          select: {
            planId: true,
            productCode: true,
            tierName: true,
            name: true,
            description: true,
            billingInterval: true,
            priceEtb: true,
            memberLimit: true,
            maxPoolEtb: true,
            participantLimit: true,
            cycleFrequency: true,
            maxTenureYears: true,
            includedSms: true,
            features: true,
          },
        });
        const options = await Promise.all(
          plans.map(async (plan) => {
            let eligible = true;
            let reason: string | null = null;
            const isCurrent = plan.planId === currentSubscription?.planId;
            if (isCurrent) {
              eligible = false;
              reason =
                "This plan is already assigned. Choose another plan or add capacity to the current plan.";
            }
            if (eligible && !planChangeAllowed) {
              eligible = false;
              reason = finishedCycle
                ? "This cycle is finished. Choose a plan when requesting the next cycle."
                : "EQUB plans cannot be changed after the first round is generated. You can still add participant or SMS capacity.";
            }
            if (
              product === "EDIR" &&
              plan.memberLimit !== null &&
              currentCount > plan.memberLimit
            ) {
              eligible = false;
              reason = `Your EDIR has ${currentCount} active members; this plan allows up to ${plan.memberLimit}.`;
            }
            if (product === "EQUB") {
              if (
                plan.participantLimit !== null &&
                currentCount > plan.participantLimit
              ) {
                eligible = false;
                reason = `This cycle has ${currentCount} active participants; this plan allows up to ${plan.participantLimit}.`;
              }
              if (eligible && cycleRules) {
                try {
                  const limits = planLimits(plan);
                  if (typeof cycleRules.frequencyCode === "string")
                    assertEqubCycleFrequency(limits, cycleRules.frequencyCode);
                  if (typeof cycleRules.contributionAmount === "string") {
                    const maximumPositions =
                      typeof cycleRules.memberCapacity === "number"
                        ? cycleRules.memberCapacity
                        : undefined;
                    assertEqubCyclePoolAmount(
                      limits,
                      cycleRules.contributionAmount,
                      currentCount,
                      maximumPositions,
                    );
                    assertEqubPlanPositionLimit(
                      limits,
                      maximumPositions,
                      currentCount,
                      cycleRules.contributionAmount,
                    );
                  }
                } catch (cause) {
                  eligible = false;
                  reason =
                    cause instanceof Error
                      ? cause.message
                      : "This plan does not fit the cycle setup.";
                }
              }
            }
            return {
              ...plan,
              priceEtb: plan.priceEtb.toFixed(2),
              maxPoolEtb: plan.maxPoolEtb?.toFixed(2) ?? null,
              features:
                product === "EDIR" &&
                plan.features &&
                typeof plan.features === "object" &&
                !Array.isArray(plan.features)
                  ? EDIR_SUBSCRIPTION_FEATURE_CATALOG.filter(
                      ({ key }) =>
                        (plan.features as Record<string, unknown>)[key] ===
                        true,
                    ).map(({ key, label }) => ({ key, label }))
                  : [],
              eligible,
              reason,
              isCurrent,
            };
          }),
        );
        return {
          tenantId: authorizedTenantId,
          product,
          workspaceId: selectedWorkspaceId,
          cycleId: cycleId ?? null,
          currentCount,
          currentSubscription: currentSubscription
            ? {
                subscriptionId: currentSubscription.subscriptionId,
                planId: currentSubscription.planId,
                billingMode: currentSubscription.billingMode,
                billingInterval: currentSubscription.billingInterval,
                memberCapacity: currentLimits.memberLimit,
                participantCapacity: currentLimits.participantLimit,
                smsCapacity: currentLimits.includedSms,
                smsUsed: currentSmsUsed,
                additionalMembers: currentAddons.members,
                additionalParticipants: currentAddons.participants,
                additionalSms: currentAddons.sms,
              }
            : null,
          roundsGenerated,
          finishedCycle,
          planChangeAllowed,
          addonPricing: {
            memberEtb: memberUnitPrice?.toFixed(2) ?? null,
            participantEtb: participantUnitPrice?.toFixed(2) ?? null,
            smsEtb: smsUnitPrice?.toFixed(4) ?? null,
          },
          pendingRequest: pending
            ? {
                requestId: pending.requestId,
                planId: pending.planId,
                requestType: pending.requestType,
                memberCapacityAdded: pending.memberCapacityAdded,
                participantCapacityAdded: pending.participantCapacityAdded,
                smsCapacityAdded: pending.smsCapacityAdded,
                billingMode: pending.billingMode,
                amountEtb: pending.amountEtb.toFixed(2),
                status: pending.status,
                submittedAt: pending.submittedAt.toISOString(),
                paymentMethod: pending.paymentMethod,
                canCancel: pending.submittedByUserId === actorId,
              }
            : null,
          requestHistory: history.map((item) => ({
            ...item,
            amountEtb: item.amountEtb.toFixed(2),
            submittedAt: item.submittedAt.toISOString(),
            reviewedAt: item.reviewedAt?.toISOString() ?? null,
          })),
          plans: options,
        };
      },
      requestedProduct,
      selectedWorkspaceId,
    );
  }

  async requestSubscriptionPlan(
    headers: Headers,
    tenantId: string,
    body: unknown,
  ) {
    const parsed =
      PlatformValidation.SubscriptionPlanRequestSchema.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        parsed.error.issues[0]?.message ??
          "Check the subscription request details.",
      );
    const input = parsed.data;
    if (!SharedValidation.UuidSchema.safeParse(tenantId).success)
      throw new BadRequestException("Invalid organization.");
    const result = await this.operation(
      headers,
      tenantId,
      null,
      async (tx, actorId, authorizedTenantId, product, now) => {
        if (product !== input.productCode)
          throw new BadRequestException(
            "The requested product does not match this organization.",
          );
        await this.subscriptionOfficer(
          tx,
          actorId,
          authorizedTenantId,
          product,
          input.workspaceId,
          now,
          true,
        );
        let activeParticipants = 0;
        let workspaceName = "";
        let cycleStatus: string | null = null;
        if (product === "EDIR") {
          await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${authorizedTenantId}::uuid AND edir_workspace_id=${input.workspaceId}::uuid FOR UPDATE`;
          const workspace = await tx.edirWorkspace.findFirst({
            where: {
              tenantId: authorizedTenantId,
              edirWorkspaceId: input.workspaceId,
              status: { not: "DECOMMISSIONED" },
            },
            select: { name: true },
          });
          if (!workspace || input.cycleId)
            throw new BadRequestException("Choose a valid EDIR workspace.");
          workspaceName = workspace.name;
          activeParticipants = await tx.edirMembership.count({
            where: {
              tenantId: authorizedTenantId,
              edirWorkspaceId: input.workspaceId,
            },
          });
        } else {
          if (!input.cycleId)
            throw new BadRequestException("Choose an EQUB cycle.");
          await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${authorizedTenantId}::uuid AND equb_cycle_id=${input.cycleId}::uuid FOR UPDATE`;
          const cycle = await tx.equbCycle.findFirst({
            where: {
              tenantId: authorizedTenantId,
              equbCycleId: input.cycleId,
              equbWorkspaceId: input.workspaceId,
            },
            select: {
              name: true,
              lifecycleStatus: true,
              equbWorkspaceRef: { select: { name: true } },
            },
          });
          if (!cycle)
            throw new BadRequestException("Choose a valid EQUB cycle.");
          cycleStatus = cycle.lifecycleStatus;
          workspaceName = `${cycle.equbWorkspaceRef.name} · ${cycle.name}`;
          activeParticipants = (
            await tx.equbCycleParticipation.findMany({
              where: {
                tenantId: authorizedTenantId,
                equbCycleId: input.cycleId,
                currentStatus: "ACTIVE",
              },
              distinct: ["userId"],
              select: { userId: true },
            })
          ).length;
        }
        const pending = await tx.platformSubscriptionPlanRequest.findFirst({
          where: {
            tenantId: authorizedTenantId,
            productCode: product,
            status: "PENDING",
            ...(product === "EDIR"
              ? { edirWorkspaceId: input.workspaceId }
              : { equbCycleId: input.cycleId }),
          },
          select: { requestId: true },
        });
        if (pending)
          throw new ConflictException(
            "A subscription plan request is already awaiting review for this workspace or cycle.",
          );
        const activeSubscription =
          product === "EDIR"
            ? await tx.platformSubscription.findFirst({
                where: {
                  tenantId: authorizedTenantId,
                  edirWorkspaceId: input.workspaceId,
                  productCode: "EDIR",
                  status: "ACTIVE",
                },
                orderBy: { startedAt: "desc" },
                select: {
                  subscriptionId: true,
                  planId: true,
                  billingMode: true,
                  billingInterval: true,
                  planSnapshot: true,
                  startedAt: true,
                },
              })
            : await tx.platformSubscription.findFirst({
                where: {
                  tenantId: authorizedTenantId,
                  equbCycleId: input.cycleId,
                  productCode: "EQUB",
                  status: "ACTIVE",
                },
                orderBy: { startedAt: "desc" },
                select: {
                  subscriptionId: true,
                  planId: true,
                  billingMode: true,
                  billingInterval: true,
                  planSnapshot: true,
                  startedAt: true,
                },
              });
        let plan: Prisma.PlatformSubscriptionPlanGetPayload<{}> | null = null;
        let billingMode: "PER_CYCLE" | "PER_ROUND" =
          product === "EQUB" ? input.billingMode : "PER_CYCLE";
        let paymentAmount: Prisma.Decimal;
        let capacityPeriodKey: string | null = null;
        const capacityAddon = input.requestType === "CAPACITY_ADDON";
        const renewal = input.requestType === "RENEWAL";
        if (renewal) {
          // Renewal keeps the current plan. It is allowed after expiry (grace or
          // suspended), so the current-period check is deliberately skipped.
          if (
            product !== "EDIR" ||
            !activeSubscription ||
            activeSubscription.planId !== input.planId
          )
            throw new ConflictException(
              "Only the currently assigned EDIR plan can be renewed.",
            );
          const quote = await edirRenewalQuote(
            tx,
            authorizedTenantId,
            input.workspaceId,
            now,
          );
          if (!quote.period.expired) {
            throw new ConflictException(
              "The current subscription period is still active. Submit a renewal request after it ends.",
            );
          }
          plan = await tx.platformSubscriptionPlan.findUnique({
            where: { planId: quote.planId },
          });
          if (!plan)
            throw new ConflictException(
              "The assigned plan could not be found.",
            );
          paymentAmount = quote.renewalPrice;
          billingMode = "PER_CYCLE";
        } else if (capacityAddon) {
          if (!activeSubscription || activeSubscription.planId !== input.planId)
            throw new ConflictException(
              "Capacity can only be added to the currently assigned plan.",
            );
          if (product === "EDIR")
            await assertEdirSubscriptionCurrent(
              tx,
              authorizedTenantId,
              input.workspaceId,
              now,
            );
          if (
            product === "EQUB" &&
            [
              "COMPLETED",
              "CLOSED",
              "CANCELLED",
              "ARCHIVED",
              "FINISHED",
            ].includes(cycleStatus ?? "")
          )
            throw new ConflictException(
              "This EQUB cycle is finished. Add capacity when a new cycle is active.",
            );
          plan = await tx.platformSubscriptionPlan.findUnique({
            where: { planId: activeSubscription.planId },
          });
          if (!plan)
            throw new ConflictException(
              "The assigned plan could not be found.",
            );
          const snapshot =
            activeSubscription.planSnapshot &&
            typeof activeSubscription.planSnapshot === "object" &&
            !Array.isArray(activeSubscription.planSnapshot)
              ? (activeSubscription.planSnapshot as Record<
                  string,
                  Prisma.JsonValue
                >)
              : {};
          if (
            input.memberCapacityAdded &&
            (product !== "EDIR" || snapshot.memberLimit == null)
          )
            throw new ConflictException(
              "This plan does not have a capped member capacity to increase.",
            );
          if (
            input.participantCapacityAdded &&
            (product !== "EQUB" || snapshot.participantLimit == null)
          )
            throw new ConflictException(
              "This plan does not have a capped participant capacity to increase.",
            );
          if (input.smsCapacityAdded && snapshot.includedSms == null)
            throw new ConflictException(
              "This plan does not have a capped SMS allowance to increase.",
            );
          const pricing =
            await tx.platformSubscriptionPricingSettings.findUnique({
              where: { settingId: 1 },
            });
          const memberRate = edirMemberAddonRate(
            pricing,
            activeSubscription.billingInterval,
          );
          const participantRate = pricing?.equbAdditionalParticipantEtb;
          const smsRate =
            product === "EDIR"
              ? pricing?.edirAdditionalSmsPriceEtb
              : pricing?.equbAdditionalSmsPriceEtb;
          const line = (
            quantity: number,
            rate: Prisma.Decimal | null | undefined,
            label: string,
          ) => {
            if (!quantity) return new Prisma.Decimal(0);
            if (!rate || rate.lessThanOrEqualTo(0))
              throw new ConflictException(
                `The platform administrator has not configured a price for additional ${label}.`,
              );
            return rate.mul(quantity);
          };
          paymentAmount = line(input.memberCapacityAdded, memberRate, "members")
            .add(
              line(
                input.participantCapacityAdded,
                participantRate,
                "participants",
              ),
            )
            .add(line(input.smsCapacityAdded, smsRate, "SMS messages"))
            .toDecimalPlaces(2);
          if (paymentAmount.lessThanOrEqualTo(0))
            throw new ConflictException(
              "The capacity add-on must have a payment amount greater than zero.",
            );
          if (product === "EDIR" && input.smsCapacityAdded > 0)
            capacityPeriodKey = edirSmsPeriodKey(
              now,
              activeSubscription.billingInterval,
              activeSubscription.startedAt,
            );
          billingMode =
            activeSubscription.billingMode === "PER_ROUND"
              ? "PER_ROUND"
              : "PER_CYCLE";
        } else {
          if (product === "EQUB") {
            if (
              [
                "COMPLETED",
                "CLOSED",
                "CANCELLED",
                "ARCHIVED",
                "FINISHED",
              ].includes(cycleStatus ?? "")
            )
              throw new ConflictException(
                "This EQUB cycle is finished. Choose a plan when requesting the next cycle.",
              );
            const roundsGenerated = Boolean(
              await tx.equbContributionScheduleItem.findFirst({
                where: {
                  tenantId: authorizedTenantId,
                  equbCycleId: input.cycleId,
                  dueSessionNo: { gt: 0 },
                  status: { notIn: ["CANCELLED", "VOID"] },
                },
                select: { equbObligationId: true },
              }),
            );
            if (roundsGenerated)
              throw new ConflictException(
                "EQUB plans cannot be changed after the first round is generated. You can still add participant or SMS capacity.",
              );
          }
          if (activeSubscription?.planId === input.planId)
            throw new ConflictException(
              "This plan is already assigned. Choose another plan or submit a capacity add-on request.",
            );
          plan = await tx.platformSubscriptionPlan.findFirst({
            where: {
              planId: input.planId,
              productCode: product,
              status: "ACTIVE",
            },
          });
          if (!plan)
            throw new BadRequestException(`Choose an active ${product} plan.`);
          await this.assertRequestedPlanFits(
            tx,
            authorizedTenantId,
            input.workspaceId,
            input.cycleId,
            product,
            plan,
          );
          paymentAmount =
            product === "EQUB" && input.billingMode === "PER_ROUND"
              ? firstRoundPayment(plan.priceEtb, activeParticipants)
              : plan.priceEtb;
          if (
            product === "EQUB" &&
            input.billingMode === "PER_ROUND" &&
            activeParticipants < 1
          )
            throw new ConflictException(
              "Add at least one active participant before requesting a per-round plan.",
            );
        }
        const requestedPlanSnapshot: Prisma.InputJsonObject =
          capacityAddon || renewal
            ? (activeSubscription!.planSnapshot as Prisma.InputJsonObject)
            : {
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
                features: plan.features as Prisma.InputJsonValue,
              };
        if (input.evidenceFileId) {
          const file = await tx.recordsFileObject.findFirst({
            where: {
              tenantId: authorizedTenantId,
              fileId: input.evidenceFileId,
              status: "ACTIVE",
            },
            select: { fileId: true },
          });
          if (!file)
            throw new BadRequestException(
              "Choose an active payment document uploaded to this organization.",
            );
        }
        const paymentDate = new Date(`${input.paymentDate}T12:00:00.000Z`);
        const request = await tx.platformSubscriptionPlanRequest.create({
          data: {
            tenantId: authorizedTenantId,
            productCode: product,
            edirWorkspaceId: product === "EDIR" ? input.workspaceId : null,
            equbCycleId: product === "EQUB" ? input.cycleId! : null,
            planId: plan.planId,
            requestedPlanSnapshot,
            requestType: input.requestType,
            billingMode,
            memberCapacityAdded: input.memberCapacityAdded,
            participantCapacityAdded: input.participantCapacityAdded,
            smsCapacityAdded: input.smsCapacityAdded,
            capacityPeriodKey,
            amountEtb: paymentAmount,
            paymentMethod: input.paymentMethod,
            paymentDate,
            paymentReference: input.paymentReference || null,
            evidenceFileId: input.evidenceFileId ?? null,
            note: input.note || null,
            submittedByUserId: actorId,
          },
        });
        await tx.auditAuditEvent.create({
          data: {
            tenantId: authorizedTenantId,
            actorUserId: actorId,
            effectiveActorUserId: actorId,
            domain: product,
            resourceType: "SUBSCRIPTION_PLAN_REQUEST",
            resourceId: request.requestId,
            action: `${product}_${capacityAddon ? "SUBSCRIPTION_CAPACITY_ADDON" : renewal ? "SUBSCRIPTION_RENEWAL" : "SUBSCRIPTION_PLAN"}_REQUEST_SUBMITTED`,
            correlationId: randomUUID(),
            contextJson: {
              before: null,
              after: {
                requestType: request.requestType,
                workspaceName,
                planId: plan.planId,
                planName: plan.tierName ?? plan.name,
                billingMode: request.billingMode,
                amountEtb: paymentAmount.toFixed(2),
                paymentMethod: request.paymentMethod,
                paymentReference: request.paymentReference,
                paymentDate: paymentDate.toISOString(),
                memberCapacityAdded: request.memberCapacityAdded,
                participantCapacityAdded: request.participantCapacityAdded,
                smsCapacityAdded: request.smsCapacityAdded,
              },
            },
          },
        });
        return {
          requestId: request.requestId,
          product,
          requestType: request.requestType,
          workspaceId: input.workspaceId,
          amountEtb: paymentAmount.toFixed(2),
          billingMode: request.billingMode,
          planName: plan.tierName ?? plan.name,
          workspaceName,
          memberCapacityAdded: request.memberCapacityAdded,
          participantCapacityAdded: request.participantCapacityAdded,
          smsCapacityAdded: request.smsCapacityAdded,
        };
      },
      input.productCode,
      input.workspaceId,
    );
    await notifyPlatformAdmins({
      eventType:
        result.requestType === "CAPACITY_ADDON"
          ? "PLATFORM_CAPACITY_ADDON_REQUESTED"
          : "PLATFORM_SUBSCRIPTION_PLAN_REQUESTED",
      product: result.product,
      tenantId,
      workspaceId: result.workspaceId,
      payload: {
        requestId: result.requestId,
        requestType: result.requestType,
        workspaceName: result.workspaceName,
        planName: result.planName,
        amountEtb: result.amountEtb,
        billingMode: result.billingMode,
        memberCapacityAdded: result.memberCapacityAdded,
        participantCapacityAdded: result.participantCapacityAdded,
        smsCapacityAdded: result.smsCapacityAdded,
      },
    });
    return { ...result, status: "PENDING" };
  }

  async cancelSubscriptionPlanRequest(
    headers: Headers,
    tenantId: string,
    requestId: string,
  ) {
    if (
      !SharedValidation.UuidSchema.safeParse(tenantId).success ||
      !SharedValidation.UuidSchema.safeParse(requestId).success
    ) {
      throw new BadRequestException("Invalid subscription request.");
    }

    console.log("cancelSubscriptionPlanRequest", { tenantId, requestId });

    return this.operation(
      headers,
      tenantId,
      null,
      async (tx, actorId, authorizedTenantId, product, now) => {
        const request = await tx.platformSubscriptionPlanRequest.findFirst({
          where: { tenantId: authorizedTenantId, requestId },
          select: {
            requestId: true,
            productCode: true,
            edirWorkspaceId: true,
            equbCycleId: true,
            requestType: true,
            status: true,
            amountEtb: true,
            planId: true,
            submittedByUserId: true,
          },
        });
        if (!request)
          throw new NotFoundException("Subscription request not found.");
        if (request.productCode !== product) {
          throw new BadRequestException(
            "The subscription request does not match this organization.",
          );
        }
        if (request.submittedByUserId !== actorId) {
          throw new ForbiddenException(
            "Only the user who submitted this request can cancel it.",
          );
        }
        if (request.status !== "PENDING") {
          throw new ConflictException(
            "Only pending subscription requests can be cancelled.",
          );
        }

        let workspaceId = request.edirWorkspaceId;
        if (product === "EQUB") {
          if (!request.equbCycleId) {
            throw new ConflictException(
              "This EQUB request has no cycle scope.",
            );
          }
          const cycle = await tx.equbCycle.findFirst({
            where: {
              tenantId: authorizedTenantId,
              equbCycleId: request.equbCycleId,
            },
            select: { equbWorkspaceId: true },
          });
          if (!cycle) throw new NotFoundException("EQUB cycle not found.");
          workspaceId = cycle.equbWorkspaceId;
        }
        if (!workspaceId) {
          throw new ConflictException(
            "This subscription request has no workspace scope.",
          );
        }
        await this.subscriptionOfficer(
          tx,
          actorId,
          authorizedTenantId,
          product,
          workspaceId,
          now,
          true,
        );

        await tx.$queryRaw`
        SELECT request_id FROM platform.subscription_plan_request
        WHERE tenant_id=${authorizedTenantId}::uuid AND request_id=${requestId}::uuid
        FOR UPDATE
      `;
        const pendingRequest =
          await tx.platformSubscriptionPlanRequest.findFirst({
            where: {
              tenantId: authorizedTenantId,
              requestId,
              status: "PENDING",
              submittedByUserId: actorId,
            },
            select: { requestId: true },
          });
        if (!pendingRequest) {
          throw new ConflictException(
            "This subscription request is no longer pending.",
          );
        }

        await tx.platformSubscriptionPlanRequest.update({
          where: { requestId },
          data: { status: "CANCELLED" },
        });
        await tx.auditAuditEvent.create({
          data: {
            tenantId: authorizedTenantId,
            actorUserId: actorId,
            effectiveActorUserId: actorId,
            domain: product,
            resourceType: "SUBSCRIPTION_PLAN_REQUEST",
            resourceId: requestId,
            action: `${product}_SUBSCRIPTION_REQUEST_CANCELLED`,
            correlationId: randomUUID(),
            contextJson: {
              before: { status: "PENDING" },
              after: {
                requestType: request.requestType,
                status: "CANCELLED",
                planId: request.planId,
                amountEtb: request.amountEtb.toFixed(2),
              },
            },
          },
        });
        return { requestId, status: "CANCELLED" };
      },
    );
  }

  async update(headers: Headers, tenantId: string, input: unknown) {
    return this.operation(
      headers,
      tenantId,
      "TENANT_SETTINGS_UPDATE",
      async (tx, actorId, authorizedTenantId, product, now) => {
        if (!SharedValidation.UuidSchema.safeParse(tenantId).success)
          throw new BadRequestException();
        const parsed =
          PlatformValidation.TenantSettingUpdateSchema.safeParse(input);
        if (!parsed.success)
          throw new BadRequestException("Invalid tenant setting value.");
        const { key } = parsed.data;
        const profileKey = isProfileSetting(key);
        const productKeys: readonly string[] =
          product === "EDIR"
            ? EDIR_TENANT_SETTING_KEYS
            : EQUB_TENANT_SETTING_KEYS;
        if (!profileKey && !productKeys.includes(key))
          throw new BadRequestException(
            "This setting is not available for the tenant's product.",
          );
        const value = parsed.data.value as string;
        if (!profileKey) {
          const stored = await tx.platformTenantSettings.findUnique({
            where: { tenantId: authorizedTenantId },
            select: { settings: true, updatedAt: true },
          });
          const currentValues =
            stored?.settings &&
            typeof stored.settings === "object" &&
            !Array.isArray(stored.settings)
              ? (stored.settings as Record<string, unknown>)
              : {};
          const previousValue =
            typeof currentValues[key] === "string"
              ? (currentValues[key] as string)
              : "";
          const normalizedValue = value.trim();
          if (previousValue === normalizedValue) {
            const prior = await tx.$queryRaw<
              { actor_user_id: string | null; occurred_at: Date }[]
            >`
            SELECT actor_user_id, occurred_at FROM audit.audit_event
            WHERE tenant_id=${authorizedTenantId}::uuid AND resource_type='TENANT_SETTING'
              AND resource_id=${authorizedTenantId}::uuid AND action='TENANT_SETTING_UPDATED'
              AND context_json->>'settingKey'=${key}
            ORDER BY occurred_at DESC, audit_event_id DESC LIMIT 1`;
            return {
              tenantId: authorizedTenantId,
              key,
              value: previousValue,
              updatedBy: prior[0]?.actor_user_id ?? null,
              updatedAt: (
                prior[0]?.occurred_at ??
                stored?.updatedAt ??
                now
              ).toISOString(),
              changed: false,
            };
          }
          const updated = await tx.platformTenantSettings.upsert({
            where: { tenantId: authorizedTenantId },
            create: {
              tenantId: authorizedTenantId,
              settings: { [key]: normalizedValue },
              updatedAt: now,
            },
            update: {
              settings: {
                ...currentValues,
                [key]: normalizedValue,
              } as Prisma.InputJsonValue,
              updatedAt: now,
            },
            select: { updatedAt: true },
          });
          await tx.auditAuditEvent.create({
            data: {
              tenantId: authorizedTenantId,
              actorUserId: actorId,
              effectiveActorUserId: actorId,
              domain: product,
              resourceType: "TENANT_SETTING",
              resourceId: authorizedTenantId,
              action: "TENANT_SETTING_UPDATED",
              correlationId: randomUUID(),
              contextJson: {
                product,
                settingKey: key,
                previousValue,
                newValue: normalizedValue,
              },
            },
          });
          return {
            tenantId: authorizedTenantId,
            key,
            value: normalizedValue,
            updatedBy: actorId,
            updatedAt: updated.updatedAt.toISOString(),
            changed: true,
          };
        }
        const current = await tx.platformTenant.findFirstOrThrow({
          where: { tenantId: authorizedTenantId },
          select: { name: true, description: true, updatedAt: true },
        });
        const previousValue = profileValue(current, key);
        const normalizedValue = value.trim();
        if (previousValue === normalizedValue) {
          const prior = await tx.$queryRaw<
            { actor_user_id: string | null; occurred_at: Date }[]
          >`
          SELECT actor_user_id, occurred_at FROM audit.audit_event
          WHERE tenant_id=${authorizedTenantId}::uuid AND resource_type='TENANT_SETTING'
            AND resource_id=${authorizedTenantId}::uuid AND action='TENANT_SETTING_UPDATED'
            AND context_json->>'settingKey'=${key}
          ORDER BY occurred_at DESC, audit_event_id DESC LIMIT 1`;
          return {
            tenantId: authorizedTenantId,
            key,
            value: previousValue,
            updatedBy: prior[0]?.actor_user_id ?? null,
            updatedAt: (
              prior[0]?.occurred_at ?? current.updatedAt
            ).toISOString(),
            changed: false,
          };
        }
        const updateData =
          key === "name"
            ? { name: normalizedValue, updatedAt: now }
            : { description: normalizedValue || null, updatedAt: now };
        const updated = await tx.platformTenant.update({
          where: { tenantId: authorizedTenantId },
          data: updateData,
          select: { name: true, description: true, updatedAt: true },
        });
        await tx.auditAuditEvent.create({
          data: {
            tenantId: authorizedTenantId,
            actorUserId: actorId,
            effectiveActorUserId: actorId,
            domain: product,
            resourceType: "TENANT_SETTING",
            resourceId: authorizedTenantId,
            action: "TENANT_SETTING_UPDATED",
            correlationId: randomUUID(),
            contextJson: {
              product,
              settingKey: key,
              previousValue,
              newValue: normalizedValue,
            },
          },
        });
        return {
          tenantId: authorizedTenantId,
          key,
          value: profileValue(updated, key),
          updatedBy: actorId,
          updatedAt: updated.updatedAt.toISOString(),
          changed: true,
        };
      },
    );
  }
}
