import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@biquedir/database";
import { EdirValidation, SharedValidation } from "@biquedir/validation";
import type { EdirContracts } from "@biquedir/contracts";
import {
  edirOperation,
  ownedWorkspace,
  audit,
} from "../workspace/edir-operation.js";
import {
  effectiveRules,
  assertRegistrationRules,
} from "../rules/registration-rules.js";
import { OFFICER_ROLES, isOfficerRole, setOfficerRole, splitFullName } from "../../platform/roles/officer-roles.js";
const fields = {
  edirMembershipId: true,
  edirWorkspaceId: true,
  userId: true,
  memberNumber: true,
  memberRole: true,
  currentStatus: true,
  joinDate: true,
  userRef: {
    select: {
      givenName: true,
      fatherName: true,
      grandfatherName: true,
    },
  },
} as const;
const editableFields = {
  ...fields,
  userRef: {
    select: {
      ...fields.userRef.select,
      phone: true,
      alternatePhone: true,
      email: true,
      identityType: true,
      identityValue: true,
    },
  },
} as const;
function dto(
  row:
    | Prisma.EdirMembershipGetPayload<{ select: typeof fields }>
    | Prisma.EdirMembershipGetPayload<{ select: typeof editableFields }>,
): EdirContracts.Membership {
  return {
    membershipId: row.edirMembershipId,
    workspaceId: row.edirWorkspaceId,
    userId: row.userId,
    memberNumber: row.memberNumber,
    status: row.currentStatus,
    role: row.memberRole as EdirContracts.Membership["role"],
    joinDate: row.joinDate.toISOString().slice(0, 10),
    person: row.userRef,
  };
}
function dtoForActor(
  row:
    | Prisma.EdirMembershipGetPayload<{ select: typeof fields }>
    | Prisma.EdirMembershipGetPayload<{ select: typeof editableFields }>,
  actorId: string,
): EdirContracts.Membership {
  return { ...dto(row), canEdit: row.userId !== actorId || !isOfficerRole(row.memberRole) };
}
export class EdirMembershipService {
  list(headers: Headers, tenant: string, workspace: string, query: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_READ",
      workspace,
      async (tx, actor, tenantId, now) => {
        const edirWorkspace = await ownedWorkspace(tx, tenantId, workspace);
        // Older EDIR registrations may have an administrator on the workspace
        // profile but no Secretary membership row. Keep that initial admin in
        // the register just like members added later.
        const profile = edirWorkspace.profileJson;
        const administrator = profile && typeof profile === "object" && !Array.isArray(profile)
          ? (profile as Record<string, unknown>).administrator
          : undefined;
        const administratorPhone = administrator && typeof administrator === "object" && !Array.isArray(administrator)
          ? (administrator as Record<string, unknown>).phone
          : undefined;
        if (typeof administratorPhone === "string" && administratorPhone.trim()) {
          await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
          const [administratorAccount] = await tx.$queryRaw<Array<{ userId: string; givenName: string; fatherName: string | null; grandfatherName: string | null }>>`
            SELECT user_id AS "userId", given_name AS "givenName", father_name AS "fatherName", grandfather_name AS "grandfatherName"
              FROM platform.user_account
             WHERE account_status = 'ACTIVE'
               AND platform.normalize_phone(phone) = platform.normalize_phone(${administratorPhone})
             LIMIT 1
             FOR UPDATE`;
          if (administratorAccount) {
            const fullName = typeof (administrator as Record<string, unknown>).name === "string"
              ? (administrator as Record<string, unknown>).name as string
              : "";
            const nameParts = fullName ? splitFullName(fullName) : null;
            if (nameParts && (
              administratorAccount.givenName !== nameParts.givenName ||
              administratorAccount.fatherName !== nameParts.fatherName ||
              administratorAccount.grandfatherName !== nameParts.grandfatherName
            )) {
              await tx.platformUserAccount.update({
                where: { userId: administratorAccount.userId },
                data: nameParts,
              });
            }
            const existingSecretaryMembership = await tx.edirMembership.findFirst({
              where: { tenantId, edirWorkspaceId: workspace, userId: administratorAccount.userId },
              select: { edirMembershipId: true, memberRole: true },
            });
            if (existingSecretaryMembership) {
              if (existingSecretaryMembership.memberRole !== "SECRETARY") {
                await tx.edirMembership.update({
                  where: { edirMembershipId: existingSecretaryMembership.edirMembershipId },
                  data: { memberRole: "SECRETARY" },
                });
              }
            } else {
              const existingAccess = await tx.platformTenantAccess.findFirst({
                where: { tenantId, userId: administratorAccount.userId, accessStatus: "ACTIVE", effectiveTo: null },
                select: { tenantAccessId: true },
              });
              if (!existingAccess) {
                await tx.platformTenantAccess.create({
                  data: { tenantId, userId: administratorAccount.userId, accessStatus: "ACTIVE", grantedByUserId: actor },
                });
              }
              const currentMemberCount = await tx.edirMembership.count({
                where: { tenantId, edirWorkspaceId: workspace },
              });
              const currentWorkspace = await tx.edirWorkspace.findFirst({
                where: { tenantId, edirWorkspaceId: workspace },
                select: { lastMemberNumber: true },
              });
              const memberNumber = currentMemberCount === 0 && (currentWorkspace?.lastMemberNumber ?? 0n) > 0n
                ? "1"
                : (await tx.edirWorkspace.update({
                    where: { edirWorkspaceId: workspace },
                    data: { lastMemberNumber: { increment: 1n } },
                    select: { lastMemberNumber: true },
                  })).lastMemberNumber.toString();
              const secretaryMembership = await tx.edirMembership.create({
                data: {
                  tenantId,
                  edirWorkspaceId: workspace,
                  userId: administratorAccount.userId,
                  memberNumber,
                  memberRole: "SECRETARY",
                  currentStatus: "ACTIVE",
                  joinDate: new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`),
                },
                select: { edirMembershipId: true },
              });
              await tx.edirMembershipHistory.create({
                data: {
                  tenantId,
                  edirMembershipId: secretaryMembership.edirMembershipId,
                  status: "ACTIVE",
                  effectiveFrom: new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`),
                  changedByUserId: actor,
                },
              });
              await audit(tx, tenantId, actor, "EDIR_MEMBERSHIP", secretaryMembership.edirMembershipId, "EDIR_INITIAL_SECRETARY_MEMBERSHIP_RECORDED", {
                memberNumber,
                source: "workspace administrator profile",
              });
            }
          }
        }
        const parsed = EdirValidation.MembershipList.safeParse(query);
        if (!parsed.success) throw new BadRequestException();
        const where: Prisma.EdirMembershipWhereInput = {
          tenantId,
          edirWorkspaceId: workspace,
        };
        if (parsed.data.after) {
          const cursor = await tx.edirMembership.findFirst({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              edirMembershipId: parsed.data.after,
            },
            select: { createdAt: true },
          });
          if (!cursor) throw new BadRequestException();
          where.OR = [
            { createdAt: { lt: cursor.createdAt } },
            {
              createdAt: cursor.createdAt,
              edirMembershipId: { lt: parsed.data.after },
            },
          ];
        }
        const rows = await tx.edirMembership.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { edirMembershipId: "desc" }],
          take: parsed.data.limit + 1,
          select: fields,
        });
        const visibleRows = rows.slice(0, parsed.data.limit);
        const visibleUserIds = visibleRows.map((row) => row.userId);
        const assignedOffices = visibleUserIds.length
          ? await tx.platformRoleAssignment.findMany({
              where: {
                tenantId,
                userId: { in: visibleUserIds },
                effectiveFrom: { lte: new Date() },
                OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
                AND: [
                  { OR: [{ domainScope: "EDIR" }, { domainScope: null }] },
                  { OR: [{ resourceType: null }, { resourceType: "EDIR_WORKSPACE", resourceId: workspace }] },
                ],
                roleRef: { roleCode: { in: ["SECRETARY", "COLLECTOR", "CHAIRPERSON"] }, status: "ACTIVE" },
              },
              select: { userId: true, roleRef: { select: { roleCode: true } } },
            })
          : [];
        const assignedRoleByUser = new Map(assignedOffices.map((assignment) => [assignment.userId, assignment.roleRef.roleCode]));
        const memberships = await Promise.all(visibleRows.map(async (row) => {
          const assignedRole = assignedRoleByUser.get(row.userId);
          // Earlier registrations saved the officer grant but left member_role
          // at its default. Reconcile those rows so the register and details
          // show the selected office consistently.
          if (assignedRole && row.memberRole === "MEMBER") {
            await tx.edirMembership.update({
              where: { edirMembershipId: row.edirMembershipId },
              data: { memberRole: assignedRole },
            });
            return dtoForActor({ ...row, memberRole: assignedRole }, actor);
          }
          return dtoForActor(row, actor);
        }));
        return {
          memberships,
          hasMore: rows.length > parsed.data.limit,
          nextCursor:
            rows.length > parsed.data.limit
              ? memberships.at(-1)!.membershipId
              : null,
        };
      },
    );
  }

  retrieveForUpdate(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_UPDATE",
      workspace,
      async (tx, actor, tenantId) => {
        await ownedWorkspace(tx, tenantId, workspace);
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        const row = await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
          },
          select: editableFields,
        });
        if (!row) throw new NotFoundException();
        return dtoForActor(row, actor);
      },
    );
  }
  retrieve(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_READ",
      workspace,
      async (tx, actor, tenantId) => {
        await ownedWorkspace(tx, tenantId, workspace);
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        const row = await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
          },
          select: editableFields,
        });
        if (!row) throw new NotFoundException();
        return dtoForActor(row, actor);
      },
    );
  }

  update(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_UPDATE",
      workspace,
      async (tx, actor, tenantId) => {
        const parsed = EdirValidation.MembershipUpdate.safeParse(body);
        if (!parsed.success) {
          throw new BadRequestException(
            parsed.error.issues[0]?.message ??
              "Review the member details and try again.",
          );
        }
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        const ws = await ownedWorkspace(tx, tenantId, workspace);
        if (ws.status !== "ACTIVE")
          throw new ConflictException("Workspace is not operational.");
        await tx.$queryRaw`SELECT edir_membership_id FROM edir.membership WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_membership_id=${membership}::uuid FOR UPDATE`;
        const existing = await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
          },
          select: editableFields,
        });
        if (!existing) throw new NotFoundException();
        if (actor === existing.userId) {
          const hasOfficerAssignment = await tx.platformRoleAssignment.findFirst({
            where: {
              tenantId,
              userId: actor,
              effectiveFrom: { lte: new Date() },
              OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
              AND: [
                { OR: [{ domainScope: "EDIR" }, { domainScope: null }] },
                { OR: [{ resourceType: null }, { resourceType: "EDIR_WORKSPACE", resourceId: workspace }] },
              ],
              roleRef: { roleCode: { in: [...OFFICER_ROLES] }, status: "ACTIVE" },
            },
            select: { roleAssignmentId: true },
          });
          if (isOfficerRole(existing.memberRole) || hasOfficerAssignment) {
            throw new ForbiddenException("You can't edit your own EDIR administrator information. Ask another EDIR administrator to update it.");
          }
        }
        await tx.$queryRaw`SELECT user_id FROM platform.user_account WHERE user_id=${existing.userId}::uuid FOR UPDATE`;

        const data: Prisma.PlatformUserAccountUpdateInput = {};
        // One written name on the way in, three parts on the account.
        if (parsed.data.name !== undefined) {
          Object.assign(data, splitFullName(parsed.data.name));
        }
        for (const field of [
          "phone",
          "alternatePhone",
          "email",
          "identityType",
          "identityValue",
        ] as const) {
          if (Object.hasOwn(parsed.data, field)) {
            Object.assign(data, { [field]: parsed.data[field] });
          }
        }
        try {
          const result = await tx.platformUserAccount.updateMany({
            where: { userId: existing.userId },
            data,
          });
          if (result.count !== 1) throw new NotFoundException();
        } catch (error) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
          ) {
            throw new ConflictException(
              "A person with this identifier is already recorded in your organization.",
            );
          }
          throw error;
        }
        if (parsed.data.role !== undefined) {
          await setOfficerRole(tx, tenantId, actor, existing.userId, parsed.data.role, "EDIR", workspace);
          await tx.edirMembership.update({
            where: { edirMembershipId: existing.edirMembershipId },
            data: { memberRole: parsed.data.role },
          });
        }
        const updated = await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: existing.edirMembershipId,
          },
          select: editableFields,
        });
        if (!updated) throw new NotFoundException();
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEMBERSHIP",
          existing.edirMembershipId,
          "EDIR_MEMBER_INFORMATION_UPDATED",
          {
            Before: {
              "Given name": existing.userRef.givenName,
              "Father name": existing.userRef.fatherName,
              "Grandfather name": existing.userRef.grandfatherName,
              Role: existing.memberRole,
              "Phone number": existing.userRef.phone,
              Email: existing.userRef.email,
              "Identifier type": existing.userRef.identityType,
              "Identifier value": existing.userRef.identityValue,
            },
            After: {
              "Given name": updated.userRef.givenName,
              "Father name": updated.userRef.fatherName,
              "Grandfather name": updated.userRef.grandfatherName,
              Role: updated.memberRole,
              "Phone number": updated.userRef.phone,
              Email: updated.userRef.email,
              "Identifier type": updated.userRef.identityType,
              "Identifier value": updated.userRef.identityValue,
            },
          },
        );
        return dtoForActor(updated, actor);
      },
    );
  }

  deactivate(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_UPDATE",
      workspace,
      async (tx, actor, tenantId, now) => {
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        const ws = await ownedWorkspace(tx, tenantId, workspace);
        if (ws.status !== "ACTIVE")
          throw new ConflictException("Workspace is not operational.");
        await tx.$queryRaw`SELECT edir_membership_id FROM edir.membership WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_membership_id=${membership}::uuid FOR UPDATE`;
        const existing = await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
          },
          select: {
            edirMembershipId: true,
            currentStatus: true,
            exitDate: true,
          },
        });
        if (!existing) throw new NotFoundException();
        if (existing.currentStatus !== "ACTIVE")
          throw new ConflictException("This membership is already inactive.");

        const today = now.toISOString().slice(0, 10);
        if (
          existing.exitDate &&
          existing.exitDate.toISOString().slice(0, 10) > today
        ) {
          const lastActiveDate = new Date(existing.exitDate);
          lastActiveDate.setUTCDate(lastActiveDate.getUTCDate() - 1);
          throw new ConflictException(
            `This member is scheduled to remain active until ${existing.exitDate.toISOString().slice(0, 10)}. To deactivate them sooner, change the end date to ${lastActiveDate.toISOString().slice(0, 10)}.`,
          );
        }
        await tx.edirMembershipHistory.updateMany({
          where: {
            tenantId,
            edirMembershipId: membership,
            status: "ACTIVE",
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          },
          data: { effectiveTo: now },
        });

        const exitDate = new Date(
          `${now.toISOString().slice(0, 10)}T00:00:00.000Z`,
        );
        await tx.edirMembership.update({
          where: { edirMembershipId: membership },
          data: { currentStatus: "INACTIVE", exitDate },
        });
        await tx.edirMembershipHistory.create({
          data: {
            tenantId,
            edirMembershipId: membership,
            status: "INACTIVE",
            effectiveFrom: now,
            reason: "Membership deactivated by an authorized user.",
            changedByUserId: actor,
          },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEMBERSHIP",
          membership,
          "EDIR_MEMBERSHIP_DEACTIVATED",
        );
        return { membershipId: membership, status: "INACTIVE" };
      },
    );
  }

  activate(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_UPDATE",
      workspace,
      async (tx, actor, tenantId, now) => {
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        const ws = await ownedWorkspace(tx, tenantId, workspace);
        if (ws.status !== "ACTIVE")
          throw new ConflictException("Workspace is not operational.");
        await tx.$queryRaw`SELECT edir_membership_id FROM edir.membership WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_membership_id=${membership}::uuid FOR UPDATE`;
        const existing = await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
          },
          select: { edirMembershipId: true, currentStatus: true },
        });
        if (!existing) throw new NotFoundException();
        if (existing.currentStatus !== "INACTIVE")
          throw new ConflictException("This membership is already active.");

        await tx.edirMembershipHistory.updateMany({
          where: {
            tenantId,
            edirMembershipId: membership,
            status: "INACTIVE",
            effectiveTo: null,
          },
          data: { effectiveTo: now },
        });
        await tx.edirMembership.update({
          where: { edirMembershipId: membership },
          data: { currentStatus: "ACTIVE", exitDate: null },
        });
        await tx.edirMembershipHistory.create({
          data: {
            tenantId,
            edirMembershipId: membership,
            status: "ACTIVE",
            effectiveFrom: now,
            reason: "Membership activated by an authorized user.",
            changedByUserId: actor,
          },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEMBERSHIP",
          membership,
          "EDIR_MEMBERSHIP_ACTIVATED",
        );
        return { membershipId: membership, status: "ACTIVE" };
      },
    );
  }

  create(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_CREATE",
      workspace,
      async (tx, actor, tenantId, now) => {
        const parsed = EdirValidation.MembershipCreate.safeParse(body);
        if (!parsed.success) throw new BadRequestException();
        await ownedWorkspace(tx, tenantId, workspace);
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
        const ws = await ownedWorkspace(tx, tenantId, workspace);
        if (ws.status !== "ACTIVE")
          throw new ConflictException("Workspace is not operational.");
        const joinDate = parsed.data.joinDate
          ? new Date(`${parsed.data.joinDate}T00:00:00.000Z`)
          : new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
        if (joinDate > now)
          throw new BadRequestException(
            "Joining date cannot be in the future.",
          );
        const currentRule = await effectiveRules(tx, tenantId, workspace, now);
        const joiningRule = await effectiveRules(
          tx,
          tenantId,
          workspace,
          joinDate,
        );
        if (!currentRule || !joiningRule)
          throw new ConflictException(
            "An effective registration rule version is required.",
          );
        assertRegistrationRules(currentRule.rulePayload);
        assertRegistrationRules(joiningRule.rulePayload);
        // A phone lookup can resolve an existing account that has never been
        // linked to this tenant. Establish tenant access in the same transaction
        // as membership creation so the account is visible to the scoped query
        // below and does not remain partially linked if registration fails.
        const tenantAccess = await tx.platformTenantAccess.findFirst({
          where: {
            tenantId,
            userId: parsed.data.userId,
            accessStatus: "ACTIVE",
            effectiveTo: null,
          },
          select: { tenantAccessId: true },
        });
        if (!tenantAccess) {
          await tx.platformTenantAccess.create({
            data: {
              tenantId,
              userId: parsed.data.userId,
              accessStatus: "ACTIVE",
              grantedByUserId: actor,
            },
          });
        }
        const person = await tx.platformUserAccount.findFirst({
          where: {
            userId: parsed.data.userId,
            platformtenantaccessByUserId: { some: { tenantId, accessStatus: "ACTIVE" } },
          },
        });
        if (!person) throw new NotFoundException();
        if (person.accountStatus !== "ACTIVE")
          throw new ConflictException("Person is not active.");
        if (
          await tx.edirMembership.findFirst({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              userId: person.userId,
            },
            select: { edirMembershipId: true },
          })
        )
          throw new ConflictException(
            "This person already has a membership in this Edir.",
          );
        if (ws.lastMemberNumber === 9223372036854775807n)
          throw new ConflictException(
            "Workspace member-number sequence exhausted.",
          );
        // The workspace row is already locked. Counter, membership, history and
        // audit all roll back together; no client controls this number.
        const allocated = await tx.edirWorkspace.update({
          where: { edirWorkspaceId: workspace },
          data: { lastMemberNumber: { increment: 1n } },
          select: { lastMemberNumber: true },
        });
        const row = await tx.edirMembership
          .create({
            data: {
              tenantId,
              edirWorkspaceId: workspace,
              userId: person.userId,
              memberNumber: allocated.lastMemberNumber.toString(),
              memberRole: parsed.data.role ?? "MEMBER",
              currentStatus: "ACTIVE",
              joinDate,
            },
            select: fields,
          })
          .catch((error) => {
            if (
              error instanceof Prisma.PrismaClientKnownRequestError &&
              error.code === "P2002"
            )
              throw new ConflictException(
                "Membership conflicts with an existing record. Contact your administrator.",
              );
            throw error;
          });
        await tx.edirMembershipHistory.create({
          data: {
            tenantId,
            edirMembershipId: row.edirMembershipId,
            status: "ACTIVE",
            effectiveFrom: joinDate,
            changedByUserId: actor,
          },
        });
        // An office belongs to the organization, so it is set here the same way
        // the EQUB side sets it rather than being an EQUB-only capability.
        if (parsed.data.role !== undefined) {
          await setOfficerRole(tx, tenantId, actor, parsed.data.userId, parsed.data.role, "EDIR", workspace);
        }
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEMBERSHIP",
          row.edirMembershipId,
          "EDIR_MEMBERSHIP_REGISTERED",
        );
        return dtoForActor(row, actor);
      },
    );
  }
}
