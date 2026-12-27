import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { Prisma, withTenantTransaction } from "@biquedir/database";
import {
  authorizeSelectedTenantContext,
  TenantContext,
} from "@biquedir/auth";
import type { MemberPortalProduct } from "@biquedir/contracts/platform";
import { EdirValidation, EqubValidation, SharedValidation } from "@biquedir/validation";
import { EdirContributionService } from "../../edir/contributions/contribution.service.js";
import { removeOrCancelDeathReport } from "../../edir/benefits/benefit.service.js";
import { currentEdirFinancialAmountSettings } from "../../edir/settings/financial-amount-settings.service.js";
import { edirActorRoleLabel } from "../../edir/workspace/edir-operation.js";
import { paymentBalance, validateInstallment } from "../../finance/payment-recording.js";
import { assertEdirFeature, assertEdirSubscriptionCurrent } from "../subscription-plans/entitlements.js";
import { createInAppNotifications, edirOfficerUserIds, equbOfficerUserIds, personName } from "../notifications/in-app.js";
import { householdAccountId, householdHeadOf, householdOf } from "../../edir/household-access.js";
import { assertEqubCycleWritable } from "../../equb/workspace/cycle-access.js";
import { selectedEqubBankAccount } from "../../equb/savings/bank-account.js";
import { addisCalendarDate, addisDayStart } from "../../bootstrap/time.js";
import { enrichAuditContext } from "../../bootstrap/audit-helpers.js";

const edirContributions = new EdirContributionService();

export class MemberPortalService {
  private async authorizeMember(authUserId: string, tenantId: string, product: MemberPortalProduct) {
    const [, context] = await Promise.all([
      authorizeSelectedTenantContext(authUserId, tenantId, product),
      TenantContext.resolveAuthenticatedTenantContext(authUserId, tenantId),
    ]);
    if (!context.userId) throw new ForbiddenException();
    return context;
  }

  async read(authUserId: string, tenantId: string, product: MemberPortalProduct) {
    const context = await this.authorizeMember(authUserId, tenantId, product);

    return withTenantTransaction(tenantId, async (tx) => {
      const person = await tx.platformUserAccount.findFirst({
        where: { userId: context.userId!, accountStatus: "ACTIVE" },
        select: { givenName: true, fatherName: true, grandfatherName: true },
      });
      if (!person) throw new ForbiddenException();
      const personName = [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
      const memberName = [person.givenName, person.fatherName].filter(Boolean).join(" ") || personName;

      if (product === "EDIR") {
        const memberships = await tx.edirMembership.findMany({
          where: { tenantId, ...householdOf(context.userId!) },
          orderBy: [{ createdAt: "desc" }, { edirMembershipId: "asc" }],
          select: {
            edirMembershipId: true,
            edirWorkspaceId: true,
            memberNumber: true,
            currentStatus: true,
            headLifeStatus: true,
            joinDate: true,
            createdAt: true,
            currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } },
            edirWorkspaceRef: { select: { name: true } },
            edirrelationshipByEdirMembershipId: {
              where: { status: "ACTIVE" },
              select: { edirRelationshipId: true, lifeStatus: true },
            },
            edirbenefitcaseByEdirMembershipId: {
              where: { status: { notIn: ["CLOSED", "CANCELLED", "REJECTED"] } },
              orderBy: { openedAt: "desc" },
              select: {
                benefitCaseId: true,
                deathEventId: true,
                benefitType: true,
                openedAt: true,
                deathEventRef: { select: { subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } },
              },
            },
          },
        });
        const membershipIds = memberships.map((row) => row.edirMembershipId);
        const householdSuccessions = membershipIds.length ? await tx.edirHouseholdHeadSuccession.findMany({
          where: { tenantId, edirMembershipId: { in: membershipIds } },
          orderBy: [{ effectiveAt: "asc" }, { successionId: "asc" }],
          select: { edirMembershipId: true, successionId: true, previousHeadName: true, effectiveAt: true },
        }) : [];
        const successionCountByMembership = new Map<string, number>();
        for (const succession of householdSuccessions) successionCountByMembership.set(succession.edirMembershipId, (successionCountByMembership.get(succession.edirMembershipId) ?? 0) + 1);
        const activeMembershipIds = memberships.filter((row) => row.currentStatus === "ACTIVE").map((row) => row.edirMembershipId);
        const registrationDateByWorkspace = new Map<string, Date>();
        for (const membership of memberships.filter((row) => row.currentStatus === "ACTIVE")) {
          const existing = registrationDateByWorkspace.get(membership.edirWorkspaceId);
          if (!existing || membership.createdAt < existing) registrationDateByWorkspace.set(membership.edirWorkspaceId, membership.createdAt);
        }
        const upcomingMeetingRows = activeMembershipIds.length ? await tx.edirMeeting.findMany({
          where: {
            tenantId,
            edirWorkspaceId: { in: [...new Set(memberships.filter((row) => row.currentStatus === "ACTIVE").map((row) => row.edirWorkspaceId))] },
            status: "SCHEDULED",
            scheduledAt: { gte: new Date(Math.max(Date.now(), ...Array.from(registrationDateByWorkspace.values(), (date) => date.getTime()))) },
            edirattendanceByEdirMeetingId: { some: { edirMembershipId: { in: activeMembershipIds } } },
          },
          orderBy: [{ scheduledAt: "asc" }, { edirMeetingId: "asc" }],
          select: {
            edirMeetingId: true,
            edirWorkspaceId: true,
            title: true,
            meetingType: true,
            scheduledAt: true,
            location: true,
            edirWorkspaceRef: { select: { name: true } },
          },
        }) : [];
        const [contributionSummary, otherObligationRows, obligations] = membershipIds.length ? await Promise.all([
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
              SELECT o.edir_obligation_id, o.obligation_type, o.due_date, o.amount, btrim(o.currency) AS currency,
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
              COUNT(*) FILTER (WHERE due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Addis_Ababa')::date AND GREATEST(amount - paid_amount, 0) > 0)::int AS "overdueCount",
              COALESCE(SUM(amount), 0)::text AS "scheduledAmount",
              COALESCE(SUM(paid_amount), 0)::text AS "paidAmount",
              COALESCE(SUM(GREATEST(amount - paid_amount, 0)), 0)::text AS "outstandingAmount",
              (MIN(due_date) FILTER (
                WHERE GREATEST(amount - paid_amount, 0) > 0
                  AND due_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Addis_Ababa')::date
              ))::text AS "nextDueDate"
            FROM obligation_payments
            WHERE obligation_type = 'REGULAR_CONTRIBUTION'
            GROUP BY currency ORDER BY currency
          `,
          tx.$queryRaw<Array<{ openCount: number; outstandingAmount: string }>>`
            WITH obligation_payments AS (
              SELECT o.obligation_type, o.amount,
                COALESCE(payment.paid_amount, 0) AS paid_amount
              FROM edir.contribution_obligation o
              LEFT JOIN LATERAL (
                SELECT COALESCE(SUM(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS paid_amount
                FROM finance.payment_allocation a
                JOIN finance.payment p ON p.tenant_id = a.tenant_id AND p.payment_id = a.payment_id
                WHERE a.tenant_id = o.tenant_id AND a.obligation_identity_id = o.obligation_identity_id
              ) payment ON true
              WHERE o.tenant_id = ${tenantId}::uuid
                AND o.edir_membership_id = ANY(${membershipIds}::uuid[])
                AND o.status NOT IN ('CANCELLED','VOID')
                AND o.obligation_type <> 'REGULAR_CONTRIBUTION'
            )
            SELECT COUNT(*) FILTER (WHERE GREATEST(amount - paid_amount, 0) > 0)::int AS "openCount",
              COALESCE(SUM(GREATEST(amount - paid_amount, 0)), 0)::text AS "outstandingAmount"
            FROM obligation_payments
          `,
          tx.$queryRaw<Array<{
            dueDate: string;
            createdAt: string;
            amount: string;
            paidAmount: string;
            outstandingAmount: string;
            currency: string;
            status: string;
            workspaceName: string;
            obligationType: string;
            reason: string | null;
          }>>`
            WITH obligation_payments AS (
              SELECT o.due_date, o.created_at, o.amount, o.obligation_type, o.reason, btrim(o.currency) AS currency,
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
            SELECT due_date::text AS "dueDate", created_at::text AS "createdAt", amount::text,
              paid_amount::text AS "paidAmount",
              GREATEST(amount - paid_amount, 0)::text AS "outstandingAmount",
              currency,
              obligation_type AS "obligationType",
              reason,
              CASE WHEN GREATEST(amount - paid_amount, 0) = 0 THEN 'PAID'
                   WHEN due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Addis_Ababa')::date THEN 'OVERDUE' ELSE 'DUE' END AS status,
              workspace_name AS "workspaceName"
            FROM (
              SELECT obligation_payments.*,
                ROW_NUMBER() OVER (
                  PARTITION BY (obligation_type = 'REGULAR_CONTRIBUTION')
                  ORDER BY CASE WHEN obligation_type = 'REGULAR_CONTRIBUTION' AND GREATEST(amount - paid_amount, 0) > 0 AND due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Addis_Ababa')::date THEN 0 ELSE 1 END,
                    CASE WHEN obligation_type = 'REGULAR_CONTRIBUTION' THEN due_date END ASC,
                    CASE WHEN obligation_type <> 'REGULAR_CONTRIBUTION' THEN created_at END DESC
                ) AS category_rank
              FROM obligation_payments
            ) categorized
            WHERE category_rank <= 8
            ORDER BY CASE WHEN GREATEST(amount - paid_amount, 0) > 0 AND due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Addis_Ababa')::date THEN 0 ELSE 1 END,
              due_date ASC
          `,
        ]) : [[], [{ openCount: 0, outstandingAmount: "0" }], []];
        return {
          product: "EDIR" as const,
          personName,
          memberName,
          contributionSummary,
          otherObligationSummary: otherObligationRows[0] ?? { openCount: 0, outstandingAmount: "0" },
          upcomingMeetings: upcomingMeetingRows.filter((meeting) => {
            const registrationDate = registrationDateByWorkspace.get(meeting.edirWorkspaceId);
            return !!registrationDate && !!meeting.scheduledAt && meeting.scheduledAt >= registrationDate;
          }).slice(0, 10).flatMap((meeting) => meeting.scheduledAt ? [{
            meetingId: meeting.edirMeetingId,
            workspaceId: meeting.edirWorkspaceId,
            workspaceName: meeting.edirWorkspaceRef.name,
            title: meeting.title,
            meetingType: meeting.meetingType,
            scheduledAt: meeting.scheduledAt.toISOString(),
            location: meeting.location,
          }] : []),
          memberships: memberships.map((row) => ({
            workspaceName: row.edirWorkspaceRef.name,
            memberNumber: row.memberNumber,
            status: row.currentStatus,
            joinedAt: row.joinDate.toISOString(),
            familyCount: row.edirrelationshipByEdirMembershipId.length + 1 + (successionCountByMembership.get(row.edirMembershipId) ?? 0),
            headLifeStatus: row.headLifeStatus as "ALIVE" | "DECEASED",
            aliveFamilyCount: row.edirrelationshipByEdirMembershipId.filter((relationship) => relationship.lifeStatus === "ALIVE").length + (row.headLifeStatus === "ALIVE" ? 1 : 0),
            deceasedFamilyCount: row.edirrelationshipByEdirMembershipId.filter((relationship) => relationship.lifeStatus === "DECEASED").length + (row.headLifeStatus === "DECEASED" ? 1 : 0) + (successionCountByMembership.get(row.edirMembershipId) ?? 0),
            openBenefitCases: row.edirbenefitcaseByEdirMembershipId.length,
            benefitCases: row.edirbenefitcaseByEdirMembershipId.map((benefitCase) => ({
              caseId: benefitCase.benefitCaseId,
              eventId: benefitCase.deathEventId,
              subjectName: benefitCase.deathEventRef?.subjectUserRef
                ? [benefitCase.deathEventRef.subjectUserRef.givenName, benefitCase.deathEventRef.subjectUserRef.fatherName, benefitCase.deathEventRef.subjectUserRef.grandfatherName].filter(Boolean).join(" ")
                : "Family member",
              benefitType: benefitCase.benefitType,
              openedAt: benefitCase.openedAt.toISOString(),
            })),
          })),
          contributions: obligations,
        };
      }

      const participations = await tx.equbCycleParticipation.findMany({
        where: { tenantId, userId: context.userId! },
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

  /** A member's own savings space: their rounds, what they paid, and their submissions. */
  async readEqubSavings(authUserId: string, tenantId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EQUB");
    return withTenantTransaction(tenantId, async (tx) => {
      const positionSelect = {
        cycleParticipationId: true,
        participationNo: true,
        contributionFraction: true,
        equbCycleId: true,
        equbCycleRef: { select: { name: true, lifecycleStatus: true } },
      } as const;
      // A member either holds a position outright or holds a share of one with others,
      // so both routes have to resolve or a share holder would see nothing here.
      const [held, shares] = await Promise.all([
        tx.equbCycleParticipation.findMany({
          where: { tenantId, userId: context.userId!, currentStatus: "ACTIVE" },
          orderBy: [{ joinedAt: "desc" }, { participationNo: "asc" }],
          select: positionSelect,
        }),
        tx.equbPositionShareHolder.findMany({
          where: { tenantId, userId: context.userId!, currentStatus: "ACTIVE" },
          orderBy: { joinedAt: "desc" },
          select: { contributionFraction: true, primaryRef: { select: positionSelect } },
        }),
      ]);
      const participations = [
        ...held.map((row) => ({ ...row, myShare: Number(row.contributionFraction), isCoMember: false })),
        ...shares.map((row) => ({ ...row.primaryRef, myShare: Number(row.contributionFraction), isCoMember: true })),
      ];
      // Return every cycle the member belongs to, whatever its status — a finished cycle
      // still shows on their overview; it is not filtered to only running ones.
      if (!participations.length) return { cycles: [] as unknown[] };

      const participationIds = participations.map(
        (participation) => participation.cycleParticipationId,
      );
      const cycleIds = [...new Set(
        participations.map((participation) => participation.equbCycleId),
      )];
      // Draw payouts predate turn assignments and still own the paid state for those rounds.
      const [activeTurnAssignments, payoutRecords] = await Promise.all([
        tx.equbTurnAssignment.findMany({
          where: {
            tenantId,
            cycleParticipationId: { in: participationIds },
            status: "ACTIVE",
          },
          orderBy: { assignedAt: "desc" },
          select: {
            cycleParticipationId: true,
            turnNo: true,
            assignmentMethod: true,
            equbpayoutauthorizationByEqubTurnAssignmentId: {
              select: {
                status: true,
                authorizedAmount: true,
                equbpayoutfulfillmentByPayoutAuthorizationId: {
                  where: { status: { notIn: ["VOID", "REVERSED", "CANCELLED"] } },
                  select: {
                    fulfilledAmount: true,
                    fulfillmentMethod: true,
                    externalReference: true,
                    fulfilledAt: true,
                    createdAt: true,
                  },
                },
              },
            },
          },
        }),
        tx.equbPayout.findMany({
          where: {
            tenantId,
            equbCycleId: { in: cycleIds },
            winnerPosition: { not: null },
            status: { notIn: ["REVERSED", "CANCELLED", "VOID"] },
          },
          orderBy: { period: "desc" },
          select: {
            payoutId: true,
            equbCycleId: true,
            period: true,
            winnerPosition: true,
            status: true,
            amount: true,
            selectionMethod: true,
            payoutDisbursements: {
              where: { fulfilled: true },
              orderBy: { fulfilledAt: "desc" },
              select: {
                amount: true,
                fulfilledAt: true,
                paymentMethod: true,
                paymentReference: true,
              },
            },
            turnTransfers: {
              where: { status: "APPROVED" },
              orderBy: { requestedAt: "desc" },
              select: { salePrice: true },
            },
          },
        }),
      ]);
      const payoutIds = payoutRecords.map((payout) => payout.payoutId);
      const roundSaleRecords = payoutIds.length
        ? await tx.equbCycleIncome.findMany({
            where: {
              tenantId,
              payoutId: { in: payoutIds },
              source: "ROUND_SALE",
            },
            orderBy: { createdAt: "desc" },
            select: { payoutId: true, amount: true },
          })
        : [];
      const roundSaleByPayout = new Map<string, Prisma.Decimal>();
      for (const income of roundSaleRecords) {
        if (income.payoutId && !roundSaleByPayout.has(income.payoutId)) {
          roundSaleByPayout.set(income.payoutId, income.amount);
        }
      }
      const turnAndPayoutByParticipation = new Map<
        string,
        { turnNo: number; payoutStatus: "PENDING" | "PAID" }
      >();
      const payoutByPosition = new Map<string, (typeof payoutRecords)[number]>();
      for (const payout of payoutRecords) {
        if (payout.winnerPosition === null) continue;
        const key = `${payout.equbCycleId}:${payout.winnerPosition}`;
        if (!payoutByPosition.has(key)) payoutByPosition.set(key, payout);
      }
      const assignmentsByParticipation = new Map<
        string,
        typeof activeTurnAssignments
      >();
      for (const assignment of activeTurnAssignments) {
        const assignments =
          assignmentsByParticipation.get(assignment.cycleParticipationId) ?? [];
        assignments.push(assignment);
        assignmentsByParticipation.set(assignment.cycleParticipationId, assignments);
      }
      for (const [cycleParticipationId, assignments] of assignmentsByParticipation) {
        const latestAssignment = assignments[0];
        if (!latestAssignment) continue;
        const authorizations = assignments.flatMap(
          (assignment) =>
            assignment.equbpayoutauthorizationByEqubTurnAssignmentId,
        );
        const authorizedAmount = authorizations.reduce(
          (total, authorization) => total.plus(authorization.authorizedAmount),
          new Prisma.Decimal(0),
        );
        const fulfilledAmount = authorizations.reduce(
          (total, authorization) =>
            total.plus(
              authorization.equbpayoutfulfillmentByPayoutAuthorizationId.reduce(
                (sum, fulfillment) => sum.plus(fulfillment.fulfilledAmount),
                new Prisma.Decimal(0),
              ),
            ),
          new Prisma.Decimal(0),
        );
        const paid =
          authorizations.length > 0 &&
          (authorizations.some(
            (authorization) => authorization.status === "FULFILLED",
          ) || fulfilledAmount.greaterThanOrEqualTo(authorizedAmount));
        turnAndPayoutByParticipation.set(cycleParticipationId, {
          turnNo: latestAssignment.turnNo,
          payoutStatus: paid ? "PAID" : "PENDING",
        });
      }

      const cycles = [];
      const totalRoundsByCycle = new Map<string, number>();
      for (const participation of participations) {
        const turnAndPayout = turnAndPayoutByParticipation.get(
          participation.cycleParticipationId,
        );
        const payout = payoutByPosition.get(
          `${participation.equbCycleId}:${participation.participationNo}`,
        );
        const selectedPayout =
          payout &&
          (!turnAndPayout || payout.period >= turnAndPayout.turnNo)
            ? payout
            : undefined;
        const turnNo =
          selectedPayout?.period ?? turnAndPayout?.turnNo ?? null;
        const payoutStatus: "PENDING" | "PAID" = selectedPayout
          ? selectedPayout.status === "FULFILLED" ||
            turnAndPayout?.payoutStatus === "PAID"
            ? "PAID"
            : "PENDING"
          : turnAndPayout?.payoutStatus ?? "PENDING";
        const snapshot = await tx.equbCycleRuleSnapshot.findFirst({
          where: { tenantId, equbCycleId: participation.equbCycleId },
          orderBy: { versionNo: "desc" },
          select: { rulePayload: true },
        });
        const rules = snapshot ? EqubValidation.RulesSchema.safeParse(snapshot.rulePayload) : undefined;
        const currency = rules?.success ? rules.data.currency : "ETB";
        const savingPerRound = rules?.success ? rules.data.contributionAmount : "0";
        const additionalPerRound = rules?.success ? rules.data.hospitalityContribution ?? "0" : "0";
        let totalRounds = totalRoundsByCycle.get(participation.equbCycleId);
        if (totalRounds === undefined) {
          totalRounds = await tx.equbCycleParticipation.count({
            where: { tenantId, equbCycleId: participation.equbCycleId, currentStatus: "ACTIVE" },
          });
          totalRoundsByCycle.set(participation.equbCycleId, totalRounds);
        }
        const methods = rules?.success && rules.data.paymentMethods?.length
          ? rules.data.paymentMethods
          : [...EqubValidation.SavingPaymentMethods];

        const rounds = await tx.$queryRaw<Array<{
          obligationId: string; roundNo: number | null; dueDate: string | null;
          expectedAmount: string; paidAmount: string; outstandingAmount: string;
          additionalOutstandingAmount: string; penaltyOutstandingAmount: string;
          currency: string; status: string;
        }>>`
          SELECT si.equb_obligation_id AS "obligationId",
            si.due_session_no AS "roundNo",
            si.due_date::text AS "dueDate",
            si.amount::text AS "expectedAmount",
            COALESCE(paid.total, 0)::text AS "paidAmount",
            GREATEST(si.amount - COALESCE(paid.total, 0), 0)::text AS "outstandingAmount",
            GREATEST(COALESCE(additional.charged, 0) - COALESCE(additional.paid, 0), 0)::text AS "additionalOutstandingAmount",
            GREATEST(COALESCE(penalties.charged, 0) - COALESCE(penalties.paid, 0), 0)::text AS "penaltyOutstandingAmount",
            si.currency AS currency,
            CASE
              WHEN GREATEST(COALESCE(penalties.charged, 0) - COALESCE(penalties.paid, 0), 0) > 0
                AND GREATEST(si.amount - COALESCE(paid.total, 0), 0)
                  + GREATEST(COALESCE(additional.charged, 0) - COALESCE(additional.paid, 0), 0) <= 0 THEN 'UNPAID'
              WHEN GREATEST(si.amount - COALESCE(paid.total, 0), 0)
                + GREATEST(COALESCE(additional.charged, 0) - COALESCE(additional.paid, 0), 0)
                + GREATEST(COALESCE(penalties.charged, 0) - COALESCE(penalties.paid, 0), 0) <= 0 THEN 'PAID'
              WHEN COALESCE(paid.total, 0) > 0 OR COALESCE(additional.paid, 0) > 0 OR COALESCE(penalties.paid, 0) > 0 THEN 'PARTIALLY_PAID'
              ELSE 'UNPAID'
            END AS status
          FROM equb.contribution_schedule_item si
          LEFT JOIN LATERAL (
            SELECT sum(a.allocated_amount) AS total
            FROM finance.payment_allocation a
            JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
            WHERE a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
              AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
          ) paid ON true
          LEFT JOIN LATERAL (
            SELECT COALESCE(sum(ac.amount), 0) AS charged,
              COALESCE(sum(additional_paid.total), 0) AS paid
            FROM equb.additional_contribution ac
            LEFT JOIN LATERAL (
              SELECT sum(a.allocated_amount) AS total
              FROM finance.payment_allocation a
              JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
              WHERE a.obligation_identity_id = ac.obligation_identity_id AND a.tenant_id = ac.tenant_id
                AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
            ) additional_paid ON true
            WHERE ac.tenant_id = si.tenant_id AND ac.equb_obligation_id = si.equb_obligation_id
              AND ac.status <> 'VOID'
          ) additional ON true
          LEFT JOIN LATERAL (
            SELECT COALESCE(sum(sp.amount), 0) AS charged,
              COALESCE(sum(penalty_paid.total), 0) AS paid
            FROM equb.saving_penalty sp
            LEFT JOIN LATERAL (
              SELECT sum(a.allocated_amount) AS total
              FROM finance.payment_allocation a
              JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
              WHERE a.obligation_identity_id = sp.obligation_identity_id AND a.tenant_id = sp.tenant_id
                AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
            ) penalty_paid ON true
            WHERE sp.tenant_id = si.tenant_id AND sp.equb_obligation_id = si.equb_obligation_id
              AND sp.status <> 'WAIVED'
          ) penalties ON true
          WHERE si.tenant_id = ${tenantId}::uuid
            AND si.cycle_participation_id = ${participation.cycleParticipationId}::uuid
            AND si.status NOT IN ('CANCELLED','VOID')
          ORDER BY si.due_session_no ASC NULLS LAST, si.due_date ASC`;

        const requests = await tx.equbSavingPaymentRequest.findMany({
          where: { tenantId, cycleParticipationId: participation.cycleParticipationId },
          orderBy: { submittedAt: "desc" },
          take: 50,
          select: {
            requestId: true, amount: true, currency: true, paymentMethod: true, paidAt: true,
            bankAccountId: true, bankAccountName: true, bankAccountNumber: true,
            externalReference: true, evidenceUrl: true, evidenceFileId: true,
            memberNote: true, allocationsJson: true,
            status: true, submittedAt: true, reviewedAt: true, reviewNote: true,
          },
        });

        // Mark rounds with this position's pending member payment request as in review.
        const pendingObligationIds = new Set<string>();
        const pendingRoundNos = new Set<number>();
        for (const request of requests) {
          if (request.status !== "PENDING" || !Array.isArray(request.allocationsJson)) continue;
          for (const allocation of request.allocationsJson as Array<{ obligationId?: unknown; roundNo?: unknown }>) {
            if (typeof allocation?.obligationId === "string") pendingObligationIds.add(allocation.obligationId);
            if (typeof allocation?.roundNo === "number") pendingRoundNos.add(allocation.roundNo);
          }
        }
        for (const round of rounds) {
          if (pendingObligationIds.has(round.obligationId) || (round.roundNo !== null && pendingRoundNos.has(round.roundNo))) {
            round.status = "IN_REVIEW";
          }
        }
        const assignedTurn =
          assignmentsByParticipation.get(participation.cycleParticipationId)?.[0];
        const scheduledRound = rounds.find((round) => round.roundNo === turnNo);
        let roundDetails:
          | {
              roundNo: number;
              positionNo: number;
              acquisitionMethod: "PURCHASED" | "NORMAL_SELECTION";
              purchaseAmount: string | null;
              scheduledDate: string | null;
              roundStatus: string;
              expectedPayoutAmount: string;
              deductionsAmount: string;
              netPayoutAmount: string;
              payoutStatus: "PENDING" | "PARTIALLY_PAID" | "PAID";
              paymentDate: string | null;
              paymentMethod: string | null;
              transactionReference: string | null;
            }
          | undefined;
        if (selectedPayout) {
          const expectedPayout = new Prisma.Decimal(selectedPayout.amount);
          const paidAmount = selectedPayout.payoutDisbursements.reduce(
            (total, disbursement) =>
              total.plus(disbursement.amount ?? new Prisma.Decimal(0)),
            new Prisma.Decimal(0),
          );
          const deductions = new Prisma.Decimal(0);
          const netPayout = Prisma.Decimal.max(
            new Prisma.Decimal(0),
            expectedPayout.minus(deductions),
          );
          const latestDisbursement = selectedPayout.payoutDisbursements[0];
          const purchaseAmount =
            selectedPayout.turnTransfers[0]?.salePrice ??
            roundSaleByPayout.get(selectedPayout.payoutId) ??
            null;
          const purchased =
            purchaseAmount !== null || selectedPayout.selectionMethod === "SOLD";
          const paid =
            selectedPayout.status === "FULFILLED" ||
            paidAmount.greaterThanOrEqualTo(netPayout);
          roundDetails = {
            roundNo: selectedPayout.period,
            positionNo: participation.participationNo,
            acquisitionMethod: purchased ? "PURCHASED" : "NORMAL_SELECTION",
            purchaseAmount: purchaseAmount?.toString() ?? null,
            scheduledDate:
              rounds.find((round) => round.roundNo === selectedPayout.period)
                ?.dueDate ?? null,
            roundStatus: selectedPayout.status,
            expectedPayoutAmount: expectedPayout.toString(),
            deductionsAmount: deductions.toString(),
            netPayoutAmount: netPayout.toString(),
            payoutStatus: paid
              ? "PAID"
              : paidAmount.greaterThan(0)
                ? "PARTIALLY_PAID"
                : "PENDING",
            paymentDate: latestDisbursement?.fulfilledAt?.toISOString() ?? null,
            paymentMethod: latestDisbursement?.paymentMethod ?? null,
            transactionReference:
              latestDisbursement?.paymentReference ?? null,
          };
        } else if (assignedTurn && turnAndPayout) {
          const authorizations =
            assignedTurn.equbpayoutauthorizationByEqubTurnAssignmentId;
          const expectedAuthorized = authorizations.reduce(
            (total, authorization) =>
              total.plus(authorization.authorizedAmount),
            new Prisma.Decimal(0),
          );
          const paidAmount = authorizations.reduce(
            (total, authorization) =>
              total.plus(
                authorization.equbpayoutfulfillmentByPayoutAuthorizationId.reduce(
                  (sum, fulfillment) =>
                    sum.plus(fulfillment.fulfilledAmount),
                  new Prisma.Decimal(0),
                ),
              ),
            new Prisma.Decimal(0),
          );
          const expectedPayout = expectedAuthorized.greaterThan(0)
            ? expectedAuthorized
            : new Prisma.Decimal(savingPerRound).mul(totalRounds);
          const deductions = new Prisma.Decimal(0);
          const netPayout = Prisma.Decimal.max(
            new Prisma.Decimal(0),
            expectedPayout.minus(deductions),
          );
          const fulfillments = authorizations
            .flatMap(
              (authorization) =>
                authorization.equbpayoutfulfillmentByPayoutAuthorizationId,
            )
            .sort(
              (first, second) =>
                (second.fulfilledAt?.getTime() ?? second.createdAt.getTime()) -
                (first.fulfilledAt?.getTime() ?? first.createdAt.getTime()),
            );
          const latestFulfillment = fulfillments[0];
          const paid =
            authorizations.some(
              (authorization) => authorization.status === "FULFILLED",
            ) ||
            (netPayout.greaterThan(0) &&
              paidAmount.greaterThanOrEqualTo(netPayout));
          const purchased = /PURCHAS|BUY|TRANSFER|SOLD/i.test(
            assignedTurn.assignmentMethod,
          );
          roundDetails = {
            roundNo: assignedTurn.turnNo,
            positionNo: participation.participationNo,
            acquisitionMethod: purchased ? "PURCHASED" : "NORMAL_SELECTION",
            purchaseAmount: null,
            scheduledDate: scheduledRound?.dueDate ?? null,
            roundStatus: paid
              ? "FULFILLED"
              : paidAmount.greaterThan(0)
                ? "PARTIALLY_PAID"
                : authorizations.length
                  ? "AUTHORIZED"
                  : "ORDER_ASSIGNED",
            expectedPayoutAmount: expectedPayout.toString(),
            deductionsAmount: deductions.toString(),
            netPayoutAmount: netPayout.toString(),
            payoutStatus: paid
              ? "PAID"
              : paidAmount.greaterThan(0)
                ? "PARTIALLY_PAID"
                : "PENDING",
            paymentDate: latestFulfillment?.fulfilledAt?.toISOString() ?? null,
            paymentMethod: latestFulfillment?.fulfillmentMethod ?? null,
            transactionReference:
              latestFulfillment?.externalReference ?? null,
          };
        }

        // Penalties charged to this position, net of anything already paid against them.
        const penaltyTotals = await tx.$queryRaw<Array<{ charged: string; paid: string }>>`
          SELECT COALESCE(sum(sp.amount), 0)::text AS charged,
            COALESCE(sum(paid.total), 0)::text AS paid
          FROM equb.saving_penalty sp
          LEFT JOIN LATERAL (
            SELECT sum(a.allocated_amount) AS total
            FROM finance.payment_allocation a
            JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
            WHERE a.tenant_id = sp.tenant_id AND a.obligation_identity_id = sp.obligation_identity_id
              AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
          ) paid ON true
          WHERE sp.tenant_id = ${tenantId}::uuid
            AND sp.cycle_participation_id = ${participation.cycleParticipationId}::uuid
            AND sp.status <> 'WAIVED'`;
        const penaltyCharged = new Prisma.Decimal(penaltyTotals[0]?.charged ?? 0);
        const penaltyPaid = new Prisma.Decimal(penaltyTotals[0]?.paid ?? 0);

        // The additional expense charged to this position, net of anything already paid.
        const additionalTotals = await tx.$queryRaw<Array<{ charged: string; paid: string }>>`
          SELECT COALESCE(sum(ac.amount), 0)::text AS charged,
            COALESCE(sum(paid.total), 0)::text AS paid
          FROM equb.additional_contribution ac
          LEFT JOIN LATERAL (
            SELECT sum(a.allocated_amount) AS total
            FROM finance.payment_allocation a
            JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
            WHERE a.tenant_id = ac.tenant_id AND a.obligation_identity_id = ac.obligation_identity_id
              AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
          ) paid ON true
          WHERE ac.tenant_id = ${tenantId}::uuid
            AND ac.cycle_participation_id = ${participation.cycleParticipationId}::uuid
            AND ac.status <> 'VOID'`;
        const additionalCharged = new Prisma.Decimal(additionalTotals[0]?.charged ?? 0);
        const additionalPaid = new Prisma.Decimal(additionalTotals[0]?.paid ?? 0);

        // Advance receipts are confirmed payments for unopened rounds. They have no
        // payment allocations until their target round is generated, so include the
        // pending advance rows separately in the member's paid total.
        const advanceTotals = await tx.$queryRaw<Array<{ savingPaid: string; additionalPaid: string; roundNos: number[] }>>`
          SELECT COALESCE(sum(advance.amount - advance.additional_amount), 0)::text AS "savingPaid",
            COALESCE(sum(advance.additional_amount), 0)::text AS "additionalPaid",
            COALESCE(array_agg(DISTINCT advance.round_no), ARRAY[]::int[]) AS "roundNos"
          FROM equb.advance_round_payment advance
          JOIN finance.payment pay
            ON pay.payment_id = advance.payment_id AND pay.tenant_id = advance.tenant_id
          WHERE advance.tenant_id = ${tenantId}::uuid
            AND advance.equb_cycle_id = ${participation.equbCycleId}::uuid
            AND advance.cycle_participation_id = ${participation.cycleParticipationId}::uuid
            AND advance.status = 'PENDING'
            AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')`;
        const advanceSavingPaid = new Prisma.Decimal(advanceTotals[0]?.savingPaid ?? 0);
        const advanceAdditionalPaid = new Prisma.Decimal(advanceTotals[0]?.additionalPaid ?? 0);
        const advancePaid = advanceSavingPaid.plus(advanceAdditionalPaid);

        const expected = rounds.reduce((total, row) => total.plus(row.expectedAmount), new Prisma.Decimal(0));
        const paid = rounds.reduce((total, row) => total.plus(row.paidAmount), new Prisma.Decimal(0));
        cycles.push({
          cycleId: participation.equbCycleId,
          cycleName: participation.equbCycleRef.name,
          cycleStatus: participation.equbCycleRef.lifecycleStatus,
          cycleParticipationId: participation.cycleParticipationId,
          participationNo: participation.participationNo,
          turnNo,
          payoutStatus,
          roundDetails,
          contributionFraction: Number(participation.contributionFraction),
          myShare: participation.myShare,
          isCoMember: participation.isCoMember,
          savingPerRound,
          additionalPerRound,
          totalRounds,
          currency,
          paymentMethods: methods,
          expectedAmount: expected.toString(),
          paidAmount: paid.toString(),
          outstandingAmount: Prisma.Decimal.max(new Prisma.Decimal(0), expected.minus(paid)).toString(),
          penaltyChargedAmount: penaltyCharged.toString(),
          penaltyPaidAmount: penaltyPaid.toString(),
          penaltyOutstandingAmount: Prisma.Decimal.max(new Prisma.Decimal(0), penaltyCharged.minus(penaltyPaid)).toString(),
          additionalChargedAmount: additionalCharged.toString(),
          additionalPaidAmount: additionalPaid.toString(),
          additionalOutstandingAmount: Prisma.Decimal.max(new Prisma.Decimal(0), additionalCharged.minus(additionalPaid)).toString(),
          advancePaidAmount: advancePaid.toString(),
          advanceSavingPaidAmount: advanceSavingPaid.toString(),
          advanceAdditionalPaidAmount: advanceAdditionalPaid.toString(),
          advancePaidRounds: advanceTotals[0]?.roundNos ?? [],
          rounds,
          requests: requests.map((row) => ({
            requestId: row.requestId,
            amount: row.amount.toString(),
            currency: row.currency.trim(),
            paymentMethod: row.paymentMethod,
            paidAt: row.paidAt.toISOString(),
            bankAccountId: row.bankAccountId,
            bankAccountName: row.bankAccountName,
            bankAccountNumber: row.bankAccountNumber,
            externalReference: row.externalReference,
            evidenceUrl: row.evidenceUrl,
            evidenceFileId: row.evidenceFileId,
            memberNote: row.memberNote,
            allocations: Array.isArray(row.allocationsJson) ? row.allocationsJson : [],
            status: row.status,
            submittedAt: row.submittedAt.toISOString(),
            reviewedAt: row.reviewedAt?.toISOString() ?? null,
            reviewNote: row.reviewNote,
          })),
        });
      }
      return { cycles };
    });
  }

  /** Members submit what they paid; an officer approves before it becomes money on record. */
  async submitEqubPaymentRequest(authUserId: string, tenantId: string, input: unknown) {
    const context = await this.authorizeMember(authUserId, tenantId, "EQUB");
    const parsed = EqubValidation.SubmitSavingPaymentSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the payment details.");
    const value = parsed.data;
    const submittedAllocations = value.allocations ?? [];
    return withTenantTransaction(tenantId, async (tx) => {
      await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenantId}::uuid AND equb_cycle_id=${value.cycleId}::uuid FOR UPDATE`;
      // Reachable either as the position holder or as someone holding a share of it.
      const participations = await tx.equbCycleParticipation.findMany({
        where: {
          tenantId,
          equbCycleId: value.cycleId,
          currentStatus: "ACTIVE",
          OR: [
            { userId: context.userId! },
            {
              equbShareHoldersByPrimaryParticipationId: {
                some: { userId: context.userId!, currentStatus: "ACTIVE" },
              },
            },
          ],
        },
        orderBy: { participationNo: "asc" },
        select: { cycleParticipationId: true, participationNo: true, equbCycleRef: { select: { lifecycleStatus: true, equbWorkspaceId: true } } },
      });
      const participation = participations[0];
      if (!participation) throw new ForbiddenException();
      await assertEqubCycleWritable(
        tx,
        tenantId,
        participation.equbCycleRef.equbWorkspaceId,
        value.cycleId,
      );
      const bankAccount = await selectedEqubBankAccount(
        tx,
        tenantId,
        participation.equbCycleRef.equbWorkspaceId,
        value.bankAccountId,
      );
      if (!["READY", "ACTIVE"].includes(participation.equbCycleRef.lifecycleStatus))
        throw new ConflictException("This cycle is not accepting savings right now.");
      const participationIds = participations.map((row) => row.cycleParticipationId);

      const obligationIds = submittedAllocations.map((entry) => entry.obligationId);
      // An allocation target is a saving round, its additional expense, or a penalty, so a member
      // can report them on one payment, exactly as an officer records them together.
      const [roundRows, penaltyRows, additionalRows] = await Promise.all([
        tx.equbContributionScheduleItem.findMany({
          where: {
            tenantId, equbCycleId: value.cycleId,
            cycleParticipationId: { in: participationIds },
            equbObligationId: { in: obligationIds },
            status: { notIn: ["CANCELLED", "VOID"] },
          },
          select: { equbObligationId: true, obligationIdentityId: true, amount: true, dueSessionNo: true },
        }),
        tx.equbSavingPenalty.findMany({
          where: {
            tenantId, equbCycleId: value.cycleId,
            cycleParticipationId: { in: participationIds },
            savingPenaltyId: { in: obligationIds },
            status: { notIn: ["WAIVED"] },
          },
          select: { savingPenaltyId: true, obligationIdentityId: true, amount: true, roundRef: { select: { dueSessionNo: true } } },
        }),
        tx.equbAdditionalContribution.findMany({
          where: {
            tenantId, equbCycleId: value.cycleId,
            cycleParticipationId: { in: participationIds },
            additionalContributionId: { in: obligationIds },
            status: { notIn: ["VOID"] },
          },
          select: { additionalContributionId: true, obligationIdentityId: true, amount: true, roundRef: { select: { dueSessionNo: true } } },
        }),
      ]);
      const obligations = [
        ...roundRows.map((row) => ({ kind: "ROUND" as const, targetId: row.equbObligationId, obligationIdentityId: row.obligationIdentityId, amount: row.amount, roundNo: row.dueSessionNo })),
        ...additionalRows.map((row) => ({ kind: "ADDITIONAL" as const, targetId: row.additionalContributionId, obligationIdentityId: row.obligationIdentityId, amount: row.amount, roundNo: row.roundRef?.dueSessionNo ?? null })),
        ...penaltyRows.map((row) => ({ kind: "PENALTY" as const, targetId: row.savingPenaltyId, obligationIdentityId: row.obligationIdentityId, amount: row.amount, roundNo: row.roundRef?.dueSessionNo ?? null })),
      ];
      if (obligations.length !== obligationIds.length)
        throw new BadRequestException("One or more selected items are not yours.");

      // Count money already recorded and already pending, so a member cannot double-submit.
      const pending = await tx.equbSavingPaymentRequest.findMany({
        where: { tenantId, cycleParticipationId: { in: participationIds }, status: "PENDING" },
        select: { allocationsJson: true },
      });
      const pendingByObligation = new Map<string, Prisma.Decimal>();
      for (const row of pending) {
        if (!Array.isArray(row.allocationsJson)) continue;
        for (const entry of row.allocationsJson as Array<{ obligationId?: unknown; amount?: unknown }>) {
          if (typeof entry?.obligationId !== "string") continue;
          pendingByObligation.set(
            entry.obligationId,
            (pendingByObligation.get(entry.obligationId) ?? new Prisma.Decimal(0)).plus(String(entry.amount ?? 0)),
          );
        }
      }
      const recorded = await tx.$queryRaw<Array<{ obligationIdentityId: string; total: string }>>`
        SELECT a.obligation_identity_id AS "obligationIdentityId", sum(a.allocated_amount)::text AS total
        FROM finance.payment_allocation a
        JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
        WHERE a.tenant_id = ${tenantId}::uuid
          AND a.obligation_identity_id = ANY(${obligations.map((row) => row.obligationIdentityId)}::uuid[])
          AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
        GROUP BY a.obligation_identity_id`;
      const recordedByIdentity = new Map(recorded.map((row) => [row.obligationIdentityId, new Prisma.Decimal(row.total)]));

      let total = new Prisma.Decimal(0);
      const allocations = submittedAllocations.map((allocation) => {
        const obligation = obligations.find((row) => row.targetId === allocation.obligationId)!;
        const label = obligation.kind === "PENALTY" ? "This penalty"
          : obligation.kind === "ADDITIONAL" ? `The additional expense for round ${obligation.roundNo ?? "?"}`
          : `Round ${obligation.roundNo ?? "?"}`;
        const amount = new Prisma.Decimal(allocation.amount);
        const remaining = new Prisma.Decimal(obligation.amount)
          .minus(recordedByIdentity.get(obligation.obligationIdentityId) ?? 0)
          .minus(pendingByObligation.get(obligation.targetId) ?? 0);
        if (remaining.lessThanOrEqualTo(0))
          throw new ConflictException(`${label} is already covered.`);
        if (amount.greaterThan(remaining))
          throw new ConflictException(`${label} only has ${remaining.toString()} left to pay.`);
        // A penalty is settled in full or not at all; it is never part paid.
        if (obligation.kind === "PENALTY" && !amount.equals(remaining))
          throw new ConflictException(`A penalty must be paid in full, which is ${remaining.toString()}.`);
        total = total.plus(amount);
        return { obligationId: allocation.obligationId, amount: allocation.amount, roundNo: obligation.roundNo };
      });

      const futureRoundPayments = value.futureRoundPayments ?? [];
      const futureParticipationIds = new Set(participations.map(row => row.cycleParticipationId));
      const selectedFutureIds = [...new Set(futureRoundPayments.flatMap(future => future.cycleParticipationIds))];
      const highest = await tx.equbContributionScheduleItem.aggregate({
        where: { tenantId, equbCycleId: value.cycleId, status: { notIn: ["CANCELLED", "VOID"] } },
        _max: { dueSessionNo: true },
      });
      const firstFutureRound = (highest._max.dueSessionNo ?? 0) + 1;
      if (futureRoundPayments.some((future, index) => index > 0 && future.roundNo !== futureRoundPayments[index - 1]!.roundNo + 1))
        throw new ConflictException("Future payments must cover consecutive rounds.");
      const pendingFutureRounds = pending.flatMap(row => Array.isArray(row.allocationsJson)
        ? row.allocationsJson as Array<{ futureRoundNo?: unknown; cycleParticipationId?: unknown }>
        : []).flatMap(row => typeof row.futureRoundNo === "number"
          && typeof row.cycleParticipationId === "string"
          && selectedFutureIds.includes(row.cycleParticipationId) ? [row.futureRoundNo] : []);
      const savedAdvance = selectedFutureIds.length ? await tx.equbAdvanceRoundPayment.findFirst({
        where: { tenantId, equbCycleId: value.cycleId, status: "PENDING", cycleParticipationId: { in: selectedFutureIds } },
        orderBy: { roundNo: "desc" },
        select: { roundNo: true },
      }) : null;
      const expectedNextFuture = Math.max(firstFutureRound, (savedAdvance?.roundNo ?? 0) + 1, ...pendingFutureRounds.map(roundNo => roundNo + 1));
      if (futureRoundPayments.length && futureRoundPayments[0]!.roundNo !== expectedNextFuture)
        throw new ConflictException("Future payments must start after your last recorded future round.");
      const activePositionCount = await tx.equbCycleParticipation.count({
        where: { tenantId, equbCycleId: value.cycleId, currentStatus: "ACTIVE" },
      });
      if (futureRoundPayments.some(future => future.roundNo > activePositionCount))
        throw new BadRequestException("A future payment cannot exceed the number of positions in this cycle.");
      if (futureRoundPayments.length) {
        const firstIds = new Set(futureRoundPayments[0]!.cycleParticipationIds);
        if (futureRoundPayments.some(future => future.cycleParticipationIds.length !== firstIds.size
          || future.cycleParticipationIds.some(id => !firstIds.has(id))))
          throw new BadRequestException("Each future round must cover the same member positions.");
      }
      const amountPerPosition = futureRoundPayments.length ? await tx.equbCycleRuleSnapshot.findFirst({
        where: { tenantId, equbCycleId: value.cycleId },
        orderBy: { versionNo: "desc" },
        select: { contributionAmount: true, rulePayload: true },
      }) : null;
      if (futureRoundPayments.length && !amountPerPosition)
        throw new ConflictException("The cycle contribution amount is unavailable.");
      const rules = amountPerPosition
        ? EqubValidation.RulesSchema.safeParse(amountPerPosition.rulePayload)
        : null;
      if (amountPerPosition && !rules?.success)
        throw new ConflictException("The cycle contribution rules are unavailable.");
      const additionalAmountPerPosition = new Prisma.Decimal(
        rules?.success ? rules.data.hospitalityContribution ?? "0" : "0",
      );
      const totalAmountPerPosition = amountPerPosition
        ? amountPerPosition.contributionAmount.plus(additionalAmountPerPosition)
        : null;
      for (const future of futureRoundPayments) {
        if (future.cycleParticipationIds.some(id => !futureParticipationIds.has(id)))
          throw new ForbiddenException("A future payment includes a position that is not yours.");
        total = total.plus(totalAmountPerPosition!.mul(future.cycleParticipationIds.length));
      }
      if (futureRoundPayments.length) {
        const pendingFuture = pending.flatMap(row => Array.isArray(row.allocationsJson)
          ? row.allocationsJson as Array<{ futureRoundNo?: unknown; cycleParticipationId?: unknown }>
          : []);
        const currentKeys = new Set(pendingFuture.flatMap(row => typeof row.futureRoundNo === "number" && typeof row.cycleParticipationId === "string"
          ? [`${row.futureRoundNo}:${row.cycleParticipationId}`] : []));
        const currentSeats = new Set<string>();
        const futurePairs = futureRoundPayments.flatMap(future => future.cycleParticipationIds.map(cycleParticipationId => ({
          cycleParticipationId, roundNo: future.roundNo,
        })));
        const savedAdvances = await tx.equbAdvanceRoundPayment.findMany({
          where: {
            tenantId, equbCycleId: value.cycleId, status: "PENDING",
            OR: futurePairs,
          },
          select: { cycleParticipationId: true, roundNo: true },
        });
        const savedKeys = new Set(savedAdvances.map(row => `${row.roundNo}:${row.cycleParticipationId}`));
        for (const future of futureRoundPayments) for (const id of future.cycleParticipationIds) {
          const key = `${future.roundNo}:${id}`;
          if (currentSeats.has(key) || currentKeys.has(key) || savedKeys.has(key))
            throw new ConflictException("A future payment is already awaiting review for one of these positions and rounds.");
          currentSeats.add(key);
        }
      }
      const futureRows = futureRoundPayments.flatMap(future => future.cycleParticipationIds.map(cycleParticipationId => ({
        futureRoundNo: future.roundNo,
        cycleParticipationId,
        amount: totalAmountPerPosition!.toString(),
      })));

      const request = await tx.equbSavingPaymentRequest.create({
        data: {
          tenantId,
          equbCycleId: value.cycleId,
          cycleParticipationId: participation.cycleParticipationId,
          submittedByUserId: context.userId!,
          amount: total,
          currency: "ETB",
          paymentMethod: value.paymentMethod,
          paidAt: new Date(`${value.paidAt}T00:00:00.000Z`),
          bankAccountId: bankAccount?.id ?? null,
          bankAccountName: bankAccount?.bankName ?? null,
          bankAccountNumber: bankAccount?.accountNumber ?? null,
          externalReference: value.externalReference ?? null,
          evidenceFileId: value.evidenceFileId ?? null,
          memberNote: value.memberNote ?? null,
          allocationsJson: [...allocations, ...futureRows] as unknown as Prisma.InputJsonValue,
          status: "PENDING",
        },
        select: { requestId: true, amount: true, status: true },
      });
      // Record the member's submission on the workspace audit trail (filtered by workspaceId).
      await tx.auditAuditEvent.create({
        data: {
          tenantId, actorUserId: context.userId!, effectiveActorUserId: context.userId!, domain: "EQUB",
          resourceType: "EQUB_SAVING", resourceId: request.requestId,
          action: "EQUB_SAVING_REQUEST_SUBMITTED", correlationId: randomUUID(),
          contextJson: { workspaceId: participation.equbCycleRef.equbWorkspaceId, cycleId: value.cycleId, amount: request.amount.toString(), source: "MEMBER_PORTAL" },
        },
      });
      const submitter = await tx.platformUserAccount.findFirst({ where: { userId: context.userId! }, select: { givenName: true, fatherName: true, grandfatherName: true } });
      await createInAppNotifications(tx, {
        tenantId, sourceDomain: "EQUB", workspaceId: participation.equbCycleRef.equbWorkspaceId, eventType: "EQUB_PAYMENT_REQUEST_SUBMITTED",
        userIds: await equbOfficerUserIds(tx, tenantId, participation.equbCycleRef.equbWorkspaceId, context.userId),
        payload: { cycleId: value.cycleId, requestId: request.requestId, memberName: personName(submitter), position: participation.participationNo, amount: request.amount.toString(), rounds: [...new Set([...allocations.map((allocation) => allocation.roundNo), ...futureRoundPayments.map(future => future.roundNo)].filter((roundNo) => roundNo !== null && roundNo !== undefined))] },
      });
      return { requestId: request.requestId, amount: request.amount.toString(), status: request.status };
    });
  }

  /** A member can take back a submission while nobody has reviewed it. */
  async withdrawEqubPaymentRequest(authUserId: string, tenantId: string, requestId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EQUB");
    return withTenantTransaction(tenantId, async (tx) => {
      const request = await tx.equbSavingPaymentRequest.findFirst({
        where: { requestId, tenantId, submittedByUserId: context.userId!, status: "PENDING" },
        select: { requestId: true, equbCycleId: true, equbCycleRef: { select: { equbWorkspaceId: true } } },
      });
      if (!request) throw new ForbiddenException();
      await assertEqubCycleWritable(
        tx,
        tenantId,
        request.equbCycleRef.equbWorkspaceId,
        request.equbCycleId,
      );
      await tx.equbSavingPaymentRequest.update({ where: { requestId }, data: { status: "INACTIVE" } });
      await tx.auditAuditEvent.create({
        data: {
          tenantId, actorUserId: context.userId!, effectiveActorUserId: context.userId!, domain: "EQUB",
          resourceType: "EQUB_SAVING", resourceId: requestId,
          action: "EQUB_SAVING_REQUEST_WITHDRAWN", correlationId: randomUUID(),
          contextJson: { workspaceId: request.equbCycleRef.equbWorkspaceId, cycleId: request.equbCycleId, source: "MEMBER_PORTAL" },
        },
      });
      return { requestId, status: "INACTIVE" as const };
    });
  }

  async readEdirFamily(authUserId: string, tenantId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) => {
      const person = await tx.platformUserAccount.findFirst({
        where: { userId: context.userId!, accountStatus: "ACTIVE" },
        select: { givenName: true, fatherName: true, grandfatherName: true },
      });
      if (!person) throw new ForbiddenException();
      const personName = [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
      const memberName = [person.givenName, person.fatherName].filter(Boolean).join(" ") || personName;
      const memberships = await tx.edirMembership.findMany({
        where: { tenantId, ...householdOf(context.userId!), currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } },
        orderBy: [{ createdAt: "desc" }, { edirMembershipId: "asc" }],
        select: {
          edirMembershipId: true,
          edirWorkspaceId: true,
          memberNumber: true,
          createdAt: true,
          currentStatus: true,
          headLifeStatus: true,
          userId: true,
          currentHeadUserId: true,
          userRef: { select: { phone: true } },
          currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true, phone: true } },
          edirWorkspaceRef: { select: { name: true, profileJson: true } },
          edirrelationshipByEdirMembershipId: {
            where: { status: { in: ["ACTIVE", "SUSPENDED"] } },
            orderBy: [{ effectiveFrom: "asc" }, { createdAt: "asc" }],
            select: {
              edirRelationshipId: true,
              relationshipType: true,
              effectiveFrom: true,
              effectiveTo: true,
              status: true,
              lifeStatus: true,
              relatedUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true, phone: true } },
            },
          },
        },
      });
      const membershipIds = memberships.map((membership) => membership.edirMembershipId);
      const successionHistory = membershipIds.length ? await tx.edirHouseholdHeadSuccession.findMany({
        where: { tenantId, edirMembershipId: { in: membershipIds } },
        orderBy: [{ effectiveAt: "asc" }, { successionId: "asc" }],
        select: { successionId: true, edirMembershipId: true, previousHeadName: true, previousPhone: true, successorUserId: true, effectiveAt: true },
      }) : [];
      const successionsByMembership = new Map<string, typeof successionHistory>();
      for (const succession of successionHistory) successionsByMembership.set(succession.edirMembershipId, [...(successionsByMembership.get(succession.edirMembershipId) ?? []), succession]);
      const requests = membershipIds.length ? await tx.edirFamilyRelationshipRequest.findMany({
        where: { tenantId, requesterUserId: context.userId!, edirMembershipId: { in: membershipIds }, status: { not: "APPROVED" } },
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
          workspaceId: membership.edirWorkspaceId,
          memberNumber: membership.memberNumber,
          registeredAt: membership.createdAt.toISOString().slice(0, 10),
          workspaceName: membership.edirWorkspaceRef.name,
          status: membership.currentStatus,
          headLifeStatus: membership.headLifeStatus as "ALIVE" | "DECEASED",
          currentHeadName: membership.currentHeadUserRef
            ? [membership.currentHeadUserRef.givenName, membership.currentHeadUserRef.fatherName, membership.currentHeadUserRef.grandfatherName].filter(Boolean).join(" ")
            : personName,
          householdPhone: (membership.currentHeadUserRef ? membership.currentHeadUserRef.phone : membership.userRef.phone) ?? null,
          // The original head's account after a successor took over: it can look, not act.
          viewOnly: Boolean(membership.currentHeadUserId && membership.currentHeadUserId !== context.userId),
          currentHeadEffectiveFrom: (successionsByMembership.get(membership.edirMembershipId)?.at(-1)?.effectiveAt ?? membership.createdAt).toISOString().slice(0, 10),
          formerHouseholdHeads: (successionsByMembership.get(membership.edirMembershipId) ?? []).map((succession) => ({
            successionId: succession.successionId,
            name: succession.previousHeadName,
            effectiveTo: succession.effectiveAt.toISOString().slice(0, 10),
            phone: succession.previousPhone ?? null,
          })),
          customSupportTypes: currentEdirFinancialAmountSettings(membership.edirWorkspaceRef.profileJson).customSupportAmounts.map(({ id, name }) => ({ id, name })),
          familyMembers: membership.edirrelationshipByEdirMembershipId.map((relationship) => ({
            relationshipId: relationship.edirRelationshipId,
            name: [relationship.relatedUserRef.givenName, relationship.relatedUserRef.fatherName, relationship.relatedUserRef.grandfatherName].filter(Boolean).join(" "),
            relationshipType: relationship.relationshipType,
            effectiveFrom: relationship.effectiveFrom.toISOString().slice(0, 10),
            effectiveTo: relationship.effectiveTo?.toISOString().slice(0, 10) ?? null,
            status: relationship.status,
            lifeStatus: relationship.lifeStatus as "ALIVE" | "DECEASED",
            phone: relationship.relatedUserRef.phone ?? null,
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
        where: { tenantId, ...householdOf(context.userId!), currentStatus: "ACTIVE" },
        select: { edirWorkspaceId: true },
      });
      const workspaceIds = [...new Set(memberships.map((m) => m.edirWorkspaceId))];
      if (!workspaceIds.length) return [];
      const rows = await tx.edirCustomSetting.findMany({
        where: { tenantId, edirWorkspaceId: { in: workspaceIds } },
        include: { workspace: { select: { name: true } } },
        orderBy: [{ edirWorkspaceId: "asc" }, { createdAt: "asc" }],
      });
      return rows.map((row) => ({
        settingId: row.settingId,
        workspaceId: row.edirWorkspaceId,
        workspaceName: row.workspace.name,
        sequenceNo: row.sequenceNo,
        name: row.name,
        description: row.description,
        value: row.value,
        revision: row.revision,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }));
    });
  }

  async readEdirRuleSettingVersions(authUserId: string, tenantId: string, settingId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    if (!SharedValidation.UuidSchema.safeParse(settingId).success) throw new BadRequestException();
    return withTenantTransaction(tenantId, async (tx) => {
      const memberships = await tx.edirMembership.findMany({
        where: { tenantId, ...householdOf(context.userId!), currentStatus: "ACTIVE" },
        select: { edirWorkspaceId: true },
      });
      const workspaceIds = [...new Set(memberships.map((membership) => membership.edirWorkspaceId))];
      if (!workspaceIds.length) throw new NotFoundException();
      const setting = await tx.edirCustomSetting.findFirst({ where: { tenantId, edirWorkspaceId: { in: workspaceIds }, settingId }, select: { settingId: true } });
      if (!setting) throw new NotFoundException();
      const versions = await tx.edirCustomSettingVersion.findMany({
        where: { tenantId, edirWorkspaceId: { in: workspaceIds }, settingId },
        orderBy: { versionNo: "desc" },
      });
      if (!versions.length) throw new NotFoundException();
      return versions.map((version) => ({ versionNo: version.versionNo, sequenceNo: version.sequenceNo, name: version.name, description: version.description, value: version.value, createdAt: version.createdAt.toISOString() }));
    });
  }
  async readEdirGovernance(authUserId: string, tenantId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) => {
      const memberships = await tx.edirMembership.findMany({
        where: { tenantId, ...householdOf(context.userId!), currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } },
        select: { edirMembershipId: true, edirWorkspaceId: true, createdAt: true, edirWorkspaceRef: { select: { name: true } } },
      });
      const workspaceIds = [...new Set(memberships.map((membership) => membership.edirWorkspaceId))];
      const membershipIds = memberships.map((membership) => membership.edirMembershipId);
      if (!workspaceIds.length) return { meetings: [], decisions: [], committees: [], officeHolders: [] };
      const [allMeetings, allDecisions, committees, officeHolders] = await Promise.all([
        tx.edirMeeting.findMany({ where: { tenantId, edirWorkspaceId: { in: workspaceIds } }, orderBy: [{ createdAt: "desc" }, { scheduledAt: "desc" }], include: { edirWorkspaceRef: { select: { name: true } }, edirattendanceByEdirMeetingId: { where: { edirMembershipId: { in: membershipIds } }, include: { edirMembershipRef: { select: { memberNumber: true } } } } } }),
        tx.edirGovernanceDecision.findMany({ where: { tenantId, edirWorkspaceId: { in: workspaceIds } }, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }], include: { edirWorkspaceRef: { select: { name: true } }, edirMeetingRef: { select: { title: true } } } }),
        tx.edirCommittee.findMany({ where: { tenantId, edirWorkspaceId: { in: workspaceIds } }, orderBy: [{ status: "asc" }, { name: "asc" }], include: { edirWorkspaceRef: { select: { name: true } } } }),
        tx.edirOfficeHolderAssignment.findMany({ where: { tenantId, edirWorkspaceId: { in: workspaceIds } }, orderBy: [{ effectiveFrom: "desc" }, { officeCode: "asc" }], include: { edirWorkspaceRef: { select: { name: true } }, edirMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, committeeRef: { select: { name: true } } } }),
      ]);
      const registrationDateByWorkspace = new Map<string, Date>();
      for (const membership of memberships) {
        const existing = registrationDateByWorkspace.get(membership.edirWorkspaceId);
        if (!existing || membership.createdAt < existing) registrationDateByWorkspace.set(membership.edirWorkspaceId, membership.createdAt);
      }
      const meetings = allMeetings.filter((meeting) => {
        const registeredAt = registrationDateByWorkspace.get(meeting.edirWorkspaceId);
        const meetingDate = meeting.scheduledAt ?? meeting.heldAt ?? meeting.createdAt;
        return !!registeredAt && meetingDate >= registeredAt;
      });
      const visibleMeetingIds = new Set(meetings.map((meeting) => meeting.edirMeetingId));
      const decisions = allDecisions.filter((decision) => {
        const registeredAt = registrationDateByWorkspace.get(decision.edirWorkspaceId);
        if (!registeredAt) return false;
        if (decision.edirMeetingId) return visibleMeetingIds.has(decision.edirMeetingId);
        const decisionDate = decision.effectiveDate ?? decision.createdAt;
        const registrationDay = new Date(Date.UTC(registeredAt.getUTCFullYear(), registeredAt.getUTCMonth(), registeredAt.getUTCDate()));
        return decisionDate >= registrationDay;
      });
      const name = (person: { givenName: string; fatherName: string | null; grandfatherName: string | null }) => [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
      return {
        meetings: meetings.map((meeting) => ({ meetingId: meeting.edirMeetingId, workspaceName: meeting.edirWorkspaceRef.name, title: meeting.title, meetingType: meeting.meetingType, scheduledAt: meeting.scheduledAt?.toISOString() ?? null, heldAt: meeting.heldAt?.toISOString() ?? null, location: meeting.location, agenda: meeting.agenda, status: meeting.status, myAttendance: meeting.edirattendanceByEdirMeetingId[0]?.attendanceStatus ?? null })),
        decisions: decisions.map((decision) => ({ decisionId: decision.governanceDecisionId, meetingId: decision.edirMeetingId, workspaceName: decision.edirWorkspaceRef.name, meetingTitle: decision.edirMeetingRef?.title ?? null, decisionType: decision.decisionType, decisionText: decision.decisionText, effectiveDate: decision.effectiveDate?.toISOString().slice(0, 10) ?? null })),
        committees: committees.map((committee) => ({ committeeId: committee.committeeId, workspaceName: committee.edirWorkspaceRef.name, name: committee.name, status: committee.status, effectiveFrom: committee.effectiveFrom?.toISOString().slice(0, 10) ?? null, effectiveTo: committee.effectiveTo?.toISOString().slice(0, 10) ?? null })),
        officeHolders: officeHolders.map((assignment) => ({ assignmentId: assignment.officeHolderAssignmentId, workspaceName: assignment.edirWorkspaceRef.name, officeCode: assignment.officeCode, memberNumber: assignment.edirMembershipRef?.memberNumber ?? null, memberName: assignment.edirMembershipRef ? name(assignment.edirMembershipRef.userRef) : "-", committeeName: assignment.committeeRef?.name ?? null, effectiveFrom: assignment.effectiveFrom.toISOString().slice(0, 10), effectiveTo: assignment.effectiveTo?.toISOString().slice(0, 10) ?? null })),
      };
    });
  }

  async readEdirContributions(authUserId: string, tenantId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) => {
      const now = new Date();
      const today = addisDayStart(now);
      const membershipsForScheduling = await tx.edirMembership.findMany({
        where: { tenantId, ...householdOf(context.userId!), currentStatus: "ACTIVE" },
        select: { edirMembershipId: true, edirWorkspaceId: true, edirWorkspaceRef: { select: { name: true, profileJson: true } } },
      });
      const membershipIds = membershipsForScheduling.map((membership) => membership.edirMembershipId);
      const schedules: { workspaceId: string; workspaceName: string; version: number; amount: string; currency: string; interval: string; customIntervalDays: number | null; effectiveFrom: string; firstDueDate: string; nextContributionDate: string | null; collectionTime: string }[] = [];
      const workspaces = new Map(membershipsForScheduling.map((membership) => [membership.edirWorkspaceId, membership.edirWorkspaceRef]));
      const orderedWorkspaces = [...workspaces.entries()].sort(([left], [right]) => left.localeCompare(right));
      const amountSettings = orderedWorkspaces.map(([workspaceId, workspace]) => ({
        workspaceId,
        settings: currentEdirFinancialAmountSettings(workspace.profileJson),
      }));
      for (const [workspaceId, workspace] of orderedWorkspaces) {
        const workspaceName = workspace.name;
        await edirContributions.materialize(tx, tenantId, workspaceId, context.userId, now);
        const activeSchedule = await tx.edirContributionSchedule.findFirst({
          where: { tenantId, edirWorkspaceId: workspaceId, effectiveFrom: { lte: today }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: today } }] },
          orderBy: { versionNo: "desc" },
        });
        const schedule = activeSchedule ?? await tx.edirContributionSchedule.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId, effectiveFrom: { gt: today } }, orderBy: { effectiveFrom: "asc" } });
        if (schedule) {
          const nextContributionDate =
            await edirContributions.getNextContributionDate(
              tx,
              tenantId,
              workspaceId,
              schedule,
              now,
            );
          schedules.push({
            workspaceId,
            workspaceName,
            version: schedule.versionNo,
            amount: schedule.amount.toString(),
            currency: "ETB",
            interval: schedule.interval,
            customIntervalDays: schedule.customIntervalDays,
            effectiveFrom: schedule.effectiveFrom.toISOString().slice(0, 10),
            firstDueDate: schedule.firstDueDate.toISOString().slice(0, 10),
            nextContributionDate,
            collectionTime: schedule.collectionTime,
          });
        }
      }
      const portalPerson = await tx.platformUserAccount.findFirst({ where: { userId: context.userId! }, select: { givenName: true, fatherName: true, grandfatherName: true } });
      const personName = [portalPerson?.givenName, portalPerson?.fatherName, portalPerson?.grandfatherName].filter(Boolean).join(" ");
      const rows = await tx.edirContributionObligation.findMany({
        where: { tenantId, edirMembershipRef: { is: { ...householdOf(context.userId!) } } },
        orderBy: [{ dueDate: "desc" }, { createdAt: "desc" }],
        include: {
          edirMembershipRef: { select: { memberNumber: true, userId: true, currentHeadUserId: true, currentStatus: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, edirWorkspaceRef: { select: { name: true, status: true } } } },
          contributionScheduleRef: { select: { interval: true, customIntervalDays: true } },
          obligationIdentityRef: {
            include: {
              financepaymentallocationByObligationIdentityId: {
                include: {
                  paymentRef: {
                    select: {
                      amount: true,
                      status: true,
                      paidAt: true,
                      paymentMethod: true,
                      externalReference: true,
                      financepaymentevidenceByPaymentId: {
                        include: { fileRef: { select: { fileId: true, filename: true, mediaType: true } } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });
      const excluded = new Set(["VOID", "REVERSED", "CANCELLED", "FAILED"]);
      const obligations = rows.map((row) => {
        const validAllocations = row.obligationIdentityRef.financepaymentallocationByObligationIdentityId.filter((allocation) => !excluded.has(allocation.paymentRef.status));
        const allocated = validAllocations.reduce((total, allocation) => total.plus(allocation.allocatedAmount), new Prisma.Decimal(0));
        const amount = new Prisma.Decimal(row.amount);
        const outstanding = Prisma.Decimal.max(new Prisma.Decimal(0), amount.minus(allocated));
        const person = row.edirMembershipRef.userRef;
        return {
          obligationId: row.edirObligationId,
          batchId: row.edirObligationBatchId,
          scheduleId: row.edirContributionScheduleId,
          scheduleInterval: row.contributionScheduleRef?.interval ?? null,
          scheduleCustomIntervalDays: row.contributionScheduleRef?.customIntervalDays ?? null,
          membershipId: row.edirMembershipId,
          memberNumber: row.edirMembershipRef.memberNumber,
          memberName: [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" "),
          workspaceName: row.edirMembershipRef.edirWorkspaceRef.name,
          // Same rule as submitEdirPaymentRequest: an OPEN obligation of the current household head, on an active membership and workspace.
          canRequestPayment:
            (row.edirMembershipRef.currentHeadUserId ?? row.edirMembershipRef.userId) === context.userId &&
            row.edirMembershipRef.currentStatus === "ACTIVE" &&
            row.edirMembershipRef.edirWorkspaceRef.status === "ACTIVE" &&
            row.status === "OPEN",
          type: row.obligationType,
          reason: row.reason,
          periodStart: row.periodStart?.toISOString().slice(0, 10) ?? null,
          periodEnd: row.periodEnd?.toISOString().slice(0, 10) ?? null,
          dueDate: row.dueDate.toISOString().slice(0, 10),
          createdAt: row.createdAt.toISOString(),
          amount: amount.toFixed(4),
          paidAmount: allocated.toFixed(4),
          outstandingAmount: outstanding.toFixed(4),
          isOverdue: row.status !== "CANCELLED" && row.status !== "VOID" && row.dueDate < today && outstanding.greaterThan(0),
          currency: "ETB",
          status: row.status,
          payments: validAllocations.map((allocation) => ({
            amount: allocation.allocatedAmount.toFixed(4),
            paidAt: allocation.paymentRef.paidAt.toISOString(),
            method: allocation.paymentRef.paymentMethod,
            reference: allocation.paymentRef.externalReference,
            evidence: allocation.paymentRef.financepaymentevidenceByPaymentId.flatMap((item) => item.fileRef ? [{ fileId: item.fileRef.fileId, filename: item.fileRef.filename, mediaType: item.fileRef.mediaType }] : []),
          })),
        };
      });
      const paymentRequests = membershipIds.length ? await tx.edirContributionPaymentRequest.findMany({
        where: { tenantId, edirMembershipId: { in: membershipIds } },
        orderBy: { submittedAt: "desc" },
        include: { obligation: { select: { obligationType: true } }, workspace: { select: { name: true } }, evidenceFileRef: { select: { filename: true, mediaType: true } } },
      }) : [];
      const eventAssistance = membershipIds.length ? await tx.edirEventAssistanceAssignment.findMany({
        where: { tenantId, edirMembershipId: { in: membershipIds } },
        orderBy: [{ createdAt: "desc" }, { assignmentId: "desc" }],
        include: {
          membershipRef: { select: { memberNumber: true, edirWorkspaceRef: { select: { name: true } }, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } },
          eventRef: { select: {
            subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } },
            subjectMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } },
          } },
        },
      }) : [];
      const eventAssistanceRows = eventAssistance.map((item) => {
        const subject = item.eventRef.subjectUserRef;
        const householdMember = item.eventRef.subjectMembershipRef;
        const householdName = (householdMember ? [householdMember.userRef.givenName, householdMember.userRef.fatherName, householdMember.userRef.grandfatherName].filter(Boolean).join(" ") : null);
        return {
          eventId: item.deathEventId,
          assignmentId: item.assignmentId,
          membershipId: item.edirMembershipId,
          memberNumber: item.membershipRef.memberNumber,
          memberName: [item.membershipRef.userRef.givenName, item.membershipRef.userRef.fatherName, item.membershipRef.userRef.grandfatherName].filter(Boolean).join(" "),
          workspaceName: item.membershipRef.edirWorkspaceRef.name,
          affectedHousehold: householdMember ? `#${householdMember.memberNumber} ${householdName}` : householdName || "EDIR household",
          subjectName: subject ? [subject.givenName, subject.fatherName, subject.grandfatherName].filter(Boolean).join(" ") : "EDIR member's household",
          assignmentRole: item.assignmentRole,
          coordinatorMembershipId: item.coordinatorMembershipId,
          activityType: item.activityType,
          scheduledDate: item.scheduledDate?.toISOString() ?? null,
          note: item.note,
          status: item.status,
        };
      });
      return { personName, schedules, amountSettings, obligations, eventAssistance: eventAssistanceRows, paymentRequests: paymentRequests.map((request) => ({
        requestId: request.requestId, obligationId: request.edirObligationId, workspaceId: request.edirWorkspaceId,
        workspaceName: request.workspace.name, type: request.obligation.obligationType, amount: request.amount.toString(),
        currency: "ETB", paymentMethod: request.paymentMethod, paidAt: request.paidAt.toISOString(),
        externalReference: request.externalReference, memberNote: request.memberNote, evidenceFileId: request.evidenceFileId,
        evidenceFilename: request.evidenceFileRef?.filename ?? null, evidenceMediaType: request.evidenceFileRef?.mediaType ?? null, status: request.status,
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
        where: { tenantId, edirObligationId: parsed.data.obligationId, edirMembershipRef: { is: { tenantId, ...householdHeadOf(context.userId!), currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } } } },
        include: { edirMembershipRef: { select: { edirMembershipId: true, edirWorkspaceId: true, userId: true } }, obligationIdentityRef: { include: { financepaymentallocationByObligationIdentityId: { include: { paymentRef: { select: { status: true } } } } } } },
      });
      if (!obligation) throw new ForbiddenException("This obligation is unavailable for your EDIR membership.");
      if (["PENALTY", "REGULAR_CONTRIBUTION"].includes(obligation.obligationType))
        await assertEdirFeature(tx, tenantId, obligation.edirWorkspaceId, "penaltyAndRegularFeeTracking");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${obligation.edirWorkspaceId}::uuid FOR UPDATE`;
      const obligationAgain = await tx.edirContributionObligation.findFirst({
        where: { tenantId, edirObligationId: obligation.edirObligationId },
        include: { obligationIdentityRef: { include: { financepaymentallocationByObligationIdentityId: { include: { paymentRef: { select: { status: true } } } } } } },
      });
      if (!obligationAgain) throw new ForbiddenException();
      await assertEdirSubscriptionCurrent(tx, tenantId, obligation.edirWorkspaceId);
      if (obligationAgain.status !== "OPEN") throw new ConflictException("Only an outstanding obligation can receive a payment request.");
      const { outstanding: unpaid } = paymentBalance(obligationAgain.amount, obligationAgain.obligationIdentityRef.financepaymentallocationByObligationIdentityId);
      const pending = await tx.edirContributionPaymentRequest.aggregate({ where: { tenantId, edirObligationId: obligation.edirObligationId, status: "PENDING" }, _sum: { amount: true } });
      const available = Prisma.Decimal.max(new Prisma.Decimal(0), unpaid.minus(pending._sum.amount ?? new Prisma.Decimal(0)));
      const amount = new Prisma.Decimal(parsed.data.amount);
      validateInstallment(amount, available, { paid: "There is no unpaid balance available for this obligation.", exceeds: "The requested amount is greater than the unpaid balance available for this obligation." });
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
        evidenceFileId: parsed.data.evidenceFileId ?? null,
      } });
      const performedByRole = await edirActorRoleLabel(tx, tenantId, context.userId!, obligation.edirWorkspaceId);
      await tx.auditAuditEvent.create({ data: {
        tenantId, actorUserId: context.userId, effectiveActorUserId: context.userId, domain: "EDIR",
        resourceType: "EDIR_PAYMENT_REQUEST", resourceId: request.requestId, action: "EDIR_PAYMENT_REQUEST_SUBMITTED",
        // workspaceId lets the EDIR audit log list this member action.
        contextJson: enrichAuditContext({ workspaceId: obligation.edirWorkspaceId, source: "MEMBER_PORTAL", amount: amount.toString(), currency: "ETB", paymentMethod: parsed.data.paymentMethod, ...(performedByRole ? { performedByRole } : {}) }),
      } });
      const payer = await tx.edirMembership.findFirst({
        where: { tenantId, edirMembershipId: obligation.edirMembershipId },
        select: {
          memberNumber: true,
          userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } },
          currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } },
        },
      });
      await createInAppNotifications(tx, {
        tenantId, workspaceId: obligation.edirWorkspaceId, eventType: "EDIR_PAYMENT_REQUEST_SUBMITTED",
        userIds: await edirOfficerUserIds(tx, tenantId, obligation.edirWorkspaceId, context.userId),
        payload: { requestId: request.requestId, memberName: personName(payer?.currentHeadUserRef ?? payer?.userRef), memberNumber: payer?.memberNumber ?? null, amount: amount.toString(), obligationType: obligation.obligationType },
      });
      return { requestId: request.requestId, status: request.status };
    });
  }

  async submitEdirFamilyRequest(authUserId: string, tenantId: string, input: unknown) {
    const parsed = EdirValidation.FamilyRelationshipRequestCreate.safeParse(input);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.some((issue) => issue.path.at(-1) === "phone")
      ? "Enter each family member's phone number or choose No phone."
      : "Add at least one family member with a name, relationship, and effective date.");
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    const requests = parsed.data.requests.map((request) => ({
      ...request,
      relatedPersonName: request.relatedPersonName.trim().replace(/\s+/g, " "),
      effectiveFrom: new Date(`${request.effectiveFrom}T00:00:00.000Z`),
    }));
    const today = addisDayStart();
    today.setUTCHours(23, 59, 59, 999);
    if (requests.some((request) => request.effectiveFrom > today)) throw new BadRequestException("Choose today or an earlier effective date for every family member.");
    const uniqueRequests = new Set(requests.map((request) => `${request.relatedPersonName.toLocaleLowerCase()}\u0000${request.relationshipType}`));
    if (uniqueRequests.size !== requests.length) throw new BadRequestException("Remove duplicate names and relationship types from the request list.");

    return withTenantTransaction(tenantId, async (tx) => {
      const membership = await tx.edirMembership.findFirst({
        where: { tenantId, edirMembershipId: parsed.data.membershipId, ...householdHeadOf(context.userId!), currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } },
        select: { edirMembershipId: true, edirWorkspaceId: true, memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, edirWorkspaceRef: { select: { profileJson: true } } },
      });
      if (!membership) throw new ForbiddenException();
      await assertEdirSubscriptionCurrent(tx, tenantId, membership.edirWorkspaceId);
      const customSupportIds = new Set(currentEdirFinancialAmountSettings(membership.edirWorkspaceRef.profileJson).customSupportAmounts.map((item) => item.id));
      if (requests.some((request) => request.relationshipType.startsWith("CUSTOM_SUPPORT:") && !customSupportIds.has(request.relationshipType.slice("CUSTOM_SUPPORT:".length)))) {
        throw new BadRequestException("Choose a custom relationship configured in EDIR Amount settings.");
      }
      try {
        const result = await tx.edirFamilyRelationshipRequest.createMany({
          data: requests.map((request) => ({
            tenantId,
            edirWorkspaceId: membership.edirWorkspaceId,
            edirMembershipId: membership.edirMembershipId,
            requesterUserId: context.userId!,
            relatedPersonName: request.relatedPersonName,
            relatedPersonPhone: request.phone ?? null,
            relationshipType: request.relationshipType,
            effectiveFrom: request.effectiveFrom,
          })),
        });
        const performedByRole = await edirActorRoleLabel(tx, tenantId, context.userId!, membership.edirWorkspaceId);
        await tx.auditAuditEvent.create({ data: {
          tenantId, actorUserId: context.userId, effectiveActorUserId: context.userId, domain: "EDIR",
          resourceType: "EDIR_MEMBERSHIP", resourceId: membership.edirMembershipId, action: "EDIR_FAMILY_REQUEST_SUBMITTED",
          correlationId: randomUUID(),
          contextJson: enrichAuditContext({
            workspaceId: membership.edirWorkspaceId, source: "MEMBER_PORTAL",
            memberNumber: membership.memberNumber,
            familyMembers: requests.map((request) => `${request.relatedPersonName} (${request.relationshipType})`).join(", "),
            ...(performedByRole ? { performedByRole } : {}),
          }),
        } });
        await createInAppNotifications(tx, {
          tenantId, workspaceId: membership.edirWorkspaceId, eventType: "EDIR_FAMILY_REQUEST_SUBMITTED",
          userIds: await edirOfficerUserIds(tx, tenantId, membership.edirWorkspaceId, context.userId),
          payload: { membershipId: membership.edirMembershipId, memberName: personName(membership.currentHeadUserRef ?? membership.userRef), memberNumber: membership.memberNumber, count: result.count, names: requests.map((request) => request.relatedPersonName).slice(0, 5) },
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

  async readEdirBenefits(authUserId: string, tenantId: string) {
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) => {
      const memberships = await tx.edirMembership.findMany({
        where: { tenantId, ...householdOf(context.userId!), currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } },
        orderBy: [{ createdAt: "desc" }, { edirMembershipId: "asc" }],
        include: { userRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } }, edirWorkspaceRef: { select: { name: true } }, edirrelationshipByEdirMembershipId: { where: { status: "ACTIVE" }, include: { relatedUserRef: { select: { userId: true, givenName: true, fatherName: true, grandfatherName: true } } } } },
      });
      const ids = memberships.map((membership) => membership.edirMembershipId);
      const [events, cases] = ids.length ? await Promise.all([
        tx.edirDeathEvent.findMany({ where: { tenantId, subjectMembershipId: { in: ids } }, orderBy: { reportedAt: "desc" }, include: { subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, subjectMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, edirWorkspaceRef: { select: { name: true } } } } } }),
        tx.edirBenefitCase.findMany({ where: { tenantId, edirMembershipId: { in: ids } }, orderBy: { openedAt: "desc" }, include: { edirMembershipRef: { select: { memberNumber: true, edirWorkspaceRef: { select: { name: true } } } }, deathEventRef: { include: { subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, edirbenefitapprovalByBenefitCaseId: { orderBy: { decidedAt: "desc" }, take: 1 }, edirbenefitfulfillmentByBenefitCaseId: { orderBy: { createdAt: "desc" }, include: { evidenceFileRef: { select: { fileId: true, filename: true, mediaType: true } } } } } }),
      ]) : [[], []];
      // Resolve activities through the membership's person relation, not the
      // active-membership list above. An assignment remains tied to the member
      // who was selected even if their membership status changes later.
      const eventAssistance = await tx.edirEventAssistanceAssignment.findMany({
        where: { tenantId, membershipRef: { is: { ...householdOf(context.userId!) } } },
        orderBy: [{ createdAt: "desc" }, { assignmentId: "desc" }],
        include: { membershipRef: { select: { memberNumber: true, edirWorkspaceRef: { select: { name: true } } } }, eventRef: { select: { dateOfDeath: true, subjectNameSnapshot: true, subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } },
      });
      const name = (person: { givenName: string; fatherName: string | null; grandfatherName: string | null }) => [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
      const reported = new Set(events.filter((event) => event.status !== "REJECTED").map((event) => `${event.subjectMembershipId}:${event.subjectUserId}`));
      return {
        serverDate: addisCalendarDate(),
        eventAssistance: eventAssistance.map((item) => ({ eventId: item.deathEventId, assignmentId: item.assignmentId, membershipId: item.edirMembershipId, memberNumber: item.membershipRef.memberNumber, workspaceName: item.membershipRef.edirWorkspaceRef.name, subjectName: item.eventRef.subjectNameSnapshot ?? (item.eventRef.subjectUserRef ? name(item.eventRef.subjectUserRef) : "EDIR member's household"), dateOfDeath: item.eventRef.dateOfDeath?.toISOString().slice(0, 10) ?? null, assignmentRole: item.assignmentRole, coordinatorMembershipId: item.coordinatorMembershipId, activityType: item.activityType, scheduledDate: item.scheduledDate?.toISOString() ?? null, createdAt: item.createdAt.toISOString(), note: item.note, status: item.status })),
        memberships: memberships.map((membership) => {
          const currentHead = membership.currentHeadUserRef ?? membership.userRef;
          const people = [{ userId: currentHead.userId, name: name(currentHead), relationship: "HEAD_OF_HOUSEHOLD", reported: membership.headLifeStatus === "DECEASED" || reported.has(`${membership.edirMembershipId}:${currentHead.userId}`) }];
          if (currentHead.userId !== membership.userId) people.push({ userId: membership.userId, name: name(membership.userRef), relationship: "FORMER_HEAD", reported: reported.has(`${membership.edirMembershipId}:${membership.userId}`) });
          for (const relationship of membership.edirrelationshipByEdirMembershipId) {
            if (relationship.relatedUserId !== currentHead.userId && relationship.relatedUserId !== membership.userId) people.push({ userId: relationship.relatedUserId, name: name(relationship.relatedUserRef), relationship: relationship.relationshipType, reported: relationship.lifeStatus === "DECEASED" || reported.has(`${membership.edirMembershipId}:${relationship.relatedUserId}`) });
          }
          // Only the current household head may report a death (see submitEdirDeathEvent).
          const canReport = (membership.currentHeadUserId ?? membership.userId) === context.userId;
          return { membershipId: membership.edirMembershipId, memberNumber: membership.memberNumber, memberName: name(currentHead), workspaceName: membership.edirWorkspaceRef.name, people, canReport };
        }),
        events: events.map((event) => ({ eventId: event.deathEventId, membershipId: event.subjectMembershipId, subjectUserId: event.subjectUserId, canRemove: event.reportedByUserId === context.userId, memberNumber: event.subjectMembershipRef?.memberNumber ?? "-", memberName: event.householdNameSnapshot ?? (event.subjectMembershipRef ? name(event.subjectMembershipRef.userRef) : "-"), workspaceName: event.subjectMembershipRef?.edirWorkspaceRef.name ?? "EDIR", subjectName: event.subjectNameSnapshot ?? (event.subjectUserRef ? name(event.subjectUserRef) : "-"), dateOfDeath: event.dateOfDeath?.toISOString().slice(0, 10) ?? null, description: event.description, reportedAt: event.reportedAt.toISOString(), status: event.status })),
        cases: cases.map((item) => ({ caseId: item.benefitCaseId, eventId: item.deathEventId, membershipId: item.edirMembershipId, memberNumber: item.edirMembershipRef.memberNumber, workspaceName: item.edirMembershipRef.edirWorkspaceRef.name, memberName: item.deathEventRef?.householdNameSnapshot ?? "-", subjectName: item.deathEventRef?.subjectNameSnapshot ?? (item.deathEventRef?.subjectUserRef ? name(item.deathEventRef.subjectUserRef) : "-"), benefitType: item.benefitType, eligibilityStatus: item.eligibilityStatus, status: item.status, openedAt: item.openedAt.toISOString(), approval: item.edirbenefitapprovalByBenefitCaseId[0] ? { decision: item.edirbenefitapprovalByBenefitCaseId[0].decision, amount: item.edirbenefitapprovalByBenefitCaseId[0].approvedAmount?.toString() ?? null, currency: item.edirbenefitapprovalByBenefitCaseId[0].currency?.trim() ?? "ETB", note: (item.edirbenefitapprovalByBenefitCaseId[0].approvedValueJson as { note?: string } | null)?.note ?? null } : null, fulfillments: item.edirbenefitfulfillmentByBenefitCaseId.map((fulfillment) => ({ type: fulfillment.fulfillmentType, paymentMethod: fulfillment.paymentMethod, amount: fulfillment.fulfilledAmount?.toString() ?? null, currency: fulfillment.currency?.trim() ?? "ETB", date: fulfillment.fulfilledAt?.toISOString() ?? null, status: fulfillment.status, reference: fulfillment.reference, evidence: fulfillment.evidenceFileRef ? { fileId: fulfillment.evidenceFileRef.fileId, filename: fulfillment.evidenceFileRef.filename, mediaType: fulfillment.evidenceFileRef.mediaType } : null })) })),
      };
    });
  }

  async readEdirActivityAssignableMembers(authUserId: string, tenantId: string, assignmentId: string, query: string, page: number) {
    if (!SharedValidation.UuidSchema.safeParse(assignmentId).success) throw new BadRequestException();
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || query.length > 100) throw new BadRequestException();
    return withTenantTransaction(tenantId, async (tx) => {
      const coordinator = await tx.edirEventAssistanceAssignment.findFirst({
        where: { tenantId, assignmentId, assignmentRole: "COORDINATOR", status: "ASSIGNED", membershipRef: { is: { ...householdHeadOf(context.userId!) } } },
        include: { eventRef: { select: { subjectMembershipId: true, status: true } } },
      });
      if (!coordinator) throw new ForbiddenException("Only the assigned activity coordinator can add members.");
      if (coordinator.eventRef.status === "CANCELLED") throw new ConflictException("This event has been cancelled.");
      const assigned = await tx.edirEventAssistanceAssignment.findMany({ where: { tenantId, deathEventId: coordinator.deathEventId, activityType: coordinator.activityType }, select: { edirMembershipId: true } });
      const assignedIds = new Set(assigned.map((item) => item.edirMembershipId));
      const excludedIds = [...new Set([coordinator.edirMembershipId, coordinator.eventRef.subjectMembershipId].filter((id): id is string => !!id))];
      const textFilter = query.trim() ? { userRef: { is: { OR: [
        { givenName: { contains: query.trim(), mode: "insensitive" as const } },
        { fatherName: { contains: query.trim(), mode: "insensitive" as const } },
        { grandfatherName: { contains: query.trim(), mode: "insensitive" as const } },
      ] } } } : {};
      const where = { tenantId, edirWorkspaceId: coordinator.edirWorkspaceId, currentStatus: "ACTIVE", edirMembershipId: { notIn: excludedIds }, ...textFilter };
      const [total, members] = await Promise.all([
        tx.edirMembership.count({ where }),
        tx.edirMembership.findMany({ where, orderBy: [{ memberNumber: "asc" }], skip: (page - 1) * 5, take: 5, include: { userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }),
      ]);
      return { members: members.map((member) => ({ membershipId: member.edirMembershipId, memberNumber: member.memberNumber, memberName: [member.userRef.givenName, member.userRef.fatherName, member.userRef.grandfatherName].filter(Boolean).join(" "), assignmentStatus: assignedIds.has(member.edirMembershipId) ? "ASSIGNED" : "AVAILABLE" })), total };
    });
  }

  async assignEdirActivityMembers(authUserId: string, tenantId: string, assignmentId: string, input: unknown) {
    if (!SharedValidation.UuidSchema.safeParse(assignmentId).success) throw new BadRequestException();
    const body = input as { membershipIds?: unknown };
    if (!Array.isArray(body?.membershipIds) || body.membershipIds.length < 1 || body.membershipIds.length > 20000 || body.membershipIds.some((id) => typeof id !== "string" || !SharedValidation.UuidSchema.safeParse(id).success) || new Set(body.membershipIds).size !== body.membershipIds.length) throw new BadRequestException("Select one or more members to assign under your activity.");
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) => {
      const coordinator = await tx.edirEventAssistanceAssignment.findFirst({
        where: { tenantId, assignmentId, assignmentRole: "COORDINATOR", status: "ASSIGNED", membershipRef: { is: { ...householdHeadOf(context.userId!) } } },
        include: { eventRef: { select: { subjectMembershipId: true, subjectNameSnapshot: true, status: true } } },
      });
      if (!coordinator) throw new ForbiddenException("Only the assigned activity coordinator can add members.");
      await tx.$queryRaw`SELECT death_event_id FROM edir.death_event WHERE tenant_id=${tenantId}::uuid AND death_event_id=${coordinator.deathEventId}::uuid FOR UPDATE`;
      const event = await tx.edirDeathEvent.findFirst({ where: { tenantId, deathEventId: coordinator.deathEventId }, select: { status: true } });
      if (!event || event.status === "CANCELLED") throw new ConflictException("This event has been cancelled.");
      await assertEdirSubscriptionCurrent(tx, tenantId, coordinator.edirWorkspaceId);
      await assertEdirFeature(tx, tenantId, coordinator.edirWorkspaceId, "deathPayoutTracking");
      const membershipIds = body.membershipIds as string[];
      if (coordinator.eventRef.subjectMembershipId && membershipIds.includes(coordinator.eventRef.subjectMembershipId)) throw new BadRequestException("The affected household cannot be assigned to support itself.");
      const members = await tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: coordinator.edirWorkspaceId, currentStatus: "ACTIVE", edirMembershipId: { in: membershipIds } }, select: { edirMembershipId: true } });
      if (members.length !== membershipIds.length) throw new NotFoundException("One or more selected EDIR members are unavailable or inactive.");
      const existing = await tx.edirEventAssistanceAssignment.findFirst({ where: { tenantId, deathEventId: coordinator.deathEventId, activityType: coordinator.activityType, edirMembershipId: { in: membershipIds } }, select: { assignmentId: true } });
      if (existing) throw new ConflictException("One or more members already have this activity assigned.");
      const now = new Date();
      const created = await tx.edirEventAssistanceAssignment.createMany({ data: membershipIds.map((edirMembershipId) => ({ tenantId, edirWorkspaceId: coordinator.edirWorkspaceId, deathEventId: coordinator.deathEventId, edirMembershipId, assignmentRole: "MEMBER", coordinatorMembershipId: coordinator.edirMembershipId, activityType: coordinator.activityType, scheduledDate: coordinator.scheduledDate, note: coordinator.note, status: "ASSIGNED", assignedByUserId: context.userId, createdAt: now })) });
      const performedByRole = await edirActorRoleLabel(tx, tenantId, context.userId!, coordinator.edirWorkspaceId);
      await tx.auditAuditEvent.create({ data: { tenantId, actorUserId: context.userId, effectiveActorUserId: context.userId, domain: "EDIR", resourceType: "EDIR_EVENT_ASSISTANCE", resourceId: assignmentId, action: "EDIR_EVENT_ASSISTANCE_MEMBERS_ASSIGNED", contextJson: { count: created.count, ...(performedByRole ? { performedByRole } : {}) } } });
      const assignedUsers = await tx.edirMembership.findMany({ where: { tenantId, edirMembershipId: { in: membershipIds } }, select: { userId: true, currentHeadUserId: true } });
      await createInAppNotifications(tx, {
        tenantId, workspaceId: coordinator.edirWorkspaceId, eventType: "EDIR_ACTIVITY_ASSIGNED",
        userIds: assignedUsers.map(householdAccountId).filter((userId) => userId !== context.userId),
        payload: { eventId: coordinator.deathEventId, activityType: coordinator.activityType, scheduledDate: coordinator.scheduledDate?.toISOString() ?? null, affectedPersonName: coordinator.eventRef.subjectNameSnapshot ?? "", role: "MEMBER", note: coordinator.note ?? null },
        now,
      });
      return { assignmentId, assignedCount: created.count };
    });
  }
  async submitEdirDeathEvent(authUserId: string, tenantId: string, input: unknown) {
    const body = input as { membershipId?: unknown; subjectUserId?: unknown; dateOfDeath?: unknown; description?: unknown };
    if (typeof body?.membershipId !== "string" || typeof body.subjectUserId !== "string" || typeof body.dateOfDeath !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.dateOfDeath)) throw new BadRequestException("Choose the EDIR, person affected, and date of death.");
    if (body.description !== undefined && (typeof body.description !== "string" || body.description.trim().length > 2000)) throw new BadRequestException("Keep the event description within 2,000 characters.");
    const dateOfDeath = new Date(`${body.dateOfDeath}T00:00:00.000Z`);
    if (Number.isNaN(dateOfDeath.getTime()) || dateOfDeath.toISOString().slice(0, 10) > addisCalendarDate()) throw new BadRequestException("Date of death must be today or earlier.");
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) => {
      const member = await tx.edirMembership.findFirst({ where: { tenantId, edirMembershipId: body.membershipId as string, ...householdHeadOf(context.userId!), currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } }, select: { edirMembershipId: true, edirWorkspaceId: true, userId: true, currentHeadUserId: true } });
      if (!member) throw new ForbiddenException("This EDIR membership is unavailable.");
      await assertEdirSubscriptionCurrent(tx, tenantId, member.edirWorkspaceId);
      await assertEdirFeature(tx, tenantId, member.edirWorkspaceId, "deathPayoutTracking");
      const subjectUserId = body.subjectUserId as string;
      const isHead = member.userId === subjectUserId || member.currentHeadUserId === subjectUserId;
      const today = addisDayStart();
      const relationship = isHead ? null : await tx.edirRelationship.findFirst({ where: { tenantId, edirWorkspaceId: member.edirWorkspaceId, edirMembershipId: member.edirMembershipId, relatedUserId: subjectUserId, status: "ACTIVE", effectiveFrom: { lte: today }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: today } }] } });
      if (!isHead && !relationship) throw new BadRequestException("Select the current household head or an active family member in this EDIR.");
      const reportedEvent = await tx.edirDeathEvent.findFirst({ where: { tenantId, edirWorkspaceId: member.edirWorkspaceId, subjectMembershipId: member.edirMembershipId, subjectUserId, status: { not: "REJECTED" } }, select: { deathEventId: true } });
      if (reportedEvent) throw new ConflictException("An event for this person has already been reported in this household.");
      const snapshotAccounts = await tx.platformUserAccount.findMany({
        where: { userId: { in: [...new Set([subjectUserId, member.currentHeadUserId ?? member.userId])] } },
        select: { userId: true, givenName: true, fatherName: true, grandfatherName: true },
      });
      const name = (account: (typeof snapshotAccounts)[number] | undefined) => account ? [account.givenName, account.fatherName, account.grandfatherName].filter(Boolean).join(" ") : "EDIR member";
      const subjectAccount = snapshotAccounts.find((account) => account.userId === subjectUserId);
      const householdAccount = snapshotAccounts.find((account) => account.userId === (member.currentHeadUserId ?? member.userId));
      const now = new Date();
      const version = await tx.edirRuleVersion.findFirst({ where: { tenantId, edirWorkspaceId: member.edirWorkspaceId, status: "ACTIVE", effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }, orderBy: { versionNo: "desc" } });
      if (!version) throw new ConflictException("The EDIR administrator must activate the EDIR rules before a support request can be opened.");
      const event = await tx.edirDeathEvent.create({ data: { tenantId, edirWorkspaceId: member.edirWorkspaceId, subjectMembershipId: member.edirMembershipId, subjectUserId, subjectNameSnapshot: name(subjectAccount), householdNameSnapshot: name(householdAccount), dateOfDeath, description: typeof body.description === "string" ? body.description.trim() || null : null, reportedByUserId: context.userId, status: "PENDING_REVIEW" } });
      const benefitCase = await tx.edirBenefitCase.create({ data: { tenantId, edirWorkspaceId: member.edirWorkspaceId, deathEventId: event.deathEventId, edirMembershipId: member.edirMembershipId, eligibleRelationshipId: relationship?.edirRelationshipId ?? null, edirRuleVersionId: version.edirRuleVersionId, benefitType: "DEATH_SUPPORT", eligibilityStatus: "PENDING_REVIEW", status: "OPEN" } });
      const performedByRole = await edirActorRoleLabel(tx, tenantId, context.userId!, member.edirWorkspaceId);
      const actorRoleDetails = { workspaceId: member.edirWorkspaceId, ...(performedByRole ? { performedByRole } : {}) };
      await tx.auditAuditEvent.create({ data: { tenantId, actorUserId: context.userId, effectiveActorUserId: context.userId, domain: "EDIR", resourceType: "EDIR_DEATH_EVENT", resourceId: event.deathEventId, action: "EDIR_DEATH_EVENT_REPORTED", contextJson: enrichAuditContext({ source: "MEMBER_PORTAL", ...actorRoleDetails }) } });
      await tx.auditAuditEvent.create({ data: { tenantId, actorUserId: context.userId, effectiveActorUserId: context.userId, domain: "EDIR", resourceType: "EDIR_BENEFIT_CASE", resourceId: benefitCase.benefitCaseId, action: "EDIR_BENEFIT_CASE_OPENED", contextJson: enrichAuditContext({ source: "MEMBER_PORTAL", ...actorRoleDetails }) } });
      await createInAppNotifications(tx, {
        tenantId, workspaceId: member.edirWorkspaceId, eventType: "EDIR_DEATH_REPORTED_BY_MEMBER",
        userIds: await edirOfficerUserIds(tx, tenantId, member.edirWorkspaceId, context.userId),
        payload: { eventId: event.deathEventId, affectedPersonName: name(subjectAccount), householdName: name(householdAccount), dateOfDeath: body.dateOfDeath as string },
        now,
      });
      return { eventId: event.deathEventId, caseId: benefitCase.benefitCaseId, status: benefitCase.status, memberName: name(householdAccount), subjectName: name(subjectAccount) };
    });
  }

  async removeOrCancelEdirDeathReport(authUserId: string, tenantId: string, eventId: string, input: unknown) {
    const context = await this.authorizeMember(authUserId, tenantId, "EDIR");
    return withTenantTransaction(tenantId, async (tx) =>
      removeOrCancelDeathReport(
        tx,
        tenantId,
        context.userId!,
        eventId,
        input,
        new Date(),
        { expectedReporterUserId: context.userId! },
      ),
    );
  }
}
