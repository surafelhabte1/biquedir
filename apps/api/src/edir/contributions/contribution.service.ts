import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { addisDayStart } from "../../bootstrap/time.js";
import { EdirValidation, SharedValidation } from "@biquedir/validation";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import type { EdirContracts } from "@biquedir/contracts";
import { edirOperation, ownedWorkspace, audit, requireEdirOfficer } from "../workspace/edir-operation.js";
import { paymentSmsText, queueSms, renderSmsTemplate } from "../../comms/emit-sms.js";
import { effectiveRules, utcDayStart } from "../rules/registration-rules.js";
import { assertEdirFeature, edirSubscriptionPeriod, queueEdirSms } from "../../platform/subscription-plans/entitlements.js";
import { createInAppNotifications } from "../../platform/notifications/in-app.js";
import { householdAccountId, householdHeadContacts } from "../household-access.js";
import { currentEdirFinancialAmountSettings } from "../settings/financial-amount-settings.service.js";
import {
  recordPayment,
  allocatePayment,
  attachPaymentEvidence,
  paymentCounts,
  paymentBalance,
  validateInstallment,
} from "../../finance/payment-recording.js";

type Schedule = { amount: string; currency: string; interval: EdirContracts.ContributionInterval; customIntervalDays: number | null; firstDueDate: string; collectionTime: string };
function scheduleValue(row: { amount: Prisma.Decimal; currency: string; interval: string; customIntervalDays: number | null; firstDueDate: Date; collectionTime: string }): Schedule {
  return { amount: row.amount.toString(), currency: "ETB", interval: row.interval as Schedule["interval"], customIntervalDays: row.customIntervalDays, firstDueDate: dateText(row.firstDueDate)!, collectionTime: row.collectionTime };
}
function addInterval(anchor: Date, count: number, interval: Schedule["interval"], customIntervalDays: number | null = null) {
  const date = new Date(anchor);
  if (interval === "WEEKLY") return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 7 * count));
  if (interval === "CUSTOM") return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + (customIntervalDays ?? 1) * count));
  const monthStep = interval === "MONTHLY" ? 1 : interval === "QUARTERLY" ? 3 : 12;
  const absoluteMonth = date.getUTCFullYear() * 12 + date.getUTCMonth() + monthStep * count;
  const year = Math.floor(absoluteMonth / 12), month = absoluteMonth % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)));
}
function dateText(value: Date | null) { return value?.toISOString().slice(0, 10) ?? null; }
function money(value: Prisma.Decimal) { return value.toFixed(4); }
function nextContributionPeriod(anchor: Date, today: Date, schedule: Schedule, endExclusive: Date | null, generated: Set<string>) {
  for (let ordinal = 0; ordinal < 2400; ordinal++) {
    const start = addInterval(anchor, ordinal, schedule.interval, schedule.customIntervalDays);
    if (endExclusive && start >= endExclusive) return null;
    const nextStart = addInterval(anchor, ordinal + 1, schedule.interval, schedule.customIntervalDays);
    if (start >= today && !generated.has(dateText(start)!)) return { start, end: new Date(nextStart.getTime() - 86_400_000) };
  }
  return null;
}

export class EdirContributionService {
  async list(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_READ", workspace, async (tx, actor, tenantId, now) => {
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      const created = await this.materialize(tx, tenantId, workspace, actor, now);
      const currentDate = addisDayStart(now);
      const subscription = await edirSubscriptionPeriod(tx, tenantId, workspace, now);
      let advancePayments: { membershipId: string; amount: string; paidAt: string; paymentMethod: string; status: string }[] = [];
      const activeSchedule = await tx.edirContributionSchedule.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { lte: currentDate }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: currentDate } }] },
        orderBy: { versionNo: "desc" },
      });
      const upcomingSchedule = activeSchedule ?? await tx.edirContributionSchedule.findFirst({ where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { gt: currentDate } }, orderBy: { effectiveFrom: "asc" } });
      const latestSchedule = await tx.edirContributionSchedule.findFirst({
        where: { tenantId, edirWorkspaceId: workspace },
        orderBy: { effectiveFrom: "desc" },
        select: { effectiveFrom: true },
      });
      const schedule = upcomingSchedule ? { ...scheduleValue(upcomingSchedule), latestEffectiveFrom: dateText(latestSchedule?.effectiveFrom ?? null) } : null;
      let nextContributionDate: string | null = null;
      if (upcomingSchedule && upcomingSchedule.effectiveFrom <= currentDate && (!upcomingSchedule.effectiveTo || upcomingSchedule.effectiveTo > currentDate)) {
        nextContributionDate = await this.getNextContributionDate(
          tx,
          tenantId,
          workspace,
          upcomingSchedule,
          now,
        );
        if (nextContributionDate) {
          const advances = await tx.edirContributionAdvancePayment.findMany({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              scheduleId: upcomingSchedule.scheduleId,
              periodStart: new Date(`${nextContributionDate}T00:00:00.000Z`),
            },
            select: { membershipId: true, amount: true, status: true, payment: { select: { paidAt: true, paymentMethod: true, status: true } } },
          });
          advancePayments = advances.filter((advance) => paymentCounts(advance.payment.status)).map((advance) => ({
            membershipId: advance.membershipId,
            amount: advance.amount.toString(),
            paidAt: advance.payment.paidAt.toISOString(),
            paymentMethod: advance.payment.paymentMethod,
            status: advance.status,
          }));
        }
      }
      const members = await tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE" }, orderBy: [{ memberNumber: "asc" }], select: { edirMembershipId: true, memberNumber: true, joinDate: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } });
      const rows = await tx.edirContributionObligation.findMany({
        where: { tenantId, edirMembershipRef: { is: { tenantId, edirWorkspaceId: workspace } } },
        orderBy: [{ dueDate: "desc" }, { createdAt: "desc" }],
        include: {
          edirMembershipRef: { select: { edirMembershipId: true, memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } },
          contributionScheduleRef: { select: { interval: true, customIntervalDays: true, collectionTime: true } },
          obligationIdentityRef: {
            include: {
              financepaymentallocationByObligationIdentityId: {
                include: { paymentRef: { select: {
                  paymentId: true, amount: true, currency: true, paymentMethod: true, paidAt: true, externalReference: true, status: true,
                  financepaymentevidenceByPaymentId: { include: { fileRef: { select: { fileId: true, filename: true, mediaType: true } } } },
                } } },
              },
            },
          },
        },
      });
      const obligations = rows.map((row) => {
        const payments = row.obligationIdentityRef.financepaymentallocationByObligationIdentityId
          .filter((allocation) => paymentCounts(allocation.paymentRef.status))
          .map((allocation) => ({
            amount: allocation.allocatedAmount.toString(),
            paidAt: allocation.paymentRef.paidAt.toISOString(),
            method: allocation.paymentRef.paymentMethod,
            reference: allocation.paymentRef.externalReference,
            evidence: allocation.paymentRef.financepaymentevidenceByPaymentId.flatMap((item) => item.fileRef ? [{ fileId: item.fileRef.fileId, filename: item.fileRef.filename, mediaType: item.fileRef.mediaType }] : []),
          }));
        const allocated = payments.reduce((total, payment) => total.plus(payment.amount), new Prisma.Decimal(0));
        const amount = new Prisma.Decimal(row.amount);
        const outstanding = Prisma.Decimal.max(new Prisma.Decimal(0), amount.minus(allocated));
        const person = row.edirMembershipRef.userRef;
        const memberName = [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
        return {
          obligationId: row.edirObligationId,
          batchId: row.edirObligationBatchId,
          scheduleId: row.edirContributionScheduleId,
          scheduleInterval: row.contributionScheduleRef?.interval ?? null,
          scheduleCustomIntervalDays: row.contributionScheduleRef?.customIntervalDays ?? null,
          collectionTime: row.contributionScheduleRef?.collectionTime ?? null,
          membershipId: row.edirMembershipId,
          memberNumber: row.edirMembershipRef.memberNumber,
          memberName,
          type: row.obligationType,
          reason: row.reason,
          periodStart: dateText(row.periodStart),
          periodEnd: dateText(row.periodEnd),
          dueDate: dateText(row.dueDate)!,
          createdAt: row.createdAt.toISOString(),
          amount: money(amount),
          allocatedAmount: money(allocated),
          outstandingAmount: money(outstanding),
          isOverdue: row.status !== "CANCELLED" && row.status !== "VOID" && row.dueDate < currentDate && outstanding.greaterThan(0),
          currency: "ETB",
          status: row.status,
          payments,
        };
      });
      const paymentRequests = await tx.edirContributionPaymentRequest.findMany({
        where: { tenantId, edirWorkspaceId: workspace },
        orderBy: { submittedAt: "desc" },
        include: {
          membership: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } },
          obligation: { select: { obligationType: true } },
          evidenceFileRef: { select: { filename: true, mediaType: true } },
        },
      });
      return {
        amountSettings: currentEdirFinancialAmountSettings(workspaceRow.profileJson),
        schedule: schedule && upcomingSchedule ? { version: upcomingSchedule.versionNo, ...schedule, effectiveFrom: dateText(upcomingSchedule.effectiveFrom)! } : null,
        nextContributionDate,
        nextContributionBlockedBySubscription: !!subscription?.expiresAt && !subscription.expired && !!nextContributionDate && dateText(subscription.expiresAt)! < nextContributionDate,
        advancePayments,
        eligibleMembershipIds: nextContributionDate ? members.filter((member) => utcDayStart(member.joinDate) <= new Date(`${nextContributionDate}T00:00:00.000Z`)).map((member) => member.edirMembershipId) : [],
        members: members.map((member) => ({ membershipId: member.edirMembershipId, memberNumber: member.memberNumber, memberName: [member.userRef.givenName, member.userRef.fatherName, member.userRef.grandfatherName].filter(Boolean).join(" ") })),
        obligations,
        paymentRequests: paymentRequests.map((request) => ({
          requestId: request.requestId, membershipId: request.edirMembershipId, memberNumber: request.membership.memberNumber,
          memberName: [request.membership.userRef.givenName, request.membership.userRef.fatherName, request.membership.userRef.grandfatherName].filter(Boolean).join(" "),
          obligationId: request.edirObligationId, type: request.obligation.obligationType, amount: request.amount.toString(), currency: "ETB",
          paymentMethod: request.paymentMethod, paidAt: request.paidAt.toISOString(), externalReference: request.externalReference,
          memberNote: request.memberNote, evidenceFileId: request.evidenceFileId, evidenceFilename: request.evidenceFileRef?.filename ?? null,
          evidenceMediaType: request.evidenceFileRef?.mediaType ?? null,
          status: request.status, submittedAt: request.submittedAt.toISOString(), reviewNote: request.reviewNote,
        })),
        generatedCount: created,
      };
    });
  }

  reviewPaymentRequest(headers: Headers, tenant: string, workspace: string, requestId: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId, now) => {
      const parsed = EdirValidation.PaymentRequestReview.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the payment request decision.");
      if (!SharedValidation.UuidSchema.safeParse(requestId).success) throw new BadRequestException();
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const request = await tx.edirContributionPaymentRequest.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, requestId },
        include: {
          membership: { select: { userId: true, currentHeadUserId: true, memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } },
          obligation: {
            include: {
              obligationIdentityRef: {
                include: {
                  financepaymentallocationByObligationIdentityId: {
                    include: { paymentRef: { select: { status: true } } },
                  },
                },
              },
            },
          },
        },
      });
      if (!request) throw new NotFoundException("The payment request was not found in this EDIR.");
      if (request.obligation.status === "CANCELLED" || request.obligation.status === "VOID") {
        throw new ConflictException("This obligation has been cancelled and cannot receive a payment.");
      }
      if (["PENALTY", "REGULAR_CONTRIBUTION"].includes(request.obligation.obligationType))
        await assertEdirFeature(tx, tenantId, workspace, "penaltyAndRegularFeeTracking");
      if (request.status !== "PENDING") throw new ConflictException("This payment request has already been reviewed.");
      if (parsed.data.decision === "REJECTED") {
        await tx.edirContributionPaymentRequest.update({ where: { requestId }, data: { status: "REJECTED", reviewedAt: now, reviewedByUserId: actor, reviewNote: parsed.data.reviewNote || null } });
        await audit(tx, tenantId, actor, "EDIR_PAYMENT_REQUEST", requestId, "EDIR_PAYMENT_REQUEST_REJECTED");
        await createInAppNotifications(tx, { tenantId, workspaceId: workspace, eventType: "EDIR_PAYMENT_REQUEST_REJECTED", userIds: [householdAccountId(request.membership)], payload: { requestId, amount: request.amount.toString(), obligationType: request.obligation.obligationType, reviewNote: parsed.data.reviewNote || null }, now });
        return { requestId, status: "REJECTED" };
      }
      const allocations = request.obligation.obligationIdentityRef.financepaymentallocationByObligationIdentityId;
      const { outstanding } = paymentBalance(request.obligation.amount, allocations);
      const paymentAmount = new Prisma.Decimal(request.amount);
      const settled = validateInstallment(paymentAmount, outstanding, { paid: "This obligation is already fully paid.", exceeds: "The requested amount exceeds the remaining obligation balance. Review or reject this request and ask the member to resubmit the correct amount." });
      const paymentId = await recordPayment(tx, tenantId, {
        payerUserId: request.membership.userId,
        amount: paymentAmount,
        paymentMethod: request.paymentMethod,
        paidAt: request.paidAt,
        externalReference: request.externalReference,
        recordedByUserId: actor,
      });
      await allocatePayment(tx, tenantId, paymentId, [
        { obligationIdentityId: request.obligation.obligationIdentityId, allocatedAmount: paymentAmount },
      ]);
      // Evidence the member attached when reporting moves onto the recorded payment.
      if (request.evidenceFileId) {
        await attachPaymentEvidence(tx, tenantId, paymentId, request.evidenceFileId, actor);
      }
      if (settled) await tx.edirContributionObligation.update({ where: { edirObligationId: request.edirObligationId }, data: { status: "PAID" } });
      if (request.obligation.obligationType === "PENALTY") await tx.edirPenalty.updateMany({ where: { tenantId, edirObligationId: request.edirObligationId }, data: { status: settled ? "PAID" : "PARTIALLY_PAID" } });
      await tx.edirContributionPaymentRequest.update({ where: { requestId }, data: { status: "APPROVED", reviewedAt: now, reviewedByUserId: actor, reviewNote: parsed.data.reviewNote || null } });
      const memberName = [request.membership.userRef.givenName, request.membership.userRef.fatherName, request.membership.userRef.grandfatherName].filter(Boolean).join(" ");
      await audit(tx, tenantId, actor, "EDIR_PAYMENT_REQUEST", requestId, "EDIR_PAYMENT_REQUEST_APPROVED", {
        Member: memberName,
        "Member index": request.membership.memberNumber,
        "Payment type": request.obligation.obligationType.replaceAll("_", " "),
        Obligation: request.obligation.reason || request.obligation.obligationType.replaceAll("_", " "),
        Amount: `${paymentAmount.toFixed(2)} ${request.currency}`,
        "Total obligation": `${request.obligation.amount.toFixed(2)} ${request.obligation.currency}`,
        "Payment status": settled ? "Paid" : "Partially paid",
        "Remaining amount": `${outstanding.minus(paymentAmount).toFixed(2)} ${request.currency}`,
        "Payment method": request.paymentMethod,
        "Paid at": request.paidAt.toISOString(),
      });
      // SMS: notify the member their payment request was approved.
      const approvedMember = await tx.platformUserAccount.findFirst({
        where: { userId: householdAccountId(request.membership), accountStatus: "ACTIVE", phone: { not: null } },
        select: { userId: true, phone: true },
      });
      if (approvedMember?.phone) {
        await queueSms(tx, {
          tenantId, sourceDomain: "EDIR", edirWorkspaceId: workspace,
          sourceEntityType: "EDIR_PAYMENT_REQUEST", sourceEntityId: requestId,
          eventType: "EDIR_PAYMENT_REQUEST_APPROVED", subject: "EDIR payment approved",
          message: paymentSmsText("approved", paymentAmount.toString(), request.currency),
          recipients: [{ userId: approvedMember.userId, phone: approvedMember.phone, roleContext: "EDIR_MEMBER" }],
          templateVariables: { amount: paymentAmount.toFixed(2), currency: request.currency },
          createdByUserId: actor,
        });
      }
      await createInAppNotifications(tx, { tenantId, workspaceId: workspace, eventType: "EDIR_PAYMENT_REQUEST_APPROVED", userIds: [householdAccountId(request.membership)], payload: { requestId, amount: paymentAmount.toString(), obligationType: request.obligation.obligationType, settled, remaining: outstanding.minus(paymentAmount).toString() }, now });
      return { requestId, status: "APPROVED", paymentId: paymentId, settled };
    });
  }

  configure(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_CONFIGURE", workspace, async (tx, actor, tenantId, now) => {
      await assertEdirFeature(tx, tenantId, workspace, "penaltyAndRegularFeeTracking");
      const parsed = EdirValidation.ContributionSchedule.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the contribution schedule fields.");
      const effectiveFrom = new Date(`${parsed.data.effectiveFrom}T00:00:00.000Z`);
      const firstDueDate = new Date(`${parsed.data.firstDueDate}T00:00:00.000Z`);
      if (effectiveFrom < addisDayStart(now)) throw new BadRequestException("A contribution schedule cannot take effect in the past.");
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      if (workspaceRow.status !== "ACTIVE") throw new ConflictException("Only an active EDIR can configure a contribution schedule.");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const registration = await effectiveRules(tx, tenantId, workspace, now);
      if (!registration) throw new ConflictException("Configure EDIR registration settings before setting up contributions.");
      const current = await tx.edirContributionSchedule.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { lte: effectiveFrom }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: effectiveFrom } }] },
        orderBy: { versionNo: "desc" },
      });
      if (current && effectiveFrom.getTime() === addisDayStart(now).getTime() && firstDueDate.getTime() <= addisDayStart(now).getTime()) {
        throw new BadRequestException("When updating an active schedule, the first payment date must be after today.");
      }
      const scheduled = await tx.edirContributionSchedule.findFirst({ where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { gte: effectiveFrom } } });
      if (scheduled) throw new ConflictException(`A contribution schedule already exists on ${dateText(scheduled.effectiveFrom)}. Choose a later effective date.`);
      const pendingAdvance = await tx.edirContributionAdvancePayment.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, status: "PENDING", periodStart: { gte: effectiveFrom } },
        select: { advanceId: true, periodStart: true },
      });
      if (pendingAdvance) throw new ConflictException(`Advance contribution payments are recorded for ${dateText(pendingAdvance.periodStart)}. Generate that period before changing the schedule.`);
      const latest = await tx.edirContributionSchedule.findFirst({ where: { tenantId, edirWorkspaceId: workspace }, orderBy: { versionNo: "desc" }, select: { versionNo: true } });
      if ((latest?.versionNo ?? 0) >= 2147483647) throw new ConflictException("Contribution schedule version sequence exhausted.");
      if (current) {
        await this.materialize(tx, tenantId, workspace, actor, now);
        await tx.edirContributionSchedule.update({ where: { scheduleId: current.scheduleId }, data: { effectiveTo: effectiveFrom, status: "SUPERSEDED" } });
      }
      const row = await tx.edirContributionSchedule.create({ data: {
        tenantId, edirWorkspaceId: workspace, versionNo: (latest?.versionNo ?? 0) + 1,
        amount: new Prisma.Decimal(parsed.data.amount), currency: parsed.data.currency, interval: parsed.data.interval, customIntervalDays: parsed.data.customIntervalDays, collectionTime: parsed.data.collectionTime,
        effectiveFrom, firstDueDate, status: "ACTIVE", createdByUserId: actor,
      } });
      await audit(tx, tenantId, actor, "EDIR_CONTRIBUTION_SCHEDULE", row.scheduleId, "EDIR_CONTRIBUTION_SCHEDULE_CONFIGURED");
      return { version: row.versionNo, amount: row.amount.toString(), currency: "ETB", interval: row.interval, customIntervalDays: row.customIntervalDays, effectiveFrom: dateText(row.effectiveFrom)!, latestEffectiveFrom: dateText(row.effectiveFrom)!, firstDueDate: dateText(row.firstDueDate)!, collectionTime: row.collectionTime };
    });
  }

  async getNextContributionDate(
    tx: Prisma.TransactionClient,
    tenantId: string,
    workspace: string,
    scheduleRow: {
      scheduleId: string;
      amount: Prisma.Decimal;
      currency: string;
      interval: string;
      customIntervalDays: number | null;
      firstDueDate: Date;
      collectionTime: string;
      effectiveTo: Date | null;
    },
    now: Date,
  ) {
    const today = addisDayStart(now);
    const generatedRows = await tx.edirContributionObligation.findMany({
      where: {
        tenantId,
        edirWorkspaceId: workspace,
        edirContributionScheduleId: scheduleRow.scheduleId,
        obligationType: "REGULAR_CONTRIBUTION",
      },
      select: { periodStart: true },
    });
    const generated = new Set(
      generatedRows
        .map((row) => dateText(row.periodStart))
        .filter((value): value is string => !!value),
    );
    const schedule = scheduleValue(scheduleRow);
    const next = nextContributionPeriod(
      utcDayStart(new Date(`${schedule.firstDueDate}T00:00:00.000Z`)),
      today,
      schedule,
      scheduleRow.effectiveTo
        ? utcDayStart(scheduleRow.effectiveTo)
        : null,
      generated,
    );
    return next ? dateText(next.start) : null;
  }

  generateNext(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_CONFIGURE", workspace, async (tx, actor, tenantId, now) => {
      await assertEdirFeature(tx, tenantId, workspace, "penaltyAndRegularFeeTracking");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      if (workspaceRow.status !== "ACTIVE") throw new ConflictException("Only an active EDIR can generate contributions.");

      const today = addisDayStart(now);
      const scheduleRow = await tx.edirContributionSchedule.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { lte: today }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: today } }] },
        orderBy: { versionNo: "desc" },
      });
      if (!scheduleRow) throw new ConflictException("There is no active contribution schedule to generate from.");
      const schedule = scheduleValue(scheduleRow);
      const anchor = utcDayStart(new Date(`${schedule.firstDueDate}T00:00:00.000Z`));
      const endExclusive = scheduleRow.effectiveTo ? utcDayStart(scheduleRow.effectiveTo) : null;
      const previouslyGenerated = await tx.edirContributionObligation.findMany({
        where: { tenantId, edirContributionScheduleId: scheduleRow.scheduleId, obligationType: "REGULAR_CONTRIBUTION", periodStart: { gte: today } },
        select: { periodStart: true },
      });
      const generatedPeriods = new Set(previouslyGenerated.map((row) => dateText(row.periodStart)).filter((value): value is string => !!value));
      let nextPeriod: { start: Date; end: Date } | null = null;
      for (let ordinal = 0; ordinal < 2400; ordinal++) {
        const start = addInterval(anchor, ordinal, schedule.interval, schedule.customIntervalDays);
        if (start > today && (!endExclusive || start < endExclusive) && !generatedPeriods.has(dateText(start)!)) {
          const nextStart = addInterval(anchor, ordinal + 1, schedule.interval, schedule.customIntervalDays);
          nextPeriod = { start, end: new Date(nextStart.getTime() - 86_400_000) };
          break;
        }
      }
      if (!nextPeriod) throw new ConflictException("This contribution schedule has no upcoming collection date.");

      // Do not create a future obligation whose due date falls beyond the EDIR's
      // paid subscription period. Workspaces without a subscription retain the
      // existing legacy behavior.
      const subscription = await edirSubscriptionPeriod(tx, tenantId, workspace, now);
      if (subscription?.expiresAt && dateText(subscription.expiresAt)! < dateText(nextPeriod.start)!) {
        throw new ConflictException(`The next contribution date (${dateText(nextPeriod.start)}) is after this EDIR plan expires (${dateText(subscription.expiresAt)}). Renew the subscription before generating it early.`);
      }

      // Early generation is only allowed once at least one member has fully
      // paid the most recent contribution period that was already generated.
      const lastPeriod = await tx.edirContributionObligation.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, obligationType: "REGULAR_CONTRIBUTION" },
        orderBy: { periodStart: "desc" },
        select: { periodStart: true },
      });
      if (lastPeriod?.periodStart) {
        const paidInLastPeriod = await tx.edirContributionObligation.count({
          where: { tenantId, edirWorkspaceId: workspace, obligationType: "REGULAR_CONTRIBUTION", periodStart: lastPeriod.periodStart, status: "PAID" },
        });
        if (!paidInLastPeriod) throw new ConflictException(`At least one member must pay the ${dateText(lastPeriod.periodStart)} contribution before the next contribution can be generated early.`);
      }

      const memberships = await tx.edirMembership.findMany({
        where: { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE", joinDate: { lte: nextPeriod.start } },
        select: { edirMembershipId: true, joinDate: true },
      });
      if (!memberships.length) throw new ConflictException("There are no active members eligible for the next contribution date.");
      const eligible = memberships.filter((member) => utcDayStart(member.joinDate) <= nextPeriod!.start);
      if (!eligible.length) throw new ConflictException("The next contribution date has already been generated for all eligible members.");
      const rules = await tx.edirRuleVersion.findMany({ where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { lte: nextPeriod.start } }, orderBy: { effectiveFrom: "asc" } });
      const rule = rules.filter((candidate) => !candidate.effectiveTo || candidate.effectiveTo > nextPeriod!.start).at(-1);
      if (!rule) throw new ConflictException("No registration rule version covers the next contribution date.");

      const intervalDescription = schedule.interval === "CUSTOM" ? `every ${schedule.customIntervalDays} days` : schedule.interval.toLowerCase();
      const obligations = eligible.map((member) => ({
        edirObligationId: randomUUID(), obligationIdentityId: randomUUID(), tenantId, edirWorkspaceId: workspace,
        edirMembershipId: member.edirMembershipId, edirRuleVersionId: rule.edirRuleVersionId, edirContributionScheduleId: scheduleRow.scheduleId,
        obligationType: "REGULAR_CONTRIBUTION", reason: `Scheduled ${intervalDescription} contribution`, periodStart: nextPeriod!.start,
        periodEnd: nextPeriod!.end, dueDate: nextPeriod!.start, amount: new Prisma.Decimal(schedule.amount), currency: schedule.currency,
        status: "OPEN", createdAt: now,
      }));
      for (let offset = 0; offset < obligations.length; offset += 500) {
        const batch = obligations.slice(offset, offset + 500);
        await tx.financeObligationIdentity.createMany({ data: batch.map((row) => ({ obligationIdentityId: row.obligationIdentityId, tenantId, domain: "EDIR", obligationType: "REGULAR_CONTRIBUTION", status: "ACTIVE", createdAt: now })) });
        await tx.edirContributionObligation.createMany({ data: batch });
      }
      const advancePaymentsApplied = await this.applyAdvancePayments(tx, tenantId, workspace, scheduleRow.scheduleId, nextPeriod.start, now);
      await audit(tx, tenantId, actor, "EDIR_WORKSPACE", workspace, "EDIR_RECURRING_CONTRIBUTIONS_GENERATED", {
        generation: "MANUAL_EARLY", periodStart: dateText(nextPeriod.start), periodEnd: dateText(nextPeriod.end), createdCount: obligations.length, advancePaymentsApplied,
      });
      return { createdCount: obligations.length, periodStart: dateText(nextPeriod.start), periodEnd: dateText(nextPeriod.end) };
    });
  }

  collectNextContribution(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId, now) => {
      const parsed = EdirValidation.NextContributionAdvanceCreate.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the contribution advance payment details.");
      await assertEdirFeature(tx, tenantId, workspace, "penaltyAndRegularFeeTracking");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      if (workspaceRow.status !== "ACTIVE") throw new ConflictException("Only an active EDIR can collect a contribution in advance.");
      const today = addisDayStart(now);
      const scheduleRow = await tx.edirContributionSchedule.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { lte: today }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: today } }] },
        orderBy: { versionNo: "desc" },
      });
      if (!scheduleRow) throw new ConflictException("There is no active contribution schedule.");
      const schedule = scheduleValue(scheduleRow);
      const existingRows = await tx.edirContributionObligation.findMany({
        where: { tenantId, edirWorkspaceId: workspace, edirContributionScheduleId: scheduleRow.scheduleId, obligationType: "REGULAR_CONTRIBUTION" },
        select: { periodStart: true },
      });
      const generated = new Set(existingRows.map((row) => dateText(row.periodStart)).filter((value): value is string => !!value));
      const nextPeriod = nextContributionPeriod(
        utcDayStart(new Date(`${schedule.firstDueDate}T00:00:00.000Z`)), today, schedule,
        scheduleRow.effectiveTo ? utcDayStart(scheduleRow.effectiveTo) : null, generated,
      );
      if (!nextPeriod) throw new ConflictException("There is no upcoming contribution date available for advance collection.");
      const rules = await tx.edirRuleVersion.findMany({ where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { lte: nextPeriod.start } }, orderBy: { effectiveFrom: "asc" } });
      const rule = rules.filter((candidate) => !candidate.effectiveTo || candidate.effectiveTo > nextPeriod.start).at(-1);
      if (!rule) throw new ConflictException("No registration rule version covers the next contribution date.");
      const members = await tx.edirMembership.findMany({
        where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: { in: parsed.data.membershipIds }, currentStatus: "ACTIVE", joinDate: { lte: nextPeriod.start } },
        select: { edirMembershipId: true, memberNumber: true, userId: true, currentHeadUserId: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true, accountStatus: true, phone: true } }, currentHeadUserRef: { select: { accountStatus: true, phone: true } } },
      });
      if (members.length !== parsed.data.membershipIds.length) throw new NotFoundException("One or more selected members are inactive or not eligible for the next contribution date.");
      const existingAdvance = await tx.edirContributionAdvancePayment.findFirst({ where: { tenantId, scheduleId: scheduleRow.scheduleId, periodStart: nextPeriod.start, membershipId: { in: parsed.data.membershipIds } }, select: { advanceId: true } });
      if (existingAdvance) throw new ConflictException("One or more selected members already paid this next contribution in advance.");
      const alreadyGenerated = await tx.edirContributionObligation.findFirst({
        where: { tenantId, edirContributionScheduleId: scheduleRow.scheduleId, periodStart: nextPeriod.start, edirMembershipId: { in: parsed.data.membershipIds } }, select: { edirObligationId: true },
      });
      if (alreadyGenerated) throw new ConflictException("A contribution obligation already exists for one or more selected members on this date. Record payment from the contribution period instead.");

      const perMemberAmount = new Prisma.Decimal(schedule.amount);
      const total = perMemberAmount.mul(members.length);
      const paymentId = await recordPayment(tx, tenantId, {
        payerUserId: null, amount: total, currency: schedule.currency, paymentMethod: parsed.data.paymentMethod,
        paidAt: new Date(parsed.data.paidAt), externalReference: parsed.data.externalReference || null, recordedByUserId: actor,
      });
      if (parsed.data.evidenceFileId) await attachPaymentEvidence(tx, tenantId, paymentId, parsed.data.evidenceFileId, actor);
      await tx.edirContributionAdvancePayment.createMany({ data: members.map((member) => ({
        tenantId, edirWorkspaceId: workspace, scheduleId: scheduleRow.scheduleId, membershipId: member.edirMembershipId,
        periodStart: nextPeriod.start, paymentId, amount: perMemberAmount, status: "PENDING",
      })) });
      const assignedMembers = members.map((member) => ({
        memberNumber: member.memberNumber,
        memberName: [member.userRef.givenName, member.userRef.fatherName, member.userRef.grandfatherName].filter(Boolean).join(" "),
      }));
      await audit(tx, tenantId, actor, "FINANCE_PAYMENT", paymentId, "EDIR_CONTRIBUTION_ADVANCE_PAYMENT_RECORDED", {
        "Next contribution date": dateText(nextPeriod.start),
        "Amount per member": `${perMemberAmount.toFixed(2)} ETB`,
        "Member count": members.length,
        "Total received": `${total.toFixed(2)} ETB`,
        "Payment method": parsed.data.paymentMethod,
        "Paid at": parsed.data.paidAt,
        "External reference": parsed.data.externalReference || null,
        Members: assignedMembers,
      });
      await createInAppNotifications(tx, {
        tenantId, workspaceId: workspace, eventType: "EDIR_PAYMENT_RECORDED", userIds: members.map(householdAccountId),
        payload: { paymentId, amount: perMemberAmount.toString(), obligationType: "REGULAR_CONTRIBUTION", settled: true, remaining: "0", paidAt: parsed.data.paidAt, advance: true, nextContributionDate: dateText(nextPeriod.start) }, now,
      });
      const smsRecipients = members.flatMap((member) => {
        const head = member.currentHeadUserId ? member.currentHeadUserRef : member.userRef;
        return head?.accountStatus === "ACTIVE" && head.phone ? [{ userId: householdAccountId(member), phone: head.phone, roleContext: "EDIR_MEMBER" }] : [];
      });
      if (smsRecipients.length) await queueSms(tx, {
        tenantId, sourceDomain: "EDIR", edirWorkspaceId: workspace,
        sourceEntityType: "FINANCE_PAYMENT", sourceEntityId: paymentId,
        eventType: "EDIR_CONTRIBUTION_PAYMENT_RECORDED", subject: "EDIR payment recorded",
        message: paymentSmsText("recorded", perMemberAmount.toString(), schedule.currency),
        recipients: smsRecipients, createdByUserId: actor,
      });
      return { paymentId, nextContributionDate: dateText(nextPeriod.start), memberCount: members.length, amountPerMember: perMemberAmount.toString(), totalAmount: total.toString() };
    });
  }

  private async applyAdvancePayments(tx: Prisma.TransactionClient, tenantId: string, workspace: string, scheduleId: string, periodStart: Date, now: Date) {
    const advances = await tx.edirContributionAdvancePayment.findMany({
      where: { tenantId, edirWorkspaceId: workspace, scheduleId, periodStart, status: "PENDING" },
      select: { advanceId: true, membershipId: true, paymentId: true, amount: true, payment: { select: { status: true } } },
    });
    if (!advances.length) return 0;
    const obligations = await tx.edirContributionObligation.findMany({
      where: { tenantId, edirWorkspaceId: workspace, edirContributionScheduleId: scheduleId, periodStart, obligationType: "REGULAR_CONTRIBUTION", edirMembershipId: { in: advances.map((item) => item.membershipId) } },
      select: { edirObligationId: true, edirMembershipId: true, obligationIdentityId: true, amount: true },
    });
    const byMembership = new Map(obligations.map((item) => [item.edirMembershipId, item]));
    const applied: typeof advances = [];
    for (const advance of advances) {
      if (!paymentCounts(advance.payment.status)) continue;
      const obligation = byMembership.get(advance.membershipId);
      if (!obligation || !advance.amount.equals(obligation.amount)) continue;
      await allocatePayment(tx, tenantId, advance.paymentId, [{ obligationIdentityId: obligation.obligationIdentityId, allocatedAmount: advance.amount }]);
      await tx.edirContributionObligation.update({ where: { edirObligationId: obligation.edirObligationId }, data: { status: "PAID" } });
      applied.push(advance);
    }
    if (applied.length) await tx.edirContributionAdvancePayment.updateMany({ where: { advanceId: { in: applied.map((item) => item.advanceId) }, status: "PENDING" }, data: { status: "APPLIED", appliedAt: now } });
    return applied.length;
  }

  createOneOff(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId, now) => {
      const parsed = EdirValidation.OneOffObligationCreate.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the obligation fields.");
      if (parsed.data.type === "PENALTY")
        await assertEdirFeature(tx, tenantId, workspace, "penaltyAndRegularFeeTracking");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      const amountSettings = currentEdirFinancialAmountSettings(workspaceRow.profileJson);
      let configuredAmount: string | undefined;
      let obligationReason = parsed.data.reason;
      if (parsed.data.customAmountId) {
        const customGroup = parsed.data.customAmountGroup;
        if (customGroup !== "OBLIGATION" || parsed.data.type === "PENALTY") throw new BadRequestException("The selected custom amount type does not match the obligation category.");
        const customRows = amountSettings.customObligationAmounts;
        const custom = customRows.find((item) => item.id === parsed.data.customAmountId);
        if (!custom) throw new ConflictException("That custom amount type is no longer configured. Refresh and select it again.");
        configuredAmount = custom.amount;
        obligationReason = `${custom.name}: ${parsed.data.reason}`;
      } else {
        if (parsed.data.customAmountGroup) throw new BadRequestException("Choose a custom amount type.");
        configuredAmount = parsed.data.type === "OTHER"
          ? parsed.data.amount
          : parsed.data.type === "PENALTY"
          ? /absen/i.test(parsed.data.reason)
            ? amountSettings.penaltyAmounts.MEETING_ABSENCE
            : /late payment penalty/i.test(parsed.data.reason)
              ? amountSettings.penaltyAmounts.LATE_CONTRIBUTION
              : amountSettings.obligationAmounts.PENALTY
          : amountSettings.obligationAmounts[parsed.data.type];
      }
      if (!configuredAmount || Number(configuredAmount) <= 0) throw new ConflictException("Configure a fixed amount for this obligation or penalty type in EDIR Amount settings before recording it.");
      const fixedAmount = new Prisma.Decimal(configuredAmount);
      const memberships = await tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: { in: parsed.data.membershipIds }, currentStatus: "ACTIVE" }, select: { edirMembershipId: true, userId: true, currentHeadUserId: true, memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } });
      if (memberships.length !== parsed.data.membershipIds.length) throw new NotFoundException("One or more selected members are unavailable or inactive in this EDIR.");
      const rules = await effectiveRules(tx, tenantId, workspace, now);
      if (!rules) throw new ConflictException("No effective EDIR rules are configured.");
      const dueDate = new Date(`${parsed.data.dueDate}T00:00:00.000Z`);
      let obligationBatchId: string = randomUUID();
      if (parsed.data.type === "PENALTY") {
        // The same Penalty Fee (same reason and due date) is assigned once per member, and
        // later assignments join the existing group so the register shows one row.
        const samePenalty = await tx.edirContributionObligation.findMany({
          where: { tenantId, edirWorkspaceId: workspace, obligationType: "PENALTY", reason: obligationReason, dueDate, status: { notIn: ["CANCELLED", "VOID"] } },
          orderBy: { createdAt: "asc" },
          select: { edirMembershipId: true, edirObligationBatchId: true, edirRuleVersionId: true, amount: true },
        });
        const penalized = new Set(samePenalty.map((row) => row.edirMembershipId));
        if (memberships.some((membership) => penalized.has(membership.edirMembershipId)))
          throw new ConflictException("One or more selected members already have this Penalty Fee.");
        const group = samePenalty.find((row) => row.edirObligationBatchId && row.edirRuleVersionId === rules.edirRuleVersionId && row.amount.equals(fixedAmount));
        if (group?.edirObligationBatchId) obligationBatchId = group.edirObligationBatchId;
      }
      const rows = memberships.map((membership) => ({ obligationId: randomUUID(), identityId: randomUUID(), membershipId: membership.edirMembershipId }));
      for (let offset = 0; offset < rows.length; offset += 500) {
        const batch = rows.slice(offset, offset + 500);
        await tx.financeObligationIdentity.createMany({ data: batch.map((row) => ({ obligationIdentityId: row.identityId, tenantId, domain: "EDIR", obligationType: parsed.data.type, status: "ACTIVE" })) });
        await tx.edirContributionObligation.createMany({ data: batch.map((row) => ({
          edirObligationId: row.obligationId, edirObligationBatchId: obligationBatchId, tenantId, edirWorkspaceId: workspace, edirMembershipId: row.membershipId,
          edirRuleVersionId: rules.edirRuleVersionId, obligationIdentityId: row.identityId, obligationType: parsed.data.type,
          reason: obligationReason, dueDate, amount: fixedAmount, currency: "ETB", status: "OPEN",
        })) });
        if (parsed.data.type === "PENALTY") await tx.edirPenalty.createMany({ data: batch.map((row) => ({
          tenantId, edirMembershipId: row.membershipId, edirObligationId: row.obligationId,
          edirRuleVersionId: rules.edirRuleVersionId, amount: fixedAmount,
          currency: "ETB", reason: obligationReason, status: "OPEN",
        })) });
      }
      const assignedMembers = memberships.map((member) => ({
        memberNumber: member.memberNumber,
        memberName: [member.userRef.givenName, member.userRef.fatherName, member.userRef.grandfatherName].filter(Boolean).join(" "),
      }));
      const obligationType = parsed.data.type.replaceAll("_", " ").toLocaleLowerCase();
      await audit(tx, tenantId, actor, "EDIR_OBLIGATION_BATCH", obligationBatchId, "EDIR_ONE_TIME_OBLIGATION_RECORDED", {
        title: `${obligationType} obligation for ${assignedMembers.length} member${assignedMembers.length === 1 ? "" : "s"}`,
        assignedMembers,
        memberCount: assignedMembers.length,
        obligationType: parsed.data.type,
        reason: obligationReason,
        amount: fixedAmount.toString(),
        currency: "ETB",
        dueDate: parsed.data.dueDate,
      });
      await createInAppNotifications(tx, { tenantId, workspaceId: workspace, eventType: "EDIR_PENALTY_FEE_ASSIGNED", userIds: memberships.map(householdAccountId), payload: { amount: fixedAmount.toString(), obligationType: parsed.data.type, reason: obligationReason, dueDate: parsed.data.dueDate }, now });
      return { createdCount: rows.length };
    });
  }

  addOneOffMembers(headers: Headers, tenant: string, workspace: string, batchId: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId, now, context) => {
      await requireEdirOfficer(tx, context, workspace, now);
      const parsed = EdirValidation.OneOffObligationMembersAdd.safeParse({
        ...(body && typeof body === "object" ? body as Record<string, unknown> : {}),
        batchId,
      });
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Choose active members to add to this Penalty Fee.");
      await assertEdirFeature(tx, tenantId, workspace, "penaltyAndRegularFeeTracking");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      if (workspaceRow.status !== "ACTIVE") throw new ConflictException("Only an active EDIR can assign a Penalty Fee.");

      const batch = await tx.edirContributionObligation.findMany({
        where: { tenantId, edirWorkspaceId: workspace, edirObligationBatchId: batchId },
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
        select: {
          edirMembershipId: true, edirRuleVersionId: true, obligationType: true, status: true,
          reason: true, amount: true, currency: true, dueDate: true,
        },
      });
      const original = batch[0];
      if (!original) throw new NotFoundException("This Penalty Fee assignment was not found.");
      if (batch.some((item) => item.status === "CANCELLED" || item.status === "VOID")) {
        throw new ConflictException("Cancelled or void fee assignments cannot accept more members.");
      }
      if (!["PENALTY", "ACCIDENT", "DONATION", "EVENT", "OTHER"].includes(original.obligationType)) {
        throw new ConflictException("Members can only be added to a one-time fee assignment.");
      }
      if (batch.some((item) => item.obligationType !== original.obligationType
        || item.edirRuleVersionId !== original.edirRuleVersionId
        || item.reason !== original.reason
        || item.currency !== original.currency
        || !item.amount.equals(original.amount)
        || item.dueDate.getTime() !== original.dueDate.getTime())) {
        throw new ConflictException("This Penalty Fee assignment has inconsistent details. Refresh and try again.");
      }
      const alreadyAssigned = new Set(batch.map((item) => item.edirMembershipId));
      if (parsed.data.membershipIds.some((membershipId) => alreadyAssigned.has(membershipId))) {
        throw new ConflictException("One or more selected members are already included in this Penalty Fee.");
      }
      if (original.obligationType === "PENALTY") {
        const elsewhere = await tx.edirContributionObligation.count({
          where: { tenantId, edirWorkspaceId: workspace, obligationType: "PENALTY", reason: original.reason, dueDate: original.dueDate, status: { notIn: ["CANCELLED", "VOID"] }, edirMembershipId: { in: parsed.data.membershipIds } },
        });
        if (elsewhere) throw new ConflictException("One or more selected members already have this Penalty Fee.");
      }
      const memberships = await tx.edirMembership.findMany({
        where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: { in: parsed.data.membershipIds }, currentStatus: "ACTIVE" },
        select: { edirMembershipId: true, userId: true, currentHeadUserId: true, memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } },
      });
      if (memberships.length !== parsed.data.membershipIds.length) throw new NotFoundException("One or more selected members are unavailable or inactive in this EDIR.");

      const rows = memberships.map((membership) => ({ obligationId: randomUUID(), identityId: randomUUID(), membershipId: membership.edirMembershipId }));
      for (let offset = 0; offset < rows.length; offset += 500) {
        const chunk = rows.slice(offset, offset + 500);
        await tx.financeObligationIdentity.createMany({ data: chunk.map((row) => ({
          obligationIdentityId: row.identityId, tenantId, domain: "EDIR", obligationType: original.obligationType, status: "ACTIVE",
        })) });
        await tx.edirContributionObligation.createMany({ data: chunk.map((row) => ({
          edirObligationId: row.obligationId, edirObligationBatchId: batchId, tenantId, edirWorkspaceId: workspace,
          edirMembershipId: row.membershipId, edirRuleVersionId: original.edirRuleVersionId,
          obligationIdentityId: row.identityId, obligationType: original.obligationType, reason: original.reason,
          dueDate: original.dueDate, amount: original.amount, currency: original.currency, status: "OPEN",
        })) });
        if (original.obligationType === "PENALTY") {
          const penaltyReason = original.reason;
          if (penaltyReason === null) {
            throw new ConflictException("This Penalty Fee is missing its reason. Refresh and try again.");
          }
          await tx.edirPenalty.createMany({ data: chunk.map((row) => ({
            tenantId, edirMembershipId: row.membershipId, edirObligationId: row.obligationId,
            edirRuleVersionId: original.edirRuleVersionId, amount: original.amount,
            currency: original.currency, reason: penaltyReason, status: "OPEN",
          })) });
        }
      }

      const addedMembers = memberships.map((member) => ({
        memberNumber: member.memberNumber,
        memberName: [member.userRef.givenName, member.userRef.fatherName, member.userRef.grandfatherName].filter(Boolean).join(" "),
      }));
      await audit(tx, tenantId, actor, "EDIR_OBLIGATION_BATCH", batchId, "EDIR_ONE_TIME_OBLIGATION_MEMBERS_ADDED", {
        before: { memberCount: batch.length },
        after: {
          memberCount: batch.length + addedMembers.length,
          addedCount: addedMembers.length,
          addedMembers,
          obligationType: original.obligationType,
          reason: original.reason,
          amount: original.amount.toString(),
          currency: original.currency,
          dueDate: dateText(original.dueDate),
        },
      });
      await createInAppNotifications(tx, {
        tenantId, workspaceId: workspace, eventType: "EDIR_PENALTY_FEE_ASSIGNED",
        userIds: memberships.map(householdAccountId),
        payload: { amount: original.amount.toString(), obligationType: original.obligationType, reason: original.reason, dueDate: dateText(original.dueDate) },
        now,
      });
      return { createdCount: rows.length, totalMemberCount: batch.length + rows.length };
    });
  }

  updateOneOffBatch(headers: Headers, tenant: string, workspace: string, batchId: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId, now, context) => {
      await requireEdirOfficer(tx, context, workspace, now);
      if (!SharedValidation.UuidSchema.safeParse(batchId).success) throw new NotFoundException("This Penalty Fee assignment was not found.");
      const parsed = EdirValidation.OneOffObligationUpdate.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the Penalty Fee details.");
      await assertEdirFeature(tx, tenantId, workspace, "penaltyAndRegularFeeTracking");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      if (workspaceRow.status !== "ACTIVE") throw new ConflictException("Only an active EDIR can edit a Penalty Fee.");
      await tx.$queryRaw`SELECT edir_obligation_id FROM edir.contribution_obligation WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_obligation_batch_id=${batchId}::uuid FOR UPDATE`;
      const batch = await tx.edirContributionObligation.findMany({
        where: { tenantId, edirWorkspaceId: workspace, edirObligationBatchId: batchId },
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
        select: {
          edirObligationId: true, edirMembershipId: true, edirRuleVersionId: true, obligationType: true,
          reason: true, amount: true, currency: true, dueDate: true, status: true,
        },
      });
      const original = batch[0];
      if (!original) throw new NotFoundException("This Penalty Fee assignment was not found.");
      if (!["PENALTY", "ACCIDENT", "DONATION", "EVENT", "OTHER"].includes(original.obligationType)) {
        throw new ConflictException("Only one-time fee assignments can be edited.");
      }
      if (batch.some((item) => item.status === "CANCELLED" || item.status === "VOID")) {
        throw new ConflictException("Cancelled or void fee assignments cannot be edited.");
      }
      if (batch.some((item) => item.edirRuleVersionId !== original.edirRuleVersionId
        || item.obligationType !== original.obligationType
        || item.reason !== original.reason
        || item.currency !== original.currency
        || !item.amount.equals(original.amount)
        || item.dueDate.getTime() !== original.dueDate.getTime())) {
        throw new ConflictException("This Penalty Fee assignment has inconsistent details. Refresh and try again.");
      }

      const amountSettings = currentEdirFinancialAmountSettings(workspaceRow.profileJson);
      const customType = original.obligationType === "OTHER"
        ? amountSettings.customObligationAmounts.find((item) => original.reason?.startsWith(`${item.name}: `))
        : undefined;
      const reason = customType ? `${customType.name}: ${parsed.data.reason}` : parsed.data.reason;
      const dueDate = new Date(`${parsed.data.dueDate}T00:00:00.000Z`);
      const obligationIds = batch.map((item) => item.edirObligationId);
      if (original.obligationType === "PENALTY") {
        const duplicate = await tx.edirContributionObligation.count({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            obligationType: "PENALTY",
            reason,
            dueDate,
            status: { notIn: ["CANCELLED", "VOID"] },
            edirMembershipId: { in: batch.map((item) => item.edirMembershipId) },
            edirObligationId: { notIn: obligationIds },
          },
        });
        if (duplicate) throw new ConflictException("One or more members already have this Penalty Fee.");
      }
      await tx.edirContributionObligation.updateMany({
        where: { tenantId, edirWorkspaceId: workspace, edirObligationBatchId: batchId },
        data: { reason, dueDate },
      });
      if (original.obligationType === "PENALTY") {
        await tx.edirPenalty.updateMany({
          where: { tenantId, edirObligationId: { in: obligationIds } },
          data: { reason },
        });
      }
      await audit(tx, tenantId, actor, "EDIR_OBLIGATION_BATCH", batchId, "EDIR_ONE_TIME_OBLIGATION_UPDATED", {
        before: { obligationType: original.obligationType, reason: original.reason, amount: original.amount.toString(), dueDate: dateText(original.dueDate), memberCount: batch.length },
        after: { obligationType: original.obligationType, reason, amount: original.amount.toString(), dueDate: parsed.data.dueDate, memberCount: batch.length },
      });
      return { updatedCount: batch.length };
    });
  }

  cancelPenaltyBatch(headers: Headers, tenant: string, workspace: string, batchId: string) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId, now, context) => {
      await requireEdirOfficer(tx, context, workspace, now);
      if (!SharedValidation.UuidSchema.safeParse(batchId).success) {
        throw new NotFoundException("This Penalty Fee assignment was not found.");
      }
      await assertEdirFeature(tx, tenantId, workspace, "penaltyAndRegularFeeTracking");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
      if (workspaceRow.status !== "ACTIVE") {
        throw new ConflictException("Only an active EDIR can cancel a Penalty Fee.");
      }
      await tx.$queryRaw`SELECT edir_obligation_id FROM edir.contribution_obligation WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_obligation_batch_id=${batchId}::uuid FOR UPDATE`;
      const batch = await tx.edirContributionObligation.findMany({
        where: { tenantId, edirWorkspaceId: workspace, edirObligationBatchId: batchId },
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
        select: {
          edirObligationId: true,
          obligationIdentityId: true,
          obligationType: true,
          reason: true,
          amount: true,
          currency: true,
          dueDate: true,
          status: true,
        },
      });
      const original = batch[0];
      if (!original) throw new NotFoundException("This Penalty Fee assignment was not found.");
      if (!["PENALTY", "ACCIDENT", "DONATION", "EVENT", "OTHER"].includes(original.obligationType)) {
        throw new ConflictException("Only one-time fee assignments can be cancelled.");
      }
      if (batch.some((item) => item.obligationType !== original.obligationType)) {
        throw new ConflictException("This Penalty Fee assignment has inconsistent details.");
      }
      if (batch.some((item) => item.status === "CANCELLED" || item.status === "VOID")) {
        throw new ConflictException("This Penalty Fee has already been cancelled.");
      }
      const obligationIds = batch.map((item) => item.edirObligationId);
      const obligationIdentityIds = batch.map((item) => item.obligationIdentityId);
      const allocations = await tx.financePaymentAllocation.count({
        where: { tenantId, obligationIdentityId: { in: obligationIdentityIds } },
      });
      if (
        allocations > 0 ||
        batch.some((item) =>
          ["PAID", "PARTIALLY_PAID", "SETTLED"].includes(item.status),
        )
      ) {
        throw new ConflictException(
          "This Penalty Fee cannot be cancelled because one or more members have already made a payment against it.",
        );
      }
      const pendingRequests = await tx.edirContributionPaymentRequest.count({
        where: { tenantId, edirObligationId: { in: obligationIds }, status: "PENDING" },
      });
      if (pendingRequests > 0) {
        throw new ConflictException(
          "Review pending member payment requests before cancelling this Penalty Fee.",
        );
      }

      await tx.edirContributionObligation.updateMany({
        where: { tenantId, edirWorkspaceId: workspace, edirObligationBatchId: batchId },
        data: { status: "CANCELLED" },
      });
      await tx.edirPenalty.updateMany({
        where: { tenantId, edirObligationId: { in: obligationIds } },
        data: { status: "CANCELLED" },
      });
      await audit(tx, tenantId, actor, "EDIR_OBLIGATION_BATCH", batchId, "EDIR_PENALTY_FEE_CANCELLED", {
        before: {
          status: "OPEN",
          obligationType: original.obligationType,
          reason: original.reason,
          amount: original.amount.toString(),
          currency: original.currency,
          dueDate: dateText(original.dueDate),
          memberCount: batch.length,
        },
        after: { status: "CANCELLED" },
      });
      return { cancelledCount: batch.length };
    });
  }

  /**
   * Remove a member assigned to a one-time fee by mistake. Allowed at any time while
   * the member has paid nothing and has no payment request waiting for review. The
   * unpaid fee is deleted (it holds no money records); the audit log keeps its details.
   */
  removeOneOffMember(headers: Headers, tenant: string, workspace: string, obligationId: string) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId, now, context) => {
      await requireEdirOfficer(tx, context, workspace, now);
      if (!SharedValidation.UuidSchema.safeParse(obligationId).success) throw new NotFoundException("The selected fee is unavailable.");
      await tx.$queryRaw`SELECT edir_obligation_id FROM edir.contribution_obligation WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_obligation_id=${obligationId}::uuid FOR UPDATE`;
      const obligation = await tx.edirContributionObligation.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, edirObligationId: obligationId },
        select: {
          edirObligationId: true, edirObligationBatchId: true, obligationIdentityId: true, obligationType: true, reason: true, amount: true, currency: true, dueDate: true,
          edirMembershipRef: { select: { edirMembershipId: true, userId: true, currentHeadUserId: true, memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } },
        },
      });
      if (!obligation) throw new NotFoundException("The selected fee is unavailable.");
      if (obligation.obligationType === "REGULAR_CONTRIBUTION") throw new ConflictException("Members can only be removed from a one-time fee.");
      const allocations = await tx.financePaymentAllocation.count({ where: { tenantId, obligationIdentityId: obligation.obligationIdentityId } });
      if (allocations) throw new ConflictException("This member has already paid toward this fee, so they can't be removed.");
      const pendingRequest = await tx.edirContributionPaymentRequest.count({ where: { tenantId, edirObligationId: obligationId, status: "PENDING" } });
      if (pendingRequest) throw new ConflictException("This member has a payment request waiting for review. Review it before removing them.");

      const member = obligation.edirMembershipRef;
      const memberName = [member.userRef.givenName, member.userRef.fatherName, member.userRef.grandfatherName].filter(Boolean).join(" ");
      // Reviewed (rejected) payment requests go with the fee; the penalty row and identity have no payments.
      await tx.edirContributionPaymentRequest.deleteMany({ where: { tenantId, edirObligationId: obligationId } });
      await tx.edirPenalty.deleteMany({ where: { tenantId, edirObligationId: obligationId } });
      await tx.edirContributionObligation.delete({ where: { edirObligationId: obligationId } });
      await tx.financeObligationIdentity.delete({ where: { obligationIdentityId: obligation.obligationIdentityId } });

      await audit(tx, tenantId, actor, "EDIR_OBLIGATION_BATCH", obligation.edirObligationBatchId ?? obligationId, "EDIR_ONE_TIME_OBLIGATION_MEMBER_REMOVED", {
        before: {
          member: `#${member.memberNumber} ${memberName}`,
          obligationType: obligation.obligationType,
          reason: obligation.reason,
          amount: obligation.amount.toString(),
          currency: obligation.currency,
          dueDate: dateText(obligation.dueDate),
        },
        after: { status: "Removed (unpaid)" },
      });
      await createInAppNotifications(tx, {
        tenantId, workspaceId: workspace, eventType: "EDIR_PENALTY_FEE_REMOVED",
        userIds: [householdAccountId(member)],
        payload: { amount: obligation.amount.toString(), obligationType: obligation.obligationType, reason: obligation.reason, dueDate: dateText(obligation.dueDate), workspaceName: (await ownedWorkspace(tx, tenantId, workspace)).name },
        now,
      });
      return { obligationId, removed: true };
    });
  }

  recordPayment(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId, now) => {
      const parsed = EdirValidation.ContributionPaymentCreate.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the payment fields.");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const obligation = await tx.edirContributionObligation.findFirst({
        where: { tenantId, edirObligationId: parsed.data.obligationId, edirMembershipId: parsed.data.membershipId, edirMembershipRef: { is: { edirWorkspaceId: workspace } } },
        include: { obligationIdentityRef: { include: { financepaymentallocationByObligationIdentityId: { include: { paymentRef: { select: { amount: true, status: true } } } } } } },
      });
      if (!obligation) throw new NotFoundException("The selected obligation is unavailable for this member.");
      if (obligation.status === "CANCELLED" || obligation.status === "VOID") {
        throw new ConflictException("This obligation has been cancelled and cannot receive a payment.");
      }
      if (["PENALTY", "REGULAR_CONTRIBUTION"].includes(obligation.obligationType))
        await assertEdirFeature(tx, tenantId, workspace, "penaltyAndRegularFeeTracking");
      const pendingRequest = await tx.edirContributionPaymentRequest.findFirst({ where: { tenantId, edirObligationId: obligation.edirObligationId, status: "PENDING" }, select: { requestId: true } });
      if (pendingRequest) throw new ConflictException("Review the member's pending payment request before recording another payment.");
      const { outstanding } = paymentBalance(obligation.amount, obligation.obligationIdentityRef.financepaymentallocationByObligationIdentityId);
      const paymentAmount = new Prisma.Decimal(parsed.data.amount);
      const settled = validateInstallment(paymentAmount, outstanding, { paid: "This obligation is already fully paid.", exceeds: "Payment cannot exceed the obligation's outstanding balance." });
      const member = await tx.edirMembership.findFirstOrThrow({ where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: parsed.data.membershipId }, select: { userId: true, currentHeadUserId: true, memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } });
      const paidAt = new Date(parsed.data.paidAt);
      const paymentId = await recordPayment(tx, tenantId, {
        payerUserId: member.userId,
        amount: paymentAmount,
        currency: parsed.data.currency,
        paymentMethod: parsed.data.paymentMethod,
        paidAt,
        externalReference: parsed.data.externalReference || null,
        recordedByUserId: actor,
      });
      await allocatePayment(tx, tenantId, paymentId, [
        { obligationIdentityId: obligation.obligationIdentityId, allocatedAmount: paymentAmount },
      ]);
      if (parsed.data.evidenceFileId) await attachPaymentEvidence(tx, tenantId, paymentId, parsed.data.evidenceFileId, actor);
      if (settled) await tx.edirContributionObligation.update({ where: { edirObligationId: obligation.edirObligationId }, data: { status: "PAID" } });
      if (obligation.obligationType === "PENALTY") await tx.edirPenalty.updateMany({ where: { tenantId, edirObligationId: obligation.edirObligationId }, data: { status: settled ? "PAID" : "PARTIALLY_PAID" } });
      const memberName = [member.userRef.givenName, member.userRef.fatherName, member.userRef.grandfatherName].filter(Boolean).join(" ");
      const paymentAction = obligation.obligationType === "PENALTY"
        ? "EDIR_PENALTY_FEE_PAYMENT_RECORDED"
        : obligation.obligationType === "REGULAR_CONTRIBUTION"
          ? "EDIR_CONTRIBUTION_PAYMENT_RECORDED"
          : "EDIR_OBLIGATION_PAYMENT_RECORDED";
      await audit(tx, tenantId, actor, "FINANCE_PAYMENT", paymentId, paymentAction, {
        Member: memberName,
        "Member index": member.memberNumber,
        "Payment type": obligation.obligationType.replaceAll("_", " "),
        Obligation: obligation.reason || obligation.obligationType.replaceAll("_", " "),
        Amount: `${paymentAmount.toFixed(2)} ${obligation.currency}`,
        "Total obligation": `${obligation.amount.toFixed(2)} ${obligation.currency}`,
        "Payment status": settled ? "Paid" : "Partially paid",
        "Remaining amount": `${outstanding.minus(paymentAmount).toFixed(2)} ${obligation.currency}`,
        "Payment method": parsed.data.paymentMethod,
        "Paid at": paidAt.toISOString(),
        "External reference": parsed.data.externalReference || null,
      });
      // SMS: notify the member their payment was recorded.
      const paidMember = await tx.platformUserAccount.findFirst({
        where: { userId: householdAccountId(member), accountStatus: "ACTIVE", phone: { not: null } },
        select: { userId: true, phone: true },
      });
      if (paidMember?.phone) {
        await queueSms(tx, {
          tenantId, sourceDomain: "EDIR", edirWorkspaceId: workspace,
          sourceEntityType: "FINANCE_PAYMENT", sourceEntityId: paymentId,
          eventType: "EDIR_CONTRIBUTION_PAYMENT_RECORDED", subject: "EDIR payment recorded",
          message: paymentSmsText("recorded", paymentAmount.toString(), obligation.currency),
          recipients: [{ userId: paidMember.userId, phone: paidMember.phone, roleContext: "EDIR_MEMBER" }],
          templateCode: "EDIR_PAYMENT_RECORDED",
          templateVariables: { amount: paymentAmount.toFixed(2), currency: obligation.currency },
          createdByUserId: actor,
        });
      }
      await createInAppNotifications(tx, { tenantId, workspaceId: workspace, eventType: "EDIR_PAYMENT_RECORDED", userIds: [householdAccountId(member)], payload: { paymentId, amount: paymentAmount.toString(), obligationType: obligation.obligationType, settled, remaining: outstanding.minus(paymentAmount).toString(), paidAt: paidAt.toISOString() }, now });
      return { paymentId, obligationId: obligation.edirObligationId, amount: paymentAmount.toString(), paidAt: paidAt.toISOString(), settled };
    });
  }

  async materialize(tx: Prisma.TransactionClient, tenantId: string, workspace: string, actor: string, now: Date) {
    const lockedWorkspace = await tx.$queryRaw<{ edir_workspace_id: string }[]>`
      SELECT edir_workspace_id
      FROM edir.workspace
      WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid
      FOR UPDATE
    `;
    // The scheduler may have discovered this workspace just before it was
    // deleted. In that case there is nothing left to materialize.
    if (lockedWorkspace.length === 0) return 0;
    const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
    if (workspaceRow.status !== "ACTIVE") return 0;
    // The scheduler bypasses user request authorization. Keep it from creating
    // contribution obligations while the EDIR is read-only after plan expiry;
    // pending advance receipts will be allocated on the next run after renewal.
    const subscription = await edirSubscriptionPeriod(tx, tenantId, workspace, now);
    if (subscription?.expired) return 0;
    // Regular contribution obligations are generated at the configured collection
    // time in Ethiopia, matching the reminder scheduler below.
    const today = addisDayStart(now);
    const schedules = await tx.edirContributionSchedule.findMany({ where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { lte: today } }, orderBy: { effectiveFrom: "asc" } });
    const memberships = await tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE", joinDate: { lte: today } }, select: { edirMembershipId: true, joinDate: true } });
    const rules = await tx.edirRuleVersion.findMany({ where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { lte: now } }, orderBy: { effectiveFrom: "asc" } });
    let created = 0;
    let advancePaymentsApplied = 0;
    const generatedPeriods = new Set<string>();
    for (const version of schedules) {
      const schedule = scheduleValue(version);
      const anchor = utcDayStart(new Date(`${schedule.firstDueDate}T00:00:00.000Z`));
      const endExclusive = version.effectiveTo ? utcDayStart(version.effectiveTo) : null;
      const periods: { start: Date; end: Date }[] = [];
      for (let ordinal = 0; ordinal < 2400; ordinal++) {
        const periodStart = addInterval(anchor, ordinal, schedule.interval, schedule.customIntervalDays);
        if (periodStart > today || (endExclusive && periodStart >= endExclusive)) break;
        const collectionAt = new Date(`${dateText(periodStart)}T${schedule.collectionTime}:00+03:00`);
        if (collectionAt > now) break;
        const nextStart = addInterval(anchor, ordinal + 1, schedule.interval, schedule.customIntervalDays);
        periods.push({ start: periodStart, end: new Date(nextStart.getTime() - 86_400_000) });
      }
      if (!periods.length || !memberships.length) continue;
      const periodStarts = periods.map(({ start }) => start);
      const existing = await tx.edirContributionObligation.findMany({
        where: { tenantId, edirContributionScheduleId: version.scheduleId, obligationType: "REGULAR_CONTRIBUTION", periodStart: { in: periodStarts } },
        select: { edirMembershipId: true, periodStart: true, createdAt: true },
      });
      const existingKeys = new Set(existing.map((row) => `${row.edirMembershipId}:${dateText(row.periodStart)}`));
      // An early admin generation reserves that collection date for the whole
      // schedule period. The due-date scheduler must not fill it with a second
      // batch, including members who were not eligible at early-generation time.
      const earlyGeneratedPeriods = new Set(existing
        .filter((row) => row.periodStart && row.createdAt < row.periodStart)
        .map((row) => dateText(row.periodStart)!));
      const identities: { obligationIdentityId: string; tenantId: string; domain: string; obligationType: string; status: string; createdAt: Date }[] = [];
      const obligations: { edirObligationId: string; obligationIdentityId: string; tenantId: string; edirWorkspaceId: string; edirMembershipId: string; edirRuleVersionId: string; edirContributionScheduleId: string; obligationType: string; reason: string; periodStart: Date; periodEnd: Date; dueDate: Date; amount: Prisma.Decimal; currency: string; status: string; createdAt: Date }[] = [];
      for (const member of memberships) {
        for (const period of periods) {
          if (earlyGeneratedPeriods.has(dateText(period.start)!)) continue;
          if (utcDayStart(member.joinDate) > period.start || existingKeys.has(`${member.edirMembershipId}:${dateText(period.start)}`)) continue;
          const rule = rules.filter((candidate) => candidate.effectiveFrom <= period.start && (!candidate.effectiveTo || candidate.effectiveTo > period.start)).at(-1);
          if (!rule) continue;
          const identityId = randomUUID();
          identities.push({ obligationIdentityId: identityId, tenantId, domain: "EDIR", obligationType: "REGULAR_CONTRIBUTION", status: "ACTIVE", createdAt: now });
          const intervalDescription = schedule.interval === "CUSTOM" ? `every ${schedule.customIntervalDays} days` : schedule.interval.toLowerCase();
          obligations.push({ edirObligationId: randomUUID(), obligationIdentityId: identityId, tenantId, edirWorkspaceId: workspace, edirMembershipId: member.edirMembershipId, edirRuleVersionId: rule.edirRuleVersionId, edirContributionScheduleId: version.scheduleId, obligationType: "REGULAR_CONTRIBUTION", reason: `Scheduled ${intervalDescription} contribution`, periodStart: period.start, periodEnd: period.end, dueDate: period.start, amount: new Prisma.Decimal(schedule.amount), currency: schedule.currency, status: "OPEN", createdAt: now });
        }
      }
      for (let offset = 0; offset < identities.length; offset += 500) {
        await tx.financeObligationIdentity.createMany({ data: identities.slice(offset, offset + 500) });
        await tx.edirContributionObligation.createMany({ data: obligations.slice(offset, offset + 500) });
      }
      for (const period of obligations) generatedPeriods.add(dateText(period.periodStart)!);
      for (const period of periods) advancePaymentsApplied += await this.applyAdvancePayments(tx, tenantId, workspace, version.scheduleId, period.start, now);
      created += obligations.length;
    }
    if (created || advancePaymentsApplied) await audit(tx, tenantId, actor, "EDIR_WORKSPACE", workspace, "EDIR_RECURRING_CONTRIBUTIONS_GENERATED", {
      generation: "AUTOMATIC",
      generatedPeriodCount: generatedPeriods.size,
      generatedPeriods: [...generatedPeriods].sort(),
      createdCount: created,
      advancePaymentsApplied,
    });
    return created;
  }

  async queueDueReminders(tx: Prisma.TransactionClient, tenantId: string, workspace: string, actor: string, now: Date) {
    const workspaceRow = await tx.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspace }, select: { name: true, status: true } });
    if (!workspaceRow || workspaceRow.status !== "ACTIVE") return 0;
    // Collection dates and times follow Ethiopia's UTC+03:00 calendar.
    const today = addisDayStart(now);
    const schedules = await tx.edirContributionSchedule.findMany({ where: { tenantId, edirWorkspaceId: workspace, effectiveFrom: { lte: today } }, orderBy: { effectiveFrom: "asc" } });
    const inAppRecipients = await householdHeadContacts(tx, { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE" });
    let queued = 0;
    for (const version of schedules) {
      const schedule = scheduleValue(version);
      const anchor = utcDayStart(new Date(`${schedule.firstDueDate}T00:00:00.000Z`));
      const endExclusive = version.effectiveTo ? utcDayStart(version.effectiveTo) : null;
      for (let ordinal = 0; ordinal < 2400; ordinal++) {
        const periodStart = addInterval(anchor, ordinal, schedule.interval, schedule.customIntervalDays);
        if (periodStart > today || (endExclusive && periodStart >= endExclusive)) break;
        const reminderDate = utcDayStart(new Date(periodStart.getTime() + 2 * 24 * 60 * 60 * 1000));
        if (reminderDate > today) continue;
        if (reminderDate < today) continue;
        const scheduledAt = new Date(`${dateText(reminderDate)}T${schedule.collectionTime}:00+03:00`);
        if (scheduledAt > now) break;
        const unpaid = await tx.$queryRaw<Array<{ userId: string; phone: string | null; outstanding: string }>>`
          SELECT u.user_id AS "userId", u.phone AS phone,
            GREATEST(ob.amount - COALESCE(paid.amount, 0), 0)::numeric(19,2)::text AS outstanding
          FROM edir.contribution_obligation ob
          JOIN edir.membership m ON m.edir_membership_id = ob.edir_membership_id
            AND m.tenant_id = ob.tenant_id AND m.current_status = 'ACTIVE'
          JOIN platform.user_account u ON u.user_id = COALESCE(m.current_head_user_id, m.user_id)
            AND u.account_status = 'ACTIVE'
          LEFT JOIN LATERAL (
            SELECT sum(a.allocated_amount) AS amount
            FROM finance.payment_allocation a
            JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = a.tenant_id
            WHERE a.tenant_id = ob.tenant_id AND a.obligation_identity_id = ob.obligation_identity_id
              AND p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
          ) paid ON true
          WHERE ob.tenant_id = ${tenantId}::uuid
            AND ob.edir_workspace_id = ${workspace}::uuid
            AND ob.edir_contribution_schedule_id = ${version.scheduleId}::uuid
            AND ob.due_date = ${periodStart}::date
            AND ob.status NOT IN ('CANCELLED','VOID','SETTLED','PAID','WAIVED')
            AND ob.amount > COALESCE(paid.amount, 0)
            AND NOT EXISTS (
              SELECT 1 FROM edir.contribution_payment_request request
              WHERE request.tenant_id = ob.tenant_id AND request.edir_obligation_id = ob.edir_obligation_id
                AND request.status = 'PENDING'
            )`;
        if (!unpaid.length) continue;
        const marker = await tx.edirContributionReminder.createMany({
          data: [{ tenantId, edirWorkspaceId: workspace, scheduleId: version.scheduleId, periodStart }],
          skipDuplicates: true,
        });
        if (marker.count === 0) continue;
        const byBalance = new Map<string, typeof unpaid>();
        for (const recipient of unpaid) byBalance.set(recipient.outstanding, [...(byBalance.get(recipient.outstanding) ?? []), recipient]);
        for (const [outstanding, recipients] of byBalance) {
          const smsRecipients = recipients.filter((recipient): recipient is { userId: string; phone: string; outstanding: string } => !!recipient.phone);
          if (!smsRecipients.length) continue;
          const fallbackMessage = `Reminder: your EDIR contribution due ${dateText(periodStart)} is still unpaid. Amount: ${schedule.currency} ${outstanding}.`;
          const message = await renderSmsTemplate(tx, "EDIR_CONTRIBUTION_DUE_REMINDER", fallbackMessage, {
            workspaceName: workspaceRow.name, amount: outstanding, currency: schedule.currency, dueDate: dateText(periodStart),
          });
          const communication = await tx.commsCommunicationEvent.create({ data: {
            tenantId,
            sourceDomain: "EDIR",
            sourceEntityType: "EDIR_CONTRIBUTION_SCHEDULE",
            sourceEntityId: version.scheduleId,
            eventType: "EDIR_CONTRIBUTION_DUE_REMINDER",
            subject: `EDIR contribution due: ${workspaceRow.name}`,
            contentPayload: { message, workspaceName: workspaceRow.name, amount: outstanding, currency: schedule.currency, dueDate: dateText(periodStart), reminderDate: dateText(reminderDate), collectionTime: schedule.collectionTime, timezone: "Africa/Addis_Ababa", scheduledAt: scheduledAt.toISOString() } as Prisma.InputJsonValue,
          status: "QUEUED",
            createdByUserId: actor,
          } });
          const snapshots = await tx.commsRecipientSnapshot.createManyAndReturn({
            data: smsRecipients.map(({ userId, phone }) => ({ tenantId, communicationEventId: communication.communicationEventId, userId, addressValue: phone, recipientRoleContext: "EDIR_MEMBER" })),
            select: { recipientSnapshotId: true },
          });
          await queueEdirSms(tx, tenantId, workspace, snapshots.map(({ recipientSnapshotId }) => recipientSnapshotId), now);
          queued += smsRecipients.length;
        }
        await createInAppNotifications(tx, { tenantId, workspaceId: workspace, eventType: "EDIR_CONTRIBUTION_DUE_REMINDER", userIds: inAppRecipients.map(({ userId }) => userId), payload: { workspaceName: workspaceRow.name, amount: schedule.amount, currency: schedule.currency, dueDate: dateText(periodStart), reminderDate: dateText(reminderDate), collectionTime: schedule.collectionTime }, now });
      }
    }
    return queued;
  }
}
