import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@biquedir/database";
import { Authorization } from "@biquedir/auth";
import { EdirValidation, PlatformValidation, SharedValidation } from "@biquedir/validation";
import type { EdirContracts } from "@biquedir/contracts";
import { addisCalendarDate, addisDayStart, addisInstantDayStart } from "../../bootstrap/time.js";
import {
  edirOperation,
  ownedWorkspace,
  requireEdirChairperson,
  requireEdirOfficer,
  audit,
} from "../workspace/edir-operation.js";
import {
  ensureBaselineRegistrationRules,
  effectiveRules,
  assertRegistrationRules,
} from "../rules/registration-rules.js";
import { ensureEdirMemberWorkspaceAccess, setOfficerRole, splitFullName } from "../../platform/roles/officer-roles.js";
import { personForFamilyMember } from "../family/family.service.js";
import { currentEdirFinancialAmountSettings } from "../settings/financial-amount-settings.service.js";
import { assertEdirFeature, assertEdirMemberCapacity, edirMemberCapacity, edirRegistrationDateViolation } from "../../platform/subscription-plans/entitlements.js";
import {
  changeSignInPhone,
  phoneComparisonKey,
} from "../../platform/accounts/sign-in-phone.js";
import { findPersonByPhone } from "../../platform/accounts/person-by-phone.js";
import { assertNotSupportAccess } from "../../platform/support-access/support-access.js";
import { ProfilePhotoService } from "../../platform/profile-photos/profile-photo.service.js";
import { householdAccountId } from "../household-access.js";
import { endHouseholdHeadOffice } from "../household-office.js";
import {
  memberAvatarUris,
  saveMemberAvatar,
} from "../../platform/files/member-avatar.js";
import type { UploadedFilePart } from "../../platform/files/files.service.js";
const fields = {
  edirMembershipId: true,
  edirWorkspaceId: true,
  userId: true,
  memberNumber: true,
  memberRole: true,
  currentStatus: true,
  headLifeStatus: true,
  joinDate: true,
  userRef: {
    select: {
      givenName: true,
      fatherName: true,
      grandfatherName: true,
      profilePhotoUpdatedAt: true,
    },
  },
  // After a succession the household is headed by the successor; lists show their photo.
  currentHeadUserId: true,
  currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true, profilePhotoUpdatedAt: true } },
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
  householdHeadSuccessionHistory: {
    orderBy: { recordedAt: "asc" },
    select: { previousPhone: true, successorPhone: true },
  },
} as const;
/**
 * Why this member can't be deleted, or null when nothing is recorded for them.
 * Any family member ever added (even one now deceased or removed), any payment and any other
 * recorded history blocks deletion permanently. The office role is checked separately, because
 * it can be changed back to Member.
 */
async function memberDeleteBlocker(tx: Prisma.TransactionClient, tenantId: string, membership: string): Promise<string | null> {
  const owned = { tenantId, edirMembershipId: membership };
  const [familyMembers, familyRequests] = await Promise.all([
    tx.edirRelationship.count({ where: owned }),
    tx.edirFamilyRelationshipRequest.count({ where: { ...owned, status: { in: ["PENDING", "APPROVED"] } } }),
  ]);
  if (familyMembers || familyRequests)
    return "Only members without family members can be deleted. Deactivate this member instead.";

  const obligations = await tx.edirContributionObligation.findMany({ where: owned, select: { obligationIdentityId: true } });
  const identityIds = obligations.map((row) => row.obligationIdentityId);
  const [allocations, paymentRequests, advances] = await Promise.all([
    identityIds.length ? tx.financePaymentAllocation.count({ where: { obligationIdentityId: { in: identityIds } } }) : 0,
    tx.edirContributionPaymentRequest.count({ where: owned }),
    tx.edirContributionAdvancePayment.count({ where: { tenantId, membershipId: membership } }),
  ]);
  if (allocations || paymentRequests || advances)
    return "Payments are recorded for this member, so they can't be deleted. Deactivate this member instead.";

  const otherRecords = await Promise.all([
    tx.edirExemption.count({ where: owned }),
    // Being invited is not activity; only a recorded attendance status is.
    tx.edirAttendance.count({ where: { ...owned, attendanceStatus: { not: "INVITED" } } }),
    tx.edirBenefitCase.count({ where: owned }),
    tx.edirEventAssistanceAssignment.count({ where: { tenantId, OR: [{ edirMembershipId: membership }, { coordinatorMembershipId: membership }] } }),
    tx.edirDeathEvent.count({ where: { tenantId, subjectMembershipId: membership } }),
    tx.edirHouseholdHeadSuccession.count({ where: owned }),
    tx.edirHistoricalRegisterEntry.count({ where: owned }),
    tx.edirOfficeHolderAssignment.count({ where: owned }),
  ]);
  if (otherRecords.some(Boolean))
    return "This member has meeting, support or other recorded history, so they can't be deleted. Deactivate this member instead.";
  return null;
}

function dto(
  row:
    | Prisma.EdirMembershipGetPayload<{ select: typeof fields }>
    | Prisma.EdirMembershipGetPayload<{ select: typeof editableFields }>,
  avatarUri?: string | null,
): EdirContracts.Membership {
  return {
    membershipId: row.edirMembershipId,
    workspaceId: row.edirWorkspaceId,
    userId: row.userId,
    memberNumber: row.memberNumber,
    status: row.currentStatus,
    role: row.memberRole as EdirContracts.Membership["role"],
    headLifeStatus: row.headLifeStatus as EdirContracts.Membership["headLifeStatus"],
    joinDate: row.joinDate.toISOString().slice(0, 10),
    person: { ...row.userRef, profilePhotoUpdatedAt: row.userRef.profilePhotoUpdatedAt?.toISOString() ?? null, avatarUri },
    ...("currentHeadUserRef" in row && row.currentHeadUserId && row.currentHeadUserId !== row.userId && row.currentHeadUserRef
      ? { currentHead: {
          userId: row.currentHeadUserId,
          givenName: row.currentHeadUserRef.givenName,
          fatherName: row.currentHeadUserRef.fatherName,
          grandfatherName: row.currentHeadUserRef.grandfatherName,
          profilePhotoUpdatedAt: row.currentHeadUserRef.profilePhotoUpdatedAt?.toISOString() ?? null,
        } }
      : {}),
    ...("householdHeadSuccessionHistory" in row && row.householdHeadSuccessionHistory.length
      ? { householdPhones: {
          successorPhone: row.householdHeadSuccessionHistory.at(-1)?.successorPhone ?? null,
          originalPhone: row.householdHeadSuccessionHistory[0]?.previousPhone ?? null,
        } }
      : {}),
  };
}
export class EdirMembershipService {
  importHouseholds(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_MEMBERSHIP_CREATE", workspace, async (tx, actor, tenantId, now, context) => {
      await requireEdirOfficer(tx, context, workspace, now);
      const parsed = EdirValidation.MembershipImport.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the household workbook and try again.");
      await assertEdirFeature(tx, tenantId, workspace, "selfServiceImport");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const ws = await ownedWorkspace(tx, tenantId, workspace);
      if (ws.status !== "ACTIVE") throw new ConflictException("Workspace is not operational.");
      const recoveredRule = await ensureBaselineRegistrationRules(tx, tenantId, workspace, ws.createdAt, actor);
      if (recoveredRule) await audit(tx, tenantId, actor, "EDIR_RULE_VERSION", recoveredRule.edirRuleVersionId, "EDIR_INITIAL_RULES_ESTABLISHED", {
        source: "LEGACY_WORKSPACE_RULE_RECOVERY", effectiveFrom: recoveredRule.effectiveFrom.toISOString().slice(0, 10),
      });
      if (parsed.data.households.some((household) => household.familyMembers.length)) {
        await Authorization.authorizeTenantOperation(context, {
          permissionCode: "EDIR_FAMILY_MANAGE", domainScope: "EDIR", productCode: "EDIR", resourceType: "EDIR_WORKSPACE", resourceId: workspace,
        }, now, tx);
      }
      const capacity = await assertEdirMemberCapacity(tx, tenantId, workspace, parsed.data.households.length, now);
      const settings = currentEdirFinancialAmountSettings(ws.profileJson);
      const imported: Array<{ householdKey: string; membershipId: string; memberNumber: string; name: string; familyMemberCount: number }> = [];
      let lastMemberNumber = ws.lastMemberNumber;

      for (const [index, household] of parsed.data.households.entries()) {
        const rowNumber = index + 2;
        const joinDate = household.joinDate
          ? new Date(`${household.joinDate}T00:00:00.000Z`)
          : addisDayStart(now);
        const dateViolation = edirRegistrationDateViolation(capacity, joinDate.toISOString().slice(0, 10));
        if (dateViolation) throw new BadRequestException(`Workbook row ${rowNumber}: ${dateViolation}`);
        const currentRule = await effectiveRules(tx, tenantId, workspace, now);
        if (!currentRule) throw new ConflictException(`Workbook row ${rowNumber}: no registration rule version is active today. Check the EDIR's registration settings.`);
        assertRegistrationRules(currentRule.rulePayload);

        const found = await tx.$queryRaw<Array<{ user_id: string; in_tenant: boolean; given_name: string | null; father_name: string | null; grandfather_name: string | null }>>`
          SELECT user_id, in_tenant, given_name, father_name, grandfather_name
          FROM platform.resolve_member_by_phone(${household.phone}, ${tenantId}::uuid)
        `;
        let userId = found[0]?.user_id;
        if (found[0]) {
          const existingName = [found[0].given_name, found[0].father_name, found[0].grandfather_name].filter(Boolean).join(" ").replace(/\s+/g, " ").trim().toLocaleLowerCase();
          if (existingName !== household.name.replace(/\s+/g, " ").trim().toLocaleLowerCase())
            throw new ConflictException(`Workbook row ${rowNumber}: phone belongs to "${[found[0].given_name, found[0].father_name, found[0].grandfather_name].filter(Boolean).join(" ")}". Check the household head name before importing.`);
          if (!found[0].in_tenant) {
            await tx.platformTenantAccess.create({ data: { tenantId, userId: found[0].user_id, accessStatus: "ACTIVE", grantedByUserId: actor } });
          }
          const account = await tx.platformUserAccount.findUnique({ where: { userId: found[0].user_id }, select: { accountStatus: true } });
          if (!account || account.accountStatus !== "ACTIVE") throw new ConflictException(`Workbook row ${rowNumber}: the account for this phone is inactive.`);
        } else {
          await Authorization.authorizeTenantOperation(context, {
            permissionCode: "PERSON_CREATE", domainScope: "EDIR", productCode: "EDIR", resourceType: "EDIR_WORKSPACE", resourceId: workspace,
          }, now, tx);
          const names = splitFullName(household.name);
          await tx.$executeRaw`SELECT set_config('app.tenant_id', '', true)`;
          try {
            const person = await tx.platformUserAccount.create({
              data: { ...names, phone: household.phone, accountStatus: "ACTIVE" },
              select: { userId: true },
            });
            userId = person.userId;
          } finally {
            await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
          }
          await tx.platformTenantAccess.create({ data: { tenantId, userId: userId!, accessStatus: "ACTIVE", grantedByUserId: actor } });
        }

        if (!userId) throw new NotFoundException();
        const headUserId = userId;
        if (await tx.edirMembership.findFirst({ where: { tenantId, edirWorkspaceId: workspace, userId: headUserId }, select: { edirMembershipId: true } }))
          throw new ConflictException(`Workbook row ${rowNumber}: ${household.name} is already registered in this EDIR.`);
        if (lastMemberNumber === 9223372036854775807n) throw new ConflictException("Workspace member-number sequence exhausted.");
        const allocated = await tx.edirWorkspace.update({ where: { edirWorkspaceId: workspace }, data: { lastMemberNumber: { increment: 1n } }, select: { lastMemberNumber: true } });
        lastMemberNumber = allocated.lastMemberNumber;
        const membership = await tx.edirMembership.create({
          data: { tenantId, edirWorkspaceId: workspace, userId: headUserId, memberNumber: allocated.lastMemberNumber.toString(), memberRole: household.role, currentStatus: "ACTIVE", joinDate },
          select: { edirMembershipId: true, memberNumber: true },
        });
        await tx.edirMembershipHistory.create({ data: { tenantId, edirMembershipId: membership.edirMembershipId, status: "ACTIVE", effectiveFrom: addisInstantDayStart(joinDate), changedByUserId: actor } });
        await setOfficerRole(tx, tenantId, actor, headUserId, household.role, { allowPeerChanges: true });
        if (household.role === "MEMBER") await ensureEdirMemberWorkspaceAccess(tx, tenantId, workspace, actor, headUserId);
        await audit(tx, tenantId, actor, "EDIR_MEMBERSHIP", membership.edirMembershipId, "EDIR_MEMBERSHIP_REGISTERED", {
          source: "XLSX_HOUSEHOLD_IMPORT", householdKey: household.householdKey, memberName: household.name, memberNumber: membership.memberNumber, role: household.role,
        });

        for (const [familyIndex, relative] of household.familyMembers.entries()) {
          const familyRow = rowNumber;
          const relationshipType = relative.relationshipType.trim();
          const validStandard = ["SPOUSE", "CHILD", "FATHER", "MOTHER"].includes(relationshipType.toUpperCase());
          const support = settings.customSupportAmounts.find((item) => item.name.trim().toLocaleLowerCase() === relationshipType.toLocaleLowerCase());
          const resolvedType = validStandard ? relationshipType.toUpperCase() : support ? `CUSTOM_SUPPORT:${support.id}` : relationshipType;
          if (!validStandard && !support) throw new BadRequestException(`Workbook row ${familyRow}: family member ${familyIndex + 1} has an unknown relationship type "${relationshipType}".`);
          const effectiveFrom = relative.effectiveFrom ? new Date(`${relative.effectiveFrom}T00:00:00.000Z`) : addisDayStart(now);
          if (effectiveFrom > now) throw new BadRequestException(`Workbook row ${familyRow}: family effective date cannot be in the future.`);
          // A number already on another person links to them when the names match; otherwise the row is rejected.
          const person = await personForFamilyMember(tx, tenantId, workspace, actor, relative.name, now, context, relative.phone, null, { linkSameName: true })
            .catch((error: unknown) => {
              if (error instanceof ConflictException) throw new ConflictException(`Workbook row ${familyRow}: family member "${relative.name}": ${(error.getResponse() as { message?: string }).message ?? error.message}`);
              throw error;
            });
          if (person.userId === headUserId) throw new BadRequestException(`Workbook row ${familyRow}: the head of the household cannot be listed as their own family member.`);
          if (person.accountStatus !== "ACTIVE") throw new ConflictException(`Workbook row ${familyRow}: family member "${relative.name}" is inactive.`);
          const overlap = await tx.edirRelationship.findFirst({ where: {
            tenantId, edirWorkspaceId: workspace, edirMembershipId: membership.edirMembershipId, relatedUserId: person.userId, relationshipType: resolvedType,
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: effectiveFrom } }],
          }, select: { edirRelationshipId: true } });
          if (overlap) throw new ConflictException(`Workbook row ${familyRow}: "${relative.name}" already has an overlapping ${relationshipType.toLocaleLowerCase()} relationship for this household.`);
          const relationship = await tx.edirRelationship.create({ data: {
            tenantId, edirWorkspaceId: workspace, edirMembershipId: membership.edirMembershipId, relatedUserId: person.userId, relationshipType: resolvedType, effectiveFrom, status: "ACTIVE",
          }, select: { edirRelationshipId: true } });
          await tx.edirRelationshipHistory.create({ data: { tenantId, edirWorkspaceId: workspace, edirRelationshipId: relationship.edirRelationshipId, status: "ACTIVE", effectiveFrom, actorUserId: actor } });
          await audit(tx, tenantId, actor, "EDIR_FAMILY_RELATIONSHIP", relationship.edirRelationshipId, "EDIR_FAMILY_ESTABLISHED", {
            source: "XLSX_HOUSEHOLD_IMPORT", householdHead: household.name, memberNumber: membership.memberNumber, relatedPersonName: relative.name, relationshipType: resolvedType, effectiveFrom: effectiveFrom.toISOString().slice(0, 10),
          });
        }
        imported.push({ householdKey: household.householdKey, membershipId: membership.edirMembershipId, memberNumber: membership.memberNumber, name: household.name, familyMemberCount: household.familyMembers.length });
      }
      return { imported, totalMembers: imported.length, totalFamilyMembers: imported.reduce((total, item) => total + item.familyMemberCount, 0) };
    });
  }

  list(headers: Headers, tenant: string, workspace: string, query: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_READ",
      workspace,
      async (tx, _actor, tenantId, now) => {
        await ownedWorkspace(tx, tenantId, workspace);
        const capacity = await edirMemberCapacity(tx, tenantId, workspace, now);
        const parsed = EdirValidation.MembershipList.safeParse(query);
        if (!parsed.success) throw new BadRequestException();
        const where: Prisma.EdirMembershipWhereInput = {
          tenantId,
          edirWorkspaceId: workspace,
        };
        if (parsed.data.status) where.currentStatus = parsed.data.status;
        const conditions: Prisma.EdirMembershipWhereInput[] = [];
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
          conditions.push({
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              {
                createdAt: cursor.createdAt,
                edirMembershipId: { lt: parsed.data.after },
              },
            ],
          });
        }
        if (parsed.data.search) {
          conditions.push({
            OR: [
              {
                memberNumber: {
                  contains: parsed.data.search,
                  mode: "insensitive",
                },
              },
              {
                userRef: {
                  is: {
                    OR: [
                      {
                        givenName: {
                          contains: parsed.data.search,
                          mode: "insensitive",
                        },
                      },
                      {
                        fatherName: {
                          contains: parsed.data.search,
                          mode: "insensitive",
                        },
                      },
                      {
                        grandfatherName: {
                          contains: parsed.data.search,
                          mode: "insensitive",
                        },
                      },
                    ],
                  },
                },
              },
            ],
          });
        }
        if (conditions.length) where.AND = conditions;
        const [rows, totalCount] = await Promise.all([
          tx.edirMembership.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { edirMembershipId: "desc" }],
            skip: parsed.data.page
              ? (parsed.data.page - 1) * parsed.data.limit
              : undefined,
            take: parsed.data.limit + (parsed.data.page ? 0 : 1),
            select: fields,
          }),
          parsed.data.page
            ? tx.edirMembership.count({
                where,
              })
            : Promise.resolve(undefined),
        ]);
        const pageRows = rows.slice(0, parsed.data.limit);
        const avatarUris = await memberAvatarUris(
          tx,
          tenantId,
          pageRows.map((row) => row.userId),
        );
        const memberships = pageRows.map((row) =>
          dto(row, avatarUris.get(row.userId) ?? null),
        );
        const hasMore = parsed.data.page
          ? (parsed.data.page - 1) * parsed.data.limit + memberships.length <
            (totalCount ?? 0)
          : rows.length > parsed.data.limit;
        return {
          memberships,
          hasMore,
          nextCursor: hasMore ? memberships.at(-1)!.membershipId : null,
          capacity,
          ...(parsed.data.page
            ? {
                totalCount,
                page: parsed.data.page,
                pageSize: parsed.data.limit,
              }
            : {}),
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
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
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
        const deletable = (await memberDeleteBlocker(tx, tenantId, membership)) === null;
        const avatarUris = await memberAvatarUris(tx, tenantId, [
          row.userId,
        ]);
        return {
          ...dto(row, avatarUris.get(row.userId) ?? null),
          roleEditable: row.userId !== actor,
          deletable,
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
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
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
        const avatarUris = await memberAvatarUris(tx, tenantId, [
          row.userId,
        ]);
        return {
          ...dto(row, avatarUris.get(row.userId) ?? null),
          roleEditable: row.userId !== actor,
        };
      },
    );
  }
  uploadAvatar(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    file: UploadedFilePart | undefined,
  ) {
    return this.uploadAvatarForMembership(
      headers,
      tenant,
      workspace,
      membership,
      file,
      false,
    );
  }
  uploadHouseholdHeadAvatar(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    file: UploadedFilePart | undefined,
  ) {
    return this.uploadAvatarForMembership(
      headers,
      tenant,
      workspace,
      membership,
      file,
      true,
    );
  }
  private uploadAvatarForMembership(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    file: UploadedFilePart | undefined,
    householdHead: boolean,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_UPDATE",
      workspace,
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
        await ownedWorkspace(tx, tenantId, workspace);
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        await tx.$queryRaw`SELECT edir_membership_id FROM edir.membership WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_membership_id=${membership}::uuid FOR UPDATE`;
        const row = await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
          },
          select: { userId: true, currentHeadUserId: true },
        });
        if (!row) throw new NotFoundException();
        const userId = householdHead
          ? (row.currentHeadUserId ?? row.userId)
          : row.userId;
        await tx.$queryRaw`SELECT user_id FROM platform.user_account WHERE user_id=${userId}::uuid FOR UPDATE`;
        return saveMemberAvatar(tx, tenantId, actor, userId, file);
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
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
        const parsed = EdirValidation.MembershipUpdate.safeParse(body);
        if (!parsed.success) {
          throw new BadRequestException(
            parsed.error.issues[0]?.message ??
              "Review the member details and try again.",
          );
        }
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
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
        // The office belongs to whoever runs the household now: the successor, once one is assigned.
        const roleUserId = householdAccountId(existing);
        if (roleUserId === actor && parsed.data.role !== undefined && parsed.data.role !== existing.memberRole) {
          throw new ForbiddenException("Your own EDIR role is read-only.");
        }
        if (existing.userId === actor && parsed.data.status !== undefined && parsed.data.status !== existing.currentStatus) {
          throw new ForbiddenException("Your own EDIR membership status cannot be changed.");
        }
        // The photo belongs to whoever heads the household now (a successor after a death).
        const photoUserId = householdAccountId(existing);
        // Like a photo request, an officer's own photo is changed by another officer.
        if (photoUserId === actor && parsed.data.profilePhotoFileId !== undefined) {
          throw new ForbiddenException("Another officer must change your own photo.");
        }
        await tx.$queryRaw`SELECT user_id FROM platform.user_account WHERE user_id=${existing.userId}::uuid FOR UPDATE`;
        // A household with a successor: the successor has their own account and number
        // (saved through the successor phone step); the original head's record keeps
        // its original numbers, so phone fields are not applied to it here.
        const successorHousehold = Boolean(existing.currentHeadUserId && existing.currentHeadUserId !== existing.userId);
        if (successorHousehold) {
          delete parsed.data.phone;
          delete parsed.data.alternatePhone;
        }
        if (
          typeof parsed.data.phone === "string" &&
          phoneComparisonKey(existing.userRef.phone) !==
            phoneComparisonKey(parsed.data.phone) &&
          parsed.data.phoneVerificationCode !==
            PlatformValidation.SIMULATED_PHONE_OTP_CODE
        ) {
          throw new BadRequestException("Verify the new phone number before saving.");
        }
        // A new main phone becomes the sign-in number and must be verified by OTP.
        const phoneChange = typeof parsed.data.phone === "string" && parsed.data.phone.trim()
          ? await changeSignInPhone(tx, tenantId, existing.userId, parsed.data.phone.trim())
          : { verificationRequired: false };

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
        const photoChange = parsed.data.profilePhotoFileId;
        if (photoChange === null) {
          await tx.platformUserAccount.update({ where: { userId: photoUserId }, data: { profilePhotoKey: null, profilePhotoMediaType: null, profilePhotoUpdatedAt: null } });
        }
        if (typeof photoChange === "string") {
          await ProfilePhotoService.adoptRegistrationPhoto(tx, tenantId, photoUserId, photoChange, now, true);
        }
        try {
          const result = Object.keys(data).length === 0 ? { count: 1 } : await tx.platformUserAccount.updateMany({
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
        if (parsed.data.status !== undefined && parsed.data.status !== existing.currentStatus) {
          if (!(existing.currentStatus === "ACTIVE" || existing.currentStatus === "INACTIVE")) {
            throw new ConflictException("Only active or inactive EDIR memberships can be changed here.");
          }
          if (parsed.data.status === "INACTIVE") {
            await tx.edirMembershipHistory.updateMany({
              where: {
                tenantId,
                edirMembershipId: existing.edirMembershipId,
                status: "ACTIVE",
                effectiveFrom: { lte: now },
                OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
              },
              data: { effectiveTo: now },
            });
            await tx.edirMembership.update({
              where: { edirMembershipId: existing.edirMembershipId },
              data: { currentStatus: "INACTIVE", exitDate: addisDayStart(now) },
            });
            await tx.edirMembershipHistory.create({
              data: {
                tenantId,
                edirMembershipId: existing.edirMembershipId,
                status: "INACTIVE",
                effectiveFrom: now,
                reason: "Membership inactivated by an authorized EDIR administrator.",
                changedByUserId: actor,
              },
            });
          } else {
            await tx.edirMembershipHistory.updateMany({
              where: { tenantId, edirMembershipId: existing.edirMembershipId, status: "INACTIVE", effectiveTo: null },
              data: { effectiveTo: now },
            });
            await tx.edirMembership.update({
              where: { edirMembershipId: existing.edirMembershipId },
              data: { currentStatus: "ACTIVE", exitDate: null },
            });
            await tx.edirMembershipHistory.create({
              data: {
                tenantId,
                edirMembershipId: existing.edirMembershipId,
                status: "ACTIVE",
                effectiveFrom: now,
                reason: "Membership reactivated by an authorized EDIR administrator.",
                changedByUserId: actor,
              },
            });
          }
        }
        if (parsed.data.role !== undefined) {
          await setOfficerRole(tx, tenantId, actor, roleUserId, parsed.data.role, { allowPeerChanges: true });
          if (parsed.data.role === "MEMBER") {
            await ensureEdirMemberWorkspaceAccess(tx, tenantId, workspace, actor, roleUserId);
          }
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
              Status: existing.currentStatus,
              "Phone number": existing.userRef.phone,
              Email: existing.userRef.email,
              "Identifier type": existing.userRef.identityType,
              "Identifier value": existing.userRef.identityValue,
              "Profile photo": (existing.currentHeadUserRef ?? existing.userRef).profilePhotoUpdatedAt ? "Yes" : "None",
            },
            After: {
              "Given name": updated.userRef.givenName,
              "Father name": updated.userRef.fatherName,
              "Grandfather name": updated.userRef.grandfatherName,
              Role: updated.memberRole,
              Status: updated.currentStatus,
              "Phone number": updated.userRef.phone,
              Email: updated.userRef.email,
              "Identifier type": updated.userRef.identityType,
              "Identifier value": updated.userRef.identityValue,
              "Profile photo": photoChange ? "New photo" : (updated.currentHeadUserRef ?? updated.userRef).profilePhotoUpdatedAt ? "Yes" : "None",
            },
          },
        );
        return { ...dto(updated), ...(phoneChange.verificationRequired ? { phoneVerificationRequired: true } : {}) };
      },
    );
  }

  checkPhoneAvailability(
    headers: Headers,
    tenant: string,
    workspace: string,
    membership: string,
    input: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEMBERSHIP_UPDATE",
      workspace,
      async (tx, _actor, tenantId, now, context) => {
        await requireEdirChairperson(tx, context, workspace, now);
        const ws = await ownedWorkspace(tx, tenantId, workspace);
        if (ws.status !== "ACTIVE") {
          throw new ConflictException("Workspace is not operational.");
        }
        if (!SharedValidation.UuidSchema.safeParse(membership).success) {
          throw new BadRequestException();
        }
        const existing = await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: membership,
          },
          select: { userId: true },
        });
        if (!existing) throw new NotFoundException();

        const body = input as { phone?: unknown };
        const parsed = SharedValidation.EthiopianPhoneSchema.safeParse(
          body?.phone,
        );
        if (!parsed.success) {
          throw new BadRequestException("Enter a valid Ethiopian phone number.");
        }
        const owner = await findPersonByPhone(tx, tenantId, parsed.data);
        return { available: !owner || owner.userId === existing.userId };
      },
    );
  }

  updateHouseholdHeadLifeStatus(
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
        const parsed = EdirValidation.FamilyStatus.safeParse(body);
        if (!parsed.success || !SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        await ownedWorkspace(tx, tenantId, workspace);
        await tx.$queryRaw`SELECT edir_membership_id FROM edir.membership WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_membership_id=${membership}::uuid FOR UPDATE`;
        const current = await tx.edirMembership.findFirst({
          where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: membership },
          select: {
            edirMembershipId: true,
            userId: true,
            currentHeadUserId: true,
            headLifeStatus: true,
            memberRole: true,
          },
        });
        if (!current) throw new NotFoundException();
        if (current.headLifeStatus === parsed.data.status)
          throw new ConflictException(`Head of the household is already ${parsed.data.status.toLowerCase()}.`);
        const currentHeadUserId = current.currentHeadUserId ?? current.userId;
        // A head who dies leaves their office: it is free for an officer to give to any
        // member, the successor included, and the household stays a member household.
        const endedOffices = parsed.data.status === "DECEASED"
          ? await endHouseholdHeadOffice(tx, tenantId, workspace, currentHeadUserId, now)
          : [];
        const formerOffice = parsed.data.status === "DECEASED" && current.memberRole !== "MEMBER" ? current.memberRole : null;
        const updated = await tx.edirMembership.update({
          where: { edirMembershipId: membership },
          data: { headLifeStatus: parsed.data.status, ...(formerOffice ? { memberRole: "MEMBER" } : {}) },
          select: { edirMembershipId: true, headLifeStatus: true },
        });
        if (formerOffice || endedOffices.length) {
          await audit(tx, tenantId, actor, "EDIR_MEMBERSHIP", membership, "EDIR_DECEASED_HEAD_OFFICE_ENDED", {
            before: { "Household role": current.memberRole },
            after: { "Household role": "MEMBER", "Office": `${(formerOffice ?? endedOffices[0]).toLowerCase()} office ended on the head's death` },
          });
        }
        if (currentHeadUserId !== current.userId) {
          const relationships = await tx.edirRelationship.findMany({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              edirMembershipId: membership,
              relatedUserId: currentHeadUserId,
              status: { in: ["ACTIVE", "SUSPENDED"] },
              effectiveTo: null,
            },
            select: { edirRelationshipId: true, lifeStatus: true },
          });
          for (const relationship of relationships) {
            if (relationship.lifeStatus === parsed.data.status) continue;
            await tx.edirRelationship.update({
              where: { edirRelationshipId: relationship.edirRelationshipId },
              data: { lifeStatus: parsed.data.status },
            });
            await audit(
              tx,
              tenantId,
              actor,
              "EDIR_FAMILY_RELATIONSHIP",
              relationship.edirRelationshipId,
              "EDIR_FAMILY_LIFE_STATUS_SYNCED_FROM_HEAD",
              {
                before: { "Life status": relationship.lifeStatus },
                after: { "Life status": parsed.data.status },
              },
            );
          }
        }
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEMBERSHIP",
          membership,
          "EDIR_HOUSEHOLD_HEAD_LIFE_STATUS_UPDATED",
          {
            before: { "Head of the household life status": current.headLifeStatus },
            after: { "Head of the household life status": updated.headLifeStatus },
          },
        );
        return { membershipId: updated.edirMembershipId, lifeStatus: updated.headLifeStatus };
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
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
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

        const today = addisCalendarDate(now);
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
          `${today}T00:00:00.000Z`,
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

  /**
   * Permanently remove a member who was registered but never really used: no family
   * members and nothing paid or recorded for them. Their unpaid contribution charges
   * and penalty fees go with them. Anything with history must be deactivated instead.
   */
  remove(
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
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        await assertNotSupportAccess(tx, tenantId, actor, "delete members");
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
        const ws = await ownedWorkspace(tx, tenantId, workspace);
        if (ws.status !== "ACTIVE")
          throw new ConflictException("Workspace is not operational.");
        await tx.$queryRaw`SELECT edir_membership_id FROM edir.membership WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_membership_id=${membership}::uuid FOR UPDATE`;
        const existing = await tx.edirMembership.findFirst({
          where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: membership },
          select: fields,
        });
        if (!existing) throw new NotFoundException();
        if (existing.memberRole !== "MEMBER")
          throw new ConflictException("Change this member's role to Member before deleting them.");

        const owned = { tenantId, edirMembershipId: membership };
        const blocker = await memberDeleteBlocker(tx, tenantId, membership);
        if (blocker) throw new ConflictException(blocker);

        const obligations = await tx.edirContributionObligation.findMany({
          where: owned,
          select: { edirObligationId: true, obligationIdentityId: true },
        });
        const identityIds = obligations.map((row) => row.obligationIdentityId);

        // Nothing was paid, so the unpaid charges and penalty fees can go with the member.
        const penalties = await tx.edirPenalty.deleteMany({ where: owned });
        const charges = await tx.edirContributionObligation.deleteMany({ where: owned });
        if (identityIds.length)
          await tx.financeObligationIdentity.deleteMany({ where: { tenantId, obligationIdentityId: { in: identityIds } } });
        await tx.edirFamilyRelationshipRequest.deleteMany({ where: owned });
        // Meeting invitations with nothing recorded go with the member.
        const invitations = await tx.edirAttendance.deleteMany({
          where: { ...owned, attendanceStatus: "INVITED" },
        });
        await tx.edirMembershipHistory.deleteMany({ where: owned });
        await tx.edirMembership.delete({ where: { edirMembershipId: membership } });

        // The person keeps their account, but no longer reaches this EDIR as a member.
        const memberRole = await tx.platformRole.findFirst({
          where: { tenantId, roleCode: "EDIR_MEMBER" },
          select: { roleId: true },
        });
        if (memberRole) {
          await tx.platformRoleAssignment.updateMany({
            where: {
              tenantId,
              userId: existing.userId,
              roleId: memberRole.roleId,
              resourceType: "EDIR_WORKSPACE",
              resourceId: workspace,
              OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
            },
            data: { effectiveTo: now },
          });
        }

        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEMBERSHIP",
          membership,
          "EDIR_MEMBERSHIP_DELETED",
          {
            before: {
              memberName: [existing.userRef.givenName, existing.userRef.fatherName, existing.userRef.grandfatherName].filter(Boolean).join(" "),
              memberNumber: existing.memberNumber,
              role: existing.memberRole,
              status: existing.currentStatus,
              joiningDate: existing.joinDate.toISOString().slice(0, 10),
            },
            after: null,
            removedUnpaidCharges: charges.count,
            removedPenaltyFees: penalties.count,
            removedMeetingInvitations: invitations.count,
          },
        );
        return { membershipId: membership, deleted: true };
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
      async (tx, actor, tenantId, now, context) => {
        await requireEdirOfficer(tx, context, workspace, now);
        if (!SharedValidation.UuidSchema.safeParse(membership).success)
          throw new BadRequestException();
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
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

        // An inactive member still holds their place in the plan, so activating uses no more capacity.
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
        const capacity = await assertEdirMemberCapacity(tx, tenantId, workspace, 1, now);
        const recoveredRule = await ensureBaselineRegistrationRules(tx, tenantId, workspace, ws.createdAt, actor);
        if (recoveredRule) await audit(tx, tenantId, actor, "EDIR_RULE_VERSION", recoveredRule.edirRuleVersionId, "EDIR_INITIAL_RULES_ESTABLISHED", {
          source: "LEGACY_WORKSPACE_RULE_RECOVERY", effectiveFrom: recoveredRule.effectiveFrom.toISOString().slice(0, 10),
        });
        const joinDate = parsed.data.joinDate
          ? new Date(`${parsed.data.joinDate}T00:00:00.000Z`)
          : addisDayStart(now);
        const dateViolation = edirRegistrationDateViolation(capacity, joinDate.toISOString().slice(0, 10));
        if (dateViolation) throw new BadRequestException(dateViolation);
        const currentRule = await effectiveRules(tx, tenantId, workspace, now);
        if (!currentRule)
          throw new ConflictException(
            "No registration rule version is active today. Check the EDIR's registration settings.",
          );
        assertRegistrationRules(currentRule.rulePayload);
        const resolvedPeople = await tx.$queryRaw<Array<{ user_id: string; in_tenant: boolean }>>`
          SELECT user_id, in_tenant
          FROM platform.resolve_member_by_phone(${parsed.data.phone}, ${tenantId}::uuid)
        `;
        const resolvedPerson = resolvedPeople[0];
        if (!resolvedPerson) throw new NotFoundException("No account is registered with this phone number. Check the number and try again.");
        const personUserId = resolvedPerson.user_id;
        if (!resolvedPerson.in_tenant) {
          await tx.platformTenantAccess.createMany({
            data: [{ tenantId, userId: personUserId, accessStatus: "ACTIVE", grantedByUserId: actor }],
            skipDuplicates: true,
          });
        }
        const person = await tx.platformUserAccount.findUnique({ where: { userId: personUserId } });
        if (!person) throw new NotFoundException("The account for this phone number is not available in this organization.");
        if (person.accountStatus !== "ACTIVE")
          throw new ConflictException("Person is not active.");
        if (
          await tx.edirMembership.findFirst({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              userId: personUserId,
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
            effectiveFrom: addisInstantDayStart(joinDate),
            changedByUserId: actor,
          },
        });
        // An office belongs to the organization, so it is set here the same way
        // the EQUB side sets it rather than being an EQUB-only capability.
        if (parsed.data.role !== undefined) {
          await setOfficerRole(tx, tenantId, actor, personUserId, parsed.data.role, { allowPeerChanges: true });
        }
        if ((parsed.data.role ?? "MEMBER") === "MEMBER") {
          await ensureEdirMemberWorkspaceAccess(tx, tenantId, workspace, actor, personUserId);
        }
        if (parsed.data.profilePhotoFileId) {
          await ProfilePhotoService.adoptRegistrationPhoto(tx, tenantId, personUserId, parsed.data.profilePhotoFileId, now);
        }
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEMBERSHIP",
          row.edirMembershipId,
          "EDIR_MEMBERSHIP_REGISTERED",
          {
            before: null,
            after: {
              memberName: [row.userRef.givenName, row.userRef.fatherName, row.userRef.grandfatherName].filter(Boolean).join(" "),
              memberNumber: row.memberNumber,
              role: row.memberRole,
              status: row.currentStatus,
              joiningDate: row.joinDate.toISOString().slice(0, 10),
            },
          },
        );
        return dto(row);
      },
    );
  }
}
