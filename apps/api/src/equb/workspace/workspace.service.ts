import { randomUUID } from "node:crypto";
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
  Prisma,
  type TenantTransaction,
} from "@biquedir/database";
import { EqubValidation, SharedValidation } from "@biquedir/validation";
import type { EqubContracts } from "@biquedir/contracts";
import {
  AuthenticationRequiredError,
  resolveAuthorizedRequest,
  resolveAuthenticatedTenantRequest,
} from "../../platform/identity-access/authenticated-request.js";
import type { AuthenticatedTenantContext } from "@biquedir/auth/tenant-context";
import { generateOrganizationCode } from "../../platform/workspace-management/workspace-code.js";

type ParticipantPositionRow = {
  cycleParticipationId: string;
  personId: string;
  participationNo: number;
  currentStatus: string;
  joinedAt: string | null;
  personName: string | null;
  phone: string | null;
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
            if (!SharedValidation.UuidSchema.safeParse(workspaceId).success)
              throw new BadRequestException();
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
      )
        throw new ConflictException(
          "The position or configuration version already exists.",
        );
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
  private audit(
    tx: TenantTransaction,
    tenantId: string,
    actor: string,
    resourceType: string,
    resourceId: string,
    action: string,
    contextJson: Prisma.InputJsonObject = {},
  ) {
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
        contextJson,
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
          ? { permissionCode, domainScope: "SHARED" }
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
          "PERSON_READ",
          ...(row.status === "ACTIVE"
            ? [
                "EQUB_TEMPLATE_CREATE",
                "EQUB_CYCLE_CREATE",
                "EQUB_CYCLE_CONFIGURE",
                "EQUB_PARTICIPATION_CREATE",
                "EQUB_CYCLE_ACTIVATE",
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
          throw new BadRequestException("EQUB and admin names must be 2–200 characters. Phone must use 09/07 plus 8 digits, or +2517/+2519 plus 8 digits. Description is optional and limited to 1000 characters.");
        }
        const value = parsed.data;
        const organizationCode = await generateOrganizationCode(tx, "EQUB");
        let row;
        try {
          row = await tx.equbWorkspace.create({
            data: {
              tenantId: tenant,
              name: value.name,
              organizationCode,
              profileJson: value.profile,
              status: "ACTIVE",
            },
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw new ConflictException("An EQUB with this name or administrator phone number already exists.");
          }
          throw error;
        }
        await this.audit(
          tx,
          tenant,
          actor,
          "EQUB_WORKSPACE",
          row.equbWorkspaceId,
          "EQUB_WORKSPACE_CREATED",
        );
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
    return {
      equbCycleId: row.equbCycleId,
      name: row.name,
      lifecycleStatus: row.lifecycleStatus,
      equbTemplateId: row.equbTemplateId ?? undefined,
      startsOn: row.startsOn?.toISOString().slice(0, 10),
      endsOn: row.endsOn?.toISOString().slice(0, 10),
      snapshot: { versionNo: snapshot.versionNo, rules: { ...rules, selectionMethod: rules.selectionMethod ?? snapshot.selectionMethod } },
    };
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
      async (tx, tenant) => {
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
        return {
          items: await Promise.all(
            rows
              .slice(0, page.limit)
              .map((row) =>
                this.cycle(tx, tenant, workspaceId, row.equbCycleId),
              ),
          ),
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
      (tx, tenant) => this.cycle(tx, tenant, workspaceId, cycleId),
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
      async (tx, tenant) => {
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        const [counts, contributions, payouts, expenses, reconciliation, events] = await Promise.all([
          tx.$queryRaw<Array<{ people: number; positions: number }>>`
            SELECT count(DISTINCT person_id)::int AS people, count(*)::int AS positions
            FROM equb.cycle_participation
            WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
              AND current_status = 'ACTIVE'`,
          tx.$queryRaw<Array<{ expected: string; collected: string; outstanding: string; missed: number }>>`
            WITH obligations AS (
              SELECT s.equb_obligation_id, s.amount, s.due_date, s.status,
                COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS collected
              FROM equb.contribution_schedule_item s
              JOIN finance.obligation_identity i ON i.obligation_identity_id = s.obligation_identity_id AND i.tenant_id = s.tenant_id
              LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = i.obligation_identity_id AND a.tenant_id = s.tenant_id
              LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = s.tenant_id
              WHERE s.tenant_id = ${tenant}::uuid AND s.equb_cycle_id = ${cycleId}::uuid
                AND s.status NOT IN ('CANCELLED','VOID')
              GROUP BY s.equb_obligation_id, s.amount, s.due_date, s.status
            )
            SELECT COALESCE(sum(amount),0)::text AS expected,
              COALESCE(sum(LEAST(collected, amount)),0)::text AS collected,
              COALESCE(sum(GREATEST(amount - collected, 0)),0)::text AS outstanding,
              count(*) FILTER (WHERE due_date < CURRENT_DATE AND collected < amount)::int AS missed
            FROM obligations`,
          tx.$queryRaw<Array<{ authorizedCount: number; fulfilledCount: number; authorizedAmount: string; fulfilledAmount: string }>>`
            WITH payout_totals AS (
              SELECT a.payout_authorization_id, a.authorized_amount,
                COALESCE(sum(f.fulfilled_amount) FILTER (WHERE f.status NOT IN ('REVERSED','CANCELLED')),0) AS fulfilled
              FROM equb.payout_authorization a
              LEFT JOIN equb.payout_fulfillment f ON f.payout_authorization_id = a.payout_authorization_id AND f.tenant_id = a.tenant_id
              WHERE a.tenant_id = ${tenant}::uuid AND a.equb_cycle_id = ${cycleId}::uuid
                AND a.status NOT IN ('REVERSED','CANCELLED','VOID')
              GROUP BY a.payout_authorization_id, a.authorized_amount
            )
            SELECT count(*)::int AS "authorizedCount", count(*) FILTER (WHERE fulfilled > 0)::int AS "fulfilledCount",
              COALESCE(sum(authorized_amount),0)::text AS "authorizedAmount", COALESCE(sum(fulfilled),0)::text AS "fulfilledAmount"
            FROM payout_totals`,
          tx.$queryRaw<Array<{ count: number; amount: string }>>`
            SELECT count(*)::int AS count, COALESCE(sum(amount),0)::text AS amount
            FROM equb.cycle_expense
            WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid AND status = 'RECORDED'`,
          tx.equbCycleReconciliation.findFirst({
            where: { tenantId: tenant, equbCycleId: cycleId },
            orderBy: { createdAt: "desc" },
            select: { status: true, discrepancyAmount: true },
          }),
          tx.auditAuditEvent.findMany({
            where: { tenantId: tenant, domain: { in: ["EQUB", "FINANCE"] }, OR: [
              { resourceId: cycleId },
              { contextJson: { path: ["cycleId"], equals: cycleId } },
            ] },
            orderBy: { occurredAt: "desc" }, take: 8,
            select: { action: true, occurredAt: true, resourceType: true },
          }),
        ]);
        const contribution = contributions[0];
        const payout = payouts[0];
        const expense = expenses[0];
        const currency = cycle.snapshot.rules.currency;
        return {
          cycle,
          participants: counts[0] ?? { people: 0, positions: 0 },
          contributions: { expectedAmount: contribution?.expected ?? "0", collectedAmount: contribution?.collected ?? "0", outstandingAmount: contribution?.outstanding ?? "0", missedCount: contribution?.missed ?? 0, currency },
          payouts: { authorizedCount: payout?.authorizedCount ?? 0, fulfilledCount: payout?.fulfilledCount ?? 0, authorizedAmount: payout?.authorizedAmount ?? "0", fulfilledAmount: payout?.fulfilledAmount ?? "0", currency },
          expenses: { count: expense?.count ?? 0, amount: expense?.amount ?? "0", currency },
          reconciliation: reconciliation ? { latestStatus: reconciliation.status, discrepancyAmount: reconciliation.discrepancyAmount?.toString() } : {},
          recentActivities: events.map(event => ({ action: event.action, occurredAt: event.occurredAt.toISOString(), resourceType: event.resourceType ?? undefined })),
        };
      },
    );
  }
  createCycle(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_CYCLE_CREATE",
      workspaceId,
      async (tx, tenant, actor, context) => {
        const value = this.parse(EqubValidation.CreateCycleSchema, input);
        let rules = value.rules;
        if (value.templateId) {
          // Reading/reusing template data requires its independent read authority.
          await Authorization.authorizeTenantOperation(
            context,
            {
              permissionCode: "EQUB_TEMPLATE_READ",
              productCode: "EQUB",
              domainScope: "EQUB",
              resourceType: "EQUB_WORKSPACE",
              resourceId: workspaceId,
            },
            new Date(),
            tx,
          );
          const template = await tx.equbTemplate.findFirst({
            where: {
              tenantId: tenant,
              equbWorkspaceId: workspaceId,
              equbTemplateId: value.templateId,
              status: "ACTIVE",
            },
          });
          if (!template) throw new NotFoundException();
          rules = this.parse(
            EqubValidation.RulesSchema,
            template.configurationJson,
          );
        }
        if (!rules) throw new BadRequestException();
        const row = await tx.equbCycle.create({
          data: {
            tenantId: tenant,
            equbWorkspaceId: workspaceId,
            name: value.name,
            equbTemplateId: value.templateId,
            lifecycleStatus: "DRAFT",
            startsOn: value.startsOn ? new Date(value.startsOn) : undefined,
            endsOn: value.endsOn ? new Date(value.endsOn) : undefined,
          },
        });
        await this.snapshot(tx, tenant, row.equbCycleId, 1, rules);
        await this.audit(
          tx,
          tenant,
          actor,
          "EQUB_CYCLE",
          row.equbCycleId,
          "EQUB_CYCLE_CREATED",
          { workspaceId, versionNo: 1 },
        );
        return this.cycle(tx, tenant, workspaceId, row.equbCycleId);
      },
    );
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
        if (locked.lifecycleStatus !== "DRAFT")
          throw new ConflictException("Only draft cycles can be configured.");
        const version = locked.snapshot.versionNo + 1;
        await this.snapshot(tx, tenant, cycleId, version, value.rules);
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
      async (tx, tenant, _actor, context) => {
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        const canReadPerson = await this.allowed(tx, context, "PERSON_READ");
        if (participationId) {
          if (!SharedValidation.UuidSchema.safeParse(participationId).success)
            throw new BadRequestException();
          const rows = await this.participantPositionRows(tx, tenant, cycleId, cycle.snapshot.rules.currency, canReadPerson, participationId);
          if (!rows[0]) throw new NotFoundException();
          return rows[0];
        }
        const page = this.parse(EqubValidation.ParticipantDirectorySchema, input);
        const rows = await this.participantPositionRows(tx, tenant, cycleId, cycle.snapshot.rules.currency, canReadPerson, undefined, page.search, page.status, page.payoutStatus, page.pageSize, (page.page - 1) * page.pageSize);
        return {
          items: rows,
          totalItems: rows[0]?.totalCount ?? 0,
          page: page.page,
          pageSize: page.pageSize,
        };
      },
    );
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
  ) {
    return tx.$queryRaw<ParticipantPositionRow[]>`
      WITH directory AS (SELECT cp.cycle_participation_id AS "cycleParticipationId",
        cp.person_id AS "personId", cp.participation_no AS "participationNo",
        cp.current_status AS "currentStatus",
        cp.joined_at::text AS "joinedAt",
        CASE WHEN ${canReadPerson}::boolean THEN COALESCE(NULLIF(p.display_name, ''), concat_ws(' ', p.given_name, p.father_name, p.grandfather_name)) END AS "personName",
        CASE WHEN ${canReadPerson}::boolean THEN p.phone END AS phone,
        CASE WHEN ${canReadPerson}::boolean THEN p.email END AS email,
        COALESCE(pos.positions, cp.participation_no::text) AS positions,
        COALESCE(r.role_name, 'Member') AS role,
        turn.turn_no AS "turnNo",
        COALESCE(contributions.expected, 0)::text AS "expectedContributions",
        COALESCE(contributions.recorded, 0)::text AS "recordedContributions",
        COALESCE(contributions.outstanding, 0)::text AS "outstandingAmount",
        COALESCE(payout.status, 'NOT_SCHEDULED') AS "payoutStatus",
        ${currency}::text AS currency
      FROM equb.cycle_participation cp
      JOIN platform.person p ON p.person_id = cp.person_id AND p.tenant_id = cp.tenant_id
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
          AND p2.person_id = cp.person_id AND p2.current_status = 'ACTIVE'
      ) pos ON true
      LEFT JOIN LATERAL (
        SELECT r.name AS role_name
        FROM platform.tenant_access ta
        JOIN platform.role_assignment ra ON ra.tenant_access_id = ta.tenant_access_id AND ra.tenant_id = ta.tenant_id
        JOIN platform.role r ON r.role_id = ra.role_id
        WHERE ta.tenant_id = cp.tenant_id AND ta.person_id = cp.person_id
          AND ta.access_status = 'ACTIVE'
          AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
        ORDER BY CASE WHEN r.role_code = 'CHAIRPERSON' THEN 1 WHEN r.role_code = 'SECRETARY' THEN 2 WHEN r.role_code = 'COLLECTOR' THEN 3 ELSE 4 END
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
            AND s.cycle_participation_id = cp.cycle_participation_id AND s.status NOT IN ('CANCELLED','VOID')
          GROUP BY s.equb_obligation_id, s.amount
        ) obligation
      ) contributions ON true
      LEFT JOIN LATERAL (
        SELECT CASE
          WHEN count(pa.payout_authorization_id) = 0 THEN CASE WHEN EXISTS (
            SELECT 1 FROM equb.turn_assignment ta WHERE ta.tenant_id = cp.tenant_id
              AND ta.equb_cycle_id = cp.equb_cycle_id AND ta.cycle_participation_id = cp.cycle_participation_id
              AND ta.status = 'ACTIVE'
          ) THEN 'ORDER_ASSIGNED' ELSE 'NOT_SCHEDULED' END
          WHEN sum(COALESCE(fulfillment.amount, 0)) >= sum(pa.authorized_amount) THEN 'PAID'
          WHEN sum(COALESCE(fulfillment.amount, 0)) > 0 THEN 'PARTIALLY_PAID'
          ELSE 'AUTHORIZED'
        END AS status
        FROM equb.payout_authorization pa
        LEFT JOIN LATERAL (
          SELECT COALESCE(sum(pf.fulfilled_amount) FILTER (WHERE pf.status NOT IN ('REVERSED','CANCELLED')), 0) AS amount
          FROM equb.payout_fulfillment pf WHERE pf.tenant_id = pa.tenant_id AND pf.payout_authorization_id = pa.payout_authorization_id
        ) fulfillment ON true
        WHERE pa.tenant_id = cp.tenant_id AND pa.equb_cycle_id = cp.equb_cycle_id
          AND pa.cycle_participation_id = cp.cycle_participation_id AND pa.status NOT IN ('REVERSED','CANCELLED','VOID')
      ) payout ON true
      WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
        AND (${participationId ?? null}::uuid IS NULL OR cp.cycle_participation_id = ${participationId ?? null}::uuid)
      )
      SELECT directory.*, count(*) OVER()::int AS "totalCount" FROM directory
      WHERE (${status} = 'ALL' OR directory."currentStatus" = ${status})
        AND (${payoutStatus} = 'ALL' OR directory."payoutStatus" = ${payoutStatus})
        AND (${search} = '' OR directory."cycleParticipationId"::text ILIKE '%' || ${search} || '%'
          OR directory."participationNo"::text ILIKE '%' || ${search} || '%'
          OR COALESCE(directory.positions, '') ILIKE '%' || ${search} || '%'
          OR COALESCE(directory.role, '') ILIKE '%' || ${search} || '%'
          OR (${canReadPerson}::boolean AND (COALESCE(directory."personName", '') ILIKE '%' || ${search} || '%'
            OR COALESCE(directory.phone, '') ILIKE '%' || ${search} || '%'
            OR COALESCE(directory.email, '') ILIKE '%' || ${search} || '%')))
      ORDER BY directory."cycleParticipationId" ASC LIMIT ${limit} OFFSET ${offset}`;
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
      await this.cycle(tx, tenant, workspaceId, cycleId);
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      if (cycle.lifecycleStatus !== "READY") throw new ConflictException("Positions can only be changed before the cycle is activated.");
      const participant = await tx.equbCycleParticipation.findFirst({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "ACTIVE" } });
      if (!participant) throw new NotFoundException();
      const hasFinancialRecords = await tx.equbContributionScheduleItem.count({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId } }) > 0
        || await tx.equbPayoutAuthorization.count({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId } }) > 0
        || await tx.equbTurnAssignment.count({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId } }) > 0;
      if (hasFinancialRecords) throw new ConflictException("A position with financial records cannot be reassigned.");
      const updated = await tx.equbCycleParticipation.update({ where: { cycleParticipationId: participationId }, data: { participationNo: value.participationNo } });
      await tx.equbParticipationHistory.create({ data: { tenantId: tenant, cycleParticipationId: participationId, status: updated.currentStatus, positionNo: updated.participationNo, effectiveAt: new Date(), changedByUserId: actor, reason: "Participation position updated before activation" } });
      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPATION_POSITION_UPDATED", { cycleId, participationNo: updated.participationNo });
      return { cycleParticipationId: updated.cycleParticipationId, participationNo: updated.participationNo, currentStatus: updated.currentStatus };
    });
  }
  deactivateParticipant(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, participationId: string) {
    return this.operation(headers, tenantId, "EQUB_PARTICIPATION_CREATE", workspaceId, async (tx, tenant, actor) => {
      if (!SharedValidation.UuidSchema.safeParse(participationId).success) throw new BadRequestException();
      await this.cycle(tx, tenant, workspaceId, cycleId);
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
      const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
      if (cycle.lifecycleStatus !== "READY") throw new ConflictException("Participants can only be deactivated before the cycle is activated.");
      const participant = await tx.equbCycleParticipation.findFirst({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId, currentStatus: "ACTIVE" } });
      if (!participant) throw new NotFoundException();
      const hasFinancialRecords = await tx.equbContributionScheduleItem.count({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId } }) > 0
        || await tx.equbPayoutAuthorization.count({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId } }) > 0
        || await tx.equbTurnAssignment.count({ where: { tenantId: tenant, equbCycleId: cycleId, cycleParticipationId: participationId } }) > 0;
      if (hasFinancialRecords) throw new ConflictException("A position with financial records cannot be deactivated.");
      const updated = await tx.equbCycleParticipation.update({ where: { cycleParticipationId: participationId }, data: { currentStatus: "WITHDRAWN" } });
      await tx.equbParticipationHistory.create({ data: { tenantId: tenant, cycleParticipationId: participationId, status: "WITHDRAWN", positionNo: participant.participationNo, effectiveAt: new Date(), changedByUserId: actor, reason: "Withdrawn before cycle activation" } });
      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPATION_DEACTIVATED", { cycleId, participationNo: participant.participationNo });
      return { cycleParticipationId: updated.cycleParticipationId, participationNo: updated.participationNo, currentStatus: updated.currentStatus };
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

      const nameParts = value.name.trim().split(/\s+/);
      const givenName = nameParts[0] || "";
      const fatherName = nameParts[1] || "";
      const grandfatherName = nameParts.slice(2).join(" ") || null;

      await tx.platformPerson.update({
        where: { personId: participant.personId },
        data: {
          displayName: value.name.trim(),
          givenName,
          fatherName,
          grandfatherName,
          phone: value.phone ? value.phone.trim() : null,
          email: value.email ? value.email.trim() : null,
        },
      });

      if (value.role) {
        const targetRoleCode = value.role.toUpperCase();
        const roleRecord = await tx.platformRole.findFirst({
          where: { tenantId: tenant, roleCode: targetRoleCode, status: "ACTIVE" },
        });
        if (roleRecord) {
          const tenantAccess = await tx.platformTenantAccess.findFirst({
            where: { tenantId: tenant, personId: participant.personId, accessStatus: "ACTIVE" },
          });
          if (tenantAccess) {
            const existingAssignment = await tx.platformRoleAssignment.findFirst({
              where: {
                tenantId: tenant,
                tenantAccessId: tenantAccess.tenantAccessId,
                effectiveFrom: { lte: new Date() },
                OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
              },
            });
            if (existingAssignment) {
              await tx.platformRoleAssignment.update({
                where: { roleAssignmentId: existingAssignment.roleAssignmentId },
                data: { roleId: roleRecord.roleId },
              });
            } else {
              await tx.platformRoleAssignment.create({
                data: {
                  tenantId: tenant,
                  userId: tenantAccess.userId,
                  tenantAccessId: tenantAccess.tenantAccessId,
                  roleId: roleRecord.roleId,
                  assignedByUserId: actor,
                },
              });
            }
          }
        }
      }

      await this.audit(tx, tenant, actor, "EQUB_PARTICIPATION", participationId, "EQUB_PARTICIPANT_PROFILE_UPDATED", {
        name: value.name,
        phone: value.phone,
        email: value.email,
        role: value.role,
      });

      return { success: true };
    });
  }
  enroll(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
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
        if (cycle.lifecycleStatus !== "READY")
          throw new ConflictException(
            "Only configured cycles accept participant setup.",
          );
        const person = await tx.platformPerson.findFirst({
          where: {
            tenantId: tenant,
            personId: value.personId,
            status: "ACTIVE",
          },
          select: { personId: true, phone: true },
        });
        if (!person) throw new NotFoundException();
        if (!person.phone) throw new BadRequestException("Add a valid phone number to this person's record before enrolling them.");
        const positionCount = await tx.equbCycleParticipation.count({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            currentStatus: "ACTIVE",
          },
        });
        if (
          cycle.snapshot.rules.memberCapacity !== undefined &&
          positionCount >= cycle.snapshot.rules.memberCapacity
        )
          throw new ConflictException(
            "The maximum participation-position capacity has been reached.",
          );
        if (
          !cycle.snapshot.rules.allowMultiplePositions &&
          (await tx.equbCycleParticipation.count({
            where: {
              tenantId: tenant,
              equbCycleId: cycleId,
              personId: value.personId,
              currentStatus: "ACTIVE",
            },
          }))
        )
          throw new ConflictException(
            "This cycle does not permit multiple positions for one person.",
          );
        const row = await tx.equbCycleParticipation.create({
          data: {
            tenantId: tenant,
            equbCycleId: cycleId,
            personId: value.personId,
            participationNo: value.participationNo,
            currentStatus: "ACTIVE",
          },
          select: {
            cycleParticipationId: true,
            personId: true,
            participationNo: true,
            currentStatus: true,
          },
        });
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
            personId: row.personId,
            participationNo: row.participationNo,
          },
        );
        return row;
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
        personId: true,
        participationNo: true,
        currentStatus: true,
        personRef: { select: { tenantId: true, status: true } },
      },
    });
    const reasons: string[] = [];
    const active = rows.filter((row) => row.currentStatus === "ACTIVE");
    if (cycle.lifecycleStatus !== "READY")
      reasons.push("Only a configured cycle can be activated.");
    if (active.length === 0)
      reasons.push("Enroll at least one valid participation position.");
    if (
      cycle.snapshot.rules.memberCapacity !== undefined &&
      active.length > cycle.snapshot.rules.memberCapacity
    )
      reasons.push("The maximum participation-position capacity is exceeded.");
    if (
      rows.some(
        (row) =>
          !["ACTIVE", "WITHDRAWN"].includes(row.currentStatus) ||
          row.currentStatus === "ACTIVE" && (row.participationNo <= 0 || row.personRef.tenantId !== tenant || row.personRef.status !== "ACTIVE"),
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
      new Set(active.map((row) => row.personId)).size !== active.length
    )
      reasons.push(
        "Multiple positions for one person are not permitted by this configuration.",
      );
    return {
      positionCount: active.length,
      maximumPositions: cycle.snapshot.rules.memberCapacity,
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
        // Lock enrolled Persons while checking eligibility so a concurrent status change cannot race activation.
        await tx.$queryRaw`SELECT p.person_id FROM platform.person p JOIN equb.cycle_participation cp ON cp.person_id=p.person_id AND cp.tenant_id=p.tenant_id WHERE cp.tenant_id=${tenant}::uuid AND cp.equb_cycle_id=${cycleId}::uuid ORDER BY p.person_id FOR SHARE OF p`;
        const checked = await this.readiness(tx, tenant, workspaceId, cycleId);
        if (!checked.ready)
          throw new ConflictException(checked.reasons.join(" "));
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        await tx.equbCycle.update({
          where: { equbCycleId: cycleId },
          data: { lifecycleStatus: "ACTIVE" },
        });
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
  ready(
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
        this.parse(EqubValidation.ReadyCycleSchema, input);
        await this.cycle(tx, tenant, workspaceId, cycleId);
        const result = await tx.equbCycle.updateMany({
          where: {
            tenantId: tenant,
            equbWorkspaceId: workspaceId,
            equbCycleId: cycleId,
            lifecycleStatus: "DRAFT",
          },
          data: { lifecycleStatus: "READY" },
        });
        if (result.count !== 1)
          throw new ConflictException("Only draft cycles can become ready.");
        await this.audit(
          tx,
          tenant,
          actor,
          "EQUB_CYCLE",
          cycleId,
          "EQUB_CYCLE_READY",
          { workspaceId },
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
      const frequencyIntervalDays = rules.frequencyIntervalDays || (frequencyCode === "WEEKLY" ? 7 : frequencyCode === "DAILY" ? 1 : 30);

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
        SELECT
          s.due_session_no AS "sessionNo",
          to_char(s.due_date, 'YYYY-MM-DD') AS "dueDate",
          COALESCE(sum(s.amount), 0)::text AS "expectedAmount",
          COALESCE(sum(a.allocated_amount) FILTER (WHERE pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0)::text AS "collectedAmount",
          GREATEST(COALESCE(sum(s.amount), 0) - COALESCE(sum(a.allocated_amount) FILTER (WHERE pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0), 0)::text AS "outstandingAmount",
          count(DISTINCT s.cycle_participation_id)::int AS "participantsCount",
          count(s.equb_obligation_id) FILTER (WHERE s.due_date < CURRENT_DATE AND (a.allocated_amount IS NULL OR a.allocated_amount < s.amount))::int AS "missedCount"
        FROM equb.contribution_schedule_item s
        JOIN finance.obligation_identity oi ON oi.obligation_identity_id = s.obligation_identity_id AND oi.tenant_id = s.tenant_id
        LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = oi.obligation_identity_id AND a.tenant_id = s.tenant_id
        LEFT JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = s.tenant_id
        WHERE s.tenant_id = ${tenant}::uuid AND s.equb_cycle_id = ${cycleId}::uuid
          AND s.status NOT IN ('CANCELLED','VOID')
        GROUP BY s.due_session_no, s.due_date
        ORDER BY s.due_session_no ASC, s.due_date ASC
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
      const current = await this.cycle(tx, tenant, workspaceId, cycleId);
      const nextVersion = current.snapshot.versionNo + 1;
      const updatedRules: EqubContracts.EqubRules = {
        ...current.snapshot.rules,
        contributionAmount: value.contributionAmount,
        frequencyCode: value.frequencyCode,
        frequencyIntervalDays: value.frequencyIntervalDays ?? current.snapshot.rules.frequencyIntervalDays,
      };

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
        
        // Get current period (mock for now - should be calculated from cycle start date and frequency)
        const currentPeriod = 3;
        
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
            per.display_name AS "winnerName",
            p.selected_at AS "selectedAt",
            p.selected_by AS "selectedBy",
            p.selection_method AS "selectionMethod",
            a.authorized_by AS "authorizedBy",
            a.authorized_at AS "authorizedAt",
            a.notes AS "authNotes",
            a.authorized,
            f.fulfilled_by AS "fulfilledBy",
            f.fulfilled_at AS "fulfilledAt",
            f.fulfilled,
            f.payment_method AS "paymentMethod",
            f.payment_reference AS "paymentReference",
            f.payment_evidence AS "paymentEvidence",
            f.notes AS "fulfillNotes"
          FROM equb.payout p
          LEFT JOIN platform.person per ON per.person_id = p.winner_member_id AND per.tenant_id = p.tenant_id
          LEFT JOIN equb.payout_authorization a ON a.payout_id = p.payout_id AND a.tenant_id = p.tenant_id
          LEFT JOIN equb.payout_fulfillment f ON f.payout_id = p.payout_id AND f.tenant_id = p.tenant_id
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
            amount: p.amount,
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
              paymentMethod: p.paymentMethod as "CASH" | "BANK_TRANSFER" | "MOBILE_MONEY",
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
          amount: cycle.snapshot.rules.contributionAmount,
          currency: cycle.snapshot.rules.currency,
        };
      },
    );
  }

  eligiblePositions(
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
        // Get all active participants with their positions
        const positions = await tx.$queryRaw<Array<{
          positionNumber: number;
          memberId: string;
          memberName: string;
          hasReceived: boolean;
        }>>`
          SELECT 
            cp.participation_no AS "positionNumber",
            cp.person_id AS "memberId",
            COALESCE(p.display_name, CONCAT_WS(' ', p.given_name, p.father_name)) AS "memberName",
            EXISTS(
              SELECT 1 FROM equb.payout pay
              WHERE pay.tenant_id = cp.tenant_id
                AND pay.equb_cycle_id = cp.equb_cycle_id
                AND pay.winner_member_id = cp.person_id
                AND pay.winner_position = cp.participation_no
                AND pay.status IN ('FULFILLED', 'AUTHORIZED')
            ) AS "hasReceived"
          FROM equb.cycle_participation cp
          JOIN platform.person p ON p.person_id = cp.person_id AND p.tenant_id = cp.tenant_id
          WHERE cp.tenant_id = ${tenant}::uuid
            AND cp.equb_cycle_id = ${cycleId}::uuid
            AND cp.current_status = 'ACTIVE'
          ORDER BY cp.participation_no
        `;
        
        return positions.map(p => ({
          positionNumber: p.positionNumber,
          memberId: p.memberId,
          memberName: p.memberName,
          isEligible: !p.hasReceived,
          reason: p.hasReceived ? "Already received payout this cycle" : undefined,
        }));
      },
    );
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
            per.display_name AS "memberName",
            p.amount::text,
            p.status,
            p.selected_at AS "selectedAt",
            p.selected_by AS "selectedBy",
            p.selection_method AS "selectionMethod",
            a.authorized_by AS "authorizedBy",
            a.authorized_at AS "authorizedAt",
            a.authorized,
            a.notes AS "authNotes",
            f.fulfilled_by AS "fulfilledBy",
            f.fulfilled_at AS "fulfilledAt",
            f.fulfilled,
            f.payment_method AS "paymentMethod",
            f.payment_reference AS "paymentReference",
            f.payment_evidence AS "paymentEvidence",
            f.notes AS "fulfillNotes"
          FROM equb.payout p
          JOIN platform.person per ON per.person_id = p.winner_member_id AND per.tenant_id = p.tenant_id
          LEFT JOIN equb.payout_authorization a ON a.payout_id = p.payout_id AND a.tenant_id = p.tenant_id
          LEFT JOIN equb.payout_fulfillment f ON f.payout_id = p.payout_id AND f.tenant_id = p.tenant_id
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
            paymentMethod: h.paymentMethod as "CASH" | "BANK_TRANSFER" | "MOBILE_MONEY",
            reference: h.paymentReference || undefined,
            evidence: h.paymentEvidence || undefined,
            notes: h.fulfillNotes || undefined,
          } : undefined,
        }));
      },
    );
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
        const cycle = await this.cycle(tx, tenant, workspaceId, cycleId);
        const data = input as { positionNumber: number; memberId: string };
        
        const currentPeriod = 3; // TODO: Calculate from cycle
        
        // Check if payout already exists for this period
        const existing = await tx.$queryRaw<Array<{ payoutId: string }>>`
          SELECT payout_id AS "payoutId"
          FROM equb.payout
          WHERE tenant_id = ${tenant}::uuid
            AND equb_cycle_id = ${cycleId}::uuid
            AND period = ${currentPeriod}
          FOR UPDATE
        `;
        
        const person = await tx.platformPerson.findFirst({
          where: { tenantId: tenant, personId: data.memberId },
          select: { displayName: true, givenName: true, fatherName: true },
        });
        
        if (!person) throw new NotFoundException("Member not found");
        
        const memberName = person.displayName || `${person.givenName} ${person.fatherName}`.trim();
        
        if (existing.length > 0) {
          // Update existing payout
          await tx.$executeRaw`
            UPDATE equb.payout
            SET winner_position = ${data.positionNumber},
                winner_member_id = ${data.memberId}::uuid,
                selected_at = NOW(),
                selected_by = ${actor},
                selection_method = 'RANDOM_DRAW',
                status = 'SELECTED',
                updated_at = NOW()
            WHERE payout_id = ${existing[0].payoutId}::uuid
              AND tenant_id = ${tenant}::uuid
          `;
        } else {
          // Create new payout
          await tx.$executeRaw`
            INSERT INTO equb.payout (
              tenant_id, equb_cycle_id, period, amount, status,
              winner_position, winner_member_id, selected_at, selected_by, selection_method
            ) VALUES (
              ${tenant}::uuid, ${cycleId}::uuid, ${currentPeriod}, ${cycle.snapshot.rules.contributionAmount}::decimal, 'SELECTED',
              ${data.positionNumber}, ${data.memberId}::uuid, NOW(), ${actor}, 'RANDOM_DRAW'
            )
          `;
        }
        
        await this.audit(tx, tenant, actor, "EQUB_PAYOUT", cycleId, "PAYOUT_WINNER_SELECTED", {
          period: currentPeriod,
          position: data.positionNumber,
          memberId: data.memberId,
        });
        
        return this.currentPayout(headers, tenantId, workspaceId, cycleId);
      },
    );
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
        const data = input as { approved: boolean; notes?: string };
        const currentPeriod = 3;
        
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
          INSERT INTO equb.payout_authorization (
            tenant_id, payout_id, authorized, authorized_by, authorized_at, notes
          ) VALUES (
            ${tenant}::uuid, ${payoutId}::uuid, ${data.approved}, ${actor}, NOW(), ${data.notes || null}
          )
          ON CONFLICT (tenant_id, payout_id) 
          DO UPDATE SET 
            authorized = ${data.approved},
            authorized_by = ${actor},
            authorized_at = NOW(),
            notes = ${data.notes || null}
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
        const data = input as { 
          paymentMethod: "CASH" | "BANK_TRANSFER" | "MOBILE_MONEY";
          reference?: string;
          evidence?: string;
          notes?: string;
        };
        const currentPeriod = 3;
        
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
          INSERT INTO equb.payout_fulfillment (
            tenant_id, payout_id, fulfilled, fulfilled_by, fulfilled_at, 
            payment_method, payment_reference, payment_evidence, notes
          ) VALUES (
            ${tenant}::uuid, ${payoutId}::uuid, true, ${actor}, NOW(),
            ${data.paymentMethod}::text, ${data.reference || null}, ${data.evidence || null}, ${data.notes || null}
          )
          ON CONFLICT (tenant_id, payout_id)
          DO UPDATE SET
            fulfilled = true,
            fulfilled_by = ${actor},
            fulfilled_at = NOW(),
            payment_method = ${data.paymentMethod}::text,
            payment_reference = ${data.reference || null},
            payment_evidence = ${data.evidence || null},
            notes = ${data.notes || null}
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
}
