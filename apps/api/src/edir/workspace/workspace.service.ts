import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { EdirValidation } from "@biquedir/validation";
import { Prisma, withTenantTransaction } from "@biquedir/database";
import type { EdirContracts } from "@biquedir/contracts";
import { edirOperation, ownedWorkspace, audit } from "./edir-operation.js";
import {
  effectiveRules,
  registrationRules,
  utcDayStart,
} from "../rules/registration-rules.js";
import { Authorization, Permissions, TenantContext, authorizedProductWorkspaces } from "@biquedir/auth";
import { AuthenticationRequiredError, resolveAuthenticatedTenantRequest } from "../../platform/identity-access/authenticated-request.js";
import { hasWorkspaceCapacity } from "./workspace-capacity.js";
import { generateOrganizationCode } from "../../platform/workspace-management/workspace-code.js";
export class EdirWorkspaceService {
  availableActions(headers: Headers, tenant: string, query: unknown) {
    const parsed = EdirValidation.AvailableActionsQuery.safeParse(query);
    if (!parsed.success) throw new BadRequestException();
    const workspaceId = parsed.data.workspaceId;
    return edirOperation(
      headers,
      tenant,
      "EDIR_WORKSPACE_ACCESS",
      workspaceId,
      async (tx, _actor, tenantId, now, context) => {
        if (workspaceId) await ownedWorkspace(tx, tenantId, workspaceId);
        const actions: EdirContracts.AvailableActions = {
          readBylaws: false,
          manageBylaws: false,
          readContributions: false,
          configureContributionSchedule: false,
          recordContributions: false,
          readFamily: false,
          manageFamily: false,
          readWorkspaces: false,
          establish: false,
          configure: false,
          readMembers: false,
          register: false,
          updateMembers: false,
          findPerson: false,
          createPerson: false,
          readMeetings: false,
          manageMeetings: false,
          readGovernance: false,
          manageGovernance: false,
        };
        const checks = [
          ["readWorkspaces", "EDIR_WORKSPACE_READ", false],
          ["establish", "EDIR_WORKSPACE_CREATE", false],
          ["configure", "EDIR_RULES_CONFIGURE", true],
          ["readMembers", "EDIR_MEMBERSHIP_READ", true],
          ["register", "EDIR_MEMBERSHIP_CREATE", true],
          ["updateMembers", "EDIR_MEMBERSHIP_UPDATE", true],
          ["findPerson", "PERSON_READ", false],
          ["createPerson", "PERSON_CREATE", false],
          ["readFamily", "EDIR_FAMILY_READ", true],
          ["manageFamily", "EDIR_FAMILY_MANAGE", true],
          ["readBylaws", "EDIR_BYLAW_READ", true],
          ["manageBylaws", "EDIR_BYLAW_MANAGE", true],
          ["readContributions", "EDIR_CONTRIBUTION_READ", true],
          ["configureContributionSchedule", "EDIR_CONTRIBUTION_CONFIGURE", true],
          ["recordContributions", "EDIR_CONTRIBUTION_RECORD", true],
          ["readMeetings", "EDIR_MEETING_READ", true],
          ["manageMeetings", "EDIR_MEETING_MANAGE", true],
          ["readGovernance", "EDIR_GOVERNANCE_READ", true],
          ["manageGovernance", "EDIR_GOVERNANCE_MANAGE", true],
        ] as const;
        for (const [key, permissionCode, scoped] of checks) {
          if (scoped && !workspaceId) continue;
          const person = permissionCode.startsWith("PERSON_");
          const scopedToWorkspace = scoped || key === "readWorkspaces" || (person && !!workspaceId);
          try {
            await Authorization.authorizeTenantOperation(
              context,
              {
                permissionCode,
                domainScope: person && !workspaceId ? "SHARED" : "EDIR",
                ...(person && !workspaceId ? {} : { productCode: "EDIR" as const }),
                ...(scopedToWorkspace
                  ? { resourceType: "EDIR_WORKSPACE", resourceId: workspaceId }
                  : {}),
              },
              now,
              tx,
            );
            actions[key] = true;
          } catch (error) {
            if (!(error instanceof Permissions.AuthorizationDeniedError))
              throw error;
          }
        }
        if (actions.establish)
          actions.establish = await hasWorkspaceCapacity(tx, tenantId, now);
        return actions;
      },
    );
  }
  list(headers: Headers, tenant: string) {
    const now = new Date();
    return resolveAuthenticatedTenantRequest(headers, tenant, now).then(({ authUserId, tenant: context }) =>
      withTenantTransaction(context.tenantId, async (tx) => {
        const tenantId = context.tenantId;
        const account = await tx.platformUserAccount.findUnique({ where: { userId: context.userId }, select: { authUserId: true, accountStatus: true } });
        const activeTenant = await tx.platformTenant.findFirst({ where: { tenantId, lifecycleStatus: "ACTIVE" }, select: { tenantId: true } });
        if (!activeTenant || account?.accountStatus !== "ACTIVE" || account.authUserId !== authUserId) throw new Permissions.AuthorizationDeniedError();
        const authorized = await authorizedProductWorkspaces(context, "EDIR", "EDIR_WORKSPACE_READ", now, tx);
        const ids = authorized.map(({ workspaceId }) => workspaceId);
        const serverDate = now.toISOString().slice(0, 10);
        const serverNow = now.toISOString();
        if (!ids.length) return { workspaces: [], hasMore: false, serverDate, serverNow };
        const rows = await tx.edirWorkspace.findMany({
          where: { tenantId, edirWorkspaceId: { in: ids } },
          orderBy: [{ createdAt: "desc" }, { edirWorkspaceId: "asc" }],
          take: 21,
        });
        const workspaces: EdirContracts.Workspace[] = [];
        for (const row of rows.slice(0, 20)) {
          const parsedProfile = EdirValidation.WorkspaceProfileSchema.safeParse(row.profileJson);
          const rule = await effectiveRules(
            tx,
            tenantId,
            row.edirWorkspaceId,
            now,
          );
          workspaces.push({
            workspaceId: row.edirWorkspaceId,
            name: row.name,
            organizationCode: row.organizationCode ?? undefined,
            status: row.status,
            profile: parsedProfile.success ? parsedProfile.data : {},
            rule: rule
              ? {
                  version: rule.versionNo,
                  effectiveFrom: rule.effectiveFrom.toISOString(),
                  status: rule.status,
                  payload:
                    rule.rulePayload as unknown as EdirContracts.RegistrationRules,
                }
              : null,
          });
        }
        return { workspaces, hasMore: rows.length > 20, serverDate, serverNow };
      }),
    ).catch((error: unknown) => {
      if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
      if (error instanceof Permissions.AuthorizationDeniedError || error instanceof TenantContext.TenantContextResolutionError) throw new ForbiddenException();
      throw error;
    });
  }
  create(headers: Headers, tenant: string, body: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_WORKSPACE_CREATE",
      undefined,
      async (tx, actor, tenantId, now) => {
        const parsed = EdirValidation.WorkspaceCreate.safeParse(body);
        if (!parsed.success) {
          throw new BadRequestException("EDIR and admin names must be 2–200 characters. Phone must use 09/07 plus 8 digits, or +2517/+2519 plus 8 digits. Description is optional and limited to 1000 characters.");
        }
        // Transaction-local lock serializes all creation requests for this tenant.
        // A hash collision only causes extra serialization, never extra authority.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"EDIR_WORKSPACE:" + tenantId}, 0))::text`;
        if (!(await hasWorkspaceCapacity(tx, tenantId, now)))
          throw new ConflictException("EDIR workspace capacity exhausted.");
        const organizationCode = await generateOrganizationCode(tx, "EDIR");
        const row = await tx.edirWorkspace.create({
          data: {
            tenantId,
            name: parsed.data.name,
            organizationCode,
            status: "ACTIVE",
            profileJson: parsed.data.profile,
          },
        }).catch((error: unknown) => {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw new ConflictException("An EDIR with this name or administrator phone number already exists.");
          }
          throw error;
        });
        await tx.edirRuleVersion.create({
          data: {
            tenantId,
            edirWorkspaceId: row.edirWorkspaceId,
            versionNo: 1,
            effectiveFrom: utcDayStart(now),
            status: "ACTIVE",
            rulePayload: registrationRules as unknown as Prisma.InputJsonValue,
            createdByUserId: actor,
          },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_WORKSPACE",
          row.edirWorkspaceId,
          "EDIR_WORKSPACE_CREATED",
        );
        return {
          workspaceId: row.edirWorkspaceId,
          name: row.name,
          organizationCode: row.organizationCode ?? undefined,
          status: row.status,
          profile: parsed.data.profile,
          rule: null,
        };
      },
    );
  }
  configure(
    headers: Headers,
    tenant: string,
    workspaceId: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_RULES_CONFIGURE",
      workspaceId,
      async (tx, actor, tenantId, now) => {
        const parsed = EdirValidation.InitialRules.safeParse(body);
        if (!parsed.success) throw new BadRequestException();
        const effectiveFrom = new Date(
          `${parsed.data.effectiveDate}T00:00:00.000Z`,
        );
        if (effectiveFrom > now)
          throw new BadRequestException(
            "Initial configuration must already be effective.",
          );
        await ownedWorkspace(tx, tenantId, workspaceId);
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspaceId}::uuid FOR UPDATE`;
        const workspace = await ownedWorkspace(tx, tenantId, workspaceId);
        if (
          workspace.status !== "SETUP" ||
          (await tx.edirRuleVersion.count({
            where: { tenantId, edirWorkspaceId: workspaceId },
          }))
        )
          throw new ConflictException(
            "Initial configuration already exists or workspace is not in setup.",
          );
        const rule = await tx.edirRuleVersion.create({
          data: {
            tenantId,
            edirWorkspaceId: workspaceId,
            versionNo: 1,
            effectiveFrom,
            status: "ACTIVE",
            rulePayload:
              registrationRules as unknown as import("@biquedir/database").Prisma.InputJsonValue,
            createdByUserId: actor,
          },
        });
        await tx.edirWorkspace.update({
          where: { edirWorkspaceId: workspaceId },
          data: { status: "ACTIVE", updatedAt: now },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_RULE_VERSION",
          rule.edirRuleVersionId,
          "EDIR_INITIAL_RULES_ESTABLISHED",
        );
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_WORKSPACE",
          workspaceId,
          "EDIR_WORKSPACE_ACTIVATED",
        );
        return {
          version: 1,
          effectiveFrom: effectiveFrom.toISOString(),
          status: "ACTIVE",
          payload: registrationRules,
        };
      },
    );
  }
}
