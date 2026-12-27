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
  requireEdirOfficer,
  audit,
} from "../workspace/edir-operation.js";
import { currentEdirFinancialAmountSettings } from "../settings/financial-amount-settings.service.js";
import { createInAppNotifications } from "../../platform/notifications/in-app.js";
import { changeSignInPhone } from "../../platform/accounts/sign-in-phone.js";
import { ensureTenantAccess, findPersonByPhone, resolvePhoneOwner, samePersonName } from "../../platform/accounts/person-by-phone.js";
import { ensureEdirMemberWorkspaceAccess } from "../../platform/roles/officer-roles.js";
import { memberAvatarUris } from "../../platform/files/member-avatar.js";
import { addisCalendarDate } from "../../bootstrap/time.js";
import { endHouseholdHeadOffice } from "../household-office.js";

const fields = {
  edirRelationshipId: true,
  edirMembershipId: true,
  relatedUserId: true,
  relationshipType: true,
  effectiveFrom: true,
  effectiveTo: true,
  status: true,
  lifeStatus: true,
  relatedUserRef: {
    select: {
      givenName: true,
      fatherName: true,
      grandfatherName: true,
      phone: true,
    },
  },
} as const;
const date = (value: Date) => value.toISOString().slice(0, 10);
function dto(
  row: Prisma.EdirRelationshipGetPayload<{ select: typeof fields }>,
  avatarUri?: string | null,
): EdirContracts.FamilyRelationship {
  return {
    relationshipId: row.edirRelationshipId,
    membershipId: row.edirMembershipId,
    relatedUserId: row.relatedUserId,
    relationshipType: row.relationshipType,
    effectiveFrom: date(row.effectiveFrom),
    effectiveTo: row.effectiveTo ? date(row.effectiveTo) : null,
    status: row.status,
    lifeStatus: row.lifeStatus as "ALIVE" | "DECEASED",
    person: { ...row.relatedUserRef, avatarUri },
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
/**
 * A household successor signs in with their own account. Decides which person
 * record carries the successor's number and makes sure that person can sign in
 * to this EDIR:
 * - the number is new: it becomes the successor's number and sign-in number
 *   (they verify it by SMS code when they first set a password);
 * - the number is already the successor's: nothing changes;
 * - the number belongs to another person record and the administrator confirmed
 *   it is the same person (confirmedPersonId): that existing person, with the
 *   account they already have, becomes the successor.
 * The deceased head's own account is never changed here: it keeps its original
 * numbers and can only view the household.
 */
async function successorSignIn(
  tx: TenantTransaction,
  tenantId: string,
  workspace: string,
  actor: string,
  membershipId: string,
  successorUserId: string,
  phone: string,
  confirmedPersonId?: string | null,
) {
  // A former head's number stays with that head's account (kept for the household's
  // history); the successor needs a number of their own.
  const owner = await findPersonByPhone(tx, tenantId, phone);
  if (owner && owner.userId !== successorUserId) {
    const household = await tx.edirMembership.findFirst({ where: { tenantId, edirMembershipId: membershipId }, select: { userId: true } });
    const formerHead = owner.userId === household?.userId || await tx.edirHouseholdHeadSuccession.findFirst({
      where: { tenantId, edirMembershipId: membershipId, previousHeadUserId: owner.userId },
      select: { successionId: true },
    });
    if (formerHead)
      throw new ConflictException(`This phone number belongs to ${owner.name || "a former head of this household"}. Enter the successor's own phone number.`);
  }
  const decision = await resolvePhoneOwner(tx, tenantId, phone, successorUserId, confirmedPersonId);
  const personId = decision.action === "LINK" ? decision.owner.userId : successorUserId;
  if (decision.action === "LINK" && !decision.owner.inTenant) await ensureTenantAccess(tx, tenantId, personId, actor);
  const person = await tx.platformUserAccount.findUnique({
    where: { userId: personId },
    select: { authUserId: true, phone: true, loginIdentifier: true, accountStatus: true },
  });
  if (!person) throw new NotFoundException();
  if (person.accountStatus !== "ACTIVE") throw new ConflictException("The selected successor's account is inactive.");
  let verificationRequired = false;
  if (decision.action === "FREE") {
    if (person.authUserId) {
      // Already signs in with another number: the new number replaces it and must be verified.
      verificationRequired = (await changeSignInPhone(tx, tenantId, personId, phone)).verificationRequired;
      await tx.platformUserAccount.update({ where: { userId: personId }, data: { phone } });
    } else {
      await tx.platformUserAccount.update({ where: { userId: personId }, data: { phone, loginIdentifier: phone } });
    }
  } else if (!person.authUserId && !person.loginIdentifier) {
    await tx.platformUserAccount.update({ where: { userId: personId }, data: { loginIdentifier: phone, ...(person.phone ? {} : { phone }) } });
  }
  await ensureEdirMemberWorkspaceAccess(tx, tenantId, workspace, actor, personId);
  return { personId, linked: decision.action === "LINK", hasSignIn: Boolean(person.authUserId), verificationRequired };
}

/**
 * Ends the former household head's office assignment. Their account and sessions
 * remain active; household permissions are resolved against currentHeadUserId.
 */
export async function endFormerHeadOffice(
  tx: TenantTransaction,
  tenantId: string,
  workspace: string,
  formerHeadUserId: string,
  now: Date,
) {
  await endHouseholdHeadOffice(tx, tenantId, workspace, formerHeadUserId, now);
}

function inputDate(value: string, now: Date) {
  if (value > addisCalendarDate(now))
    throw new BadRequestException("Future effective dates are not supported.");
  return new Date(`${value}T00:00:00.000Z`);
}
/**
 * The person record for a family member. With a phone, the number is looked up
 * across the platform first: if another person already has it, the administrator
 * confirms they are the same person (confirmedPersonId) and that record is used.
 * linkSameName (spreadsheet import) links without asking when the names match.
 */
export async function personForFamilyMember(
  tx: TenantTransaction,
  tenantId: string,
  workspace: string,
  actor: string,
  name: string,
  now: Date,
  context: TenantContext.AuthenticatedTenantContext,
  phone?: string | null,
  confirmedPersonId?: string | null,
  options: { linkSameName?: boolean } = {},
) {
  if (!phone) return personForFamilyName(tx, tenantId, workspace, actor, name, now, context);
  const owner = await findPersonByPhone(tx, tenantId, phone);
  if (owner) {
    const confirmed = owner.matchedOn !== "HOUSEHOLD_NUMBER" && options.linkSameName && samePersonName(owner.name, name) ? owner.userId : confirmedPersonId;
    const decision = await resolvePhoneOwner(tx, tenantId, phone, null, confirmed);
    if (decision.action !== "LINK") throw new ConflictException("This phone number is already in use.");
    await ensureTenantAccess(tx, tenantId, owner.userId, actor);
    const person = await tx.platformUserAccount.findUnique({ where: { userId: owner.userId } });
    if (!person) throw new NotFoundException();
    return person;
  }
  return personForFamilyName(tx, tenantId, workspace, actor, name, now, context, phone);
}

export async function personForFamilyName(
  tx: TenantTransaction,
  tenantId: string,
  workspace: string,
  actor: string,
  name: string,
  now: Date,
  context: TenantContext.AuthenticatedTenantContext,
  phone?: string | null,
) {
  const normalized = name.trim().replace(/\s+/g, " ");
  await Authorization.authorizeTenantOperation(
    context,
    {
      permissionCode: "PERSON_CREATE",
      domainScope: "EDIR",
      productCode: "EDIR",
      resourceType: "EDIR_WORKSPACE",
      resourceId: workspace,
    },
    now,
    tx,
  );
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`EDIR_FAMILY_PERSON:${tenantId}:${normalized.toLocaleLowerCase()}`}, 0))::text`;
  // With a phone, only a same-name person who has no phone yet can be this person;
  // anyone else with the name is a different person (the phone was checked as unused).
  const matches = await tx.$queryRaw<{ user_id: string; status: string }[]>`
    SELECT ua.user_id, ua.account_status AS status
    FROM platform.user_account ua
    JOIN platform.tenant_access ta
      ON ta.user_id = ua.user_id
     AND ta.tenant_id = ${tenantId}::uuid
     AND ta.access_status = 'ACTIVE'
    WHERE lower(regexp_replace(btrim(concat_ws(' ', ua.given_name, ua.father_name, ua.grandfather_name)), '[[:space:]]+', ' ', 'g')) = lower(${normalized})
      AND (${phone ?? null}::text IS NULL OR ua.phone IS NULL)
    ORDER BY ua.created_at, ua.user_id
    LIMIT 2
    FOR UPDATE OF ua
  `;
  if (matches.length > 1 && !phone)
    throw new ConflictException("More than one person has this name. Ask your administrator to resolve the matching records.");
  if (matches.length === 1) {
    if (matches[0]!.status !== "ACTIVE")
      throw new ConflictException("The person with this name is inactive. Ask your administrator to review the person record.");
    const existing = await tx.platformUserAccount.findFirst({
      where: {
        userId: matches[0]!.user_id,
        platformtenantaccessByUserId: { some: { tenantId, accessStatus: "ACTIVE" } },
      },
    });
    if (!existing) throw new NotFoundException();
    if (phone) return tx.platformUserAccount.update({ where: { userId: existing.userId }, data: { phone } });
    return existing;
  }

  const parts = normalized.split(" ");
  const givenName = parts[0] ?? "";
  const fatherName = parts[1] || null;
  const grandfatherName = parts.slice(2).join(" ") || null;
  if (givenName.length > 200 || (fatherName?.length ?? 0) > 200 || (grandfatherName?.length ?? 0) > 200)
    throw new BadRequestException("Keep each part of the person's name within 200 characters.");
  const person = await tx.platformUserAccount.create({
    data: {
      givenName,
      fatherName,
      grandfatherName,
      ...(phone ? { phone } : {}),
      accountStatus: "ACTIVE",
    },
  });
  await tx.platformTenantAccess.create({
    data: {
      tenantId,
      userId: person.userId,
      accessStatus: "ACTIVE",
      grantedByUserId: actor,
    },
  });
  await tx.auditAuditEvent.create({
    data: {
      tenantId,
      actorUserId: actor,
      effectiveActorUserId: actor,
      domain: "SHARED",
      resourceType: "PERSON",
      resourceId: person.userId,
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
  details: Prisma.InputJsonObject = {},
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
    details,
  );
}
/**
 * Why a family relationship has to be kept (ended) instead of permanently
 * deleted, or null when nothing in the register refers to it.
 */
async function relationshipDeleteBlocker(
  tx: TenantTransaction,
  tenantId: string,
  workspace: string,
  owner: {
    edirMembershipId: string;
    userId: string;
    currentHeadUserId: string | null;
  },
  row: { edirRelationshipId: string; relatedUserId: string },
): Promise<string | null> {
  if (row.relatedUserId === (owner.currentHeadUserId ?? owner.userId))
    return "This family member is the head of the household.";
  const [benefitCases, deathEvents, successions] = await Promise.all([
    tx.edirBenefitCase.count({
      where: { tenantId, eligibleRelationshipId: row.edirRelationshipId },
    }),
    tx.edirDeathEvent.count({
      where: {
        tenantId,
        edirWorkspaceId: workspace,
        subjectUserId: row.relatedUserId,
      },
    }),
    tx.edirHouseholdHeadSuccession.count({
      where: {
        tenantId,
        edirMembershipId: owner.edirMembershipId,
        OR: [
          { previousHeadUserId: row.relatedUserId },
          { successorUserId: row.relatedUserId },
        ],
      },
    }),
  ]);
  if (benefitCases || deathEvents || successions)
    return "This family member has support or succession history.";
  return null;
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
        const { row: owner } = await member(tx, tenantId, workspace, membership);
        const parsed = EdirValidation.FamilyList.safeParse(query);
        if (!parsed.success) throw new BadRequestException();
        const successionHistory = await tx.edirHouseholdHeadSuccession.findMany({
          where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: membership },
          orderBy: [{ recordedAt: "desc" }, { successionId: "desc" }],
          select: { successionId: true, previousHeadUserId: true, successorUserId: true, previousHeadName: true, successorName: true, previousPhone: true, successorPhone: true, effectiveAt: true, recordedAt: true },
        });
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
          distinct: ["relatedUserId"],
          select: { relatedUserId: true },
        });
        const currentHeadUserId = owner.currentHeadUserId ?? owner.userId;
        const currentHead = await tx.platformUserAccount.findUnique({
          where: { userId: currentHeadUserId },
          select: { userId: true, givenName: true, fatherName: true, grandfatherName: true, phone: true, alternatePhone: true },
        });
        if (!currentHead) throw new NotFoundException();
        const pageRows = rows.slice(0, parsed.data.limit);
        const avatarUris = await memberAvatarUris(
          tx,
          tenantId,
          [...pageRows.map((row) => row.relatedUserId), currentHead.userId],
        );
        const relationships = pageRows.map((row) =>
          dto(row, avatarUris.get(row.relatedUserId) ?? null),
        );
        return {
          relationships,
          headLifeStatus: owner.headLifeStatus as "ALIVE" | "DECEASED",
          currentHead: {
            userId: currentHead.userId,
            person: { givenName: currentHead.givenName, fatherName: currentHead.fatherName, grandfatherName: currentHead.grandfatherName, phone: currentHead.phone, alternatePhone: currentHead.alternatePhone, avatarUri: avatarUris.get(currentHead.userId) ?? null },
            phone: currentHead.phone,
          },
          successionHistory: successionHistory.map((entry) => ({ ...entry, effectiveAt: entry.effectiveAt.toISOString(), recordedAt: entry.recordedAt.toISOString() })),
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

  assignHouseholdHeadSuccessor(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    body: unknown,
  ) {
    return edirOperation(headers, tenant, "EDIR_FAMILY_MANAGE", workspace, async (tx, actor, tenantId, now, context) => {
      await requireEdirOfficer(tx, context, workspace, now);
      const parsed = EdirValidation.FamilyHeadSuccession.safeParse(body);
      if (!parsed.success || !SharedValidation.UuidSchema.safeParse(membership).success) throw new BadRequestException();
      const { ws, row: household } = await member(tx, tenantId, workspace, membership, true);
      if (ws.status !== "ACTIVE" || household.currentStatus !== "ACTIVE") throw new ConflictException("Only an active EDIR household can assign a successor.");
      if (household.headLifeStatus !== "DECEASED") throw new ConflictException("Mark the current head of the household as deceased before assigning a successor.");

      const relationship = await tx.edirRelationship.findFirst({
        where: {
          tenantId,
          edirWorkspaceId: workspace,
          edirMembershipId: membership,
          edirRelationshipId: parsed.data.relationshipId,
          status: "ACTIVE",
          effectiveTo: null,
          lifeStatus: "ALIVE",
        },
        select: { relatedUserId: true, status: true, effectiveFrom: true, effectiveTo: true, relatedUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true, phone: true, alternatePhone: true, authUserId: true, accountStatus: true } } },
      });
      if (!relationship) throw new ConflictException("Choose a living family member with an active household relationship.");
      const successorUserId = relationship.relatedUserId;
      const previousHeadUserId = household.currentHeadUserId ?? household.userId;
      if (successorUserId === previousHeadUserId) throw new BadRequestException("The current head cannot succeed themselves.");
      if (relationship.relatedUserRef.accountStatus !== "ACTIVE") throw new ConflictException("The selected successor's account is inactive.");

      const previousHead = await tx.platformUserAccount.findUnique({
        where: { userId: previousHeadUserId },
        select: { givenName: true, fatherName: true, grandfatherName: true, phone: true, alternatePhone: true, loginIdentifier: true },
      });
      if (!previousHead) throw new NotFoundException();

      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`EDIR_HOUSEHOLD_SUCCESSION:${tenantId}:${membership}`}, 0))::text`;
      // The successor signs in with their own account. Without a number they cannot
      // sign in yet; an administrator can add it later.
      const phone = parsed.data.phone ?? relationship.relatedUserRef.phone ?? undefined;
      const signIn = phone
        ? await successorSignIn(tx, tenantId, workspace, actor, membership, successorUserId, phone, parsed.data.confirmedPersonId)
        : null;
      const headUserId = signIn?.personId ?? successorUserId;
      if (headUserId === previousHeadUserId) throw new BadRequestException("The current head cannot succeed themselves.");
      const headPerson = signIn?.linked
        ? await tx.platformUserAccount.findUnique({ where: { userId: headUserId }, select: { givenName: true, fatherName: true, grandfatherName: true } })
        : relationship.relatedUserRef;
      if (!headPerson) throw new NotFoundException();
      const previousHeadName = [previousHead.givenName, previousHead.fatherName, previousHead.grandfatherName].filter(Boolean).join(" ");
      const successorName = [headPerson.givenName, headPerson.fatherName, headPerson.grandfatherName].filter(Boolean).join(" ");
      const succession = await tx.edirHouseholdHeadSuccession.create({
        data: {
          tenantId,
          edirWorkspaceId: workspace,
          edirMembershipId: membership,
          previousHeadUserId,
          successorUserId: headUserId,
          actorUserId: actor,
          previousHeadName,
          successorName,
          previousPhone: previousHead.phone ?? previousHead.alternatePhone ?? previousHead.loginIdentifier,
          successorPhone: phone ?? null,
          effectiveAt: now,
        },
        select: { successionId: true, recordedAt: true },
      });
      if (signIn?.linked) {
        await tx.edirRelationshipHistory.create({
          data: {
            tenantId,
            edirWorkspaceId: workspace,
            edirRelationshipId: parsed.data.relationshipId,
            status: relationship.status,
            effectiveFrom: relationship.effectiveFrom,
            effectiveTo: relationship.effectiveTo,
            actorUserId: actor,
          },
        });
        await tx.edirRelationship.update({
          where: { edirRelationshipId: parsed.data.relationshipId },
          data: { relatedUserId: headUserId },
        });
      }
      // An office belongs to the person who held it: the former head's office ends here,
      // and the successor heads the household as a member (they can be appointed later).
      const formerOffice = household.memberRole && household.memberRole !== "MEMBER" ? household.memberRole : null;
      await endFormerHeadOffice(tx, tenantId, workspace, previousHeadUserId, now);
      await tx.edirMembership.update({
        where: { edirMembershipId: membership },
        data: { currentHeadUserId: headUserId, headLifeStatus: "ALIVE", ...(formerOffice ? { memberRole: "MEMBER" } : {}) },
      });
      await audit(tx, tenantId, actor, "EDIR_HOUSEHOLD_HEAD_SUCCESSION", succession.successionId, "EDIR_HOUSEHOLD_HEAD_SUCCESSOR_ASSIGNED", {
        before: { "Head of the household": previousHeadName, ...(formerOffice ? { "Household role": formerOffice } : {}) },
        after: {
          ...(formerOffice ? { "Household role": "MEMBER", "Office": `${previousHeadName}'s ${formerOffice.toLowerCase()} office ended` } : {}),
          "Former head's account": "Remains active with view-only access to this household",
          "Head of the household": successorName,
          "Sign-in and SMS phone": phone ?? "-",
          ...(signIn?.linked ? { "Account": `Linked to ${successorName}'s existing account` } : {}),
          ...(phone ? {} : { "Sign-in": "Not available until a phone number is added" }),
        },
        "Member index": household.memberNumber,
      });
      return { successionId: succession.successionId, previousHeadName, successorName, phone: phone ?? null, recordedAt: succession.recordedAt.toISOString(), linked: signIn?.linked ?? false, hasSignIn: signIn?.hasSignIn ?? false, verificationRequired: signIn?.verificationRequired ?? false };
    });
  }
  updateHouseholdSuccessorPhone(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    body: unknown,
  ) {
    return edirOperation(headers, tenant, "EDIR_FAMILY_MANAGE", workspace, async (tx, actor, tenantId, now, context) => {
      await requireEdirOfficer(tx, context, workspace, now);
      const parsed = EdirValidation.FamilySuccessorPhone.safeParse(body);
      if (!parsed.success || !SharedValidation.UuidSchema.safeParse(membership).success) throw new BadRequestException();
      const { row: household } = await member(tx, tenantId, workspace, membership, true);
      const history = await tx.edirHouseholdHeadSuccession.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: membership },
        orderBy: [{ recordedAt: "desc" }, { successionId: "desc" }],
        select: { successionId: true, successorUserId: true, successorName: true, successorPhone: true },
      });
      const currentHeadUserId = household.currentHeadUserId ?? household.userId;
      if (!history || history.successorUserId !== currentHeadUserId) throw new ConflictException("Assign a household successor before adding their phone number.");

      const phone = parsed.data.phone;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`EDIR_HOUSEHOLD_SUCCESSION:${tenantId}:${membership}`}, 0))::text`;
      const signIn = await successorSignIn(tx, tenantId, workspace, actor, membership, currentHeadUserId, phone, parsed.data.confirmedPersonId);
      let successorName = history.successorName;
      if (signIn.linked) {
        // Confirmed as the same person: the household, its succession record and the
        // successor's family record now point at their existing record and account.
        const linked = await tx.platformUserAccount.findUnique({ where: { userId: signIn.personId }, select: { givenName: true, fatherName: true, grandfatherName: true } });
        successorName = [linked?.givenName, linked?.fatherName, linked?.grandfatherName].filter(Boolean).join(" ") || successorName;
        await tx.edirMembership.update({ where: { edirMembershipId: membership }, data: { currentHeadUserId: signIn.personId } });
        await tx.edirRelationship.updateMany({ where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: membership, relatedUserId: currentHeadUserId }, data: { relatedUserId: signIn.personId } });
      }
      await tx.edirHouseholdHeadSuccession.update({
        where: { successionId: history.successionId },
        data: { successorPhone: phone, ...(signIn.linked ? { successorUserId: signIn.personId, successorName } : {}) },
      });
      await audit(tx, tenantId, actor, "EDIR_HOUSEHOLD_HEAD_SUCCESSION", history.successionId, "EDIR_HOUSEHOLD_SUCCESSOR_PHONE_UPDATED", {
        before: { "Successor phone": history.successorPhone ?? "-", ...(signIn.linked ? { Successor: history.successorName } : {}) },
        after: {
          "Successor phone": phone,
          "Sign-in phone": phone,
          ...(signIn.linked ? { Successor: successorName, Account: `Linked to ${successorName}'s existing account` } : {}),
          ...(signIn.verificationRequired ? { "Phone verification": "Required before the successor signs in again" } : {}),
        },
        "Successor": successorName,
        "Member index": household.memberNumber,
      });
      return { successionId: history.successionId, phone, linked: signIn.linked, hasSignIn: signIn.hasSignIn, verificationRequired: signIn.verificationRequired };
    });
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
        await requireEdirOfficer(tx, context, workspace, now);
        const parsed = EdirValidation.FamilyCreate.safeParse(body);
        if (!parsed.success) throw new BadRequestException();
        const { ws, row: owner } = await member(
          tx,
          tenantId,
          workspace,
          membership,
          true,
        );
        if (parsed.data.relationshipType.startsWith("CUSTOM_SUPPORT:")) {
          const customSupportId = parsed.data.relationshipType.slice("CUSTOM_SUPPORT:".length);
          if (!currentEdirFinancialAmountSettings(ws.profileJson).customSupportAmounts.some((item) => item.id === customSupportId))
            throw new BadRequestException("Choose a custom family relationship configured in EDIR Amount settings.");
        }
        if (ws.status !== "ACTIVE" || owner.currentStatus !== "ACTIVE")
          throw new ConflictException(
            "Membership is not open for family registration.",
          );
        const effectiveFrom = inputDate(parsed.data.effectiveFrom, now);
        const person = "relatedUserId" in parsed.data
          // The account is global; belonging to this organization is an access row.
          ? await tx.platformUserAccount.findFirst({
              where: {
                userId: parsed.data.relatedUserId,
                platformtenantaccessByUserId: { some: { tenantId, accessStatus: "ACTIVE" } },
              },
            })
          : await personForFamilyMember(tx, tenantId, workspace, actor, parsed.data.relatedPersonName, now, context, parsed.data.phone, parsed.data.confirmedPersonId);
        if (!person) throw new NotFoundException();
        if (person.userId === owner.userId || person.userId === owner.currentHeadUserId)
          throw new BadRequestException(
            "A member cannot be related to themselves.",
          );
        if (person.accountStatus !== "ACTIVE")
          throw new ConflictException("Related person is not active.");
        if (
          await tx.edirRelationship.findFirst({
            where: {
              tenantId,
              edirMembershipId: membership,
              relatedUserId: person.userId,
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
            relatedUserId: person.userId,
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
  update(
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
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
        const parsed = EdirValidation.FamilyUpdate.safeParse(body);
        if (
          !parsed.success ||
          !SharedValidation.UuidSchema.safeParse(relationship).success
        )
          throw new BadRequestException();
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
        if (parsed.data.relationshipType.startsWith("CUSTOM_SUPPORT:")) {
          const customSupportId = parsed.data.relationshipType.slice(
            "CUSTOM_SUPPORT:".length,
          );
          if (
            !currentEdirFinancialAmountSettings(ws.profileJson).customSupportAmounts.some(
              (item) => item.id === customSupportId,
            )
          )
            throw new BadRequestException(
              "Choose a custom family relationship configured in EDIR Amount settings.",
            );
        }
        await Authorization.authorizeTenantOperation(
          context,
          {
            permissionCode: "PERSON_CREATE",
            domainScope: "EDIR",
            productCode: "EDIR",
            resourceType: "EDIR_WORKSPACE",
            resourceId: workspace,
          },
          now,
          tx,
        );
        await tx.$queryRaw`SELECT edir_relationship_id FROM edir.relationship WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_membership_id=${membership}::uuid AND edir_relationship_id=${relationship}::uuid FOR UPDATE`;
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
        if (
          !(["ACTIVE", "SUSPENDED"] as string[]).includes(row.status) ||
          row.effectiveTo
        )
          throw new ConflictException(
            "An ended relationship cannot be edited.",
          );

        const effectiveFrom = inputDate(parsed.data.effectiveFrom, now);
        const normalizedName = parsed.data.relatedPersonName
          .trim()
          .replace(/\s+/g, " ");
        const [givenName = "", fatherName, ...grandfatherNames] =
          normalizedName.split(" ");
        const grandfatherName = grandfatherNames.join(" ") || null;
        if (
          givenName.length > 200 ||
          (fatherName?.length ?? 0) > 200 ||
          (grandfatherName?.length ?? 0) > 200
        )
          throw new BadRequestException(
            "Keep each part of the person's name within 200 characters.",
          );

        const currentName = [
          row.relatedUserRef.givenName,
          row.relatedUserRef.fatherName,
          row.relatedUserRef.grandfatherName,
        ]
          .filter(Boolean)
          .join(" ");
        const nameChanged =
          currentName.trim().replace(/\s+/g, " ").toLocaleLowerCase() !==
          normalizedName.toLocaleLowerCase();
        let relatedUserId = row.relatedUserId;
        if (parsed.data.phone || parsed.data.noPhone) {
          await tx.$queryRaw`SELECT user_id FROM platform.user_account WHERE user_id=${row.relatedUserId}::uuid FOR UPDATE`;
        }
        if (parsed.data.phone) {
          const decision = await resolvePhoneOwner(
            tx,
            tenantId,
            parsed.data.phone,
            row.relatedUserId,
            parsed.data.confirmedPersonId,
          );
          if (decision.action === "LINK") {
            relatedUserId = decision.owner.userId;
            await ensureTenantAccess(tx, tenantId, relatedUserId, actor);
          } else if (
            decision.action === "FREE" ||
            row.relatedUserRef.phone !== parsed.data.phone
          ) {
            await changeSignInPhone(
              tx,
              tenantId,
              row.relatedUserId,
              parsed.data.phone,
            );
            await tx.platformUserAccount.update({
              where: { userId: row.relatedUserId },
              data: { phone: parsed.data.phone },
            });
          }
        } else if (parsed.data.noPhone) {
          await tx.platformUserAccount.update({
            where: { userId: row.relatedUserId },
            data: { phone: null },
          });
        }
        if (nameChanged) {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`EDIR_FAMILY_PERSON:${tenantId}:${normalizedName.toLocaleLowerCase()}`}, 0))::text`;
          const duplicate = await tx.$queryRaw<{ userId: string }[]>`
            SELECT ua.user_id AS "userId"
            FROM platform.user_account ua
            JOIN platform.tenant_access ta
              ON ta.user_id = ua.user_id
             AND ta.tenant_id = ${tenantId}::uuid
             AND ta.access_status = 'ACTIVE'
            WHERE ua.user_id <> ${relatedUserId}::uuid
              AND lower(regexp_replace(btrim(concat_ws(' ', ua.given_name, ua.father_name, ua.grandfather_name)), '[[:space:]]+', ' ', 'g')) = lower(${normalizedName})
            LIMIT 1
          `;
          if (duplicate.length)
            throw new ConflictException(
              "More than one person has this name. Ask your administrator to resolve the matching records.",
            );
        }

        const overlapping = await tx.edirRelationship.findFirst({
          where: {
            tenantId,
            edirMembershipId: membership,
            relatedUserId,
            relationshipType: parsed.data.relationshipType,
            edirRelationshipId: { not: relationship },
            OR: [
              { effectiveTo: null },
              { effectiveTo: { gte: effectiveFrom } },
            ],
          },
          select: { edirRelationshipId: true },
        });
        if (overlapping)
          throw new ConflictException(
            "An overlapping relationship already exists.",
          );

        const nextName = normalizedName;
        await transition(
          tx,
          tenantId,
          workspace,
          actor,
          row,
          "EDIR_FAMILY_UPDATED",
          {
            before: {
              name: currentName,
              relationshipType: row.relationshipType,
              effectiveFrom: date(row.effectiveFrom),
              phone: row.relatedUserRef.phone,
            },
            after: {
              name: nextName,
              relationshipType: parsed.data.relationshipType,
              effectiveFrom: parsed.data.effectiveFrom,
              phone: parsed.data.noPhone
                ? null
                : parsed.data.phone ?? row.relatedUserRef.phone,
            },
          },
        );
        if (nameChanged) {
          await tx.platformUserAccount.update({
            where: { userId: relatedUserId },
            data: {
              givenName,
              fatherName: fatherName || null,
              grandfatherName,
            },
          });
        }
        const updated = await tx.edirRelationship.update({
          where: { edirRelationshipId: relationship },
          data: {
            relatedUserId,
            relationshipType: parsed.data.relationshipType,
            effectiveFrom,
          },
          select: fields,
        });
        if (
          relatedUserId !== row.relatedUserId &&
          row.relatedUserId === (owner.currentHeadUserId ?? owner.userId)
        ) {
          await tx.edirMembership.update({
            where: { edirMembershipId: membership },
            data: { currentHeadUserId: relatedUserId },
          });
          const succession = await tx.edirHouseholdHeadSuccession.findFirst({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              edirMembershipId: membership,
              successorUserId: row.relatedUserId,
            },
            orderBy: [{ recordedAt: "desc" }, { successionId: "desc" }],
            select: { successionId: true },
          });
          if (succession) {
            const successorName = [
              updated.relatedUserRef.givenName,
              updated.relatedUserRef.fatherName,
              updated.relatedUserRef.grandfatherName,
            ]
              .filter(Boolean)
              .join(" ");
            await tx.edirHouseholdHeadSuccession.update({
              where: { successionId: succession.successionId },
              data: {
                successorUserId: relatedUserId,
                successorName,
                successorPhone: updated.relatedUserRef.phone,
              },
            });
          }
        }
        return dto(updated);
      },
    );
  }
  listRequests(headers: Headers, tenant: string, workspace: string, membership: string) {
    return edirOperation(headers, tenant, "EDIR_FAMILY_READ", workspace, async (tx, _actor, tenantId) => {
      await member(tx, tenantId, workspace, membership);
      const requests = await tx.edirFamilyRelationshipRequest.findMany({
        where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: membership },
        orderBy: [{ status: "asc" }, { submittedAt: "desc" }],
        select: {
          requestId: true,
          edirMembershipId: true,
          requesterUserId: true,
          relatedPersonName: true,
          relatedPersonPhone: true,
          relationshipType: true,
          effectiveFrom: true,
          status: true,
          submittedAt: true,
          reviewedAt: true,
          reviewNote: true,
        },
      });
      return {
        requests: requests.map((request) => ({
          requestId: request.requestId,
          membershipId: request.edirMembershipId,
          requesterUserId: request.requesterUserId,
          relatedPersonName: request.relatedPersonName,
          relatedPersonPhone: request.relatedPersonPhone,
          relationshipType: request.relationshipType,
          effectiveFrom: date(request.effectiveFrom),
          status: request.status,
          submittedAt: request.submittedAt.toISOString(),
          reviewedAt: request.reviewedAt?.toISOString() ?? null,
          reviewNote: request.reviewNote,
        })),
        totalPending: requests.filter((request) => request.status === "PENDING").length,
      };
    });
  }

  decideRequest(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    requestId: string,
    body: unknown,
  ) {
    return edirOperation(headers, tenant, "EDIR_FAMILY_MANAGE", workspace, async (tx, actor, tenantId, now, context) => {
      await requireEdirOfficer(tx, context, workspace, now);
      const parsed = EdirValidation.FamilyRelationshipRequestDecision.safeParse(body);
      if (!parsed.success || !SharedValidation.UuidSchema.safeParse(requestId).success) throw new BadRequestException();
      const { ws, row: owner } = await member(tx, tenantId, workspace, membership, true);
      const request = await tx.edirFamilyRelationshipRequest.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: membership, requestId, status: "PENDING" },
      });
      if (!request) throw new NotFoundException("This family request is no longer awaiting review.");

      if (parsed.data.decision === "APPROVED") {
        if (ws.status !== "ACTIVE" || owner.currentStatus !== "ACTIVE") throw new ConflictException("This EDIR membership is not active.");
        const person = await personForFamilyMember(tx, tenantId, workspace, actor, request.relatedPersonName, now, context, request.relatedPersonPhone, parsed.data.confirmedPersonId);
        if (person.userId === owner.userId || person.userId === owner.currentHeadUserId) throw new BadRequestException("A member cannot be related to themselves.");
        if (person.accountStatus !== "ACTIVE") throw new ConflictException("The proposed family member is not active.");
        if (await tx.edirRelationship.findFirst({
          where: {
            tenantId,
            edirMembershipId: membership,
            relatedUserId: person.userId,
            relationshipType: request.relationshipType,
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: request.effectiveFrom } }],
          },
          select: { edirRelationshipId: true },
        })) throw new ConflictException("An overlapping family relationship already exists.");

        const relationship = await tx.edirRelationship.create({
          data: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
            relatedUserId: person.userId,
            relationshipType: request.relationshipType,
            effectiveFrom: request.effectiveFrom,
            status: "ACTIVE",
            verifiedByUserId: actor,
            verifiedAt: now,
          },
          select: fields,
        });
        await transition(tx, tenantId, workspace, actor, relationship, "EDIR_FAMILY_ESTABLISHED");
      }

      const updated = await tx.edirFamilyRelationshipRequest.update({
        where: { requestId },
        data: {
          status: parsed.data.decision,
          reviewedAt: now,
          reviewedByUserId: actor,
          reviewNote: parsed.data.reviewNote || null,
        },
        select: { requestId: true, status: true, reviewedAt: true, reviewNote: true },
      });
      const householdHead = await tx.platformUserAccount.findFirst({
        where: { userId: owner.userId },
        select: { givenName: true, fatherName: true, grandfatherName: true },
      });
      const householdHeadName = householdHead
        ? [householdHead.givenName, householdHead.fatherName, householdHead.grandfatherName].filter(Boolean).join(" ")
        : null;
      await audit(
        tx,
        tenantId,
        actor,
        "EDIR_FAMILY_RELATIONSHIP_REQUEST",
        requestId,
        parsed.data.decision === "APPROVED" ? "EDIR_FAMILY_REQUEST_APPROVED" : "EDIR_FAMILY_REQUEST_REJECTED",
        {
          "Household head": householdHeadName,
          "Member index": owner.memberNumber,
          "Requested family member": request.relatedPersonName,
          Relationship: request.relationshipType,
        },
      );
      await createInAppNotifications(tx, { tenantId, workspaceId: workspace, eventType: parsed.data.decision === "APPROVED" ? "EDIR_FAMILY_REQUEST_APPROVED" : "EDIR_FAMILY_REQUEST_REJECTED", userIds: [request.requesterUserId ?? owner.userId], payload: { requestId, relatedPersonName: request.relatedPersonName, relationshipType: request.relationshipType, reviewNote: parsed.data.reviewNote || null }, now });
      return { requestId: updated.requestId, status: updated.status, reviewedAt: updated.reviewedAt?.toISOString() ?? null, reviewNote: updated.reviewNote };
    });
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
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
        const parsed = EdirValidation.FamilyStatus.safeParse(body);
        if (!parsed.success || !SharedValidation.UuidSchema.safeParse(relationship).success)
          throw new BadRequestException();
        const { row: owner } = await member(
          tx,
          tenantId,
          workspace,
          membership,
          true,
        );
        const row = await tx.edirRelationship.findFirst({
          where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: membership, edirRelationshipId: relationship },
          select: fields,
        });
        if (!row) throw new NotFoundException();
        if (row.status === "ENDED" || row.effectiveTo)
          throw new ConflictException("An ended relationship cannot change status. Extend it to create a new period.");
        if (row.lifeStatus === parsed.data.status)
          throw new ConflictException(`Family member is already ${parsed.data.status.toLowerCase()}.`);
        const updated = await tx.edirRelationship.update({
          where: { edirRelationshipId: relationship },
          data: { lifeStatus: parsed.data.status },
          select: fields,
        });
        if (
          updated.relatedUserId === (owner.currentHeadUserId ?? owner.userId) &&
          owner.headLifeStatus !== updated.lifeStatus
        ) {
          await tx.edirMembership.update({
            where: { edirMembershipId: membership },
            data: { headLifeStatus: updated.lifeStatus },
          });
          await audit(
            tx,
            tenantId,
            actor,
            "EDIR_MEMBERSHIP",
            membership,
            "EDIR_HOUSEHOLD_HEAD_LIFE_STATUS_SYNCED_FROM_FAMILY",
            {
              before: { "Head of the household life status": owner.headLifeStatus },
              after: { "Head of the household life status": updated.lifeStatus },
            },
          );
        }
        await audit(tx, tenantId, actor, "EDIR_FAMILY_RELATIONSHIP", relationship, "EDIR_FAMILY_LIFE_STATUS_UPDATED", {
          before: { "Life status": row.lifeStatus },
          after: { "Life status": updated.lifeStatus },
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
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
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
  /**
   * Removes a family member from the household. A family member with no
   * activity is deleted permanently; one with recorded activity is ended so
   * the history stays intact.
   */
  remove(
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
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
        const parsed = EdirValidation.FamilyEnd.safeParse(body);
        if (
          !parsed.success ||
          !SharedValidation.UuidSchema.safeParse(relationship).success
        )
          throw new BadRequestException();
        const { row: owner } = await member(
          tx,
          tenantId,
          workspace,
          membership,
          true,
        );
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
        const blocker = await relationshipDeleteBlocker(
          tx,
          tenantId,
          workspace,
          owner,
          row,
        );
        if (!blocker) {
          await tx.edirRelationshipHistory.deleteMany({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              edirRelationshipId: relationship,
            },
          });
          await tx.edirRelationship.delete({
            where: { edirRelationshipId: relationship },
          });
          await audit(
            tx,
            tenantId,
            actor,
            "EDIR_FAMILY_RELATIONSHIP",
            relationship,
            "EDIR_FAMILY_DELETED",
            {
              membershipId: membership,
              relatedUserId: row.relatedUserId,
              relationshipType: row.relationshipType,
            },
          );
          return { deleted: true as const, relationship: null };
        }
        if (
          !(["ACTIVE", "SUSPENDED"] as string[]).includes(row.status) ||
          row.effectiveTo
        )
          throw new ConflictException(
            `${blocker} The relationship has already ended.`,
          );
        const effectiveTo = inputDate(parsed.data.effectiveTo, now);
        if (effectiveTo < row.effectiveFrom)
          throw new BadRequestException("End date precedes the start date.");
        await transition(
          tx,
          tenantId,
          workspace,
          actor,
          row,
          "EDIR_FAMILY_ENDED",
          {
            reason: blocker,
          },
        );
        const ended = await tx.edirRelationship.update({
          where: { edirRelationshipId: relationship },
          data: { status: "ENDED", effectiveTo },
          select: fields,
        });
        return { deleted: false as const, relationship: dto(ended) };
      },
    );
  }
}
