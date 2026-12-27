import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { addisCalendarDate, addisDayStart } from "../../bootstrap/time.js";
import { Prisma, type TenantTransaction } from "@biquedir/database";
import { EdirValidation } from "@biquedir/validation";
import { edirOperation, ownedWorkspace, audit, isEdirOfficer, requireEdirOfficer } from "../workspace/edir-operation.js";
import { currentEdirFinancialAmountSettings } from "../settings/financial-amount-settings.service.js";
import { validateInstallment } from "../../finance/payment-recording.js";
import { assertEdirFeature, queueEdirSms } from "../../platform/subscription-plans/entitlements.js";
import { createInAppNotifications, membershipUserId } from "../../platform/notifications/in-app.js";
import { queueSms, renderSmsTemplate } from "../../comms/emit-sms.js";
import { householdAccountId, householdHeadContacts } from "../household-access.js";
import { endHouseholdHeadOffice } from "../household-office.js";
import { assertNotSupportAccess } from "../../platform/support-access/support-access.js";

const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
const personName = (person: { givenName: string; fatherName: string | null; grandfatherName: string | null }) => [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
const jsonNote = (value: Prisma.JsonValue | null) => value && typeof value === "object" && !Array.isArray(value) && typeof value.note === "string" ? value.note : null;
function supportKey(relationship: string | null | undefined): keyof ReturnType<typeof currentEdirFinancialAmountSettings>["supportAmounts"] {
  return relationship && ["SPOUSE", "CHILD", "FATHER", "MOTHER"].includes(relationship)
    ? relationship as "SPOUSE" | "CHILD" | "FATHER" | "MOTHER"
    : "HEAD_OF_HOUSEHOLD";
}

async function ensureWorkspaceMember(tx: TenantTransaction, tenantId: string, workspaceId: string, membershipId: string) {
  const member = await tx.edirMembership.findFirst({
    where: { tenantId, edirWorkspaceId: workspaceId, edirMembershipId: membershipId },
    include: { userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } },
  });
  if (!member) throw new NotFoundException("Member record is unavailable.");
  return member;
}

async function activeRuleVersion(tx: TenantTransaction, tenantId: string, workspaceId: string, now: Date) {
  const version = await tx.edirRuleVersion.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId, status: "ACTIVE", effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }, orderBy: { versionNo: "desc" } });
  if (!version) throw new ConflictException("Configure and activate EDIR rules before opening a support case.");
  return version;
}

async function markSupportedFamilyMemberDeceased(
  tx: TenantTransaction,
  tenantId: string,
  workspaceId: string,
  actor: string,
  benefitCase: { benefitType: string; eligibleRelationshipId: string | null; edirMembershipId: string; deathEventId: string | null },
) {
  if (benefitCase.benefitType !== "DEATH_SUPPORT") return;
  if (!benefitCase.eligibleRelationshipId) {
    const membershipId = benefitCase.edirMembershipId;
    await tx.$queryRaw`SELECT edir_membership_id FROM edir.membership WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspaceId}::uuid AND edir_membership_id=${membershipId}::uuid FOR UPDATE`;
    const membership = await tx.edirMembership.findFirst({
      where: { tenantId, edirWorkspaceId: workspaceId, edirMembershipId: membershipId },
      select: { headLifeStatus: true, userId: true, currentHeadUserId: true, memberRole: true },
    });
    if (!membership || membership.headLifeStatus === "DECEASED") return;
    // headLifeStatus describes the current head. A death recorded for a head who
    // has since been replaced by a successor must not mark the successor deceased.
    const event = benefitCase.deathEventId
      ? await tx.edirDeathEvent.findFirst({ where: { tenantId, deathEventId: benefitCase.deathEventId }, select: { subjectUserId: true } })
      : null;
    if (event?.subjectUserId && event.subjectUserId !== (membership.currentHeadUserId ?? membership.userId)) return;
    // The head's office ends with them; the household stays a member household.
    const endedOffices = await endHouseholdHeadOffice(tx, tenantId, workspaceId, membership.currentHeadUserId ?? membership.userId, new Date());
    const formerOffice = membership.memberRole !== "MEMBER" ? membership.memberRole : null;
    await tx.edirMembership.update({
      where: { edirMembershipId: membershipId },
      data: { headLifeStatus: "DECEASED", ...(formerOffice ? { memberRole: "MEMBER" } : {}) },
    });
    await audit(tx, tenantId, actor, "EDIR_MEMBERSHIP", membershipId, "EDIR_HOUSEHOLD_HEAD_MARKED_DECEASED_BY_SUPPORT", {
      before: { "Head of the household life status": membership.headLifeStatus, ...(formerOffice ? { "Household role": formerOffice } : {}) },
      after: {
        "Head of the household life status": "DECEASED",
        ...(formerOffice || endedOffices.length ? { "Household role": "MEMBER", "Office": `${(formerOffice ?? endedOffices[0]).toLowerCase()} office ended on the head's death` } : {}),
      },
      ...(benefitCase.deathEventId ? { deathEventId: benefitCase.deathEventId } : {}),
    });
    return;
  }
  const relationshipId = benefitCase.eligibleRelationshipId;
  await tx.$queryRaw`SELECT edir_relationship_id FROM edir.relationship WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspaceId}::uuid AND edir_relationship_id=${relationshipId}::uuid FOR UPDATE`;
  const relationship = await tx.edirRelationship.findFirst({
    where: { tenantId, edirWorkspaceId: workspaceId, edirRelationshipId: relationshipId },
    select: { lifeStatus: true },
  });
  if (!relationship || relationship.lifeStatus === "DECEASED") return;
  await tx.edirRelationship.update({
    where: { edirRelationshipId: relationshipId },
    data: { lifeStatus: "DECEASED" },
  });
  await audit(tx, tenantId, actor, "EDIR_FAMILY_RELATIONSHIP", relationshipId, "EDIR_FAMILY_MEMBER_MARKED_DECEASED_BY_SUPPORT", {
    before: { "Life status": relationship.lifeStatus },
    after: { "Life status": "DECEASED" },
    ...(benefitCase.deathEventId ? { deathEventId: benefitCase.deathEventId } : {}),
  });
}

/** Death reports a member sent that an officer has not reviewed yet. */
export const DEATH_REPORT_PENDING = "PENDING_REVIEW";
export const DEATH_REPORT_REJECTED = "REJECTED";
export const DEATH_REPORT_CANCELLED = "CANCELLED";

/** Refuse support and activity work on a member report that is unreviewed or rejected. */
function assertDeathEventConfirmed(status: string) {
  if (status === DEATH_REPORT_PENDING) throw new ConflictException("Confirm this member's death report before recording support or assigning activities.");
  if (status === DEATH_REPORT_REJECTED) throw new ConflictException("This death report was rejected.");
  if (status === DEATH_REPORT_CANCELLED) throw new ConflictException("This death report was cancelled.");
}

async function restoreLifeStatusIfReportChanged(
  tx: TenantTransaction,
  tenantId: string,
  actor: string,
  event: {
    deathEventId: string;
    edirWorkspaceId: string;
    subjectMembershipId: string | null;
    subjectUserId: string | null;
    reportedAt: Date;
    reportedByUserId: string | null;
    verifiedAt: Date | null;
    verifiedByUserId: string | null;
    status: string;
  },
  cases: Array<{ eligibleRelationshipId: string | null }>,
) {
  if (
    !event.subjectMembershipId ||
    !event.subjectUserId ||
    !["REPORTED", "VERIFIED"].includes(event.status) ||
    cases.length === 0
  ) return;

  const relationshipId = cases.find((benefitCase) => benefitCase.eligibleRelationshipId)?.eligibleRelationshipId;
  const reportWasFamilyMember = Boolean(relationshipId);
  const membership = await tx.edirMembership.findFirst({
    where: { tenantId, edirWorkspaceId: event.edirWorkspaceId, edirMembershipId: event.subjectMembershipId },
    select: { edirMembershipId: true, userId: true, currentHeadUserId: true, headLifeStatus: true },
  });
  if (!membership) return;

  const isCurrentHead = event.subjectUserId === (membership.currentHeadUserId ?? membership.userId);
  const relationship = relationshipId
    ? await tx.edirRelationship.findFirst({
        where: { tenantId, edirWorkspaceId: event.edirWorkspaceId, edirRelationshipId: relationshipId },
        select: { edirRelationshipId: true, lifeStatus: true },
      })
    : isCurrentHead
      ? null
      : await tx.edirRelationship.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: event.edirWorkspaceId,
            edirMembershipId: event.subjectMembershipId,
            relatedUserId: event.subjectUserId,
          },
          orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
          select: { edirRelationshipId: true, lifeStatus: true },
        });

  const resourceType = reportWasFamilyMember ? "EDIR_FAMILY_RELATIONSHIP" : "EDIR_MEMBERSHIP";
  const resourceId = reportWasFamilyMember
    ? relationship?.edirRelationshipId ?? relationshipId!
    : membership.edirMembershipId;
  const action = reportWasFamilyMember
    ? "EDIR_FAMILY_MEMBER_MARKED_DECEASED_BY_SUPPORT"
    : "EDIR_HOUSEHOLD_HEAD_MARKED_DECEASED_BY_SUPPORT";
  const field = reportWasFamilyMember ? "Life status" : "Head of the household life status";
  const priorStatus = reportWasFamilyMember
    ? relationship?.lifeStatus
    : isCurrentHead
      ? membership.headLifeStatus
      : relationship?.lifeStatus;
  if (priorStatus !== "DECEASED") return;

  const referenceAt = event.status === "REPORTED" ? event.reportedAt : event.verifiedAt ?? event.reportedAt;
  const actorId = event.status === "REPORTED" ? event.reportedByUserId : event.verifiedByUserId;
  const auditWindowStart = new Date(referenceAt.getTime() - 2 * 60 * 1000);
  const auditWindowEnd = new Date(referenceAt.getTime() + 2 * 60 * 1000);
  const relatedFamilyId = relationship?.edirRelationshipId ?? null;
  const matchingAudit = await tx.$queryRaw<Array<{ changed: boolean }>>`
    WITH report_mark AS (
      SELECT occurred_at
      FROM audit.audit_event
      WHERE tenant_id=${tenantId}::uuid
        AND resource_type=${resourceType}
        AND resource_id=${resourceId}::uuid
        AND action=${action}
        AND context_json->'before'->>${field}='ALIVE'
        AND context_json->'after'->>${field}='DECEASED'
        AND (
          context_json->>'deathEventId'=${event.deathEventId}
          OR (
            context_json->>'deathEventId' IS NULL
            AND actor_user_id=${actorId}::uuid
            AND occurred_at BETWEEN ${auditWindowStart} AND ${auditWindowEnd}
          )
        )
      ORDER BY occurred_at DESC
      LIMIT 1
    )
    SELECT EXISTS (
      SELECT 1
      FROM report_mark
      WHERE NOT EXISTS (
        SELECT 1
        FROM audit.audit_event later
        WHERE later.tenant_id=${tenantId}::uuid
          AND later.occurred_at > report_mark.occurred_at
          AND (
            (
              later.resource_type=${resourceType}
              AND later.resource_id=${resourceId}::uuid
              AND later.action IN (
                'EDIR_HOUSEHOLD_HEAD_MARKED_DECEASED_BY_SUPPORT',
                'EDIR_HOUSEHOLD_HEAD_LIFE_STATUS_UPDATED',
                'EDIR_HOUSEHOLD_HEAD_LIFE_STATUS_SYNCED_FROM_FAMILY',
                'EDIR_FAMILY_MEMBER_MARKED_DECEASED_BY_SUPPORT',
                'EDIR_FAMILY_LIFE_STATUS_UPDATED',
                'EDIR_FAMILY_LIFE_STATUS_SYNCED_FROM_HEAD',
                'EDIR_DEATH_REPORT_REMOVAL_LIFE_STATUS_RESTORED'
              )
            )
            OR (
              ${relatedFamilyId}::uuid IS NOT NULL
              AND later.resource_type='EDIR_FAMILY_RELATIONSHIP'
              AND later.resource_id=${relatedFamilyId}::uuid
              AND later.action IN (
                'EDIR_FAMILY_MEMBER_MARKED_DECEASED_BY_SUPPORT',
                'EDIR_FAMILY_LIFE_STATUS_UPDATED',
                'EDIR_FAMILY_LIFE_STATUS_SYNCED_FROM_HEAD',
                'EDIR_DEATH_REPORT_REMOVAL_LIFE_STATUS_RESTORED'
              )
            )
          )
      )
    ) AS changed
  `;
  if (!matchingAudit[0]?.changed) return;

  if (relationship) {
    await tx.$queryRaw`SELECT edir_relationship_id FROM edir.relationship WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${event.edirWorkspaceId}::uuid AND edir_relationship_id=${relationship.edirRelationshipId}::uuid FOR UPDATE`;
    const current = await tx.edirRelationship.findFirst({
      where: { tenantId, edirWorkspaceId: event.edirWorkspaceId, edirRelationshipId: relationship.edirRelationshipId },
      select: { lifeStatus: true },
    });
    if (current?.lifeStatus !== "DECEASED") return;
    await tx.edirRelationship.update({
      where: { edirRelationshipId: relationship.edirRelationshipId },
      data: { lifeStatus: "ALIVE" },
    });
  } else {
    await tx.$queryRaw`SELECT edir_membership_id FROM edir.membership WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${event.edirWorkspaceId}::uuid AND edir_membership_id=${membership.edirMembershipId}::uuid FOR UPDATE`;
    const current = await tx.edirMembership.findFirst({
      where: { tenantId, edirWorkspaceId: event.edirWorkspaceId, edirMembershipId: membership.edirMembershipId },
      select: { headLifeStatus: true },
    });
    if (current?.headLifeStatus !== "DECEASED") return;
    await tx.edirMembership.update({
      where: { edirMembershipId: membership.edirMembershipId },
      data: { headLifeStatus: "ALIVE" },
    });
  }

  await tx.$executeRaw`SELECT set_config('app.edir_workspace_id', ${event.edirWorkspaceId}, true)`;
  await audit(tx, tenantId, actor, resourceType, resourceId, "EDIR_DEATH_REPORT_REMOVAL_LIFE_STATUS_RESTORED", {
    before: { [field]: "DECEASED" },
    after: { [field]: "ALIVE" },
    deathEventId: event.deathEventId,
  });
}

export async function removeOrCancelDeathReport(
  tx: TenantTransaction,
  tenantId: string,
  actor: string,
  eventId: string,
  input: unknown,
  now: Date,
  options: { workspaceId?: string; expectedReporterUserId?: string } = {},
) {
  if (input !== undefined && (!input || typeof input !== "object" || Array.isArray(input))) {
    throw new BadRequestException("Provide a valid report cancellation request.");
  }
  const body = (input ?? {}) as { note?: unknown };
  if (body.note !== undefined && (typeof body.note !== "string" || body.note.trim().length > 500)) {
    throw new BadRequestException("Keep the cancellation note within 500 characters.");
  }

  await tx.$queryRaw`SELECT death_event_id FROM edir.death_event WHERE tenant_id=${tenantId}::uuid AND death_event_id=${eventId}::uuid FOR UPDATE`;
  const event = await tx.edirDeathEvent.findFirst({
    where: {
      tenantId,
      deathEventId: eventId,
      ...(options.workspaceId ? { edirWorkspaceId: options.workspaceId } : {}),
      ...(options.expectedReporterUserId ? { reportedByUserId: options.expectedReporterUserId } : {}),
    },
  });
  if (!event) {
    if (options.expectedReporterUserId) throw new ForbiddenException("Only the person who submitted this report can remove or cancel it.");
    throw new NotFoundException("The death report is unavailable.");
  }
  if (event.status === DEATH_REPORT_CANCELLED) throw new ConflictException("This death report has already been cancelled.");

  await tx.$queryRaw`SELECT benefit_case_id FROM edir.benefit_case WHERE tenant_id=${tenantId}::uuid AND death_event_id=${eventId}::uuid FOR UPDATE`;
  const cases = await tx.edirBenefitCase.findMany({
    where: { tenantId, deathEventId: eventId },
    include: {
      edirbenefitapprovalByBenefitCaseId: { select: { decision: true } },
      edirbenefitfulfillmentByBenefitCaseId: { select: { benefitFulfillmentId: true } },
    },
  });
  const hasFinancialSupport = cases.some((benefitCase) =>
    benefitCase.edirbenefitapprovalByBenefitCaseId.some((approval) => approval.decision === "APPROVED") ||
    benefitCase.edirbenefitfulfillmentByBenefitCaseId.length > 0,
  );
  const note = typeof body.note === "string" ? body.note.trim() : "";

  if (hasFinancialSupport) {
    if (!note) throw new BadRequestException("A cancellation note is required when approved or paid financial support exists.");
    const activeAssignments = await tx.edirEventAssistanceAssignment.updateMany({
      where: { tenantId, deathEventId: eventId, status: "ASSIGNED" },
      data: { status: "CANCELLED" },
    });
    await tx.edirBenefitCase.updateMany({
      where: { tenantId, deathEventId: eventId, status: { in: ["OPEN", "APPROVED"] } },
      data: { status: "CANCELLED", closedAt: now },
    });
    await tx.edirDeathEvent.update({
      where: { deathEventId: eventId },
      data: { status: DEATH_REPORT_CANCELLED },
    });
    await tx.$executeRaw`SELECT set_config('app.edir_workspace_id', ${event.edirWorkspaceId}, true)`;
    await audit(tx, tenantId, actor, "EDIR_DEATH_EVENT", eventId, "EDIR_DEATH_REPORT_CANCELLED", {
      before: { Status: event.status },
      after: { Status: DEATH_REPORT_CANCELLED },
      note,
      cancelledActiveAssignments: activeAssignments.count,
    });
    return { eventId, status: DEATH_REPORT_CANCELLED };
  }

  await restoreLifeStatusIfReportChanged(tx, tenantId, actor, event, cases);
  await tx.$executeRaw`SELECT set_config('app.edir_workspace_id', ${event.edirWorkspaceId}, true)`;
  await audit(tx, tenantId, actor, "EDIR_DEATH_EVENT", eventId, "EDIR_DEATH_REPORT_DELETED", {
    before: { Status: event.status },
    after: { Status: "DELETED" },
    deletedSupportCaseCount: cases.length,
  });
  await tx.edirEventAssistanceAssignment.deleteMany({ where: { tenantId, deathEventId: eventId } });
  await tx.edirTirumbaEvent.deleteMany({ where: { tenantId, deathEventId: eventId } });
  const caseIds = cases.map((benefitCase) => benefitCase.benefitCaseId);
  if (caseIds.length) {
    await tx.edirBenefitApproval.deleteMany({ where: { tenantId, benefitCaseId: { in: caseIds } } });
    await tx.edirBenefitCase.deleteMany({ where: { tenantId, benefitCaseId: { in: caseIds } } });
  }
  await tx.edirDeathEvent.delete({ where: { deathEventId: eventId } });
  return { eventId, status: "DELETED" as const };
}

/**
 * Sends the Tirumba notice for a death: SMS (within the plan's allowance) and
 * in-app to every active household's current head except the affected person.
 */
async function sendTirumbaNotice(tx: TenantTransaction, input: {
  tenantId: string; workspaceId: string; actor: string; now: Date; deathEventId: string;
  subjectUserId: string | null; subjectName: string; householdName: string; memberNumber: string; dateOfDeath: string;
}) {
  const { tenantId, workspaceId, actor, now, deathEventId, subjectUserId, subjectName, householdName, memberNumber, dateOfDeath } = input;
  const heads = (await householdHeadContacts(tx, { tenantId, edirWorkspaceId: workspaceId, currentStatus: "ACTIVE" })).filter((head) => head.userId !== subjectUserId);
  const fallbackMessage = `Tirumba notice: ${subjectName} was affected on ${dateOfDeath}.`;
  const message = await renderSmsTemplate(tx, "EDIR_TIRUMBA_REPORTED", fallbackMessage, { affectedPersonName: subjectName, householdName, memberNumber, dateOfDeath });
  const communication = await tx.commsCommunicationEvent.create({ data: {
    tenantId, sourceDomain: "EDIR", sourceEntityType: "EDIR_DEATH_EVENT", sourceEntityId: deathEventId,
    eventType: "EDIR_TIRUMBA_REPORTED", subject: `Tirumba: ${subjectName}`,
    contentPayload: { eventId: deathEventId, affectedPersonName: subjectName, dateOfDeath, message } as Prisma.InputJsonValue,
    status: "QUEUED", createdByUserId: actor,
  } });
  const snapshots = await tx.commsRecipientSnapshot.createManyAndReturn({
    data: heads.filter((head) => head.phone).map((head) => ({ tenantId, communicationEventId: communication.communicationEventId, userId: head.userId, addressValue: head.phone!, recipientRoleContext: "EDIR_MEMBER" })),
    select: { recipientSnapshotId: true },
  });
  const sms = await queueEdirSms(tx, tenantId, workspaceId, snapshots.map(({ recipientSnapshotId }) => recipientSnapshotId), now);
  // In-app: every active member except the affected person, phone or not.
  await createInAppNotifications(tx, { tenantId, workspaceId, communicationEventId: communication.communicationEventId, eventType: "EDIR_TIRUMBA_REPORTED", userIds: heads.map(({ userId }) => userId), payload: { eventId: deathEventId, affectedPersonName: subjectName, householdName, memberNumber, dateOfDeath }, now });
  await tx.edirTirumbaEvent.create({ data: {
    tenantId, deathEventId,
    recipientRuleSnapshot: { recipientType: "ACTIVE_EDIR_MEMBERS", channel: "SMS", excludedPersonId: subjectUserId, queuedRecipients: sms.queued, skippedRecipients: sms.skipped } as Prisma.InputJsonValue,
    messagePayload: { affectedPersonName: subjectName, dateOfDeath, message: fallbackMessage } as Prisma.InputJsonValue,
    status: sms.queued ? "QUEUED" : snapshots.length ? "NOT_SENT" : "NO_RECIPIENTS", createdByUserId: actor,
  } });
  return sms;
}

const etb = (value: Prisma.Decimal) => Number(value.toFixed(2)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Tell the household's current head (the successor after a succession) about a
 * support decision or payment: in-app always, SMS when the head has a phone.
 * The SMS counts toward the EDIR's SMS allowance like every other EDIR SMS.
 */
async function notifyHouseholdHeadOfSupport(tx: TenantTransaction, input: {
  tenantId: string; workspaceId: string; actor: string; now: Date; membershipId: string; caseId: string;
  eventType: "EDIR_SUPPORT_APPROVED" | "EDIR_SUPPORT_REJECTED" | "EDIR_SUPPORT_DELIVERED" | "EDIR_DEATH_REPORT_CONFIRMED" | "EDIR_DEATH_REPORT_REJECTED";
  payload: Record<string, unknown>; subject: string; sms: string; smsValues: Record<string, unknown>;
  /** In-app only when false. */
  sendSms?: boolean;
}) {
  const headUserId = await membershipUserId(tx, input.tenantId, input.membershipId);
  await createInAppNotifications(tx, { tenantId: input.tenantId, workspaceId: input.workspaceId, eventType: input.eventType, userIds: [headUserId], payload: input.payload, now: input.now });
  if (input.sendSms === false) return;
  const [head] = await householdHeadContacts(tx, { tenantId: input.tenantId, edirMembershipId: input.membershipId });
  if (!head?.phone) return;
  await queueSms(tx, {
    tenantId: input.tenantId, sourceDomain: "EDIR", edirWorkspaceId: input.workspaceId,
    sourceEntityType: "EDIR_BENEFIT_CASE", sourceEntityId: input.caseId, eventType: input.eventType,
    subject: input.subject, message: input.sms,
    recipients: [{ userId: head.userId, phone: head.phone, roleContext: "EDIR_MEMBER" }],
    templateVariables: input.smsValues, createdByUserId: input.actor,
  });
}

export class EdirBenefitService {
  searchMembers(headers: Headers, tenant: string, workspace: string, input: unknown) {
    const query = input as { q?: unknown; page?: unknown };
    const search = typeof query?.q === "string" ? query.q.trim().slice(0, 100) : "";
    const page = typeof query?.page === "string" ? Number(query.page) : 1;
    if (!Number.isInteger(page) || page < 1 || page > 100_000) throw new BadRequestException("Choose a valid member page.");
    const where: Prisma.EdirMembershipWhereInput = {
      tenantId: tenant,
      edirWorkspaceId: workspace,
      currentStatus: "ACTIVE",
      ...(search ? { OR: [
        { memberNumber: { contains: search, mode: "insensitive" } },
        { userRef: { is: { OR: [
          { givenName: { contains: search, mode: "insensitive" } },
          { fatherName: { contains: search, mode: "insensitive" } },
          { grandfatherName: { contains: search, mode: "insensitive" } },
        ] } } },
        { currentHeadUserRef: { is: { OR: [
          { givenName: { contains: search, mode: "insensitive" } },
          { fatherName: { contains: search, mode: "insensitive" } },
          { grandfatherName: { contains: search, mode: "insensitive" } },
        ] } } },
      ] } : {}),
    };
    return edirOperation(headers, tenant, "EDIR_MEMBERSHIP_READ", workspace, async (tx, _actor, tenantId) => {
      const [total, rows] = await Promise.all([
        tx.edirMembership.count({ where }),
        tx.edirMembership.findMany({ where, skip: (page - 1) * 5, take: 5, orderBy: [{ createdAt: "desc" }, { edirMembershipId: "desc" }], include: { userRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } }, edirrelationshipByEdirMembershipId: { where: { status: "ACTIVE" }, include: { relatedUserRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } } } } } }),
      ]);
      const reportedEvents = rows.length ? await tx.edirDeathEvent.findMany({
        where: { tenantId, edirWorkspaceId: workspace, subjectMembershipId: { in: rows.map((member) => member.edirMembershipId) }, status: { not: DEATH_REPORT_REJECTED } },
        select: { subjectMembershipId: true, subjectUserId: true },
      }) : [];
      const reported = new Set(reportedEvents.map((event) => `${event.subjectMembershipId}:${event.subjectUserId}`));
      return { page, pageSize: 5, total, memberships: rows.map((member) => {
        const currentHead = member.currentHeadUserRef ?? member.userRef;
        const people = [{ userId: currentHead.userId, name: personName(currentHead), relationship: "HEAD_OF_HOUSEHOLD", reported: reported.has(`${member.edirMembershipId}:${currentHead.userId}`) }];
        if (currentHead.userId !== member.userId) people.push({ userId: member.userId, name: personName(member.userRef), relationship: "FORMER_HEAD", reported: reported.has(`${member.edirMembershipId}:${member.userId}`) });
        for (const relationship of member.edirrelationshipByEdirMembershipId) {
          if (relationship.relatedUserId !== currentHead.userId && relationship.relatedUserId !== member.userId) people.push({ userId: relationship.relatedUserId, name: personName(relationship.relatedUserRef), relationship: relationship.relationshipType, reported: reported.has(`${member.edirMembershipId}:${relationship.relatedUserId}`) });
        }
        return { membershipId: member.edirMembershipId, memberNumber: member.memberNumber, memberName: personName(member.userRef), currentHeadName: currentHead.userId !== member.userId ? personName(currentHead) : null, workspaceName: "EDIR", people };
      }) };
    });
  }

  list(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(headers, tenant, "EDIR_MEMBERSHIP_READ", workspace, async (tx, _actor, tenantId, now, context) => {
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      const [events, cases, memberships, eventAssistance] = await Promise.all([
        tx.edirDeathEvent.findMany({ where: { tenantId, edirWorkspaceId: workspace }, orderBy: [{ reportedAt: "desc" }, { deathEventId: "desc" }], include: { subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, subjectMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } } }),
        tx.edirBenefitCase.findMany({ where: { tenantId, edirWorkspaceId: workspace }, orderBy: [{ openedAt: "desc" }, { benefitCaseId: "desc" }], include: { edirMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, eligibleRelationshipRef: { select: { relationshipType: true } }, deathEventRef: { include: { subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, edirbenefitapprovalByBenefitCaseId: { orderBy: { decidedAt: "desc" }, take: 1 }, edirbenefitfulfillmentByBenefitCaseId: { orderBy: { createdAt: "desc" }, include: { evidenceFileRef: { select: { fileId: true, filename: true, mediaType: true } } } } } }),
        tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE" }, take: 500, orderBy: [{ memberNumber: "asc" }], include: { userRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } }, edirrelationshipByEdirMembershipId: { where: { status: "ACTIVE" }, include: { relatedUserRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } } } } } }),
        tx.edirEventAssistanceAssignment.findMany({ where: { tenantId, edirWorkspaceId: workspace }, orderBy: [{ createdAt: "desc" }, { assignmentId: "desc" }], include: { membershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } } }),
      ]);
      return {
        serverDate: addisCalendarDate(now),
        permissions: { canCancelReports: await isEdirOfficer(tx, context, workspace, now) },
        amountSettings: currentEdirFinancialAmountSettings(workspaceRow.profileJson),
        memberships: memberships.map((member) => {
          const reported = new Set(events.filter((event) => event.subjectMembershipId === member.edirMembershipId && event.status !== DEATH_REPORT_REJECTED).map((event) => event.subjectUserId));
          const currentHead = member.currentHeadUserRef ?? member.userRef;
          const people = [{ userId: currentHead.userId, name: personName(currentHead), relationship: "HEAD_OF_HOUSEHOLD", reported: reported.has(currentHead.userId) }];
          if (currentHead.userId !== member.userId) people.push({ userId: member.userId, name: personName(member.userRef), relationship: "FORMER_HEAD", reported: reported.has(member.userId) });
          for (const relationship of member.edirrelationshipByEdirMembershipId) {
            if (relationship.relatedUserId !== currentHead.userId && relationship.relatedUserId !== member.userId) people.push({ userId: relationship.relatedUserId, name: personName(relationship.relatedUserRef), relationship: relationship.relationshipType, reported: reported.has(relationship.relatedUserId) });
          }
          return { membershipId: member.edirMembershipId, memberNumber: member.memberNumber, memberName: personName(member.userRef), currentHeadName: currentHead.userId !== member.userId ? personName(currentHead) : null, workspaceName: "EDIR", people };
        }),
        events: events.map((event) => ({ eventId: event.deathEventId, membershipId: event.subjectMembershipId, subjectUserId: event.subjectUserId, memberNumber: event.subjectMembershipRef?.memberNumber ?? "-", memberName: event.subjectMembershipRef ? personName(event.subjectMembershipRef.userRef) : event.householdNameSnapshot ?? "-", householdNameWhenRecorded: event.householdNameSnapshot ?? (event.subjectMembershipRef ? personName(event.subjectMembershipRef.userRef) : null), subjectName: event.subjectNameSnapshot ?? (event.subjectUserRef ? personName(event.subjectUserRef) : event.subjectMembershipRef ? personName(event.subjectMembershipRef.userRef) : "-"), dateOfDeath: day(event.dateOfDeath), description: event.description, reportedAt: event.reportedAt.toISOString(), status: event.status })),
        cases: cases.map((item) => {
          const approval = item.edirbenefitapprovalByBenefitCaseId[0];
          const paidAmount = item.edirbenefitfulfillmentByBenefitCaseId.filter((fulfillment) => fulfillment.status === "COMPLETED").reduce((total, fulfillment) => total.plus(fulfillment.fulfilledAmount ?? 0), new Prisma.Decimal(0));
          const totalAmount = approval?.approvedAmount ?? new Prisma.Decimal(0);
          const remainingAmount = Prisma.Decimal.max(new Prisma.Decimal(0), totalAmount.minus(paidAmount));
          return { caseId: item.benefitCaseId, eventId: item.deathEventId, memberNumber: item.edirMembershipRef.memberNumber, memberName: item.deathEventRef?.householdNameSnapshot ?? personName(item.edirMembershipRef.userRef), subjectName: item.deathEventRef?.subjectNameSnapshot ?? (item.deathEventRef?.subjectUserRef ? personName(item.deathEventRef.subjectUserRef) : "-"), relationship: item.eligibleRelationshipRef?.relationshipType ?? "HEAD_OF_HOUSEHOLD", benefitType: item.benefitType, eligibilityStatus: item.eligibilityStatus, status: item.status, openedAt: item.openedAt.toISOString(), paidAmount: paidAmount.toString(), remainingAmount: remainingAmount.toString(), approval: approval ? { decision: approval.decision, amount: approval.approvedAmount?.toString() ?? null, currency: approval.currency?.trim() ?? "ETB", note: jsonNote(approval.approvedValueJson) } : null, fulfillments: item.edirbenefitfulfillmentByBenefitCaseId.map((fulfillment) => ({ type: fulfillment.fulfillmentType, paymentMethod: fulfillment.paymentMethod, amount: fulfillment.fulfilledAmount?.toString() ?? null, currency: fulfillment.currency?.trim() ?? "ETB", date: fulfillment.fulfilledAt?.toISOString() ?? null, status: fulfillment.status, reference: fulfillment.reference, evidence: fulfillment.evidenceFileRef ? { fileId: fulfillment.evidenceFileRef.fileId, filename: fulfillment.evidenceFileRef.filename, mediaType: fulfillment.evidenceFileRef.mediaType } : null })) };
        }),
        eventAssistance: eventAssistance.map((item) => ({ eventId: item.deathEventId, assignmentId: item.assignmentId, membershipId: item.edirMembershipId, memberNumber: item.membershipRef.memberNumber, memberName: personName(item.membershipRef.userRef), assignmentRole: item.assignmentRole, coordinatorMembershipId: item.coordinatorMembershipId, activityType: item.activityType, scheduledDate: item.scheduledDate?.toISOString() ?? null, createdAt: item.createdAt.toISOString(), note: item.note, status: item.status })),
      };
    });
  }

  report(headers: Headers, tenant: string, workspace: string, input: unknown) {
    const data = input as { membershipId?: unknown; subjectUserId?: unknown; dateOfDeath?: unknown; description?: unknown };
    if (typeof data?.membershipId !== "string" || typeof data?.subjectUserId !== "string" || typeof data?.dateOfDeath !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.dateOfDeath)) throw new BadRequestException("Choose a member, the person affected, and the date of death.");
    if (data.description !== undefined && (typeof data.description !== "string" || data.description.trim().length > 2000)) throw new BadRequestException("Keep the event description within 2,000 characters.");
    const dateOfDeath = new Date(`${data.dateOfDeath}T00:00:00.000Z`);
    if (Number.isNaN(dateOfDeath.getTime()) || dateOfDeath.toISOString().slice(0, 10) > addisCalendarDate()) throw new BadRequestException("Date of death must be today or earlier.");
    return edirOperation(headers, tenant, "EDIR_MEMBERSHIP_UPDATE", workspace, async (tx, actor, tenantId, now) => {
      await assertEdirFeature(tx, tenantId, workspace, "deathPayoutTracking");
      const member = await ensureWorkspaceMember(tx, tenantId, workspace, data.membershipId as string);
      const subjectUserId = data.subjectUserId as string;
      const isHead = member.userId === subjectUserId || member.currentHeadUserId === subjectUserId;
      const today = addisDayStart(now);
      const relationship = isHead ? null : await tx.edirRelationship.findFirst({ where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: member.edirMembershipId, relatedUserId: subjectUserId, status: "ACTIVE", effectiveFrom: { lte: today }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: today } }] }, include: { relatedUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } });
      if (!isHead && !relationship) throw new BadRequestException("Select the current household head or an active family member from this EDIR.");
      // A rejected member report does not block recording the death again.
      const reportedEvent = await tx.edirDeathEvent.findFirst({ where: { tenantId, edirWorkspaceId: workspace, subjectMembershipId: member.edirMembershipId, subjectUserId, status: { not: DEATH_REPORT_REJECTED } }, select: { deathEventId: true, status: true } });
      if (reportedEvent?.status === DEATH_REPORT_PENDING) throw new ConflictException("A member already reported this death. Review the report instead of recording it again.");
      if (reportedEvent) throw new ConflictException("An event for this person has already been reported in this household.");
      const version = await activeRuleVersion(tx, tenantId, workspace, now);
      const subjectName = isHead ? personName(member.currentHeadUserRef ?? member.userRef) : personName(relationship!.relatedUserRef);
      // "Household name when recorded": the head at the time of recording (the successor, if any).
      const householdName = personName(member.currentHeadUserRef ?? member.userRef);
      const event = await tx.edirDeathEvent.create({ data: { tenantId, edirWorkspaceId: workspace, subjectMembershipId: member.edirMembershipId, subjectUserId, subjectNameSnapshot: subjectName, householdNameSnapshot: householdName, dateOfDeath, description: typeof data.description === "string" ? data.description.trim() || null : null, reportedByUserId: actor, status: "REPORTED" } });
      const benefitCase = await tx.edirBenefitCase.create({ data: { tenantId, edirWorkspaceId: workspace, deathEventId: event.deathEventId, edirMembershipId: member.edirMembershipId, eligibleRelationshipId: relationship?.edirRelationshipId ?? null, edirRuleVersionId: version.edirRuleVersionId, benefitType: "DEATH_SUPPORT", eligibilityStatus: "PENDING_REVIEW", status: "OPEN" } });
      // Recording the death marks the person deceased straight away (head or family member).
      await markSupportedFamilyMemberDeceased(tx, tenantId, workspace, actor, benefitCase);
      const sms = await sendTirumbaNotice(tx, { tenantId, workspaceId: workspace, actor, now, deathEventId: event.deathEventId, subjectUserId, subjectName, householdName, memberNumber: member.memberNumber, dateOfDeath: data.dateOfDeath as string });
      await audit(tx, tenantId, actor, "EDIR_DEATH_EVENT", event.deathEventId, "EDIR_DEATH_EVENT_REPORTED");
      await audit(tx, tenantId, actor, "EDIR_BENEFIT_CASE", benefitCase.benefitCaseId, "EDIR_BENEFIT_CASE_OPENED");
      return { eventId: event.deathEventId, caseId: benefitCase.benefitCaseId, status: benefitCase.status, recipientsQueued: sms.queued, recipientsSkipped: sms.skipped, memberName: personName(member.userRef), householdNameWhenRecorded: householdName, subjectName };
    });
  }

  removeOrCancelReport(headers: Headers, tenant: string, workspace: string, eventId: string, input: unknown) {
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId, now, context) => {
      await requireEdirOfficer(tx, context, workspace, now);
      await assertEdirFeature(tx, tenantId, workspace, "deathPayoutTracking");
      return removeOrCancelDeathReport(tx, tenantId, actor, eventId, input, now, { workspaceId: workspace });
    });
  }

  support(headers: Headers, tenant: string, workspace: string, eventId: string, input: unknown) {
    const parsed = EdirValidation.BenefitSupportCreate.safeParse(input);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the support details.");
    const data = parsed.data;
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      await assertEdirFeature(tx, tenantId, workspace, "deathPayoutTracking");
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      await tx.$queryRaw`SELECT death_event_id FROM edir.death_event WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND death_event_id=${eventId}::uuid FOR UPDATE`;
      const event = await tx.edirDeathEvent.findFirst({ where: { tenantId, edirWorkspaceId: workspace, deathEventId: eventId }, include: { edirbenefitcaseByDeathEventId: { take: 1 } } });
      const benefitCase = event?.edirbenefitcaseByDeathEventId[0];
      if (!event || !benefitCase) throw new NotFoundException("The event support record is unavailable.");
      assertDeathEventConfirmed(event.status);
      await tx.$queryRaw`SELECT benefit_case_id FROM edir.benefit_case WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND benefit_case_id=${benefitCase.benefitCaseId}::uuid FOR UPDATE`;
      const current = await tx.edirBenefitCase.findFirst({ where: { tenantId, edirWorkspaceId: workspace, benefitCaseId: benefitCase.benefitCaseId }, include: { eligibleRelationshipRef: { select: { relationshipType: true } }, edirbenefitapprovalByBenefitCaseId: { orderBy: { decidedAt: "desc" }, take: 1 }, edirbenefitfulfillmentByBenefitCaseId: { where: { status: "COMPLETED" }, select: { fulfilledAmount: true } } } });
      if (!current || current.status === "CANCELLED") throw new ConflictException("This support case cannot receive more payments.");
      const settings = currentEdirFinancialAmountSettings(workspaceRow.profileJson);
      const relationshipType = current.eligibleRelationshipRef?.relationshipType;
      const relationshipCustomSupportId = relationshipType?.startsWith("CUSTOM_SUPPORT:")
        ? relationshipType.slice("CUSTOM_SUPPORT:".length)
        : undefined;
      const configuredAmount = typeof data.customSupportAmountId === "string"
        ? settings.customSupportAmounts.find((item) => item.id === data.customSupportAmountId)?.amount
        : relationshipCustomSupportId
          ? settings.customSupportAmounts.find((item) => item.id === relationshipCustomSupportId)?.amount
          : settings.supportAmounts[supportKey(relationshipType)];
      const existingApproval = current.edirbenefitapprovalByBenefitCaseId[0];
      const totalSupport = existingApproval?.approvedAmount ?? (configuredAmount ? new Prisma.Decimal(configuredAmount) : null);
      if (!totalSupport || totalSupport.lessThanOrEqualTo(0)) throw new ConflictException("Configure the fixed support amount for this family relationship in EDIR Amount settings first.");
      if (existingApproval && existingApproval.decision !== "APPROVED") throw new ConflictException("This support case has not been approved.");
      const paidSoFar = current.edirbenefitfulfillmentByBenefitCaseId.reduce((total, payment) => total.plus(payment.fulfilledAmount ?? 0), new Prisma.Decimal(0));
      const remaining = Prisma.Decimal.max(new Prisma.Decimal(0), totalSupport.minus(paidSoFar));
      const amount = new Prisma.Decimal(data.amount);
      const isFullyPaid = validateInstallment(amount, remaining, { paid: "This support amount is already fully paid.", exceeds: "Payment cannot exceed the remaining support amount." });
      if (data.evidenceFileId) {
        const evidence = await tx.recordsFileObject.findFirst({ where: { tenantId, fileId: data.evidenceFileId, status: "ACTIVE" }, select: { fileId: true } });
        if (!evidence) throw new BadRequestException("Choose an active evidence document uploaded to this organization.");
      }
      const approval = existingApproval ?? await tx.edirBenefitApproval.create({ data: { tenantId, benefitCaseId: current.benefitCaseId, decision: "APPROVED", approvedAmount: totalSupport, currency: "ETB", approverUserId: actor, approvedValueJson: data.note ? { note: data.note } : undefined } });
      const fulfillment = await tx.edirBenefitFulfillment.create({ data: { tenantId, benefitCaseId: current.benefitCaseId, benefitApprovalId: approval.benefitApprovalId, fulfillmentType: "CASH", paymentMethod: data.paymentMethod, evidenceFileId: data.evidenceFileId ?? null, fulfilledAmount: amount, currency: "ETB", fulfilledAt: now, status: "COMPLETED", reference: data.externalReference || null } });
      await tx.edirBenefitCase.update({ where: { benefitCaseId: current.benefitCaseId }, data: { eligibilityStatus: "ELIGIBLE", status: isFullyPaid ? "CLOSED" : "OPEN", closedAt: isFullyPaid ? now : null } });
      await markSupportedFamilyMemberDeceased(tx, tenantId, workspace, actor, current);
      const remainingAfter = remaining.minus(amount);
      await audit(tx, tenantId, actor, "EDIR_BENEFIT_CASE", current.benefitCaseId, "EDIR_EVENT_CASH_SUPPORT_RECORDED", { after: { "Payment amount": amount.toString(), "Total support": totalSupport.toString(), "Remaining amount": remainingAfter.toString(), "Payment method": data.paymentMethod, "Transaction ID": data.externalReference || "-", "Evidence document": data.evidenceFileId ? "Uploaded" : "-" } });
      const supportedName = event.subjectNameSnapshot ?? "";
      await notifyHouseholdHeadOfSupport(tx, {
        tenantId, workspaceId: workspace, actor, now, membershipId: current.edirMembershipId, caseId: current.benefitCaseId,
        eventType: "EDIR_SUPPORT_DELIVERED",
        payload: { caseId: current.benefitCaseId, eventId, affectedPersonName: supportedName, amount: amount.toFixed(2), remainingAmount: remainingAfter.toFixed(2), currency: "ETB" },
        subject: "EDIR support paid",
        sms: `EDIR support of ETB ${etb(amount)} for ${supportedName} was paid. Remaining: ETB ${etb(remainingAfter)}.`,
        smsValues: { affectedPersonName: supportedName, amount: etb(amount), remainingAmount: etb(remainingAfter), currency: "ETB" },
      });
      return { eventId, supportId: fulfillment.benefitFulfillmentId, amount: amount.toString(), totalAmount: totalSupport.toString(), remainingAmount: remainingAfter.toString(), currency: "ETB", status: isFullyPaid ? "CLOSED" : "OPEN" };
    });
  }

  assignAssistance(headers: Headers, tenant: string, workspace: string, eventId: string, input: unknown) {
    const data = input as { membershipIds?: unknown; assignments?: unknown; activityType?: unknown; scheduledDate?: unknown; note?: unknown };
    const activityTypes = ["COOKING", "SERVING", "CLEANUP", "TRANSPORT", "SETUP", "OTHER"];
    const assignments = Array.isArray(data?.assignments)
      ? data.assignments
      : Array.isArray(data?.membershipIds)
        ? data.membershipIds.map((membershipId) => ({ membershipId, role: "MEMBER" }))
        : [];
    if (assignments.length < 1 || assignments.length > 20000 || assignments.some((entry) => !entry || typeof entry !== "object" || typeof (entry as { membershipId?: unknown }).membershipId !== "string" || !/^[0-9a-f-]{36}$/i.test((entry as { membershipId: string }).membershipId) || !["COORDINATOR", "MEMBER"].includes(String((entry as { role?: unknown }).role)))) throw new BadRequestException("Select one or more EDIR members and assign each a role.");
    const assignmentRows = assignments as { membershipId: string; role: "COORDINATOR" | "MEMBER" }[];
    const memberIds = assignmentRows.map((assignment) => assignment.membershipId);
    if (new Set(memberIds).size !== memberIds.length) throw new BadRequestException("Each member can only be assigned once to this activity.");
    if (!activityTypes.includes(String(data.activityType))) throw new BadRequestException("Choose an activity type.");
    if (typeof data.scheduledDate !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(data.scheduledDate)) throw new BadRequestException("Choose a valid date and time for this activity.");
    if (data.note !== undefined && (typeof data.note !== "string" || data.note.trim().length > 500)) throw new BadRequestException("Keep the activity note within 500 characters.");
    if (data.activityType === "OTHER" && (typeof data.note !== "string" || !data.note.trim())) throw new BadRequestException("Describe the other activity.");
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      await assertEdirFeature(tx, tenantId, workspace, "deathPayoutTracking");
      const scheduledDate = new Date(data.scheduledDate as string);
      if (Number.isNaN(scheduledDate.getTime()) || scheduledDate < now) throw new BadRequestException("Activity date and time must be now or later.");
      await tx.$queryRaw`SELECT death_event_id FROM edir.death_event WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND death_event_id=${eventId}::uuid FOR UPDATE`;
      const event = await tx.edirDeathEvent.findFirst({ where: { tenantId, edirWorkspaceId: workspace, deathEventId: eventId }, select: { deathEventId: true, subjectMembershipId: true, status: true } });
      if (!event) throw new NotFoundException("The selected member event is unavailable.");
      assertDeathEventConfirmed(event.status);
      if (event.subjectMembershipId && memberIds.includes(event.subjectMembershipId)) throw new BadRequestException("The affected household cannot be assigned to support itself.");
      const members = await tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: { in: memberIds }, currentStatus: "ACTIVE" }, select: { edirMembershipId: true } });
      if (members.length !== memberIds.length) throw new NotFoundException("One or more selected EDIR members are unavailable or inactive.");
      const existing = await tx.edirEventAssistanceAssignment.findFirst({ where: { tenantId, deathEventId: eventId, activityType: data.activityType as string, edirMembershipId: { in: memberIds }, status: { not: "CANCELLED" } }, select: { assignmentId: true } });
      if (existing) throw new ConflictException("One or more selected members already have this activity assigned for the event.");
      // A removed (cancelled) assignment would block the unique slot; clear it so the member can be assigned again.
      await tx.edirEventAssistanceAssignment.deleteMany({ where: { tenantId, deathEventId: eventId, activityType: data.activityType as string, edirMembershipId: { in: memberIds }, status: "CANCELLED" } });
      const created = await tx.edirEventAssistanceAssignment.createMany({ data: assignmentRows.map((assignment) => ({ tenantId, edirWorkspaceId: workspace, deathEventId: eventId, edirMembershipId: assignment.membershipId, assignmentRole: assignment.role, coordinatorMembershipId: null, activityType: data.activityType as string, scheduledDate, note: typeof data.note === "string" ? data.note.trim() || null : null, status: "ASSIGNED", assignedByUserId: actor, createdAt: now })) });
      await audit(tx, tenantId, actor, "EDIR_DEATH_EVENT", eventId, "EDIR_EVENT_ASSISTANCE_ASSIGNED");
      const eventName = await tx.edirDeathEvent.findFirst({ where: { tenantId, deathEventId: eventId }, select: { subjectNameSnapshot: true } });
      const assignedUsers = await tx.edirMembership.findMany({ where: { tenantId, edirMembershipId: { in: memberIds } }, select: { edirMembershipId: true, userId: true, currentHeadUserId: true } });
      for (const role of ["COORDINATOR", "MEMBER"] as const) {
        const ids = new Set(assignmentRows.filter((assignment) => assignment.role === role).map((assignment) => assignment.membershipId));
        await createInAppNotifications(tx, { tenantId, workspaceId: workspace, eventType: "EDIR_ACTIVITY_ASSIGNED", userIds: assignedUsers.filter((row) => ids.has(row.edirMembershipId)).map(householdAccountId), payload: { eventId, activityType: data.activityType, scheduledDate: scheduledDate.toISOString(), affectedPersonName: eventName?.subjectNameSnapshot ?? "", role, note: typeof data.note === "string" ? data.note.trim() || null : null }, now });
      }
      return { eventId, assignedCount: created.count, coordinatorCount: assignmentRows.filter((assignment) => assignment.role === "COORDINATOR").length, activityType: data.activityType };
    });
  }

  updateAssistance(headers: Headers, tenant: string, workspace: string, assignmentId: string, input: unknown) {
    const data = input as {
      activityType?: unknown;
      scheduledDate?: unknown;
      note?: unknown;
      role?: unknown;
    };
    const activityTypes = ["COOKING", "SERVING", "CLEANUP", "TRANSPORT", "SETUP", "OTHER"];
    if (data.activityType !== undefined && !activityTypes.includes(String(data.activityType))) {
      throw new BadRequestException("Choose a valid activity type.");
    }
    if (data.scheduledDate !== undefined && (typeof data.scheduledDate !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(data.scheduledDate))) {
      throw new BadRequestException("Choose a valid date and time for this activity.");
    }
    if (data.note !== undefined && (typeof data.note !== "string" || data.note.trim().length > 500)) {
      throw new BadRequestException("Keep the activity note within 500 characters.");
    }
    if (data.role !== undefined && data.role !== "COORDINATOR" && data.role !== "MEMBER") {
      throw new BadRequestException("Choose a valid assignment role.");
    }
    if (data.activityType === "OTHER" && (typeof data.note !== "string" || !data.note.trim())) {
      throw new BadRequestException("Describe the other activity.");
    }
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      await assertEdirFeature(tx, tenantId, workspace, "deathPayoutTracking");
      const assignment = await tx.edirEventAssistanceAssignment.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, assignmentId },
      });
      if (!assignment) throw new NotFoundException("The assigned obligation is unavailable.");
      await tx.$queryRaw`SELECT death_event_id FROM edir.death_event WHERE tenant_id=${tenantId}::uuid AND death_event_id=${assignment.deathEventId}::uuid FOR UPDATE`;
      const event = await tx.edirDeathEvent.findFirst({ where: { tenantId, edirWorkspaceId: workspace, deathEventId: assignment.deathEventId }, select: { status: true } });
      if (!event) throw new NotFoundException("The assigned obligation's event is unavailable.");
      assertDeathEventConfirmed(event.status);
      if (assignment.status !== "ASSIGNED") throw new ConflictException("This assigned obligation is no longer active.");
      const scheduledDate = data.scheduledDate === undefined
        ? assignment.scheduledDate
        : new Date(data.scheduledDate as string);
      if (scheduledDate && scheduledDate < now) {
        throw new BadRequestException("Activity date and time must be now or later.");
      }
      // Same rule as assigning: one active row per event, member and activity; a removed (cancelled) row is cleared.
      if (data.activityType !== undefined && data.activityType !== assignment.activityType) {
        const duplicate = await tx.edirEventAssistanceAssignment.findFirst({
          where: { tenantId, deathEventId: assignment.deathEventId, edirMembershipId: assignment.edirMembershipId, activityType: data.activityType as string, assignmentId: { not: assignmentId } },
          select: { assignmentId: true, status: true },
        });
        if (duplicate && duplicate.status !== "CANCELLED") throw new ConflictException("This member already has this activity assigned for the event.");
        if (duplicate) await tx.edirEventAssistanceAssignment.delete({ where: { assignmentId: duplicate.assignmentId } });
      }
      await tx.edirEventAssistanceAssignment.update({
        where: { assignmentId },
        data: {
          ...(data.activityType !== undefined ? { activityType: data.activityType as string } : {}),
          ...(scheduledDate ? { scheduledDate } : {}),
          ...(data.note !== undefined ? { note: typeof data.note === "string" ? data.note.trim() || null : null } : {}),
          ...(data.role !== undefined ? { assignmentRole: data.role as "COORDINATOR" | "MEMBER" } : {}),
        },
      });
      await audit(tx, tenantId, actor, "EDIR_EVENT_ASSISTANCE", assignmentId, "EDIR_EVENT_ASSISTANCE_UPDATED");
      return { assignmentId, status: "ASSIGNED" };
    });
  }

  removeAssistance(headers: Headers, tenant: string, workspace: string, assignmentId: string) {
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId) => {
      await assertEdirFeature(tx, tenantId, workspace, "deathPayoutTracking");
      const assignment = await tx.edirEventAssistanceAssignment.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, assignmentId },
      });
      if (!assignment) throw new NotFoundException("The assigned obligation is unavailable.");
      await tx.$queryRaw`SELECT death_event_id FROM edir.death_event WHERE tenant_id=${tenantId}::uuid AND death_event_id=${assignment.deathEventId}::uuid FOR UPDATE`;
      const event = await tx.edirDeathEvent.findFirst({ where: { tenantId, edirWorkspaceId: workspace, deathEventId: assignment.deathEventId }, select: { status: true } });
      if (!event) throw new NotFoundException("The assigned obligation's event is unavailable.");
      assertDeathEventConfirmed(event.status);
      if (assignment.status !== "ASSIGNED") throw new ConflictException("This assigned obligation is no longer active.");
      await tx.edirEventAssistanceAssignment.update({
        where: { assignmentId },
        data: { status: "CANCELLED" },
      });
      await audit(tx, tenantId, actor, "EDIR_EVENT_ASSISTANCE", assignmentId, "EDIR_EVENT_ASSISTANCE_REMOVED");
      return { assignmentId, status: "CANCELLED" };
    });
  }

/**
   * An officer reviews a death a member reported. Confirming marks the person
   * deceased, sends the Tirumba notice and lets support be paid. Rejecting needs a
   * reason, closes the support case and tells the household why.
   */
  reviewDeathReport(headers: Headers, tenant: string, workspace: string, eventId: string, input: unknown) {
    const data = input as { decision?: unknown; reason?: unknown };
    if (data?.decision !== "CONFIRM" && data?.decision !== "REJECT") throw new BadRequestException("Choose confirm or reject.");
    const reason = typeof data.reason === "string" ? data.reason.trim() : "";
    if (data.decision === "REJECT" && !reason) throw new BadRequestException("Give the reason for rejecting this report.");
    if (reason.length > 500) throw new BadRequestException("Keep the reason within 500 characters.");
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      await assertEdirFeature(tx, tenantId, workspace, "deathPayoutTracking");
      await tx.$queryRaw`SELECT death_event_id FROM edir.death_event WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND death_event_id=${eventId}::uuid FOR UPDATE`;
      const event = await tx.edirDeathEvent.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, deathEventId: eventId },
        include: { edirbenefitcaseByDeathEventId: { take: 1 }, subjectMembershipRef: { select: { memberNumber: true } } },
      });
      if (!event) throw new NotFoundException("The death report is unavailable.");
      if (event.status !== DEATH_REPORT_PENDING) throw new ConflictException("This death report has already been reviewed.");
      const benefitCase = event.edirbenefitcaseByDeathEventId[0];
      const subjectName = event.subjectNameSnapshot ?? "EDIR member";
      const dateOfDeath = day(event.dateOfDeath) ?? "";
      if (data.decision === "CONFIRM") {
        await tx.edirDeathEvent.update({ where: { deathEventId: eventId }, data: { status: "VERIFIED", verifiedAt: now, verifiedByUserId: actor } });
        if (benefitCase) await markSupportedFamilyMemberDeceased(tx, tenantId, workspace, actor, benefitCase);
        const sms = await sendTirumbaNotice(tx, {
          tenantId, workspaceId: workspace, actor, now, deathEventId: eventId, subjectUserId: event.subjectUserId, subjectName,
          householdName: event.householdNameSnapshot ?? subjectName, memberNumber: event.subjectMembershipRef?.memberNumber ?? "", dateOfDeath,
        });
        await audit(tx, tenantId, actor, "EDIR_DEATH_EVENT", eventId, "EDIR_DEATH_REPORT_CONFIRMED", {
          before: { Status: "Pending review" }, after: { Status: "Confirmed" },
          ...(reason ? { note: reason } : {}),
        });
        if (benefitCase) await notifyHouseholdHeadOfSupport(tx, {
          tenantId, workspaceId: workspace, actor, now, membershipId: benefitCase.edirMembershipId, caseId: benefitCase.benefitCaseId,
          eventType: "EDIR_DEATH_REPORT_CONFIRMED", payload: { eventId, affectedPersonName: subjectName, dateOfDeath },
          subject: "Death report confirmed", sms: "", smsValues: {}, sendSms: false,
        });
        return { eventId, status: "VERIFIED", recipientsQueued: sms.queued, recipientsSkipped: sms.skipped };
      }
      await tx.edirDeathEvent.update({ where: { deathEventId: eventId }, data: { status: DEATH_REPORT_REJECTED, verifiedAt: now, verifiedByUserId: actor } });
      if (benefitCase) {
        await tx.edirBenefitApproval.create({ data: { tenantId, benefitCaseId: benefitCase.benefitCaseId, decision: "REJECTED", approverUserId: actor, approvedValueJson: { note: reason } } });
        await tx.edirBenefitCase.update({ where: { benefitCaseId: benefitCase.benefitCaseId }, data: { eligibilityStatus: "INELIGIBLE", status: "CANCELLED", closedAt: now } });
      }
      await audit(tx, tenantId, actor, "EDIR_DEATH_EVENT", eventId, "EDIR_DEATH_REPORT_REJECTED", {
        before: { Status: "Pending review" }, after: { Status: "Rejected" }, reason,
      });
      if (benefitCase) await notifyHouseholdHeadOfSupport(tx, {
        tenantId, workspaceId: workspace, actor, now, membershipId: benefitCase.edirMembershipId, caseId: benefitCase.benefitCaseId,
        eventType: "EDIR_DEATH_REPORT_REJECTED", payload: { eventId, affectedPersonName: subjectName, dateOfDeath, note: reason },
        subject: "Death report not accepted",
        sms: `Your EDIR death report for ${subjectName} was not accepted: ${reason}`,
        smsValues: { affectedPersonName: subjectName, note: reason },
      });
      return { eventId, status: DEATH_REPORT_REJECTED };
    });
  }

  decide(headers: Headers, tenant: string, workspace: string, caseId: string, input: unknown) {
    const data = input as { decision?: unknown; amount?: unknown; note?: unknown };
    if (!data || !["APPROVED", "REJECTED"].includes(String(data.decision))) throw new BadRequestException("Choose approve or reject.");
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      await assertEdirFeature(tx, tenantId, workspace, "deathPayoutTracking");
      await assertNotSupportAccess(tx, tenantId, actor, "approve support payouts");
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      const linkedCase = await tx.edirBenefitCase.findFirst({ where: { tenantId, edirWorkspaceId: workspace, benefitCaseId: caseId }, select: { deathEventId: true } });
      if (!linkedCase) throw new NotFoundException();
      if (linkedCase.deathEventId) {
        await tx.$queryRaw`SELECT death_event_id FROM edir.death_event WHERE tenant_id=${tenantId}::uuid AND death_event_id=${linkedCase.deathEventId}::uuid FOR UPDATE`;
        const linkedEvent = await tx.edirDeathEvent.findFirst({ where: { tenantId, deathEventId: linkedCase.deathEventId }, select: { status: true } });
        if (!linkedEvent) throw new NotFoundException("The event linked to this support case is unavailable.");
        assertDeathEventConfirmed(linkedEvent.status);
      }
      await tx.$queryRaw`SELECT benefit_case_id FROM edir.benefit_case WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND benefit_case_id=${caseId}::uuid FOR UPDATE`;
      const item = await tx.edirBenefitCase.findFirst({ where: { tenantId, edirWorkspaceId: workspace, benefitCaseId: caseId }, include: { eligibleRelationshipRef: { select: { relationshipType: true } } } });
      if (!item) throw new NotFoundException();
      if (item.status !== "OPEN") throw new ConflictException("This support case has already been reviewed.");
      const configuredAmount = data.decision === "APPROVED" ? currentEdirFinancialAmountSettings(workspaceRow.profileJson).supportAmounts[supportKey(item.eligibleRelationshipRef?.relationshipType)] : null;
      if (data.decision === "APPROVED" && (!configuredAmount || Number(configuredAmount) <= 0)) throw new ConflictException("Configure the fixed support amount for this family relationship in EDIR Amount settings first.");
      const amount = configuredAmount ? new Prisma.Decimal(configuredAmount) : null;
      const approval = await tx.edirBenefitApproval.create({ data: { tenantId, benefitCaseId: caseId, decision: data.decision as string, approvedAmount: amount, currency: amount ? "ETB" : null, approverUserId: actor, approvedValueJson: typeof data.note === "string" && data.note.trim() ? { note: data.note.trim().slice(0, 1000) } : undefined } });
      await tx.edirBenefitCase.update({ where: { benefitCaseId: caseId }, data: { eligibilityStatus: data.decision === "APPROVED" ? "ELIGIBLE" : "INELIGIBLE", status: data.decision as string, closedAt: data.decision === "REJECTED" ? now : null } });
      if (data.decision === "APPROVED" && item.deathEventId) await tx.edirDeathEvent.update({ where: { deathEventId: item.deathEventId }, data: { status: "VERIFIED", verifiedAt: now, verifiedByUserId: actor } });
      if (data.decision === "APPROVED") await markSupportedFamilyMemberDeceased(tx, tenantId, workspace, actor, item);
      await audit(tx, tenantId, actor, "EDIR_BENEFIT_CASE", caseId, `EDIR_BENEFIT_${data.decision}`);
      const decidedEvent = item.deathEventId ? await tx.edirDeathEvent.findFirst({ where: { tenantId, deathEventId: item.deathEventId }, select: { subjectNameSnapshot: true } }) : null;
      const decidedName = decidedEvent?.subjectNameSnapshot ?? "";
      const decisionNote = typeof data.note === "string" ? data.note.trim().slice(0, 300) || null : null;
      await notifyHouseholdHeadOfSupport(tx, {
        tenantId, workspaceId: workspace, actor, now, membershipId: item.edirMembershipId, caseId,
        eventType: data.decision === "APPROVED" ? "EDIR_SUPPORT_APPROVED" : "EDIR_SUPPORT_REJECTED",
        payload: { caseId, eventId: item.deathEventId, affectedPersonName: decidedName, amount: amount?.toString() ?? null, note: decisionNote },
        subject: data.decision === "APPROVED" ? "EDIR support approved" : "EDIR support not approved",
        sms: data.decision === "APPROVED"
          ? `EDIR support of ETB ${amount ? etb(amount) : "-"} for ${decidedName} was approved.`
          : `EDIR support for ${decidedName} was not approved.${decisionNote ? ` ${decisionNote}` : ""}`,
        smsValues: { affectedPersonName: decidedName, amount: amount ? etb(amount) : null, currency: "ETB", note: decisionNote },
      });
      return { caseId, approvalId: approval.benefitApprovalId, status: data.decision };
    });
  }

  fulfill(headers: Headers, tenant: string, workspace: string, caseId: string, input: unknown) {
    const data = input as { type?: unknown; amount?: unknown; reference?: unknown };
    if (!data || !["CASH", "GOODS", "OTHER"].includes(String(data.type))) throw new BadRequestException("Choose a support type.");
    if (data.amount !== undefined && data.amount !== "" && (typeof data.amount !== "string" || !/^\d+(?:\.\d{1,4})?$/.test(data.amount))) throw new BadRequestException("Enter a valid support amount.");
    const amount = data.amount === undefined || data.amount === "" ? null : new Prisma.Decimal(data.amount as string);
    if (amount && (!amount.isFinite() || amount.lessThanOrEqualTo(0))) throw new BadRequestException("Amount must be greater than zero.");
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      await assertNotSupportAccess(tx, tenantId, actor, "record support payouts");
      const linkedCase = await tx.edirBenefitCase.findFirst({ where: { tenantId, edirWorkspaceId: workspace, benefitCaseId: caseId }, select: { deathEventId: true } });
      if (linkedCase?.deathEventId) {
        await tx.$queryRaw`SELECT death_event_id FROM edir.death_event WHERE tenant_id=${tenantId}::uuid AND death_event_id=${linkedCase.deathEventId}::uuid FOR UPDATE`;
        const event = await tx.edirDeathEvent.findFirst({ where: { tenantId, deathEventId: linkedCase.deathEventId }, select: { status: true } });
        if (!event) throw new NotFoundException("The event linked to this support case is unavailable.");
        assertDeathEventConfirmed(event.status);
      }
      await tx.$queryRaw`SELECT benefit_case_id FROM edir.benefit_case WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND benefit_case_id=${caseId}::uuid FOR UPDATE`;
      const item = await tx.edirBenefitCase.findFirst({ where: { tenantId, edirWorkspaceId: workspace, benefitCaseId: caseId, status: "APPROVED" }, include: { edirbenefitapprovalByBenefitCaseId: { where: { decision: "APPROVED" }, orderBy: { decidedAt: "desc" }, take: 1 } } });
      const approval = item?.edirbenefitapprovalByBenefitCaseId[0];
      if (!item || !approval) throw new ConflictException("Approve the case before recording support delivery.");
      if (amount && approval.approvedAmount && amount.greaterThan(approval.approvedAmount)) throw new BadRequestException("Delivered amount cannot exceed the approved support amount.");
      const fulfillment = await tx.edirBenefitFulfillment.create({ data: { tenantId, benefitCaseId: caseId, benefitApprovalId: approval.benefitApprovalId, fulfillmentType: data.type as string, fulfilledAmount: amount, currency: amount ? "ETB" : null, fulfilledAt: now, status: "COMPLETED", reference: typeof data.reference === "string" ? data.reference.trim().slice(0, 200) || null : null } });
      await tx.edirBenefitCase.update({ where: { benefitCaseId: caseId }, data: { status: "CLOSED", closedAt: now } });
      await markSupportedFamilyMemberDeceased(tx, tenantId, workspace, actor, item);
      await audit(tx, tenantId, actor, "EDIR_BENEFIT_CASE", caseId, "EDIR_BENEFIT_FULFILLED");
      const deliveredEvent = item.deathEventId ? await tx.edirDeathEvent.findFirst({ where: { tenantId, deathEventId: item.deathEventId }, select: { subjectNameSnapshot: true } }) : null;
      const deliveredName = deliveredEvent?.subjectNameSnapshot ?? "";
      const deliveredAmount = amount ?? approval.approvedAmount;
      await notifyHouseholdHeadOfSupport(tx, {
        tenantId, workspaceId: workspace, actor, now, membershipId: item.edirMembershipId, caseId,
        eventType: "EDIR_SUPPORT_DELIVERED",
        payload: { caseId, eventId: item.deathEventId, affectedPersonName: deliveredName, amount: deliveredAmount?.toString() ?? null, remainingAmount: deliveredAmount ? "0.00" : null, supportType: data.type },
        subject: "EDIR support delivered",
        sms: deliveredAmount ? `EDIR support of ETB ${etb(deliveredAmount)} for ${deliveredName} was delivered.` : `EDIR support for ${deliveredName} was delivered.`,
        smsValues: { affectedPersonName: deliveredName, amount: deliveredAmount ? etb(deliveredAmount) : null, remainingAmount: deliveredAmount ? "0.00" : null, currency: "ETB" },
      });
      return { caseId, fulfillmentId: fulfillment.benefitFulfillmentId, status: "CLOSED" };
    });
  }
}
