import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { Prisma, type TenantTransaction } from "@biquedir/database";
import { edirOperation, ownedWorkspace, audit } from "../workspace/edir-operation.js";
import { currentEdirFinancialAmountSettings } from "../settings/financial-amount-settings.service.js";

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
    include: { userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } },
  });
  if (!member) throw new NotFoundException("Member record is unavailable.");
  return member;
}

async function activeRuleVersion(tx: TenantTransaction, tenantId: string, workspaceId: string, now: Date) {
  const version = await tx.edirRuleVersion.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId, status: "ACTIVE", effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }, orderBy: { versionNo: "desc" } });
  if (!version) throw new ConflictException("Configure and activate EDIR rules before opening a support case.");
  return version;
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
      ] } : {}),
    };
    return edirOperation(headers, tenant, "EDIR_MEMBERSHIP_READ", workspace, async (tx, _actor, tenantId) => {
      const [total, rows] = await Promise.all([
        tx.edirMembership.count({ where }),
        tx.edirMembership.findMany({ where, skip: (page - 1) * 5, take: 5, orderBy: [{ createdAt: "desc" }, { edirMembershipId: "desc" }], include: { userRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } }, edirrelationshipByEdirMembershipId: { where: { status: "ACTIVE" }, include: { relatedUserRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } } } } } }),
      ]);
      const reviewedEvents = rows.length ? await tx.edirDeathEvent.findMany({
        where: { tenantId, edirWorkspaceId: workspace, subjectMembershipId: { in: rows.map((member) => member.edirMembershipId) }, edirbenefitcaseByDeathEventId: { some: { status: { in: ["APPROVED", "REJECTED", "CLOSED"] } } } },
        select: { subjectMembershipId: true, subjectUserId: true },
      }) : [];
      const reviewed = new Set(reviewedEvents.map((event) => `${event.subjectMembershipId}:${event.subjectUserId}`));
      return { page, pageSize: 5, total, memberships: rows.map((member) => ({ membershipId: member.edirMembershipId, memberNumber: member.memberNumber, memberName: personName(member.userRef), workspaceName: "EDIR", people: [{ userId: member.userId, name: personName(member.userRef), relationship: "HEAD_OF_HOUSEHOLD", reviewed: reviewed.has(`${member.edirMembershipId}:${member.userId}`) }, ...member.edirrelationshipByEdirMembershipId.map((relationship) => ({ userId: relationship.relatedUserId, name: personName(relationship.relatedUserRef), relationship: relationship.relationshipType, reviewed: reviewed.has(`${member.edirMembershipId}:${relationship.relatedUserId}`) }))] })) };
    });
  }

  list(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(headers, tenant, "EDIR_MEMBERSHIP_READ", workspace, async (tx, _actor, tenantId) => {
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      const [events, cases, memberships, eventAssistance] = await Promise.all([
        tx.edirDeathEvent.findMany({ where: { tenantId, edirWorkspaceId: workspace }, orderBy: [{ reportedAt: "desc" }, { deathEventId: "desc" }], include: { subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, subjectMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } } }),
        tx.edirBenefitCase.findMany({ where: { tenantId, edirWorkspaceId: workspace }, orderBy: [{ openedAt: "desc" }, { benefitCaseId: "desc" }], include: { edirMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, eligibleRelationshipRef: { select: { relationshipType: true } }, deathEventRef: { include: { subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, edirbenefitapprovalByBenefitCaseId: { orderBy: { decidedAt: "desc" }, take: 1 }, edirbenefitfulfillmentByBenefitCaseId: { orderBy: { createdAt: "desc" } } } }),
        tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE" }, take: 500, orderBy: [{ memberNumber: "asc" }], include: { userRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } }, edirrelationshipByEdirMembershipId: { where: { status: "ACTIVE" }, include: { relatedUserRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } } } } } }),
        tx.edirEventAssistanceAssignment.findMany({ where: { tenantId, edirWorkspaceId: workspace }, orderBy: [{ createdAt: "desc" }, { assignmentId: "desc" }], include: { membershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } } }),
      ]);
      return {
        amountSettings: currentEdirFinancialAmountSettings(workspaceRow.profileJson),
        memberships: memberships.map((member) => ({ membershipId: member.edirMembershipId, memberNumber: member.memberNumber, memberName: personName(member.userRef), workspaceName: "EDIR", people: [{ userId: member.userId, name: personName(member.userRef), relationship: "HEAD_OF_HOUSEHOLD" }, ...member.edirrelationshipByEdirMembershipId.map((relationship) => ({ userId: relationship.relatedUserId, name: personName(relationship.relatedUserRef), relationship: relationship.relationshipType }))] })),
        events: events.map((event) => ({ eventId: event.deathEventId, membershipId: event.subjectMembershipId, memberNumber: event.subjectMembershipRef?.memberNumber ?? "-", memberName: event.subjectMembershipRef ? personName(event.subjectMembershipRef.userRef) : "-", subjectName: event.subjectUserRef ? personName(event.subjectUserRef) : event.subjectMembershipRef ? personName(event.subjectMembershipRef.userRef) : "-", dateOfDeath: day(event.dateOfDeath), description: event.description, reportedAt: event.reportedAt.toISOString(), status: event.status })),
        cases: cases.map((item) => {
          const approval = item.edirbenefitapprovalByBenefitCaseId[0];
          return { caseId: item.benefitCaseId, eventId: item.deathEventId, memberNumber: item.edirMembershipRef.memberNumber, memberName: personName(item.edirMembershipRef.userRef), subjectName: item.deathEventRef?.subjectUserRef ? personName(item.deathEventRef.subjectUserRef) : "-", benefitType: item.benefitType, eligibilityStatus: item.eligibilityStatus, status: item.status, openedAt: item.openedAt.toISOString(), approval: approval ? { decision: approval.decision, amount: approval.approvedAmount?.toString() ?? null, currency: approval.currency?.trim() ?? "ETB", note: jsonNote(approval.approvedValueJson) } : null, fulfillments: item.edirbenefitfulfillmentByBenefitCaseId.map((fulfillment) => ({ type: fulfillment.fulfillmentType, amount: fulfillment.fulfilledAmount?.toString() ?? null, currency: fulfillment.currency?.trim() ?? "ETB", date: fulfillment.fulfilledAt?.toISOString() ?? null, status: fulfillment.status, reference: fulfillment.reference })) };
        }),
        eventAssistance: eventAssistance.map((item) => ({ eventId: item.deathEventId, assignmentId: item.assignmentId, membershipId: item.edirMembershipId, memberNumber: item.membershipRef.memberNumber, memberName: personName(item.membershipRef.userRef), assignmentRole: item.assignmentRole, coordinatorMembershipId: item.coordinatorMembershipId, activityType: item.activityType, scheduledDate: item.scheduledDate?.toISOString() ?? null, note: item.note, status: item.status })),
      };
    });
  }

  report(headers: Headers, tenant: string, workspace: string, input: unknown) {
    const data = input as { membershipId?: unknown; subjectUserId?: unknown; dateOfDeath?: unknown; description?: unknown };
    if (typeof data?.membershipId !== "string" || typeof data?.subjectUserId !== "string" || typeof data?.dateOfDeath !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.dateOfDeath)) throw new BadRequestException("Choose a member, the person affected, and the date of death.");
    if (data.description !== undefined && (typeof data.description !== "string" || data.description.trim().length > 2000)) throw new BadRequestException("Keep the event description within 2,000 characters.");
    const dateOfDeath = new Date(`${data.dateOfDeath}T00:00:00.000Z`);
    if (Number.isNaN(dateOfDeath.getTime()) || dateOfDeath > new Date()) throw new BadRequestException("Date of death must be today or earlier.");
    return edirOperation(headers, tenant, "EDIR_MEMBERSHIP_UPDATE", workspace, async (tx, actor, tenantId, now) => {
      const member = await ensureWorkspaceMember(tx, tenantId, workspace, data.membershipId as string);
      const subjectUserId = data.subjectUserId as string;
      const isMember = member.userId === subjectUserId;
      const relationship = isMember ? null : await tx.edirRelationship.findFirst({ where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: member.edirMembershipId, relatedUserId: subjectUserId, status: "ACTIVE", effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }, include: { relatedUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } });
      if (!isMember && !relationship) throw new BadRequestException("Select the member or an active family member from this EDIR.");
      const reviewedEvent = await tx.edirDeathEvent.findFirst({ where: { tenantId, edirWorkspaceId: workspace, subjectMembershipId: member.edirMembershipId, subjectUserId, edirbenefitcaseByDeathEventId: { some: { status: { in: ["APPROVED", "REJECTED", "CLOSED"] } } } }, select: { deathEventId: true } });
      if (reviewedEvent) throw new ConflictException("A support case for this person and EDIR membership has already been reviewed.");
      const version = await activeRuleVersion(tx, tenantId, workspace, now);
      const event = await tx.edirDeathEvent.create({ data: { tenantId, edirWorkspaceId: workspace, subjectMembershipId: member.edirMembershipId, subjectUserId, dateOfDeath, description: typeof data.description === "string" ? data.description.trim() || null : null, reportedByUserId: actor, status: "REPORTED" } });
      const benefitCase = await tx.edirBenefitCase.create({ data: { tenantId, edirWorkspaceId: workspace, deathEventId: event.deathEventId, edirMembershipId: member.edirMembershipId, eligibleRelationshipId: relationship?.edirRelationshipId ?? null, edirRuleVersionId: version.edirRuleVersionId, benefitType: "DEATH_SUPPORT", eligibilityStatus: "PENDING_REVIEW", status: "OPEN" } });
      const subjectName = isMember ? personName(member.userRef) : personName(relationship!.relatedUserRef);
      const recipients = await tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE", userId: { not: subjectUserId }, userRef: { is: { accountStatus: "ACTIVE", phone: { not: null } } } }, select: { userId: true, userRef: { select: { phone: true } } } });
      const communication = await tx.commsCommunicationEvent.create({ data: {
        tenantId, sourceDomain: "EDIR", sourceEntityType: "EDIR_DEATH_EVENT", sourceEntityId: event.deathEventId,
        eventType: "EDIR_TIRUMBA_REPORTED", subject: `Tirumba: ${subjectName}`,
        contentPayload: { eventId: event.deathEventId, affectedPersonName: subjectName, dateOfDeath: data.dateOfDeath, message: `Tirumba notice: ${subjectName} was affected on ${data.dateOfDeath}.` } as Prisma.InputJsonValue,
        status: "QUEUED", createdByUserId: actor,
      } });
      const snapshots = await tx.commsRecipientSnapshot.createManyAndReturn({
        data: recipients.filter((recipient) => recipient.userRef.phone).map((recipient) => ({ tenantId, communicationEventId: communication.communicationEventId, userId: recipient.userId, addressValue: recipient.userRef.phone!, recipientRoleContext: "EDIR_MEMBER" })),
        select: { recipientSnapshotId: true },
      });
      if (snapshots.length) await tx.commsDeliveryAttempt.createMany({ data: snapshots.map(({ recipientSnapshotId }) => ({ tenantId, recipientSnapshotId, channel: "SMS", status: "QUEUED" })) });
      await tx.edirTirumbaEvent.create({ data: {
        tenantId, deathEventId: event.deathEventId,
        recipientRuleSnapshot: { recipientType: "ACTIVE_EDIR_MEMBERS", channel: "SMS", excludedPersonId: subjectUserId, queuedRecipients: snapshots.length } as Prisma.InputJsonValue,
        messagePayload: { affectedPersonName: subjectName, dateOfDeath: data.dateOfDeath, message: `Tirumba notice: ${subjectName} was affected on ${data.dateOfDeath}.` } as Prisma.InputJsonValue,
        status: snapshots.length ? "QUEUED" : "NO_RECIPIENTS", createdByUserId: actor,
      } });
      await audit(tx, tenantId, actor, "EDIR_DEATH_EVENT", event.deathEventId, "EDIR_DEATH_EVENT_REPORTED");
      await audit(tx, tenantId, actor, "EDIR_BENEFIT_CASE", benefitCase.benefitCaseId, "EDIR_BENEFIT_CASE_OPENED");
      return { eventId: event.deathEventId, caseId: benefitCase.benefitCaseId, status: benefitCase.status, recipientsQueued: snapshots.length };
    });
  }

  support(headers: Headers, tenant: string, workspace: string, eventId: string, input: unknown) {
    const data = input as { amount?: unknown; customSupportAmountId?: unknown; note?: unknown };
    if (!data) throw new BadRequestException("Review the support details.");
    if (data.customSupportAmountId !== undefined && (typeof data.customSupportAmountId !== "string" || !/^[0-9a-f-]{36}$/i.test(data.customSupportAmountId))) throw new BadRequestException("Choose a valid custom support type.");
    if (data.note !== undefined && (typeof data.note !== "string" || data.note.trim().length > 1000)) throw new BadRequestException("Keep the support note within 1,000 characters.");
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      const event = await tx.edirDeathEvent.findFirst({ where: { tenantId, edirWorkspaceId: workspace, deathEventId: eventId }, include: { edirbenefitcaseByDeathEventId: { take: 1 } } });
      const benefitCase = event?.edirbenefitcaseByDeathEventId[0];
      if (!event || !benefitCase) throw new NotFoundException("The event support record is unavailable.");
      await tx.$queryRaw`SELECT benefit_case_id FROM edir.benefit_case WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND benefit_case_id=${benefitCase.benefitCaseId}::uuid FOR UPDATE`;
      const current = await tx.edirBenefitCase.findFirst({ where: { tenantId, edirWorkspaceId: workspace, benefitCaseId: benefitCase.benefitCaseId }, include: { eligibleRelationshipRef: { select: { relationshipType: true } }, edirbenefitapprovalByBenefitCaseId: { take: 1 } } });
      if (!current || current.status !== "OPEN" || current.edirbenefitapprovalByBenefitCaseId.length) throw new ConflictException("Support has already been recorded for this event.");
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
      if (!configuredAmount || Number(configuredAmount) <= 0) throw new ConflictException("Configure the fixed support amount for this family relationship in EDIR Amount settings first.");
      const amount = new Prisma.Decimal(configuredAmount);
      const approval = await tx.edirBenefitApproval.create({ data: { tenantId, benefitCaseId: current.benefitCaseId, decision: "APPROVED", approvedAmount: amount, currency: "ETB", approverUserId: actor, approvedValueJson: typeof data.note === "string" && data.note.trim() ? { note: data.note.trim() } : undefined } });
      const fulfillment = await tx.edirBenefitFulfillment.create({ data: { tenantId, benefitCaseId: current.benefitCaseId, benefitApprovalId: approval.benefitApprovalId, fulfillmentType: "CASH", fulfilledAmount: amount, currency: "ETB", fulfilledAt: now, status: "COMPLETED" } });
      await tx.edirBenefitCase.update({ where: { benefitCaseId: current.benefitCaseId }, data: { eligibilityStatus: "ELIGIBLE", status: "CLOSED", closedAt: now } });
      await audit(tx, tenantId, actor, "EDIR_BENEFIT_CASE", current.benefitCaseId, "EDIR_EVENT_CASH_SUPPORT_RECORDED");
      return { eventId, supportId: fulfillment.benefitFulfillmentId, amount: amount.toString(), currency: "ETB" };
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
      const scheduledDate = new Date(data.scheduledDate as string);
      if (Number.isNaN(scheduledDate.getTime()) || scheduledDate < now) throw new BadRequestException("Activity date and time must be now or later.");
      const event = await tx.edirDeathEvent.findFirst({ where: { tenantId, edirWorkspaceId: workspace, deathEventId: eventId }, select: { deathEventId: true, subjectMembershipId: true } });
      if (!event) throw new NotFoundException("The selected member event is unavailable.");
      if (event.subjectMembershipId && memberIds.includes(event.subjectMembershipId)) throw new BadRequestException("The affected household cannot be assigned to support itself.");
      const members = await tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: { in: memberIds }, currentStatus: "ACTIVE" }, select: { edirMembershipId: true } });
      if (members.length !== memberIds.length) throw new NotFoundException("One or more selected EDIR members are unavailable or inactive.");
      const existing = await tx.edirEventAssistanceAssignment.findFirst({ where: { tenantId, deathEventId: eventId, activityType: data.activityType as string, edirMembershipId: { in: memberIds } }, select: { assignmentId: true } });
      if (existing) throw new ConflictException("One or more selected members already have this activity assigned for the event.");
      const created = await tx.edirEventAssistanceAssignment.createMany({ data: assignmentRows.map((assignment) => ({ tenantId, edirWorkspaceId: workspace, deathEventId: eventId, edirMembershipId: assignment.membershipId, assignmentRole: assignment.role, coordinatorMembershipId: null, activityType: data.activityType as string, scheduledDate, note: typeof data.note === "string" ? data.note.trim() || null : null, status: "ASSIGNED", assignedByUserId: actor, createdAt: now })) });
      await audit(tx, tenantId, actor, "EDIR_DEATH_EVENT", eventId, "EDIR_EVENT_ASSISTANCE_ASSIGNED");
      return { eventId, assignedCount: created.count, coordinatorCount: assignmentRows.filter((assignment) => assignment.role === "COORDINATOR").length, activityType: data.activityType };
    });
  }

  decide(headers: Headers, tenant: string, workspace: string, caseId: string, input: unknown) {
    const data = input as { decision?: unknown; amount?: unknown; note?: unknown };
    if (!data || !["APPROVED", "REJECTED"].includes(String(data.decision))) throw new BadRequestException("Choose approve or reject.");
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      const item = await tx.edirBenefitCase.findFirst({ where: { tenantId, edirWorkspaceId: workspace, benefitCaseId: caseId }, include: { eligibleRelationshipRef: { select: { relationshipType: true } } } });
      if (!item) throw new NotFoundException();
      if (item.status !== "OPEN") throw new ConflictException("This support case has already been reviewed.");
      const configuredAmount = data.decision === "APPROVED" ? currentEdirFinancialAmountSettings(workspaceRow.profileJson).supportAmounts[supportKey(item.eligibleRelationshipRef?.relationshipType)] : null;
      if (data.decision === "APPROVED" && (!configuredAmount || Number(configuredAmount) <= 0)) throw new ConflictException("Configure the fixed support amount for this family relationship in EDIR Amount settings first.");
      const amount = configuredAmount ? new Prisma.Decimal(configuredAmount) : null;
      await tx.$queryRaw`SELECT benefit_case_id FROM edir.benefit_case WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND benefit_case_id=${caseId}::uuid FOR UPDATE`;
      const approval = await tx.edirBenefitApproval.create({ data: { tenantId, benefitCaseId: caseId, decision: data.decision as string, approvedAmount: amount, currency: amount ? "ETB" : null, approverUserId: actor, approvedValueJson: typeof data.note === "string" && data.note.trim() ? { note: data.note.trim().slice(0, 1000) } : undefined } });
      await tx.edirBenefitCase.update({ where: { benefitCaseId: caseId }, data: { eligibilityStatus: data.decision === "APPROVED" ? "ELIGIBLE" : "INELIGIBLE", status: data.decision as string, closedAt: data.decision === "REJECTED" ? now : null } });
      if (data.decision === "APPROVED" && item.deathEventId) await tx.edirDeathEvent.update({ where: { deathEventId: item.deathEventId }, data: { status: "VERIFIED", verifiedAt: now, verifiedByUserId: actor } });
      await audit(tx, tenantId, actor, "EDIR_BENEFIT_CASE", caseId, `EDIR_BENEFIT_${data.decision}`);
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
      const item = await tx.edirBenefitCase.findFirst({ where: { tenantId, edirWorkspaceId: workspace, benefitCaseId: caseId, status: "APPROVED" }, include: { edirbenefitapprovalByBenefitCaseId: { where: { decision: "APPROVED" }, orderBy: { decidedAt: "desc" }, take: 1 } } });
      const approval = item?.edirbenefitapprovalByBenefitCaseId[0];
      if (!item || !approval) throw new ConflictException("Approve the case before recording support delivery.");
      if (amount && approval.approvedAmount && amount.greaterThan(approval.approvedAmount)) throw new BadRequestException("Delivered amount cannot exceed the approved support amount.");
      const fulfillment = await tx.edirBenefitFulfillment.create({ data: { tenantId, benefitCaseId: caseId, benefitApprovalId: approval.benefitApprovalId, fulfillmentType: data.type as string, fulfilledAmount: amount, currency: amount ? "ETB" : null, fulfilledAt: now, status: "COMPLETED", reference: typeof data.reference === "string" ? data.reference.trim().slice(0, 200) || null : null } });
      await tx.edirBenefitCase.update({ where: { benefitCaseId: caseId }, data: { status: "CLOSED", closedAt: now } });
      await audit(tx, tenantId, actor, "EDIR_BENEFIT_CASE", caseId, "EDIR_BENEFIT_FULFILLED");
      return { caseId, fulfillmentId: fulfillment.benefitFulfillmentId, status: "CLOSED" };
    });
  }
}
