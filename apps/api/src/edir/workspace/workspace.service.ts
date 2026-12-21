import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { addisCalendarDate, addisInstantDayStart } from "../../bootstrap/time.js";
import { EdirValidation, SharedValidation } from "@biquedir/validation";
import { Prisma, withTenantTransaction } from "@biquedir/database";
import type { EdirContracts } from "@biquedir/contracts";
import {
  edirOperation,
  ownedWorkspace,
  audit,
  isEdirOfficer,
} from "./edir-operation.js";
import {
  effectiveRules,
  registrationRules,
  utcDayStart,
} from "../rules/registration-rules.js";
import { Authorization, Permissions, TenantContext, authorizedProductWorkspaces } from "@biquedir/auth";
import { AuthenticationRequiredError, resolveAuthenticatedTenantRequest } from "../../platform/identity-access/authenticated-request.js";
import { hasWorkspaceCapacity } from "./workspace-capacity.js";
import { generateOrganizationCode } from "../../platform/workspace-management/workspace-code.js";
import { paymentCounts } from "../../finance/payment-recording.js";
import { daysUntil, subscriptionPeriodEnd } from "../../platform/subscription-plans/subscription-period.js";
import { assertEdirFeature, edirAuditRetentionDays, edirSubscriptionPeriod, SUBSCRIPTION_GRACE_DAYS } from "../../platform/subscription-plans/entitlements.js";
import { ethiopianMonthKeyOf, ethiopianYearStart } from "./ethiopian-year.js";
import { auditActorName } from "../../platform/audit/actor-name.js";
import { isPlatformReviewOfRequest, withoutDuplicateApprovals } from "../../platform/audit/subscription-audit.js";
import { SUPPORT_ROLE_LABEL, supportWindows } from "../../platform/support-access/support-access.js";
export class EdirWorkspaceService {
  dashboard(headers: Headers, tenant: string, workspaceId: string) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_WORKSPACE_READ",
      workspaceId,
      async (tx, _actor, tenantId, now) => {
        await ownedWorkspace(tx, tenantId, workspaceId);
        const [
          activeMembers,
          inactiveMembers,
          familyMembers,
          paymentReviewItems,
          pendingFamilyRequestRows,
          openBenefitCaseRows,
          unpaidObligationRows,
          meetings,
          recentMembers,
          financialRows,
          activeSubscription,
          collectionRows,
        ] = await Promise.all([
          tx.edirMembership.count({ where: { tenantId, edirWorkspaceId: workspaceId, currentStatus: "ACTIVE" } }),
          tx.edirMembership.count({ where: { tenantId, edirWorkspaceId: workspaceId, currentStatus: { not: "ACTIVE" } } }),
          tx.edirRelationship.count({ where: { tenantId, edirWorkspaceId: workspaceId, status: "ACTIVE" } }),
          tx.edirContributionPaymentRequest.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, status: "PENDING" }, orderBy: [{ submittedAt: "asc" }, { requestId: "asc" }], include: { membership: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, obligation: { select: { obligationType: true } } } }),
          tx.edirFamilyRelationshipRequest.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, status: "PENDING" }, orderBy: [{ submittedAt: "asc" }, { requestId: "asc" }], select: { requestId: true, edirMembershipId: true, relatedPersonName: true, relationshipType: true, submittedAt: true } }),
          tx.edirBenefitCase.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, status: "OPEN" }, orderBy: [{ openedAt: "asc" }, { benefitCaseId: "asc" }], include: { edirMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, deathEventRef: { include: { subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } } }),
          tx.edirContributionObligation.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, status: "OPEN", obligationType: { not: "REGULAR_CONTRIBUTION" } }, orderBy: [{ dueDate: "asc" }, { edirObligationId: "asc" }], include: { edirMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, obligationIdentityRef: { include: { financepaymentallocationByObligationIdentityId: { include: { paymentRef: { select: { status: true } } } } } } } }),
          tx.edirMeeting.findMany({
            where: { tenantId, edirWorkspaceId: workspaceId, status: "SCHEDULED", scheduledAt: { gte: now } },
            orderBy: { scheduledAt: "asc" },
            take: 5,
            select: { edirMeetingId: true, title: true, meetingType: true, scheduledAt: true },
          }),
          tx.edirMembership.findMany({
            where: { tenantId, edirWorkspaceId: workspaceId },
            orderBy: [{ createdAt: "desc" }, { edirMembershipId: "desc" }],
            take: 5,
            select: {
              edirMembershipId: true,
              memberNumber: true,
              memberRole: true,
              createdAt: true,
              userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } },
            },
          }),
          tx.$queryRaw<Array<{ month: string; income: Prisma.Decimal; expenses: Prisma.Decimal; year_income: Prisma.Decimal; year_expenses: Prisma.Decimal }>>`
            WITH records AS (
              SELECT direction, amount, occurred_at
              FROM edir.financial_entry
              WHERE tenant_id = ${tenantId}::uuid AND edir_workspace_id = ${workspaceId}::uuid
              UNION ALL
              SELECT 'INCOME'::text, allocation.allocated_amount, payment.paid_at
              FROM finance.payment_allocation allocation
              JOIN finance.payment payment ON payment.payment_id = allocation.payment_id
              JOIN finance.obligation_identity identity ON identity.obligation_identity_id = allocation.obligation_identity_id
              JOIN edir.contribution_obligation obligation ON obligation.obligation_identity_id = identity.obligation_identity_id
              WHERE obligation.tenant_id = ${tenantId}::uuid
                AND obligation.edir_workspace_id = ${workspaceId}::uuid
                AND payment.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
              UNION ALL
              SELECT 'EXPENSE'::text, fulfillment.fulfilled_amount, COALESCE(fulfillment.fulfilled_at, fulfillment.created_at)
              FROM edir.benefit_fulfillment fulfillment
              JOIN edir.benefit_case benefit_case ON benefit_case.benefit_case_id = fulfillment.benefit_case_id
              WHERE benefit_case.tenant_id = ${tenantId}::uuid
                AND benefit_case.edir_workspace_id = ${workspaceId}::uuid
                AND fulfillment.fulfillment_type = 'CASH'
                AND fulfillment.status = 'COMPLETED'
                AND fulfillment.fulfilled_amount IS NOT NULL
            ), month_totals AS (
              SELECT date_trunc('month', occurred_at AT TIME ZONE 'Africa/Addis_Ababa') AS month_start,
                COALESCE(SUM(amount) FILTER (WHERE direction = 'INCOME'), 0) AS income,
                COALESCE(SUM(amount) FILTER (WHERE direction = 'EXPENSE'), 0) AS expenses
              FROM records
              WHERE occurred_at >= date_trunc('year', ${now}::timestamptz AT TIME ZONE 'Africa/Addis_Ababa') AT TIME ZONE 'Africa/Addis_Ababa'
              GROUP BY 1
            ), year_totals AS (
              SELECT COALESCE(SUM(amount) FILTER (WHERE direction = 'INCOME'), 0) AS income,
                COALESCE(SUM(amount) FILTER (WHERE direction = 'EXPENSE'), 0) AS expenses
              FROM records
              WHERE occurred_at >= date_trunc('year', ${now}::timestamptz AT TIME ZONE 'Africa/Addis_Ababa') AT TIME ZONE 'Africa/Addis_Ababa'
            ), months AS (
              SELECT generate_series(
                date_trunc('year', ${now}::timestamptz AT TIME ZONE 'Africa/Addis_Ababa'),
                date_trunc('month', ${now}::timestamptz AT TIME ZONE 'Africa/Addis_Ababa'),
                INTERVAL '1 month'
              ) AS month_start
            )
            SELECT to_char(months.month_start, 'YYYY-MM') AS month,
              COALESCE(month_totals.income, 0) AS income,
              COALESCE(month_totals.expenses, 0) AS expenses,
              year_totals.income AS year_income,
              year_totals.expenses AS year_expenses
            FROM months
            LEFT JOIN month_totals ON month_totals.month_start = months.month_start
            CROSS JOIN year_totals
            ORDER BY months.month_start DESC
          `,
          tx.platformSubscription.findFirst({
            where: { tenantId, edirWorkspaceId: workspaceId, productCode: "EDIR", status: "ACTIVE" },
            orderBy: { startedAt: "desc" },
            select: { startedAt: true, billingInterval: true },
          }),
          tx.$queryRaw<Array<{ contribution_expected: Prisma.Decimal; contribution_collected: Prisma.Decimal; penalty_charged: Prisma.Decimal; penalty_paid: Prisma.Decimal }>>`
            WITH obligations AS (
              SELECT obligation.obligation_type, obligation.amount,
                COALESCE((
                  SELECT SUM(allocation.allocated_amount)
                  FROM finance.payment_allocation allocation
                  JOIN finance.payment payment ON payment.payment_id = allocation.payment_id
                  WHERE allocation.obligation_identity_id = obligation.obligation_identity_id
                    AND payment.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
                ), 0) AS paid
              FROM edir.contribution_obligation obligation
              WHERE obligation.tenant_id = ${tenantId}::uuid
                AND obligation.edir_workspace_id = ${workspaceId}::uuid
                AND obligation.status NOT IN ('CANCELLED', 'VOID')
                AND obligation.due_date >= date_trunc('year', ${now}::timestamptz AT TIME ZONE 'Africa/Addis_Ababa')::date
                AND obligation.due_date <= (${now}::timestamptz AT TIME ZONE 'Africa/Addis_Ababa')::date
            )
            SELECT
              COALESCE(SUM(amount) FILTER (WHERE obligation_type = 'REGULAR_CONTRIBUTION'), 0) AS contribution_expected,
              COALESCE(SUM(LEAST(paid, amount)) FILTER (WHERE obligation_type = 'REGULAR_CONTRIBUTION'), 0) AS contribution_collected,
              COALESCE(SUM(amount) FILTER (WHERE obligation_type <> 'REGULAR_CONTRIBUTION'), 0) AS penalty_charged,
              COALESCE(SUM(LEAST(paid, amount)) FILTER (WHERE obligation_type <> 'REGULAR_CONTRIBUTION'), 0) AS penalty_paid
            FROM obligations
          `,
        ]);
        const collection = collectionRows[0];
        // Ethiopian-calendar view of the same figures: the year runs from Meskerem 1 and
        // months are Ethiopian months. Totals are taken per Addis Ababa day and grouped here.
        const ethiopian = ethiopianYearStart(now);
        const [ethiopianDays, ethiopianCollectionRows] = await Promise.all([
          tx.$queryRaw<Array<{ day: string; income: Prisma.Decimal; expenses: Prisma.Decimal }>>`
            WITH records AS (
              SELECT direction, amount, occurred_at
              FROM edir.financial_entry
              WHERE tenant_id = ${tenantId}::uuid AND edir_workspace_id = ${workspaceId}::uuid
              UNION ALL
              SELECT 'INCOME'::text, allocation.allocated_amount, payment.paid_at
              FROM finance.payment_allocation allocation
              JOIN finance.payment payment ON payment.payment_id = allocation.payment_id
              JOIN finance.obligation_identity identity ON identity.obligation_identity_id = allocation.obligation_identity_id
              JOIN edir.contribution_obligation obligation ON obligation.obligation_identity_id = identity.obligation_identity_id
              WHERE obligation.tenant_id = ${tenantId}::uuid
                AND obligation.edir_workspace_id = ${workspaceId}::uuid
                AND payment.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
              UNION ALL
              SELECT 'EXPENSE'::text, fulfillment.fulfilled_amount, COALESCE(fulfillment.fulfilled_at, fulfillment.created_at)
              FROM edir.benefit_fulfillment fulfillment
              JOIN edir.benefit_case benefit_case ON benefit_case.benefit_case_id = fulfillment.benefit_case_id
              WHERE benefit_case.tenant_id = ${tenantId}::uuid
                AND benefit_case.edir_workspace_id = ${workspaceId}::uuid
                AND fulfillment.fulfillment_type = 'CASH'
                AND fulfillment.status = 'COMPLETED'
                AND fulfillment.fulfilled_amount IS NOT NULL
            )
            SELECT to_char((occurred_at AT TIME ZONE 'Africa/Addis_Ababa')::date, 'YYYY-MM-DD') AS day,
              COALESCE(SUM(amount) FILTER (WHERE direction = 'INCOME'), 0) AS income,
              COALESCE(SUM(amount) FILTER (WHERE direction = 'EXPENSE'), 0) AS expenses
            FROM records
            WHERE (occurred_at AT TIME ZONE 'Africa/Addis_Ababa')::date >= ${ethiopian.startDate}::date
            GROUP BY 1
          `,
          tx.$queryRaw<Array<{ contribution_expected: Prisma.Decimal; contribution_collected: Prisma.Decimal; penalty_charged: Prisma.Decimal; penalty_paid: Prisma.Decimal }>>`
            WITH obligations AS (
              SELECT obligation.obligation_type, obligation.amount,
                COALESCE((
                  SELECT SUM(allocation.allocated_amount)
                  FROM finance.payment_allocation allocation
                  JOIN finance.payment payment ON payment.payment_id = allocation.payment_id
                  WHERE allocation.obligation_identity_id = obligation.obligation_identity_id
                    AND payment.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
                ), 0) AS paid
              FROM edir.contribution_obligation obligation
              WHERE obligation.tenant_id = ${tenantId}::uuid
                AND obligation.edir_workspace_id = ${workspaceId}::uuid
                AND obligation.status NOT IN ('CANCELLED', 'VOID')
                AND obligation.due_date >= ${ethiopian.startDate}::date
                AND obligation.due_date <= ${ethiopian.today}::date
            )
            SELECT
              COALESCE(SUM(amount) FILTER (WHERE obligation_type = 'REGULAR_CONTRIBUTION'), 0) AS contribution_expected,
              COALESCE(SUM(LEAST(paid, amount)) FILTER (WHERE obligation_type = 'REGULAR_CONTRIBUTION'), 0) AS contribution_collected,
              COALESCE(SUM(amount) FILTER (WHERE obligation_type <> 'REGULAR_CONTRIBUTION'), 0) AS penalty_charged,
              COALESCE(SUM(LEAST(paid, amount)) FILTER (WHERE obligation_type <> 'REGULAR_CONTRIBUTION'), 0) AS penalty_paid
            FROM obligations
          `,
        ]);
        const ethiopianMonths = new Map<string, { income: Prisma.Decimal; expenses: Prisma.Decimal }>();
        const currentMonth = ethiopianMonthKeyOf(ethiopian.today);
        for (let month = 1; month <= Number(currentMonth.slice(5)); month++) {
          ethiopianMonths.set(`${ethiopian.ethiopianYear}-${String(month).padStart(2, "0")}`, { income: new Prisma.Decimal(0), expenses: new Prisma.Decimal(0) });
        }
        let ethiopianYearIncome = new Prisma.Decimal(0);
        let ethiopianYearExpenses = new Prisma.Decimal(0);
        for (const row of ethiopianDays) {
          const bucket = ethiopianMonths.get(ethiopianMonthKeyOf(row.day));
          ethiopianYearIncome = ethiopianYearIncome.plus(row.income);
          ethiopianYearExpenses = ethiopianYearExpenses.plus(row.expenses);
          if (bucket) { bucket.income = bucket.income.plus(row.income); bucket.expenses = bucket.expenses.plus(row.expenses); }
        }
        const ethiopianCollection = ethiopianCollectionRows[0];
        const subscriptionEnd = activeSubscription ? subscriptionPeriodEnd(activeSubscription.startedAt, activeSubscription.billingInterval) : null;
        const familyMemberIds = [...new Set(pendingFamilyRequestRows.map((request) => request.edirMembershipId))];
        const familyMemberRows = familyMemberIds.length ? await tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, edirMembershipId: { in: familyMemberIds } }, select: { edirMembershipId: true, memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }) : [];
        const familyMembersById = new Map(familyMemberRows.map((member) => [member.edirMembershipId, member]));
        const unpaidItems = unpaidObligationRows.map((item) => {
          const allocated = item.obligationIdentityRef.financepaymentallocationByObligationIdentityId.filter((allocation) => paymentCounts(allocation.paymentRef.status)).reduce((total, allocation) => total.plus(allocation.allocatedAmount), new Prisma.Decimal(0));
          return { item, outstanding: Prisma.Decimal.max(new Prisma.Decimal(0), new Prisma.Decimal(item.amount).minus(allocated)) };
        }).filter(({ outstanding }) => outstanding.gt(0));
        return {
          activeMembers,
          inactiveMembers,
          familyMembers,
          openObligations: unpaidItems.length,
          outstandingAmount: unpaidItems.reduce((total, current) => total.plus(current.outstanding), new Prisma.Decimal(0)).toFixed(2),
          pendingPaymentReviews: paymentReviewItems.length,
          pendingFamilyRequests: pendingFamilyRequestRows.length,
          openBenefitCases: openBenefitCaseRows.length,
          paymentReviewItems: paymentReviewItems.map((request) => ({ requestId: request.requestId, memberNumber: request.membership.memberNumber, memberName: [request.membership.userRef.givenName, request.membership.userRef.fatherName, request.membership.userRef.grandfatherName].filter(Boolean).join(" "), type: request.obligation.obligationType, amount: request.amount.toString(), submittedAt: request.submittedAt.toISOString() })),
          familyRequestItems: pendingFamilyRequestRows.map((request) => { const member = familyMembersById.get(request.edirMembershipId); return { requestId: request.requestId, membershipId: request.edirMembershipId, memberNumber: member?.memberNumber ?? "", memberName: member ? [member.userRef.givenName, member.userRef.fatherName, member.userRef.grandfatherName].filter(Boolean).join(" ") : "EDIR member", relatedPersonName: request.relatedPersonName, relationshipType: request.relationshipType, submittedAt: request.submittedAt.toISOString() }; }),
          benefitCaseItems: openBenefitCaseRows.map((item) => ({ caseId: item.benefitCaseId, eventId: item.deathEventId, membershipId: item.edirMembershipId, memberNumber: item.edirMembershipRef.memberNumber, memberName: [item.edirMembershipRef.userRef.givenName, item.edirMembershipRef.userRef.fatherName, item.edirMembershipRef.userRef.grandfatherName].filter(Boolean).join(" "), subjectName: item.deathEventRef?.subjectUserRef ? [item.deathEventRef.subjectUserRef.givenName, item.deathEventRef.subjectUserRef.fatherName, item.deathEventRef.subjectUserRef.grandfatherName].filter(Boolean).join(" ") : "-", benefitType: item.benefitType, openedAt: item.openedAt.toISOString() })),
          unpaidObligationItems: unpaidItems.map(({ item, outstanding }) => ({ obligationId: item.edirObligationId, memberNumber: item.edirMembershipRef.memberNumber, memberName: [item.edirMembershipRef.userRef.givenName, item.edirMembershipRef.userRef.fatherName, item.edirMembershipRef.userRef.grandfatherName].filter(Boolean).join(" "), type: item.obligationType, amount: outstanding.toFixed(2), dueDate: item.dueDate.toISOString() })),
          upcomingMeetings: meetings.flatMap((meeting) => meeting.scheduledAt ? [{
            meetingId: meeting.edirMeetingId,
            title: meeting.title,
            meetingType: meeting.meetingType,
            scheduledAt: meeting.scheduledAt.toISOString(),
          }] : []),
          recentMembers: recentMembers.map((membership) => ({
            membershipId: membership.edirMembershipId,
            memberNumber: membership.memberNumber,
            name: [membership.userRef.givenName, membership.userRef.fatherName, membership.userRef.grandfatherName].filter(Boolean).join(" "),
            role: membership.memberRole as EdirContracts.Membership["role"],
            joinedAt: membership.createdAt.toISOString(),
          })),
          monthlyFinancialTotals: financialRows.map((row) => ({
            month: row.month,
            income: row.income.toFixed(2),
            expenses: row.expenses.toFixed(2),
          })),
          yearIncomeTotal: financialRows[0]?.year_income.toFixed(2) ?? "0.00",
          yearExpenseTotal: financialRows[0]?.year_expenses.toFixed(2) ?? "0.00",
          ethiopianYear: {
            year: ethiopian.ethiopianYear,
            startDate: ethiopian.startDate,
            incomeTotal: ethiopianYearIncome.toFixed(2),
            expenseTotal: ethiopianYearExpenses.toFixed(2),
            months: [...ethiopianMonths].reverse().map(([month, totals]) => ({ month, income: totals.income.toFixed(2), expenses: totals.expenses.toFixed(2) })),
            collection: {
              contributionExpected: ethiopianCollection?.contribution_expected.toFixed(2) ?? "0.00",
              contributionCollected: ethiopianCollection?.contribution_collected.toFixed(2) ?? "0.00",
              penaltyCharged: ethiopianCollection?.penalty_charged.toFixed(2) ?? "0.00",
              penaltyPaid: ethiopianCollection?.penalty_paid.toFixed(2) ?? "0.00",
            },
          },
          collectionYearToDate: {
            contributionExpected: collection?.contribution_expected.toFixed(2) ?? "0.00",
            contributionCollected: collection?.contribution_collected.toFixed(2) ?? "0.00",
            penaltyCharged: collection?.penalty_charged.toFixed(2) ?? "0.00",
            penaltyPaid: collection?.penalty_paid.toFixed(2) ?? "0.00",
          },
          subscriptionExpiry: activeSubscription && subscriptionEnd ? {
            startedAt: activeSubscription.startedAt.toISOString(),
            expiresAt: subscriptionEnd.toISOString(),
            daysRemaining: daysUntil(subscriptionEnd, now),
            graceEndsAt: new Date(subscriptionEnd.getTime() + SUBSCRIPTION_GRACE_DAYS * 86_400_000).toISOString(),
            graceDaysRemaining: daysUntil(new Date(subscriptionEnd.getTime() + SUBSCRIPTION_GRACE_DAYS * 86_400_000), now),
          } : null,
        } satisfies EdirContracts.Dashboard;
      },
    );
  }

  auditEvents(headers: Headers, tenant: string, workspaceId: string) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_WORKSPACE_READ",
      workspaceId,
      async (tx, actor, tenantId, now, context) => {
        await assertEdirFeature(tx, tenantId, workspaceId, "basicAuditHistory");
        const retentionDays = await edirAuditRetentionDays(tx, tenantId, workspaceId);
        const retentionCutoff = retentionDays === null ? undefined : new Date(now.getTime() - retentionDays * 86_400_000);
        const roles = await tx.platformRoleAssignment.findMany({
          where: {
            userId: actor,
            tenantId,
            tenantAccessId: context.tenantAccessId,
            effectiveFrom: { lte: now },
            roleRef: { status: "ACTIVE" },
            AND: [
              { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
              { OR: [
                { resourceId: workspaceId, resourceType: "EDIR_WORKSPACE" },
                { resourceId: null },
              ] },
            ],
          },
          select: { roleRef: { select: { roleCode: true } } },
        });
        if (!roles.some(({ roleRef }) => roleRef.roleCode !== "EDIR_MEMBER")) {
          throw new ForbiddenException();
        }
        const subscriptionRequestIds = (await tx.platformSubscriptionPlanRequest.findMany({
          where: { tenantId, productCode: "EDIR", edirWorkspaceId: workspaceId },
          select: { requestId: true },
        })).map(({ requestId }) => requestId);
        const rawEvents = await tx.auditAuditEvent.findMany({
          where: {
            tenantId,
            OR: [
              { domain: "EDIR", contextJson: { path: ["workspaceId"], equals: workspaceId } },
              { domain: "PLATFORM", resourceType: "SUBSCRIPTION_ASSIGNMENT", contextJson: { path: ["scopeId"], equals: workspaceId } },
              { domain: "PLATFORM", resourceType: "EDIR_WORKSPACE", resourceId: workspaceId },
              // Organization settings belong to the whole organization, not one workspace.
              { domain: "EDIR", resourceType: "TENANT_SETTING" },
              { domain: "PLATFORM", resourceType: "TENANT_SETTING", contextJson: { path: ["product"], equals: "EDIR" } },
              ...(subscriptionRequestIds.length ? [{ resourceType: "SUBSCRIPTION_PLAN_REQUEST", resourceId: { in: subscriptionRequestIds } }] : []),
            ],
            ...(retentionCutoff ? { occurredAt: { gte: retentionCutoff } } : {}),
          },
          orderBy: [{ occurredAt: "desc" }, { auditEventId: "desc" }],
          take: 500,
          select: {
            auditEventId: true,
            actorUserId: true,
            action: true,
            resourceType: true,
            resourceId: true,
            occurredAt: true,
            contextJson: true,
            domain: true,
            actorUserRef: { select: { authUser: { select: { name: true } }, givenName: true, fatherName: true, grandfatherName: true } },
          },
        });
        const auditActorIds = [...new Set(rawEvents.map((event) => event.actorUserId).filter((id): id is string => !!id))];
        // Old audit rows did not store a role snapshot. Recover officer roles from
        // effective-dated role assignments; never use today's membership role for
        // historical entries because that would rewrite the audit trail.
        const historicalAssignments = auditActorIds.length && rawEvents.length ? await tx.platformRoleAssignment.findMany({
          where: {
            tenantId,
            userId: { in: auditActorIds },
            effectiveFrom: { lte: rawEvents[0]!.occurredAt },
            roleRef: { roleCode: { in: ["SECRETARY", "CHAIRPERSON", "COLLECTOR", "EDIR_MEMBER"] } },
          },
          select: { userId: true, effectiveFrom: true, effectiveTo: true, roleRef: { select: { roleCode: true } } },
        }) : [];
        const duringSupport = await supportWindows(tx, tenantId);
        const roleLabelForCode = (roleCode: string | undefined) => {
          if (!roleCode) return undefined;
          const normalized = roleCode.replace(/^EDIR_/, "");
          return normalized === "SECRETARY" ? "Secretary"
            : normalized === "CHAIRPERSON" ? "Chairperson"
            : normalized === "COLLECTOR" ? "Collector"
            : normalized === "MEMBER" ? "Member"
            : undefined;
        };
        const attendanceSaveCounts = new Map<string, number>();
        const attendanceEventIndex = new Map<string, number>();
        const groupedEvents: typeof rawEvents = [];
        for (const event of rawEvents) {
          if (event.action !== "EDIR_MEETING_ATTENDANCE_RECORDED" || event.resourceType !== "EDIR_MEETING" || !event.resourceId) {
            groupedEvents.push(event);
            continue;
          }
          const groupKey = `${event.resourceId}:${event.actorUserId}`;
          const existingIndex = attendanceEventIndex.get(groupKey);
          if (existingIndex === undefined) {
            attendanceEventIndex.set(groupKey, groupedEvents.length);
            attendanceSaveCounts.set(groupKey, 1);
            groupedEvents.push(event);
          } else {
            attendanceSaveCounts.set(groupKey, (attendanceSaveCounts.get(groupKey) ?? 1) + 1);
          }
        }
        const events = groupedEvents.map((event) => {
          if (event.action !== "EDIR_MEETING_ATTENDANCE_RECORDED" || !event.resourceId) return event;
          const groupKey = `${event.resourceId}:${event.actorUserId}`;
          const saveCount = attendanceSaveCounts.get(groupKey) ?? 1;
          if (saveCount === 1) return event;
          const existingContext = event.contextJson && typeof event.contextJson === "object" && !Array.isArray(event.contextJson)
            ? event.contextJson as Record<string, unknown>
            : {};
          return { ...event, contextJson: { ...existingContext, "Attendance saves": saveCount } };
        });
        const obligationEventIds = events.filter((event) => event.resourceType === "EDIR_OBLIGATION" && event.resourceId).map((event) => event.resourceId!);
        const eventObligations = obligationEventIds.length ? await tx.edirContributionObligation.findMany({
          where: { tenantId, edirWorkspaceId: workspaceId, edirObligationId: { in: obligationEventIds } },
          select: { edirObligationId: true, edirObligationBatchId: true },
        }) : [];
        const obligationBatchIds = [...new Set(eventObligations.map((row) => row.edirObligationBatchId).filter((id): id is string => !!id))];
        const batchObligations = obligationBatchIds.length ? await tx.edirContributionObligation.findMany({
          where: { tenantId, edirWorkspaceId: workspaceId, edirObligationBatchId: { in: obligationBatchIds } },
          select: { edirObligationBatchId: true, obligationType: true, reason: true, amount: true, currency: true, dueDate: true, edirMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } },
        }) : [];
        const obligationById = new Map(eventObligations.map((row) => [row.edirObligationId, row]));
        const batchObligationsById = new Map<string, typeof batchObligations>();
        for (const obligation of batchObligations) {
          if (!obligation.edirObligationBatchId) continue;
          const batch = batchObligationsById.get(obligation.edirObligationBatchId) ?? [];
          batch.push(obligation);
          batchObligationsById.set(obligation.edirObligationBatchId, batch);
        }
        const eventsForDisplay: typeof events = [];
        const displayedObligationBatches = new Set<string>();
        for (const event of withoutDuplicateApprovals(events)) {
          if (event.resourceType !== "EDIR_OBLIGATION" || !event.resourceId) {
            eventsForDisplay.push(event);
            continue;
          }
          const obligation = obligationById.get(event.resourceId);
          const batchId = obligation?.edirObligationBatchId;
          if (!obligation || !batchId) {
            eventsForDisplay.push(event);
            continue;
          }
          if (displayedObligationBatches.has(batchId)) continue;
          displayedObligationBatches.add(batchId);
          const batch = batchObligationsById.get(batchId) ?? [];
          const assignedMembers = batch.map((row) => ({ memberNumber: row.edirMembershipRef.memberNumber, memberName: [row.edirMembershipRef.userRef.givenName, row.edirMembershipRef.userRef.fatherName, row.edirMembershipRef.userRef.grandfatherName].filter(Boolean).join(" ") }));
          const first = batch[0];
          const obligationType = first?.obligationType ?? "OTHER";
          const readableType = obligationType.replaceAll("_", " ").toLocaleLowerCase();
          const originalContext = event.contextJson && typeof event.contextJson === "object" && !Array.isArray(event.contextJson) ? event.contextJson as Record<string, unknown> : {};
          eventsForDisplay.push({
            ...event,
            auditEventId: `obligation-batch-${batchId}`,
            resourceType: "EDIR_OBLIGATION_BATCH",
            resourceId: batchId,
            contextJson: {
              ...originalContext,
              title: `${readableType} obligation for ${assignedMembers.length} member${assignedMembers.length === 1 ? "" : "s"}`,
              assignedMembers,
              memberCount: assignedMembers.length,
              obligationType,
              reason: first?.reason ?? null,
              amount: first?.amount.toString() ?? null,
              currency: first?.currency ?? "ETB",
              dueDate: first?.dueDate.toISOString().slice(0, 10) ?? null,
            },
          });
        }
        const resourceIdsByType = new Map<string, string[]>();
        for (const event of eventsForDisplay) {
          if (!event.resourceType || !event.resourceId) continue;
          resourceIdsByType.set(event.resourceType, [...(resourceIdsByType.get(event.resourceType) ?? []), event.resourceId]);
        }
        const names = new Map<string, string>();
        const recordDetails = new Map<string, Record<string, unknown>>();
        const membershipIds = resourceIdsByType.get("EDIR_MEMBERSHIP") ?? [];
        const settingIds = resourceIdsByType.get("EDIR_CUSTOM_SETTING") ?? [];
        const meetingIds = resourceIdsByType.get("EDIR_MEETING") ?? [];
        const decisionIds = resourceIdsByType.get("EDIR_GOVERNANCE_DECISION") ?? [];
        const committeeIds = resourceIdsByType.get("EDIR_COMMITTEE") ?? [];
        const deathEventIds = resourceIdsByType.get("EDIR_DEATH_EVENT") ?? [];
        const officeHolderIds = resourceIdsByType.get("EDIR_OFFICE_HOLDER") ?? [];
        const benefitCaseIds = resourceIdsByType.get("EDIR_BENEFIT_CASE") ?? [];
        const scheduleIds = resourceIdsByType.get("EDIR_CONTRIBUTION_SCHEDULE") ?? [];
        const paymentRequestIds = resourceIdsByType.get("EDIR_PAYMENT_REQUEST") ?? [];
        const paymentIds = resourceIdsByType.get("FINANCE_PAYMENT") ?? [];
        const familyRelationshipIds = resourceIdsByType.get("EDIR_FAMILY_RELATIONSHIP") ?? [];
        const familyRequestIds = resourceIdsByType.get("EDIR_FAMILY_RELATIONSHIP_REQUEST") ?? [];
        const successionIds = resourceIdsByType.get("EDIR_HOUSEHOLD_HEAD_SUCCESSION") ?? [];
        const [members, settings, meetings, decisions, committees, deathEvents, officeHolders, benefitCases, schedules, paymentRequests, payments, familyRelationships, familyRequests, successions] = await Promise.all([
          membershipIds.length ? tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, edirMembershipId: { in: membershipIds } }, select: { edirMembershipId: true, memberNumber: true, currentStatus: true, memberRole: true, joinDate: true, userId: true, currentHeadUserId: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }) : [],
          settingIds.length ? tx.edirCustomSetting.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, settingId: { in: settingIds } }, select: { settingId: true, name: true, sequenceNo: true, description: true, value: true, revision: true } }) : [],
          meetingIds.length ? tx.edirMeeting.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, edirMeetingId: { in: meetingIds } }, select: { edirMeetingId: true, title: true, meetingType: true, scheduledAt: true, location: true, agenda: true, status: true, edirattendanceByEdirMeetingId: { select: { attendanceStatus: true, edirMembershipRef: { select: { memberNumber: true, memberRole: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } } } } }) : [],
          decisionIds.length ? tx.edirGovernanceDecision.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, governanceDecisionId: { in: decisionIds } }, select: { governanceDecisionId: true, decisionType: true, effectiveDate: true, edirMeetingRef: { select: { title: true } } } }) : [],
          committeeIds.length ? tx.edirCommittee.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, committeeId: { in: committeeIds } }, select: { committeeId: true, name: true, status: true, effectiveFrom: true, effectiveTo: true } }) : [],
          deathEventIds.length ? tx.edirDeathEvent.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, deathEventId: { in: deathEventIds } }, select: { deathEventId: true, dateOfDeath: true, description: true, status: true, subjectMembershipRef: { select: { memberNumber: true, userId: true, currentHeadUserId: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, subjectUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, eventAssistanceAssignments: { select: { activityType: true, scheduledDate: true, note: true, status: true, assignmentRole: true, membershipRef: { select: { memberNumber: true, userId: true, currentHeadUserId: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } } } } }) : [],
          officeHolderIds.length ? tx.edirOfficeHolderAssignment.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, officeHolderAssignmentId: { in: officeHolderIds } }, select: { officeHolderAssignmentId: true, officeCode: true, effectiveFrom: true, effectiveTo: true, committeeRef: { select: { name: true } }, edirMembershipRef: { select: { memberNumber: true, userId: true, currentHeadUserId: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }) : [],
          benefitCaseIds.length ? tx.edirBenefitCase.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, benefitCaseId: { in: benefitCaseIds } }, select: { benefitCaseId: true, benefitType: true, eligibilityStatus: true, status: true, openedAt: true, closedAt: true, edirMembershipRef: { select: { memberNumber: true, userId: true, currentHeadUserId: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } } }) : [],
          scheduleIds.length ? tx.edirContributionSchedule.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, scheduleId: { in: scheduleIds } }, select: { scheduleId: true, amount: true, interval: true, customIntervalDays: true, firstDueDate: true, collectionTime: true, effectiveFrom: true, effectiveTo: true, status: true } }) : [],
          paymentRequestIds.length ? tx.edirContributionPaymentRequest.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, requestId: { in: paymentRequestIds } }, select: { requestId: true, amount: true, currency: true, paymentMethod: true, paidAt: true, externalReference: true, memberNote: true, status: true, submittedAt: true, reviewNote: true, membership: { select: { memberNumber: true, userId: true, currentHeadUserId: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, obligation: { select: { obligationType: true, reason: true, dueDate: true, amount: true, currency: true } } } }) : [],
          paymentIds.length ? tx.financePayment.findMany({ where: { tenantId, paymentId: { in: paymentIds } }, select: { paymentId: true, amount: true, currency: true, paymentMethod: true, paidAt: true, externalReference: true, status: true, payerUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }) : [],
          familyRelationshipIds.length ? tx.edirRelationship.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, edirRelationshipId: { in: familyRelationshipIds } }, select: { edirRelationshipId: true, relationshipType: true, effectiveFrom: true, effectiveTo: true, status: true, edirMembershipRef: { select: { memberNumber: true, userId: true, currentHeadUserId: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } }, currentHeadUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }, relatedUserRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } }) : [],
          familyRequestIds.length ? tx.edirFamilyRelationshipRequest.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, requestId: { in: familyRequestIds } }, select: { requestId: true, relatedPersonName: true, relationshipType: true, effectiveFrom: true, status: true, submittedAt: true, reviewedAt: true, reviewNote: true } }) : [],
          successionIds.length ? tx.edirHouseholdHeadSuccession.findMany({ where: { tenantId, edirWorkspaceId: workspaceId, successionId: { in: successionIds } }, select: { successionId: true, previousHeadName: true, successorName: true, effectiveAt: true, membershipRef: { select: { memberNumber: true } } } }) : [],
        ]);
        const nameOf = (person: { givenName: string; fatherName: string | null; grandfatherName: string | null } | null) => [person?.givenName, person?.fatherName, person?.grandfatherName].filter(Boolean).join(" ");
        const dateOnly = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;
        type HouseholdPerson = { givenName: string; fatherName: string | null; grandfatherName: string | null } | null;
        // A household whose head was replaced by a successor shows both people:
        // the former (registered) head and the current head.
        const household = (ref: { userId: string; currentHeadUserId: string | null; userRef: HouseholdPerson; currentHeadUserRef: HouseholdPerson }) => {
          const former = nameOf(ref.userRef);
          const current = ref.currentHeadUserId && ref.currentHeadUserId !== ref.userId ? nameOf(ref.currentHeadUserRef) : "";
          return current
            ? { label: `${former} (former) / ${current} (current)`, details: { "Former household head": former, "Current household head": current } as Record<string, unknown> }
            : { label: former, details: {} as Record<string, unknown> };
        };
        const meetingInvitees = new Map<string, { memberNumber: string; memberName: string; role: string }[]>();
        for (const member of members) {
          const head = household(member);
          const memberName = head.label;
          names.set(member.edirMembershipId, `#${member.memberNumber} ${memberName}`.trim());
          recordDetails.set(member.edirMembershipId, { "Member name": memberName, ...head.details, "Index": member.memberNumber, "Role": member.memberRole, "Status": member.currentStatus, "Joining date": dateOnly(member.joinDate) });
        }
        for (const setting of settings) {
          names.set(setting.settingId, `${setting.sequenceNo}  -  ${setting.name}`);
          recordDetails.set(setting.settingId, { "Rule number": setting.sequenceNo, "Name": setting.name, "Description": setting.description, "Rule or setting details": setting.value, "Version": setting.revision });
        }
        for (const meeting of meetings) {
          names.set(meeting.edirMeetingId, meeting.title);
          const attendance = meeting.edirattendanceByEdirMeetingId;
          meetingInvitees.set(meeting.edirMeetingId, attendance.map((item) => ({ memberNumber: item.edirMembershipRef.memberNumber, memberName: [item.edirMembershipRef.userRef.givenName, item.edirMembershipRef.userRef.fatherName, item.edirMembershipRef.userRef.grandfatherName].filter(Boolean).join(" "), role: item.edirMembershipRef.memberRole })));
          recordDetails.set(meeting.edirMeetingId, { "Meeting type": meeting.meetingType, "Scheduled for": meeting.scheduledAt?.toISOString() ?? null, "Location": meeting.location, "Agenda": meeting.agenda, "Status": meeting.status, "Members recorded present": attendance.filter((item) => item.attendanceStatus === "PRESENT").length, "Members recorded absent": attendance.filter((item) => item.attendanceStatus === "ABSENT").length, "Members excused": attendance.filter((item) => item.attendanceStatus === "EXCUSED").length });
        }
        for (const decision of decisions) {
          names.set(decision.governanceDecisionId, `${decision.decisionType.replaceAll("_", " ")} decision`);
          recordDetails.set(decision.governanceDecisionId, { "Decision type": decision.decisionType, "Meeting": decision.edirMeetingRef?.title ?? null, "Effective date": dateOnly(decision.effectiveDate) });
        }
        for (const committee of committees) {
          names.set(committee.committeeId, committee.name);
          recordDetails.set(committee.committeeId, { "Committee name": committee.name, "Status": committee.status, "Term starts": dateOnly(committee.effectiveFrom), "Term ends": dateOnly(committee.effectiveTo) });
        }
        for (const event of deathEvents) {
          const person = event.subjectMembershipRef?.userRef ?? event.subjectUserRef;
          const personName = nameOf(person);
          names.set(event.deathEventId, personName ? `Event for ${personName}` : "Member event");
          const activities = event.eventAssistanceAssignments.map((assignment) => {
            const assignedName = nameOf(assignment.membershipRef.userRef);
            const scheduled = assignment.scheduledDate ? assignment.scheduledDate.toISOString() : "date not set";
            return `${assignment.activityType.toLocaleLowerCase()} for #${assignment.membershipRef.memberNumber} ${assignedName}  -  ${scheduled}  -  ${assignment.status.toLocaleLowerCase()}`;
          });
          recordDetails.set(event.deathEventId, { "Person affected": personName, "Member index": event.subjectMembershipRef?.memberNumber ?? null, "Date of death": dateOnly(event.dateOfDeath), "Description": event.description, "Status": event.status, "Assigned activities": activities.length ? activities.join("\n") : null });
        }
        for (const assignment of officeHolders) {
          const personName = nameOf(assignment.edirMembershipRef?.userRef ?? assignment.userRef);
          names.set(assignment.officeHolderAssignmentId, `${assignment.officeCode}${personName ? `  -  ${personName}` : ""}`);
          recordDetails.set(assignment.officeHolderAssignmentId, { "Office": assignment.officeCode, "Appointed member": personName, "Member index": assignment.edirMembershipRef?.memberNumber ?? null, "Committee": assignment.committeeRef?.name ?? null, "Effective from": dateOnly(assignment.effectiveFrom), "Effective to": dateOnly(assignment.effectiveTo) });
        }
        for (const benefitCase of benefitCases) {
          const head = household(benefitCase.edirMembershipRef);
          const memberName = head.label;
          names.set(benefitCase.benefitCaseId, `Support case for ${memberName}`);
          recordDetails.set(benefitCase.benefitCaseId, { "Member": memberName, ...head.details, "Member index": benefitCase.edirMembershipRef.memberNumber, "Benefit type": benefitCase.benefitType, "Eligibility": benefitCase.eligibilityStatus, "Status": benefitCase.status, "Opened at": benefitCase.openedAt.toISOString(), "Closed at": benefitCase.closedAt?.toISOString() ?? null });
        }
        for (const schedule of schedules) {
          names.set(schedule.scheduleId, `Contribution schedule  -  ${schedule.interval === "CUSTOM" ? `every ${schedule.customIntervalDays} days` : schedule.interval.toLocaleLowerCase()}`);
          recordDetails.set(schedule.scheduleId, { "Contribution amount": `${schedule.amount.toString()} ETB`, "Collection interval": schedule.interval === "CUSTOM" ? `Every ${schedule.customIntervalDays} days` : schedule.interval.toLocaleLowerCase(), "First collection date": dateOnly(schedule.firstDueDate), "Collection time": schedule.collectionTime, "Effective from": dateOnly(schedule.effectiveFrom), "Effective to": dateOnly(schedule.effectiveTo), "Status": schedule.status });
        }
        for (const request of paymentRequests) {
          const head = household(request.membership);
          const memberName = head.label;
          names.set(request.requestId, `Payment request  -  #${request.membership.memberNumber} ${memberName}`);
          recordDetails.set(request.requestId, { "Member": memberName, ...head.details, "Member index": request.membership.memberNumber, "Obligation": request.obligation.reason || request.obligation.obligationType, "Amount": `${request.amount.toString()} ${request.currency}`, "Total obligation": `${request.obligation.amount.toString()} ${request.obligation.currency}`, "Payment method": request.paymentMethod, "Member-reported paid at": request.paidAt.toISOString(), "External reference": request.externalReference, "Member note": request.memberNote, "Status": request.status, "Submitted at": request.submittedAt.toISOString(), "Review note": request.reviewNote });
        }
        for (const payment of payments) {
          const payerName = nameOf(payment.payerUserRef);
          names.set(payment.paymentId, payerName ? `Payment from ${payerName}` : "Recorded payment");
          recordDetails.set(payment.paymentId, { "Member": payerName, "Amount": `${payment.amount.toString()} ${payment.currency}`, "Payment method": payment.paymentMethod, "Paid at": payment.paidAt.toISOString(), "External reference": payment.externalReference, "Status": payment.status });
        }
        for (const relationship of familyRelationships) {
          const head = household(relationship.edirMembershipRef);
          const memberName = head.label;
          const relatedName = nameOf(relationship.relatedUserRef);
          names.set(relationship.edirRelationshipId, `${relatedName}  -  ${relationship.relationshipType.toLocaleLowerCase()}`);
          recordDetails.set(relationship.edirRelationshipId, { "Head of household": memberName, ...head.details, "Member index": relationship.edirMembershipRef.memberNumber, "Related person": relatedName, "Relationship": relationship.relationshipType, "Effective from": dateOnly(relationship.effectiveFrom), "Effective to": dateOnly(relationship.effectiveTo), "Status": relationship.status });
        }
        for (const succession of successions) {
          names.set(succession.successionId, `#${succession.membershipRef.memberNumber} ${succession.previousHeadName} (former) / ${succession.successorName} (current)`);
          recordDetails.set(succession.successionId, { "Former household head": succession.previousHeadName, "Current household head": succession.successorName, "Member index": succession.membershipRef.memberNumber, "Effective from": dateOnly(succession.effectiveAt) });
        }
        for (const request of familyRequests) {
          names.set(request.requestId, `Family request  -  ${request.relatedPersonName}`);
          recordDetails.set(request.requestId, { "Requested family member": request.relatedPersonName, "Relationship": request.relationshipType, "Effective from": dateOnly(request.effectiveFrom), "Status": request.status, "Submitted at": request.submittedAt.toISOString(), "Reviewed at": request.reviewedAt?.toISOString() ?? null, "Review note": request.reviewNote });
        }
        return eventsForDisplay.map((event) => {
          const details = event.contextJson && typeof event.contextJson === "object" && !Array.isArray(event.contextJson)
            ? event.contextJson as Record<string, unknown>
            : {};
          if (event.resourceType === "EDIR_GOVERNANCE_DECISION") {
            delete details.Decision;
            delete details.decisionText;
          }
          const mergedDetails = {
            ...(event.resourceId ? recordDetails.get(event.resourceId) ?? {} : {}),
            ...(event.action === "EDIR_MEETING_SCHEDULED" && event.resourceId ? { invitedMembers: meetingInvitees.get(event.resourceId) ?? [] } : {}),
            ...details,
            Action: event.action.replaceAll("_", " ").toLocaleLowerCase(),
            ...(event.resourceType ? { "Record type": event.resourceType.replaceAll("_", " ").toLocaleLowerCase() } : {}),
          } as Record<string, unknown>;
          if (event.action === "EDIR_MEETING_SCHEDULED") {
            delete mergedDetails["Members recorded present"];
            delete mergedDetails["Members recorded absent"];
            delete mergedDetails["Members excused"];
          }
          if (event.action === "EDIR_EVENT_CASH_SUPPORT_RECORDED") delete mergedDetails.Eligibility;
          const snapshotRole = typeof details.performedByRole === "string"
            && !["Tenant Admin", "EDIR administrator"].includes(details.performedByRole)
            ? details.performedByRole
            : undefined;
          // Everyone also holds a plain member role; an office held at the time wins over it.
          const heldThen = event.actorUserId
            ? historicalAssignments.filter((assignment) => assignment.userId === event.actorUserId
                && assignment.effectiveFrom <= event.occurredAt
                && (!assignment.effectiveTo || assignment.effectiveTo > event.occurredAt))
            : [];
          const historicalRole = heldThen.find((assignment) => !assignment.roleRef.roleCode.endsWith("_MEMBER")) ?? heldThen[0];
          // Entries saved before officer roles took priority may say "EDIR Member" for
          // someone who held an office at the time; show the office instead (display only).
          const officerThen = historicalRole && !historicalRole.roleRef.roleCode.endsWith("_MEMBER") ? roleLabelForCode(historicalRole.roleRef.roleCode) : undefined;
          const roleLabel = (isPlatformReviewOfRequest(event) ? "Platform Admin" : undefined)
            ?? (snapshotRole === "EDIR Member" && officerThen ? officerThen : snapshotRole)
            ?? (duringSupport(event.actorUserId, event.occurredAt) ? SUPPORT_ROLE_LABEL : undefined)
            ?? roleLabelForCode(historicalRole?.roleRef.roleCode)
            ?? (event.domain === "PLATFORM" ? event.actorUserId ? "Platform Administrator" : "System" : "Member");
          return {
            id: event.auditEventId,
            action: event.action,
            resourceType: event.resourceType,
            resourceId: event.resourceId,
            resourceName: event.resourceId ? names.get(event.resourceId) ?? null : null,
            occurredAt: event.occurredAt.toISOString(),
            performedByName: auditActorName(details.performedByName, event.actorUserRef, event.actorUserId ? "Administrator" : "System"),
            performedByRole: roleLabel,
            details: mergedDetails,
          };
        });
      },
    );
  }

  availableActions(headers: Headers, tenant: string, query: unknown) {
    const parsed = EdirValidation.AvailableActionsQuery.safeParse(query);
    if (!parsed.success) throw new BadRequestException();
    const workspaceId = parsed.data.workspaceId;
    return edirOperation(
      headers,
      tenant,
      "EDIR_WORKSPACE_ACCESS",
      workspaceId,
      async (tx, _actor, tenantId, now, context) => {
        if (workspaceId) await ownedWorkspace(tx, tenantId, workspaceId);
        const actions: EdirContracts.AvailableActions = {
          readBylaws: false,
          manageBylaws: false,
          readContributions: false,
          configureContributionSchedule: false,
          recordContributions: false,
          manageOneOffObligations: false,
          readFamily: false,
          manageFamily: false,
          readWorkspaces: false,
          establish: false,
          configure: false,
          readMembers: false,
          register: false,
          importHouseholds: false,
          updateMembers: false,
          findPerson: false,
          createPerson: false,
          readMeetings: false,
          manageMeetings: false,
          readGovernance: false,
          manageGovernance: false,
        };
        actions.manageOneOffObligations =
          !!workspaceId &&
          (await isEdirOfficer(tx, context, workspaceId, now));
        const checks = [
          ["readWorkspaces", "EDIR_WORKSPACE_READ", false],
          ["establish", "EDIR_WORKSPACE_CREATE", false],
          ["configure", "EDIR_RULES_CONFIGURE", true],
          ["readMembers", "EDIR_MEMBERSHIP_READ", true],
          ["register", "EDIR_MEMBERSHIP_CREATE", true],
          ["updateMembers", "EDIR_MEMBERSHIP_UPDATE", true],
          ["findPerson", "PERSON_READ", false],
          ["createPerson", "PERSON_CREATE", false],
          ["readFamily", "EDIR_FAMILY_READ", true],
          ["manageFamily", "EDIR_FAMILY_MANAGE", true],
          ["readBylaws", "EDIR_BYLAW_READ", true],
          ["manageBylaws", "EDIR_BYLAW_MANAGE", true],
          ["readContributions", "EDIR_CONTRIBUTION_READ", true],
          ["configureContributionSchedule", "EDIR_CONTRIBUTION_CONFIGURE", true],
          ["recordContributions", "EDIR_CONTRIBUTION_RECORD", true],
          ["readMeetings", "EDIR_MEETING_READ", true],
          ["manageMeetings", "EDIR_MEETING_MANAGE", true],
          ["readGovernance", "EDIR_GOVERNANCE_READ", true],
          ["manageGovernance", "EDIR_GOVERNANCE_MANAGE", true],
        ] as const;
        for (const [key, permissionCode, scoped] of checks) {
          if (scoped && !workspaceId) continue;
          const person = permissionCode.startsWith("PERSON_");
          const scopedToWorkspace = scoped || key === "readWorkspaces" || (person && !!workspaceId);
          try {
            await Authorization.authorizeTenantOperation(
              context,
              {
                permissionCode,
                domainScope: person && !workspaceId ? "SHARED" : "EDIR",
                ...(person && !workspaceId ? {} : { productCode: "EDIR" as const }),
                ...(scopedToWorkspace
                  ? { resourceType: "EDIR_WORKSPACE", resourceId: workspaceId }
                  : {}),
              },
              now,
              tx,
            );
            actions[key] = true;
          } catch (error) {
            if (!(error instanceof Permissions.AuthorizationDeniedError))
              throw error;
          }
        }
        const officer = Boolean(
          workspaceId &&
            (await isEdirOfficer(tx, context, workspaceId, now)),
        );
        actions.importHouseholds = officer && actions.register;
        actions.updateMembers = officer && actions.updateMembers;
        actions.manageFamily = officer && actions.manageFamily;
        // A read-only EDIR (expired plan in its grace period, or suspended) offers no
        // changes: the pages show it for viewing only instead of failing on edit views.
        if (workspaceId) {
          const status = (await tx.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId }, select: { status: true } }))?.status;
          const period = await edirSubscriptionPeriod(tx, tenantId, workspaceId, now);
          if (status === "SUSPENDED" || period?.expired) {
            for (const key of Object.keys(actions) as Array<keyof typeof actions>) {
              if (key !== "readWorkspaces" && key !== "establish" && key !== "findPerson" && !key.startsWith("read")) actions[key] = false;
            }
          }
        }
        if (actions.establish)
          actions.establish = await hasWorkspaceCapacity(tx, tenantId, now);
        return actions;
      },
    );
  }
  list(headers: Headers, tenant: string) {
    const now = new Date();
    return resolveAuthenticatedTenantRequest(headers, tenant, now).then(({ authUserId, tenant: context }) =>
      withTenantTransaction(context.tenantId, async (tx) => {
        const tenantId = context.tenantId;
        const account = await tx.platformUserAccount.findUnique({ where: { userId: context.userId }, select: { authUserId: true, accountStatus: true } });
        const activeTenant = await tx.platformTenant.findFirst({ where: { tenantId, lifecycleStatus: "ACTIVE" }, select: { tenantId: true } });
        if (!activeTenant || account?.accountStatus !== "ACTIVE" || account.authUserId !== authUserId) throw new Permissions.AuthorizationDeniedError();
        const authorized = await authorizedProductWorkspaces(context, "EDIR", "EDIR_WORKSPACE_READ", now, tx);
        const ids = authorized.map(({ workspaceId }) => workspaceId);
        const serverDate = addisCalendarDate(now);
        const serverNow = now.toISOString();
        if (!ids.length) return { workspaces: [], hasMore: false, serverDate, serverNow };
        const rows = await tx.edirWorkspace.findMany({
          where: { tenantId, edirWorkspaceId: { in: ids } },
          orderBy: [{ createdAt: "desc" }, { edirWorkspaceId: "asc" }],
          take: 21,
        });
        const workspaces: EdirContracts.Workspace[] = [];
        for (const row of rows.slice(0, 20)) {
          const parsedProfile = EdirValidation.WorkspaceProfileSchema.safeParse(row.profileJson);
          const rule = await effectiveRules(
            tx,
            tenantId,
            row.edirWorkspaceId,
            now,
          );
          workspaces.push({
            workspaceId: row.edirWorkspaceId,
            name: row.name,
            organizationCode: row.organizationCode ?? undefined,
            status: row.status,
            profile: parsedProfile.success ? parsedProfile.data : {},
            rule: rule
              ? {
                  version: rule.versionNo,
                  effectiveFrom: rule.effectiveFrom.toISOString(),
                  status: rule.status,
                  payload:
                    rule.rulePayload as unknown as EdirContracts.RegistrationRules,
                }
              : null,
          });
        }
        return { workspaces, hasMore: rows.length > 20, serverDate, serverNow };
      }),
    ).catch((error: unknown) => {
      if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
      if (error instanceof Permissions.AuthorizationDeniedError || error instanceof TenantContext.TenantContextResolutionError) throw new ForbiddenException();
      throw error;
    });
  }
  create(headers: Headers, tenant: string, body: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_WORKSPACE_CREATE",
      undefined,
      async (tx, actor, tenantId, now) => {
        const parsed = EdirValidation.WorkspaceCreate.safeParse(body);
        if (!parsed.success) {
          throw new BadRequestException("EDIR and admin names must be 2-200 characters. Phone must use 09/07 plus 8 digits, or +2517/+2519 plus 8 digits. Description is optional and limited to 1000 characters.");
        }
        // Transaction-local lock serializes all creation requests for this tenant.
        // A hash collision only causes extra serialization, never extra authority.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"EDIR_WORKSPACE:" + tenantId}, 0))::text`;
        if (!(await hasWorkspaceCapacity(tx, tenantId, now)))
          throw new ConflictException("EDIR workspace capacity exhausted.");
        const organizationCode = await generateOrganizationCode(tx, "EDIR");
        const row = await tx.edirWorkspace.create({
          data: {
            tenantId,
            name: parsed.data.name,
            organizationCode,
            status: "ACTIVE",
            profileJson: parsed.data.profile,
          },
        });
        await tx.edirRuleVersion.create({
          data: {
            tenantId,
            edirWorkspaceId: row.edirWorkspaceId,
            versionNo: 1,
            effectiveFrom: addisInstantDayStart(now),
            status: "ACTIVE",
            rulePayload: registrationRules as unknown as Prisma.InputJsonValue,
            createdByUserId: actor,
          },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_WORKSPACE",
          row.edirWorkspaceId,
          "EDIR_WORKSPACE_CREATED",
        );
        return {
          workspaceId: row.edirWorkspaceId,
          name: row.name,
          organizationCode: row.organizationCode ?? undefined,
          status: row.status,
          profile: parsed.data.profile,
          rule: null,
        };
      },
    );
  }

  renameWorkspace(headers: Headers, tenant: string, workspaceId: string, input: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_RULES_CONFIGURE",
      workspaceId,
      async (tx, actor, tenantId) => {
        const parsed = SharedValidation.WorkspaceNameUpdateSchema.safeParse(input);
        if (!parsed.success) throw new BadRequestException("Organization name must be between 2 and 200 characters.");
        const existing = await ownedWorkspace(tx, tenantId, workspaceId);
        if (existing.name === parsed.data.name) return { workspaceId, name: existing.name };
        const updated = await tx.edirWorkspace.update({
          where: { edirWorkspaceId: workspaceId },
          data: { name: parsed.data.name },
          select: { name: true },
        });
        await audit(tx, tenantId, actor, "EDIR_WORKSPACE", workspaceId, "EDIR_WORKSPACE_RENAMED", {
          previousName: existing.name,
          name: updated.name,
        });
        return { workspaceId, name: updated.name };
      },
    );
  }
  configure(
    headers: Headers,
    tenant: string,
    workspaceId: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_RULES_CONFIGURE",
      workspaceId,
      async (tx, actor, tenantId, now) => {
        const parsed = EdirValidation.InitialRules.safeParse(body);
        if (!parsed.success) throw new BadRequestException();
        const effectiveFrom = new Date(
          `${parsed.data.effectiveDate}T00:00:00.000Z`,
        );
        if (effectiveFrom > now)
          throw new BadRequestException(
            "Initial configuration must already be effective.",
          );
        await ownedWorkspace(tx, tenantId, workspaceId);
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspaceId}::uuid FOR UPDATE`;
        const workspace = await ownedWorkspace(tx, tenantId, workspaceId);
        if (
          workspace.status !== "SETUP" ||
          (await tx.edirRuleVersion.count({
            where: { tenantId, edirWorkspaceId: workspaceId },
          }))
        )
          throw new ConflictException(
            "Initial configuration already exists or workspace is not in setup.",
          );
        const rule = await tx.edirRuleVersion.create({
          data: {
            tenantId,
            edirWorkspaceId: workspaceId,
            versionNo: 1,
            effectiveFrom,
            status: "ACTIVE",
            rulePayload:
              registrationRules as unknown as import("@biquedir/database").Prisma.InputJsonValue,
            createdByUserId: actor,
          },
        });
        await tx.edirWorkspace.update({
          where: { edirWorkspaceId: workspaceId },
          data: { status: "ACTIVE", updatedAt: now },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_RULE_VERSION",
          rule.edirRuleVersionId,
          "EDIR_INITIAL_RULES_ESTABLISHED",
        );
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_WORKSPACE",
          workspaceId,
          "EDIR_WORKSPACE_ACTIVATED",
        );
        return {
          version: 1,
          effectiveFrom: effectiveFrom.toISOString(),
          status: "ACTIVE",
          payload: registrationRules,
        };
      },
    );
  }
}
