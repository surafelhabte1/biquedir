import { BadRequestException, ConflictException } from "@nestjs/common";
import { EdirValidation } from "@biquedir/validation";
import { Prisma } from "@biquedir/database";
import type { EdirContracts } from "@biquedir/contracts";
import { edirOperation, ownedWorkspace, audit } from "./edir-operation.js";
import {
  effectiveRules,
  registrationRules,
} from "../rules/registration-rules.js";
import { Authorization, Permissions } from "@biquedir/auth";
import { hasWorkspaceCapacity } from "./workspace-capacity.js";
import { generateOrganizationCode } from "../../platform/workspace-management/workspace-code.js";
export class EdirWorkspaceService {
  availableActions(headers: Headers, tenant: string, query: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_WORKSPACE_ACCESS",
      undefined,
      async (tx, _actor, tenantId, now, context) => {
        const parsed = EdirValidation.AvailableActionsQuery.safeParse(query);
        if (!parsed.success) throw new BadRequestException();
        const workspaceId = parsed.data.workspaceId;
        if (workspaceId) await ownedWorkspace(tx, tenantId, workspaceId);
        const actions: EdirContracts.AvailableActions = {
          readBylaws: false,
          manageBylaws: false,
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
        ] as const;
        for (const [key, permissionCode, scoped] of checks) {
          if (scoped && !workspaceId) continue;
          const person = permissionCode.startsWith("PERSON_");
          try {
            await Authorization.authorizeTenantOperation(
              context,
              {
                permissionCode,
                domainScope: person ? "SHARED" : "EDIR",
                ...(person ? {} : { productCode: "EDIR" as const }),
                ...(scoped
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
    return edirOperation(
      headers,
      tenant,
      "EDIR_WORKSPACE_READ",
      undefined,
      async (tx, _actor, tenantId, now) => {
        const rows = await tx.edirWorkspace.findMany({
          where: { tenantId },
          orderBy: { edirWorkspaceId: "asc" },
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
        return { workspaces, hasMore: rows.length > 20 };
      },
    );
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
            status: "SETUP",
            profileJson: parsed.data.profile,
          },
        }).catch((error: unknown) => {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw new ConflictException("An EDIR with this name or administrator phone number already exists.");
          }
          throw error;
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
