import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { Prisma, withTenantTransaction } from "@biquedir/database";
import {
  authorizeSelectedTenantContext,
  TenantContext,
} from "@biquedir/auth";
import type { MemberPortalProduct } from "@biquedir/contracts/platform";
import { EdirValidation } from "@biquedir/validation";
import { EdirContributionService } from "../../edir/contributions/contribution.service.js";

const edirContributions = new EdirContributionService();

export class MemberPortalService {
  private async authorizeMember(authUserId: string, tenantId: string, product: MemberPortalProduct) {
    const [selected, context] = await Promise.all([
      authorizeSelectedTenantContext(authUserId, tenantId, product),
      TenantContext.resolveAuthenticatedTenantContext(authUserId, tenantId),
    ]);
    if (selected.audience !== "MEMBER" || !context.personId) throw new ForbiddenException();
    return context;
  }

  async read(authUserId: string, tenantId: string, product: MemberPortalProduct) {
    const context = await this.authorizeMember(authUserId, tenantId, product);

    return withTenantTransaction(tenantId, async (tx) => {
      const person = await tx.platformPerson.findFirst({
        where: { tenantId, personId: context.personId!, status: "ACTIVE" },
        select: { givenName: true, fatherName: true, grandfatherName: true, displayName: true },
      });
      if (!person) throw new ForbiddenException();
      const personName = person.displayName || [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
      const memberName = [person.givenName, person.fatherName].filter(Boolean).join(" ") || personName;

      if (product === "EDIR") {
        const memberships = await tx.edirMembership.findMany({
          where: { tenantId, personId: context.personId! },
          orderBy: [{ createdAt: "desc" }, { edirMembershipId: "asc" }],
          select: {
            edirMembershipId: true,
            memberNumber: true,
            currentStatus: true,
            joinDate: true,
            edirWorkspaceRef: { select: { name: true } },
            edirrelationshipByEdirMembershipId: { where: { status: "ACTIVE" }, select: { edirRelationshipId: true } },
            edirbenefitcaseByEdirMembershipId: { where: { status: { notIn: ["CLOSED", "CANCELLED", "REJECTED"] } }, select: { benefitCaseId: true } },
          },
        });
        const membershipIds = memberships.map((row) => row.edirMembershipId);
        const [contributionSummary, obligations] = membershipIds.length ? await Promise.all([
          tx.$queryRaw<Array<{
            currency: string;
            obligationCount: number;
            openCount: number;
            overdueCount: number;
            scheduledAmount: string;
            paidAmount: string;
            outstandingAmount: string;
            nextDueDate: string | null;
          }>>`
            WITH obligation_payments AS (
              SELECT o.edir_obligation_id, o.due_date, o.amount, btrim(o.currency) AS currency,
                w.name AS workspace_name,
                COALESCE(payment.paid_amount, 0) AS paid_amount
              FROM edir.contribution_obligation o
              JOIN edir.membership m ON m.tenant_id = o.tenant_id AND m.edir_membership_id = o.edir_membership_id
              JOIN edir.workspace w ON w.tenant_id = m.tenant_id AND w.edir_workspace_id = m.edir_workspace_id
              LEFT JOIN LATERAL (
                SELECT COALESCE(SUM(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS paid_amount
                FROM finance.payment_allocation a
                JOIN finance.payment p ON p.tenant_id = a.tenant_id AND p.payment_id = a.payment_id
                WHERE a.tenant_id = o.tenant_id AND a.obligation_identity_id = o.obligation_identity_id
              ) payment ON true
              WHERE o.tenant_id = ${tenantId}::uuid
                AND o.edir_membership_id = ANY(${membershipIds}::uuid[])
                AND o.status NOT IN ('CANCELLED','VOID')
            )
            SELECT currency, COUNT(*)::int AS "obligationCount",
              COUNT(*) FILTER (WHERE GREATEST(amount - paid_amount, 0) > 0)::int AS "openCount",
              COUNT(*) FILTER (WHERE due_date < CURRENT_DATE AND GREATEST(amount - paid_amount, 0) > 0)::int AS "overdueCount",
              COALESCE(SUM(amount), 0)::text AS "scheduledAmount",
              COALESCE(SUM(paid_amount), 0)::text AS "paidAmount",
              COALESCE(SUM(GREATEST(amount - paid_amount, 0)), 0)::text AS "outstandingAmount",
              (MIN(due_date) FILTER (WHERE GREATEST(amount - paid_amount, 0) > 0))::text AS "nextDueDate"
            FROM obligation_payments GROUP BY currency ORDER BY currency
          `,
          tx.$queryRaw<Array<{
            dueDate: string;
            amount: string;
            paidAmount: string;
            outstandingAmount: string;
            currency: string;
            status: string;
            workspaceName: string;
          }>>`
            WITH obligation_payments AS (
              SELECT o.due_date, o.amount, btrim(o.currency) AS currency,
                w.name AS workspace_name,
                COALESCE(payment.paid_amount, 0) AS paid_amount
              FROM edir.contribution_obligation o
              JOIN edir.membership m ON m.tenant_id = o.tenant_id AND m.edir_membership_id = o.edir_membership_id
              JOIN edir.workspace w ON w.tenant_id = m.tenant_id AND w.edir_workspace_id = m.edir_workspace_id
              LEFT JOIN LATERAL (
                SELECT COALESCE(SUM(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS paid_amount
                FROM finance.payment_allocation a
                JOIN finance.payment p ON p.tenant_id = a.tenant_id AND p.payment_id = a.payment_id
                WHERE a.tenant_id = o.tenant_id AND a.obligation_identity_id = o.obligation_identity_id
              ) payment ON true
              WHERE o.tenant_id = ${tenantId}::uuid
                AND o.edir_membership_id = ANY(${membershipIds}::uuid[])
                AND o.status NOT IN ('CANCELLED','VOID')
            )
            SELECT due_date::text AS "dueDate", amount::text,
              paid_amount::text AS "paidAmount",
              GREATEST(amount - paid_amount, 0)::text AS "outstandingAmount",
              currency,
              CASE WHEN GREATEST(amount - paid_amount, 0) = 0 THEN 'PAID'
                   WHEN due_date < CURRENT_DATE THEN 'OVERDUE' ELSE 'DUE' END AS status,
              workspace_name AS "workspaceName"
            FROM obligation_payments
            ORDER BY CASE WHEN GREATEST(amount - paid_amount, 0) > 0 AND due_date < CURRENT_DATE THEN 0 ELSE 1 END,
              due_date ASC
            LIMIT 8
          `,
        ]) : [[], []];
        return {
          product: "EDIR" as const,
          personName,
          memberName,
          contributionSummary,
          memberships: memberships.map((row) => ({
            workspaceName: row.edirWorkspaceRef.name,
            memberNumber: row.memberNumber,
            status: row.currentStatus,
            joinedAt: row.joinDate.toISOString(),
            familyCount: row.edirrelationshipByEdirMembershipId.length + 1,
            openBenefitCases: row.edirbenefitcaseByEdirMembershipId.length,
          })),
          contributions: obligations,
        };
      }

      const participations = await tx.equbCycleParticipation.findMany({
        where: { tenantId, personId: context.personId! },
        orderBy: [{ joinedAt: "desc" }, { participationNo: "asc" }],
        select: {
          cycleParticipationId: true,
          participationNo: true,
          currentStatus: true,
          equbCycleRef: { select: { name: true, lifecycleStatus: true } },
        },
      });
      const participationIds = participations.map((row) => row.cycleParticipationId);
      const cycleNames = new Map(participations.map((row) => [row.cycleParticipationId, row.equbCycleRef.name]));
      const [assignments, obligations] = participationIds.length ? await Promise.all([
        tx.equbTurnAssignment.findMany({
          where: { tenantId, cycleParticipationId: { in: participationIds }, status: "ACTIVE" },
          orderBy: { turnNo: "asc" },
          select: { cycleParticipationId: true, turnNo: true },
        }),
        tx.equbContributionScheduleItem.findMany({
          where: { tenantId, cycleParticipationId: { in: participationIds } },
          orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
          take: 8,
          select: { dueDate: true, amount: true, currency: true, status: true, cycleParticipationId: true },
        }),
      ]) : [[], []];
      const turnByParticipation = new Map<string, number>();
      for (const assignment of assignments) if (!turnByParticipation.has(assignment.cycleParticipationId)) turnByParticipation.set(assignment.cycleParticipationId, assignment.turnNo);
      return {
        product: "EQUB" as const,
        personName,
        memberName,
        participations: participations.map((row) => ({
          cycleName: row.equbCycleRef.name,
          cycleStatus: row.equbCycleRef.lifecycleStatus,
          positionNumber: row.participationNo,
          status: row.currentStatus,
          turnNumber: turnByParticipation.get(row.cycleParticipationId) ?? null,
        })),
        contributions: obligations.map((row) => ({
          dueDate: row.dueDate?.toISOString() ?? null,
          amount: row.amount.toString(),
          currency: row.currency.trim(),
          status: row.status,
          cycleName: cycleNames.get(row.cycleParticipationId) ?? "EQUB cycle",
        })),
      };
    });
  }

  async readEdirFamily(authUserId: string, tenantId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) => {
      const person = await tx.platformPerson.findFirst({
        where: { tenantId, personId: context.personId!, status: "ACTIVE" },
        select: { givenName: true, fatherName: true, grandfatherName: true, displayName: true },
      });
      if (!person) throw new ForbiddenException();
      const personName = person.displayName || [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
      const memberName = [person.givenName, person.fatherName].filter(Boolean).join(" ") || personName;
      const memberships = await tx.edirMembership.findMany({
        where: { tenantId, personId: context.personId!, currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } },
        orderBy: [{ createdAt: "desc" }, { edirMembershipId: "asc" }],
        select: {
          edirMembershipId: true,
          memberNumber: true,
          currentStatus: true,
          edirWorkspaceRef: { select: { name: true } },
          edirrelationshipByEdirMembershipId: {
            where: { status: { in: ["ACTIVE", "SUSPENDED"] } },
            orderBy: [{ effectiveFrom: "asc" }, { createdAt: "asc" }],
            select: {
              edirRelationshipId: true,
              relationshipType: true,
              effectiveFrom: true,
              effectiveTo: true,
              status: true,
              relatedPersonRef: { select: { givenName: true, fatherName: true, grandfatherName: true, displayName: true } },
            },
          },
        },
      });
      const membershipIds = memberships.map((membership) => membership.edirMembershipId);
      const requests = membershipIds.length ? await tx.edirFamilyRelationshipRequest.findMany({
        where: { tenantId, requesterPersonId: context.personId!, edirMembershipId: { in: membershipIds }, status: { not: "APPROVED" } },
        orderBy: { submittedAt: "desc" },
        select: { requestId: true, edirMembershipId: true, relatedPersonName: true, relationshipType: true, effectiveFrom: true, status: true, submittedAt: true, reviewNote: true },
      }) : [];
      const requestsByMembership = new Map<string, typeof requests>();
      for (const request of requests) requestsByMembership.set(request.edirMembershipId, [...(requestsByMembership.get(request.edirMembershipId) ?? []), request]);

      return {
        personName,
        memberName,
        memberships: memberships.map((membership) => ({
          membershipId: membership.edirMembershipId,
          memberNumber: membership.memberNumber,
          workspaceName: membership.edirWorkspaceRef.name,
          status: membership.currentStatus,
          familyMembers: membership.edirrelationshipByEdirMembershipId.map((relationship) => ({
            relationshipId: relationship.edirRelationshipId,
            name: relationship.relatedPersonRef.displayName || [relationship.relatedPersonRef.givenName, relationship.relatedPersonRef.fatherName, relationship.relatedPersonRef.grandfatherName].filter(Boolean).join(" "),
            relationshipType: relationship.relationshipType,
            effectiveFrom: relationship.effectiveFrom.toISOString().slice(0, 10),
            effectiveTo: relationship.effectiveTo?.toISOString().slice(0, 10) ?? null,
            status: relationship.status,
          })),
          requests: (requestsByMembership.get(membership.edirMembershipId) ?? []).map((request) => ({
            requestId: request.requestId,
            relatedPersonName: request.relatedPersonName,
            relationshipType: request.relationshipType,
            effectiveFrom: request.effectiveFrom.toISOString().slice(0, 10),
            status: request.status as "PENDING" | "APPROVED" | "REJECTED",
            submittedAt: request.submittedAt.toISOString(),
            reviewNote: request.reviewNote,
          })),
        })),
      };
    });
  }

  async readEdirRulesSettings(authUserId: string, tenantId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) => {
      const memberships = await tx.edirMembership.findMany({
        where: { tenantId, personId: context.personId!, currentStatus: "ACTIVE" },
        select: { edirWorkspaceId: true },
      });
      const workspaceIds = [...new Set(memberships.map((m) => m.edirWorkspaceId))];
      if (!workspaceIds.length) return [];
      const rows = await tx.edirCustomSetting.findMany({
        where: { tenantId, edirWorkspaceId: { in: workspaceIds } },
        include: { workspace: { select: { name: true } } },
        orderBy: [{ edirWorkspaceId: "asc" }, { sequenceNo: "asc" }],
      });
      return rows.map((row) => ({
        settingId: row.settingId,
        workspaceId: row.edirWorkspaceId,
        workspaceName: row.workspace.name,
        sequenceNo: row.sequenceNo,
        name: row.name,
        description: row.description,
        value: row.value,
        updatedAt: row.updatedAt.toISOString(),
      }));
    });
  }

  async readEdirGovernance(authUserId: string, tenantId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) => {
      const memberships = await tx.edirMembership.findMany({
        where: { tenantId, personId: context.personId!, currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } },
        select: { edirMembershipId: true, edirWorkspaceId: true, edirWorkspaceRef: { select: { name: true } } },
      });
      const workspaceIds = [...new Set(memberships.map((membership) => membership.edirWorkspaceId))];
      const membershipIds = memberships.map((membership) => membership.edirMembershipId);
      if (!workspaceIds.length) return { meetings: [], decisions: [], committees: [], officeHolders: [] };
      const [meetings, decisions, committees, officeHolders] = await Promise.all([
        tx.edirMeeting.findMany({ where: { tenantId, edirWorkspaceId: { in: workspaceIds } }, orderBy: [{ scheduledAt: "desc" }, { createdAt: "desc" }], include: { edirWorkspaceRef: { select: { name: true } }, edirattendanceByEdirMeetingId: { where: { edirMembershipId: { in: membershipIds } }, include: { edirMembershipRef: { select: { memberNumber: true } } } } } }),
        tx.edirGovernanceDecision.findMany({ where: { tenantId, edirWorkspaceId: { in: workspaceIds } }, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }], include: { edirWorkspaceRef: { select: { name: true } }, edirMeetingRef: { select: { title: true } } } }),
        tx.edirCommittee.findMany({ where: { tenantId, edirWorkspaceId: { in: workspaceIds } }, orderBy: [{ status: "asc" }, { name: "asc" }], include: { edirWorkspaceRef: { select: { name: true } } } }),
        tx.edirOfficeHolderAssignment.findMany({ where: { tenantId, edirWorkspaceId: { in: workspaceIds } }, orderBy: [{ effectiveFrom: "desc" }, { officeCode: "asc" }], include: { edirWorkspaceRef: { select: { name: true } }, edirMembershipRef: { select: { memberNumber: true, personRef: { select: { givenName: true, fatherName: true, grandfatherName: true, displayName: true } } } }, committeeRef: { select: { name: true } } } }),
      ]);
      const name = (person: { givenName: string; fatherName: string | null; grandfatherName: string | null; displayName: string | null }) => person.displayName || [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
      return {
        meetings: meetings.map((meeting) => ({ meetingId: meeting.edirMeetingId, workspaceName: meeting.edirWorkspaceRef.name, title: meeting.title, meetingType: meeting.meetingType, scheduledAt: meeting.scheduledAt?.toISOString() ?? null, heldAt: meeting.heldAt?.toISOString() ?? null, location: meeting.location, agenda: meeting.agenda, status: meeting.status, myAttendance: meeting.edirattendanceByEdirMeetingId[0]?.attendanceStatus ?? null })),
        decisions: decisions.map((decision) => ({ decisionId: decision.governanceDecisionId, workspaceName: decision.edirWorkspaceRef.name, meetingTitle: decision.edirMeetingRef?.title ?? null, decisionType: decision.decisionType, decisionText: decision.decisionText, effectiveDate: decision.effectiveDate?.toISOString().slice(0, 10) ?? null })),
        committees: committees.map((committee) => ({ committeeId: committee.committeeId, workspaceName: committee.edirWorkspaceRef.name, name: committee.name, status: committee.status, effectiveFrom: committee.effectiveFrom?.toISOString().slice(0, 10) ?? null, effectiveTo: committee.effectiveTo?.toISOString().slice(0, 10) ?? null })),
        officeHolders: officeHolders.map((assignment) => ({ assignmentId: assignment.officeHolderAssignmentId, workspaceName: assignment.edirWorkspaceRef.name, officeCode: assignment.officeCode, memberNumber: assignment.edirMembershipRef?.memberNumber ?? null, memberName: assignment.edirMembershipRef ? name(assignment.edirMembershipRef.personRef) : "—", committeeName: assignment.committeeRef?.name ?? null, effectiveFrom: assignment.effectiveFrom.toISOString().slice(0, 10), effectiveTo: assignment.effectiveTo?.toISOString().slice(0, 10) ?? null })),
      };
    });
  }

  async readEdirContributions(authUserId: string, tenantId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) => {
      const now = new Date();
      const membershipsForScheduling = await tx.edirMembership.findMany({
        where: { tenantId, personId: context.personId!, currentStatus: "ACTIVE" },
        select: { edirMembershipId: true, edirWorkspaceId: true, edirWorkspaceRef: { select: { name: true } } },
      });
      const membershipIds = membershipsForScheduling.map((membership) => membership.edirMembershipId);
      const schedules: { workspaceId: string; workspaceName: string; version: number; amount: string; currency: string; interval: string; effectiveFrom: string; firstDueDate: string }[] = [];
      const workspaceNames = new Map(membershipsForScheduling.map((membership) => [membership.edirWorkspaceId, membership.edirWorkspaceRef.name]));
      for (const [workspaceId, workspaceName] of [...workspaceNames].sort(([left], [right]) => left.localeCompare(right))) {
        await edirContributions.materialize(tx, tenantId, workspaceId, context.userId, now);
        const activeSchedule = await tx.edirContributionSchedule.findFirst({
          where: { tenantId, edirWorkspaceId: workspaceId, effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
          orderBy: { versionNo: "desc" },
        });
        const schedule = activeSchedule ?? await tx.edirContributionSchedule.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId, effectiveFrom: { gt: now } }, orderBy: { effectiveFrom: "asc" } });
        if (schedule) schedules.push({ workspaceId, workspaceName, version: schedule.versionNo, amount: schedule.amount.toString(), currency: "ETB", interval: schedule.interval, effectiveFrom: schedule.effectiveFrom.toISOString().slice(0, 10), firstDueDate: schedule.firstDueDate.toISOString().slice(0, 10) });
      }
      const portalPerson = await tx.platformPerson.findFirst({ where: { tenantId, personId: context.personId! }, select: { givenName: true, fatherName: true, grandfatherName: true, displayName: true } });
      const personName = portalPerson?.displayName || [portalPerson?.givenName, portalPerson?.fatherName, portalPerson?.grandfatherName].filter(Boolean).join(" ");
      const rows = await tx.edirContributionObligation.findMany({
        where: { tenantId, edirMembershipRef: { is: { personId: context.personId! } } },
        orderBy: [{ dueDate: "desc" }, { createdAt: "desc" }],
        include: {
          edirMembershipRef: { select: { memberNumber: true, personRef: { select: { displayName: true, givenName: true, fatherName: true, grandfatherName: true } }, edirWorkspaceRef: { select: { name: true } } } },
          contributionScheduleRef: { select: { interval: true } },
          obligationIdentityRef: { include: { financepaymentallocationByObligationIdentityId: { include: { paymentRef: { select: { amount: true, status: true, paidAt: true, paymentMethod: true } } } } } },
        },
      });
      const excluded = new Set(["VOID", "REVERSED", "CANCELLED", "FAILED"]);
      const obligations = rows.map((row) => {
        const validAllocations = row.obligationIdentityRef.financepaymentallocationByObligationIdentityId.filter((allocation) => !excluded.has(allocation.paymentRef.status));
        const allocated = validAllocations.reduce((total, allocation) => total.plus(allocation.allocatedAmount), new Prisma.Decimal(0));
        const amount = new Prisma.Decimal(row.amount);
        const person = row.edirMembershipRef.personRef;
        return {
          obligationId: row.edirObligationId,
          batchId: row.edirObligationBatchId,
          scheduleId: row.edirContributionScheduleId,
          scheduleInterval: row.contributionScheduleRef?.interval ?? null,
          membershipId: row.edirMembershipId,
          memberNumber: row.edirMembershipRef.memberNumber,
          memberName: person.displayName || [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" "),
          workspaceName: row.edirMembershipRef.edirWorkspaceRef.name,
          type: row.obligationType,
          reason: row.reason,
          periodStart: row.periodStart?.toISOString().slice(0, 10) ?? null,
          periodEnd: row.periodEnd?.toISOString().slice(0, 10) ?? null,
          dueDate: row.dueDate.toISOString().slice(0, 10),
          createdAt: row.createdAt.toISOString(),
          amount: amount.toFixed(4),
          paidAmount: allocated.toFixed(4),
          outstandingAmount: Prisma.Decimal.max(new Prisma.Decimal(0), amount.minus(allocated)).toFixed(4),
          currency: "ETB",
          status: row.status,
          payments: validAllocations.map((allocation) => ({ amount: allocation.allocatedAmount.toFixed(4), paidAt: allocation.paymentRef.paidAt.toISOString(), method: allocation.paymentRef.paymentMethod })),
        };
      });
      const paymentRequests = membershipIds.length ? await tx.edirContributionPaymentRequest.findMany({
        where: { tenantId, edirMembershipId: { in: membershipIds } },
        orderBy: { submittedAt: "desc" },
        include: { obligation: { select: { obligationType: true } }, workspace: { select: { name: true } } },
      }) : [];
      return { personName, schedules, obligations, paymentRequests: paymentRequests.map((request) => ({
        requestId: request.requestId, obligationId: request.edirObligationId, workspaceId: request.edirWorkspaceId,
        workspaceName: request.workspace.name, type: request.obligation.obligationType, amount: request.amount.toString(),
        currency: "ETB", paymentMethod: request.paymentMethod, paidAt: request.paidAt.toISOString(),
        externalReference: request.externalReference, memberNote: request.memberNote, status: request.status,
        submittedAt: request.submittedAt.toISOString(), reviewNote: request.reviewNote,
      })) };
    });
  }

  async submitEdirPaymentRequest(authUserId: string, tenantId: string, input: unknown) {
    const parsed = EdirValidation.MemberPaymentRequestCreate.safeParse(input);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the payment request fields.");
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    const paidAt = new Date(parsed.data.paidAt);
    if (paidAt > new Date()) throw new BadRequestException("The payment date cannot be in the future.");
    return withTenantTransaction(tenantId, async (tx) => {
      const obligation = await tx.edirContributionObligation.findFirst({
        where: { tenantId, edirObligationId: parsed.data.obligationId, edirMembershipRef: { is: { tenantId, personId: context.personId!, currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } } } },
        include: { edirMembershipRef: { select: { edirMembershipId: true, edirWorkspaceId: true, personId: true } }, obligationIdentityRef: { include: { financepaymentallocationByObligationIdentityId: { include: { paymentRef: { select: { status: true } } } } } } },
      });
      if (!obligation) throw new ForbiddenException("This obligation is unavailable for your EDIR membership.");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${obligation.edirWorkspaceId}::uuid FOR UPDATE`;
      const obligationAgain = await tx.edirContributionObligation.findFirst({
        where: { tenantId, edirObligationId: obligation.edirObligationId },
        include: { obligationIdentityRef: { include: { financepaymentallocationByObligationIdentityId: { include: { paymentRef: { select: { status: true } } } } } } },
      });
      if (!obligationAgain) throw new ForbiddenException();
      if (obligationAgain.status !== "OPEN") throw new ConflictException("Only an outstanding obligation can receive a payment request.");
      const excluded = new Set(["VOID", "REVERSED", "CANCELLED", "FAILED"]);
      const paid = obligationAgain.obligationIdentityRef.financepaymentallocationByObligationIdentityId.filter((allocation) => !excluded.has(allocation.paymentRef.status)).reduce((total, allocation) => total.plus(allocation.allocatedAmount), new Prisma.Decimal(0));
      const pending = await tx.edirContributionPaymentRequest.aggregate({ where: { tenantId, edirObligationId: obligation.edirObligationId, status: "PENDING" }, _sum: { amount: true } });
      const available = new Prisma.Decimal(obligationAgain.amount).minus(paid).minus(pending._sum.amount ?? new Prisma.Decimal(0));
      const amount = new Prisma.Decimal(parsed.data.amount);
      if (available.lessThanOrEqualTo(0) || amount.greaterThan(available)) throw new ConflictException("The requested amount is greater than the unpaid balance available for this obligation.");
      if (parsed.data.externalReference) {
        const duplicate = await tx.edirContributionPaymentRequest.findFirst({ where: { tenantId, externalReference: parsed.data.externalReference, status: { in: ["PENDING", "APPROVED"] } } });
        if (duplicate) throw new ConflictException("This payment reference already has a request. Check the reference or contact your EDIR administrator.");
        const recordedPayment = await tx.financePayment.findFirst({ where: { tenantId, externalReference: parsed.data.externalReference } });
        if (recordedPayment) throw new ConflictException("This payment reference is already recorded. Check it or contact your EDIR administrator.");
      }
      const request = await tx.edirContributionPaymentRequest.create({ data: {
        tenantId, edirWorkspaceId: obligation.edirWorkspaceId, edirMembershipId: obligation.edirMembershipId,
        edirObligationId: obligation.edirObligationId, amount, currency: "ETB",
        paymentMethod: parsed.data.paymentMethod, paidAt,
        externalReference: parsed.data.externalReference || null, memberNote: parsed.data.memberNote || null,
      } });
      await tx.auditAuditEvent.create({ data: {
        tenantId, actorUserId: context.userId, effectiveActorUserId: context.userId, domain: "EDIR",
        resourceType: "EDIR_PAYMENT_REQUEST", resourceId: request.requestId, action: "EDIR_PAYMENT_REQUEST_SUBMITTED", contextJson: {},
      } });
      return { requestId: request.requestId, status: request.status };
    });
  }

  async submitEdirFamilyRequest(authUserId: string, tenantId: string, input: unknown) {
    const parsed = EdirValidation.FamilyRelationshipRequestCreate.safeParse(input);
    if (!parsed.success) throw new BadRequestException("Add at least one family member with a name, relationship, and effective date.");
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    const requests = parsed.data.requests.map((request) => ({
      ...request,
      relatedPersonName: request.relatedPersonName.trim().replace(/\s+/g, " "),
      effectiveFrom: new Date(`${request.effectiveFrom}T00:00:00.000Z`),
    }));
    const today = new Date();
    today.setUTCHours(23, 59, 59, 999);
    if (requests.some((request) => request.effectiveFrom > today)) throw new BadRequestException("Choose today or an earlier effective date for every family member.");
    const uniqueRequests = new Set(requests.map((request) => `${request.relatedPersonName.toLocaleLowerCase()}\u0000${request.relationshipType}`));
    if (uniqueRequests.size !== requests.length) throw new BadRequestException("Remove duplicate names and relationship types from the request list.");

    return withTenantTransaction(tenantId, async (tx) => {
      const membership = await tx.edirMembership.findFirst({
        where: { tenantId, edirMembershipId: parsed.data.membershipId, personId: context.personId!, currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } },
        select: { edirMembershipId: true, edirWorkspaceId: true },
      });
      if (!membership) throw new ForbiddenException();
      try {
        const result = await tx.edirFamilyRelationshipRequest.createMany({
          data: requests.map((request) => ({
            tenantId,
            edirWorkspaceId: membership.edirWorkspaceId,
            edirMembershipId: membership.edirMembershipId,
            requesterPersonId: context.personId!,
            relatedPersonName: request.relatedPersonName,
            relationshipType: request.relationshipType,
            effectiveFrom: request.effectiveFrom,
          })),
        });
        return { submittedCount: result.count };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new ConflictException("A matching family request is already awaiting review.");
        }
        throw error;
      }
    });
  }
}
