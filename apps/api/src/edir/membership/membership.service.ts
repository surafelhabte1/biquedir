import {
  BadRequestException,
  ConflictException,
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
const fields = {
  edirMembershipId: true,
  edirWorkspaceId: true,
  personId: true,
  memberNumber: true,
  currentStatus: true,
  joinDate: true,
  personRef: {
    select: {
      givenName: true,
      fatherName: true,
      grandfatherName: true,
      displayName: true,
    },
  },
} as const;
function dto(
  row: Prisma.EdirMembershipGetPayload<{ select: typeof fields }>,
): EdirContracts.Membership {
  return {
    membershipId: row.edirMembershipId,
    workspaceId: row.edirWorkspaceId,
    personId: row.personId,
    memberNumber: row.memberNumber,
    status: row.currentStatus,
    joinDate: row.joinDate.toISOString().slice(0, 10),
    person: row.personRef,
  };
}
export class EdirMembershipService {
  list(headers: Headers, tenant: string, workspace: string, query: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_READ",
      workspace,
      async (tx, _actor, tenantId) => {
        await ownedWorkspace(tx, tenantId, workspace);
        const parsed = EdirValidation.MembershipList.safeParse(query);
        if (!parsed.success) throw new BadRequestException();
        const rows = await tx.edirMembership.findMany({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            ...(parsed.data.after
              ? { edirMembershipId: { gt: parsed.data.after } }
              : {}),
          },
          orderBy: { edirMembershipId: "asc" },
          take: parsed.data.limit + 1,
          select: fields,
        });
        const memberships = rows.slice(0, parsed.data.limit).map(dto);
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
      async (tx, _actor, tenantId) => {
        await ownedWorkspace(tx, tenantId, workspace);
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        const row = await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
          },
          select: fields,
        });
        if (!row) throw new NotFoundException();
        return dto(row);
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
        const joinDate = new Date(`${parsed.data.joinDate}T00:00:00.000Z`);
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
        const person = await tx.platformPerson.findFirst({
          where: { tenantId, personId: parsed.data.personId },
        });
        if (!person) throw new NotFoundException();
        if (person.status !== "ACTIVE")
          throw new ConflictException("Person is not active.");
        if (
          await tx.edirMembership.findFirst({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              personId: person.personId,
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
              personId: person.personId,
              memberNumber: allocated.lastMemberNumber.toString(),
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
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEMBERSHIP",
          row.edirMembershipId,
          "EDIR_MEMBERSHIP_REGISTERED",
        );
        return dto(row);
      },
    );
  }
}
