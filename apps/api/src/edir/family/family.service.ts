import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, type TenantTransaction } from "@biquedir/database";
import { EdirValidation, SharedValidation } from "@biquedir/validation";
import type { EdirContracts } from "@biquedir/contracts";
import {
  edirOperation,
  ownedWorkspace,
  audit,
} from "../workspace/edir-operation.js";

const fields = {
  edirRelationshipId: true,
  edirMembershipId: true,
  relatedPersonId: true,
  relationshipType: true,
  effectiveFrom: true,
  effectiveTo: true,
  status: true,
  relatedPersonRef: {
    select: {
      givenName: true,
      fatherName: true,
      grandfatherName: true,
      displayName: true,
    },
  },
} as const;
const date = (value: Date) => value.toISOString().slice(0, 10);
function dto(
  row: Prisma.EdirRelationshipGetPayload<{ select: typeof fields }>,
): EdirContracts.FamilyRelationship {
  return {
    relationshipId: row.edirRelationshipId,
    membershipId: row.edirMembershipId,
    relatedPersonId: row.relatedPersonId,
    relationshipType: row.relationshipType,
    effectiveFrom: date(row.effectiveFrom),
    effectiveTo: row.effectiveTo ? date(row.effectiveTo) : null,
    status: row.status,
    person: row.relatedPersonRef,
  };
}
async function member(
  tx: TenantTransaction,
  tenantId: string,
  workspace: string,
  membership: string,
  lock = false,
) {
  const ws = await ownedWorkspace(tx, tenantId, workspace);
  if (!SharedValidation.UuidSchema.safeParse(membership).success)
    throw new BadRequestException();
  if (lock)
    await tx.$queryRaw`SELECT edir_membership_id FROM edir.membership WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_membership_id=${membership}::uuid FOR UPDATE`;
  const row = await tx.edirMembership.findFirst({
    where: {
      tenantId,
      edirWorkspaceId: workspace,
      edirMembershipId: membership,
    },
  });
  if (!row) throw new NotFoundException();
  return { ws, row };
}
function inputDate(value: string, now: Date) {
  const result = new Date(`${value}T00:00:00.000Z`);
  if (result > now)
    throw new BadRequestException("Future effective dates are not supported.");
  return result;
}
async function transition(
  tx: TenantTransaction,
  tenantId: string,
  workspace: string,
  actor: string,
  row: Prisma.EdirRelationshipGetPayload<{ select: typeof fields }>,
  action: string,
) {
  await tx.edirRelationshipHistory.create({
    data: {
      tenantId,
      edirWorkspaceId: workspace,
      edirRelationshipId: row.edirRelationshipId,
      status: row.status,
      effectiveFrom: row.effectiveFrom,
      effectiveTo: row.effectiveTo,
      actorUserId: actor,
    },
  });
  await audit(
    tx,
    tenantId,
    actor,
    "EDIR_FAMILY_RELATIONSHIP",
    row.edirRelationshipId,
    action,
  );
}
export class EdirFamilyService {
  list(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    query: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_FAMILY_READ",
      workspace,
      async (tx, _actor, tenantId) => {
        await member(tx, tenantId, workspace, membership);
        const parsed = EdirValidation.FamilyList.safeParse(query);
        if (!parsed.success) throw new BadRequestException();
        const rows = await tx.edirRelationship.findMany({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
            ...(parsed.data.after
              ? { edirRelationshipId: { gt: parsed.data.after } }
              : {}),
          },
          orderBy: { edirRelationshipId: "asc" },
          take: parsed.data.limit + 1,
          select: fields,
        });
        const relationships = rows.slice(0, parsed.data.limit).map(dto);
        return {
          relationships,
          hasMore: rows.length > parsed.data.limit,
          nextCursor:
            rows.length > parsed.data.limit
              ? relationships.at(-1)!.relationshipId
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
    relationship: string,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_FAMILY_READ",
      workspace,
      async (tx, _actor, tenantId) => {
        await member(tx, tenantId, workspace, membership);
        if (!SharedValidation.UuidSchema.safeParse(relationship).success)
          throw new BadRequestException();
        const row = await tx.edirRelationship.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
            edirRelationshipId: relationship,
          },
          select: fields,
        });
        if (!row) throw new NotFoundException();
        const history = await tx.edirRelationshipHistory.findMany({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirRelationshipId: relationship,
          },
          orderBy: [{ recordedAt: "asc" }, { status: "asc" }],
          take: 2,
        });
        return {
          ...dto(row),
          history: history.map((h) => ({
            status: h.status,
            effectiveFrom: date(h.effectiveFrom),
            effectiveTo: h.effectiveTo ? date(h.effectiveTo) : null,
            recordedAt: h.recordedAt.toISOString(),
          })),
        };
      },
    );
  }
  create(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_FAMILY_MANAGE",
      workspace,
      async (tx, actor, tenantId, now) => {
        const parsed = EdirValidation.FamilyCreate.safeParse(body);
        if (!parsed.success) throw new BadRequestException();
        const { ws, row: owner } = await member(
          tx,
          tenantId,
          workspace,
          membership,
          true,
        );
        if (ws.status !== "ACTIVE" || owner.currentStatus !== "ACTIVE")
          throw new ConflictException(
            "Membership is not open for family registration.",
          );
        const effectiveFrom = inputDate(parsed.data.effectiveFrom, now);
        const person = await tx.platformPerson.findFirst({
          where: { tenantId, personId: parsed.data.relatedPersonId },
        });
        if (!person) throw new NotFoundException();
        if (person.personId === owner.personId)
          throw new BadRequestException(
            "A member cannot be related to themselves.",
          );
        if (person.status !== "ACTIVE")
          throw new ConflictException("Related person is not active.");
        if (
          await tx.edirRelationship.findFirst({
            where: {
              tenantId,
              edirMembershipId: membership,
              relatedPersonId: person.personId,
              relationshipType: parsed.data.relationshipType,
              OR: [
                { effectiveTo: null },
                { effectiveTo: { gte: effectiveFrom } },
              ],
            },
            select: { edirRelationshipId: true },
          })
        )
          throw new ConflictException(
            "An overlapping relationship already exists.",
          );
        const row = await tx.edirRelationship.create({
          data: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
            relatedPersonId: person.personId,
            relationshipType: parsed.data.relationshipType,
            effectiveFrom,
            status: "ACTIVE",
          },
          select: fields,
        });
        await transition(
          tx,
          tenantId,
          workspace,
          actor,
          row,
          "EDIR_FAMILY_ESTABLISHED",
        );
        return dto(row);
      },
    );
  }
  end(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    relationship: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_FAMILY_MANAGE",
      workspace,
      async (tx, actor, tenantId, now) => {
        const parsed = EdirValidation.FamilyEnd.safeParse(body);
        if (
          !parsed.success ||
          !SharedValidation.UuidSchema.safeParse(relationship).success
        )
          throw new BadRequestException();
        await member(tx, tenantId, workspace, membership, true);
        const row = await tx.edirRelationship.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
            edirRelationshipId: relationship,
          },
          select: fields,
        });
        if (!row) throw new NotFoundException();
        if (row.status !== "ACTIVE" || row.effectiveTo)
          throw new ConflictException("Relationship has already ended.");
        const effectiveTo = inputDate(parsed.data.effectiveTo, now);
        if (effectiveTo < row.effectiveFrom)
          throw new BadRequestException("End date precedes the start date.");
        const ended = await tx.edirRelationship.update({
          where: { edirRelationshipId: relationship },
          data: { status: "ENDED", effectiveTo },
          select: fields,
        });
        await transition(
          tx,
          tenantId,
          workspace,
          actor,
          ended,
          "EDIR_FAMILY_ENDED",
        );
        return dto(ended);
      },
    );
  }
}
