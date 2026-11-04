import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Authorization, TenantContext } from "@biquedir/auth";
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
async function personForFamilyName(
  tx: TenantTransaction,
  tenantId: string,
  actor: string,
  name: string,
  now: Date,
  context: TenantContext.AuthenticatedTenantContext,
) {
  const normalized = name.trim().replace(/\s+/g, " ");
  await Authorization.authorizeTenantOperation(
    context,
    { permissionCode: "PERSON_CREATE", domainScope: "SHARED" },
    now,
    tx,
  );
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`EDIR_FAMILY_PERSON:${tenantId}:${normalized.toLocaleLowerCase()}`}, 0))::text`;
  const matches = await tx.$queryRaw<{ person_id: string; status: string }[]>`
    SELECT person_id, status
    FROM platform.person
    WHERE tenant_id = ${tenantId}::uuid
      AND lower(regexp_replace(btrim(coalesce(nullif(display_name, ''), concat_ws(' ', given_name, father_name, grandfather_name))), '[[:space:]]+', ' ', 'g')) = lower(${normalized})
    ORDER BY created_at, person_id
    LIMIT 2
    FOR UPDATE
  `;
  if (matches.length > 1)
    throw new ConflictException("More than one person has this name. Ask your administrator to resolve the matching records.");
  if (matches.length === 1) {
    if (matches[0]!.status !== "ACTIVE")
      throw new ConflictException("The person with this name is inactive. Ask your administrator to review the person record.");
    const existing = await tx.platformPerson.findFirst({
      where: { tenantId, personId: matches[0]!.person_id },
    });
    if (!existing) throw new NotFoundException();
    return existing;
  }

  const parts = normalized.split(" ");
  const givenName = parts[0] ?? "";
  const fatherName = parts[1] || null;
  const grandfatherName = parts.slice(2).join(" ") || null;
  if (givenName.length > 200 || (fatherName?.length ?? 0) > 200 || (grandfatherName?.length ?? 0) > 200)
    throw new BadRequestException("Keep each part of the person's name within 200 characters.");
  const person = await tx.platformPerson.create({
    data: {
      tenantId,
      givenName,
      fatherName,
      grandfatherName,
      displayName: normalized,
      status: "ACTIVE",
    },
  });
  await tx.auditAuditEvent.create({
    data: {
      tenantId,
      actorUserId: actor,
      effectiveActorUserId: actor,
      domain: "SHARED",
      resourceType: "PERSON",
      resourceId: person.personId,
      action: "PERSON_CREATED",
      correlationId: randomUUID(),
      contextJson: { source: "EDIR_FAMILY_RELATIONSHIP" },
    },
  });
  return person;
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
        const activeFamily = await tx.edirRelationship.findMany({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
            status: { in: ["ACTIVE", "SUSPENDED"] },
          },
          distinct: ["relatedPersonId"],
          select: { relatedPersonId: true },
        });
        const relationships = rows.slice(0, parsed.data.limit).map(dto);
        return {
          relationships,
          totalFamilyMembers: activeFamily.length + 1,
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
      async (tx, actor, tenantId, now, context) => {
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
        const person = "relatedPersonId" in parsed.data
          ? await tx.platformPerson.findFirst({ where: { tenantId, personId: parsed.data.relatedPersonId } })
          : await personForFamilyName(tx, tenantId, actor, parsed.data.relatedPersonName, now, context);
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
  changeStatus(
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
      async (tx, actor, tenantId) => {
        const parsed = EdirValidation.FamilyStatus.safeParse(body);
        if (!parsed.success || !SharedValidation.UuidSchema.safeParse(relationship).success)
          throw new BadRequestException();
        await member(tx, tenantId, workspace, membership, true);
        const row = await tx.edirRelationship.findFirst({
          where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: membership, edirRelationshipId: relationship },
          select: fields,
        });
        if (!row) throw new NotFoundException();
        if (row.status === "ENDED" || row.effectiveTo)
          throw new ConflictException("An ended relationship cannot change status. Extend it to create a new period.");
        if (row.status === parsed.data.status)
          throw new ConflictException(`Relationship is already ${parsed.data.status.toLowerCase()}.`);
        await transition(
          tx, tenantId, workspace, actor, row,
          parsed.data.status === "SUSPENDED" ? "EDIR_FAMILY_SUSPENDED" : "EDIR_FAMILY_REACTIVATED",
        );
        const updated = await tx.edirRelationship.update({
          where: { edirRelationshipId: relationship },
          data: { status: parsed.data.status },
          select: fields,
        });
        return dto(updated);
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
        if (!(["ACTIVE", "SUSPENDED"] as string[]).includes(row.status) || row.effectiveTo)
          throw new ConflictException("Relationship has already ended.");
        const effectiveTo = inputDate(parsed.data.effectiveTo, now);
        if (effectiveTo < row.effectiveFrom)
          throw new BadRequestException("End date precedes the start date.");
        await transition(tx, tenantId, workspace, actor, row, "EDIR_FAMILY_ENDED");
        const ended = await tx.edirRelationship.update({
          where: { edirRelationshipId: relationship },
          data: { status: "ENDED", effectiveTo },
          select: fields,
        });
        return dto(ended);
      },
    );
  }
}
