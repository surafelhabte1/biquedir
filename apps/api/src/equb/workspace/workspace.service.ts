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
import { EqubValidation, SharedValidation } from "@biquedir/validation";
import type { EqubContracts } from "@biquedir/contracts";
import {
  AuthenticationRequiredError,
  resolveAuthorizedRequest,
} from "../../platform/identity-access/authenticated-request.js";
import type { AuthenticatedTenantContext } from "@biquedir/auth/tenant-context";
import { generateOrganizationCode } from "../../platform/workspace-management/workspace-code.js";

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
    return this.operation(
      headers,
      tenantId,
      "EQUB_WORKSPACE_READ",
      undefined,
      async (tx, tenant, _actor, context) => {
        const page = this.parse(EqubValidation.PageSchema, input);
        const rows = await tx.equbWorkspace.findMany({
          where: {
            tenantId: tenant,
            ...(page.cursor ? { equbWorkspaceId: { gt: page.cursor } } : {}),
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
      },
    );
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
        selectionMethod: rules.selectionMethod,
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
      snapshot.selectionMethod !== rules.selectionMethod ||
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
      snapshot: { versionNo: snapshot.versionNo, rules },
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
      async (tx, tenant) => {
        await this.cycle(tx, tenant, workspaceId, cycleId);
        if (participationId) {
          if (!SharedValidation.UuidSchema.safeParse(participationId).success)
            throw new BadRequestException();
          const row = await tx.equbCycleParticipation.findFirst({
            where: {
              tenantId: tenant,
              equbCycleId: cycleId,
              cycleParticipationId: participationId,
            },
            select: {
              cycleParticipationId: true,
              personId: true,
              participationNo: true,
              currentStatus: true,
            },
          });
          if (!row) throw new NotFoundException();
          return row;
        }
        const page = this.parse(EqubValidation.PageSchema, input);
        const rows = await tx.equbCycleParticipation.findMany({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            ...(page.cursor
              ? { cycleParticipationId: { gt: page.cursor } }
              : {}),
          },
          orderBy: { cycleParticipationId: "asc" },
          take: page.limit + 1,
          select: {
            cycleParticipationId: true,
            personId: true,
            participationNo: true,
            currentStatus: true,
          },
        });
        return {
          items: rows.slice(0, page.limit),
          nextCursor:
            rows.length > page.limit
              ? rows[page.limit - 1].cycleParticipationId
              : undefined,
        };
      },
    );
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
          select: { personId: true },
        });
        if (!person) throw new NotFoundException();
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
          row.currentStatus !== "ACTIVE" ||
          row.participationNo <= 0 ||
          row.personRef.tenantId !== tenant ||
          row.personRef.status !== "ACTIVE",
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
}
