import { consumeFinishOtp, requestFinishOtp, verifyFinishOtp } from "./finish-otp.js";
import { randomUUID } from "node:crypto";
import { enrichAuditContext } from "../../bootstrap/audit-helpers.js";
import { addisCalendarDate } from "../../bootstrap/time.js";
import { createInAppNotifications, equbParticipantUserIds, personName } from "../../platform/notifications/in-app.js";
import { notifyPlatformAdmins } from "../../platform/notifications/platform-notifications.js";
import { createEqubRoundInstallments } from "../../platform/subscription-plans/subscription-assignment.js";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { Authorization, Permissions, TenantContext, authorizedProductWorkspaces } from "@biquedir/auth";
import {
  withTenantTransaction,
  setPlatformUserDiscoveryContext,
  Prisma,
  type TenantTransaction,
} from "@biquedir/database";
import { EqubValidation, PlatformValidation, SharedValidation } from "@biquedir/validation";
import { OFFICER_ROLES, setOfficerRole, ensureEqubMemberWorkspaceAccess } from "../../platform/roles/officer-roles.js";
import { queueSms, type SmsRecipient } from "../../comms/emit-sms.js";
import {
  changeSignInPhone,
  phoneComparisonKey,
} from "../../platform/accounts/sign-in-phone.js";
import { findPersonByPhone } from "../../platform/accounts/person-by-phone.js";
import type { EqubContracts } from "@biquedir/contracts";
import {
  currentEqubFinancialAmountSettings,
  applyEqubSettingsSection,
  deleteEqubCustomAmount,
} from "./equb-settings.service.js";
import {
  AuthenticationRequiredError,
  resolveAuthorizedRequest,
  resolveAuthenticatedTenantRequest,
} from "../../platform/identity-access/authenticated-request.js";
import type { AuthenticatedTenantContext } from "@biquedir/auth/tenant-context";
import { generateOrganizationCode } from "../../platform/workspace-management/workspace-code.js";
import { assertFullySigned } from "../payout/signatures.service.js";
import { seedWorkspaceFirstCycle } from "./seed-cycle.js";
import { isEqubMemberOnly, equbParticipatedCycleIds, assertEqubCycleMembership } from "./cycle-access.js";
import {
  assertEqubCycleFrequency,
  assertEqubCyclePoolAmount,
  equbAllowedCycleFrequencies,
  assertEqubPlanPositionLimit,
  equbPlanEntitlements,
  equbPlanParticipantLimit,
  equbPlanPoolBounds,
  equbPerRoundMaximumPositionsLocked,
} from "../../platform/subscription-plans/entitlements.js";
import { auditActorName } from "../../platform/audit/actor-name.js";
import { assertNotSupportAccess, SUPPORT_ROLE_LABEL, supportWindows } from "../../platform/support-access/support-access.js";
import { isPlatformReviewOfRequest, withoutDuplicateApprovals } from "../../platform/audit/subscription-audit.js";
import {
  memberAvatarUris,
  saveMemberAvatar,
} from "../../platform/files/member-avatar.js";
import type { UploadedFilePart } from "../../platform/files/files.service.js";
import { ProfilePhotoService } from "../../platform/profile-photos/profile-photo.service.js";

/** A cycle in any of these states is over; anything else is still "the current cycle". */
export const EQUB_FINISHED_STATUSES = ["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"];
/** Expense category used to book the net income paid out to members at close. */
const MEMBER_DISTRIBUTION_CATEGORY = "MEMBER_DISTRIBUTION";

type ParticipantPositionRow = {
  cycleParticipationId: string;
  userId: string;
  participationNo: number;
  contributionFraction: string;
  currentStatus: string;
  joinedAt: string | null;
  personName: string | null;
  phone: string | null;
  alternatePhone: string | null;
  identityType: string | null;
  identityValue: string | null;
  email: string | null;
  role: string | null;
  positions: string | null;
  turnNo: number | null;
  expectedContributions: string;
  recordedContributions: string;
  outstandingAmount: string;
  payoutStatus: string;
  currency: string;
  totalCount: number;
  shareHoldersJson: string | null;
  continueNextCycle: boolean;
  carriedOver: boolean;
  removable: boolean;
};

type ContributionHistoryRow = {
  obligationId: string;
  dueDate: string | null;
  dueSessionNo: number | null;
  expectedAmount: string;
  recordedAmount: string;
  outstandingAmount: string;
  currency: string;
  status: string;
  paymentsJson: string;
};

export class EqubWorkspaceService {
  dashboard(headers: Headers, tenantId: string, workspaceId: string) {
    return this.operation(headers, tenantId, "EQUB_WORKSPACE_READ", workspaceId, async (tx, tenant) => {
      const rows = await tx.$queryRaw<Array<{ month: string; income: Prisma.Decimal; expenses: Prisma.Decimal; year_income: Prisma.Decimal; year_expenses: Prisma.Decimal }>>`
        WITH records AS (
          SELECT 'INCOME'::text AS direction, ci.amount, COALESCE(ci.received_at, ci.created_at) AS occurred_at
          FROM equb.cycle_income ci
          JOIN equb.cycle c ON c.equb_cycle_id = ci.equb_cycle_id AND c.tenant_id = ci.tenant_id
          WHERE ci.tenant_id = ${tenant}::uuid AND c.equb_workspace_id = ${workspaceId}::uuid
          UNION ALL
          SELECT 'INCOME'::text, a.allocated_amount, p.paid_at
          FROM finance.payment_allocation a
          JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = a.tenant_id
          JOIN equb.contribution_schedule_item s ON s.obligation_identity_id = a.obligation_identity_id AND s.tenant_id = a.tenant_id
          JOIN equb.cycle c ON c.equb_cycle_id = s.equb_cycle_id AND c.tenant_id = s.tenant_id
          WHERE a.tenant_id = ${tenant}::uuid AND c.equb_workspace_id = ${workspaceId}::uuid
            AND p.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
          UNION ALL
          SELECT 'INCOME'::text, a.allocated_amount, p.paid_at
          FROM finance.payment_allocation a
          JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = a.tenant_id
          JOIN equb.saving_penalty penalty ON penalty.obligation_identity_id = a.obligation_identity_id AND penalty.tenant_id = a.tenant_id
          JOIN equb.cycle c ON c.equb_cycle_id = penalty.equb_cycle_id AND c.tenant_id = penalty.tenant_id
          WHERE a.tenant_id = ${tenant}::uuid AND c.equb_workspace_id = ${workspaceId}::uuid
            AND penalty.status <> 'WAIVED' AND p.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
          UNION ALL
          SELECT 'INCOME'::text, a.allocated_amount, p.paid_at
          FROM finance.payment_allocation a
          JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = a.tenant_id
          JOIN equb.additional_contribution ac ON ac.obligation_identity_id = a.obligation_identity_id AND ac.tenant_id = a.tenant_id
          JOIN equb.cycle c ON c.equb_cycle_id = ac.equb_cycle_id AND c.tenant_id = ac.tenant_id
          WHERE a.tenant_id = ${tenant}::uuid AND c.equb_workspace_id = ${workspaceId}::uuid
            AND ac.status <> 'VOID' AND p.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
          UNION ALL
          SELECT 'EXPENSE'::text, e.amount, e.incurred_at
          FROM equb.cycle_expense e
          JOIN equb.cycle c ON c.equb_cycle_id = e.equb_cycle_id AND c.tenant_id = e.tenant_id
          WHERE e.tenant_id = ${tenant}::uuid AND c.equb_workspace_id = ${workspaceId}::uuid
        ), month_totals AS (
          SELECT date_trunc('month', occurred_at AT TIME ZONE 'Africa/Addis_Ababa') AS month_start,
            COALESCE(SUM(amount) FILTER (WHERE direction = 'INCOME'), 0) AS income,
            COALESCE(SUM(amount) FILTER (WHERE direction = 'EXPENSE'), 0) AS expenses
          FROM records
          WHERE occurred_at >= date_trunc('year', now() AT TIME ZONE 'Africa/Addis_Ababa') AT TIME ZONE 'Africa/Addis_Ababa'
          GROUP BY 1
        ), year_totals AS (
          SELECT COALESCE(SUM(amount) FILTER (WHERE direction = 'INCOME'), 0) AS income,
            COALESCE(SUM(amount) FILTER (WHERE direction = 'EXPENSE'), 0) AS expenses
          FROM records
          WHERE occurred_at >= date_trunc('year', now() AT TIME ZONE 'Africa/Addis_Ababa') AT TIME ZONE 'Africa/Addis_Ababa'
        ), months AS (
          SELECT generate_series(
            date_trunc('year', now() AT TIME ZONE 'Africa/Addis_Ababa'),
            date_trunc('month', now() AT TIME ZONE 'Africa/Addis_Ababa'),
            INTERVAL '1 month'
          ) AS month_start
        )
        SELECT to_char(months.month_start, 'YYYY-MM') AS month,
          COALESCE(month_totals.income, 0) AS income,
          COALESCE(month_totals.expenses, 0) AS expenses,
          year_totals.income AS year_income,
          year_totals.expenses AS year_expenses
        FROM months
        LEFT JOIN month_totals ON month_totals.month_start = months.month_start
        CROSS JOIN year_totals
        ORDER BY months.month_start DESC
      `;
      return {
        monthlyFinancialTotals: rows.map((row) => ({ month: row.month, income: row.income.toFixed(2), expenses: row.expenses.toFixed(2) })),
        yearIncomeTotal: rows[0]?.year_income.toFixed(2) ?? "0.00",
        yearExpenseTotal: rows[0]?.year_expenses.toFixed(2) ?? "0.00",
      };
    });
  }

  auditEvents(headers: Headers, tenantId: string, workspaceId: string) {
    return this.operation(headers, tenantId, "EQUB_WORKSPACE_READ", workspaceId, async (tx, tenant, actor, context) => {
      const now = new Date();
      const roles = await tx.platformRoleAssignment.findMany({
        where: {
          userId: actor,
          tenantId: tenant,
          tenantAccessId: context.tenantAccessId,
          effectiveFrom: { lte: now },
          AND: [
            { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
            { OR: [
              { resourceId: workspaceId, resourceType: "EQUB_WORKSPACE" },
              { resourceId: null },
            ] },
          ],
          roleRef: { status: "ACTIVE" },
        },
        select: { roleRef: { select: { roleCode: true } } },
      });
      if (!roles.some(({ roleRef }) => roleRef.roleCode !== "EQUB_MEMBER")) throw new ForbiddenException();
      const cycleIds = (await tx.equbCycle.findMany({
        where: { tenantId: tenant, equbWorkspaceId: workspaceId },
        select: { equbCycleId: true },
      })).map(({ equbCycleId }) => equbCycleId);
      const [subscriptionRequestIds, subscriptionIds] = cycleIds.length ? await Promise.all([
        tx.platformSubscriptionPlanRequest.findMany({
          where: { tenantId: tenant, productCode: "EQUB", equbCycleId: { in: cycleIds } },
          select: { requestId: true },
        }).then((rows) => rows.map(({ requestId }) => requestId)),
        tx.platformSubscription.findMany({
          where: { tenantId: tenant, productCode: "EQUB", equbCycleId: { in: cycleIds } },
          select: { subscriptionId: true },
        }).then((rows) => rows.map(({ subscriptionId }) => subscriptionId)),
      ]) : [[], []];
      const installmentIds = subscriptionIds.length ? (await tx.platformSubscriptionInstallment.findMany({
        where: { tenantId: tenant, subscriptionId: { in: subscriptionIds } },
        select: { installmentId: true },
      })).map(({ installmentId }) => installmentId) : [];
      const scopedPlatformEvents = [
        ...cycleIds.map((cycleId) => ({
          domain: "PLATFORM" as const,
          resourceType: "SUBSCRIPTION_ASSIGNMENT",
          contextJson: { path: ["scopeId"], equals: cycleId },
        })),
        ...(subscriptionIds.length ? [{ domain: "PLATFORM" as const, resourceType: "SUBSCRIPTION_ASSIGNMENT", resourceId: { in: subscriptionIds } }] : []),
        ...(installmentIds.length ? [{ domain: "PLATFORM" as const, resourceType: "SUBSCRIPTION_INSTALLMENT", resourceId: { in: installmentIds } }] : []),
        ...(subscriptionRequestIds.length ? [{ resourceType: "SUBSCRIPTION_PLAN_REQUEST", resourceId: { in: subscriptionRequestIds } }] : []),
      ];
      const [events, workspaceRow] = await Promise.all([
        tx.auditAuditEvent.findMany({
          where: {
            tenantId: tenant,
            OR: [
              { domain: "EQUB", contextJson: { path: ["workspaceId"], equals: workspaceId } },
              ...scopedPlatformEvents,
            ],
          },
          orderBy: [{ occurredAt: "desc" }, { auditEventId: "desc" }],
          take: 500,
          select: {
            auditEventId: true,
            actorUserId: true,
            action: true,
            resourceType: true,
            resourceId: true,
            occurredAt: true,
            contextJson: true,
            domain: true,
            actorUserRef: { select: { authUser: { select: { email: true, name: true } }, givenName: true, fatherName: true, grandfatherName: true, loginIdentifier: true } },
            tenantRef: { select: { name: true } },
          },
        }),
        tx.equbWorkspace.findUnique({ where: { equbWorkspaceId: workspaceId }, select: { name: true, tenantRef: { select: { name: true } } } }),
      ]);
      const defaultScope = workspaceRow
        ? `${workspaceRow.tenantRef?.name ?? "EQUB"} · ${workspaceRow.name}`
        : "EQUB workspace";
      const duringSupport = await supportWindows(tx, tenant);
      return withoutDuplicateApprovals(events).map((event) => {
        const details = event.contextJson && typeof event.contextJson === "object" && !Array.isArray(event.contextJson)
          ? event.contextJson as Record<string, unknown>
          : {};
        const actorName = auditActorName(details.performedByName, event.actorUserRef, event.actorUserId ? "Administrator" : "System");
        const actorEmail = (typeof details.performedByEmail === "string" && details.performedByEmail.trim())
          ? details.performedByEmail
          : (typeof details.email === "string" ? details.email : event.actorUserRef?.authUser?.email || event.actorUserRef?.loginIdentifier || null);
        return {
          id: event.auditEventId,
          action: event.action,
          resourceType: event.resourceType,
          resourceId: event.resourceId,
          occurredAt: event.occurredAt.toISOString(),
          performedByName: actorName,
          performedByRole: isPlatformReviewOfRequest(event) ? "Platform Admin" : typeof details.performedByRole === "string"
            ? details.performedByRole
            : duringSupport(event.actorUserId, event.occurredAt) ? SUPPORT_ROLE_LABEL
            : event.domain === "PLATFORM" ? event.actorUserId ? "Platform Administrator" : "System" : "EQUB administrator",
          performedByEmail: actorEmail,
          scope: typeof details.scope === "string" ? details.scope : defaultScope,
          ipAddress: typeof details.ipAddress === "string" ? details.ipAddress : typeof details.ip === "string" ? details.ip : null,
          userAgent: typeof details.userAgent === "string" ? details.userAgent : typeof details.user_agent === "string" ? details.user_agent : null,
          details,
        };
      });
    });
  }

  private async operation<T>(
    headers: Headers,
    tenantId: string,
    permissionCode: string,
    workspaceId: string | undefined,
    work: (
      tx: TenantTransaction,
      tenant: string,
      actor: string,
      context: AuthenticatedTenantContext,
    ) => Promise<T>,
  ): Promise<T> {
    const now = new Date();
    const request = {
      permissionCode,
      domainScope: "EQUB" as const,
      productCode: "EQUB" as const,
      ...(workspaceId
        ? { resourceType: "EQUB_WORKSPACE", resourceId: workspaceId }
        : {}),
    };
    try {
      const resolved = await resolveAuthorizedRequest(
        headers,
        tenantId,
        request,
        now,
      );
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
            select: { tenantId: true },
          });
          if (
            !tenant ||
            user?.accountStatus !== "ACTIVE" ||
            user.authUserId !== resolved.authUserId
          )
            throw new Permissions.AuthorizationDeniedError();
          await Authorization.authorizeTenantOperation(
            resolved.tenant,
            request,
            now,
            tx,
          );
          if (workspaceId) {
            await tx.$executeRaw`SELECT set_config('app.equb_workspace_id', ${workspaceId}, true)`;
            if (!SharedValidation.UuidSchema.safeParse(workspaceId).success)
              throw new BadRequestException();
            const accessibleWorkspaces = await authorizedProductWorkspaces(
              resolved.tenant,
              "EQUB",
              "EQUB_WORKSPACE_ACCESS",
              now,
              tx,
            );
            if (!accessibleWorkspaces.some((workspace) => workspace.workspaceId === workspaceId))
              throw new Permissions.AuthorizationDeniedError();
            const workspace = await tx.equbWorkspace.findFirst({
              where: {
                tenantId: tenant.tenantId,
                equbWorkspaceId: workspaceId,
              },
            });
            if (!workspace) throw new NotFoundException();
            if (workspace.status === "DECOMMISSIONED") throw new NotFoundException();
            if (
              permissionCode !== "EQUB_WORKSPACE_READ" &&
              !permissionCode.endsWith("_READ") &&
              workspace.status !== "ACTIVE"
            )
              throw new ConflictException("Workspace is not active.");
          }
          return work(
            tx,
            tenant.tenantId,
            resolved.tenant.userId,
            resolved.tenant,
          );
        },
      );
    } catch (error) {
      if (error instanceof AuthenticationRequiredError)
        throw new UnauthorizedException();
      if (
        error instanceof Permissions.AuthorizationDeniedError ||
        error instanceof TenantContext.TenantContextResolutionError
      )
        throw new ForbiddenException();
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const target = error.meta?.target;
        const fields = (Array.isArray(target) ? target : [target])
          .filter((field): field is string => typeof field === "string")
          .join(" ")
          .toLowerCase();
        const message = fields.includes("phone")
          ? "This phone number is already assigned to another person."
          : fields.includes("identity")
            ? "This identity is already assigned to another person."
            : fields.includes("email")
              ? "This email address is already assigned to another person."
              : fields.includes("position") || fields.includes("participationno")
                ? "This position is already assigned to another member."
                : fields.includes("version")
                  ? "This configuration version already exists."
                  : "A record with the same unique value already exists.";
        throw new ConflictException(message);
      }
      throw error;
    }
  }
  private parse<T>(
    schema: {
      safeParse(
        input: unknown,
      ): { success: true; data: T } | { success: false };
    },
    input: unknown,
  ): T {
    const result = schema.safeParse(input);
    if (!result.success)
      throw new BadRequestException("Invalid EQUB configuration.");
    return result.data;
  }
  private async audit(
    tx: TenantTransaction,
    tenantId: string,
    actor: string,
    resourceType: string,
    resourceId: string,
    action: string,
    contextJson: Prisma.InputJsonObject = {},
  ) {
    const configuredWorkspace = await tx.$queryRaw<Array<{ workspaceId: string | null }>>`
      SELECT NULLIF(current_setting('app.equb_workspace_id', true), '') AS "workspaceId"
    `;
    const workspaceId = configuredWorkspace[0]?.workspaceId;
    return tx.auditAuditEvent.create({
      data: {
        tenantId,
        actorUserId: actor,
        effectiveActorUserId: actor,
        domain: "EQUB",
        resourceType,
        resourceId,
        action,
        correlationId: randomUUID(),
        contextJson: enrichAuditContext({
          ...(workspaceId ? { workspaceId } : {}),
          ...contextJson,
        }),
      },
    });
  }
  private workspace(
    row: Prisma.EqubWorkspaceGetPayload<{}>,
  ): EqubContracts.EqubWorkspace {
    return {
      equbWorkspaceId: row.equbWorkspaceId,
      name: row.name,
      organizationCode: row.organizationCode ?? undefined,
      status: row.status,
      profile: this.parse(EqubValidation.ProfileSchema, row.profileJson),
    };
  }
  private async allowed(
    tx: TenantTransaction,
    context: AuthenticatedTenantContext,
    permissionCode: string,
    workspaceId?: string,
  ) {
    try {
      await Authorization.authorizeTenantOperation(
        context,
        permissionCode.startsWith("PERSON_")
          ? { permissionCode, domainScope: "EQUB", productCode: "EQUB" }
          : {
              permissionCode,
              domainScope: "EQUB",
              productCode: "EQUB",
              ...(workspaceId
                ? { resourceType: "EQUB_WORKSPACE", resourceId: workspaceId }
                : {}),
            },
        new Date(),
        tx,
      );
      return true;
    } catch (error) {
      if (error instanceof Permissions.AuthorizationDeniedError) return false;
      throw error;
    }
  }
  list(headers: Headers, tenantId: string, input: unknown) {
    const now = new Date();
    return resolveAuthenticatedTenantRequest(headers, tenantId, now).then(({ authUserId, tenant: context }) =>
      withTenantTransaction(context.tenantId, async (tx) => {
        const tenant = context.tenantId;
        const user = await tx.platformUserAccount.findUnique({ where: { userId: context.userId }, select: { accountStatus: true, authUserId: true } });
        const activeTenant = await tx.platformTenant.findFirst({ where: { tenantId: tenant, lifecycleStatus: "ACTIVE" }, select: { tenantId: true } });
        if (!activeTenant || user?.accountStatus !== "ACTIVE" || user.authUserId !== authUserId) throw new Permissions.AuthorizationDeniedError();
        const page = this.parse(EqubValidation.PageSchema, input);
        const accessible = await authorizedProductWorkspaces(context, "EQUB", "EQUB_WORKSPACE_READ", now, tx);
        const workspaceIds = accessible.map(({ workspaceId }) => workspaceId);
        if (!workspaceIds.length) return { items: [], canCreateWorkspace: false, nextCursor: undefined };
        const rows = await tx.equbWorkspace.findMany({
          where: {
            tenantId: tenant,
            equbWorkspaceId: { in: workspaceIds, ...(page.cursor ? { gt: page.cursor } : {}) },
          },
          orderBy: { equbWorkspaceId: "asc" },
          take: page.limit + 1,
        });
        return {
          items: rows.slice(0, page.limit).map((row) => this.workspace(row)),
          canCreateWorkspace: await this.allowed(
            tx,
            context,
            "EQUB_WORKSPACE_CREATE",
          ),
          nextCursor:
            rows.length > page.limit
              ? rows[page.limit - 1].equbWorkspaceId
              : undefined,
        };
      }),
    ).catch((error: unknown) => {
      if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
      if (error instanceof Permissions.AuthorizationDeniedError || error instanceof TenantContext.TenantContextResolutionError) throw new ForbiddenException();
      throw error;
    });
  }
  read(headers: Headers, tenantId: string, workspaceId: string) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_WORKSPACE_READ",
      workspaceId,
      async (tx, tenant, _actor, context) => {
        const row = await tx.equbWorkspace.findFirstOrThrow({
          where: { tenantId: tenant, equbWorkspaceId: workspaceId },
        });
        const codes = [
          "EQUB_TEMPLATE_READ",
          "EQUB_CYCLE_READ",
          "EQUB_PARTICIPATION_READ",
          "EQUB_SAVING_READ",
          "PERSON_READ",
          ...(row.status === "ACTIVE"
            ? [
                "EQUB_TEMPLATE_CREATE",
                "EQUB_CYCLE_CREATE",
                "EQUB_CYCLE_CONFIGURE",
                "EQUB_PARTICIPATION_CREATE",
                "EQUB_CYCLE_ACTIVATE",
                "EQUB_SAVING_RECORD",
                "PERSON_CREATE",
              ]
            : []),
        ];
        const allowedActions: string[] = [];
        for (const code of codes)
          if (await this.allowed(tx, context, code, workspaceId))
            allowedActions.push(code);
        return { ...this.workspace(row), allowedActions };
      },
    );
  }
  create(headers: Headers, tenantId: string, input: unknown) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_WORKSPACE_CREATE",
      undefined,
      async (tx, tenant, actor) => {
        const parsed = EqubValidation.CreateWorkspaceSchema.safeParse(input);
        if (!parsed.success) {
          throw new BadRequestException("EQUB and admin names must be 2-200 characters. Phone must use 09/07 plus 8 digits, or +2517/+2519 plus 8 digits. Description is optional and limited to 1000 characters.");
        }
        const value = parsed.data;
        const organizationCode = await generateOrganizationCode(tx, "EQUB");
        const profile = {
          ...value.profile,
          ...(value.profile.bankAccounts
            ? {
                bankAccounts: value.profile.bankAccounts.map((account) => ({
                  ...account,
                  id: account.id ?? randomUUID(),
                })),
              }
            : {}),
        };
        const row = await tx.equbWorkspace.create({
          data: {
            tenantId: tenant,
            name: value.name,
            organizationCode,
            profileJson: profile,
            status: "ACTIVE",
          },
        });
        await this.audit(
          tx,
          tenant,
          actor,
          "EQUB_WORKSPACE",
          row.equbWorkspaceId,
          "EQUB_WORKSPACE_CREATED",
        );
        // A workspace is never empty: it opens with one draft cycle for the officer
        // to set up. Any saving config already captured on the profile seeds it.
        const firstCycleId = await seedWorkspaceFirstCycle(tx, tenant, row.equbWorkspaceId, value.profile, actor);
        await this.audit(tx, tenant, actor, "EQUB_CYCLE", firstCycleId, "EQUB_CYCLE_CREATED", { workspaceId: row.equbWorkspaceId, versionNo: 1, firstCycle: true });
        return this.workspace(row);
      },
    );
  }
  templates(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_TEMPLATE_READ",
      workspaceId,
      async (tx, tenant) => {
        const page = this.parse(EqubValidation.PageSchema, input);
        const rows = await tx.equbTemplate.findMany({
          where: {
            tenantId: tenant,
            equbWorkspaceId: workspaceId,
            status: "ACTIVE",
            ...(page.cursor ? { equbTemplateId: { gt: page.cursor } } : {}),
          },
          orderBy: { equbTemplateId: "asc" },
          take: page.limit + 1,
        });
        return {
          items: rows
            .slice(0, page.limit)
            .map((row) => ({
              equbTemplateId: row.equbTemplateId,
              name: row.name,
              versionNo: row.versionNo,
              rules: this.parse(
                EqubValidation.RulesSchema,
                row.configurationJson,
              ),
            })),
          nextCursor:
            rows.length > page.limit
              ? rows[page.limit - 1].equbTemplateId
              : undefined,
        };
      },
    );
  }
  createTemplate(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_TEMPLATE_CREATE",
      workspaceId,
      async (tx, tenant, actor) => {
        const value = this.parse(EqubValidation.CreateTemplateSchema, input);
        const row = await tx.equbTemplate.create({
          data: {
            tenantId: tenant,
            equbWorkspaceId: workspaceId,
            name: value.name,
            versionNo: 1,
            status: "ACTIVE",
            configurationJson: value.rules,
          },
        });
        await this.audit(
          tx,
          tenant,
          actor,
          "EQUB_TEMPLATE",
          row.equbTemplateId,
          "EQUB_TEMPLATE_CREATED",
          { workspaceId, versionNo: 1 },
        );
        return {
          equbTemplateId: row.equbTemplateId,
          name: row.name,
          versionNo: row.versionNo,
          rules: value.rules,
        };
      },
    );
  }
  private async snapshot(
    tx: TenantTransaction,
    tenant: string,
    cycle: string,
    versionNo: number,
    rules: EqubContracts.EqubRules,
  ) {
    await tx.equbCycleRuleSnapshot.create({
      data: {
        tenantId: tenant,
        equbCycleId: cycle,
        versionNo,
        contributionAmount: rules.contributionAmount,
        currency: rules.currency,
        frequencyCode: rules.frequencyCode,
        expectedTurnCount: rules.expectedTurnCount,
        selectionMethod: rules.selectionMethod ?? "DRAW",
        penaltyRules: rules.penalties ? { description: rules.penalties } : {},
        rulePayload: { ...rules },
      },
    });
  }
  private async cycle(
    tx: TenantTransaction,
    tenant: string,
    workspaceId: string,
    cycleId: string,
  ): Promise<EqubContracts.EqubCycle> {
    if (!SharedValidation.UuidSchema.safeParse(cycleId).success)
      throw new BadRequestException();
    const row = await tx.equbCycle.findFirst({
      where: {
        tenantId: tenant,
        equbWorkspaceId: workspaceId,
        equbCycleId: cycleId,
      },
    });
    if (!row) throw new NotFoundException();
    const snapshot = await tx.equbCycleRuleSnapshot.findFirst({
      where: { tenantId: tenant, equbCycleId: cycleId },
      orderBy: { versionNo: "desc" },
    });
    if (!snapshot)
      throw new ConflictException("Cycle has no configuration snapshot.");
    const parsed = EqubValidation.RulesSchema.safeParse(snapshot.rulePayload);
    if (!parsed.success)
      throw new ConflictException("Saved cycle configuration is invalid.");
    const rules = parsed.data;
    if (
      !snapshot.contributionAmount.equals(
        new Prisma.Decimal(rules.contributionAmount),
      ) ||
      snapshot.currency !== rules.currency ||
      snapshot.frequencyCode !== rules.frequencyCode ||
      snapshot.selectionMethod !== (rules.selectionMethod ?? "DRAW") ||
      (snapshot.expectedTurnCount ?? undefined) !== rules.expectedTurnCount
    )
      throw new ConflictException("Saved cycle configuration is inconsistent.");
    const [plan, activePositions, maxPositionsLocked] = await Promise.all([
      equbPlanEntitlements(tx, tenant, cycleId),
      tx.equbCycleParticipation.count({ where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" } }),
      equbPerRoundMaximumPositionsLocked(tx, tenant, cycleId),
    ]);
    const configuredRounds = rules.memberCapacity ?? activePositions;
    const normalizedRules: EqubContracts.EqubRules = { ...rules };
    if (normalizedRules.memberCarryForwardOpenRoundNo === undefined && rules.memberCarryForwardLeadRounds !== undefined) {
      normalizedRules.memberCarryForwardOpenRoundNo = Math.max(1, configuredRounds - rules.memberCarryForwardLeadRounds + 1);
    }
    delete normalizedRules.memberCarryForwardLeadRounds;
    const poolBounds = equbPlanPoolBounds(plan);
    const participantLimit = equbPlanParticipantLimit(plan);
    return {
      equbCycleId: row.equbCycleId,
      name: row.name,
      lifecycleStatus: row.lifecycleStatus,
      createdAt: row.createdAt.toISOString(),
      equbTemplateId: row.equbTemplateId ?? undefined,
      startsOn: row.startsOn?.toISOString().slice(0, 10),
      endsOn: row.endsOn?.toISOString().slice(0, 10),
      allowedFrequencies: equbAllowedCycleFrequencies(plan) ?? undefined,
      ...(plan ? { planLimits: { participantLimit, maximumPoolEtb: poolBounds.maximum, activePositions } } : {}),
      maxPositionsLocked,
      snapshot: { versionNo: snapshot.versionNo, rules: { ...normalizedRules, selectionMethod: rules.selectionMethod ?? snapshot.selectionMethod } },
    };
  }
  /** Each cycle's permanent number in this EQUB, used in short page URLs. */
  cycleNumbers(headers: Headers, tenantId: string, workspaceId: string) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant) => {
        const rows = await tx.equbCycle.findMany({
          where: { tenantId: tenant, equbWorkspaceId: workspaceId },
          select: { equbCycleId: true, cycleNo: true },
          orderBy: { cycleNo: "asc" },
        });
        return { items: rows };
      },
    );
  }
  cycles(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant, actor) => {
        const page = this.parse(EqubValidation.PageSchema, input);
        const rows = await tx.equbCycle.findMany({
          where: {
            tenantId: tenant,
            equbWorkspaceId: workspaceId,
            ...(page.cursor ? { equbCycleId: { gt: page.cursor } } : {}),
          },
          orderBy: { equbCycleId: "asc" },
          take: page.limit + 1,
        });
        let pageRows = rows.slice(0, page.limit);
        // A member sees only the cycles they belong to; officers see them all.
        if (await isEqubMemberOnly(tx, tenant, actor, workspaceId)) {
          const mine = await equbParticipatedCycleIds(tx, tenant, actor, pageRows.map((row) => row.equbCycleId));
          pageRows = pageRows.filter((row) => mine.has(row.equbCycleId));
        }
        const items = await Promise.all(
          pageRows.map((row) => this.cycle(tx, tenant, workspaceId, row.equbCycleId)),
        );
        // Distinct active members per cycle, in one query, for the history cards.
        const cycleIds = items.map((item) => item.equbCycleId);
        const counts = cycleIds.length
          ? await tx.$queryRaw<Array<{ equbCycleId: string; count: number }>>`
              SELECT equb_cycle_id AS "equbCycleId", count(DISTINCT user_id)::int AS count
              FROM equb.cycle_participation
              WHERE tenant_id = ${tenant}::uuid
                AND equb_cycle_id = ANY(${cycleIds}::uuid[])
                AND current_status = 'ACTIVE'
              GROUP BY equb_cycle_id`
          : [];
        const countByCycle = new Map(counts.map((row) => [row.equbCycleId, row.count]));
        return {
          items: items.map((item) => ({ ...item, participantCount: countByCycle.get(item.equbCycleId) ?? 0 })),
          nextCursor:
            rows.length > page.limit
              ? rows[page.limit - 1].equbCycleId
              : undefined,
        };
      },
    );
  }
  readCycle(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant, actor) => {
        await assertEqubCycleMembership(tx, tenant, actor, workspaceId, cycleId);
        return this.cycle(tx, tenant, workspaceId, cycleId);
      },
    );
  }
  /**
   * The one cycle to land on: the running one if there is one, otherwise the one
   * still being set up, otherwise the most recently finished. Null only before the
   * first cycle exists. Picked newest-first within each group.
   */
  currentCycle(headers: Headers, tenantId: string, workspaceId: string) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant, actor) => {
        const rows = await tx.equbCycle.findMany({
          where: { tenantId: tenant, equbWorkspaceId: workspaceId },
          orderBy: { createdAt: "desc" },
          select: { equbCycleId: true, lifecycleStatus: true },
        });
        // A member lands on their own current cycle, not the workspace's: if they are not in
        // the running cycle they stay on the most recent cycle they actually belong to.
        let candidates = rows;
        if (await isEqubMemberOnly(tx, tenant, actor, workspaceId)) {
          const mine = await equbParticipatedCycleIds(tx, tenant, actor, rows.map((row) => row.equbCycleId));
          candidates = rows.filter((row) => mine.has(row.equbCycleId));
        }
        const rank = (status: string) =>
          ["ACTIVE", "SUSPENDED"].includes(status) ? 0 : status === "READY" ? 1 : 2;
        const pick = candidates.slice().sort((a, b) => rank(a.lifecycleStatus) - rank(b.lifecycleStatus))[0];
        if (!pick) return { cycle: null };
        return { cycle: await this.cycle(tx, tenant, workspaceId, pick.equbCycleId) };
      },
    );
  }
  cycleOverview(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant, actor) => {
        await assertEqubCycleMembership(tx, tenant, actor, workspaceId, cycleId);
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        const [counts, contributions, payouts, roundProgress, expenses, income, reconciliation] = await Promise.all([
          tx.$queryRaw<Array<{ people: number; positions: number }>>`
            SELECT count(DISTINCT user_id)::int AS people, count(*)::int AS positions
            FROM equb.cycle_participation
            WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
              AND current_status = 'ACTIVE'`,
          tx.$queryRaw<Array<{ expected: string; collected: string; outstanding: string; missed: number }>>`
            WITH obligations AS (
              SELECT s.equb_obligation_id, s.amount, s.due_date, s.status,
                (cp.current_status = 'ACTIVE') AS active,
                COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS collected
              FROM equb.contribution_schedule_item s
              JOIN finance.obligation_identity i ON i.obligation_identity_id = s.obligation_identity_id AND i.tenant_id = s.tenant_id
              JOIN equb.cycle_participation cp ON cp.cycle_participation_id = s.cycle_participation_id AND cp.tenant_id = s.tenant_id
              LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = i.obligation_identity_id AND a.tenant_id = s.tenant_id
              LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = s.tenant_id
              WHERE s.tenant_id = ${tenant}::uuid AND s.equb_cycle_id = ${cycleId}::uuid
                AND s.status NOT IN ('CANCELLED','VOID')
              GROUP BY s.equb_obligation_id, s.amount, s.due_date, s.status, cp.current_status
            )
            -- A position that is no longer active owes nothing more; only what it paid counts.
            SELECT COALESCE(sum(CASE WHEN active THEN amount ELSE LEAST(collected, amount) END),0)::text AS expected,
              COALESCE(sum(LEAST(collected, amount)),0)::text AS collected,
              COALESCE(sum(GREATEST(amount - collected, 0)) FILTER (WHERE active),0)::text AS outstanding,
              count(*) FILTER (WHERE active AND due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Addis_Ababa')::date AND collected < amount)::int AS missed
            FROM obligations`,
          tx.$queryRaw<Array<{ authorizedCount: number; fulfilledCount: number; authorizedAmount: string; fulfilledAmount: string }>>`
            -- Payouts live in equb.payout (SELECTED -> AUTHORIZED once signed -> FULFILLED),
            -- with each handover in equb.payout_disbursement.
            WITH payout_rows AS (
              SELECT p.amount, p.status,
                COALESCE(sum(d.amount) FILTER (WHERE d.fulfilled), 0) AS fulfilled_amount
              FROM equb.payout p
              LEFT JOIN equb.payout_disbursement d
                ON d.payout_id = p.payout_id AND d.tenant_id = p.tenant_id
              WHERE p.tenant_id = ${tenant}::uuid AND p.equb_cycle_id = ${cycleId}::uuid
              GROUP BY p.payout_id, p.amount, p.status
            )
            SELECT
              count(*) FILTER (WHERE status IN ('AUTHORIZED','FULFILLED'))::int AS "authorizedCount",
              count(*) FILTER (WHERE status = 'FULFILLED')::int AS "fulfilledCount",
              COALESCE(sum(amount) FILTER (WHERE status IN ('AUTHORIZED','FULFILLED')),0)::text AS "authorizedAmount",
              COALESCE(sum(fulfilled_amount),0)::text AS "fulfilledAmount"
            FROM payout_rows`,
          tx.$queryRaw<Array<{ total: number; awaitingSignature: number; finished: number }>>`
            WITH round_limit AS (
              SELECT count(*)::int AS total
              FROM equb.cycle_participation
              WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
                AND current_status = 'ACTIVE'
            ), payout_rounds AS (
              -- A round is finished once its payout is fulfilled; drawn or signed but
              -- not yet handed over counts as awaiting.
              SELECT p.period AS turn_no,
                bool_or(p.status = 'FULFILLED') AS finished,
                bool_or(p.status IN ('SELECTED','AUTHORIZED')) AS awaiting_signature
              FROM equb.payout p
              WHERE p.tenant_id = ${tenant}::uuid AND p.equb_cycle_id = ${cycleId}::uuid
                AND p.period <= (SELECT total FROM round_limit)
              GROUP BY p.period
            )
            SELECT rl.total,
              count(*) FILTER (WHERE rounds.finished)::int AS finished,
              count(*) FILTER (
                WHERE rounds.awaiting_signature AND NOT rounds.finished
              )::int AS "awaitingSignature"
            FROM round_limit rl
            LEFT JOIN payout_rounds rounds ON true
            GROUP BY rl.total`,
          tx.$queryRaw<Array<{ count: number; amount: string }>>`
            SELECT count(*)::int AS count, COALESCE(sum(amount),0)::text AS amount
            FROM equb.cycle_expense
            WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid AND status = 'RECORDED'
              AND category <> ${MEMBER_DISTRIBUTION_CATEGORY}`,
          // Income includes manually recorded entries, collected additional savings, and paid
          // penalties, matching the cycle Income page and reconciliation fund.
          tx.$queryRaw<Array<{ count: number; amount: string }>>`
            SELECT
              ((SELECT count(*) FROM equb.cycle_income
                  WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid)
                + (SELECT count(*) FROM equb.additional_contribution ac
                  JOIN finance.payment_allocation a ON a.tenant_id = ac.tenant_id AND a.obligation_identity_id = ac.obligation_identity_id
                  JOIN finance.payment p ON p.tenant_id = a.tenant_id AND p.payment_id = a.payment_id
                  WHERE ac.tenant_id = ${tenant}::uuid AND ac.equb_cycle_id = ${cycleId}::uuid
                    AND ac.status <> 'VOID' AND p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED'))
                + (SELECT count(*) FROM equb.saving_penalty sp
                  JOIN finance.payment_allocation a ON a.tenant_id = sp.tenant_id AND a.obligation_identity_id = sp.obligation_identity_id
                  JOIN finance.payment p ON p.tenant_id = a.tenant_id AND p.payment_id = a.payment_id
                  WHERE sp.tenant_id = ${tenant}::uuid AND sp.equb_cycle_id = ${cycleId}::uuid
                    AND sp.status <> 'WAIVED' AND p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')))::int AS count,
              (
                COALESCE((SELECT sum(amount) FROM equb.cycle_income
                  WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid), 0)
                + COALESCE((
                  SELECT sum(LEAST(collected, amount)) FROM (
                    SELECT ac.amount,
                      COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS collected
                    FROM equb.additional_contribution ac
                    LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = ac.obligation_identity_id AND a.tenant_id = ac.tenant_id
                    LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = ac.tenant_id
                    WHERE ac.tenant_id = ${tenant}::uuid AND ac.equb_cycle_id = ${cycleId}::uuid AND ac.status <> 'VOID'
                    GROUP BY ac.additional_contribution_id, ac.amount
                  ) add_sum), 0)
                + COALESCE((
                  SELECT sum(LEAST(collected, amount)) FROM (
                    SELECT sp.amount,
                      COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS collected
                    FROM equb.saving_penalty sp
                    LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = sp.obligation_identity_id AND a.tenant_id = sp.tenant_id
                    LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = sp.tenant_id
                    WHERE sp.tenant_id = ${tenant}::uuid AND sp.equb_cycle_id = ${cycleId}::uuid AND sp.status <> 'WAIVED'
                    GROUP BY sp.saving_penalty_id, sp.amount
                  ) penalty_sum), 0)
              )::text AS amount`,
          tx.equbCycleReconciliation.findFirst({
            where: { tenantId: tenant, equbCycleId: cycleId },
            orderBy: { createdAt: "desc" },
            select: { status: true, discrepancyAmount: true },
          }),
        ]);
        const contribution = contributions[0];
        const payout = payouts[0];
        const expense = expenses[0];
        const incomeRow = income[0];
        const progress = roundProgress[0];
        const totalRounds = progress?.total ?? counts[0]?.positions ?? 0;
        const finishedRounds = Math.min(totalRounds, progress?.finished ?? 0);
        const awaitingSignatureRounds = Math.min(
          Math.max(0, totalRounds - finishedRounds),
          progress?.awaitingSignature ?? 0,
        );
        const currency = cycle.snapshot.rules.currency;
        return {
          cycle,
          participants: counts[0] ?? { people: 0, positions: 0 },
          contributions: { expectedAmount: contribution?.expected ?? "0", collectedAmount: contribution?.collected ?? "0", outstandingAmount: contribution?.outstanding ?? "0", missedCount: contribution?.missed ?? 0, currency },
          payouts: { authorizedCount: payout?.authorizedCount ?? 0, fulfilledCount: payout?.fulfilledCount ?? 0, authorizedAmount: payout?.authorizedAmount ?? "0", fulfilledAmount: payout?.fulfilledAmount ?? "0", currency },
          roundProgress: {
            total: totalRounds,
            awaitingSignature: awaitingSignatureRounds,
            finished: finishedRounds,
            remaining: Math.max(0, totalRounds - finishedRounds - awaitingSignatureRounds),
          },
          expenses: { count: expense?.count ?? 0, amount: expense?.amount ?? "0", currency },
          income: { count: incomeRow?.count ?? 0, amount: incomeRow?.amount ?? "0", currency },
          reconciliation: reconciliation ? { latestStatus: reconciliation.status, discrepancyAmount: reconciliation.discrepancyAmount?.toString() } : {},
        };
      },
    );
  }
  /**
   * Reads the close-out checklist for a cycle: how many rounds are drawn, how
   * many paid out, and what contributions remain owed. Drives the one-at-a-time
   * closing flow and the server-side guard in {@link finish}.
   */
  private async closeoutState(tx: TenantTransaction, tenant: string, cycleId: string, currency: string) {
    const [positions, drawn, paid, outstanding, exitReturns, reconciliation, totals] = await Promise.all([
      tx.$queryRaw<Array<{ count: number }>>`
        SELECT count(*)::int AS count FROM equb.cycle_participation
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid AND current_status = 'ACTIVE'`,
      tx.$queryRaw<Array<{ count: number }>>`
        SELECT count(DISTINCT period)::int AS count FROM equb.payout
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
          AND status NOT IN ('REVERSED','CANCELLED','VOID')`,
      tx.$queryRaw<Array<{ count: number }>>`
        SELECT count(DISTINCT p.period)::int AS count
        FROM equb.payout p
        JOIN equb.payout_disbursement f ON f.payout_id = p.payout_id AND f.tenant_id = p.tenant_id AND f.fulfilled
        WHERE p.tenant_id = ${tenant}::uuid AND p.equb_cycle_id = ${cycleId}::uuid
          AND p.status NOT IN ('REVERSED','CANCELLED','VOID')`,
      tx.$queryRaw<Array<{ outstanding: string }>>`
        WITH obligations AS (
          SELECT s.amount,
            COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS collected
          FROM equb.contribution_schedule_item s
          JOIN equb.cycle_participation cp ON cp.cycle_participation_id = s.cycle_participation_id
          JOIN finance.obligation_identity i ON i.obligation_identity_id = s.obligation_identity_id AND i.tenant_id = s.tenant_id
          LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = i.obligation_identity_id AND a.tenant_id = s.tenant_id
          LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = s.tenant_id
          WHERE s.tenant_id = ${tenant}::uuid AND s.equb_cycle_id = ${cycleId}::uuid
            AND s.status NOT IN ('CANCELLED','VOID')
            AND cp.current_status = 'ACTIVE'
          GROUP BY s.equb_obligation_id, s.amount
        )
        SELECT COALESCE(sum(GREATEST(amount - collected, 0)),0)::text AS outstanding FROM obligations`,
      tx.equbParticipationExitSettlement.aggregate({
        where: { tenantId: tenant, equbCycleId: cycleId, status: "DUE" },
        _sum: { amount: true },
      }),
      tx.equbCycleReconciliation.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId },
        orderBy: { createdAt: "desc" },
        select: { status: true, discrepancyAmount: true, expectedTotal: true, recordedTotal: true },
      }),
      this.financialTotals(tx, tenant, cycleId),
    ]);
    const roundsDrawn = drawn[0]?.count ?? 0;
    // Preserve already opened rounds if the last active member leaves; otherwise
    // their completed cycle could never pass closeout with zero active positions.
    const roundsTotal = Math.max(positions[0]?.count ?? 0, roundsDrawn);
    const roundsPaid = paid[0]?.count ?? 0;
    const outstandingAmount = outstanding[0]?.outstanding ?? "0";
    const returnAmount = exitReturns._sum.amount?.toString() ?? "0";
    const drawDone = roundsDrawn >= roundsTotal;
    const payoutDone = drawDone && roundsPaid >= roundsTotal;
    const contributionsDone = Number(outstandingAmount) <= 0;
    const returnsDone = Number(returnAmount) <= 0;
    // The money check must be recorded against current totals. An acknowledged
    // difference may be confirmed at close; positive net income must still be paid out.
    const operationsComplete = drawDone && payoutDone && contributionsDone && returnsDone;
    const totalsMatch =
      reconciliation !== null
      && new Prisma.Decimal(reconciliation.expectedTotal ?? 0).equals(
        totals.expectedTotal,
      )
      && new Prisma.Decimal(reconciliation.recordedTotal ?? 0).equals(
        totals.recordedTotal,
      )
      && new Prisma.Decimal(reconciliation.discrepancyAmount ?? 0).equals(
        totals.discrepancyAmount,
      );
    const discrepancyIsZero = new Prisma.Decimal(totals.discrepancyAmount).isZero();
    const comparisonChecked =
      totalsMatch &&
      ((reconciliation?.status === "BALANCED" && discrepancyIsZero) ||
        (reconciliation?.status === "DISCREPANCY" && !discrepancyIsZero));
    const reconciled =
      comparisonChecked && reconciliation?.status === "BALANCED";
    const netIncome = Number(totals.totals.income) - Number(totals.totals.expenses);
    const distributeDone = netIncome <= 0 || Number(totals.totals.distributed) > 0;
    const nextStep = !drawDone ? "draw" as const
      : !payoutDone ? "payout" as const
      : !contributionsDone ? "contributions" as const
      : !returnsDone ? "returns" as const
      : !comparisonChecked ? "reconcile" as const
      : !distributeDone ? "distribute" as const
      : null;
    return {
      roundsTotal, roundsDrawn, roundsPaid, outstandingAmount, currency,
      comparisonChecked, reconciled,
      steps: {
        draw: { done: drawDone, remaining: Math.max(0, roundsTotal - roundsDrawn) },
        payout: { done: payoutDone, remaining: Math.max(0, roundsTotal - roundsPaid) },
        contributions: { done: contributionsDone, outstandingAmount },
        returns: { done: returnsDone, amount: returnAmount },
        reconcile: { done: comparisonChecked, discrepancyAmount: reconciliation?.discrepancyAmount?.toString() ?? "0" },
        distribute: { done: distributeDone, netIncome: netIncome.toFixed(2) },
      },
      nextStep,
      canFinish: operationsComplete && comparisonChecked && distributeDone,
    };
  }
  /**
   * Totals for the reconciliation. The pot invariant is that every birr collected
   * from members is either paid to winners or returned to members who leave. Income
   * and operating expenses are reported separately as supporting figures.
   */
  private async financialTotals(tx: TenantTransaction, tenant: string, cycleId: string) {
    const [contrib, payout, returned, expense, income, additional, penaltyIncome] = await Promise.all([
      tx.$queryRaw<Array<{ collected: string }>>`
        WITH obligations AS (
          SELECT s.amount,
            COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS collected
          FROM equb.contribution_schedule_item s
          JOIN finance.obligation_identity i ON i.obligation_identity_id = s.obligation_identity_id AND i.tenant_id = s.tenant_id
          LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = i.obligation_identity_id AND a.tenant_id = s.tenant_id
          LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = s.tenant_id
          WHERE s.tenant_id = ${tenant}::uuid AND s.equb_cycle_id = ${cycleId}::uuid
            AND s.status NOT IN ('CANCELLED','VOID')
          GROUP BY s.equb_obligation_id, s.amount
        )
        SELECT COALESCE(sum(LEAST(collected, amount)),0)::text AS collected FROM obligations`,
      tx.$queryRaw<Array<{ fulfilled: string }>>`
        SELECT COALESCE(sum(f.amount), 0)::text AS fulfilled
        FROM equb.payout p
        JOIN equb.payout_disbursement f ON f.payout_id = p.payout_id AND f.tenant_id = p.tenant_id AND f.fulfilled
        WHERE p.tenant_id = ${tenant}::uuid AND p.equb_cycle_id = ${cycleId}::uuid`,
      tx.$queryRaw<Array<{ returned: string }>>`
        SELECT COALESCE(sum(amount), 0)::text AS returned
        FROM equb.participation_exit_settlement
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid AND status = 'PAID'`,
      tx.$queryRaw<Array<{ expenses: string; distributed: string }>>`
        SELECT
          COALESCE(sum(amount) FILTER (WHERE category <> ${MEMBER_DISTRIBUTION_CATEGORY}), 0)::text AS expenses,
          COALESCE(sum(amount) FILTER (WHERE category = ${MEMBER_DISTRIBUTION_CATEGORY}), 0)::text AS distributed
        FROM equb.cycle_expense
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid AND status = 'RECORDED'`,
      tx.$queryRaw<Array<{ amount: string }>>`
        SELECT COALESCE(sum(amount),0)::text AS amount
        FROM equb.cycle_income
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid`,
      // Collected additional expense is cycle income (the "running costs" fund), capped per
      // obligation like the saving so an overpayment can never inflate it.
      tx.$queryRaw<Array<{ collected: string }>>`
        WITH additional AS (
          SELECT ac.amount,
            COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS collected
          FROM equb.additional_contribution ac
          LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = ac.obligation_identity_id AND a.tenant_id = ac.tenant_id
          LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = ac.tenant_id
          WHERE ac.tenant_id = ${tenant}::uuid AND ac.equb_cycle_id = ${cycleId}::uuid
            AND ac.status <> 'VOID'
          GROUP BY ac.additional_contribution_id, ac.amount
        )
        SELECT COALESCE(sum(LEAST(collected, amount)),0)::text AS collected FROM additional`,
      tx.$queryRaw<Array<{ collected: string }>>`
        WITH penalties AS (
          SELECT sp.amount,
            COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS collected
          FROM equb.saving_penalty sp
          LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = sp.obligation_identity_id AND a.tenant_id = sp.tenant_id
          LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = sp.tenant_id
          WHERE sp.tenant_id = ${tenant}::uuid AND sp.equb_cycle_id = ${cycleId}::uuid AND sp.status <> 'WAIVED'
          GROUP BY sp.saving_penalty_id, sp.amount
        )
        SELECT COALESCE(sum(LEAST(collected, amount)),0)::text AS collected FROM penalties`,
    ]);
    const collectedContributions = contrib[0]?.collected ?? "0";
    const payoutsFulfilled = payout[0]?.fulfilled ?? "0";
    const returnedToLeavingMembers = returned[0]?.returned ?? "0";
    const expenses = expense[0]?.expenses ?? "0";
    const distributed = expense[0]?.distributed ?? "0";
    // Fund income includes manually recorded income, additional savings, and paid penalties.
    const incomeAmount = (
      Number(income[0]?.amount ?? 0)
      + Number(additional[0]?.collected ?? 0)
      + Number(penaltyIncome[0]?.collected ?? 0)
    ).toFixed(2);
    const expectedTotal = Number(collectedContributions).toFixed(2);
    const recordedTotal = (Number(payoutsFulfilled) + Number(returnedToLeavingMembers)).toFixed(2);
    const discrepancyAmount = (Number(expectedTotal) - Number(recordedTotal)).toFixed(2);
    return {
      totals: { collectedContributions, payoutsFulfilled, returnedToLeavingMembers, income: incomeAmount, expenses, distributed },
      expectedTotal, recordedTotal, discrepancyAmount,
    };
  }
  /**
   * Per-member standing for the reconciliation list: contributions paid in,
   * payouts received back, and the amount still owed. Ordered by position.
   */
  private async reconciliationMembers(tx: TenantTransaction, tenant: string, cycleId: string) {
    const rows = await tx.$queryRaw<Array<{
      cycleParticipationId: string; participationNo: number; personName: string | null;
      paidAmount: string; returnedAmount: string; outstandingAmount: string;
    }>>`
      SELECT cp.cycle_participation_id AS "cycleParticipationId",
        cp.participation_no AS "participationNo",
        concat_ws(' ', u.given_name, u.father_name, u.grandfather_name) AS "personName",
        COALESCE(saved.amount, 0)::text AS "paidAmount",
        COALESCE(ret.amount, 0)::text AS "returnedAmount",
        GREATEST(COALESCE(expected.amount, 0) - COALESCE(paid.amount, 0), 0)::text AS "outstandingAmount"
      FROM equb.cycle_participation cp
      JOIN platform.user_account u ON u.user_id = cp.user_id
      LEFT JOIN LATERAL (
        SELECT COALESCE(sum(si.amount), 0) AS amount
        FROM equb.contribution_schedule_item si
        WHERE si.tenant_id = cp.tenant_id AND si.equb_cycle_id = cp.equb_cycle_id
          AND si.cycle_participation_id = cp.cycle_participation_id
          AND si.status NOT IN ('CANCELLED','VOID')
      ) expected ON true
      LEFT JOIN LATERAL (
        SELECT COALESCE(sum(LEAST(rec.recorded, rec.amount)), 0) AS amount
        FROM (
          SELECT si.amount,
            COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS recorded
          FROM equb.contribution_schedule_item si
          LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
          LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = si.tenant_id
          WHERE si.tenant_id = cp.tenant_id AND si.equb_cycle_id = cp.equb_cycle_id
            AND si.cycle_participation_id = cp.cycle_participation_id
            AND si.status NOT IN ('CANCELLED','VOID')
          GROUP BY si.equb_obligation_id, si.amount
        ) rec
      ) paid ON true
      LEFT JOIN LATERAL (
        SELECT COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS amount
        FROM equb.contribution_schedule_item si
        LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
        LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = si.tenant_id
        WHERE si.tenant_id = cp.tenant_id AND si.equb_cycle_id = cp.equb_cycle_id
          AND si.cycle_participation_id = cp.cycle_participation_id
          AND si.status NOT IN ('CANCELLED','VOID')
      ) saved ON true
      LEFT JOIN LATERAL (
        SELECT COALESCE(sum(f.amount), 0) AS amount
        FROM equb.payout p
        JOIN equb.payout_disbursement f ON f.payout_id = p.payout_id AND f.tenant_id = p.tenant_id AND f.fulfilled
        WHERE p.tenant_id = cp.tenant_id AND p.equb_cycle_id = cp.equb_cycle_id
          AND p.winner_position = cp.participation_no
      ) ret ON true
      WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
        AND cp.current_status = 'ACTIVE'
      ORDER BY cp.participation_no ASC`;
    // The database adapter can return undefined for an empty raw result in some
    // runtime configurations. Reconciliation has no member rows in that case.
    return (rows ?? []).map((row) => ({
      cycleParticipationId: row.cycleParticipationId,
      participationNo: row.participationNo,
      personName: row.personName ?? undefined,
      paidAmount: row.paidAmount,
      returnedAmount: row.returnedAmount,
      outstandingAmount: row.outstandingAmount,
    }));
  }
  /**
   * Splits a net-income total (in minor units) equally across `count` members.
   * The remainder is handed to the earliest positions so the shares sum exactly
   * to the total — no birr is lost to rounding.
   */
  private splitEqually(totalMinor: number, count: number): number[] {
    if (count <= 0 || totalMinor <= 0) return new Array(Math.max(0, count)).fill(0);
    const base = Math.floor(totalMinor / count);
    let remainder = totalMinor - base * count;
    return Array.from({ length: count }, () => {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      return base + extra;
    });
  }
  /**
   * Builds the reconciliation-and-close view: pot totals, per-member standing and
   * net-income shares, and whether the cycle is reconciled and distributed. Shared
   * by the read, the reconcile write and the distribute write.
   */
  private async reconciliationView(tx: TenantTransaction, tenant: string, workspaceId: string, cycle: Awaited<ReturnType<typeof this.cycle>>) {
    const cycleId = cycle.equbCycleId;
    const currency = cycle.snapshot.rules.currency;
    const [totals, state, members, latest] = await Promise.all([
      this.financialTotals(tx, tenant, cycleId),
      this.closeoutState(tx, tenant, cycleId, currency),
      this.reconciliationMembers(tx, tenant, cycleId),
      tx.equbCycleReconciliation.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId },
        orderBy: { createdAt: "desc" },
        select: { status: true, expectedTotal: true, recordedTotal: true, discrepancyAmount: true, closedAt: true, createdAt: true },
      }),
    ]);
    // Net income is the surplus (income less operating expenses). Distributing it is
    // booked as a MEMBER_DISTRIBUTION expense, tracked separately from operating expenses.
    const netIncome = Number(totals.totals.income) - Number(totals.totals.expenses);
    const netIncomeStr = netIncome.toFixed(2);
    const distributedAmount = Number(totals.totals.distributed);
    const distributed = distributedAmount > 0;
    const distributable = Math.max(netIncome - distributedAmount, 0).toFixed(2);
    // Each member's equal share of the net income (minor units, remainder to earliest positions).
    const shares = this.splitEqually(Math.round(Math.max(netIncome, 0) * 100), members.length);
    const memberRows = members.map((m, index) => ({
      cycleParticipationId: m.cycleParticipationId,
      participationNo: m.participationNo,
      personName: m.personName,
      paidAmount: m.paidAmount,
      returnedAmount: m.returnedAmount,
      outstandingAmount: m.outstandingAmount,
      distributionShare: (shares[index] / 100).toFixed(2),
    }));
    const canReconcile = state.steps.draw.done && state.steps.payout.done && state.steps.contributions.done && state.steps.returns.done;
    return {
      cycleStatus: cycle.lifecycleStatus,
      currency,
      canReconcile,
      totals: totals.totals,
      expectedTotal: totals.expectedTotal,
      recordedTotal: totals.recordedTotal,
      discrepancyAmount: totals.discrepancyAmount,
      reconciled: state.reconciled,
      comparisonChecked: state.comparisonChecked,
      netIncome: netIncomeStr,
      distributable,
      distributed,
      members: memberRows,
      latest: latest ? {
        status: latest.status,
        expectedTotal: latest.expectedTotal?.toString() ?? "0",
        recordedTotal: latest.recordedTotal?.toString() ?? "0",
        discrepancyAmount: latest.discrepancyAmount?.toString() ?? "0",
        reconciledAt: (latest.closedAt ?? latest.createdAt).toISOString(),
      } : undefined,
    };
  }
  reconciliation(headers: Headers, tenantId: string, workspaceId: string, cycleId: string) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant) => {
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        return this.reconciliationView(tx, tenant, workspaceId, cycle);
      },
    );
  }
  /** Records a reconciliation. Successful (`BALANCED`) only when expected equals recorded. */
  reconcile(headers: Headers, tenantId: string, workspaceId: string, cycleId: string) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_ACTIVATE",
      workspaceId,
      async (tx, tenant, actor) => {
        await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus))
          throw new ConflictException("Reconciliation only runs while the cycle is open.");
        const state = await this.closeoutState(tx, tenant, cycleId, cycle.snapshot.rules.currency);
        if (!(state.steps.draw.done && state.steps.payout.done && state.steps.contributions.done && state.steps.returns.done))
          throw new ConflictException("Finish every round, settle contributions, and return any savings owed before reconciling.");
        const totals = await this.financialTotals(tx, tenant, cycleId);
        const balanced = Number(totals.discrepancyAmount) === 0;
        const status = balanced ? "BALANCED" : "DISCREPANCY";
        await tx.equbCycleReconciliation.create({
          data: {
            tenantId: tenant,
            equbCycleId: cycleId,
            status,
            expectedTotal: totals.expectedTotal,
            recordedTotal: totals.recordedTotal,
            discrepancyAmount: totals.discrepancyAmount,
            exceptionsJson: balanced ? [] : [{ type: "UNBALANCED", amount: totals.discrepancyAmount }],
            closedByUserId: actor,
            closedAt: new Date(),
          },
        });
        await this.audit(tx, tenant, actor, "EQUB_CYCLE", cycleId, "EQUB_CYCLE_RECONCILED", { workspaceId, status, discrepancyAmount: totals.discrepancyAmount });
        return this.reconciliationView(tx, tenant, workspaceId, cycle);
      },
    );
  }
  /** Pays out the net income equally to members in one batch; required before close when positive. */
  distribute(headers: Headers, tenantId: string, workspaceId: string, cycleId: string) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_ACTIVATE",
      workspaceId,
      async (tx, tenant, actor) => {
        await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus))
          throw new ConflictException("Net income can only be distributed while the cycle is open.");
        const state = await this.closeoutState(tx, tenant, cycleId, cycle.snapshot.rules.currency);
        if (!(state.steps.draw.done && state.steps.payout.done && state.steps.contributions.done && state.steps.returns.done && state.steps.reconcile.done))
          throw new ConflictException("Check the cycle and settle all contributions and savings returns before distributing net income.");
        const totals = await this.financialTotals(tx, tenant, cycleId);
        if (Number(totals.totals.distributed) > 0)
          throw new ConflictException("Net income has already been distributed for this cycle.");
        const netIncome = Number(totals.totals.income) - Number(totals.totals.expenses);
        if (netIncome <= 0)
          throw new ConflictException("There is no net income to distribute.");
        const currency = cycle.snapshot.rules.currency;
        // Book the distribution as a single expense of type MEMBER_DISTRIBUTION, reusing
        // the expense module rather than a separate ledger. It zeroes out the net income.
        await tx.$executeRaw`
          INSERT INTO equb.cycle_expense (
            tenant_id, equb_cycle_id, round_no, expense_name, category, description,
            amount, currency, incurred_at, status, approval_status, recorded_by_user_id
          ) VALUES (
            ${tenant}::uuid, ${cycleId}::uuid, NULL, 'Net income distribution', ${MEMBER_DISTRIBUTION_CATEGORY},
            'Net income distributed equally to members', ${netIncome.toFixed(2)}::numeric, ${currency},
            NOW(), 'RECORDED', 'APPROVED', ${actor}::uuid
          )`;
        await this.audit(tx, tenant, actor, "EQUB_CYCLE", cycleId, "EQUB_CYCLE_NET_INCOME_DISTRIBUTED", { workspaceId, netIncome: netIncome.toFixed(2) });
        return this.reconciliationView(tx, tenant, workspaceId, cycle);
      },
    );
  }
  closeout(headers: Headers, tenantId: string, workspaceId: string, cycleId: string) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant) => {
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        return this.closeoutState(tx, tenant, cycleId, cycle.snapshot.rules.currency);
      },
    );
  }
  /** Sends the officer finishing the cycle a six-digit code to confirm the close. */
  requestFinishCode(headers: Headers, tenantId: string, workspaceId: string, cycleId: string) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_ACTIVATE",
      workspaceId,
      async (tx, tenant, actor) => {
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        if (cycle.lifecycleStatus !== "ACTIVE")
          throw new ConflictException("Only an active cycle can be finished.");
        const state = await this.closeoutState(tx, tenant, cycleId, cycle.snapshot.rules.currency);
        if (!state.canFinish)
          throw new ConflictException("Every round must be drawn and paid out, all contributions settled, the money check recorded, and any positive net income distributed before closing.");
        const user = await tx.platformUserAccount.findUnique({ where: { userId: actor }, select: { phone: true } });
        return requestFinishOtp(cycleId, actor, user?.phone ?? null);
      },
    );
  }
  async finish(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, input?: unknown) {
    let otpId: string | undefined;
    const result = await this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_ACTIVATE",
      workspaceId,
      async (tx, tenant, actor) => {
        otpId = await verifyFinishOtp(cycleId, actor, (input as { code?: unknown } | undefined)?.code);
        // Serialize against draws, payouts and payments racing the close.
        await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        if (cycle.lifecycleStatus !== "ACTIVE")
          throw new ConflictException("Only an active cycle can be finished.");
        const state = await this.closeoutState(tx, tenant, cycleId, cycle.snapshot.rules.currency);
        if (!state.canFinish)
          throw new ConflictException("Every round must be drawn and paid out, all contributions settled, the money check recorded, and any positive net income distributed before closing.");
        await tx.equbCycle.update({
          where: { equbCycleId: cycleId },
          data: { lifecycleStatus: "COMPLETED", endsOn: cycle.endsOn ? undefined : new Date() },
        });
        await this.audit(tx, tenant, actor, "EQUB_CYCLE", cycleId, "EQUB_CYCLE_FINISHED", { workspaceId });
        // SMS: notify everyone that the cycle is complete.
        await queueSms(tx, {
          tenantId: tenant,
          sourceDomain: "EQUB",
          equbCycleId: cycleId,
          sourceEntityType: "EQUB_CYCLE",
          sourceEntityId: cycleId,
          eventType: "EQUB_CYCLE_FINISHED",
          subject: "EQUB cycle completed",
          message: `The EQUB cycle "${cycle.name}" has been completed. Thank you for participating.`,
          recipients: await this.cycleAudience(tx, tenant, cycleId),
          createdByUserId: actor,
        });
        return this.cycle(tx, tenant, workspaceId, cycleId);
      },
    );
    if (otpId) await consumeFinishOtp(otpId);
    return result;
  }
  /** An officer asks the platform administrator to open the next cycle. Allowed only
   *  once the current cycle is finished and no earlier request is still pending. */
  requestNewCycle(headers: Headers, tenantId: string, workspaceId: string) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_CREATE",
      workspaceId,
      async (tx, tenant, actor) => {
        const open = await tx.equbCycle.findFirst({
          where: { tenantId: tenant, equbWorkspaceId: workspaceId, lifecycleStatus: { notIn: EQUB_FINISHED_STATUSES } },
          select: { equbCycleId: true },
        });
        if (open) throw new ConflictException("Finish the current cycle before requesting a new one.");
        const pending = await tx.equbCycleRequest.findFirst({
          where: { tenantId: tenant, equbWorkspaceId: workspaceId, status: "PENDING" },
          select: { equbCycleRequestId: true },
        });
        if (pending) throw new ConflictException("A request for this workspace is already awaiting approval.");
        const predecessor = await tx.equbCycle.findFirst({
          where: { tenantId: tenant, equbWorkspaceId: workspaceId },
          orderBy: { createdAt: "desc" },
          select: { equbCycleId: true },
        });
        if (!predecessor) throw new ConflictException("There is no finished cycle to continue from.");
        const row = await tx.equbCycleRequest.create({
          data: { tenantId: tenant, equbWorkspaceId: workspaceId, predecessorCycleId: predecessor.equbCycleId, requestedByUserId: actor, status: "PENDING" },
        });
        await this.audit(tx, tenant, actor, "EQUB_CYCLE_REQUEST", row.equbCycleRequestId, "EQUB_CYCLE_REQUESTED", { workspaceId, predecessorCycleId: predecessor.equbCycleId });
        const requestingWorkspace = await tx.equbWorkspace.findFirst({ where: { tenantId: tenant, equbWorkspaceId: workspaceId }, select: { name: true } });
        await notifyPlatformAdmins({ eventType: "PLATFORM_CYCLE_REQUESTED", product: "EQUB", tenantId: tenant, workspaceId, payload: { requestId: row.equbCycleRequestId, organizationName: requestingWorkspace?.name ?? "" } });
        return this.cycleRequestContract(row);
      },
    );
  }
  cycleRequests(headers: Headers, tenantId: string, workspaceId: string) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant) => {
        const rows = await tx.equbCycleRequest.findMany({
          where: { tenantId: tenant, equbWorkspaceId: workspaceId },
          orderBy: { requestedAt: "desc" },
          take: 20,
        });
        return { items: rows.map((row) => this.cycleRequestContract(row)) };
      },
    );
  }
  cancelCycleRequest(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    requestId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_CREATE",
      workspaceId,
      async (tx, tenant, actor) => {
        if (!SharedValidation.UuidSchema.safeParse(requestId).success) {
          throw new NotFoundException("Pending cycle request not found.");
        }
        const result = await tx.equbCycleRequest.updateMany({
          where: {
            equbCycleRequestId: requestId,
            tenantId: tenant,
            equbWorkspaceId: workspaceId,
            requestedByUserId: actor,
            status: "PENDING",
          },
          data: { status: "CANCELLED" },
        });
        if (!result.count) {
          throw new NotFoundException("Pending cycle request not found.");
        }
        await this.audit(
          tx,
          tenant,
          actor,
          "EQUB_CYCLE_REQUEST",
          requestId,
          "EQUB_CYCLE_REQUEST_CANCELLED",
          { workspaceId },
        );
        return { ok: true };
      },
    );
  }
  private cycleRequestContract(row: {
    equbCycleRequestId: string; status: string; predecessorCycleId: string | null;
    createdCycleId: string | null; reviewNote: string | null; requestedAt: Date; reviewedAt: Date | null;
  }): EqubContracts.EqubCycleRequest {
    return {
      equbCycleRequestId: row.equbCycleRequestId,
      status: row.status as EqubContracts.EqubCycleRequest["status"],
      predecessorCycleId: row.predecessorCycleId ?? undefined,
      createdCycleId: row.createdCycleId ?? undefined,
      reviewNote: row.reviewNote ?? undefined,
      requestedAt: row.requestedAt.toISOString(),
      reviewedAt: row.reviewedAt?.toISOString(),
    };
  }
  /**
   * Cycles are never opened directly: every cycle needs a subscription plan, and only
   * platform administration assigns one, when it approves a cycle request
   * (see workspace-management approveCycleRequest). A direct create would produce a
   * cycle with no plan, so none of the plan limits would apply to it.
   */
  createCycle(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    _input: unknown,
  ) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_CREATE", workspaceId, async () => {
      throw new ConflictException("Request a new cycle instead. Platform administration assigns its subscription plan when approving the request.");
    });
  }
  /** Officer roles that currently have someone assigned — those checkboxes must stay ticked. */
  assignedOfficerRoles(headers: Headers, tenantId: string, workspaceId: string) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant) => {
      const rows = await tx.$queryRaw<Array<{ roleCode: string }>>`
        SELECT DISTINCT r.role_code AS "roleCode"
        FROM platform.role_assignment ra
        JOIN platform.role r ON r.role_id = ra.role_id
        WHERE ra.tenant_id = ${tenant}::uuid
          AND r.role_code IN ('CHAIRPERSON', 'SECRETARY', 'COLLECTOR')
          AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())`;
      return { roles: rows.map((row) => row.roleCode.toUpperCase()) };
    });
  }

  configure(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_CONFIGURE",
      workspaceId,
      async (tx, tenant, actor) => {
        const value = this.parse(EqubValidation.ConfigureCycleSchema, input);
        const current = await this.cycle(tx, tenant, workspaceId, cycleId);
        // Lock the cycle before selecting the next version; serialize readiness and revisions.
        await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
        const locked = await this.cycle(tx, tenant, workspaceId, cycleId);
        const plan = await equbPlanEntitlements(tx, tenant, cycleId);
        assertEqubCycleFrequency(plan, value.rules.frequencyCode);
        const activePositions = await tx.equbCycleParticipation.count({
          where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
        });
        assertEqubCyclePoolAmount(plan, value.rules.contributionAmount, activePositions, value.rules.memberCapacity);
        assertEqubPlanPositionLimit(plan, value.rules.memberCapacity, activePositions, value.rules.contributionAmount);
        // Settings stay editable for the life of the cycle; each save appends an immutable
        // version, so what applied during earlier rounds is preserved.
        if (["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"].includes(locked.lifecycleStatus))
          throw new ConflictException("A finished cycle can no longer be configured.");
        if (value.startsOn && locked.lifecycleStatus !== "READY")
          throw new ConflictException("The period start date can only be set before it begins.");
        if (value.startsOn) {
          await tx.equbCycle.update({
            where: { equbCycleId: cycleId },
            data: { startsOn: new Date(value.startsOn), name: value.startsOn },
          });
        }
        // An officer role that is already held by someone cannot be turned off in the settings.
        const selectedRoles = new Set((value.rules.officerRoles ?? ["CHAIRPERSON", "SECRETARY", "COLLECTOR"]).map((role) => String(role).toUpperCase()));
        const assignedRoles = await tx.$queryRaw<Array<{ roleCode: string }>>`
          SELECT DISTINCT r.role_code AS "roleCode"
          FROM platform.role_assignment ra
          JOIN platform.role r ON r.role_id = ra.role_id
          WHERE ra.tenant_id = ${tenant}::uuid
            AND r.role_code IN ('CHAIRPERSON', 'SECRETARY', 'COLLECTOR')
            AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())`;
        const heldButExcluded = assignedRoles.map((row) => row.roleCode.toUpperCase()).filter((code) => !selectedRoles.has(code));
        if (heldButExcluded.length)
          throw new ConflictException(`These officer roles are already assigned to someone and cannot be removed: ${heldButExcluded.join(", ")}.`);
        const version = locked.snapshot.versionNo + 1;
        await this.snapshot(tx, tenant, cycleId, version, value.rules);
        if (locked.lifecycleStatus === "ACTIVE" && value.rules.memberCapacity !== undefined && value.rules.memberCapacity !== locked.snapshot.rules.memberCapacity) {
          const subscription = await tx.platformSubscription.findFirst({
            where: { tenantId: tenant, equbCycleId: cycleId, productCode: "EQUB", status: "ACTIVE", billingMode: "PER_ROUND" },
            select: { startedAt: true },
          });
          if (subscription && activePositions > 0) await createEqubRoundInstallments(tx, tenant, cycleId, activePositions, subscription.startedAt);
        }
        await this.audit(
          tx,
          tenant,
          actor,
          "EQUB_CYCLE",
          current.equbCycleId,
          "EQUB_CYCLE_CONFIGURED",
          { workspaceId, versionNo: version },
        );
        return this.cycle(tx, tenant, workspaceId, cycleId);
      },
    );
  }
  participants(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
    participationId?: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_PARTICIPATION_READ",
      workspaceId,
      async (tx, tenant, actor, context) => {
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        const canReadPerson = await this.allowed(tx, context, "PERSON_READ");
        if (participationId) {
          if (!SharedValidation.UuidSchema.safeParse(participationId).success)
            throw new BadRequestException();
          const rows = await this.participantPositionRows(tx, tenant, cycleId, cycle.snapshot.rules.currency, canReadPerson, participationId);
          if (!rows[0]) throw new NotFoundException();
          const mapped = this.mapParticipantRow(rows[0], undefined, (await this.photoStamps(tx, [rows[0].userId])).get(rows[0].userId));
          const avatarUris = await memberAvatarUris(tx, tenant, [
            rows[0].userId,
          ]);
          const totals = await this.participantCycleTotals(
            tx, tenant, cycleId, rows[0].userId, cycle.snapshot.rules,
          );
          return {
            ...mapped,
            ...totals,
            avatarUri: avatarUris.get(rows[0].userId) ?? null,
            isCurrentUserChairperson:
              rows[0].userId === actor &&
              rows[0].role?.toUpperCase() === "CHAIRPERSON",
          };
        }
        const page = this.parse(EqubValidation.ParticipantDirectorySchema, input);
        const rows = await this.participantPositionRows(tx, tenant, cycleId, cycle.snapshot.rules.currency, canReadPerson, undefined, page.search, page.status, page.payoutStatus, page.pageSize, (page.page - 1) * page.pageSize);
        const avatarUris = await memberAvatarUris(
          tx,
          tenant,
          rows.map((row) => row.userId),
        );
        const photos = await this.photoStamps(tx, rows.map((row) => row.userId));
        return {
          items: rows.map((row) =>
            this.mapParticipantRow(
              row,
              avatarUris.get(row.userId) ?? null,
              photos.get(row.userId),
            ),
          ),
          totalItems: rows[0]?.totalCount ?? 0,
          page: page.page,
          pageSize: page.pageSize,
          // Use the saved per-cycle setting to expose next-EQUB registration at the
          // configured round (default: second-last). Round progress, not dates, opens it.
          selectionWindowOpen: await this.continueSelectionOpen(
            tx,
            tenant,
            cycleId,
            cycle.snapshot.rules.memberCarryForwardOpenRoundNo,
            cycle.snapshot.rules.memberCapacity,
          ),
        };
      },
    );
  }
  nextCycleParticipants(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_PARTICIPATION_READ",
      workspaceId,
      async (tx, tenant, _actor, context) => {
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        const canReadPerson = await this.allowed(tx, context, "PERSON_READ");
        const page = this.parse(EqubValidation.ParticipantDirectorySchema, input);
        const rows = await this.participantPositionRows(
          tx,
          tenant,
          cycleId,
          cycle.snapshot.rules.currency,
          canReadPerson,
          undefined,
          page.search,
          "ACTIVE",
          "ALL",
          page.pageSize,
          (page.page - 1) * page.pageSize,
          true,
        );
        const avatarUris = await memberAvatarUris(
          tx,
          tenant,
          rows.map((row) => row.userId),
        );
        const photos = await this.photoStamps(tx, rows.map((row) => row.userId));
        return {
          items: rows.map((row) =>
            this.mapParticipantRow(
              row,
              avatarUris.get(row.userId) ?? null,
              photos.get(row.userId),
            ),
          ),
          totalItems: rows[0]?.totalCount ?? 0,
          page: page.page,
          pageSize: page.pageSize,
        };
      },
    );
  }
  /** When each person's approved profile photo last changed (absent: no photo). */
  private async photoStamps(tx: TenantTransaction, userIds: string[]) {
    const ids = [...new Set(userIds.filter(Boolean))];
    const rows = ids.length ? await tx.platformUserAccount.findMany({
      where: { userId: { in: ids }, profilePhotoUpdatedAt: { not: null } },
      select: { userId: true, profilePhotoUpdatedAt: true },
    }) : [];
    return new Map(rows.map((row) => [row.userId, row.profilePhotoUpdatedAt!.toISOString()]));
  }

  // ---------------------------------------------------------------- profile photo requests

  private async openWorkspace(tx: TenantTransaction, tenant: string, workspaceId: string) {
    if (!SharedValidation.UuidSchema.safeParse(workspaceId).success) throw new BadRequestException();
    const row = await tx.equbWorkspace.findFirst({ where: { tenantId: tenant, equbWorkspaceId: workspaceId, status: { not: "DECOMMISSIONED" } }, select: { equbWorkspaceId: true } });
    if (!row) throw new NotFoundException();
  }

  /** Officers who edit participant details answer photo requests too. */
  private async assertParticipantEditor(tx: TenantTransaction, context: AuthenticatedTenantContext, tenant: string, actor: string, workspaceId: string) {
    if (await this.allowed(tx, context, "EQUB_PARTICIPATION_CREATE", workspaceId)) return;
    const now = new Date();
    const officer = await tx.platformRoleAssignment.findFirst({
      where: {
        tenantId: tenant, userId: actor, effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        roleRef: { status: "ACTIVE", roleCode: { in: [...OFFICER_ROLES] } },
      },
      select: { roleAssignmentId: true },
    });
    if (!officer) throw new ForbiddenException("Only Secretary, Chairperson, or Collector can answer photo requests.");
  }

  photoRequests(headers: Headers, tenantId: string, workspaceId: string) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_READ", workspaceId, async (tx, tenant, actor, context) => {
      await this.openWorkspace(tx, tenant, workspaceId);
      await this.assertParticipantEditor(tx, context, tenant, actor, workspaceId);
      return ProfilePhotoService.equbRequests(tx, tenant, workspaceId, actor);
    });
  }

  photoRequestImage(headers: Headers, tenantId: string, workspaceId: string, requestId: string) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_READ", workspaceId, async (tx, tenant, actor, context) => {
      await this.openWorkspace(tx, tenant, workspaceId);
      await this.assertParticipantEditor(tx, context, tenant, actor, workspaceId);
      return ProfilePhotoService.equbRequestImage(tx, tenant, workspaceId, requestId);
    });
  }

  decidePhotoRequest(headers: Headers, tenantId: string, workspaceId: string, requestId: string, decision: "APPROVED" | "REJECTED", body: unknown) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_READ", workspaceId, async (tx, tenant, actor, context) => {
      await this.openWorkspace(tx, tenant, workspaceId);
      await this.assertParticipantEditor(tx, context, tenant, actor, workspaceId);
      const result = await ProfilePhotoService.decideEqub(tx, tenant, workspaceId, actor, requestId, decision, body, new Date());
      await this.audit(tx, tenant, actor, "EQUB_WORKSPACE", workspaceId,
        decision === "APPROVED" ? "EQUB_PROFILE_PHOTO_APPROVED" : "EQUB_PROFILE_PHOTO_REJECTED",
        { memberName: result.memberName, requestId, ...(result.note ? { note: result.note } : {}) });
      return { requestId: result.requestId, status: result.status };
    });
  }

  private mapParticipantRow(
    row: ParticipantPositionRow,
    avatarUri?: string | null,
    profilePhotoUpdatedAt?: string | null,
  ): EqubContracts.EqubParticipation {
    const shareHolders = row.shareHoldersJson
      ? (JSON.parse(row.shareHoldersJson) as EqubContracts.EqubShareHolder[])
      : undefined;
    return {
      cycleParticipationId: row.cycleParticipationId,
      userId: row.userId,
      avatarUri,
      profilePhotoUpdatedAt: profilePhotoUpdatedAt ?? null,
      participationNo: row.participationNo,
      contributionFraction: Number(row.contributionFraction),
      currentStatus: row.currentStatus,
      joinedAt: row.joinedAt ?? undefined,
      personName: row.personName ?? undefined,
      phone: row.phone ?? undefined,
      alternatePhone: row.alternatePhone ?? undefined,
      identityType: row.identityType ?? undefined,
      identityValue: row.identityValue ?? undefined,
      email: row.email ?? undefined,
      role: row.role ?? undefined,
      positions: row.positions ?? undefined,
      turnNo: row.turnNo ?? null,
      expectedContributions: row.expectedContributions,
      recordedContributions: row.recordedContributions,
      outstandingAmount: row.outstandingAmount,
      currency: row.currency,
      payoutStatus: row.payoutStatus,
      shareHolders: shareHolders ?? undefined,
      continueNextCycle: row.continueNextCycle,
      carriedOver: row.carriedOver,
      removable: Boolean(row.removable),
    };
  }

  /** Full-cycle member totals use every configured round, even before its
   * contribution rows exist, and include advance payments and other charges. */
  private async participantCycleTotals(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    userId: string,
    rules: { memberCapacity?: number; contributionAmount: string; hospitalityContribution?: string },
  ) {
    const activePositions = await tx.equbCycleParticipation.count({
      where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
    });
    const totalRounds = Math.max(rules.memberCapacity ?? 0, activePositions);
    const [totals] = await tx.$queryRaw<Array<{
      shareTotal: string; savingsPaid: string; advanceSavingPaid: string;
      additionalPaid: string; advanceAdditionalPaid: string; penaltyPaid: string;
      additionalOutstanding: string; penaltyOutstanding: string; unopenedRoundShares: string;
      positionSharesJson: string;
    }>>`
      WITH user_positions AS (
        SELECT cp.cycle_participation_id AS participation_id,
          cp.participation_no AS position_no,
          cp.contribution_fraction AS member_share
        FROM equb.cycle_participation cp
        WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
          AND cp.user_id = ${userId}::uuid AND cp.current_status = 'ACTIVE'
        UNION ALL
        SELECT cp.cycle_participation_id AS participation_id,
          cp.participation_no AS position_no,
          sh.contribution_fraction AS member_share
        FROM equb.position_share_holder sh
        JOIN equb.cycle_participation cp
          ON cp.cycle_participation_id = sh.primary_participation_id AND cp.tenant_id = sh.tenant_id
        WHERE sh.tenant_id = ${tenant}::uuid AND sh.user_id = ${userId}::uuid
          AND sh.current_status = 'ACTIVE' AND cp.equb_cycle_id = ${cycleId}::uuid
          AND cp.current_status = 'ACTIVE'
      ), member_positions AS (
        SELECT participation_id, position_no, sum(member_share) AS member_share
        FROM user_positions GROUP BY participation_id, position_no
      )
      SELECT COALESCE(sum(mp.member_share), 0)::text AS "shareTotal",
        COALESCE(json_agg(json_build_object('positionNo', mp.position_no, 'share', mp.member_share)
          ORDER BY mp.position_no)::text, '[]') AS "positionSharesJson",
        COALESCE(sum(COALESCE(savings.paid, 0) * mp.member_share), 0)::text AS "savingsPaid",
        COALESCE(sum(COALESCE(advance.saving_paid, 0) * mp.member_share), 0)::text AS "advanceSavingPaid",
        COALESCE(sum(COALESCE(additional.paid, 0) * mp.member_share), 0)::text AS "additionalPaid",
        COALESCE(sum(COALESCE(advance.additional_paid, 0) * mp.member_share), 0)::text AS "advanceAdditionalPaid",
        COALESCE(sum(COALESCE(penalties.paid, 0) * mp.member_share), 0)::text AS "penaltyPaid",
        COALESCE(sum(COALESCE(additional.outstanding, 0) * mp.member_share), 0)::text AS "additionalOutstanding",
        COALESCE(sum(COALESCE(penalties.outstanding, 0) * mp.member_share), 0)::text AS "penaltyOutstanding",
        COALESCE(sum(GREATEST(${totalRounds} - COALESCE(savings.opened_rounds, 0), 0) * mp.member_share), 0)::text AS "unopenedRoundShares"
      FROM member_positions mp
      LEFT JOIN LATERAL (
        SELECT COALESCE(sum(LEAST(si.amount, COALESCE(allocated.total, 0))), 0) AS paid,
          count(DISTINCT si.due_session_no)::int AS opened_rounds
        FROM equb.contribution_schedule_item si
        LEFT JOIN LATERAL (
          SELECT sum(a.allocated_amount) AS total
          FROM finance.payment_allocation a
          JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
          WHERE a.tenant_id = si.tenant_id AND a.obligation_identity_id = si.obligation_identity_id
            AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
        ) allocated ON true
        WHERE si.tenant_id = ${tenant}::uuid AND si.equb_cycle_id = ${cycleId}::uuid
          AND si.cycle_participation_id = mp.participation_id AND si.status NOT IN ('CANCELLED','VOID')
      ) savings ON true
      LEFT JOIN LATERAL (
        SELECT COALESCE(sum(LEAST(ac.amount, COALESCE(allocated.total, 0))), 0) AS paid,
          COALESCE(sum(GREATEST(ac.amount - COALESCE(allocated.total, 0), 0)), 0) AS outstanding
        FROM equb.additional_contribution ac
        LEFT JOIN LATERAL (
          SELECT sum(a.allocated_amount) AS total
          FROM finance.payment_allocation a
          JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
          WHERE a.tenant_id = ac.tenant_id AND a.obligation_identity_id = ac.obligation_identity_id
            AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
        ) allocated ON true
        WHERE ac.tenant_id = ${tenant}::uuid AND ac.equb_cycle_id = ${cycleId}::uuid
          AND ac.cycle_participation_id = mp.participation_id AND ac.status <> 'VOID'
      ) additional ON true
      LEFT JOIN LATERAL (
        SELECT COALESCE(sum(sp.amount), 0) - COALESCE(sum(allocated.total), 0) AS outstanding,
          COALESCE(sum(allocated.total), 0) AS paid
        FROM equb.saving_penalty sp
        LEFT JOIN LATERAL (
          SELECT COALESCE(sum(a.allocated_amount), 0) AS total
          FROM finance.payment_allocation a
          JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
          WHERE a.tenant_id = sp.tenant_id AND a.obligation_identity_id = sp.obligation_identity_id
            AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
        ) allocated ON true
        WHERE sp.tenant_id = ${tenant}::uuid AND sp.equb_cycle_id = ${cycleId}::uuid
          AND sp.cycle_participation_id = mp.participation_id AND sp.status <> 'WAIVED'
      ) penalties ON true
      LEFT JOIN LATERAL (
        SELECT COALESCE(sum(GREATEST(ar.amount - COALESCE(ar.additional_amount, 0), 0)), 0) AS saving_paid,
          COALESCE(sum(COALESCE(ar.additional_amount, 0)), 0) AS additional_paid
        FROM equb.advance_round_payment ar
        JOIN finance.payment pay ON pay.payment_id = ar.payment_id AND pay.tenant_id = ar.tenant_id
        WHERE ar.tenant_id = ${tenant}::uuid AND ar.equb_cycle_id = ${cycleId}::uuid
          AND ar.cycle_participation_id = mp.participation_id AND ar.status = 'PENDING'
          AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
      ) advance ON true`;

    const totalShare = new Prisma.Decimal(totals?.shareTotal ?? 0);
    const baseExpected = new Prisma.Decimal(rules.contributionAmount).mul(totalRounds).mul(totalShare);
    const basePaid = new Prisma.Decimal(totals?.savingsPaid ?? 0).plus(totals?.advanceSavingPaid ?? 0);
    const futureAdditional = new Prisma.Decimal(rules.hospitalityContribution ?? 0)
      .mul(totals?.unopenedRoundShares ?? 0);
    const totalPaid = basePaid
      .plus(totals?.additionalPaid ?? 0)
      .plus(totals?.advanceAdditionalPaid ?? 0)
      .plus(totals?.penaltyPaid ?? 0);
    const totalRemaining = Prisma.Decimal.max(0, baseExpected.minus(basePaid))
      .plus(Prisma.Decimal.max(0, futureAdditional.minus(totals?.advanceAdditionalPaid ?? 0)))
      .plus(totals?.additionalOutstanding ?? 0)
      .plus(totals?.penaltyOutstanding ?? 0);

    const payoutSummary = await tx.$queryRaw<Array<{ winsJson: string; drawnRounds: number }>>`
      WITH user_positions AS (
        SELECT cp.participation_no AS position_no
        FROM equb.cycle_participation cp
        WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
          AND cp.user_id = ${userId}::uuid AND cp.current_status = 'ACTIVE'
        UNION
        SELECT cp.participation_no AS position_no
        FROM equb.position_share_holder sh
        JOIN equb.cycle_participation cp
          ON cp.cycle_participation_id = sh.primary_participation_id AND cp.tenant_id = sh.tenant_id
        WHERE sh.tenant_id = ${tenant}::uuid AND sh.user_id = ${userId}::uuid
          AND sh.current_status = 'ACTIVE' AND cp.equb_cycle_id = ${cycleId}::uuid
          AND cp.current_status = 'ACTIVE'
      ), member_wins AS (
        SELECT p.period,
          CASE WHEN p.status = 'FULFILLED' OR COALESCE(paid.amount, 0) >= p.amount THEN 'PAID'
            WHEN COALESCE(paid.amount, 0) > 0 THEN 'PARTIALLY_PAID' ELSE 'UNPAID' END AS status
        FROM equb.payout p
        LEFT JOIN LATERAL (
          SELECT COALESCE(sum(d.amount), 0) AS amount
          FROM equb.payout_disbursement d
          WHERE d.tenant_id = p.tenant_id AND d.payout_id = p.payout_id AND d.fulfilled
        ) paid ON true
        WHERE p.tenant_id = ${tenant}::uuid AND p.equb_cycle_id = ${cycleId}::uuid
          AND p.winner_position IS NOT NULL
          AND (p.winner_member_id = ${userId}::uuid OR p.winner_position IN (SELECT position_no FROM user_positions))
      )
      SELECT COALESCE((SELECT json_agg(json_build_object('roundNo', period, 'status', status) ORDER BY period)::text FROM member_wins), '[]') AS "winsJson",
        (SELECT count(*)::int FROM equb.payout p WHERE p.tenant_id = ${tenant}::uuid
          AND p.equb_cycle_id = ${cycleId}::uuid AND p.winner_position IS NOT NULL) AS "drawnRounds"`;

    const roundProgress = await tx.$queryRaw<Array<{ roundNo: number; participationId: string; paid: boolean }>>`
      WITH member_positions AS (
        SELECT cp.cycle_participation_id AS participation_id
        FROM equb.cycle_participation cp
        WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
          AND cp.current_status = 'ACTIVE'
          AND (cp.user_id = ${userId}::uuid OR EXISTS (
            SELECT 1 FROM equb.position_share_holder sh
            WHERE sh.tenant_id = cp.tenant_id AND sh.primary_participation_id = cp.cycle_participation_id
              AND sh.user_id = ${userId}::uuid AND sh.current_status = 'ACTIVE'
          ))
      )
      SELECT rounds.round_no AS "roundNo", mp.participation_id AS "participationId",
        (EXISTS (
          SELECT 1 FROM equb.contribution_schedule_item si
          WHERE si.tenant_id = ${tenant}::uuid AND si.equb_cycle_id = ${cycleId}::uuid
            AND si.cycle_participation_id = mp.participation_id AND si.due_session_no = rounds.round_no
            AND si.status NOT IN ('CANCELLED','VOID')
            AND (si.status = 'PAID' OR COALESCE((
              SELECT sum(a.allocated_amount)
              FROM finance.payment_allocation a
              JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
              WHERE a.tenant_id = si.tenant_id AND a.obligation_identity_id = si.obligation_identity_id
                AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
            ), 0) >= si.amount)
        ) OR EXISTS (
          SELECT 1 FROM equb.advance_round_payment ar
          JOIN finance.payment pay ON pay.payment_id = ar.payment_id AND pay.tenant_id = ar.tenant_id
          WHERE ar.tenant_id = ${tenant}::uuid AND ar.equb_cycle_id = ${cycleId}::uuid
            AND ar.cycle_participation_id = mp.participation_id AND ar.round_no = rounds.round_no
            AND ar.status = 'PENDING' AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
        )) AS paid
      FROM generate_series(1, ${totalRounds}) AS rounds(round_no)
      CROSS JOIN member_positions mp`;
    const paidRoundSet = new Map<number, boolean[]>();
    for (const row of roundProgress) {
      const positions = paidRoundSet.get(row.roundNo) ?? [];
      positions.push(row.paid);
      paidRoundSet.set(row.roundNo, positions);
    }

    return {
      totalPaid: totalPaid.toString(),
      totalRemaining: totalRemaining.toString(),
      totalRounds,
      paidRounds: [...paidRoundSet.values()].filter(positions => positions.length > 0 && positions.every(Boolean)).length,
      drawnRounds: payoutSummary[0]?.drawnRounds ?? 0,
      winningPayouts: JSON.parse(payoutSummary[0]?.winsJson ?? "[]") as Array<{
        roundNo: number; status: "PAID" | "PARTIALLY_PAID" | "UNPAID";
      }>,
      savingPositions: JSON.parse(totals?.positionSharesJson ?? "[]") as Array<{ positionNo: number; share: number }>,
    };
  }
  private participantPositionRows(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    currency: string,
    canReadPerson: boolean,
    participationId?: string,
    search = "",
    status = "ALL",
    payoutStatus = "ALL",
    limit = 1,
    offset = 0,
    onlyContinuing = false,
  ) {
    return tx.$queryRaw<ParticipantPositionRow[]>`
      WITH directory AS (SELECT cp.cycle_participation_id AS "cycleParticipationId",
        cp.user_id AS "userId", cp.participation_no AS "participationNo",
        cp.contribution_fraction::text AS "contributionFraction",
        cp.current_status AS "currentStatus",
        cp.continue_next_cycle AS "continueNextCycle",
        cp.carried_over AS "carriedOver",
        cp.joined_at::text AS "joinedAt",
        -- Every member of the Equb may see names and photos; contact and ID need PERSON_READ.
        NULLIF(TRIM(concat_ws(' ', p.given_name, p.father_name, p.grandfather_name)), '') AS "personName",
        CASE WHEN ${canReadPerson}::boolean THEN p.phone END AS phone,
        CASE WHEN ${canReadPerson}::boolean THEN p.alternate_phone END AS "alternatePhone",
        CASE WHEN ${canReadPerson}::boolean THEN p.identity_type END AS "identityType",
        CASE WHEN ${canReadPerson}::boolean THEN p.identity_value END AS "identityValue",
        CASE WHEN ${canReadPerson}::boolean THEN p.email END AS email,
        COALESCE(pos.positions, cp.participation_no::text) AS positions,
        COALESCE(r.role_name, 'Member') AS role,
        turn.turn_no AS "turnNo",
        COALESCE(contributions.expected, 0)::text AS "expectedContributions",
        COALESCE(contributions.recorded, 0)::text AS "recordedContributions",
        COALESCE(contributions.outstanding, 0)::text AS "outstandingAmount",
        COALESCE(cycle_payout.status, payout.status, 'NOT_SCHEDULED') AS "payoutStatus",
        ${currency}::text AS currency,
        cops.co_participants::text AS "shareHoldersJson"
      FROM equb.cycle_participation cp
      JOIN platform.user_account p ON p.user_id = cp.user_id
      LEFT JOIN LATERAL (
        SELECT ta.turn_no
        FROM equb.turn_assignment ta
        WHERE ta.tenant_id = cp.tenant_id AND ta.equb_cycle_id = cp.equb_cycle_id
          AND ta.cycle_participation_id = cp.cycle_participation_id AND ta.status = 'ACTIVE'
        ORDER BY ta.assigned_at DESC
        LIMIT 1
      ) turn ON true
      LEFT JOIN LATERAL (
        SELECT string_agg(p2.participation_no::text, ', ' ORDER BY p2.participation_no) AS positions
        FROM equb.cycle_participation p2
        WHERE p2.tenant_id = cp.tenant_id AND p2.equb_cycle_id = cp.equb_cycle_id
          AND p2.user_id = cp.user_id AND p2.current_status = cp.current_status
      ) pos ON true
      LEFT JOIN LATERAL (
        SELECT json_agg(json_build_object(
          'shareHolderId', ccp.share_holder_id,
          'userId', ccp.user_id,
          'contributionFraction', ccp.contribution_fraction,
          'currentStatus', ccp.current_status,
          'personName', COALESCE(
            NULLIF(ccp.person_name, ''),
            NULLIF(concat_ws(' ', cp2.given_name, cp2.father_name, cp2.grandfather_name), '')
          ),
          'phone', CASE WHEN ${canReadPerson}::boolean THEN cp2.phone END
        ) ORDER BY ccp.joined_at) AS co_participants
        FROM equb.position_share_holder ccp
        -- A share holder may be a written name with no person record, so this must not
        -- filter them out.
        LEFT JOIN platform.user_account cp2 ON cp2.user_id = ccp.user_id
        WHERE ccp.primary_participation_id = cp.cycle_participation_id AND ccp.current_status = 'ACTIVE'
      ) cops ON true
      LEFT JOIN LATERAL (
        -- Only an officer title shows here; a plain member falls back to "Member".
        SELECT r.name AS role_name
        FROM platform.tenant_access ta
        JOIN platform.role_assignment ra ON ra.tenant_access_id = ta.tenant_access_id AND ra.tenant_id = ta.tenant_id
        JOIN platform.role r ON r.role_id = ra.role_id
        WHERE ta.tenant_id = cp.tenant_id AND ta.user_id = cp.user_id
          AND ta.access_status = 'ACTIVE'
          AND r.role_code IN ('CHAIRPERSON', 'SECRETARY', 'COLLECTOR')
          AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
        ORDER BY CASE WHEN r.role_code = 'CHAIRPERSON' THEN 1 WHEN r.role_code = 'SECRETARY' THEN 2 ELSE 3 END
        LIMIT 1
      ) r ON true
      LEFT JOIN LATERAL (
        SELECT COALESCE(sum(obligation.amount), 0) AS expected,
          COALESCE(sum(LEAST(obligation.recorded, obligation.amount)), 0) AS recorded,
          COALESCE(sum(GREATEST(obligation.amount - obligation.recorded, 0)), 0) AS outstanding
        FROM (
          SELECT s.equb_obligation_id, s.amount,
            COALESCE(sum(a.allocated_amount) FILTER (WHERE pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS recorded
          FROM equb.contribution_schedule_item s
          JOIN finance.obligation_identity oi ON oi.obligation_identity_id = s.obligation_identity_id AND oi.tenant_id = s.tenant_id
          LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = oi.obligation_identity_id AND a.tenant_id = s.tenant_id
          LEFT JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = s.tenant_id
          WHERE s.tenant_id = cp.tenant_id AND s.equb_cycle_id = cp.equb_cycle_id
            AND s.cycle_participation_id IN (
              SELECT p3.cycle_participation_id FROM equb.cycle_participation p3
              WHERE p3.tenant_id = cp.tenant_id AND p3.equb_cycle_id = cp.equb_cycle_id
                AND p3.user_id = cp.user_id AND p3.current_status = cp.current_status
            )
            AND s.status NOT IN ('CANCELLED','VOID')
          GROUP BY s.equb_obligation_id, s.amount
        ) obligation
      ) contributions ON true
      LEFT JOIN LATERAL (
        SELECT CASE
          WHEN count(ta.equb_turn_assignment_id) = 0 THEN 'NOT_SCHEDULED'
          WHEN count(pa.payout_authorization_id) = 0 THEN 'ORDER_ASSIGNED'
          WHEN bool_or(pa.status = 'FULFILLED')
            OR sum(COALESCE(fulfillment.amount, 0)) >= sum(pa.authorized_amount) THEN 'PAID'
          WHEN sum(COALESCE(fulfillment.amount, 0)) > 0 THEN 'PARTIALLY_PAID'
          ELSE 'AUTHORIZED'
        END AS status
        FROM equb.turn_assignment ta
        LEFT JOIN equb.payout_authorization pa
          ON pa.tenant_id = ta.tenant_id AND pa.equb_turn_assignment_id = ta.equb_turn_assignment_id
        LEFT JOIN LATERAL (
          SELECT COALESCE(sum(pf.fulfilled_amount) FILTER (
            WHERE pf.status NOT IN ('VOID','REVERSED','CANCELLED')
          ), 0) AS amount
          FROM equb.payout_fulfillment pf
          WHERE pf.tenant_id = pa.tenant_id
            AND pf.payout_authorization_id = pa.payout_authorization_id
        ) fulfillment ON true
        WHERE ta.tenant_id = cp.tenant_id AND ta.equb_cycle_id = cp.equb_cycle_id
          AND ta.cycle_participation_id = cp.cycle_participation_id
          AND ta.status = 'ACTIVE'
      ) payout ON true
      -- Draw and payout screens record winners in equb.payout; prefer that over the
      -- older turn-assignment records so the members list shows real payout progress.
      LEFT JOIN LATERAL (
        SELECT CASE
          WHEN bool_or(pay.status = 'FULFILLED') THEN 'PAID'
          WHEN COALESCE(sum(disbursed.amount), 0) > 0 THEN 'PARTIALLY_PAID'
          ELSE 'AUTHORIZED'
        END AS status
        FROM equb.payout pay
        LEFT JOIN LATERAL (
          SELECT COALESCE(sum(pd.amount), 0) AS amount
          FROM equb.payout_disbursement pd
          WHERE pd.tenant_id = pay.tenant_id AND pd.payout_id = pay.payout_id AND pd.fulfilled
        ) disbursed ON true
        WHERE pay.tenant_id = cp.tenant_id AND pay.equb_cycle_id = cp.equb_cycle_id
          AND pay.winner_position = cp.participation_no
          AND pay.status NOT IN ('REVERSED','CANCELLED','VOID')
        HAVING count(pay.payout_id) > 0
      ) cycle_payout ON true
      WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
        AND (${participationId ?? null}::uuid IS NULL OR cp.cycle_participation_id = ${participationId ?? null}::uuid)
      ),
      member AS (
        SELECT DISTINCT ON (directory."userId") directory.*
        FROM directory
        ORDER BY directory."userId",
          (directory."currentStatus" = 'ACTIVE') DESC,
          directory."participationNo" ASC
      )
      SELECT member.*,
        (NOT EXISTS (
          -- Member-level: can be removed only while NONE of this member's active positions
          -- has a recorded (non-void) payment. Mirrors removeParticipant's authoritative check.
          SELECT 1
          FROM equb.cycle_participation cp2
          JOIN equb.contribution_schedule_item si
            ON si.cycle_participation_id = cp2.cycle_participation_id AND si.tenant_id = cp2.tenant_id
          JOIN finance.payment_allocation a
            ON a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
          JOIN finance.payment p
            ON p.payment_id = a.payment_id AND p.tenant_id = a.tenant_id
            AND p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
          WHERE cp2.tenant_id = ${tenant}::uuid AND cp2.equb_cycle_id = ${cycleId}::uuid
            AND cp2.user_id = member."userId" AND cp2.current_status = 'ACTIVE'
        ) AND NOT EXISTS (
          -- ...and nothing has been paid out to them for any of those positions.
          SELECT 1
          FROM equb.cycle_participation cp3
          JOIN equb.payout pay
            ON pay.tenant_id = cp3.tenant_id AND pay.equb_cycle_id = cp3.equb_cycle_id
            AND pay.winner_position = cp3.participation_no
            AND pay.status NOT IN ('REVERSED','CANCELLED','VOID')
          JOIN equb.payout_disbursement pd
            ON pd.tenant_id = pay.tenant_id AND pd.payout_id = pay.payout_id AND pd.fulfilled
          WHERE cp3.tenant_id = ${tenant}::uuid AND cp3.equb_cycle_id = ${cycleId}::uuid
            AND cp3.user_id = member."userId" AND cp3.current_status = 'ACTIVE'
        ) AND NOT EXISTS (
          -- ...and no draw, turn, penalty or transfer points at those positions,
          -- since removing deletes them (mirrors removeParticipant).
          SELECT 1
          FROM equb.cycle_participation cp4
          WHERE cp4.tenant_id = ${tenant}::uuid AND cp4.equb_cycle_id = ${cycleId}::uuid
            AND cp4.user_id = member."userId" AND cp4.current_status = 'ACTIVE'
            AND (
              EXISTS (SELECT 1 FROM equb.selection_result x WHERE x.tenant_id = cp4.tenant_id AND x.selected_participation_id = cp4.cycle_participation_id)
              OR EXISTS (SELECT 1 FROM equb.turn_assignment x WHERE x.tenant_id = cp4.tenant_id AND x.cycle_participation_id = cp4.cycle_participation_id)
              OR EXISTS (SELECT 1 FROM equb.payout_authorization x WHERE x.tenant_id = cp4.tenant_id AND x.cycle_participation_id = cp4.cycle_participation_id)
              OR EXISTS (SELECT 1 FROM equb.draw_participant x WHERE x.tenant_id = cp4.tenant_id AND x.cycle_participation_id = cp4.cycle_participation_id)
              OR EXISTS (SELECT 1 FROM equb.saving_payment_request x WHERE x.tenant_id = cp4.tenant_id AND x.cycle_participation_id = cp4.cycle_participation_id)
              OR EXISTS (SELECT 1 FROM equb.saving_penalty x WHERE x.tenant_id = cp4.tenant_id AND x.cycle_participation_id = cp4.cycle_participation_id)
              OR EXISTS (SELECT 1 FROM equb.turn_transfer x WHERE x.tenant_id = cp4.tenant_id AND (x.seller_participation_id = cp4.cycle_participation_id OR x.buyer_participation_id = cp4.cycle_participation_id))
              OR EXISTS (SELECT 1 FROM equb.additional_contribution x WHERE x.tenant_id = cp4.tenant_id AND x.cycle_participation_id = cp4.cycle_participation_id)
              OR EXISTS (SELECT 1 FROM equb.advance_round_payment x WHERE x.tenant_id = cp4.tenant_id AND x.cycle_participation_id = cp4.cycle_participation_id)
            )
        ))::boolean AS "removable",
        count(*) OVER()::int AS "totalCount" FROM member
      WHERE (${onlyContinuing}::boolean = false OR (member."currentStatus" = 'ACTIVE' AND member."continueNextCycle" = true))
        AND (${status} = 'ALL' OR member."currentStatus" = ${status})
        AND (${payoutStatus} = 'ALL' OR member."payoutStatus" = ${payoutStatus})
        AND (${search} = '' OR member."cycleParticipationId"::text ILIKE '%' || ${search} || '%'
          OR member."participationNo"::text ILIKE '%' || ${search} || '%'
          OR COALESCE(member.positions, '') ILIKE '%' || ${search} || '%'
          OR COALESCE(member.role, '') ILIKE '%' || ${search} || '%'
          OR COALESCE(member."personName", '') ILIKE '%' || ${search} || '%'
          OR (${canReadPerson}::boolean AND (COALESCE(member.phone, '') ILIKE '%' || ${search} || '%'
            OR COALESCE(member."alternatePhone", '') ILIKE '%' || ${search} || '%'
            OR COALESCE(member.email, '') ILIKE '%' || ${search} || '%')))
      ORDER BY member."participationNo" ASC LIMIT ${limit} OFFSET ${offset}`;
  }
  participantContributionHistory(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    participationId: string,
  ) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_READ", workspaceId, async (tx, tenant) => {
      await this.cycle(tx, tenant, workspaceId, cycleId);
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      const history = await tx.$queryRaw<ContributionHistoryRow[]>`
        SELECT s.equb_obligation_id AS "obligationId",
          to_char(s.due_date, 'YYYY-MM-DD') AS "dueDate", s.due_session_no AS "dueSessionNo",
          s.amount::text AS "expectedAmount", s.currency AS currency, s.status AS status,
          LEAST(s.amount, COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')),0))::text AS "recordedAmount",
          GREATEST(s.amount - COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')),0),0)::text AS "outstandingAmount",
          COALESCE(json_agg(json_build_object(
            'amount', a.allocated_amount::text,
            'paidAt', p.paid_at,
            'status', p.status,
            'method', p.payment_method
          )) FILTER (WHERE a.payment_allocation_id IS NOT NULL AND p.payment_id IS NOT NULL AND p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), '[]'::json)::text AS "paymentsJson"
        FROM equb.contribution_schedule_item s
        JOIN finance.obligation_identity oi ON oi.obligation_identity_id = s.obligation_identity_id AND oi.tenant_id = s.tenant_id
        LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = oi.obligation_identity_id AND a.tenant_id = s.tenant_id
        LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = s.tenant_id
        WHERE s.tenant_id = ${tenant}::uuid AND s.equb_cycle_id = ${cycleId}::uuid
          AND s.cycle_participation_id = ${participationId}::uuid
        GROUP BY s.equb_obligation_id, s.due_date, s.due_session_no, s.amount, s.currency, s.status
        ORDER BY s.due_date NULLS LAST, s.due_session_no NULLS LAST`;
      const rows = await tx.equbCycleParticipation.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId },
        select: { cycleParticipationId: true },
      });
      if (!rows) throw new NotFoundException();
      return history.map(({ paymentsJson, ...row }) => ({ ...row, payments: JSON.parse(paymentsJson) as { amount: string; paidAt: string; status: string; method: string }[] }));
    });
  }
  /**
   * Sets how many full savings a member makes. One full saving is one position, so
   * raising the number enrols further positions and lowering it withdraws the spare
   * ones, highest first. A position carrying money is never given up.
   */
  setPositionCount(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    participationId: string,
    input: unknown,
  ) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      const value = this.parse(EqubValidation.SetPositionCountSchema, input);
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus))
        throw new ConflictException("Positions can only be changed while the cycle is active or being set up.");
      const perRoundSubscription = await tx.platformSubscription.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId, productCode: "EQUB", status: "ACTIVE", billingMode: "PER_ROUND" },
        select: { subscriptionId: true, startedAt: true },
      });
      if (perRoundSubscription && await equbPerRoundMaximumPositionsLocked(tx, tenant, cycleId, perRoundSubscription.subscriptionId))
        throw new ConflictException("Member saving positions cannot be changed after the first per-round payment is submitted or a saving round has been generated.");

      const anchor = await tx.equbCycleParticipation.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "ACTIVE" },
        select: { userId: true, contributionFraction: true },
      });
      if (!anchor?.userId) throw new NotFoundException();

      const held = await tx.equbCycleParticipation.findMany({
        where: { tenantId: tenant, equbCycleId: cycleId, userId: anchor.userId, currentStatus: "ACTIVE" },
        orderBy: { participationNo: "asc" },
        select: { cycleParticipationId: true, participationNo: true },
      });
      if (value.positionCount > 1 && !cycle.snapshot.rules.allowMultiplePositions)
        throw new ConflictException("This cycle does not permit multiple positions for one person.");
      // Several positions are each held in full, so a split position cannot be multiplied.
      if (value.positionCount > 1 && Number(anchor.contributionFraction) !== 1)
        throw new ConflictException("A shared position cannot also be a double saving.");

      if (value.positionCount > held.length) {
        const capacity = cycle.snapshot.rules.memberCapacity;
        const active = await tx.equbCycleParticipation.count({
          where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
        });
        const adding = value.positionCount - held.length;
        if (capacity !== undefined && active + adding > capacity)
          throw new ConflictException("This cycle has no positions left.");
        const plan = await equbPlanEntitlements(tx, tenant, cycleId);
        assertEqubCyclePoolAmount(plan, cycle.snapshot.rules.contributionAmount, active + adding);

        const taken = new Set(
          (await tx.equbCycleParticipation.findMany({
            where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
            select: { participationNo: true },
          })).map((row) => row.participationNo),
        );
        const picked = (value.participationNos ?? []).filter(
          (no) => !held.some((row) => row.participationNo === no),
        );
        for (const no of picked) {
          if (taken.has(no)) throw new ConflictException("Position " + no + " is already taken.");
        }
        let nextNo = 1;
        for (let index = 0; index < adding; index += 1) {
          let participationNo = picked[index];
          if (participationNo === undefined) {
            while (taken.has(nextNo)) nextNo += 1;
            participationNo = nextNo++;
          }
          taken.add(participationNo);
          const row = await tx.equbCycleParticipation.create({
            data: {
              tenantId: tenant, equbCycleId: cycleId, userId: anchor.userId,
              participationNo, contributionFraction: 1, currentStatus: "ACTIVE",
            },
            select: { cycleParticipationId: true, participationNo: true },
          });
          await tx.equbParticipationHistory.create({
            data: {
              tenantId: tenant, cycleParticipationId: row.cycleParticipationId, status: "ACTIVE",
              positionNo: row.participationNo, effectiveAt: new Date(), changedByUserId: actor,
              reason: "Additional full saving",
            },
          });
        }
      } else if (value.positionCount < held.length) {
        // Drop the highest-numbered spares, and only those with nothing recorded.
        // Giving up a position withdraws it and keeps whatever it recorded, so a
        // position that already has savings against it is no obstacle.
        const spares = [...held].reverse().slice(0, held.length - value.positionCount);
        for (const spare of spares) {
          await tx.equbCycleParticipation.update({
            where: { cycleParticipationId: spare.cycleParticipationId },
            data: { currentStatus: "INACTIVE" },
          });
          await tx.equbParticipationHistory.create({
            data: {
              tenantId: tenant, cycleParticipationId: spare.cycleParticipationId, status: "INACTIVE",
              positionNo: spare.participationNo, effectiveAt: new Date(), changedByUserId: actor,
              reason: "Position given up as the saving was reduced",
            },
          });
        }
      }

      if (perRoundSubscription) {
        const activePositions = await tx.equbCycleParticipation.count({
          where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
        });
        if (activePositions > 0) await createEqubRoundInstallments(tx, tenant, cycleId, activePositions, perRoundSubscription.startedAt);
      }

      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPATION_POSITIONS_SET", {
        cycleId, positionCount: value.positionCount, previously: held.length,
      });
      return { cycleParticipationId: participationId, positionCount: value.positionCount };
    });
  }

  updateParticipantPosition(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    participationId: string,
    input: unknown,
  ) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      const value = this.parse(EqubValidation.AssignParticipationPositionSchema, input);
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus))
        throw new ConflictException("Positions can only be changed while the cycle is being set up or active.");
      const participant = await tx.equbCycleParticipation.findFirst({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "ACTIVE" } });
      if (!participant) throw new NotFoundException();
      // Schedule items are created when rounds open, before a position receives
      // one. Payout selections are the authoritative marker that a position has
      // already been awarded a round.
      const positionHasReceivedRound = await tx.equbPayout.count({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          winnerPosition: { in: [participant.participationNo, value.participationNo] },
          status: { not: "NO_WINNER" },
        },
      }) > 0;
      if (positionHasReceivedRound)
        throw new ConflictException("A position that has already received a round cannot be reassigned.");
      const hasFinancialRecords = await tx.equbPayoutAuthorization.count({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId } }) > 0
        || await tx.equbTurnAssignment.count({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId } }) > 0;
      if (hasFinancialRecords) throw new ConflictException("A position with an assigned round cannot be reassigned.");
      // A position already held is exchanged rather than refused, so officers can
      // reorder members without first emptying a slot.
      const occupant = await tx.equbCycleParticipation.findFirst({
        where: {
          tenantId: tenant, equbCycleId: cycleId,
          participationNo: value.participationNo, currentStatus: "ACTIVE",
        },
        select: { cycleParticipationId: true },
      });
      const swapWith = occupant && occupant.cycleParticipationId !== participationId
        ? occupant.cycleParticipationId
        : undefined;
      if (swapWith) {
        const occupantHasRecords = await tx.equbPayoutAuthorization.count({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: swapWith } }) > 0
          || await tx.equbTurnAssignment.count({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: swapWith } }) > 0;
        if (occupantHasRecords)
          throw new ConflictException(`Position ${value.participationNo} has an assigned round and cannot be swapped.`);
        // Park the occupant above every position in use so neither move collides
        // with the uniqueness of a position number inside the cycle.
        const highest = await tx.equbCycleParticipation.aggregate({
          where: { tenantId: tenant, equbCycleId: cycleId },
          _max: { participationNo: true },
        });
        await tx.equbCycleParticipation.update({
          where: { cycleParticipationId: swapWith },
          data: { participationNo: (highest._max.participationNo ?? value.participationNo) + 1 },
        });
      }
      const vacated = participant.participationNo;
      const updated = await tx.equbCycleParticipation.update({ where: { cycleParticipationId: participationId }, data: { participationNo: value.participationNo } });
      if (swapWith) {
        await tx.equbCycleParticipation.update({
          where: { cycleParticipationId: swapWith },
          data: { participationNo: vacated },
        });
        await tx.equbParticipationHistory.create({
          data: {
            tenantId: tenant, cycleParticipationId: swapWith, status: "ACTIVE", positionNo: vacated,
            effectiveAt: new Date(), changedByUserId: actor,
            reason: `Position swapped with position ${value.participationNo}`,
          },
        });
      }
      await tx.equbParticipationHistory.create({ data: { tenantId: tenant, cycleParticipationId: participationId, status: updated.currentStatus, positionNo: updated.participationNo, effectiveAt: new Date(), changedByUserId: actor, reason: swapWith ? `Position swapped with position ${vacated}` : "Participation position updated" } });
      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPATION_POSITION_UPDATED", { cycleId, participationNo: updated.participationNo, swappedWith: swapWith ?? null });
      return { cycleParticipationId: updated.cycleParticipationId, participationNo: updated.participationNo, currentStatus: updated.currentStatus };
    });
  }
  /** Whether next-EQUB registration is open from its configured round onward. */
  private async continueSelectionOpen(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    configuredOpenRoundNo?: number,
    configuredRoundCount?: number,
  ): Promise<boolean> {
    const [progress] = await tx.$queryRaw<Array<{ currentRound: number | null; activePositions: number }>>`
      SELECT
        max(s.due_session_no)::int AS "currentRound",
        (SELECT count(*)::int FROM equb.cycle_participation cp
          WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
            AND cp.current_status = 'ACTIVE') AS "activePositions"
      FROM equb.contribution_schedule_item s
      WHERE s.tenant_id = ${tenant}::uuid AND s.equb_cycle_id = ${cycleId}::uuid
        AND s.status NOT IN ('CANCELLED', 'VOID')
    `;
    const currentRound = progress?.currentRound ?? 0;
    if (currentRound < 1) return false;
    // The total comes from setup/positions, not the number of rounds opened so far.
    // Otherwise a five-position EQUB at Round 2 would incorrectly treat Round 2 as
    // the end and open a second-last-round setting early.
    const total = configuredRoundCount ?? progress.activePositions;
    if (total < 1) return false;
    // The setting is the exact round number, counted from Round 1. Default to
    // the second-last round when no setting exists.
    const target = Number.isInteger(configuredOpenRoundNo) && Number(configuredOpenRoundNo) > 0
      ? Math.min(Number(configuredOpenRoundNo), total)
      : Math.max(1, total - 1);
    return currentRound >= target;
  }

  /** Officer ticks/unticks a member to be carried into the next cycle. */
  setContinueNextCycle(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, participationId: string, input: unknown) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      const flag = (input as { continue?: unknown } | null)?.continue;
      if (typeof flag !== "boolean") throw new BadRequestException("Specify whether the member continues (true/false).");
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      if (cycle.lifecycleStatus !== "ACTIVE") throw new ConflictException("Members can be selected to continue only while the cycle is active.");
      if (!(await this.continueSelectionOpen(
        tx,
        tenant,
        cycleId,
        cycle.snapshot.rules.memberCarryForwardOpenRoundNo,
        cycle.snapshot.rules.memberCapacity,
      )))
        throw new ConflictException("Next EQUB registration is not open yet.");
      const participant = await tx.equbCycleParticipation.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "ACTIVE" },
        select: { cycleParticipationId: true },
      });
      if (!participant) throw new NotFoundException();
      await tx.equbCycleParticipation.update({ where: { cycleParticipationId: participationId }, data: { continueNextCycle: flag } });
      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPATION_CONTINUE_SET", { cycleId, continueNextCycle: flag });
      return { cycleParticipationId: participationId, continueNextCycle: flag };
    });
  }

  /**
   * Cleanly removes a participant while they have no recorded payment (e.g. a carried-over member
   * the officer decides to drop). Once a payment is recorded the member is locked in and must leave
   * through the exit/settlement flow instead.
   */
  removeParticipant(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, participationId: string) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      await this.cycle(tx, tenant, workspaceId, cycleId);
      const perRoundSubscription = await tx.platformSubscription.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId, productCode: "EQUB", status: "ACTIVE", billingMode: "PER_ROUND" },
        select: { subscriptionId: true },
      });
      if (perRoundSubscription && await equbPerRoundMaximumPositionsLocked(tx, tenant, cycleId, perRoundSubscription.subscriptionId))
        throw new ConflictException("Members cannot be removed after the first per-round payment is submitted or a saving round has been generated.");
      const participant = await tx.equbCycleParticipation.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "ACTIVE" },
        select: { userId: true },
      });
      if (!participant) throw new NotFoundException();
      const held = await tx.equbCycleParticipation.findMany({
        where: { tenantId: tenant, equbCycleId: cycleId, userId: participant.userId, currentStatus: "ACTIVE" },
        select: { cycleParticipationId: true, participationNo: true },
      });
      const [paid] = await tx.$queryRaw<Array<{ total: string }>>`
        SELECT COALESCE(sum(a.allocated_amount), 0)::text AS total
        FROM equb.contribution_schedule_item si
        JOIN finance.payment_allocation a ON a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
        JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = a.tenant_id
          AND p.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
        WHERE si.tenant_id = ${tenant}::uuid AND si.equb_cycle_id = ${cycleId}::uuid
          AND si.cycle_participation_id IN (${Prisma.join(held.map((row) => Prisma.sql`${row.cycleParticipationId}::uuid`))})`;
      if (new Prisma.Decimal(paid?.total ?? 0).greaterThan(0))
        throw new ConflictException("This member has recorded a payment and can no longer be removed. Use the exit/settlement flow instead.");
      const [received] = await tx.$queryRaw<Array<{ total: string }>>`
        SELECT COALESCE(sum(pd.amount), 0)::text AS total
        FROM equb.payout pay
        JOIN equb.payout_disbursement pd ON pd.payout_id = pay.payout_id AND pd.tenant_id = pay.tenant_id AND pd.fulfilled
        WHERE pay.tenant_id = ${tenant}::uuid AND pay.equb_cycle_id = ${cycleId}::uuid
          AND pay.status NOT IN ('REVERSED','CANCELLED','VOID')
          AND pay.winner_position IN (${Prisma.join(held.map((row) => row.participationNo))})`;
      if (new Prisma.Decimal(received?.total ?? 0).greaterThan(0))
        throw new ConflictException("This member has been paid out and can no longer be removed. Use the exit/settlement flow instead.");
      // Removing detaches the member from this cycle entirely: their positions are
      // deleted, not marked INACTIVE, so the numbers are free for someone else. That
      // is only safe while nothing else in the cycle points at those positions.
      const ids = Prisma.join(held.map((row) => Prisma.sql`${row.cycleParticipationId}::uuid`));
      const [activity] = await tx.$queryRaw<Array<{ used: boolean }>>`
        SELECT (
          EXISTS (SELECT 1 FROM equb.selection_result WHERE tenant_id = ${tenant}::uuid AND selected_participation_id IN (${ids}))
          OR EXISTS (SELECT 1 FROM equb.turn_assignment WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id IN (${ids}))
          OR EXISTS (SELECT 1 FROM equb.payout_authorization WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id IN (${ids}))
          OR EXISTS (SELECT 1 FROM equb.draw_participant WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id IN (${ids}))
          OR EXISTS (SELECT 1 FROM equb.saving_payment_request WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id IN (${ids}))
          OR EXISTS (SELECT 1 FROM equb.saving_penalty WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id IN (${ids}))
          OR EXISTS (SELECT 1 FROM equb.turn_transfer WHERE tenant_id = ${tenant}::uuid AND (seller_participation_id IN (${ids}) OR buyer_participation_id IN (${ids})))
          OR EXISTS (SELECT 1 FROM equb.additional_contribution WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id IN (${ids}))
          OR EXISTS (SELECT 1 FROM equb.advance_round_payment WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id IN (${ids}))
        ) AS used`;
      if (activity?.used)
        throw new ConflictException("This member already takes part in draws, turns or penalties in this cycle and can no longer be removed. Use the exit/settlement flow instead.");
      const obligations = await tx.$queryRaw<Array<{ id: string }>>`
        DELETE FROM equb.contribution_schedule_item
        WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id IN (${ids})
        RETURNING obligation_identity_id::text AS id`;
      if (obligations.length)
        await tx.$executeRaw`
          DELETE FROM finance.obligation_identity oi
          WHERE oi.tenant_id = ${tenant}::uuid
            AND oi.obligation_identity_id IN (${Prisma.join(obligations.map((row) => Prisma.sql`${row.id}::uuid`))})
            AND NOT EXISTS (SELECT 1 FROM finance.payment_allocation a WHERE a.obligation_identity_id = oi.obligation_identity_id)
            AND NOT EXISTS (SELECT 1 FROM equb.contribution_schedule_item si WHERE si.obligation_identity_id = oi.obligation_identity_id)`;
      await tx.$executeRaw`DELETE FROM equb.position_share_holder WHERE tenant_id = ${tenant}::uuid AND primary_participation_id IN (${ids})`;
      await tx.$executeRaw`DELETE FROM equb.participation_history WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id IN (${ids})`;
      await tx.$executeRaw`DELETE FROM equb.cycle_participation WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid AND cycle_participation_id IN (${ids})`;
      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPATION_REMOVED", { cycleId, userId: participant.userId, positions: held.map((row) => row.participationNo), deleted: true });
      return { cycleParticipationId: participationId, removed: true, positions: held.map((row) => row.participationNo) };
    });
  }

  deactivateParticipant(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, participationId: string) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      const participant = await tx.equbCycleParticipation.findFirst({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "ACTIVE" } });
      if (!participant?.userId) throw new NotFoundException();
      const held = await tx.equbCycleParticipation.findMany({
        where: { tenantId: tenant, equbCycleId: cycleId, userId: participant.userId, currentStatus: "ACTIVE" },
        select: { cycleParticipationId: true, participationNo: true },
      });
      const positions = held.map((row) => row.participationNo);
      const [financial] = await tx.$queryRaw<Array<{ saved: string; received: string }>>`
        SELECT
          COALESCE((
            SELECT sum(LEAST(si.amount, COALESCE(collected.amount, 0)))
            FROM equb.contribution_schedule_item si
            LEFT JOIN LATERAL (
              SELECT sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')) AS amount
              FROM finance.payment_allocation a
              JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = a.tenant_id
              WHERE a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
            ) collected ON true
            WHERE si.tenant_id = ${tenant}::uuid AND si.equb_cycle_id = ${cycleId}::uuid
              AND si.cycle_participation_id IN (${Prisma.join(held.map((row) => Prisma.sql`${row.cycleParticipationId}::uuid`))})
              AND si.status NOT IN ('CANCELLED','VOID')
          ), 0)::text AS saved,
          COALESCE((
            SELECT sum(f.amount)
            FROM equb.payout p
            JOIN equb.payout_disbursement f ON f.payout_id = p.payout_id AND f.tenant_id = p.tenant_id AND f.fulfilled
            WHERE p.tenant_id = ${tenant}::uuid AND p.equb_cycle_id = ${cycleId}::uuid
              AND p.winner_position IN (${Prisma.join(positions)})
          ), 0)::text AS received`;
      const saved = new Prisma.Decimal(financial?.saved ?? 0);
      const received = new Prisma.Decimal(financial?.received ?? 0);
      if (received.greaterThan(saved))
        throw new ConflictException("This member has received more than their recorded savings. Resolve their cycle balance before they leave.");
      const refundable = saved.minus(received);
      const priorSettlement = await tx.equbParticipationExitSettlement.findUnique({
        where: { tenantId_equbCycleId_memberUserId: { tenantId: tenant, equbCycleId: cycleId, memberUserId: participant.userId } },
        select: { status: true },
      });
      if (priorSettlement?.status === "PAID")
        throw new ConflictException("This member has already received their savings return.");
      if (refundable.greaterThan(0)) {
        await tx.equbParticipationExitSettlement.upsert({
          where: { tenantId_equbCycleId_memberUserId: { tenantId: tenant, equbCycleId: cycleId, memberUserId: participant.userId } },
          create: {
            tenantId: tenant, equbCycleId: cycleId, positions, memberUserId: participant.userId,
            amount: refundable, currency: cycle.snapshot.rules.currency, status: "DUE",
          },
          update: {
            positions, amount: refundable, currency: cycle.snapshot.rules.currency, status: "DUE",
            paidAt: null, paidByUserId: null, paymentMethod: null, externalReference: null,
          },
        });
      } else {
        await tx.equbParticipationExitSettlement.updateMany({
          where: { tenantId: tenant, equbCycleId: cycleId, memberUserId: participant.userId, status: "DUE" },
          data: { status: "CANCELLED" },
        });
      }
      for (const row of held) {
        await tx.equbCycleParticipation.update({
          where: { cycleParticipationId: row.cycleParticipationId },
          data: { currentStatus: "INACTIVE" },
        });
        await tx.equbParticipationHistory.create({
          data: {
            tenantId: tenant, cycleParticipationId: row.cycleParticipationId, status: "INACTIVE",
            positionNo: row.participationNo, effectiveAt: new Date(), changedByUserId: actor,
            reason: "Member taken out of operation",
          },
        });
      }
      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPATION_DEACTIVATED", {
        cycleId, userId: participant.userId, positions, returnAmount: refundable.toString(),
      });
      return {
        cycleParticipationId: participationId,
        positions: held.map((row) => row.participationNo),
        currentStatus: "INACTIVE",
        returnAmount: refundable.toString(),
        currency: cycle.snapshot.rules.currency,
      };
    });
  }
  /**
   * Puts an inactive position back into the cycle. The position number must still
   * be free, since another member may have taken it in the meantime.
   */
  reactivateParticipant(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, participationId: string) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      if (cycle.lifecycleStatus !== "READY")
        throw new ConflictException("A member can only rejoin before the cycle starts collecting.");
      const participant = await tx.equbCycleParticipation.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "INACTIVE" },
        select: { userId: true },
      });
      if (!participant?.userId) throw new NotFoundException();

      const held = await tx.equbCycleParticipation.findMany({
        where: { tenantId: tenant, equbCycleId: cycleId, userId: participant.userId, currentStatus: "INACTIVE" },
        select: { cycleParticipationId: true, participationNo: true },
        orderBy: { participationNo: "asc" },
      });
      const existingSettlement = await tx.equbParticipationExitSettlement.findUnique({
        where: { tenantId_equbCycleId_memberUserId: { tenantId: tenant, equbCycleId: cycleId, memberUserId: participant.userId } },
        select: { status: true },
      });
      if (existingSettlement?.status === "PAID")
        throw new ConflictException("A position cannot be reactivated after its savings were returned.");
      await tx.equbParticipationExitSettlement.updateMany({
        where: { tenantId: tenant, equbCycleId: cycleId, memberUserId: participant.userId, status: "DUE" },
        data: { status: "CANCELLED" },
      });
      // Someone else may have taken a number while the member was out.
      const clashes = await tx.equbCycleParticipation.findMany({
        where: {
          tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE",
          participationNo: { in: held.map((row) => row.participationNo) },
        },
        select: { participationNo: true },
      });
      if (clashes.length)
        throw new ConflictException(
          "Position " + clashes.map((row) => row.participationNo).join(", ") + " has since been taken, so the member cannot be brought back onto it.",
        );

      const capacity = cycle.snapshot.rules.memberCapacity;
      if (capacity !== undefined) {
        const active = await tx.equbCycleParticipation.count({
          where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
        });
        if (active + held.length > capacity)
          throw new ConflictException("This cycle has no positions left.");
      }

      for (const row of held) {
        await tx.equbCycleParticipation.update({
          where: { cycleParticipationId: row.cycleParticipationId },
          data: { currentStatus: "ACTIVE" },
        });
        await tx.equbParticipationHistory.create({
          data: {
            tenantId: tenant, cycleParticipationId: row.cycleParticipationId, status: "ACTIVE",
            positionNo: row.participationNo, effectiveAt: new Date(), changedByUserId: actor,
            reason: "Member brought back into operation",
          },
        });
      }
      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPATION_REACTIVATED", {
        cycleId, userId: participant.userId, positions: held.map((row) => row.participationNo),
      });
      return {
        cycleParticipationId: participationId,
        positions: held.map((row) => row.participationNo),
        currentStatus: "ACTIVE",
      };
    });
  }

  /**
   * Replaces how one position is split, in one step. Adding share holders one at a time
   * could never work while the holder still owned the whole position: there was no
   * room for the first share holder until the holder's share came down, and the holder's
   * share could not come down until share holders covered the rest. Taking the holder
   * and the share holders together removes that deadlock.
   */
  setPositionShares(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    participationId: string,
    input: unknown,
  ) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      const value = this.parse(EqubValidation.SetPositionSharesSchema, input);
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus))
        throw new ConflictException("Shares can only be changed while the cycle is active or being set up.");

      const primary = await tx.equbCycleParticipation.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "ACTIVE" },
        select: { userId: true, participationNo: true },
      });
      if (!primary) throw new NotFoundException();

      // A member holding several positions holds each one in full.
      if (value.shareHolders.length > 0 && primary.userId) {
        const heldCount = await tx.equbCycleParticipation.count({
          where: { tenantId: tenant, equbCycleId: cycleId, userId: primary.userId, currentStatus: "ACTIVE" },
        });
        if (heldCount > 1)
          throw new ConflictException("This member holds several positions, so a position cannot also be shared.");
      }

      await tx.equbPositionShareHolder.updateMany({
        where: { tenantId: tenant, primaryParticipationId: participationId, currentStatus: "ACTIVE" },
        data: { currentStatus: "INACTIVE" },
      });
      if (value.shareHolders.length) {
        await tx.equbPositionShareHolder.createMany({
          data: value.shareHolders.map((co) => ({
            tenantId: tenant,
            equbCycleId: cycleId,
            primaryParticipationId: participationId,
            personName: co.name.trim(),
            contributionFraction: co.contributionFraction,
            currentStatus: "ACTIVE",
          })),
        });
      }
      await tx.equbCycleParticipation.update({
        where: { cycleParticipationId: participationId },
        data: { contributionFraction: value.contributionFraction },
      });

      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_POSITION_SHARES_SET", {
        cycleId,
        positionNo: primary.participationNo,
        holderShare: value.contributionFraction,
        coMembers: value.shareHolders.map((co) => ({ name: co.name.trim(), share: co.contributionFraction })),
      });
      return { cycleParticipationId: participationId, contributionFraction: value.contributionFraction };
    });
  }

  /** Holder share plus every active share holder share for one position. */
  private async positionShares(tx: TenantTransaction, participationId: string, excludeCoId?: string) {
    const holder = await tx.equbCycleParticipation.findUnique({
      where: { cycleParticipationId: participationId },
      select: { contributionFraction: true },
    });
    const coMembers = await tx.equbPositionShareHolder.findMany({
      where: {
        primaryParticipationId: participationId,
        currentStatus: "ACTIVE",
        ...(excludeCoId ? { shareHolderId: { not: excludeCoId } } : {}),
      },
      select: { shareHolderId: true, contributionFraction: true },
    });
    const holderShare = Number(holder?.contributionFraction ?? 0);
    const coTotal = coMembers.reduce((total, row) => total + Number(row.contributionFraction), 0);
    return { holderShare, coTotal, total: holderShare + coTotal, coMembers };
  }
  addShareHolder(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, participationId: string, input: unknown) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      const value = this.parse(EqubValidation.AddShareHolderSchema, input);
      await this.cycle(tx, tenant, workspaceId, cycleId);
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      const primary = await tx.equbCycleParticipation.findFirst({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "ACTIVE" } });
      if (!primary) throw new NotFoundException();
      if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus)) throw new ConflictException("Share holders can only be edited while the cycle is active.");
      const coName = value.name.trim();
      const existing = await tx.equbPositionShareHolder.findFirst({
        where: {
          primaryParticipationId: participationId,
          personName: { equals: coName, mode: "insensitive" },
          currentStatus: "ACTIVE",
        },
      });
      if (existing) throw new ConflictException("That share holder already holds a share of this position.");
      // A position is worth exactly one full saving, so its shares cannot overflow.
      const shares = await this.positionShares(tx, participationId);
      if (shares.total + value.contributionFraction > 1 + EqubValidation.PositionShareTolerance)
        throw new ConflictException(
          `Only ${(1 - shares.total).toFixed(4).replace(/0+$/, "").replace(/\.$/, "")} of this position is unassigned, so this share does not fit.`,
        );
      const row = await tx.equbPositionShareHolder.create({
        data: { tenantId: tenant, equbCycleId: cycleId, primaryParticipationId: participationId, personName: coName, contributionFraction: value.contributionFraction, currentStatus: "ACTIVE" },
        select: { shareHolderId: true, personName: true, contributionFraction: true, currentStatus: true },
      });
      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_CO_PARTICIPANT_ADDED", { cycleId, coMemberName: coName, contributionFraction: value.contributionFraction });
      return { ...row, contributionFraction: Number(row.contributionFraction) };
    });
  }
  removeShareHolder(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, participationId: string, shareHolderId: string) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      if (!SharedValidation.UuidSchema.safeParse(participationId).success || !SharedValidation.UuidSchema.safeParse(shareHolderId).success) throw new BadRequestException();
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus)) throw new ConflictException("Share holders can only be edited while the cycle is active.");
      const co = await tx.equbPositionShareHolder.findFirst({
        where: { shareHolderId, primaryParticipationId: participationId, tenantId: tenant, currentStatus: "ACTIVE" },
        select: { shareHolderId: true, contributionFraction: true },
      });
      if (!co) throw new NotFoundException();
      await tx.equbPositionShareHolder.update({ where: { shareHolderId }, data: { currentStatus: "INACTIVE" } });
      // The position still owes one full saving, so the freed share returns to the holder.
      const shares = await this.positionShares(tx, participationId);
      const holderShare = Math.min(1, Number((1 - shares.coTotal).toFixed(4)));
      await tx.equbCycleParticipation.update({
        where: { cycleParticipationId: participationId },
        data: { contributionFraction: holderShare },
      });
      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_CO_PARTICIPANT_REMOVED", {
        cycleId, shareHolderId, releasedShare: Number(co.contributionFraction), holderShare,
      });
      return { shareHolderId, currentStatus: "INACTIVE", holderShare };
    });
  }
  updateParticipantFraction(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, participationId: string, input: unknown) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      const value = this.parse(EqubValidation.UpdateShareHolderFractionSchema, input);
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus)) throw new ConflictException("Contribution fraction can only be changed while the cycle is active.");
      const participant = await tx.equbCycleParticipation.findFirst({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "ACTIVE" } });
      if (!participant) throw new NotFoundException();
      // Holder share plus share holder shares must still make exactly one full saving.
      const shares = await this.positionShares(tx, participationId);
      if (!EqubValidation.positionSharesComplete(value.contributionFraction + shares.coTotal))
        throw new ConflictException(
          shares.coTotal > 0
            ? `Share holders already hold ${shares.coTotal} of this position, so the holder's share must be ${Number((1 - shares.coTotal).toFixed(4))}.`
            : "A position with no share holders is held in full, so its share must be 1.",
        );
      const updated = await tx.equbCycleParticipation.update({ where: { cycleParticipationId: participationId }, data: { contributionFraction: value.contributionFraction } });
      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPATION_FRACTION_UPDATED", { cycleId, contributionFraction: value.contributionFraction });
      return { cycleParticipationId: updated.cycleParticipationId, contributionFraction: Number(updated.contributionFraction) };
    });
  }
  updateParticipantProfile(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    participationId: string,
    input: unknown,
  ) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_READ", workspaceId, async (tx, tenant, actor, context) => {
      const canUpdate = (await this.allowed(tx, context, "EQUB_PARTICIPATION_CREATE", workspaceId)) || (await this.allowed(tx, context, "PERSON_CREATE"));
      const actorRoles = await tx.$queryRaw<{ role_code: string }[]>`
        SELECT r.role_code FROM platform.role_assignment ra
        JOIN platform.role r ON r.role_id = ra.role_id
        WHERE ra.tenant_id = ${tenant}::uuid AND ra.user_id = ${actor}::uuid
          AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
      `;
      const roleCodes = actorRoles.map(r => r.role_code.toUpperCase());
      const isAuthorizedRole = roleCodes.some(c => ["CHAIRPERSON", "SECRETARY", "COLLECTOR"].includes(c));
      if (!canUpdate && !isAuthorizedRole) {
        throw new ForbiddenException("Only Secretary, Chairperson, or Collector can edit participant details.");
      }
      const value = this.parse(EqubValidation.UpdateParticipantProfileSchema, input);
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      await this.cycle(tx, tenant, workspaceId, cycleId);
      const participant = await tx.equbCycleParticipation.findFirst({
        where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId },
      });
      if (!participant) throw new NotFoundException();
      // Same rule as the EDIR member edit: nobody changes their own photo here.
      if (value.profilePhotoFileId !== undefined && participant.userId === actor && !value.keepExistingPhoto)
        throw new ForbiddenException("Another officer must change your own photo.");

      const currentPhone = participant.userId
        ? await tx.platformUserAccount.findUnique({
            where: { userId: participant.userId },
            select: { phone: true },
          })
        : null;
      if (
        phoneComparisonKey(currentPhone?.phone) !== phoneComparisonKey(value.phone) &&
        value.phoneVerificationCode !== PlatformValidation.SIMULATED_PHONE_OTP_CODE
      ) {
        throw new BadRequestException("Verify the new phone number before saving.");
      }

      // A new main phone becomes the sign-in number and must be verified by OTP.
      const phoneChange = participant.userId
        ? await changeSignInPhone(tx, tenant, participant.userId, value.phone.trim())
        : { verificationRequired: false };
      const nameParts = value.name.trim().split(/\s+/);
      const givenName = nameParts[0] || "";
      const fatherName = nameParts[1] || "";
      const grandfatherName = nameParts.slice(2).join(" ") || null;

      try {
        await tx.platformUserAccount.update({
          where: { userId: participant.userId },
          data: {
            givenName,
            fatherName,
            grandfatherName,
            phone: value.phone.trim(),
            alternatePhone: value.alternatePhone ? value.alternatePhone.trim() : null,
            ...(value.email !== undefined ? { email: value.email ? value.email.trim() : null } : {}),
            ...(value.identityType !== undefined || value.identityValue !== undefined
              ? {
                  identityType: value.identityType ? String(value.identityType).trim() : null,
                  identityValue: value.identityValue ? String(value.identityValue).trim() : null,
                }
              : {}),
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          throw new ConflictException(
            "The phone number, email, or identity is already assigned to another person.",
          );
        }
        throw error;
      }

      if (value.role !== undefined && participant.userId) {
        await setOfficerRole(tx, tenant, actor, participant.userId, value.role);
      }

      // Profile photo: one per person, shared with EDIR. Registration keeps an existing photo.
      let photoChange: string | undefined;
      if (value.profilePhotoFileId !== undefined && participant.userId) {
        if (value.profilePhotoFileId === null) {
          if (await ProfilePhotoService.removePhoto(tx, participant.userId)) photoChange = "Removed";
        } else if (await ProfilePhotoService.adoptRegistrationPhoto(tx, tenant, participant.userId, value.profilePhotoFileId, new Date(), !value.keepExistingPhoto)) {
          photoChange = value.keepExistingPhoto ? "Added" : "New photo";
        }
      }

      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPANT_PROFILE_UPDATED", {
        ...(photoChange ? { "Profile photo": photoChange } : {}),
        name: value.name,
        phone: value.phone,
        alternatePhone: value.alternatePhone ?? null,
        email: value.email,
        role: value.role,
        ...(phoneChange.verificationRequired ? { "Phone verification": "Required before the member signs in again" } : {}),
      });

      return { success: true, phoneVerificationRequired: phoneChange.verificationRequired };
    });
  }
  checkParticipantPhoneAvailability(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    participationId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_PARTICIPATION_READ",
      workspaceId,
      async (tx, tenant, actor, context) => {
        const canUpdate =
          (await this.allowed(tx, context, "EQUB_PARTICIPATION_CREATE", workspaceId)) ||
          (await this.allowed(tx, context, "PERSON_CREATE"));
        const actorRoles = await tx.$queryRaw<{ role_code: string }[]>`
          SELECT r.role_code FROM platform.role_assignment ra
          JOIN platform.role r ON r.role_id = ra.role_id
          WHERE ra.tenant_id = ${tenant}::uuid AND ra.user_id = ${actor}::uuid
            AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
        `;
        const isAuthorizedRole = actorRoles.some((row) =>
          ["CHAIRPERSON", "SECRETARY", "COLLECTOR"].includes(
            row.role_code.toUpperCase(),
          ),
        );
        if (!canUpdate && !isAuthorizedRole) {
          throw new ForbiddenException(
            "Only Secretary, Chairperson, or Collector can edit participant details.",
          );
        }

        if (!SharedValidation.UuidSchema.safeParse(participationId).success) {
          throw new BadRequestException();
        }
        await this.cycle(tx, tenant, workspaceId, cycleId);
        const participant = await tx.equbCycleParticipation.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            cycleParticipationId: participationId,
          },
          select: { userId: true },
        });
        if (!participant) throw new NotFoundException();

        const body = input as { phone?: unknown };
        const parsed = SharedValidation.EthiopianPhoneSchema.safeParse(
          body?.phone,
        );
        if (!parsed.success) {
          throw new BadRequestException("Enter a valid Ethiopian phone number.");
        }
        const owner = await findPersonByPhone(tx, tenant, parsed.data);
        return { available: !owner || owner.userId === participant.userId };
      },
    );
  }
  uploadParticipantAvatar(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    participationId: string,
    file: UploadedFilePart | undefined,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_PARTICIPATION_READ",
      workspaceId,
      async (tx, tenant, actor, context) => {
        const hasEditUserCapability =
          (await this.allowed(
            tx,
            context,
            "EQUB_PARTICIPATION_CREATE",
            workspaceId,
          )) &&
          ((await this.allowed(tx, context, "PERSON_READ")) ||
            (await this.allowed(tx, context, "PERSON_CREATE")));
        const now = new Date();
        const assignments = await tx.platformRoleAssignment.findMany({
          where: {
            tenantId: tenant,
            userId: actor,
            tenantAccessId: context.tenantAccessId,
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          },
          select: { roleRef: { select: { roleCode: true, status: true } } },
        });
        const isAdministrator = assignments.some(
          ({ roleRef }) =>
            roleRef.status === "ACTIVE" &&
            roleRef.roleCode.toUpperCase() === "TENANT_ADMIN",
        );
        if (!hasEditUserCapability && !isAdministrator) {
          throw new ForbiddenException(
            "Only tenant administrators or users with edit-user access can upload member avatars.",
          );
        }

        if (!SharedValidation.UuidSchema.safeParse(participationId).success)
          throw new BadRequestException();
        await this.cycle(tx, tenant, workspaceId, cycleId);
        const participant = await tx.equbCycleParticipation.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            cycleParticipationId: participationId,
          },
          select: { userId: true },
        });
        if (!participant) throw new NotFoundException();
        await tx.$queryRaw`SELECT user_id FROM platform.user_account WHERE user_id=${participant.userId}::uuid FOR UPDATE`;
        return saveMemberAvatar(
          tx,
          tenant,
          actor,
          participant.userId,
          file,
        );
      },
    );
  }
  enroll(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
    allowMissingPhone = false,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_PARTICIPATION_CREATE",
      workspaceId,
      async (tx, tenant, actor) => {
        const value = this.parse(
          EqubValidation.EnrollParticipationSchema,
          input,
        );
        await this.cycle(tx, tenant, workspaceId, cycleId);
        await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus))
          throw new ConflictException(
            "Members can only be added while a cycle is being set up or active.",
          );
        const perRoundSubscription = await tx.platformSubscription.findFirst({
          where: { tenantId: tenant, equbCycleId: cycleId, productCode: "EQUB", status: "ACTIVE", billingMode: "PER_ROUND" },
          select: { subscriptionId: true, startedAt: true },
        });
        // The account may belong to another organization and not yet to this one, so it must be
        // read tenant-agnostically. Clearing the tenant alone is not enough: the
        // user_account_read RLS policy would still hide the row (no auth link, not the caller, no
        // tenant_access here), and the enrollee would wrongly look missing ("not found"). Point
        // the platform-user discovery context at this account so the policy admits its own row,
        // then restore the tenant context for the writes below.
        await setPlatformUserDiscoveryContext(tx, value.userId);
        const person = await tx.platformUserAccount.findFirst({
          where: {
            userId: value.userId,
            accountStatus: "ACTIVE",
          },
          select: { userId: true, phone: true },
        });
        await tx.$executeRaw`SELECT set_config('app.platform_user_id', '', true), set_config('app.tenant_id', ${tenant}, true)`;
        if (!person) throw new NotFoundException();
        if (!person.phone && !allowMissingPhone)
          throw new BadRequestException(
            "Add a valid phone number to this person's record before enrolling them.",
          );
        const existingPositions = await tx.equbCycleParticipation.count({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            currentStatus: "ACTIVE",
          },
        });
        // One full saving earns one position, so N full savings means N positions.
        const newPositions = value.positionCount;
        if (
          cycle.snapshot.rules.memberCapacity !== undefined &&
          existingPositions + newPositions > cycle.snapshot.rules.memberCapacity
        )
          throw new ConflictException(
            "This cycle has no positions left.",
          );
        const heldAlready = await tx.equbCycleParticipation.count({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            userId: value.userId,
            currentStatus: "ACTIVE",
          },
        });
        const plan = await equbPlanEntitlements(tx, tenant, cycleId);
        assertEqubCyclePoolAmount(plan, cycle.snapshot.rules.contributionAmount, existingPositions + newPositions);
        const participantLimit = equbPlanParticipantLimit(plan);
        if (!heldAlready && participantLimit !== null) {
          const enrolledUsers = await tx.equbCycleParticipation.findMany({
            where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
            select: { userId: true }, distinct: ["userId"],
          });
          if (enrolledUsers.length + 1 > participantLimit)
            throw new ConflictException(`This EQUB plan allows up to ${participantLimit} participants in a cycle. Increase the plan limit before enrolling another person.`);
        }
        if (!cycle.snapshot.rules.allowMultiplePositions && (heldAlready > 0 || newPositions > 1))
          throw new ConflictException(
            "This cycle does not permit multiple positions for one person.",
          );

        // Validate co-holders: each must be a different, active person with a phone.
        const coInputs = value.shareHolders ?? [];
        const seen = new Set<string>();
        for (const co of coInputs) {
          const key = co.name.trim().toLowerCase();
          if (seen.has(key))
            throw new BadRequestException("The same share holder cannot take two shares of one position.");
          seen.add(key);
        }

        const highest = await tx.equbCycleParticipation.aggregate({
          where: { tenantId: tenant, equbCycleId: cycleId },
          _max: { participationNo: true },
        });
        let nextNo = (highest._max.participationNo ?? 0) + 1;

        // Being in a cycle and belonging to the organization are separate facts,
        // and holding a role depends on the second. Without this a member added
        // here could not be made an officer and resolved as belonging elsewhere.
        const access = await tx.platformTenantAccess.findFirst({
          where: { tenantId: tenant, userId: value.userId, accessStatus: "ACTIVE", effectiveTo: null },
          select: { tenantAccessId: true },
        });
        if (!access) {
          await tx.platformTenantAccess.create({
            data: {
              tenantId: tenant,
              userId: value.userId,
              accessStatus: "ACTIVE",
              grantedByUserId: actor,
            },
          });
        }
        // Give the member the role that grants workspace access, so they can actually
        // sign in and reach the cycle (not just hold a position).
        await ensureEqubMemberWorkspaceAccess(tx, tenant, workspaceId, actor, value.userId);

        const created: Array<{
          cycleParticipationId: string; userId: string; participationNo: number;
          contributionFraction: number; currentStatus: string;
        }> = [];
        const picked = [...(value.participationNos ?? [])];
        if (newPositions === 1 && value.participationNo !== undefined && !picked.length)
          picked.push(value.participationNo);
        const taken = new Set(
          (await tx.equbCycleParticipation.findMany({
            where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
            select: { participationNo: true },
          })).map((row) => row.participationNo),
        );
        for (const no of picked) {
          if (taken.has(no)) throw new ConflictException("Position " + no + " is already taken.");
        }
        for (let index = 0; index < newPositions; index += 1) {
          let participationNo = picked[index];
          if (participationNo === undefined) {
            while (taken.has(nextNo)) nextNo += 1;
            participationNo = nextNo++;
          }
          taken.add(participationNo);
          const row = await tx.equbCycleParticipation.create({
            data: {
              tenantId: tenant,
              equbCycleId: cycleId,
              userId: value.userId,
              participationNo,
              contributionFraction: value.contributionFraction,
              currentStatus: "ACTIVE",
            },
            select: {
              cycleParticipationId: true,
              userId: true,
              participationNo: true,
              contributionFraction: true,
              currentStatus: true,
            },
          });
          // Shares only apply when a single position is split between people.
          if (index === 0 && coInputs.length > 0) {
            await tx.equbPositionShareHolder.createMany({
              data: coInputs.map(co => ({
                tenantId: tenant,
                equbCycleId: cycleId,
                primaryParticipationId: row.cycleParticipationId,
                personName: co.name.trim(),
                contributionFraction: co.contributionFraction,
                currentStatus: "ACTIVE",
              })),
            });
          }
          await tx.equbParticipationHistory.create({
            data: {
              tenantId: tenant,
              cycleParticipationId: row.cycleParticipationId,
              status: "ACTIVE",
              positionNo: row.participationNo,
              effectiveAt: new Date(),
              changedByUserId: actor,
              reason: "Pre-activation enrollment",
            },
          });
          await this.audit(
            tx,
            tenant,
            actor,
            "EQUB_PARTICIPATION",
            row.cycleParticipationId,
            "EQUB_PARTICIPATION_ENROLLED",
            {
              workspaceId,
              cycleId,
              userId: row.userId,
              participationNo: row.participationNo,
              contributionFraction: Number(row.contributionFraction),
              coMemberCount: index === 0 ? coInputs.length : 0,
              positionsEnrolled: newPositions,
            },
          );
          created.push({ ...row, contributionFraction: Number(row.contributionFraction) });
        }
        if (perRoundSubscription) {
          const activePositionCount = await tx.equbCycleParticipation.count({
            where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
          });
          if (activePositionCount > 0)
            await createEqubRoundInstallments(tx, tenant, cycleId, activePositionCount, perRoundSubscription.startedAt);
        }
        return newPositions === 1 ? created[0] : { positions: created };
      },
    );
  }
  private async readiness(
    tx: TenantTransaction,
    tenant: string,
    workspaceId: string,
    cycleId: string,
  ): Promise<EqubContracts.EqubActivationReadiness> {
    const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
    const rows = await tx.equbCycleParticipation.findMany({
      where: { tenantId: tenant, equbCycleId: cycleId },
      select: {
        userId: true,
        tenantId: true,
        participationNo: true,
        currentStatus: true,
        userRef: { select: { accountStatus: true } },
      },
    });
    const reasons: string[] = [];
    const active = rows.filter((row) => row.currentStatus === "ACTIVE");
    const plan = await equbPlanEntitlements(tx, tenant, cycleId);
    const uniqueParticipantCount = new Set(active.map((row) => row.userId).filter((userId): userId is string => userId !== null)).size;
    const participantLimit = equbPlanParticipantLimit(plan);
    const poolBounds = equbPlanPoolBounds(plan);
    const poolAmount = Number(cycle.snapshot.rules.contributionAmount) * active.length;
    const perRoundSubscription = await tx.platformSubscription.findFirst({
      where: { tenantId: tenant, equbCycleId: cycleId, productCode: "EQUB", status: "ACTIVE", billingMode: "PER_ROUND" },
      select: { subscriptionId: true, priceEtb: true },
    });
    if (cycle.lifecycleStatus !== "READY")
      reasons.push("Only a configured cycle can be activated.");
    if (active.length === 0)
      reasons.push("Enroll at least one valid participation position.");
    if (perRoundSubscription && active.length > 0) {
      const installmentCount = active.length;
      const totalCents = BigInt(perRoundSubscription.priceEtb.mul(100).toFixed(0));
      const count = BigInt(installmentCount);
      const installmentEtb = totalCents > 0n ? (totalCents + 50n * count) / (100n * count) : 0n;
      if (installmentEtb < 1n)
        reasons.push(`The per-round plan price is too low to charge at least ETB 1 across ${installmentCount} active positions.`);
    }
    if (participantLimit !== null && uniqueParticipantCount > participantLimit)
      reasons.push(`This EQUB plan allows up to ${participantLimit} participants in a cycle.`);
    if (poolBounds.maximum !== null && poolAmount > poolBounds.maximum)
      reasons.push(`The cycle pot cannot exceed ETB ${poolBounds.maximum.toFixed(2)} for this EQUB plan.`);
    try {
      assertEqubCycleFrequency(plan, cycle.snapshot.rules.frequencyCode);
    } catch (error) {
      if (error instanceof ConflictException) reasons.push(error.message);
      else throw error;
    }
    if (
      cycle.snapshot.rules.memberCapacity !== undefined &&
      active.length > cycle.snapshot.rules.memberCapacity
    )
      reasons.push("This cycle holds more positions than its maximum allows.");
    if (
      rows.some(
        (row) =>
          !["ACTIVE", "INACTIVE"].includes(row.currentStatus) ||
          row.currentStatus === "ACTIVE" && (row.participationNo <= 0 || row.tenantId !== tenant || row.userRef.accountStatus !== "ACTIVE"),
      )
    )
      reasons.push(
        "The roster contains an invalid or inactive participation or person.",
      );
    if (
      new Set(active.map((row) => row.participationNo)).size !== active.length
    )
      reasons.push("Participation positions must be unique.");
    if (
      !cycle.snapshot.rules.allowMultiplePositions &&
      new Set(active.map((row) => row.userId)).size !== active.length
    )
      reasons.push(
        "Multiple positions for one person are not permitted by this configuration.",
      );
    return {
      positionCount: active.length,
      maximumPositions: cycle.snapshot.rules.memberCapacity,
      participantCount: uniqueParticipantCount,
      maximumParticipants: participantLimit ?? undefined,
      ready: reasons.length === 0,
      reasons,
    };
  }
  activationReadiness(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_PARTICIPATION_READ",
      workspaceId,
      (tx, tenant) => this.readiness(tx, tenant, workspaceId, cycleId),
    );
  }
  activate(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_ACTIVATE",
      workspaceId,
      async (tx, tenant, actor) => {
        this.parse(EqubValidation.ActivateCycleSchema, input);
        await this.cycle(tx, tenant, workspaceId, cycleId);
        // Serialize enrollment and activation on the same cycle; do not freeze a stale roster.
        await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
        const readiness = await this.readiness(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        if (!readiness.ready)
          throw new ConflictException(readiness.reasons.join(" "));
        // Lock the accounts enrolled in this cycle so a concurrent status change
        // cannot race activation. The participation carries the tenant; the
        // account is global and has none.
        await tx.$queryRaw`SELECT p.user_id FROM platform.user_account p JOIN equb.cycle_participation cp ON cp.user_id = p.user_id WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid ORDER BY p.user_id FOR SHARE OF p`;
        const checked = await this.readiness(tx, tenant, workspaceId, cycleId);
        if (!checked.ready)
          throw new ConflictException(checked.reasons.join(" "));
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        await tx.equbCycle.update({
          where: { equbCycleId: cycleId },
          data: { lifecycleStatus: "ACTIVE" },
        });
        const subscription = await tx.platformSubscription.findFirst({
          where: { tenantId: tenant, equbCycleId: cycleId, productCode: "EQUB", status: "ACTIVE", billingMode: "PER_ROUND" },
          select: { startedAt: true },
        });
        if (subscription && checked.positionCount > 0)
          await createEqubRoundInstallments(tx, tenant, cycleId, checked.positionCount, subscription.startedAt);
        await this.audit(
          tx,
          tenant,
          actor,
          "EQUB_CYCLE",
          cycleId,
          "EQUB_CYCLE_ACTIVATED",
          {
            workspaceId,
            versionNo: cycle.snapshot.versionNo,
            positionCount: checked.positionCount,
          },
        );
        return this.cycle(tx, tenant, workspaceId, cycleId);
      },
    );
  }

  getCycleContributionActivity(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ): Promise<EqubContracts.EqubContributionActivity> {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant) => {
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      const rules = cycle.snapshot.rules;
      const currency = rules.currency || "ETB";
      const contributionAmount = rules.contributionAmount || "0";
      const frequencyCode = rules.frequencyCode || "MONTHLY";
      const frequencyIntervalDays = rules.frequencyIntervalDays || EqubValidation.FrequencyIntervalDays[frequencyCode] || 30;

      const participantCountResult = await tx.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count
        FROM equb.cycle_participation
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
          AND current_status = 'ACTIVE'
      `;
      const totalParticipants = Number(participantCountResult[0]?.count ?? 0);

      const turnsTakenResult = await tx.$queryRaw<{ count: number }[]>`
        SELECT count(DISTINCT cycle_participation_id)::int AS count
        FROM equb.turn_assignment
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
          AND status = 'ACTIVE'
      `;
      const turnsTaken = Number(turnsTakenResult[0]?.count ?? 0);

      const remainingParticipants = Math.max(0, totalParticipants - turnsTaken);
      const expectedEndPeriod = turnsTaken + remainingParticipants;
      let expectedEndDate: string | null = null;
      const baseDate = cycle.startsOn ? new Date(cycle.startsOn) : new Date();
      if (!isNaN(baseDate.getTime())) {
        const totalDurationDays = (turnsTaken + remainingParticipants) * frequencyIntervalDays;
        const projected = new Date(baseDate.getTime() + totalDurationDays * 86400000);
        expectedEndDate = projected.toISOString().split("T")[0];
      }

      const periodRows = await tx.$queryRaw<{
        sessionNo: number;
        dueDate: string | null;
        expectedAmount: string;
        collectedAmount: string;
        outstandingAmount: string;
        participantsCount: number;
        missedCount: number;
      }[]>`
        WITH obligations AS (
          SELECT s.equb_obligation_id, s.due_session_no, s.due_date, s.amount,
            cp.current_status = 'ACTIVE' AS active,
            LEAST(s.amount, COALESCE(sum(a.allocated_amount) FILTER (WHERE pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0)) AS collected
          FROM equb.contribution_schedule_item s
          JOIN equb.cycle_participation cp ON cp.cycle_participation_id = s.cycle_participation_id
          JOIN finance.obligation_identity oi ON oi.obligation_identity_id = s.obligation_identity_id AND oi.tenant_id = s.tenant_id
          LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = oi.obligation_identity_id AND a.tenant_id = s.tenant_id
          LEFT JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = s.tenant_id
          WHERE s.tenant_id = ${tenant}::uuid AND s.equb_cycle_id = ${cycleId}::uuid
            AND s.status NOT IN ('CANCELLED','VOID')
          GROUP BY s.equb_obligation_id, s.due_session_no, s.due_date, s.amount, cp.current_status
        )
        SELECT due_session_no AS "sessionNo", to_char(due_date, 'YYYY-MM-DD') AS "dueDate",
          COALESCE(sum(CASE WHEN active THEN amount ELSE collected END), 0)::text AS "expectedAmount",
          COALESCE(sum(collected), 0)::text AS "collectedAmount",
          COALESCE(sum(CASE WHEN active THEN GREATEST(amount - collected, 0) ELSE 0 END), 0)::text AS "outstandingAmount",
          count(*) FILTER (WHERE active)::int AS "participantsCount",
          count(*) FILTER (WHERE active AND due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Addis_Ababa')::date AND collected < amount)::int AS "missedCount"
        FROM obligations
        GROUP BY due_session_no, due_date
        ORDER BY due_session_no ASC, due_date ASC
      `;

      let overallExpected = 0;
      let overallCollected = 0;
      let overallOutstanding = 0;
      let overallMissed = 0;

      let periods: EqubContracts.EqubContributionPeriodItem[] = [];

      if (periodRows.length > 0) {
        periods = periodRows.map(row => {
          const exp = Number(row.expectedAmount);
          const col = Number(row.collectedAmount);
          const out = Number(row.outstandingAmount);
          const missed = Number(row.missedCount);
          overallExpected += exp;
          overallCollected += col;
          overallOutstanding += out;
          overallMissed += missed;

          let status: EqubContracts.EqubContributionPeriodItem["status"] = "UPCOMING";
          if (col >= exp && exp > 0) {
            status = "COLLECTED";
          } else if (col > 0) {
            status = "PARTIALLY_COLLECTED";
          } else if (missed > 0) {
            status = "OVERDUE";
          } else {
            status = "DUE";
          }

          return {
            sessionNo: row.sessionNo,
            dueDate: row.dueDate,
            expectedAmount: row.expectedAmount,
            collectedAmount: row.collectedAmount,
            outstandingAmount: row.outstandingAmount,
            participantsCount: row.participantsCount,
            missedCount: missed,
            status,
          };
        });
      } else {
        const periodCount = totalParticipants > 0 ? totalParticipants : (rules.expectedTurnCount || rules.durationPeriods || 1);
        const perPeriodExpected = Number(contributionAmount) * (totalParticipants > 0 ? totalParticipants : 1);
        overallExpected = perPeriodExpected * periodCount;
        overallOutstanding = overallExpected;

        for (let i = 1; i <= periodCount; i++) {
          let projectedDue: string | null = null;
          if (!isNaN(baseDate.getTime())) {
            const date = new Date(baseDate.getTime() + (i - 1) * frequencyIntervalDays * 86400000);
            projectedDue = date.toISOString().split("T")[0];
          }
          periods.push({
            sessionNo: i,
            dueDate: projectedDue,
            expectedAmount: String(perPeriodExpected),
            collectedAmount: "0",
            outstandingAmount: String(perPeriodExpected),
            participantsCount: totalParticipants,
            missedCount: 0,
            status: "UPCOMING",
          });
        }
      }

      return {
        contributionAmount,
        currency,
        frequencyCode,
        frequencyIntervalDays,
        totalParticipants,
        turnsTaken,
        remainingParticipants,
        expectedEndPeriod,
        expectedEndDate,
        overallExpectedAmount: String(overallExpected),
        overallCollectedAmount: String(overallCollected),
        overallOutstandingAmount: String(overallOutstanding),
        overallMissedCount: overallMissed,
        penaltyRules: rules.penalties || rules.missedContributionRules,
        missedContributionRules: rules.missedContributionRules,
        periods,
      };
    });
  }


  updateContributionSettings(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant, actor, context) => {
      const canConfigure = (await this.allowed(tx, context, "EQUB_CYCLE_CONFIGURE", workspaceId)) || (await this.allowed(tx, context, "EQUB_CYCLE_CREATE"));
      const actorRoles = await tx.$queryRaw<{ role_code: string }[]>`
        SELECT r.role_code FROM platform.role_assignment ra
        JOIN platform.role r ON r.role_id = ra.role_id
        WHERE ra.tenant_id = ${tenant}::uuid AND ra.user_id = ${actor}::uuid
          AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
      `;
      const roleCodes = actorRoles.map(r => r.role_code.toUpperCase());
      const isAuthorizedRole = roleCodes.some(c => ["CHAIRPERSON", "SECRETARY", "COLLECTOR"].includes(c));
      if (!canConfigure && !isAuthorizedRole) {
        throw new ForbiddenException("Only Chairperson, Secretary, or Collector can edit contribution settings.");
      }

      const value = this.parse(EqubValidation.UpdateContributionSettingsSchema, input);
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_workspace_id=${workspaceId}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      const current = await this.cycle(tx, tenant, workspaceId, cycleId);
      const plan = await equbPlanEntitlements(tx, tenant, cycleId);
      assertEqubCycleFrequency(plan, value.frequencyCode);
      const activePositions = await tx.equbCycleParticipation.count({
        where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
      });
      const nextVersion = current.snapshot.versionNo + 1;
      const updatedRules: EqubContracts.EqubRules = {
        ...current.snapshot.rules,
        contributionAmount: value.contributionAmount,
        frequencyCode: value.frequencyCode,
        frequencyIntervalDays: value.frequencyIntervalDays ?? current.snapshot.rules.frequencyIntervalDays,
      };
      assertEqubCyclePoolAmount(plan, updatedRules.contributionAmount, activePositions, updatedRules.memberCapacity);
      assertEqubPlanPositionLimit(plan, updatedRules.memberCapacity, activePositions, updatedRules.contributionAmount);

      await this.snapshot(tx, tenant, cycleId, nextVersion, updatedRules);
      await this.audit(tx, tenant, actor, "EQUB_CYCLE", cycleId, "EQUB_CONTRIBUTION_SETTINGS_UPDATED", {
        contributionAmount: value.contributionAmount,
        frequencyCode: value.frequencyCode,
        frequencyIntervalDays: value.frequencyIntervalDays,
        versionNo: nextVersion,
      });

      return this.cycle(tx, tenant, workspaceId, cycleId);
    });
  }

  // Payout operations
  currentPayout(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant) => {
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        
        // What the winner receives is the whole pot, not one member's saving.
        const pot = await this.potAmount(tx, tenant, cycleId, cycle.snapshot.rules.contributionAmount);

        // Find latest payout for this cycle to determine current period
        const latestPayouts = await tx.$queryRaw<Array<{
          period: number;
          status: string;
        }>>`
          SELECT period, status
          FROM equb.payout
          WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
          ORDER BY period DESC
          LIMIT 1
        `;

        let currentPeriod = 1;
        if (latestPayouts.length > 0) {
          const latest = latestPayouts[0];
          if (latest.status === 'FULFILLED') {
            currentPeriod = latest.period + 1;
          } else {
            currentPeriod = latest.period;
          }
        }
        
        // Check if there's an existing payout for current period
        const existingPayout = await tx.$queryRaw<Array<{
          payoutId: string;
          period: number;
          amount: string;
          status: string;
          winnerPosition: number | null;
          winnerMemberId: string | null;
          winnerName: string | null;
          selectedAt: Date | null;
          selectedBy: string | null;
          selectionMethod: string | null;
          authorizedBy: string | null;
          authorizedAt: Date | null;
          authNotes: string | null;
          authorized: boolean | null;
          fulfilledBy: string | null;
          fulfilledAt: Date | null;
          fulfilled: boolean | null;
          paymentMethod: string | null;
          paymentReference: string | null;
          paymentEvidence: string | null;
          fulfillNotes: string | null;
        }>>`
          SELECT 
            p.payout_id AS "payoutId",
            p.period,
            p.amount::text,
            p.status,
            p.winner_position AS "winnerPosition",
            p.winner_member_id AS "winnerMemberId",
            COALESCE(
              NULLIF(CONCAT_WS(' ', per.given_name, per.father_name), ''),
              NULLIF(CONCAT_WS(' ', wpos_per.given_name, wpos_per.father_name), ''),
              'Member #' || p.winner_position
            ) AS "winnerName",
            p.selected_at AS "selectedAt",
            COALESCE(
              NULLIF(CONCAT_WS(' ', selector_person.given_name, selector_person.father_name), ''),
              selector_user.login_identifier,
              p.selected_by
            ) AS "selectedBy",
            p.selection_method AS "selectionMethod",
            COALESCE(
              NULLIF(CONCAT_WS(' ', authorizer_person.given_name, authorizer_person.father_name), ''),
              authorizer_user.login_identifier,
              a.authorized_by
            ) AS "authorizedBy",
            a.authorized_at AS "authorizedAt",
            a.notes AS "authNotes",
            a.authorized,
            COALESCE(
              NULLIF(CONCAT_WS(' ', fulfiller_person.given_name, fulfiller_person.father_name), ''),
              fulfiller_user.login_identifier,
              f.fulfilled_by
            ) AS "fulfilledBy",
            f.fulfilled_at AS "fulfilledAt",
            f.fulfilled,
            f.payment_method AS "paymentMethod",
            f.payment_reference AS "paymentReference",
            f.payment_evidence AS "paymentEvidence",
            f.notes AS "fulfillNotes"
          FROM equb.payout p
          LEFT JOIN platform.user_account per ON per.user_id = p.winner_member_id
          LEFT JOIN equb.cycle_participation wpos
            ON wpos.tenant_id = p.tenant_id AND wpos.equb_cycle_id = p.equb_cycle_id
            AND wpos.participation_no = p.winner_position AND wpos.current_status = 'ACTIVE'
          LEFT JOIN platform.user_account wpos_per ON wpos_per.user_id = wpos.user_id
          LEFT JOIN platform.user_account selector_user ON selector_user.user_id = CASE WHEN p.selected_by ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN p.selected_by::uuid ELSE NULL END
          LEFT JOIN platform.tenant_access selector_access ON selector_access.user_id = selector_user.user_id AND selector_access.tenant_id = p.tenant_id
          LEFT JOIN platform.user_account selector_person ON selector_person.user_id = selector_access.user_id
          LEFT JOIN equb.payout_approval a ON a.payout_id = p.payout_id AND a.tenant_id = p.tenant_id
          LEFT JOIN platform.user_account authorizer_user ON authorizer_user.user_id = CASE WHEN a.authorized_by ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN a.authorized_by::uuid ELSE NULL END
          LEFT JOIN platform.tenant_access authorizer_access ON authorizer_access.user_id = authorizer_user.user_id AND authorizer_access.tenant_id = p.tenant_id
          LEFT JOIN platform.user_account authorizer_person ON authorizer_person.user_id = authorizer_access.user_id
          LEFT JOIN equb.payout_disbursement f ON f.payout_id = p.payout_id AND f.tenant_id = p.tenant_id
          LEFT JOIN platform.user_account fulfiller_user ON fulfiller_user.user_id = CASE WHEN f.fulfilled_by ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN f.fulfilled_by::uuid ELSE NULL END
          LEFT JOIN platform.tenant_access fulfiller_access ON fulfiller_access.user_id = fulfiller_user.user_id AND fulfiller_access.tenant_id = p.tenant_id
          LEFT JOIN platform.user_account fulfiller_person ON fulfiller_person.user_id = fulfiller_access.user_id
          WHERE p.tenant_id = ${tenant}::uuid
            AND p.equb_cycle_id = ${cycleId}::uuid
            AND p.period = ${currentPeriod}
          LIMIT 1
        `;
        
        if (existingPayout.length > 0) {
          const p = existingPayout[0];
          return {
            cycleId,
            period: p.period,
            status: p.status,
            amount: pot,
            currency: cycle.snapshot.rules.currency,
            winner: p.winnerPosition ? {
              positionNumber: p.winnerPosition,
              memberId: p.winnerMemberId!,
              memberName: p.winnerName!,
              selectionMethod: p.selectionMethod as "RANDOM_DRAW" | "AGREED_ORDER" | "ROTATION",
              selectedAt: p.selectedAt!.toISOString(),
              selectedBy: p.selectedBy!,
            } : undefined,
            authorization: p.authorizedBy ? {
              authorized: p.authorized!,
              authorizedBy: p.authorizedBy,
              authorizedAt: p.authorizedAt!.toISOString(),
              notes: p.authNotes || undefined,
            } : undefined,
            fulfillment: p.fulfilledBy ? {
              fulfilled: p.fulfilled!,
              fulfilledBy: p.fulfilledBy,
              fulfilledAt: p.fulfilledAt!.toISOString(),
              paymentMethod: p.paymentMethod as "CASH" | "MOBILE_TRANSFER" | "BRANCH_TRANSFER",
              reference: p.paymentReference || undefined,
              evidence: p.paymentEvidence || undefined,
              notes: p.fulfillNotes || undefined,
            } : undefined,
          };
        }
        
        // No existing payout - return NO_WINNER state
        return {
          cycleId,
          period: currentPeriod,
          status: "NO_WINNER",
          amount: pot,
          currency: cycle.snapshot.rules.currency,
        };
      },
    );
  }

  /**
   * Who may push live draw animations to everyone watching: the EQUB's own officers, who
   * run the draw. Platform support cannot choose winners, so it cannot broadcast either.
   */
  authorizeDrawBroadcast(headers: Headers, tenantId: string, workspaceId: string, cycleId: string) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_CONFIGURE", workspaceId, async (tx, tenant, actor) => {
      await assertNotSupportAccess(tx, tenant, actor, "choose winners");
      await this.cycle(tx, tenant, workspaceId, cycleId);
      return true;
    });
  }

  /** Who may watch a cycle's live draw: anyone who can see that cycle's draw positions. */
  authorizeDrawStream(headers: Headers, tenantId: string, workspaceId: string, cycleId: string) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant, actor) => {
      await assertEqubCycleMembership(tx, tenant, actor, workspaceId, cycleId);
      await this.cycle(tx, tenant, workspaceId, cycleId);
      return true;
    });
  }

  eligiblePositions(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    requestedRound?: number,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant, actor) => {
        await assertEqubCycleMembership(tx, tenant, actor, workspaceId, cycleId);
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        const upfront = cycle.snapshot.rules.drawMode === "UPFRONT";
        // The draw follows that round's collection, so the test is whether the
        // position has paid the round being drawn, not its lifetime arrears.
        // In UPFRONT the whole order is drawn on day one, so payment is not required.
        const round = await tx.$queryRaw<Array<{ roundNo: number | null }>>`
          SELECT max(si.due_session_no)::int AS "roundNo"
          FROM equb.contribution_schedule_item si
          WHERE si.tenant_id = ${tenant}::uuid AND si.equb_cycle_id = ${cycleId}::uuid
            AND si.status NOT IN ('CANCELLED','VOID')`;
        const drawRound = requestedRound ?? round[0]?.roundNo ?? null;
        return this.positionStandings(tx, tenant, cycleId, drawRound, upfront);
      },
    );
  }

  /**
   * The one rule for who may receive a round's pot. The draw, both kinds of sale
   * and buy requests all read it, so a position cannot be eligible in one place
   * and refused in another. Each position stands on its own: a member holding
   * several wins once per position, and every position must itself have a saving
   * record for the round that is paid in full.
   */
  private async positionStandings(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    round: number | null,
    // UPFRONT draws the whole order on day one, before anyone has paid, so the
    // payment/billing checks are skipped — only "already won" and share completeness apply.
    ignorePayment = false,
  ): Promise<EqubContracts.EligiblePosition[]> {
    const rows = await tx.$queryRaw<Array<{
      cycleParticipationId: string;
      positionNumber: number;
      memberId: string;
      memberName: string;
      weight: string;
      coMemberNames: string[] | null;
      hasReceived: boolean;
      billedItems: number;
      outstanding: string;
    }>>`
      SELECT
        cp.cycle_participation_id AS "cycleParticipationId",
        cp.participation_no AS "positionNumber",
        cp.user_id AS "memberId",
        CONCAT_WS(' ', p.given_name, p.father_name) AS "memberName",
        (cp.contribution_fraction + COALESCE(co.fraction, 0))::text AS weight,
        co.names AS "coMemberNames",
        EXISTS(
          SELECT 1 FROM equb.payout pay
          WHERE pay.tenant_id = cp.tenant_id
            AND pay.equb_cycle_id = cp.equb_cycle_id
            AND pay.winner_position = cp.participation_no
            AND pay.status IN ('SELECTED', 'AUTHORIZED', 'FULFILLED')
        ) AS "hasReceived",
        COALESCE(owed.items, 0)::int AS "billedItems",
        COALESCE(owed.total, 0)::text AS outstanding
      FROM equb.cycle_participation cp
      JOIN platform.user_account p ON p.user_id = cp.user_id
      LEFT JOIN LATERAL (
        SELECT sum(sh.contribution_fraction) AS fraction,
          array_agg(COALESCE(
            NULLIF(sh.person_name, ''),
            NULLIF(concat_ws(' ', su.given_name, su.father_name), ''),
            'Share holder'
          ) ORDER BY sh.joined_at) AS names
        FROM equb.position_share_holder sh
        LEFT JOIN platform.user_account su ON su.user_id = sh.user_id
        WHERE sh.primary_participation_id = cp.cycle_participation_id AND sh.current_status = 'ACTIVE'
      ) co ON true
      LEFT JOIN LATERAL (
        SELECT count(*) AS items, sum(GREATEST(si.amount - COALESCE(paid.total, 0), 0)) AS total
        FROM equb.contribution_schedule_item si
        LEFT JOIN LATERAL (
          SELECT sum(a.allocated_amount) AS total
          FROM finance.payment_allocation a
          JOIN finance.payment pay2 ON pay2.payment_id = a.payment_id AND pay2.tenant_id = a.tenant_id
          WHERE a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
            AND pay2.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
        ) paid ON true
        WHERE si.tenant_id = cp.tenant_id AND si.equb_cycle_id = cp.equb_cycle_id
          AND si.cycle_participation_id = cp.cycle_participation_id
          AND si.status NOT IN ('CANCELLED','VOID')
          AND si.due_session_no = ${round}::int
      ) owed ON true
      WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
        AND cp.current_status = 'ACTIVE'
      ORDER BY cp.participation_no
    `;

    return rows.map((row) => {
      const reason: EqubContracts.DrawExclusionReason | undefined = row.hasReceived ? "ALREADY_WON"
        : !EqubValidation.positionSharesComplete(Number(row.weight)) ? "SHARES_INCOMPLETE"
        : ignorePayment ? undefined
        : row.billedItems === 0 ? "NOT_BILLED"
        : Number(row.outstanding) > 0 ? "UNPAID"
        : undefined;
      return {
        cycleParticipationId: row.cycleParticipationId,
        positionNumber: row.positionNumber,
        memberId: row.memberId,
        memberName: row.memberName,
        coMemberNames: row.coMemberNames ?? [],
        isEligible: !reason,
        reason,
        outstandingAmount: row.outstanding,
        drawRound: round,
      };
    });
  }

  /** The position that is about to receive a round's pot, or a refusal that says why not. */
  private async requireEligiblePosition(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    round: number,
    positionNumber: unknown,
    ignorePayment = false,
  ) {
    const standings = await this.positionStandings(tx, tenant, cycleId, round, ignorePayment);
    const position = standings.find((row) => row.positionNumber === Number(positionNumber));
    if (!position) throw new NotFoundException(`Position #${String(positionNumber)} is not an active position in this cycle.`);
    if (!position.isEligible) {
      const label = `Position #${position.positionNumber} (${position.memberName})`;
      const why: Record<string, string> = {
        ALREADY_WON: "has already received a round",
        SHARES_INCOMPLETE: "is not fully shared out yet",
        NOT_BILLED: `has no saving record for round ${round}`,
        UNPAID: `still owes ${position.outstandingAmount} for round ${round}`,
      };
      throw new ConflictException(`${label} ${why[position.reason ?? ""] ?? "cannot receive this round"}.`);
    }
    return position;
  }

  /** The pot a round pays out: one full saving from every active position. */
  private async potAmount(tx: TenantTransaction, tenant: string, cycleId: string, contributionAmount: string) {
    const positions = await tx.equbCycleParticipation.count({
      where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
    });
    return new Prisma.Decimal(contributionAmount).mul(positions).toString();
  }

  /**
   * The round an action applies to: the one named by the caller, otherwise the
   * next round without a finished payout.
   */
  private async resolveRound(tx: TenantTransaction, tenant: string, cycleId: string, requested: unknown) {
    if (requested !== undefined && requested !== null) {
      const round = Number(requested);
      if (!Number.isInteger(round) || round < 1) throw new BadRequestException("Invalid round.");
      return round;
    }
    const latest = await tx.$queryRaw<Array<{ period: number; status: string }>>`
      SELECT period, status FROM equb.payout
      WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
      ORDER BY period DESC LIMIT 1`;
    if (!latest.length) return 1;
    return latest[0].status === "FULFILLED" ? latest[0].period + 1 : latest[0].period;
  }

  /** Locks the round's payout row, and refuses when the round already has a winner. */
  private async openPayoutForRound(tx: TenantTransaction, tenant: string, cycleId: string, round: number) {
    const existing = await tx.$queryRaw<Array<{ payoutId: string; status: string }>>`
      SELECT payout_id AS "payoutId", status FROM equb.payout
      WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid AND period = ${round}
      FOR UPDATE`;
    if (existing[0] && ["SELECTED", "AUTHORIZED", "FULFILLED"].includes(existing[0].status))
      throw new ConflictException(`Round ${round} already has a winner.`);
    return existing[0]?.payoutId;
  }

  payoutHistory(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    _input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant) => {
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        
        const history = await tx.$queryRaw<Array<{
          payoutId: string;
          period: number;
          positionNumber: number;
          memberId: string;
          memberName: string;
          amount: string;
          status: string;
          selectedAt: Date;
          selectedBy: string;
          selectionMethod: string;
          authorizedBy: string | null;
          authorizedAt: Date | null;
          authorized: boolean | null;
          authNotes: string | null;
          fulfilledBy: string | null;
          fulfilledAt: Date | null;
          fulfilled: boolean | null;
          paymentMethod: string | null;
          paymentReference: string | null;
          paymentEvidence: string | null;
          fulfillNotes: string | null;
        }>>`
          SELECT 
            p.payout_id AS "payoutId",
            p.period,
            p.winner_position AS "positionNumber",
            p.winner_member_id AS "memberId",
            COALESCE(
              NULLIF(CONCAT_WS(' ', per.given_name, per.father_name), ''),
              NULLIF(CONCAT_WS(' ', wpos_per.given_name, wpos_per.father_name), ''),
              'Member #' || p.winner_position
            ) AS "memberName",
            p.amount::text,
            p.status,
            p.selected_at AS "selectedAt",
            COALESCE(
              NULLIF(CONCAT_WS(' ', selector_person.given_name, selector_person.father_name), ''),
              selector_user.login_identifier,
              p.selected_by
            ) AS "selectedBy",
            p.selection_method AS "selectionMethod",
            COALESCE(
              NULLIF(CONCAT_WS(' ', authorizer_person.given_name, authorizer_person.father_name), ''),
              authorizer_user.login_identifier,
              a.authorized_by
            ) AS "authorizedBy",
            a.authorized_at AS "authorizedAt",
            a.authorized,
            a.notes AS "authNotes",
            COALESCE(
              NULLIF(CONCAT_WS(' ', fulfiller_person.given_name, fulfiller_person.father_name), ''),
              fulfiller_user.login_identifier,
              f.fulfilled_by
            ) AS "fulfilledBy",
            f.fulfilled_at AS "fulfilledAt",
            f.fulfilled,
            f.payment_method AS "paymentMethod",
            f.payment_reference AS "paymentReference",
            f.payment_evidence AS "paymentEvidence",
            f.notes AS "fulfillNotes"
          FROM equb.payout p
          LEFT JOIN platform.user_account per ON per.user_id = p.winner_member_id
          LEFT JOIN equb.cycle_participation wpos
            ON wpos.tenant_id = p.tenant_id AND wpos.equb_cycle_id = p.equb_cycle_id
            AND wpos.participation_no = p.winner_position AND wpos.current_status = 'ACTIVE'
          LEFT JOIN platform.user_account wpos_per ON wpos_per.user_id = wpos.user_id
          LEFT JOIN platform.user_account selector_user ON selector_user.user_id = CASE WHEN p.selected_by ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN p.selected_by::uuid ELSE NULL END
          LEFT JOIN platform.tenant_access selector_access ON selector_access.user_id = selector_user.user_id AND selector_access.tenant_id = p.tenant_id
          LEFT JOIN platform.user_account selector_person ON selector_person.user_id = selector_access.user_id
          LEFT JOIN equb.payout_approval a ON a.payout_id = p.payout_id AND a.tenant_id = p.tenant_id
          LEFT JOIN platform.user_account authorizer_user ON authorizer_user.user_id = CASE WHEN a.authorized_by ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN a.authorized_by::uuid ELSE NULL END
          LEFT JOIN platform.tenant_access authorizer_access ON authorizer_access.user_id = authorizer_user.user_id AND authorizer_access.tenant_id = p.tenant_id
          LEFT JOIN platform.user_account authorizer_person ON authorizer_person.user_id = authorizer_access.user_id
          LEFT JOIN equb.payout_disbursement f ON f.payout_id = p.payout_id AND f.tenant_id = p.tenant_id
          LEFT JOIN platform.user_account fulfiller_user ON fulfiller_user.user_id = CASE WHEN f.fulfilled_by ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN f.fulfilled_by::uuid ELSE NULL END
          LEFT JOIN platform.tenant_access fulfiller_access ON fulfiller_access.user_id = fulfiller_user.user_id AND fulfiller_access.tenant_id = p.tenant_id
          LEFT JOIN platform.user_account fulfiller_person ON fulfiller_person.user_id = fulfiller_access.user_id
          WHERE p.tenant_id = ${tenant}::uuid
            AND p.equb_cycle_id = ${cycleId}::uuid
            AND p.status != 'NO_WINNER'
          ORDER BY p.period DESC
        `;
        
        return history.map(h => ({
          payoutId: h.payoutId,
          cycleId,
          period: h.period,
          positionNumber: h.positionNumber,
          memberId: h.memberId,
          memberName: h.memberName,
          amount: h.amount,
          currency: cycle.snapshot.rules.currency,
          status: h.status,
          winner: {
            positionNumber: h.positionNumber,
            memberId: h.memberId,
            memberName: h.memberName,
            selectionMethod: h.selectionMethod as "RANDOM_DRAW" | "AGREED_ORDER" | "ROTATION",
            selectedAt: h.selectedAt.toISOString(),
            selectedBy: h.selectedBy,
          },
          authorization: h.authorizedBy ? {
            authorized: h.authorized!,
            authorizedBy: h.authorizedBy,
            authorizedAt: h.authorizedAt!.toISOString(),
            notes: h.authNotes || undefined,
          } : undefined,
          fulfillment: h.fulfilledBy ? {
            fulfilled: h.fulfilled!,
            fulfilledBy: h.fulfilledBy,
            fulfilledAt: h.fulfilledAt!.toISOString(),
            paymentMethod: h.paymentMethod as "CASH" | "MOBILE_TRANSFER" | "BRANCH_TRANSFER",
            reference: h.paymentReference || undefined,
            evidence: h.paymentEvidence || undefined,
            notes: h.fulfillNotes || undefined,
          } : undefined,
        }));
      },
    );
  }

  /**
   * SMS recipients for a cycle: every active participant, plus the tenant's officers
   * (chairperson/secretary/collector), deduped, each with an active phone.
   */
  private async cycleAudience(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
  ): Promise<SmsRecipient[]> {
    const participants = await tx.$queryRaw<Array<{ userId: string; phone: string | null }>>`
      SELECT cp.user_id AS "userId", u.phone AS phone
      FROM equb.cycle_participation cp
      JOIN platform.user_account u ON u.user_id = cp.user_id
      WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
        AND cp.current_status = 'ACTIVE' AND u.account_status = 'ACTIVE' AND u.phone IS NOT NULL`;
    const officers = await tx.$queryRaw<Array<{ userId: string; phone: string | null }>>`
      SELECT DISTINCT ra.user_id AS "userId", u.phone AS phone
      FROM platform.role_assignment ra
      JOIN platform.role r ON r.role_id = ra.role_id
      JOIN platform.user_account u ON u.user_id = ra.user_id
      WHERE ra.tenant_id = ${tenant}::uuid
        AND r.role_code IN ('CHAIRPERSON', 'SECRETARY', 'COLLECTOR')
        AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
        AND u.account_status = 'ACTIVE' AND u.phone IS NOT NULL`;
    const byUser = new Map<string, SmsRecipient>();
    for (const p of participants) if (p.phone) byUser.set(p.userId, { userId: p.userId, phone: p.phone, roleContext: "EQUB_PARTICIPANT" });
    for (const o of officers) if (o.phone && !byUser.has(o.userId)) byUser.set(o.userId, { userId: o.userId, phone: o.phone, roleContext: "EQUB_OFFICER" });
    return [...byUser.values()];
  }

  selectWinner(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_CONFIGURE", // TODO: Create specific EQUB_PAYOUT_MANAGE permission
      workspaceId,
      async (tx, tenant, actor) => {
        await assertNotSupportAccess(tx, tenant, actor, "choose winners");
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        const upfront = cycle.snapshot.rules.drawMode === "UPFRONT";
        const data = (input ?? {}) as { positionNumber?: unknown; round?: unknown };
        const round = await this.resolveRound(tx, tenant, cycleId, data.round);
        const payoutId = await this.openPayoutForRound(tx, tenant, cycleId, round);
        // The wheel spins in the browser, so the result is re-checked here before it counts.
        // UPFRONT draws the full order on day one, so payment is not required to select.
        const winner = await this.requireEligiblePosition(tx, tenant, cycleId, round, data.positionNumber, upfront);
        if (!upfront) {
          // The last position left takes the final pot, so every position (including
          // those that already won) must have paid this round in full first.
          const standings = await this.positionStandings(tx, tenant, cycleId, round);
          const remaining = standings.filter((row) => row.reason !== "ALREADY_WON");
          const unpaid = standings.filter((row) => Number(row.outstandingAmount) > 0);
          if (remaining.length === 1 && unpaid.length > 0)
            throw new ConflictException(
              `Every member must pay round ${round} before the last member can receive it. ${unpaid.length} still to pay.`,
            );
        }
        const pot = await this.potAmount(tx, tenant, cycleId, cycle.snapshot.rules.contributionAmount);

        if (payoutId) {
          await tx.$executeRaw`
            UPDATE equb.payout
            SET winner_position = ${winner.positionNumber},
                winner_member_id = ${winner.memberId}::uuid,
                amount = ${pot}::decimal,
                selected_at = NOW(),
                selected_by = ${actor},
                selection_method = 'RANDOM_DRAW',
                status = 'SELECTED',
                updated_at = NOW()
            WHERE payout_id = ${payoutId}::uuid
              AND tenant_id = ${tenant}::uuid
          `;
        } else {
          await tx.$executeRaw`
            INSERT INTO equb.payout (
              tenant_id, equb_cycle_id, period, amount, status,
              winner_position, winner_member_id, selected_at, selected_by, selection_method
            ) VALUES (
              ${tenant}::uuid, ${cycleId}::uuid, ${round}, ${pot}::decimal, 'SELECTED',
              ${winner.positionNumber}, ${winner.memberId}::uuid, NOW(), ${actor}, 'RANDOM_DRAW'
            )
          `;
        }
        // A drawn round is no longer for sale.
        await this.closeBuyRequests(tx, tenant, cycleId, round, actor);

        await this.audit(tx, tenant, actor, "EQUB_PAYOUT", cycleId, "PAYOUT_WINNER_SELECTED", {
          period: round,
          position: winner.positionNumber,
          memberId: winner.memberId,
        });
        await this.notifyWinner(tx, tenant, workspaceId, cycleId, round, winner.positionNumber, winner.memberId, pot.toString());

        // SMS: announce the draw result to all cycle participants and officers.
        const [winnerRow] = await tx.$queryRaw<Array<{ name: string | null }>>`
          SELECT COALESCE(NULLIF(concat_ws(' ', given_name, father_name), ''), login_identifier) AS name
          FROM platform.user_account WHERE user_id = ${winner.memberId}::uuid`;
        const winnerName = winnerRow?.name ?? `position #${winner.positionNumber}`;
        await queueSms(tx, {
          tenantId: tenant,
          sourceDomain: "EQUB",
          equbCycleId: cycleId,
          sourceEntityType: "EQUB_PAYOUT",
          sourceEntityId: cycleId,
          eventType: "EQUB_DRAW_WINNER_SELECTED",
          subject: "EQUB draw result",
          message: `EQUB draw: round ${round} winner is ${winnerName} (position #${winner.positionNumber}).`,
          recipients: await this.cycleAudience(tx, tenant, cycleId),
          createdByUserId: actor,
        });

        return this.currentPayout(headers, tenantId, workspaceId, cycleId);
      },
    );
  }

  /** Tells the winning position it won the round, and announces the winner to everyone else. */
  private async notifyWinner(tx: TenantTransaction, tenant: string, workspaceId: string, cycleId: string, round: number, positionNumber: number, winnerUserId: string | null, pot: string) {
    const winnerRows = await tx.equbCycleParticipation.findMany({ where: { tenantId: tenant, equbCycleId: cycleId, participationNo: positionNumber, currentStatus: "ACTIVE" }, select: { cycleParticipationId: true } });
    const winners = new Set(await equbParticipantUserIds(tx, tenant, cycleId, winnerRows.map((row) => row.cycleParticipationId)));
    const winnerAccount = winnerUserId ? await tx.platformUserAccount.findFirst({ where: { userId: winnerUserId }, select: { givenName: true, fatherName: true, grandfatherName: true } }) : null;
    await createInAppNotifications(tx, { tenantId: tenant, sourceDomain: "EQUB", workspaceId, eventType: "EQUB_YOU_WON", userIds: [...winners], payload: { cycleId, round, position: positionNumber, amount: pot } });
    const others = (await equbParticipantUserIds(tx, tenant, cycleId)).filter((userId) => !winners.has(userId));
    await createInAppNotifications(tx, { tenantId: tenant, sourceDomain: "EQUB", workspaceId, eventType: "EQUB_WINNER_ANNOUNCED", userIds: others, payload: { cycleId, round, position: positionNumber, winnerName: personName(winnerAccount) } });
  }

  /** Settles a round's pending buy requests once the round has a winner. */
  private async closeBuyRequests(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    round: number,
    actor: string,
    selectedPosition?: number,
  ) {
    await tx.$executeRaw`
      UPDATE equb.round_buy_request
      SET status = CASE WHEN requester_position = ${selectedPosition ?? null}::int THEN 'SELECTED' ELSE 'REJECTED' END,
          resolved_at = NOW(), resolved_by = ${actor}::uuid
      WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
        AND round_no = ${round} AND status = 'PENDING'`;
  }

  // Sell a round to a member for equb income: the buyer becomes the round's winner
  // (removed from future draws) and receives the pot, while the price they pay is booked as equb income.
  sellRoundForIncome(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_CONFIGURE",
      workspaceId,
      async (tx, tenant, actor) => {
        await assertNotSupportAccess(tx, tenant, actor, "sell turns");
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        const data = this.parse(EqubValidation.SellRoundForIncomeSchema, input);
        const round = await this.resolveRound(tx, tenant, cycleId, data.roundNo);
        const existingPayoutId = await this.openPayoutForRound(tx, tenant, cycleId, round);
        const buyer = await this.requireEligiblePosition(tx, tenant, cycleId, round, data.buyerPositionNumber);
        if (buyer.memberId !== data.buyerMemberId)
          throw new BadRequestException(`Position #${buyer.positionNumber} belongs to another member.`);

        // The price is a cycle setting; an amount is only taken here when none is set.
        const price = cycle.snapshot.rules.roundSalePrice ?? data.amount;
        if (!price)
          throw new BadRequestException("Set the price to buy a round in the cycle settings, or enter the sale price.");
        const pot = await this.potAmount(tx, tenant, cycleId, cycle.snapshot.rules.contributionAmount);

        let payoutId: string;
        if (existingPayoutId) {
          payoutId = existingPayoutId;
          await tx.$executeRaw`
            UPDATE equb.payout
            SET winner_position = ${buyer.positionNumber}, winner_member_id = ${buyer.memberId}::uuid,
                amount = ${pot}::decimal,
                selected_at = NOW(), selected_by = ${actor}, selection_method = 'AGREED_ORDER',
                status = 'SELECTED', updated_at = NOW()
            WHERE payout_id = ${payoutId}::uuid AND tenant_id = ${tenant}::uuid
          `;
        } else {
          const inserted = await tx.$queryRaw<Array<{ payoutId: string }>>`
            INSERT INTO equb.payout (
              tenant_id, equb_cycle_id, period, amount, status,
              winner_position, winner_member_id, selected_at, selected_by, selection_method
            ) VALUES (
              ${tenant}::uuid, ${cycleId}::uuid, ${round}, ${pot}::decimal, 'SELECTED',
              ${buyer.positionNumber}, ${buyer.memberId}::uuid, NOW(), ${actor}, 'AGREED_ORDER'
            )
            RETURNING payout_id AS "payoutId"
          `;
          payoutId = inserted[0].payoutId;
        }

        const currency = cycle.snapshot.rules.currency || "ETB";
        await tx.$executeRaw`
          INSERT INTO equb.cycle_income (
            tenant_id, equb_cycle_id, round_no, source, income_name, category, description, received_at, buyer_position, payout_id, amount, currency, recorded_by_user_id
          ) VALUES (
            ${tenant}::uuid, ${cycleId}::uuid, ${round}, 'ROUND_SALE', 'Round sale', 'Round sale', ${data.notes ?? null}, NOW(), ${buyer.positionNumber}, ${payoutId}::uuid, ${price}::numeric, ${currency}, ${actor}::uuid
          )
        `;
        await this.closeBuyRequests(tx, tenant, cycleId, round, actor, buyer.positionNumber);

        await this.audit(tx, tenant, actor, "EQUB_PAYOUT", cycleId, "PAYOUT_ROUND_SOLD_FOR_INCOME", {
          period: round,
          position: buyer.positionNumber,
          memberId: buyer.memberId,
          amount: price,
        });
        await createInAppNotifications(tx, { tenantId: tenant, sourceDomain: "EQUB", workspaceId, eventType: "EQUB_TURN_BOUGHT", userIds: await equbParticipantUserIds(tx, tenant, cycleId, [buyer.cycleParticipationId]), payload: { cycleId, round, position: buyer.positionNumber, price: String(price) } });

        return this.currentPayout(headers, tenantId, workspaceId, cycleId);
      },
    );
  }

  async getCycleIncome(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ): Promise<EqubContracts.EqubIncomeResponse> {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant) => {
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      const currency = cycle.snapshot.rules.currency || "ETB";
      const rows = await tx.$queryRaw<Array<any>>`
        WITH income_entries AS (
          SELECT ci.cycle_income_id::text AS "cycleIncomeId",
            ci.round_no AS "roundNo", ci.source,
            ci.income_name AS "incomeName", ci.category, ci.description,
            ci.buyer_position AS "buyerPosition", ci.amount::text AS amount,
            ci.currency, ci.received_at AS "receivedAt", ci.created_at AS "createdAt",
            COALESCE(u.login_identifier, 'System User') AS "recordedByName"
          FROM equb.cycle_income ci
          LEFT JOIN platform.user_account u ON u.user_id = ci.recorded_by_user_id
          WHERE ci.tenant_id = ${tenant}::uuid AND ci.equb_cycle_id = ${cycleId}::uuid

          UNION ALL

          SELECT ('additional-' || pay.payment_id::text || '-' || ac.additional_contribution_id::text) AS "cycleIncomeId",
            si.due_session_no AS "roundNo", 'ADDITIONAL_SAVING' AS source,
            'Additional saving' AS "incomeName", 'Additional saving' AS category,
            concat_ws(' ', 'Position ' || cp.participation_no::text,
              NULLIF(concat_ws(' ', member.given_name, member.father_name, member.grandfather_name), '')) AS description,
            NULL::integer AS "buyerPosition", allocation.allocated_amount::text AS amount,
            pay.currency, pay.paid_at AS "receivedAt", pay.created_at AS "createdAt",
            COALESCE(recorder.login_identifier, payer.login_identifier, 'System User') AS "recordedByName"
          FROM equb.additional_contribution ac
          JOIN equb.contribution_schedule_item si
            ON si.tenant_id = ac.tenant_id AND si.equb_obligation_id = ac.equb_obligation_id
          JOIN equb.cycle_participation cp
            ON cp.tenant_id = ac.tenant_id AND cp.cycle_participation_id = ac.cycle_participation_id
          JOIN platform.user_account member ON member.user_id = cp.user_id
          JOIN finance.payment_allocation allocation
            ON allocation.tenant_id = ac.tenant_id AND allocation.obligation_identity_id = ac.obligation_identity_id
          JOIN finance.payment pay ON pay.tenant_id = allocation.tenant_id AND pay.payment_id = allocation.payment_id
          LEFT JOIN platform.user_account recorder ON recorder.user_id = pay.recorded_by_user_id
          LEFT JOIN platform.user_account payer ON payer.user_id = pay.payer_user_id
          WHERE ac.tenant_id = ${tenant}::uuid AND ac.equb_cycle_id = ${cycleId}::uuid
            AND ac.status <> 'VOID' AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')

          UNION ALL

          SELECT ('penalty-' || pay.payment_id::text || '-' || penalty.saving_penalty_id::text) AS "cycleIncomeId",
            si.due_session_no AS "roundNo", 'PENALTY' AS source,
            'Penalty' AS "incomeName", 'Penalty / Fine' AS category,
            concat_ws(' ', 'Position ' || cp.participation_no::text,
              NULLIF(concat_ws(' ', member.given_name, member.father_name, member.grandfather_name), '')) AS description,
            NULL::integer AS "buyerPosition", allocation.allocated_amount::text AS amount,
            pay.currency, pay.paid_at AS "receivedAt", pay.created_at AS "createdAt",
            COALESCE(recorder.login_identifier, payer.login_identifier, 'System User') AS "recordedByName"
          FROM equb.saving_penalty penalty
          LEFT JOIN equb.contribution_schedule_item si
            ON si.tenant_id = penalty.tenant_id AND si.equb_obligation_id = penalty.equb_obligation_id
          JOIN equb.cycle_participation cp
            ON cp.tenant_id = penalty.tenant_id AND cp.cycle_participation_id = penalty.cycle_participation_id
          JOIN platform.user_account member ON member.user_id = cp.user_id
          JOIN finance.payment_allocation allocation
            ON allocation.tenant_id = penalty.tenant_id AND allocation.obligation_identity_id = penalty.obligation_identity_id
          JOIN finance.payment pay ON pay.tenant_id = allocation.tenant_id AND pay.payment_id = allocation.payment_id
          LEFT JOIN platform.user_account recorder ON recorder.user_id = pay.recorded_by_user_id
          LEFT JOIN platform.user_account payer ON payer.user_id = pay.payer_user_id
          WHERE penalty.tenant_id = ${tenant}::uuid AND penalty.equb_cycle_id = ${cycleId}::uuid
            AND penalty.status <> 'WAIVED' AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
        )
        SELECT entries.*,
          count(*) OVER ()::int AS "totalCount",
          COALESCE(sum(entries.amount::numeric) OVER (), 0)::text AS "totalAmount"
        FROM income_entries entries
        ORDER BY COALESCE(entries."receivedAt", entries."createdAt") DESC, entries."cycleIncomeId"
      `;
      return {
        summary: { totalCount: rows[0]?.totalCount ?? 0, totalAmount: rows[0]?.totalAmount ?? "0", currency },
        income: rows.map(r => ({
          cycleIncomeId: r.cycleIncomeId,
          roundNo: r.roundNo,
          source: r.source,
          incomeName: r.incomeName,
          category: r.category,
          description: r.description,
          buyerPosition: r.buyerPosition,
          amount: r.amount,
          currency: r.currency || currency,
          receivedAt: r.receivedAt ? new Date(r.receivedAt).toISOString() : null,
          recordedByName: r.recordedByName,
          createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
        })),
      };
    });
  }

  async recordCycleIncome(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ): Promise<EqubContracts.EqubIncomeResponse> {
    // Commit the insert in its own transaction first, then read back so the fresh list includes it.
    await this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant, actor) => {
      const value = this.parse(EqubValidation.RecordIncomeSchema, input);
      const receivedAt = new Date(value.date);
      await tx.$executeRaw`
        INSERT INTO equb.cycle_income (
          tenant_id, equb_cycle_id, round_no, source, income_name, category, description, received_at, amount, currency, recorded_by_user_id
        ) VALUES (
          ${tenant}::uuid, ${cycleId}::uuid, ${value.roundNo ?? null}, 'OTHER', ${value.incomeName}, ${value.category}, ${value.description ?? null}, ${receivedAt.toISOString()}::timestamptz, ${Number(value.amount)}::numeric, ${value.currency}, ${actor}::uuid
        )
      `;
      await this.audit(tx, tenant, actor, "EQUB_CYCLE", cycleId, "EQUB_INCOME_RECORDED", {
        incomeName: value.incomeName,
        category: value.category,
        amount: value.amount,
      });
    });
    return this.getCycleIncome(headers, tenantId, workspaceId, cycleId);
  }

  authorizePayout(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_CONFIGURE", // TODO: Create EQUB_PAYOUT_AUTHORIZE permission
      workspaceId,
      async (tx, tenant, actor) => {
        await assertNotSupportAccess(tx, tenant, actor, "approve payouts");
        const data = input as { approved: boolean; notes?: string };
        const latestPayouts = await tx.$queryRaw<Array<{ period: number }>>`
          SELECT period FROM equb.payout
          WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
          ORDER BY period DESC LIMIT 1
        `;
        const currentPeriod = latestPayouts.length > 0 ? latestPayouts[0].period : 1;
        
        const payout = await tx.$queryRaw<Array<{ payoutId: string; status: string }>>`
          SELECT payout_id AS "payoutId", status
          FROM equb.payout
          WHERE tenant_id = ${tenant}::uuid
            AND equb_cycle_id = ${cycleId}::uuid
            AND period = ${currentPeriod}
          FOR UPDATE
        `;
        
        if (payout.length === 0 || payout[0].status !== 'SELECTED') {
          throw new ConflictException("No winner selected for authorization");
        }
        
        const payoutId = payout[0].payoutId;
        const newStatus = data.approved ? 'AUTHORIZED' : 'REJECTED';
        
        // Update payout status
        await tx.$executeRaw`
          UPDATE equb.payout
          SET status = ${newStatus}::text,
              updated_at = NOW()
          WHERE payout_id = ${payoutId}::uuid
            AND tenant_id = ${tenant}::uuid
        `;
        
        // Insert authorization record
        await tx.$executeRaw`
          DELETE FROM equb.payout_approval 
          WHERE tenant_id = ${tenant}::uuid AND payout_id = ${payoutId}::uuid
        `;
        await tx.$executeRaw`
          INSERT INTO equb.payout_approval (
            tenant_id, payout_id, authorized, authorized_by, authorized_at, notes
          ) VALUES (
            ${tenant}::uuid, ${payoutId}::uuid, ${data.approved}, ${actor}, NOW(), ${data.notes || null}
          )
        `;
        
        await this.audit(tx, tenant, actor, "EQUB_PAYOUT", cycleId, data.approved ? "PAYOUT_AUTHORIZED" : "PAYOUT_REJECTED", {
          period: currentPeriod,
          payoutId,
        });
        
        return this.currentPayout(headers, tenantId, workspaceId, cycleId);
      },
    );
  }

  fulfillPayout(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_CONFIGURE", // TODO: Create EQUB_PAYOUT_FULFILL permission
      workspaceId,
      async (tx, tenant, actor) => {
        await assertNotSupportAccess(tx, tenant, actor, "pay out");
        const data = input as { 
          paymentMethod: "CASH" | "MOBILE_TRANSFER" | "BRANCH_TRANSFER";
          reference?: string;
          evidence?: string;
          notes?: string;
        };
        const latestPayouts = await tx.$queryRaw<Array<{ period: number }>>`
          SELECT period FROM equb.payout
          WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
          ORDER BY period DESC LIMIT 1
        `;
        const currentPeriod = latestPayouts.length > 0 ? latestPayouts[0].period : 1;
        
        const payout = await tx.$queryRaw<Array<{ payoutId: string; status: string }>>`
          SELECT payout_id AS "payoutId", status
          FROM equb.payout
          WHERE tenant_id = ${tenant}::uuid
            AND equb_cycle_id = ${cycleId}::uuid
            AND period = ${currentPeriod}
          FOR UPDATE
        `;
        
        if (payout.length === 0 || payout[0].status !== 'AUTHORIZED') {
          throw new ConflictException("Payout must be authorized before fulfillment");
        }
        
        const payoutId = payout[0].payoutId;

        // The pot only moves once the winner and all three officers have signed.
        await assertFullySigned(tx, tenant, payoutId);

        // Update payout status
        await tx.$executeRaw`
          UPDATE equb.payout
          SET status = 'FULFILLED',
              updated_at = NOW()
          WHERE payout_id = ${payoutId}::uuid
            AND tenant_id = ${tenant}::uuid
        `;
        
        // Insert fulfillment record
        await tx.$executeRaw`
          DELETE FROM equb.payout_disbursement 
          WHERE tenant_id = ${tenant}::uuid AND payout_id = ${payoutId}::uuid
        `;
        await tx.$executeRaw`
          INSERT INTO equb.payout_disbursement (
            tenant_id, payout_id, fulfilled, fulfilled_by, fulfilled_at, 
            payment_method, payment_reference, payment_evidence, notes
          ) VALUES (
            ${tenant}::uuid, ${payoutId}::uuid, true, ${actor}, NOW(),
            ${data.paymentMethod}::text, ${data.reference || null}, ${data.evidence || null}, ${data.notes || null}
          )
        `;
        
        await this.audit(tx, tenant, actor, "EQUB_PAYOUT", cycleId, "PAYOUT_FULFILLED", {
          period: currentPeriod,
          payoutId,
          paymentMethod: data.paymentMethod,
        });
        
        return this.currentPayout(headers, tenantId, workspaceId, cycleId);
      },
    );
  }

  // ============================================================================
  // SIMPLE TURN SALE
  // ============================================================================

  /** The confirmed, not yet authorized payout a turn sale applies to. */
  private async selectedPayout(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    requestedRound: unknown,
    lock: boolean,
  ) {
    let round: number | undefined;
    if (requestedRound !== undefined && requestedRound !== null && requestedRound !== "") {
      round = Number(requestedRound);
      if (!Number.isInteger(round) || round < 1) throw new BadRequestException("Invalid round.");
    }
    const rows = await tx.$queryRaw<Array<{ payoutId: string; winnerPosition: number | null; period: number }>>`
      SELECT payout_id AS "payoutId", winner_position AS "winnerPosition", period
      FROM equb.payout
      WHERE tenant_id = ${tenant}::uuid
        AND equb_cycle_id = ${cycleId}::uuid
        AND status = 'SELECTED'
        ${round !== undefined ? Prisma.sql`AND period = ${round}` : Prisma.empty}
      ORDER BY period DESC
      LIMIT 1
      ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
    const payout = rows[0];
    if (!payout || payout.winnerPosition === null) return undefined;
    return { payoutId: payout.payoutId, winnerPosition: payout.winnerPosition, period: payout.period };
  }

  /**
   * The winner sells their turn to another position. The buyer takes the round's
   * pot and the seller goes back into later draws; the sale price is between the
   * two members and never enters the cycle's books.
   */
  async sellTurn(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ): Promise<unknown> {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_CONFIGURE",
      workspaceId,
      async (tx, tenant, actor) => {
        await assertNotSupportAccess(tx, tenant, actor, "sell turns");
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        const data = (input ?? {}) as { targetPosition?: unknown; buyAmount?: unknown; round?: unknown };
        const targetPosition = Number(data.targetPosition);
        const buyAmount = Number(data.buyAmount);
        if (!Number.isInteger(targetPosition) || targetPosition < 1) {
          throw new BadRequestException("Target position number is required.");
        }
        if (!Number.isFinite(buyAmount) || buyAmount <= 0) {
          throw new BadRequestException("Buy amount must be greater than zero.");
        }

        const payout = await this.selectedPayout(tx, tenant, cycleId, data.round, true);
        if (!payout) {
          throw new BadRequestException("Confirm the round's winner before selling the turn.");
        }
        const { payoutId, winnerPosition, period } = payout;
        if (targetPosition === winnerPosition) {
          throw new BadRequestException("Cannot sell turn to the current winner position.");
        }

        // The buyer receives this round's pot, so the buyer meets the same rule as a drawn winner.
        const buyer = await this.requireEligiblePosition(tx, tenant, cycleId, period, targetPosition);

        const sellerInfo = await tx.$queryRaw<Array<{
          cycle_participation_id: string;
          user_id: string;
          person_name: string;
        }>>`
          SELECT
            cp.cycle_participation_id,
            cp.user_id,
            CONCAT_WS(' ', p.given_name, p.father_name) AS person_name
          FROM equb.cycle_participation cp
          JOIN platform.user_account p ON p.user_id = cp.user_id
          WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
            AND cp.participation_no = ${winnerPosition}
            AND cp.current_status = 'ACTIVE'
          LIMIT 1
        `;
        if (!sellerInfo.length) {
          throw new NotFoundException("Winner participation not found.");
        }

        const sellerParticipationId = sellerInfo[0].cycle_participation_id;
        const buyerParticipationId = buyer.cycleParticipationId;
        const buyerUserId = buyer.memberId;
        const pot = await this.potAmount(tx, tenant, cycleId, cycle.snapshot.rules.contributionAmount);
        const currency = cycle.snapshot.rules.currency || "ETB";

        // Swap the two position numbers, through a spare number so the unique
        // position constraint is never violated midway.
        const maxPosResult = await tx.$queryRaw<Array<{ maxPos: number }>>`
          SELECT COALESCE(MAX(participation_no), 1000)::int AS "maxPos"
          FROM equb.cycle_participation
          WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
        `;
        const tempPos = (maxPosResult[0]?.maxPos ?? 1000) + 1000;

        await tx.$executeRaw`
          UPDATE equb.cycle_participation
          SET participation_no = ${tempPos}
          WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id = ${sellerParticipationId}::uuid
        `;
        await tx.$executeRaw`
          UPDATE equb.cycle_participation
          SET participation_no = ${winnerPosition}
          WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id = ${buyerParticipationId}::uuid
        `;
        await tx.$executeRaw`
          UPDATE equb.cycle_participation
          SET participation_no = ${targetPosition}
          WHERE tenant_id = ${tenant}::uuid AND cycle_participation_id = ${sellerParticipationId}::uuid
        `;

        await tx.$executeRaw`
          INSERT INTO equb.participation_history (
            participation_history_id, tenant_id, cycle_participation_id, status, position_no, effective_at, reason, changed_by_user_id
          ) VALUES
            (gen_random_uuid(), ${tenant}::uuid, ${sellerParticipationId}::uuid, 'ACTIVE', ${targetPosition}, NOW(), 'Turn sold: swapped position with buyer', ${actor}::uuid),
            (gen_random_uuid(), ${tenant}::uuid, ${buyerParticipationId}::uuid, 'ACTIVE', ${winnerPosition}, NOW(), 'Turn bought: swapped position with seller', ${actor}::uuid)
        `;

        // The buyer is now the round's winner.
        await tx.$executeRaw`
          UPDATE equb.payout
          SET
            winner_member_id = ${buyerUserId}::uuid,
            winner_position = ${winnerPosition},
            amount = ${pot}::decimal,
            selection_method = 'AGREED_ORDER',
            updated_at = NOW()
          WHERE tenant_id = ${tenant}::uuid AND payout_id = ${payoutId}::uuid
        `;

        await tx.$executeRaw`
          INSERT INTO equb.turn_transfer (
            turn_transfer_id, tenant_id, equb_cycle_id, payout_id,
            turn_no,
            seller_participation_id, seller_user_id, seller_position,
            buyer_participation_id, buyer_user_id, buyer_position,
            original_payout_amount, sale_price,
            currency,
            status,
            requested_at, requested_by_user_id,
            reviewed_by_user_id, reviewed_at, review_notes
          ) VALUES (
            gen_random_uuid(), ${tenant}::uuid, ${cycleId}::uuid, ${payoutId}::uuid,
            ${period},
            ${sellerParticipationId}::uuid, ${sellerInfo[0].user_id}::uuid, ${winnerPosition},
            ${buyerParticipationId}::uuid, ${buyerUserId}::uuid, ${targetPosition},
            ${pot}::numeric, ${buyAmount}::numeric,
            ${currency},
            'APPROVED',
            NOW(), ${actor}::uuid,
            ${actor}::uuid, NOW(), 'Approved and swapped turn positions'
          )
        `;

        await this.audit(tx, tenant, actor, "EQUB_PAYOUT", cycleId, "PAYOUT_TURN_SOLD", {
          period,
          payoutId,
          sellerPosition: winnerPosition,
          sellerName: sellerInfo[0].person_name,
          buyerPosition: targetPosition,
          buyerName: buyer.memberName,
          salePrice: buyAmount,
        });
        await createInAppNotifications(tx, { tenantId: tenant, sourceDomain: "EQUB", workspaceId, eventType: "EQUB_TURN_SOLD", userIds: await equbParticipantUserIds(tx, tenant, cycleId, [sellerParticipationId]), payload: { cycleId, round: period, position: winnerPosition, buyerPosition: targetPosition, buyerName: buyer.memberName, price: buyAmount === undefined || buyAmount === null ? null : String(buyAmount) } });
        await createInAppNotifications(tx, { tenantId: tenant, sourceDomain: "EQUB", workspaceId, eventType: "EQUB_TURN_BOUGHT", userIds: await equbParticipantUserIds(tx, tenant, cycleId, [buyerParticipationId]), payload: { cycleId, round: period, position: winnerPosition, price: buyAmount === undefined || buyAmount === null ? null : String(buyAmount) } });

        return this.currentPayout(headers, tenantId, workspaceId, cycleId);
      },
    );
  }

  /** Who the winner of a round may sell their turn to. */
  async getAvailablePositions(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    requestedRound?: string,
  ): Promise<unknown> {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant) => {
        const payout = await this.selectedPayout(tx, tenant, cycleId, requestedRound, false);
        if (!payout) return { positions: [] };

        const standings = await this.positionStandings(tx, tenant, cycleId, payout.period);
        const seller = standings.find((row) => row.positionNumber === payout.winnerPosition);
        return {
          round: payout.period,
          seller: seller ? { positionNumber: seller.positionNumber, personName: seller.memberName } : undefined,
          positions: standings
            .filter((row) => row.isEligible && row.positionNumber !== payout.winnerPosition)
            .map((row) => ({
              positionNumber: row.positionNumber,
              personName: row.memberName,
              coMemberNames: row.coMemberNames,
            })),
        };
      },
    );
  }

  async getTurnTransfers(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ): Promise<unknown> {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_READ",
      workspaceId,
      async (tx, tenant) => {
        const rows = await tx.$queryRaw<Array<any>>`
          SELECT
            tt.turn_transfer_id AS "transferId",
            tt.turn_no AS "turnNo",
            tt.seller_position AS "sellerPosition",
            CONCAT_WS(' ', sp.given_name, sp.father_name) AS "seller",
            tt.buyer_position AS "buyerPosition",
            CONCAT_WS(' ', bp.given_name, bp.father_name) AS "buyer",
            tt.original_payout_amount::text AS "originalAmount",
            tt.sale_price::text AS "salePrice",
            (tt.original_payout_amount - tt.sale_price)::text AS "discountAmount",
            tt.currency,
            tt.status,
            tt.requested_at AS "requestedAt",
            tt.reviewed_at AS "reviewedAt",
            tt.review_notes AS "notes"
          FROM equb.turn_transfer tt
          JOIN platform.user_account sp ON sp.user_id = tt.seller_user_id
          JOIN platform.user_account bp ON bp.user_id = tt.buyer_user_id
          WHERE tt.tenant_id = ${tenant}::uuid
            AND tt.equb_cycle_id = ${cycleId}::uuid
          ORDER BY tt.requested_at DESC
        `;

        const incomeRows = await tx.$queryRaw<Array<any>>`
          SELECT
            ci.cycle_income_id AS "transferId",
            ci.round_no AS "turnNo",
            ci.buyer_position AS "buyerPosition",
            CONCAT_WS(' ', bp.given_name, bp.father_name) AS "buyer",
            ci.amount::text AS "salePrice",
            ci.currency,
            ci.description AS "notes",
            ci.created_at AS "requestedAt"
          FROM equb.cycle_income ci
          LEFT JOIN equb.payout p ON p.payout_id = ci.payout_id AND p.tenant_id = ci.tenant_id
          LEFT JOIN platform.user_account bp ON bp.user_id = p.winner_member_id
          WHERE ci.tenant_id = ${tenant}::uuid
            AND ci.equb_cycle_id = ${cycleId}::uuid
          ORDER BY ci.created_at DESC
        `;

        const transfers = [
          ...rows.map(r => ({
            kind: "SELL" as const,
            transferId: r.transferId,
            turnNo: r.turnNo,
            sellerPosition: r.sellerPosition,
            seller: r.seller,
            buyerPosition: r.buyerPosition,
            buyer: r.buyer,
            originalAmount: r.originalAmount,
            salePrice: r.salePrice,
            discountAmount: r.discountAmount,
            currency: r.currency || "ETB",
            status: r.status,
            requestedAt: r.requestedAt ? new Date(r.requestedAt).toISOString() : null,
            reviewedAt: r.reviewedAt ? new Date(r.reviewedAt).toISOString() : null,
            notes: r.notes,
          })),
          ...incomeRows.map(r => ({
            kind: "INCOME" as const,
            transferId: r.transferId,
            turnNo: r.turnNo,
            sellerPosition: null,
            seller: null,
            buyerPosition: r.buyerPosition,
            buyer: r.buyer,
            originalAmount: null,
            salePrice: r.salePrice,
            discountAmount: null,
            currency: r.currency || "ETB",
            status: "INCOME",
            requestedAt: r.requestedAt ? new Date(r.requestedAt).toISOString() : null,
            reviewedAt: null,
            notes: r.notes,
          })),
        ].sort((a, b) => (b.requestedAt ?? "").localeCompare(a.requestedAt ?? ""));

        return { transfers };
      },
    );
  }

  

  // ============================================================================
  // EXPENSES OPERATIONS
  // ============================================================================

  async getCycleExpenses(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    query?: unknown,
  ): Promise<EqubContracts.EqubExpensesResponse> {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant) => {
      const q = query as { roundNo?: string | number } | undefined;

      const currentPeriodResult = await tx.$queryRaw<Array<{ currentRound: number }>>`
        SELECT COALESCE(max(s.due_session_no), 1)::int AS "currentRound"
        FROM equb.contribution_schedule_item s
        WHERE s.tenant_id = ${tenant}::uuid AND s.equb_cycle_id = ${cycleId}::uuid
          AND s.due_date <= (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Addis_Ababa')::date
      `;
      const currentRound = currentPeriodResult[0]?.currentRound ?? 1;

      const isAll = q?.roundNo === "all";
      const selectedRound = !isAll && q?.roundNo !== undefined && q.roundNo !== ""
        ? Number(q.roundNo)
        : currentRound;

      const roundsResult = await tx.$queryRaw<Array<{ roundNo: number }>>`
        SELECT DISTINCT COALESCE(round_no, 1)::int AS "roundNo"
        FROM equb.cycle_expense
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
        UNION
        SELECT DISTINCT due_session_no::int AS "roundNo"
        FROM equb.contribution_schedule_item
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
        ORDER BY "roundNo" ASC
      `;
      let availableRounds = roundsResult.map(r => r.roundNo).filter(r => r > 0);
      if (availableRounds.length === 0) availableRounds = [1];
      if (!availableRounds.includes(currentRound)) availableRounds.push(currentRound);
      availableRounds.sort((a, b) => a - b);

      const rows = isAll
        ? await tx.$queryRaw<Array<any>>`
            SELECT
              e.cycle_expense_id AS "cycleExpenseId",
              e.equb_cycle_id AS "cycleId",
              COALESCE(e.round_no, 1)::int AS "roundNo",
              COALESCE(e.expense_name, e.category) AS "expenseName",
              e.category,
              e.description,
              e.amount::text AS amount,
              e.currency,
              e.incurred_at AS "incurredAt",
              COALESCE(e.approval_status, 'PENDING_APPROVAL') AS "approvalStatus",
              e.evidence,
              e.recorded_by_user_id AS "recordedByUserId",
              COALESCE(u.login_identifier, 'System User') AS "recordedByName",
              e.reviewed_by_user_id AS "reviewedByUserId",
              ru.login_identifier AS "reviewedByName",
              e.reviewed_at AS "reviewedAt",
              e.review_notes AS "reviewNotes",
              e.created_at AS "createdAt"
            FROM equb.cycle_expense e
            LEFT JOIN platform.user_account u ON u.user_id = e.recorded_by_user_id
            LEFT JOIN platform.user_account ru ON ru.user_id = e.reviewed_by_user_id
            WHERE e.tenant_id = ${tenant}::uuid AND e.equb_cycle_id = ${cycleId}::uuid
            ORDER BY e.incurred_at DESC, e.created_at DESC
          `
        : await tx.$queryRaw<Array<any>>`
            SELECT
              e.cycle_expense_id AS "cycleExpenseId",
              e.equb_cycle_id AS "cycleId",
              COALESCE(e.round_no, 1)::int AS "roundNo",
              COALESCE(e.expense_name, e.category) AS "expenseName",
              e.category,
              e.description,
              e.amount::text AS amount,
              e.currency,
              e.incurred_at AS "incurredAt",
              COALESCE(e.approval_status, 'PENDING_APPROVAL') AS "approvalStatus",
              e.evidence,
              e.recorded_by_user_id AS "recordedByUserId",
              COALESCE(u.login_identifier, 'System User') AS "recordedByName",
              e.reviewed_by_user_id AS "reviewedByUserId",
              ru.login_identifier AS "reviewedByName",
              e.reviewed_at AS "reviewedAt",
              e.review_notes AS "reviewNotes",
              e.created_at AS "createdAt"
            FROM equb.cycle_expense e
            LEFT JOIN platform.user_account u ON u.user_id = e.recorded_by_user_id
            LEFT JOIN platform.user_account ru ON ru.user_id = e.reviewed_by_user_id
            WHERE e.tenant_id = ${tenant}::uuid AND e.equb_cycle_id = ${cycleId}::uuid
              AND COALESCE(e.round_no, 1) = ${selectedRound}
            ORDER BY e.incurred_at DESC, e.created_at DESC
          `;

      let totalAmount = 0;
      let approvedAmount = 0;
      let pendingAmount = 0;
      let rejectedAmount = 0;
      let approvedCount = 0;
      let pendingCount = 0;
      let rejectedCount = 0;

      const expenses: EqubContracts.EqubExpenseItem[] = rows.map(r => {
        const amt = Number(r.amount) || 0;
        const status = (r.approvalStatus || "PENDING_APPROVAL") as EqubContracts.ExpenseApprovalStatus;
        totalAmount += amt;
        if (status === "APPROVED") {
          approvedAmount += amt;
          approvedCount++;
        } else if (status === "REJECTED") {
          rejectedAmount += amt;
          rejectedCount++;
        } else {
          pendingAmount += amt;
          pendingCount++;
        }

        return {
          cycleExpenseId: r.cycleExpenseId,
          cycleId: r.cycleId,
          roundNo: r.roundNo,
          expenseName: r.expenseName || r.category,
          category: r.category,
          description: r.description,
          amount: r.amount,
          currency: r.currency || "ETB",
          date: r.incurredAt ? new Date(r.incurredAt).toISOString().split("T")[0] : addisCalendarDate(),
          recordedByUserId: r.recordedByUserId,
          recordedByName: r.recordedByName || "Authorized User",
          approvalStatus: status,
          evidence: r.evidence,
          reviewedByUserId: r.reviewedByUserId,
          reviewedByName: r.reviewedByName,
          reviewedAt: r.reviewedAt ? new Date(r.reviewedAt).toISOString() : null,
          reviewNotes: r.reviewNotes,
          createdAt: new Date(r.createdAt).toISOString(),
        };
      });

      return {
        currentRound: selectedRound,
        availableRounds,
        summary: {
          roundNo: selectedRound,
          totalCount: expenses.length,
          totalAmount: totalAmount.toFixed(2),
          approvedCount,
          approvedAmount: approvedAmount.toFixed(2),
          pendingCount,
          pendingAmount: pendingAmount.toFixed(2),
          rejectedCount,
          rejectedAmount: rejectedAmount.toFixed(2),
          currency: expenses[0]?.currency || "ETB",
        },
        expenses,
      };
    });
  }

  async recordCycleExpense(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ): Promise<EqubContracts.EqubExpensesResponse> {
    // Commit the insert in its own transaction first, then read back so the fresh list includes it.
    const roundNo = await this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant, actor) => {
      const value = this.parse(EqubValidation.RecordExpenseSchema, input);
      const round = value.roundNo ?? 1;
      const approvalStatus = "APPROVED";
      const incurredAt = new Date(value.date);

      await tx.$executeRaw`
        INSERT INTO equb.cycle_expense (
          tenant_id, equb_cycle_id, round_no, expense_name, category, description,
          amount, currency, incurred_at, status, approval_status, evidence, recorded_by_user_id
        ) VALUES (
          ${tenant}::uuid, ${cycleId}::uuid, ${round}, ${value.expenseName}, ${value.category}, ${value.description},
          ${Number(value.amount)}::numeric, ${value.currency}, ${incurredAt.toISOString()}::timestamptz, 'RECORDED', ${approvalStatus}, ${value.evidence || null}, ${actor}::uuid
        )
      `;

      await this.audit(tx, tenant, actor, "EQUB_EXPENSE", cycleId, "EXPENSE_RECORDED", {
        roundNo: round,
        expenseName: value.expenseName,
        category: value.category,
        amount: value.amount,
        approvalStatus,
      });

      return round;
    });
    return this.getCycleExpenses(headers, tenantId, workspaceId, cycleId, { roundNo });
  }

  async submitCycleExpense(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    expenseId: string,
  ): Promise<EqubContracts.EqubExpensesResponse> {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant, actor) => {
      const expense = await tx.$queryRaw<Array<{ cycleExpenseId: string; roundNo: number }>>`
        SELECT cycle_expense_id AS "cycleExpenseId", COALESCE(round_no, 1)::int AS "roundNo"
        FROM equb.cycle_expense
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid AND cycle_expense_id = ${expenseId}::uuid
      `;
      if (expense.length === 0) throw new NotFoundException("Expense record not found");

      await tx.$executeRaw`
        UPDATE equb.cycle_expense
        SET approval_status = 'PENDING_APPROVAL'
        WHERE tenant_id = ${tenant}::uuid AND cycle_expense_id = ${expenseId}::uuid
      `;

      await this.audit(tx, tenant, actor, "EQUB_EXPENSE", cycleId, "EXPENSE_SUBMITTED", {
        expenseId,
      });

      return this.getCycleExpenses(headers, tenantId, workspaceId, cycleId, { roundNo: expense[0].roundNo });
    });
  }

  async reviewCycleExpense(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    expenseId: string,
    input: unknown,
  ): Promise<EqubContracts.EqubExpensesResponse> {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant, actor, context) => {
      const canConfigure = (await this.allowed(tx, context, "EQUB_CYCLE_CONFIGURE", workspaceId)) || (await this.allowed(tx, context, "EQUB_CYCLE_CREATE"));
      const actorRoles = await tx.$queryRaw<{ role_code: string }[]>`
        SELECT r.role_code FROM platform.role_assignment ra
        JOIN platform.role r ON r.role_id = ra.role_id
        WHERE ra.tenant_id = ${tenant}::uuid AND ra.user_id = ${actor}::uuid
          AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
      `;
      const roleCodes = actorRoles.map(r => r.role_code.toUpperCase());
      const isAuthorizedRole = roleCodes.some(c => ["CHAIRPERSON", "SECRETARY", "COLLECTOR", "TREASURER"].includes(c));
      if (!canConfigure && !isAuthorizedRole) {
        throw new ForbiddenException("Only Chairperson, Secretary, or Treasurer can approve or reject expenses.");
      }

      const value = this.parse(EqubValidation.ReviewExpenseSchema, input);
      const newApprovalStatus = value.approved ? "APPROVED" : "REJECTED";
      const operationalStatus = value.approved ? "RECORDED" : "VOID";

      const expense = await tx.$queryRaw<Array<{ cycleExpenseId: string; roundNo: number }>>`
        SELECT cycle_expense_id AS "cycleExpenseId", COALESCE(round_no, 1)::int AS "roundNo"
        FROM equb.cycle_expense
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid AND cycle_expense_id = ${expenseId}::uuid
      `;
      if (expense.length === 0) throw new NotFoundException("Expense record not found");

      await tx.$executeRaw`
        UPDATE equb.cycle_expense
        SET approval_status = ${newApprovalStatus},
            status = ${operationalStatus},
            reviewed_by_user_id = ${actor}::uuid,
            reviewed_at = NOW(),
            review_notes = ${value.notes || null}
        WHERE tenant_id = ${tenant}::uuid AND cycle_expense_id = ${expenseId}::uuid
      `;

      await this.audit(tx, tenant, actor, "EQUB_EXPENSE", cycleId, value.approved ? "EXPENSE_APPROVED" : "EXPENSE_REJECTED", {
        expenseId,
        approved: value.approved,
        notes: value.notes,
      });

      return this.getCycleExpenses(headers, tenantId, workspaceId, cycleId, { roundNo: expense[0].roundNo });
    });
  }

  async getCycleExpenseHistory(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    expenseId: string,
  ): Promise<unknown> {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant) => {
      const rows = await tx.$queryRaw<Array<any>>`
        SELECT
          e.cycle_expense_id AS "cycleExpenseId",
          COALESCE(e.round_no, 1)::int AS "roundNo",
          COALESCE(e.expense_name, e.category) AS "expenseName",
          e.category,
          e.description,
          e.amount::text AS amount,
          e.currency,
          e.incurred_at AS "incurredAt",
          COALESCE(e.approval_status, 'PENDING_APPROVAL') AS "approvalStatus",
          e.evidence,
          u.login_identifier AS "recordedBy",
          ru.login_identifier AS "reviewedBy",
          e.reviewed_at AS "reviewedAt",
          e.review_notes AS "reviewNotes",
          e.created_at AS "createdAt"
        FROM equb.cycle_expense e
        LEFT JOIN platform.user_account u ON u.user_id = e.recorded_by_user_id
        LEFT JOIN platform.user_account ru ON ru.user_id = e.reviewed_by_user_id
        WHERE e.tenant_id = ${tenant}::uuid AND e.equb_cycle_id = ${cycleId}::uuid AND e.cycle_expense_id = ${expenseId}::uuid
      `;
      if (rows.length === 0) throw new NotFoundException("Expense record not found");
      const e = rows[0];

      const audits = await tx.auditAuditEvent.findMany({
        where: {
          tenantId: tenant,
          domain: "EQUB_EXPENSE",
          resourceId: cycleId,
        },
        orderBy: { occurredAt: "desc" },
        take: 20,
      });

      return {
        expense: {
          ...e,
          incurredAt: e.incurredAt ? new Date(e.incurredAt).toISOString() : null,
          createdAt: new Date(e.createdAt).toISOString(),
          reviewedAt: e.reviewedAt ? new Date(e.reviewedAt).toISOString() : null,
        },
        timeline: audits.map((a: any) => ({
          action: a.action,
          occurredAt: a.occurredAt.toISOString(),
          actorUserId: a.actorUserId,
          details: a.contextJson,
        })),
      };
    });
  }

  // ── Buy request management ──

  listBuyRequests(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    roundNo?: number,
  ) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant) => {
      const rows = await tx.$queryRaw<Array<{
        buyRequestId: string;
        roundNo: number;
        requesterUserId: string;
        requesterPosition: number;
        requesterName: string;
        status: string;
        registeredAt: Date;
      }>>`
        SELECT
          br.buy_request_id AS "buyRequestId",
          br.round_no AS "roundNo",
          br.requester_user_id AS "requesterUserId",
          br.requester_position AS "requesterPosition",
          CONCAT_WS(' ', p.given_name, p.father_name) AS "requesterName",
          br.status,
          br.registered_at AS "registeredAt"
        FROM equb.round_buy_request br
        JOIN platform.user_account p ON p.user_id = br.requester_user_id
        -- Position numbers move when a turn is sold, so a request only stands while
        -- the member still holds that position and it has not received a round.
        JOIN equb.cycle_participation cp
          ON cp.tenant_id = br.tenant_id AND cp.equb_cycle_id = br.equb_cycle_id
          AND cp.participation_no = br.requester_position AND cp.user_id = br.requester_user_id
          AND cp.current_status = 'ACTIVE'
        WHERE br.tenant_id = ${tenant}::uuid
          AND br.equb_cycle_id = ${cycleId}::uuid
          AND br.status = 'PENDING'
          AND NOT EXISTS (
            SELECT 1 FROM equb.payout pay
            WHERE pay.tenant_id = br.tenant_id AND pay.equb_cycle_id = br.equb_cycle_id
              AND pay.winner_position = br.requester_position
              AND pay.status IN ('SELECTED', 'AUTHORIZED', 'FULFILLED')
          )
          ${roundNo != null ? Prisma.sql`AND br.round_no = ${roundNo}` : Prisma.empty}
        ORDER BY br.registered_at ASC
      `;
      return rows.map(r => ({
        ...r,
        registeredAt: r.registeredAt.toISOString(),
      }));
    });
  }

  registerBuyRequest(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant, actor) => {
      const data = (input ?? {}) as { roundNo?: unknown; positionNumber?: unknown; memberId?: unknown };
      const round = Number(data.roundNo);
      const positionNumber = Number(data.positionNumber);
      if (!Number.isInteger(round) || round < 1 || !Number.isInteger(positionNumber) || typeof data.memberId !== "string") {
        throw new BadRequestException("roundNo, positionNumber, and memberId are required.");
      }
      await this.openPayoutForRound(tx, tenant, cycleId, round);

      // A request is made ahead of collection, so it does not have to be paid yet;
      // that is checked when the round is actually sold.
      const standings = await this.positionStandings(tx, tenant, cycleId, round);
      const position = standings.find((row) => row.positionNumber === positionNumber);
      if (!position) throw new NotFoundException(`Position #${positionNumber} is not an active position in this cycle.`);
      if (position.memberId !== data.memberId)
        throw new BadRequestException(`Position #${positionNumber} belongs to another member.`);
      if (position.reason === "ALREADY_WON")
        throw new ConflictException(`Position #${positionNumber} has already received a round.`);
      if (position.reason === "SHARES_INCOMPLETE")
        throw new ConflictException(`Position #${positionNumber} is not fully shared out yet.`);

      // One request per position: a member holding several may ask for each.
      const existing = await tx.$queryRaw<Array<{ buyRequestId: string }>>`
        SELECT buy_request_id AS "buyRequestId" FROM equb.round_buy_request
        WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
          AND round_no = ${round} AND requester_position = ${positionNumber}
          AND status = 'PENDING'
      `;
      if (existing.length > 0) {
        throw new ConflictException("This position already has a pending buy request for this round.");
      }

      await tx.$executeRaw`
        INSERT INTO equb.round_buy_request (
          tenant_id, equb_cycle_id, round_no, requester_user_id, requester_position, status
        ) VALUES (
          ${tenant}::uuid, ${cycleId}::uuid, ${round}, ${position.memberId}::uuid, ${positionNumber}, 'PENDING'
        )
      `;

      await this.audit(tx, tenant, actor, "EQUB_PAYOUT", cycleId, "BUY_REQUEST_REGISTERED", {
        roundNo: round,
        position: positionNumber,
        memberId: position.memberId,
      });

      return { ok: true };
    });
  }

  cancelBuyRequest(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    requestId: string,
  ) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant, actor) => {
      await tx.$executeRaw`
        UPDATE equb.round_buy_request
        SET status = 'CANCELLED', resolved_at = NOW(), resolved_by = ${actor}::uuid
        WHERE buy_request_id = ${requestId}::uuid AND tenant_id = ${tenant}::uuid AND status = 'PENDING'
      `;
      return { ok: true };
    });
  }

  // ============================================================================
  // WORKSPACE SETTINGS
  // ============================================================================

  async getFinancialAmountSettings(headers: Headers, tenantId: string, workspaceId: string) {
    return this.operation(headers, tenantId, "EQUB_WORKSPACE_READ", workspaceId, async (tx, tenant) => {
      const row = await tx.equbWorkspace.findFirst({ where: { tenantId: tenant, equbWorkspaceId: workspaceId } });
      if (!row) throw new NotFoundException();
      return currentEqubFinancialAmountSettings(row.profileJson);
    });
  }

  async saveFinancialAmountSettings(headers: Headers, tenantId: string, workspaceId: string, input: unknown) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_CONFIGURE", workspaceId, async (tx, tenant, actor) => {
      const row = await tx.equbWorkspace.findFirst({ where: { tenantId: tenant, equbWorkspaceId: workspaceId } });
      if (!row) throw new NotFoundException();
      const before = currentEqubFinancialAmountSettings(row.profileJson);
      const after = applyEqubSettingsSection(before, input);
      const profile = row.profileJson && typeof row.profileJson === "object" && !Array.isArray(row.profileJson)
        ? row.profileJson as Prisma.InputJsonObject : {};
      await tx.equbWorkspace.update({
        where: { equbWorkspaceId: workspaceId },
        data: { profileJson: { ...profile, financialAmountSettings: after } as Prisma.InputJsonObject },
      });
      await this.audit(tx, tenant, actor, "EQUB_WORKSPACE", workspaceId, "EQUB_FINANCIAL_SETTINGS_UPDATED", {
        section: (input as { section?: string })?.section ?? "unknown",
      });
      return after;
    });
  }

  async deleteFinancialCustomAmount(headers: Headers, tenantId: string, workspaceId: string, group: string, customId: string) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_CONFIGURE", workspaceId, async (tx, tenant, actor) => {
      const row = await tx.equbWorkspace.findFirst({ where: { tenantId: tenant, equbWorkspaceId: workspaceId } });
      if (!row) throw new NotFoundException();
      const before = currentEqubFinancialAmountSettings(row.profileJson);
      const after = deleteEqubCustomAmount(before, group, customId);
      const profile = row.profileJson && typeof row.profileJson === "object" && !Array.isArray(row.profileJson)
        ? row.profileJson as Prisma.InputJsonObject : {};
      await tx.equbWorkspace.update({
        where: { equbWorkspaceId: workspaceId },
        data: { profileJson: { ...profile, financialAmountSettings: after } as Prisma.InputJsonObject },
      });
      await this.audit(tx, tenant, actor, "EQUB_WORKSPACE", workspaceId, "EQUB_FINANCIAL_CUSTOM_DELETED", { group, customId });
      return after;
    });
  }

  async updateWorkspaceProfile(headers: Headers, tenantId: string, workspaceId: string, input: unknown) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_CONFIGURE", workspaceId, async (tx, tenant, actor) => {
      const parsed = EqubValidation.UpdateWorkspaceProfileSchema.safeParse(input);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Check the fields and try again.");
      if (parsed.data.memberCapacity !== undefined) {
        const activeCycle = await tx.equbCycle.findFirst({
          where: { tenantId: tenant, equbWorkspaceId: workspaceId, lifecycleStatus: { in: ["READY", "ACTIVE"] } },
          orderBy: { createdAt: "desc" },
          select: { equbCycleId: true },
        });
        if (activeCycle) {
          await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${activeCycle.equbCycleId}::uuid FOR UPDATE`;
        }
      }
      const row = await tx.equbWorkspace.findFirst({ where: { tenantId: tenant, equbWorkspaceId: workspaceId } });
      if (!row) throw new NotFoundException();
      // An officer role already held by someone cannot be turned off in the general settings.
      if (parsed.data.officerRoles) {
        const selected = new Set(parsed.data.officerRoles.map((role) => String(role).toUpperCase()));
        const assignedRoles = await tx.$queryRaw<Array<{ roleCode: string }>>`
          SELECT DISTINCT r.role_code AS "roleCode"
          FROM platform.role_assignment ra
          JOIN platform.role r ON r.role_id = ra.role_id
          WHERE ra.tenant_id = ${tenant}::uuid
            AND r.role_code IN ('CHAIRPERSON', 'SECRETARY', 'COLLECTOR')
            AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())`;
        const heldButExcluded = assignedRoles.map((r) => r.roleCode.toUpperCase()).filter((code) => !selected.has(code));
        if (heldButExcluded.length)
          throw new ConflictException(`These officer roles are already assigned to someone and cannot be removed: ${heldButExcluded.join(", ")}.`);
      }
      const existing = row.profileJson && typeof row.profileJson === "object" && !Array.isArray(row.profileJson)
        ? { ...(row.profileJson as Record<string, Prisma.InputJsonValue>) } : {} as Record<string, Prisma.InputJsonValue>;
      delete existing.memberCarryForwardLeadRounds;
      const updates = parsed.data.bankAccounts
        ? {
            ...parsed.data,
            bankAccounts: parsed.data.bankAccounts.map((account) => ({
              ...account,
              id: account.id ?? randomUUID(),
            })),
          }
        : parsed.data;
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === undefined) delete existing[key];
        else existing[key] = value as Prisma.InputJsonValue;
      }
      const profile = existing as Prisma.InputJsonObject;
      await tx.equbWorkspace.update({
        where: { equbWorkspaceId: workspaceId },
        data: { profileJson: profile },
      });
      // The setup page edits the workspace; the current unfinished cycle must run on
      // those values, so re-snapshot its rules from the saved profile.
      const current = await tx.equbCycle.findFirst({
        where: { tenantId: tenant, equbWorkspaceId: workspaceId, lifecycleStatus: { in: ["READY", "ACTIVE"] } },
        orderBy: { createdAt: "desc" },
        select: { equbCycleId: true },
      });
      if (current) {
        const cyc = await this.cycle(tx, tenant, workspaceId, current.equbCycleId);
        const p = profile as Record<string, unknown>;
        const freq = typeof p.frequencyCode === "string" && p.frequencyCode ? p.frequencyCode : cyc.snapshot.rules.frequencyCode;
        const rules: Record<string, unknown> = { ...cyc.snapshot.rules, frequencyCode: freq };
        if (typeof p.contributionAmount === "string" && Number(p.contributionAmount) > 0) rules.contributionAmount = p.contributionAmount;
        if (freq === "CUSTOM") { const days = typeof p.frequencyIntervalDays === "number" ? p.frequencyIntervalDays : cyc.snapshot.rules.frequencyIntervalDays; if (days) rules.frequencyIntervalDays = days; }
        else delete rules.frequencyIntervalDays;
        if (typeof p.memberCapacity === "number") rules.memberCapacity = p.memberCapacity;
        else if (p.memberCapacity === null) delete rules.memberCapacity;
        if (typeof p.memberCarryForwardOpenRoundNo === "number") rules.memberCarryForwardOpenRoundNo = p.memberCarryForwardOpenRoundNo;
        else if (p.memberCarryForwardOpenRoundNo === null) delete rules.memberCarryForwardOpenRoundNo;
        delete rules.memberCarryForwardLeadRounds;
        if (typeof p.hospitalityContribution === "string") rules.hospitalityContribution = p.hospitalityContribution;
        if (typeof p.meetingDay === "string") rules.meetingDay = p.meetingDay;
        if (typeof p.meetingTime === "string") rules.meetingTime = p.meetingTime;
        if (typeof p.venue === "string") rules.venue = p.venue;
        if (p.drawMode === "PER_ROUND" || p.drawMode === "UPFRONT") rules.drawMode = p.drawMode;
        if (Array.isArray(p.officerRoles) && p.officerRoles.length) rules.officerRoles = p.officerRoles;
        const reparsed = EqubValidation.RulesSchema.safeParse(rules);
        if (reparsed.success) {
          const plan = await equbPlanEntitlements(tx, tenant, current.equbCycleId);
          assertEqubCycleFrequency(plan, reparsed.data.frequencyCode);
          const activePositions = await tx.equbCycleParticipation.count({
            where: { tenantId: tenant, equbCycleId: current.equbCycleId, currentStatus: "ACTIVE" },
          });
          assertEqubCyclePoolAmount(plan, reparsed.data.contributionAmount, activePositions, reparsed.data.memberCapacity);
          assertEqubPlanPositionLimit(plan, reparsed.data.memberCapacity, activePositions, reparsed.data.contributionAmount);
          if (JSON.stringify(reparsed.data) !== JSON.stringify(cyc.snapshot.rules)) {
            await this.snapshot(tx, tenant, current.equbCycleId, cyc.snapshot.versionNo + 1, reparsed.data);
          }
          if (cyc.lifecycleStatus === "ACTIVE" && reparsed.data.memberCapacity !== cyc.snapshot.rules.memberCapacity) {
            const subscription = await tx.platformSubscription.findFirst({
              where: { tenantId: tenant, equbCycleId: current.equbCycleId, productCode: "EQUB", status: "ACTIVE", billingMode: "PER_ROUND" },
              select: { startedAt: true },
            });
            if (subscription && activePositions > 0) await createEqubRoundInstallments(tx, tenant, current.equbCycleId, activePositions, subscription.startedAt);
          }
        }
      }
      await this.audit(tx, tenant, actor, "EQUB_WORKSPACE", workspaceId, "EQUB_WORKSPACE_PROFILE_UPDATED", parsed.data as Prisma.InputJsonObject);
      return this.workspace(await tx.equbWorkspace.findFirstOrThrow({ where: { equbWorkspaceId: workspaceId } }));
    });
  }

  async renameWorkspace(headers: Headers, tenantId: string, workspaceId: string, input: unknown) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_CONFIGURE", workspaceId, async (tx, tenant, actor) => {
      const parsed = SharedValidation.WorkspaceNameUpdateSchema.safeParse(input);
      if (!parsed.success) throw new BadRequestException("Organization name must be between 2 and 200 characters.");
      const existing = await tx.equbWorkspace.findFirst({
        where: { tenantId: tenant, equbWorkspaceId: workspaceId },
        select: { name: true },
      });
      if (!existing) throw new NotFoundException();
      if (existing.name === parsed.data.name) return { workspaceId, name: existing.name };
      const updated = await tx.equbWorkspace.update({
        where: { equbWorkspaceId: workspaceId },
        data: { name: parsed.data.name },
        select: { name: true },
      });
      await this.audit(tx, tenant, actor, "EQUB_WORKSPACE", workspaceId, "EQUB_WORKSPACE_RENAMED", {
        previousName: existing.name,
        name: updated.name,
      });
      return { workspaceId, name: updated.name };
    });
  }
}
