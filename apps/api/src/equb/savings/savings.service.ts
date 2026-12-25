import { randomUUID } from "node:crypto";
import { addisCalendarDate } from "../../bootstrap/time.js";
import { enrichAuditContext } from "../../bootstrap/audit-helpers.js";
import {
  createInAppNotifications,
  equbParticipantUserIds,
} from "../../platform/notifications/in-app.js";
import { notifyPlatformAdmins } from "../../platform/notifications/platform-notifications.js";
import { notifyPlatformAdminsBySms } from "../../platform/notifications/platform-admin-sms.js";
import { assertEqubCycleMembership } from "../workspace/cycle-access.js";
import { selectedEqubBankAccount } from "./bank-account.js";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import {
  withTenantTransaction,
  Prisma,
  type TenantTransaction,
} from "@biquedir/database";
import { EqubValidation, SharedValidation } from "@biquedir/validation";
import type { EqubContracts } from "@biquedir/contracts";
import {
  recordPayment,
  allocatePayment,
} from "../../finance/payment-recording.js";
import { queueSms } from "../../comms/emit-sms.js";
import { createEqubRoundInstallments } from "../../platform/subscription-plans/subscription-assignment.js";
import {
  AuthenticationRequiredError,
  resolveAuthorizedRequest,
} from "../../platform/identity-access/authenticated-request.js";

const ACTIVE_PAYMENT = Prisma.sql`pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')`;
const LIVE_OBLIGATION = ["CANCELLED", "VOID"];
const DEFAULT_METHODS = [...EqubValidation.SavingPaymentMethods];

type RoundRow = {
  obligationId: string;
  roundNo: number | null;
  dueDate: string | null;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  currency: string;
  status: string;
};

type MemberRow = {
  cycleParticipationId: string;
  userId: string;
  personName: string | null;
  phone: string | null;
  participationNo: number;
  positions: string | null;
  contributionFraction: string;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  roundsTotal: number;
  roundsPaid: number;
  roundsMissed: number;
  pendingRequests: number;
  totalCount: number;
};

type PaymentRow = {
  paymentId: string;
  amount: string;
  currency: string;
  paymentMethod: string;
  paidAt: string;
  externalReference: string | null;
  bankAccountId: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
  status: string;
  payerUserId: string | null;
  payerName: string | null;
  recordedByName: string | null;
  recordedByUserId: string | null;
  allocationsJson: string | null;
};

export class EqubSavingsService {
  /* ------------------------------------------------------------- plumbing */

  private async operation<T>(
    headers: Headers,
    tenantId: string,
    permissionCode: string,
    workspaceId: string,
    work: (tx: TenantTransaction, tenant: string, actor: string) => Promise<T>,
  ): Promise<T> {
    const now = new Date();
    const request = {
      permissionCode,
      domainScope: "EQUB" as const,
      productCode: "EQUB" as const,
      resourceType: "EQUB_WORKSPACE",
      resourceId: workspaceId,
    };
    try {
      const resolved = await resolveAuthorizedRequest(
        headers,
        tenantId,
        request,
        now,
      );
      return await withTenantTransaction(
        resolved.tenant.tenantId,
        async (tx) => {
          const user = await tx.platformUserAccount.findUnique({
            where: { userId: resolved.tenant.userId },
            select: { accountStatus: true, authUserId: true },
          });
          const tenant = await tx.platformTenant.findFirst({
            where: {
              tenantId: resolved.tenant.tenantId,
              lifecycleStatus: "ACTIVE",
            },
            select: { tenantId: true },
          });
          if (
            !tenant ||
            user?.accountStatus !== "ACTIVE" ||
            user.authUserId !== resolved.authUserId
          )
            throw new Permissions.AuthorizationDeniedError();
          await Authorization.authorizeTenantOperation(
            resolved.tenant,
            request,
            now,
            tx,
          );
          if (!SharedValidation.UuidSchema.safeParse(workspaceId).success)
            throw new BadRequestException();
          const workspace = await tx.equbWorkspace.findFirst({
            where: { tenantId: tenant.tenantId, equbWorkspaceId: workspaceId },
            select: { status: true },
          });
          if (!workspace || workspace.status === "DECOMMISSIONED")
            throw new NotFoundException();
          // Make the workspace available to the audit trail, so saving/collection events
          // carry workspaceId and surface in the workspace audit log (they are filtered by it).
          await tx.$executeRaw`SELECT set_config('app.equb_workspace_id', ${workspaceId}, true)`;
          return work(tx, tenant.tenantId, resolved.tenant.userId);
        },
      );
    } catch (error) {
      if (error instanceof AuthenticationRequiredError)
        throw new UnauthorizedException();
      if (
        error instanceof Permissions.AuthorizationDeniedError ||
        error instanceof TenantContext.TenantContextResolutionError
      )
        throw new ForbiddenException();
      throw error;
    }
  }

  private async audit(
    tx: TenantTransaction,
    tenantId: string,
    actor: string,
    resourceId: string,
    action: string,
    contextJson: Prisma.InputJsonObject = {},
  ) {
    // The audit log is filtered by contextJson.workspaceId, so every saving/collection
    // event must carry it — read from the workspace set on the operation's transaction.
    const configured = await tx.$queryRaw<
      Array<{ workspaceId: string | null }>
    >`
      SELECT NULLIF(current_setting('app.equb_workspace_id', true), '') AS "workspaceId"
    `;
    const workspaceId = configured[0]?.workspaceId;
    return tx.auditAuditEvent.create({
      data: {
        tenantId,
        actorUserId: actor,
        effectiveActorUserId: actor,
        domain: "EQUB",
        resourceType: "EQUB_SAVING",
        resourceId,
        action,
        correlationId: randomUUID(),
        contextJson: enrichAuditContext({
          ...(workspaceId ? { workspaceId } : {}),
          ...contextJson,
        }),
      },
    });
  }

  /** Cycle row plus the saving rules we need, without the full contract shape. */
  private async cycleRules(
    tx: TenantTransaction,
    tenant: string,
    workspaceId: string,
    cycleId: string,
  ) {
    if (!SharedValidation.UuidSchema.safeParse(cycleId).success)
      throw new BadRequestException();
    const cycle = await tx.equbCycle.findFirst({
      where: {
        tenantId: tenant,
        equbWorkspaceId: workspaceId,
        equbCycleId: cycleId,
      },
      select: {
        equbCycleId: true,
        name: true,
        lifecycleStatus: true,
        startsOn: true,
      },
    });
    if (!cycle) throw new NotFoundException();
    const snapshot = await tx.equbCycleRuleSnapshot.findFirst({
      where: { tenantId: tenant, equbCycleId: cycleId },
      orderBy: { versionNo: "desc" },
      select: { rulePayload: true },
    });
    if (!snapshot)
      throw new ConflictException("Cycle has no configuration snapshot.");
    const parsed = EqubValidation.RulesSchema.safeParse(snapshot.rulePayload);
    if (!parsed.success)
      throw new ConflictException("Saved cycle configuration is invalid.");
    return { cycle, rules: parsed.data };
  }

  private intervalDays(rules: {
    frequencyCode: string;
    frequencyIntervalDays?: number;
  }) {
    return (
      rules.frequencyIntervalDays ??
      EqubValidation.FrequencyIntervalDays[rules.frequencyCode] ??
      30
    );
  }

  /* --------------------------------------------------- schedule generation */

  /**
   * Create the per-round saving obligations for every active position.
   * Rounds equal the active position count: each position wins exactly one round.
   * A position's amount is the base saving times its own fraction plus its
   * share holders' fractions, so a shared position still owes one full saving.
   */
  /**
   * The additional expense ("hospitality"/"Additional Expense" from setup) charged alongside a
   * saving round. It is its own obligation so a member can pay it together with the saving, yet it
   * stays out of the pot and the draw eligibility (which read only the saving schedule item) and is
   * booked as cycle income. No charge is created when the cycle sets no additional amount.
   */
  private async createAdditionalCharge(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    cycleParticipationId: string,
    equbObligationId: string,
    rules: { hospitalityContribution?: string; currency: string },
  ) {
    if (!rules.hospitalityContribution) return;
    const amount = new Prisma.Decimal(rules.hospitalityContribution);
    if (amount.lessThanOrEqualTo(0)) return;
    const identity = await tx.financeObligationIdentity.create({
      data: {
        tenantId: tenant,
        domain: "EQUB",
        obligationType: "EQUB_ADDITIONAL",
        status: "ACTIVE",
      },
      select: { obligationIdentityId: true },
    });
    await tx.equbAdditionalContribution.create({
      data: {
        obligationIdentityId: identity.obligationIdentityId,
        tenantId: tenant,
        equbCycleId: cycleId,
        cycleParticipationId,
        equbObligationId,
        amount,
        currency: rules.currency,
        status: "OUTSTANDING",
      },
    });
  }

  private async generateRounds(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    rules: {
      contributionAmount: string;
      currency: string;
      frequencyCode: string;
      frequencyIntervalDays?: number;
      hospitalityContribution?: string;
    },
    startsOn: Date | null,
  ) {
    const positions = await tx.$queryRaw<
      Array<{
        cycleParticipationId: string;
        participationNo: number;
        weight: string;
      }>
    >`
      SELECT cp.cycle_participation_id AS "cycleParticipationId",
        cp.participation_no AS "participationNo",
        (cp.contribution_fraction + COALESCE((
          SELECT sum(ccp.contribution_fraction) FROM equb.position_share_holder ccp
          WHERE ccp.primary_participation_id = cp.cycle_participation_id AND ccp.current_status = 'ACTIVE'
        ), 0))::text AS weight
      FROM equb.cycle_participation cp
      WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
        AND cp.current_status = 'ACTIVE'
      ORDER BY cp.participation_no ASC`;
    if (!positions.length)
      throw new ConflictException(
        "Enrol at least one member before opening saving records.",
      );

    // One full saving earns one position, so every position owes exactly the base
    // saving and its shares must already add up to one. Refuse rather than quietly
    // bill a position that is only part assigned.
    const broken = positions.filter(
      (row) => !EqubValidation.positionSharesComplete(Number(row.weight)),
    );
    if (broken.length)
      throw new ConflictException(
        `These positions are not fully shared out yet: ${broken.map((row) => row.participationNo).join(", ")}. Each position's shares must add up to one full saving.`,
      );

    // One round is opened at a time, so a collector only ever sees rounds they
    // have actually started collecting. A cycle cannot hold more rounds than
    // positions, since each position wins exactly one round.
    const roundCapacity = positions.length;
    const highest = await tx.equbContributionScheduleItem.aggregate({
      where: { tenantId: tenant, equbCycleId: cycleId },
      _max: { dueSessionNo: true },
    });
    const round = (highest._max.dueSessionNo ?? 0) + 1;
    if (round > roundCapacity)
      throw new ConflictException(
        `This cycle runs for ${roundCapacity} round${roundCapacity === 1 ? "" : "s"}, one for each position, and they are all open.`,
      );
    // One round runs at a time: the next round only opens after the current one has a
    // winner drawn, so collection and the draw stay in step round by round.
    if (round > 1) {
      const [previous] = await tx.$queryRaw<Array<{ drawn: boolean }>>`
        SELECT EXISTS (
          SELECT 1 FROM equb.payout
          WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
            AND period = ${round - 1} AND winner_position IS NOT NULL
            AND status IN ('SELECTED', 'AUTHORIZED', 'FULFILLED')
        ) AS drawn`;
      if (!previous?.drawn)
        throw new ConflictException(
          "Draw the current round's winner before opening the next round.",
        );
    }

    const amount = new Prisma.Decimal(rules.contributionAmount);
    const interval = this.intervalDays(rules);
    const start = startsOn ? new Date(startsOn) : new Date();
    const due = new Date(start);
    due.setUTCDate(due.getUTCDate() + (round - 1) * interval);

    // A position must never get two schedule items for the same round (that is what shows as
    // "2, 2" on the collection page and doubles the amount owed). Skip any position that
    // already has a live item for this round, so re-opening is harmless.
    const alreadyForRound = new Set(
      (
        await tx.equbContributionScheduleItem.findMany({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            dueSessionNo: round,
            status: { notIn: ["CANCELLED", "VOID"] },
          },
          select: { cycleParticipationId: true },
        })
      ).map((row) => row.cycleParticipationId),
    );

    let created = 0;
    for (const position of positions) {
      if (alreadyForRound.has(position.cycleParticipationId)) continue;
      const identity = await tx.financeObligationIdentity.create({
        data: {
          tenantId: tenant,
          domain: "EQUB",
          obligationType: "EQUB_SAVING",
          status: "ACTIVE",
        },
        select: { obligationIdentityId: true },
      });
      const scheduleItem = await tx.equbContributionScheduleItem.create({
        data: {
          obligationIdentityId: identity.obligationIdentityId,
          tenantId: tenant,
          cycleParticipationId: position.cycleParticipationId,
          equbCycleId: cycleId,
          dueSessionNo: round,
          dueDate: due,
          amount,
          currency: rules.currency,
          status: "PENDING",
        },
        select: { equbObligationId: true },
      });
      await this.createAdditionalCharge(
        tx,
        tenant,
        cycleId,
        position.cycleParticipationId,
        scheduleItem.equbObligationId,
        rules,
      );
      created += 1;
    }
    const advances = await tx.$queryRaw<
      Array<{
        advanceRoundPaymentId: string;
        cycleParticipationId: string;
        paymentId: string;
        amount: string;
        additionalAmount: string;
      }>
    >`
      SELECT advance_round_payment_id AS "advanceRoundPaymentId",
        cycle_participation_id AS "cycleParticipationId", payment_id AS "paymentId",
        amount::text AS amount, additional_amount::text AS "additionalAmount"
      FROM equb.advance_round_payment
      WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
        AND round_no = ${round} AND status = 'PENDING'`;
    if (advances.length) {
      const scheduleItems = await tx.equbContributionScheduleItem.findMany({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          dueSessionNo: round,
          cycleParticipationId: {
            in: advances.map((item) => item.cycleParticipationId),
          },
          status: { notIn: ["CANCELLED", "VOID"] },
        },
        select: {
          cycleParticipationId: true,
          obligationIdentityId: true,
          amount: true,
          equbObligationId: true,
        },
      });
      const scheduleByParticipation = new Map(
        scheduleItems.map((item) => [item.cycleParticipationId, item]),
      );
      for (const advance of advances) {
        const schedule = scheduleByParticipation.get(
          advance.cycleParticipationId,
        );
        if (!schedule)
          throw new ConflictException(
            "A saved future payment does not match the new round amount. Review it before opening this round.",
          );
        const additional = await tx.equbAdditionalContribution.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            equbObligationId: schedule.equbObligationId,
            status: { not: "VOID" },
          },
          select: {
            additionalContributionId: true,
            obligationIdentityId: true,
            amount: true,
          },
        });
        const savingAmount = new Prisma.Decimal(schedule.amount);
        const additionalAmount = new Prisma.Decimal(advance.additionalAmount);
        const roundAdditionalAmount = new Prisma.Decimal(
          additional?.amount ?? 0,
        );
        const paidAmount = new Prisma.Decimal(advance.amount);
        if (
          !paidAmount.equals(savingAmount.plus(additionalAmount)) ||
          !additionalAmount.equals(roundAdditionalAmount)
        )
          throw new ConflictException(
            "A saved future payment does not match the new round amount. Review it before opening this round.",
          );
        await allocatePayment(tx, tenant, advance.paymentId, [
          {
            obligationIdentityId: schedule.obligationIdentityId,
            allocatedAmount: savingAmount,
          },
          ...(additionalAmount.greaterThan(0) && additional
            ? [
                {
                  obligationIdentityId: additional.obligationIdentityId,
                  allocatedAmount: additionalAmount,
                },
              ]
            : []),
        ]);
        await tx.equbAdvanceRoundPayment.update({
          where: { advanceRoundPaymentId: advance.advanceRoundPaymentId },
          data: { status: "APPLIED", appliedAt: new Date() },
        });
        await tx.equbContributionScheduleItem.update({
          where: { equbObligationId: schedule.equbObligationId },
          data: { status: "PAID" },
        });
        if (additionalAmount.greaterThan(0) && additional)
          await tx.equbAdditionalContribution.update({
            where: {
              additionalContributionId: additional.additionalContributionId,
            },
            data: { status: "PAID" },
          });
      }
    }
    return {
      created,
      round,
      roundCapacity,
      amount: amount.toString(),
      dueDate: due.toISOString().slice(0, 10),
    };
  }

  /**
   * Removes a round opened by mistake. Only money already recorded blocks it, and
   * only the newest round can go, which keeps round numbers contiguous so nothing
   * a member has already seen gets renumbered underneath them.
   */
  removeRound(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    roundNo: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_RECORD",
      workspaceId,
      async (tx, tenant, actor) => {
        const round = Number(roundNo);
        if (!Number.isInteger(round) || round < 1)
          throw new BadRequestException("Invalid round.");
        await this.cycleRules(tx, tenant, workspaceId, cycleId);

        const highest = await tx.equbContributionScheduleItem.aggregate({
          where: { tenantId: tenant, equbCycleId: cycleId },
          _max: { dueSessionNo: true },
        });
        if (highest._max.dueSessionNo !== round)
          throw new ConflictException(
            `Only the newest round can be removed, which is round ${highest._max.dueSessionNo}.`,
          );

        const items = await tx.equbContributionScheduleItem.findMany({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            dueSessionNo: round,
          },
          select: { equbObligationId: true, obligationIdentityId: true },
        });
        if (!items.length) throw new NotFoundException();

        const identityIds = items.map((row) => row.obligationIdentityId);
        const recorded = await tx.$queryRaw<Array<{ total: string }>>`
        SELECT COALESCE(sum(a.allocated_amount), 0)::text AS total
        FROM finance.payment_allocation a
        JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
        WHERE a.tenant_id = ${tenant}::uuid
          AND a.obligation_identity_id = ANY(${identityIds}::uuid[]) AND ${ACTIVE_PAYMENT}`;
        if (new Prisma.Decimal(recorded[0]?.total ?? 0).greaterThan(0))
          throw new ConflictException(
            "Money is already recorded against this round, so it cannot be removed.",
          );

        // A member's reported payment is their record, so removing the round would destroy
        // it. The round only goes while every member in it is still unpaid.
        const obligationIds = items.map((row) => row.equbObligationId);
        const reported = await tx.$queryRaw<Array<{ total: number }>>`
        SELECT count(DISTINCT r.request_id)::int AS total
        FROM equb.saving_payment_request r
        CROSS JOIN LATERAL jsonb_array_elements(r.allocations_json) alloc
        WHERE r.tenant_id = ${tenant}::uuid AND r.equb_cycle_id = ${cycleId}::uuid
          AND r.status = 'PENDING' AND alloc->>'obligationId' = ANY(${obligationIds}::text[])`;
        if ((reported[0]?.total ?? 0) > 0)
          throw new ConflictException(
            "A member has reported a payment for this round and it is still awaiting approval, so the round cannot be removed. Decide on that report first.",
          );

        // Penalties and the additional charge hang off the round, so they go with it. Their own
        // obligation identities are removed too, after the rows that reference them.
        const additionals = await tx.equbAdditionalContribution.findMany({
          where: { tenantId: tenant, equbObligationId: { in: obligationIds } },
          select: { obligationIdentityId: true },
        });
        await tx.equbSavingPenalty.deleteMany({
          where: { tenantId: tenant, equbObligationId: { in: obligationIds } },
        });
        await tx.equbAdditionalContribution.deleteMany({
          where: { tenantId: tenant, equbObligationId: { in: obligationIds } },
        });
        await tx.equbContributionScheduleItem.deleteMany({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            dueSessionNo: round,
          },
        });
        await tx.financeObligationIdentity.deleteMany({
          where: {
            obligationIdentityId: {
              in: [
                ...identityIds,
                ...additionals.map((row) => row.obligationIdentityId),
              ],
            },
          },
        });
        await this.audit(
          tx,
          tenant,
          actor,
          cycleId,
          "EQUB_SAVING_ROUND_REMOVED",
          { round, removed: items.length },
        );
        return { round, removed: items.length };
      },
    );
  }

  private async syncMissingRounds(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    rules: {
      contributionAmount: string;
      currency: string;
      frequencyCode: string;
      frequencyIntervalDays?: number;
      hospitalityContribution?: string;
    },
    startsOn: Date | null,
    /** Fill gaps in rounds that are already open, without opening later ones. */
    openRoundsOnly = false,
  ) {
    const existingSchedule = await tx.equbContributionScheduleItem.findMany({
      where: {
        tenantId: tenant,
        equbCycleId: cycleId,
        status: { notIn: ["CANCELLED", "VOID"] },
      },
      select: { dueSessionNo: true, dueDate: true },
      orderBy: { dueSessionNo: "asc" },
    });

    if (existingSchedule.length === 0) return;

    const roundDueDates = new Map<number, Date>();
    let maxExistingRound = 0;
    for (const item of existingSchedule) {
      if (item.dueSessionNo != null) {
        if (item.dueSessionNo > maxExistingRound)
          maxExistingRound = item.dueSessionNo;
        if (!roundDueDates.has(item.dueSessionNo) && item.dueDate) {
          roundDueDates.set(item.dueSessionNo, item.dueDate);
        }
      }
    }

    const positions = await tx.$queryRaw<
      Array<{
        cycleParticipationId: string;
        participationNo: number;
        weight: string;
      }>
    >`
      SELECT cp.cycle_participation_id AS "cycleParticipationId",
        cp.participation_no AS "participationNo",
        (cp.contribution_fraction + COALESCE((
          SELECT sum(ccp.contribution_fraction) FROM equb.position_share_holder ccp
          WHERE ccp.primary_participation_id = cp.cycle_participation_id AND ccp.current_status = 'ACTIVE'
        ), 0))::text AS weight
      FROM equb.cycle_participation cp
      WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
        AND cp.current_status = 'ACTIVE'
      ORDER BY cp.participation_no ASC`;

    if (!positions.length) return;

    const roundCount = openRoundsOnly
      ? maxExistingRound
      : Math.max(positions.length, maxExistingRound);
    const amount = new Prisma.Decimal(rules.contributionAmount);
    const interval = this.intervalDays(rules);
    const start = startsOn ? new Date(startsOn) : new Date();

    for (const position of positions) {
      if (!EqubValidation.positionSharesComplete(Number(position.weight)))
        continue;

      const existing = await tx.equbContributionScheduleItem.findMany({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          cycleParticipationId: position.cycleParticipationId,
          status: { notIn: ["CANCELLED", "VOID"] },
        },
        select: { dueSessionNo: true },
      });
      const have = new Set(
        existing
          .map((row) => row.dueSessionNo)
          .filter((r): r is number => r != null),
      );

      for (let round = 1; round <= roundCount; round += 1) {
        if (have.has(round)) continue;

        let due: Date;
        if (roundDueDates.has(round)) {
          due = roundDueDates.get(round)!;
        } else {
          due = new Date(start);
          due.setUTCDate(due.getUTCDate() + (round - 1) * interval);
          roundDueDates.set(round, due);
        }

        const identity = await tx.financeObligationIdentity.create({
          data: {
            tenantId: tenant,
            domain: "EQUB",
            obligationType: "EQUB_SAVING",
            status: "ACTIVE",
          },
          select: { obligationIdentityId: true },
        });

        const scheduleItem = await tx.equbContributionScheduleItem.create({
          data: {
            obligationIdentityId: identity.obligationIdentityId,
            tenantId: tenant,
            cycleParticipationId: position.cycleParticipationId,
            equbCycleId: cycleId,
            dueSessionNo: round,
            dueDate: due,
            amount,
            currency: rules.currency,
            status: "PENDING",
          },
          select: { equbObligationId: true },
        });
        await this.createAdditionalCharge(
          tx,
          tenant,
          cycleId,
          position.cycleParticipationId,
          scheduleItem.equbObligationId,
          rules,
        );
      }
    }
  }

  generateSchedule(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_RECORD",
      workspaceId,
      async (tx, tenant, actor) => {
        await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
        const { cycle, rules } = await this.cycleRules(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus))
          throw new ConflictException(
            "Saving rounds can only be generated for a ready or active cycle.",
          );
        const highest = await tx.equbContributionScheduleItem.aggregate({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            status: { notIn: ["CANCELLED", "VOID"] },
          },
          _max: { dueSessionNo: true },
        });
        const nextRound = (highest._max.dueSessionNo ?? 0) + 1;
        if (nextRound > 1) {
          const currentRoundPayments = await tx.$queryRaw<
            Array<{ paidPositions: number }>
          >`
          SELECT count(*)::int AS "paidPositions"
          FROM (
            SELECT si.cycle_participation_id
            FROM equb.contribution_schedule_item si
            LEFT JOIN finance.payment_allocation a
              ON a.tenant_id = si.tenant_id AND a.obligation_identity_id = si.obligation_identity_id
            LEFT JOIN finance.payment pay
              ON pay.tenant_id = a.tenant_id AND pay.payment_id = a.payment_id AND ${ACTIVE_PAYMENT}
            WHERE si.tenant_id = ${tenant}::uuid
              AND si.equb_cycle_id = ${cycleId}::uuid
              AND si.due_session_no = ${nextRound - 1}
            GROUP BY si.cycle_participation_id, si.amount
            HAVING COALESCE(sum(a.allocated_amount) FILTER (WHERE pay.payment_id IS NOT NULL), 0) >= si.amount
          ) settled_positions`;
          if ((currentRoundPayments[0]?.paidPositions ?? 0) < 1) {
            throw new ConflictException(
              `Record at least one member's saving payment in round ${nextRound - 1} before opening round ${nextRound}.`,
            );
          }
        }
        const subscription = await tx.platformSubscription.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            productCode: "EQUB",
            status: "ACTIVE",
            billingMode: "PER_ROUND",
          },
          select: { subscriptionId: true },
        });
        if (subscription) {
          await tx.$queryRaw`SELECT installment_id FROM platform.subscription_installment WHERE tenant_id=${tenant}::uuid AND subscription_id=${subscription.subscriptionId}::uuid AND installment_no <= ${nextRound} FOR UPDATE`;
          const requiredInstallments =
            await tx.platformSubscriptionInstallment.findMany({
              where: {
                tenantId: tenant,
                subscriptionId: subscription.subscriptionId,
                installmentNo: { lte: nextRound },
              },
              orderBy: { installmentNo: "asc" },
              select: { installmentNo: true, status: true },
            });
          const unpaid = requiredInstallments.find(
            (installment) =>
              installment.status !== "PAID" && installment.status !== "COVERED",
          );
          if (requiredInstallments.length < nextRound) {
            throw new ConflictException(
              "A required round payment is missing from the subscription schedule. Contact the platform administrator before opening another round.",
            );
          }
          if (unpaid) {
            throw new ConflictException(
              unpaid.status === "SUBMITTED"
                ? `Subscription payment ${unpaid.installmentNo} is awaiting platform approval before round ${nextRound} can open.`
                : `Subscription payment ${unpaid.installmentNo} must be approved before round ${nextRound} can open.`,
            );
          }
        }
        const result = await this.generateRounds(
          tx,
          tenant,
          cycleId,
          rules,
          cycle.startsOn,
        );
        if (subscription) {
          await tx.platformSubscriptionInstallment.updateMany({
            where: {
              tenantId: tenant,
              subscriptionId: subscription.subscriptionId,
              installmentNo: result.round + 1,
              status: "SCHEDULED",
            },
            data: { status: "DUE", dueAt: new Date() },
          });
        }
        await this.audit(
          tx,
          tenant,
          actor,
          cycleId,
          "EQUB_SAVING_ROUNDS_GENERATED",
          result,
        );
        await createInAppNotifications(tx, {
          tenantId: tenant,
          sourceDomain: "EQUB",
          workspaceId,
          eventType: "EQUB_ROUND_OPENED",
          userIds: await equbParticipantUserIds(tx, tenant, cycleId),
          payload: {
            cycleId,
            round: result.round,
            amount: result.amount,
            dueDate: result.dueDate,
          },
        });
        return result;
      },
    );
  }

  async submitSubscriptionInstallment(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    const submission = await this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_RECORD",
      workspaceId,
      async (tx, tenant, actor) => {
        const body =
          input && typeof input === "object"
            ? (input as Record<string, unknown>)
            : {};
        const installmentNo = Number(body.installmentNo);
        const paymentMethod =
          typeof body.paymentMethod === "string"
            ? body.paymentMethod.trim()
            : "";
        const reference =
          typeof body.paymentReference === "string"
            ? body.paymentReference.trim()
            : "";
        const notes = typeof body.notes === "string" ? body.notes.trim() : "";
        const evidenceFileId =
          typeof body.evidenceFileId === "string" ? body.evidenceFileId : null;
        const paidAt =
          typeof body.paidAt === "string" ? new Date(body.paidAt) : new Date();
        if (!Number.isInteger(installmentNo) || installmentNo < 1)
          throw new BadRequestException("Choose a valid subscription payment.");
        if (
          !paymentMethod ||
          paymentMethod.length > 40 ||
          reference.length > 200 ||
          notes.length > 500 ||
          Number.isNaN(paidAt.getTime())
        )
          throw new BadRequestException(
            "Check the payment details and try again.",
          );
        await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
        const { cycle, rules } = await this.cycleRules(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        const allowedMethods = rules.paymentMethods?.length
          ? rules.paymentMethods
          : DEFAULT_METHODS;
        if (!allowedMethods.includes(paymentMethod))
          throw new BadRequestException(
            "Choose a payment method configured for this cycle.",
          );
        const subscription = await tx.platformSubscription.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            productCode: "EQUB",
            status: "ACTIVE",
            billingMode: "PER_ROUND",
          },
          select: { subscriptionId: true },
        });
        if (!subscription)
          throw new ConflictException(
            "This cycle does not have an active per-round subscription plan.",
          );
        await tx.$queryRaw`SELECT installment_id FROM platform.subscription_installment WHERE tenant_id=${tenant}::uuid AND subscription_id=${subscription.subscriptionId}::uuid AND installment_no=${installmentNo} FOR UPDATE`;
        const installment = await tx.platformSubscriptionInstallment.findFirst({
          where: {
            tenantId: tenant,
            subscriptionId: subscription.subscriptionId,
            installmentNo,
          },
          select: { installmentId: true, status: true, amountEtb: true },
        });
        let scheduledNextIsDue = false;
        if (installmentNo > 1) {
          const highest = await tx.equbContributionScheduleItem.aggregate({
            where: {
              tenantId: tenant,
              equbCycleId: cycleId,
              status: { notIn: ["CANCELLED", "VOID"] },
            },
            _max: { dueSessionNo: true },
          });
          const previousInstallment =
            await tx.platformSubscriptionInstallment.findFirst({
              where: {
                tenantId: tenant,
                subscriptionId: subscription.subscriptionId,
                installmentNo: installmentNo - 1,
              },
              select: { status: true },
            });
          scheduledNextIsDue =
            (highest._max.dueSessionNo ?? 0) >= installmentNo - 1 &&
            (previousInstallment?.status === "PAID" ||
              previousInstallment?.status === "COVERED");
        }
        const canResubmitRejected =
          installment?.status === "REJECTED" &&
          (installmentNo === 1 || scheduledNextIsDue);
        if (
          !installment ||
          (installment.status !== "DUE" &&
            !canResubmitRejected &&
            !scheduledNextIsDue)
        )
          throw new ConflictException(
            "This subscription payment is not due or is already awaiting review.",
          );
        if (evidenceFileId) {
          const evidence = await tx.recordsFileObject.findFirst({
            where: {
              tenantId: tenant,
              fileId: evidenceFileId,
              status: "ACTIVE",
            },
            select: { fileId: true },
          });
          if (!evidence)
            throw new BadRequestException(
              "Choose an active payment document uploaded to this organization.",
            );
        }
        const changed = await tx.platformSubscriptionInstallment.updateMany({
          where: {
            tenantId: tenant,
            subscriptionId: subscription.subscriptionId,
            installmentNo,
            status: installment.status,
          },
          data: {
            status: "SUBMITTED",
            paymentMethod,
            paymentDate: paidAt,
            paymentReference: reference || null,
            evidenceFileId,
            notes: notes || null,
            submittedAt: new Date(),
            submittedByUserId: actor,
            paidAt: null,
            paidByUserId: null,
            reviewedAt: null,
            reviewedByUserId: null,
            reviewNote: null,
          },
        });
        if (changed.count !== 1)
          throw new ConflictException(
            "This subscription payment has already been submitted.",
          );
        await this.audit(
          tx,
          tenant,
          actor,
          cycleId,
          "EQUB_SUBSCRIPTION_INSTALLMENT_SUBMITTED",
          {
            cycleName: cycle.name,
            installmentNo,
            paymentMethod,
            paymentReference: reference || null,
            evidenceFileId,
            paidAt: paidAt.toISOString(),
            notes: notes || null,
          },
        );
        const organization = await tx.equbWorkspace.findFirst({
          where: { tenantId: tenant, equbWorkspaceId: workspaceId },
          select: { name: true },
        });
        const notificationPayload = {
          organizationName: organization?.name ?? "EQUB",
          cycleName: cycle.name,
          cycleId,
          installmentId: installment.installmentId,
          installmentNo,
          amount: installment.amountEtb.toFixed(2),
          currency: "ETB",
        };
        return {
          response: {
            installmentId: installment.installmentId,
            status: "SUBMITTED",
          },
          notification: {
            tenantId: tenant,
            workspaceId,
            cycleId,
            installmentId: installment.installmentId,
            actorUserId: actor,
            payload: notificationPayload,
          },
        };
      },
    );
    const { notification } = submission;
    await notifyPlatformAdmins({
      eventType: "PLATFORM_EQUB_INSTALLMENT_SUBMITTED",
      product: "EQUB",
      tenantId: notification.tenantId,
      workspaceId: notification.workspaceId,
      exceptUserId: notification.actorUserId,
      payload: notification.payload,
    });
    try {
      await withTenantTransaction(notification.tenantId, (tx) =>
        notifyPlatformAdminsBySms(tx, {
          ...notification,
          organizationName: String(notification.payload.organizationName),
          cycleName: String(notification.payload.cycleName),
          installmentNo: Number(notification.payload.installmentNo),
          amount: String(notification.payload.amount),
        }),
      );
    } catch (error) {
      console.error("Could not queue platform EQUB installment SMS", error);
    }
    return submission.response;
  }

  /* --------------------------------------------------------------- matrix */

  /** Penalty suggested by the cycle's own rules; never a platform-wide default (AC-405-08). */
  private suggestedPenalty(
    rules: {
      penaltyType?: string;
      penaltyValue?: string;
      contributionAmount: string;
    },
    roundAmount?: string,
  ) {
    if (
      !rules.penaltyType ||
      rules.penaltyType === "NONE" ||
      !rules.penaltyValue
    )
      return undefined;
    if (rules.penaltyType === "FIXED") return rules.penaltyValue;
    const basis = new Prisma.Decimal(roundAmount ?? rules.contributionAmount);
    return basis
      .mul(new Prisma.Decimal(rules.penaltyValue))
      .div(100)
      .toDecimalPlaces(4)
      .toString();
  }

  /** Month name for a monthly cycle, otherwise the due date; bare round when undated. */
  private roundLabel(
    roundNo: number,
    dueDate: string | null,
    frequencyCode: string,
  ) {
    if (!dueDate) return `Round ${roundNo}`;
    const date = new Date(`${dueDate}T00:00:00.000Z`);
    if (["MONTHLY", "BIMONTHLY", "QUARTERLY"].includes(frequencyCode)) {
      return `${date.toLocaleString("en-US", { month: "long", timeZone: "UTC" })}  -  Round ${roundNo}`;
    }
    return `${date.toLocaleString("en-US", { day: "numeric", month: "short", timeZone: "UTC" })}  -  Round ${roundNo}`;
  }

  /** Keep future installments aligned with active positions while preserving committed rows. */
  private async ensureRoundInstallmentSchedule(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    roundCount: number,
  ) {
    if (!Number.isInteger(roundCount) || roundCount < 1) return false;
    await tx.$queryRaw`SELECT equb_cycle_id FROM equb.cycle WHERE tenant_id=${tenant}::uuid AND equb_cycle_id=${cycleId}::uuid FOR UPDATE`;
    const assignment = await tx.platformSubscription.findFirst({
      where: {
        tenantId: tenant,
        equbCycleId: cycleId,
        productCode: "EQUB",
        status: "ACTIVE",
        billingMode: "PER_ROUND",
      },
      select: { subscriptionId: true, startedAt: true },
    });
    if (!assignment) return false;
    await tx.$queryRaw`SELECT subscription_id FROM platform.subscription_assignment WHERE tenant_id=${tenant}::uuid AND subscription_id=${assignment.subscriptionId}::uuid FOR UPDATE`;
    return createEqubRoundInstallments(
      tx,
      tenant,
      cycleId,
      roundCount,
      assignment.startedAt,
    );
  }

  /**
   * Rounds grouped with the members who owe them. A member holding several positions
   * is one entry covering all of them, so the collector takes one payment per person.
   */
  rounds(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_READ",
      workspaceId,
      async (tx, tenant, actor) => {
        await assertEqubCycleMembership(
          tx,
          tenant,
          actor,
          workspaceId,
          cycleId,
        );
        const { cycle, rules } = await this.cycleRules(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        // A position added after rounds were opened owes those rounds too; without a
        // saving record it would be missing here and could never be shown as paid.
        await this.syncMissingRounds(
          tx,
          tenant,
          cycleId,
          rules,
          cycle.startsOn,
          true,
        );
        const positionCount = await tx.equbCycleParticipation.count({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            currentStatus: "ACTIVE",
          },
        });
        const subscriptionScheduleReady =
          await this.ensureRoundInstallmentSchedule(
            tx,
            tenant,
            cycleId,
            positionCount,
          );
        const rows = await tx.$queryRaw<
          Array<{
            roundNo: number | null;
            dueDate: string | null;
            userId: string;
            personName: string | null;
            cycleParticipationId: string;
            participationNo: number;
            obligationId: string;
            expectedAmount: string;
            paidAmount: string;
            penaltyCharged: string;
            penaltyPaid: string;
            additionalCharged: string;
            additionalPaid: string;
            paymentMethod: string | null;
            paymentDate: string | null;
            rawStatus: string;
            coMemberNames: string | null;
            hasPendingRequest: boolean;
          }>
        >`
        SELECT si.due_session_no AS "roundNo",
          si.due_date::text AS "dueDate",
          cp.user_id AS "userId",
          concat_ws(' ', p.given_name, p.father_name, p.grandfather_name) AS "personName",
          cp.cycle_participation_id AS "cycleParticipationId",
          cp.participation_no AS "participationNo",
          si.equb_obligation_id AS "obligationId",
          si.amount::text AS "expectedAmount",
          COALESCE(paid.total, 0)::text AS "paidAmount",
          COALESCE(pen.charged, 0)::text AS "penaltyCharged",
          COALESCE(pen.paid, 0)::text AS "penaltyPaid",
          COALESCE(addl.charged, 0)::text AS "additionalCharged",
          COALESCE(addl.paid, 0)::text AS "additionalPaid",
          paid.method AS "paymentMethod",
          latest.payment_date AS "paymentDate",
          si.status AS "rawStatus",
          co.names AS "coMemberNames",
          EXISTS (
            SELECT 1 FROM equb.saving_payment_request r
            CROSS JOIN LATERAL jsonb_array_elements(r.allocations_json) alloc
            WHERE r.tenant_id = si.tenant_id AND r.equb_cycle_id = si.equb_cycle_id
              AND r.status = 'PENDING'
              AND (
                alloc->>'obligationId' = si.equb_obligation_id::text
                OR EXISTS (
                  SELECT 1 FROM equb.saving_penalty sp
                  WHERE sp.tenant_id = si.tenant_id
                    AND sp.equb_cycle_id = si.equb_cycle_id
                    AND sp.cycle_participation_id = si.cycle_participation_id
                    AND (
                      sp.equb_obligation_id = si.equb_obligation_id
                      OR (
                        sp.equb_obligation_id IS NULL
                        AND 1 = (
                          SELECT count(*)
                          FROM equb.contribution_schedule_item only_round
                          WHERE only_round.tenant_id = si.tenant_id
                            AND only_round.equb_cycle_id = si.equb_cycle_id
                            AND only_round.cycle_participation_id = si.cycle_participation_id
                            AND only_round.status NOT IN ('CANCELLED', 'VOID')
                        )
                      )
                    )
                    AND sp.saving_penalty_id::text = alloc->>'obligationId'
                    AND sp.status <> 'WAIVED'
                )
                OR EXISTS (
                  SELECT 1 FROM equb.additional_contribution ac
                  WHERE ac.tenant_id = si.tenant_id
                    AND ac.equb_cycle_id = si.equb_cycle_id
                    AND ac.cycle_participation_id = si.cycle_participation_id
                    AND ac.equb_obligation_id = si.equb_obligation_id
                    AND ac.additional_contribution_id::text = alloc->>'obligationId'
                    AND ac.status <> 'VOID'
                )
              )
          ) AS "hasPendingRequest"
        FROM equb.contribution_schedule_item si
        JOIN equb.cycle_participation cp
          ON cp.cycle_participation_id = si.cycle_participation_id AND cp.tenant_id = si.tenant_id
        JOIN platform.user_account p ON p.user_id = cp.user_id
        LEFT JOIN LATERAL (
          SELECT sum(a.allocated_amount) AS total,
            (ARRAY_AGG(pay.payment_method ORDER BY pay.paid_at DESC))[1] AS method
          FROM finance.payment_allocation a
          JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
          WHERE a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
            AND ${ACTIVE_PAYMENT}
        ) paid ON true
        LEFT JOIN LATERAL (
          SELECT COALESCE(sum(sp.amount), 0) AS charged,
            COALESCE(sum((
              SELECT COALESCE(sum(a2.allocated_amount), 0)
              FROM finance.payment_allocation a2
              JOIN finance.payment pay2 ON pay2.payment_id = a2.payment_id AND pay2.tenant_id = a2.tenant_id
              WHERE a2.obligation_identity_id = sp.obligation_identity_id AND a2.tenant_id = sp.tenant_id
                AND pay2.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
            )), 0) AS paid
          FROM equb.saving_penalty sp
          WHERE sp.tenant_id = si.tenant_id AND sp.equb_cycle_id = si.equb_cycle_id
            AND sp.status <> 'WAIVED'
            AND (
              sp.equb_obligation_id = si.equb_obligation_id
              OR (
                sp.equb_obligation_id IS NULL
                AND sp.cycle_participation_id = si.cycle_participation_id
                AND 1 = (
                  SELECT count(*)
                  FROM equb.contribution_schedule_item only_round
                  WHERE only_round.tenant_id = si.tenant_id
                    AND only_round.equb_cycle_id = si.equb_cycle_id
                    AND only_round.cycle_participation_id = si.cycle_participation_id
                    AND only_round.status NOT IN ('CANCELLED','VOID')
                )
              )
            )
        ) pen ON true
        LEFT JOIN LATERAL (
          SELECT COALESCE(sum(ac.amount), 0) AS charged,
            COALESCE(sum((
              SELECT COALESCE(sum(a3.allocated_amount), 0)
              FROM finance.payment_allocation a3
              JOIN finance.payment pay3 ON pay3.payment_id = a3.payment_id AND pay3.tenant_id = a3.tenant_id
              WHERE a3.obligation_identity_id = ac.obligation_identity_id AND a3.tenant_id = ac.tenant_id
                AND pay3.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
            )), 0) AS paid
          FROM equb.additional_contribution ac
          WHERE ac.equb_obligation_id = si.equb_obligation_id AND ac.tenant_id = si.tenant_id
            AND ac.status <> 'VOID'
        ) addl ON true
        LEFT JOIN LATERAL (
          SELECT max(pay.paid_at)::text AS payment_date
          FROM finance.payment_allocation a
          JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
          WHERE a.tenant_id = si.tenant_id
            AND pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
            AND a.obligation_identity_id IN (
              SELECT si.obligation_identity_id
              UNION
              SELECT ac.obligation_identity_id
              FROM equb.additional_contribution ac
              WHERE ac.tenant_id = si.tenant_id AND ac.equb_obligation_id = si.equb_obligation_id AND ac.status <> 'VOID'
              UNION
              SELECT sp.obligation_identity_id
              FROM equb.saving_penalty sp
              WHERE sp.tenant_id = si.tenant_id AND sp.equb_cycle_id = si.equb_cycle_id
                AND sp.status <> 'WAIVED'
                AND (sp.equb_obligation_id = si.equb_obligation_id OR (
                  sp.equb_obligation_id IS NULL
                  AND sp.cycle_participation_id = si.cycle_participation_id
                  AND 1 = (
                    SELECT count(*) FROM equb.contribution_schedule_item only_round
                    WHERE only_round.tenant_id = si.tenant_id AND only_round.equb_cycle_id = si.equb_cycle_id
                      AND only_round.cycle_participation_id = si.cycle_participation_id
                      AND only_round.status NOT IN ('CANCELLED','VOID')
                  )
                ))
            )
        ) latest ON true
        LEFT JOIN LATERAL (
          SELECT string_agg(
            COALESCE(NULLIF(ccp.person_name, ''), concat_ws(' ', cop.given_name, cop.father_name)),
            ', ' ORDER BY ccp.joined_at
          ) AS names
          FROM equb.position_share_holder ccp
          -- A share holder may be a written name with no person record.
          LEFT JOIN platform.user_account cop ON cop.user_id = ccp.user_id
          WHERE ccp.primary_participation_id = cp.cycle_participation_id AND ccp.current_status = 'ACTIVE'
        ) co ON true
        WHERE si.tenant_id = ${tenant}::uuid AND si.equb_cycle_id = ${cycleId}::uuid
          AND cp.current_status = 'ACTIVE' AND si.status NOT IN ('CANCELLED','VOID')
        ORDER BY si.due_session_no ASC NULLS LAST, cp.participation_no ASC`;

        const today = addisCalendarDate();
        const groups = new Map<number, EqubContracts.EqubRoundGroup>();
        const byMember = new Map<string, EqubContracts.EqubRoundMemberRow>();

        for (const row of rows) {
          if (row.roundNo === null) continue;
          let group = groups.get(row.roundNo);
          if (!group) {
            group = {
              roundNo: row.roundNo,
              dueDate: row.dueDate,
              label: this.roundLabel(
                row.roundNo,
                row.dueDate,
                rules.frequencyCode,
              ),
              isCurrent: false,
              drawn: false,
              canRemove: false,
              expectedAmount: "0",
              paidAmount: "0",
              outstandingAmount: "0",
              positionCount: 0,
              paidPositionCount: 0,
              memberCount: 0,
              settledCount: 0,
              members: [],
            };
            groups.set(row.roundNo, group);
          }
          const key = `${row.roundNo}:${row.userId}`;
          let member = byMember.get(key);
          if (!member) {
            member = {
              userId: row.userId,
              personName: row.personName,
              cycleParticipationIds: [],
              positions: [],
              coMemberNames: [],
              obligationIds: [],
              expectedAmount: "0",
              paidAmount: "0",
              outstandingAmount: "0",
              penaltyChargedAmount: "0",
              penaltyPaidAmount: "0",
              penaltyOutstanding: "0",
              additionalExpectedAmount: "0",
              additionalPaidAmount: "0",
              additionalOutstandingAmount: "0",
              currency: rules.currency,
              paymentMethod: null,
              status: "PENDING",
              hasPendingRequest: false,
            };
            byMember.set(key, member);
            group.members.push(member);
          }
          // A position with more than one active schedule item for the same round must still
          // count once: otherwise it is listed twice ("2, 2") and its amounts double. Each
          // position folds into the member's entry a single time per round.
          if (member.cycleParticipationIds.includes(row.cycleParticipationId))
            continue;
          // One member can hold several positions, so each position's round folds into their entry.
          member.cycleParticipationIds.push(row.cycleParticipationId);
          member.positions.push(row.participationNo);
          member.obligationIds.push(row.obligationId);
          for (const name of (row.coMemberNames ?? "")
            .split(", ")
            .filter(Boolean)) {
            if (!member.coMemberNames.includes(name))
              member.coMemberNames.push(name);
          }
          const expected = new Prisma.Decimal(row.expectedAmount);
          const paid = new Prisma.Decimal(row.paidAmount);
          group.positionCount += 1;
          if (expected.greaterThan(0) && paid.greaterThanOrEqualTo(expected))
            group.paidPositionCount += 1;
          member.expectedAmount = new Prisma.Decimal(member.expectedAmount)
            .plus(expected)
            .toString();
          member.paidAmount = new Prisma.Decimal(member.paidAmount)
            .plus(paid)
            .toString();
          member.additionalExpectedAmount = new Prisma.Decimal(
            member.additionalExpectedAmount ?? 0,
          )
            .plus(new Prisma.Decimal(row.additionalCharged))
            .toString();
          member.additionalPaidAmount = new Prisma.Decimal(
            member.additionalPaidAmount ?? 0,
          )
            .plus(new Prisma.Decimal(row.additionalPaid))
            .toString();
          member.penaltyChargedAmount = new Prisma.Decimal(
            member.penaltyChargedAmount ?? 0,
          )
            .plus(new Prisma.Decimal(row.penaltyCharged))
            .toString();
          member.penaltyPaidAmount = new Prisma.Decimal(
            member.penaltyPaidAmount ?? 0,
          )
            .plus(new Prisma.Decimal(row.penaltyPaid))
            .toString();
          if (row.paymentMethod && !member.paymentMethod)
            member.paymentMethod = row.paymentMethod;
          if (row.paymentDate && (!member.paymentDate || Date.parse(row.paymentDate) > Date.parse(member.paymentDate)))
            member.paymentDate = row.paymentDate;
          if (row.hasPendingRequest) member.hasPendingRequest = true;
          if (row.rawStatus === "MISSED") member.status = "MISSED";
        }

        for (const group of groups.values()) {
          for (const member of group.members) {
            const expected = new Prisma.Decimal(member.expectedAmount);
            const paid = new Prisma.Decimal(member.paidAmount);
            const addExpected = new Prisma.Decimal(
              member.additionalExpectedAmount ?? 0,
            );
            const addPaid = new Prisma.Decimal(
              member.additionalPaidAmount ?? 0,
            );
            const penaltyExpected = new Prisma.Decimal(
              member.penaltyChargedAmount ?? 0,
            );
            const penaltyPaid = new Prisma.Decimal(
              member.penaltyPaidAmount ?? 0,
            );
            member.outstandingAmount = Prisma.Decimal.max(
              new Prisma.Decimal(0),
              expected.minus(paid),
            ).toString();
            member.additionalOutstandingAmount = Prisma.Decimal.max(
              new Prisma.Decimal(0),
              addExpected.minus(addPaid),
            ).toString();
            member.penaltyOutstanding = Prisma.Decimal.max(
              new Prisma.Decimal(0),
              penaltyExpected.minus(penaltyPaid),
            ).toString();
            member.positions.sort((a, b) => a - b);
            // The saving and additional amount settle the position; a remaining penalty keeps the
            // member's overall collection status unpaid. A missed round keeps its mark.
            const savingFull =
              paid.greaterThanOrEqualTo(expected) && expected.greaterThan(0);
            const additionalFull = addPaid.greaterThanOrEqualTo(addExpected);
            const penaltyFull = penaltyExpected.lessThanOrEqualTo(penaltyPaid);
            if (member.status !== "MISSED") {
              member.status =
                savingFull && additionalFull && penaltyFull
                  ? "PAID"
                  : paid.greaterThan(0) ||
                      addPaid.greaterThan(0) ||
                      penaltyPaid.greaterThan(0)
                    ? "PARTIALLY_PAID"
                    : "PENDING";
            }
            // Round totals combine saving, additional saving, and penalties.
            group.expectedAmount = new Prisma.Decimal(group.expectedAmount)
              .plus(expected)
              .plus(addExpected)
              .plus(penaltyExpected)
              .toString();
            group.paidAmount = new Prisma.Decimal(group.paidAmount)
              .plus(paid)
              .plus(addPaid)
              .plus(penaltyPaid)
              .toString();
            group.outstandingAmount = new Prisma.Decimal(
              group.outstandingAmount,
            )
              .plus(member.outstandingAmount)
              .plus(member.additionalOutstandingAmount)
              .plus(member.penaltyOutstanding)
              .toString();
            if (member.status === "PAID") group.settledCount += 1;
          }
          group.memberCount = group.members.length;
        }

        const memberPositions = [
          ...new Set(
            [...byMember.values()].flatMap(
              (member) => member.cycleParticipationIds,
            ),
          ),
        ];
        if (memberPositions.length) {
          const advances = await tx.equbAdvanceRoundPayment.findMany({
            where: {
              tenantId: tenant,
              equbCycleId: cycleId,
              status: "PENDING",
              cycleParticipationId: { in: memberPositions },
            },
            select: { cycleParticipationId: true, roundNo: true, amount: true },
            orderBy: { roundNo: "asc" },
          });
          for (const member of byMember.values()) {
            const positionsForMember = new Set(member.cycleParticipationIds);
            const amountsByRound = new Map<number, Prisma.Decimal>();
            for (const advance of advances) {
              if (!positionsForMember.has(advance.cycleParticipationId))
                continue;
              amountsByRound.set(
                advance.roundNo,
                (
                  amountsByRound.get(advance.roundNo) ?? new Prisma.Decimal(0)
                ).plus(advance.amount),
              );
            }
            member.futureRoundPayments = [...amountsByRound]
              .sort(([a], [b]) => a - b)
              .map(([roundNo, amount]) => ({
                roundNo,
                amount: amount.toString(),
              }));
          }
        }

        // A round counts as drawn once it has a winning position recorded, which is the
        // gate for opening the next round.
        const drawnRounds = new Set(
          (
            await tx.$queryRaw<Array<{ period: number }>>`
          SELECT DISTINCT period FROM equb.payout
          WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
            AND winner_position IS NOT NULL
            AND status IN ('SELECTED', 'AUTHORIZED', 'FULFILLED')`
          ).map((row) => row.period),
        );

        const ordered = [...groups.values()].sort(
          (a, b) => a.roundNo - b.roundNo,
        );
        // "Collecting now" is the earliest round still unpaid, so it advances round by round
        // as each is settled (independent of due dates). If all are paid, the last round.
        const current =
          ordered.find((group) => Number(group.outstandingAmount) > 0)
            ?.roundNo ??
          ordered.at(-1)?.roundNo ??
          ordered[0]?.roundNo;
        const newest = ordered.at(-1)?.roundNo;
        for (const group of ordered) {
          group.isCurrent = group.roundNo === current;
          group.drawn = drawnRounds.has(group.roundNo);
          // Mirrors what removeRound enforces, so the button is never offered in vain.
          group.canRemove =
            group.roundNo === newest &&
            Number(group.paidAmount) === 0 &&
            !group.members.some((member) => member.hasPendingRequest);
        }

        const billing = await tx.platformSubscription.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            productCode: "EQUB",
            status: "ACTIVE",
            billingMode: "PER_ROUND",
          },
          select: { subscriptionId: true },
        });
        const subscriptionInstallments = billing
          ? await tx.platformSubscriptionInstallment.findMany({
              where: {
                tenantId: tenant,
                subscriptionId: billing.subscriptionId,
                installmentNo: { lte: ordered.length + 1 },
              },
              orderBy: { installmentNo: "asc" },
              select: {
                installmentId: true,
                installmentNo: true,
                amountEtb: true,
                status: true,
                paymentMethod: true,
                paymentReference: true,
                evidenceFileId: true,
                submittedAt: true,
                reviewNote: true,
                notes: true,
              },
            })
          : [];
        const nextSubscriptionInstallment =
          subscriptionInstallments.find(
            (item) => item.status !== "PAID" && item.status !== "COVERED",
          ) ??
          subscriptionInstallments.find(
            (item) => item.installmentNo === ordered.length + 1,
          ) ??
          null;
        const officerRows = await tx.$queryRaw<
          Array<{ roleCode: "CHAIRPERSON" | "SECRETARY" | "COLLECTOR"; name: string | null }>
        >`
          SELECT DISTINCT ON (r.role_code) r.role_code AS "roleCode",
            COALESCE(NULLIF(concat_ws(' ', u.given_name, u.father_name, u.grandfather_name), ''), u.login_identifier) AS name
          FROM platform.role_assignment ra
          JOIN platform.role r ON r.role_id = ra.role_id
          JOIN platform.user_account u ON u.user_id = ra.user_id AND u.account_status = 'ACTIVE'
          JOIN platform.tenant_access ta
            ON ta.user_id = ra.user_id AND ta.tenant_id = ra.tenant_id AND ta.access_status = 'ACTIVE'
          LEFT JOIN equb.cycle_participation cp
            ON cp.user_id = ra.user_id AND cp.tenant_id = ra.tenant_id
            AND cp.equb_cycle_id = ${cycleId}::uuid AND cp.current_status = 'ACTIVE'
          WHERE ra.tenant_id = ${tenant}::uuid
            AND r.role_code IN ('CHAIRPERSON', 'SECRETARY', 'COLLECTOR')
            AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
          ORDER BY r.role_code, cp.participation_no NULLS LAST, ra.created_at
        `;
        const officers: Partial<Record<"CHAIRPERSON" | "SECRETARY" | "COLLECTOR", string>> = {};
        for (const row of officerRows) {
          if (row.name?.trim()) officers[row.roleCode] ??= row.name.trim();
        }
        return {
          rounds: ordered,
          positionCount,
          savingPerRound: rules.contributionAmount,
          currency: rules.currency,
          roundsGenerated: ordered.length > 0,
          officers,
          paymentMethods: rules.paymentMethods?.length
            ? rules.paymentMethods
            : DEFAULT_METHODS,
          subscriptionBillingMode: billing ? "PER_ROUND" : null,
          maximumPositions: rules.memberCapacity ?? null,
          subscriptionScheduleReady: billing
            ? subscriptionScheduleReady
            : undefined,
          subscriptionInstallment: nextSubscriptionInstallment
            ? {
                installmentId: nextSubscriptionInstallment.installmentId,
                installmentNo: nextSubscriptionInstallment.installmentNo,
                amountEtb: nextSubscriptionInstallment.amountEtb.toFixed(2),
                status: nextSubscriptionInstallment.status,
                paymentMethod: nextSubscriptionInstallment.paymentMethod,
                paymentReference: nextSubscriptionInstallment.paymentReference,
                evidenceFileId: nextSubscriptionInstallment.evidenceFileId,
                submittedAt:
                  nextSubscriptionInstallment.submittedAt?.toISOString() ??
                  null,
                reviewNote: nextSubscriptionInstallment.reviewNote,
                notes: nextSubscriptionInstallment.notes,
              }
            : undefined,
          suggestedPenalty: this.suggestedPenalty(rules),
        } satisfies EqubContracts.EqubCollectionRounds;
      },
    );
  }

  /** Positions down, rounds across: the collector's whole-cycle ledger. */
  matrix(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_READ",
      workspaceId,
      async (tx, tenant) => {
        const { cycle, rules } = await this.cycleRules(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        await this.syncMissingRounds(
          tx,
          tenant,
          cycleId,
          rules,
          cycle.startsOn,
        );
        const cells = await tx.$queryRaw<
          Array<{
            cycleParticipationId: string;
            userId: string;
            personName: string | null;
            phone: string | null;
            participationNo: number;
            contributionFraction: string;
            holderCount: number;
            obligationId: string | null;
            roundNo: number | null;
            dueDate: string | null;
            expectedAmount: string | null;
            paidAmount: string | null;
            penaltyAmount: string | null;
            penaltyPaid: string | null;
            status: string | null;
            hasPendingRequest: boolean | null;
          }>
        >`
        SELECT cp.cycle_participation_id AS "cycleParticipationId",
          cp.user_id AS "userId",
          concat_ws(' ', p.given_name, p.father_name, p.grandfather_name) AS "personName",
          p.phone AS phone,
          cp.participation_no AS "participationNo",
          cp.contribution_fraction::text AS "contributionFraction",
          (1 + (
            SELECT count(*) FROM equb.position_share_holder ccp
            WHERE ccp.primary_participation_id = cp.cycle_participation_id AND ccp.current_status = 'ACTIVE'
          ))::int AS "holderCount",
          si.equb_obligation_id AS "obligationId",
          si.due_session_no AS "roundNo",
          si.due_date::text AS "dueDate",
          si.amount::text AS "expectedAmount",
          COALESCE(paid.total, 0)::text AS "paidAmount",
          COALESCE(pen.charged, 0)::text AS "penaltyAmount",
          COALESCE(pen.paid, 0)::text AS "penaltyPaid",
          CASE
            WHEN si.equb_obligation_id IS NULL THEN NULL
            WHEN COALESCE(paid.total, 0) >= si.amount THEN 'PAID'
            WHEN COALESCE(paid.total, 0) > 0 THEN 'PARTIALLY_PAID'
            ELSE si.status
          END AS status,
          EXISTS (
            SELECT 1 FROM equb.saving_payment_request r
            CROSS JOIN LATERAL jsonb_array_elements(r.allocations_json) alloc
            WHERE r.tenant_id = cp.tenant_id
              AND r.equb_cycle_id = cp.equb_cycle_id
              AND r.status = 'PENDING'
              AND (
                alloc->>'obligationId' = si.equb_obligation_id::text
                OR EXISTS (
                  SELECT 1 FROM equb.saving_penalty sp
                  WHERE sp.tenant_id = si.tenant_id
                    AND sp.equb_cycle_id = si.equb_cycle_id
                    AND sp.cycle_participation_id = si.cycle_participation_id
                    AND (
                      sp.equb_obligation_id = si.equb_obligation_id
                      OR (
                        sp.equb_obligation_id IS NULL
                        AND 1 = (
                          SELECT count(*)
                          FROM equb.contribution_schedule_item only_round
                          WHERE only_round.tenant_id = si.tenant_id
                            AND only_round.equb_cycle_id = si.equb_cycle_id
                            AND only_round.cycle_participation_id = si.cycle_participation_id
                            AND only_round.status NOT IN ('CANCELLED', 'VOID')
                        )
                      )
                    )
                    AND sp.saving_penalty_id::text = alloc->>'obligationId'
                    AND sp.status <> 'WAIVED'
                )
                OR EXISTS (
                  SELECT 1 FROM equb.additional_contribution ac
                  WHERE ac.tenant_id = si.tenant_id
                    AND ac.equb_cycle_id = si.equb_cycle_id
                    AND ac.cycle_participation_id = si.cycle_participation_id
                    AND ac.equb_obligation_id = si.equb_obligation_id
                    AND ac.additional_contribution_id::text = alloc->>'obligationId'
                    AND ac.status <> 'VOID'
                )
              )
          ) AS "hasPendingRequest"
        FROM equb.cycle_participation cp
        JOIN platform.user_account p ON p.user_id = cp.user_id
        LEFT JOIN equb.contribution_schedule_item si
          ON si.cycle_participation_id = cp.cycle_participation_id AND si.tenant_id = cp.tenant_id
          AND si.equb_cycle_id = cp.equb_cycle_id AND si.status NOT IN ('CANCELLED','VOID')
        LEFT JOIN LATERAL (
          SELECT sum(a.allocated_amount) AS total
          FROM finance.payment_allocation a
          JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
          WHERE a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
            AND ${ACTIVE_PAYMENT}
        ) paid ON true
        LEFT JOIN LATERAL (
          SELECT sum(sp.amount) AS charged,
            COALESCE(sum((
              SELECT COALESCE(sum(a2.allocated_amount), 0)
              FROM finance.payment_allocation a2
              JOIN finance.payment pay2 ON pay2.payment_id = a2.payment_id AND pay2.tenant_id = a2.tenant_id
              WHERE a2.obligation_identity_id = sp.obligation_identity_id AND a2.tenant_id = sp.tenant_id
                AND pay2.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
            )), 0) AS paid
          FROM equb.saving_penalty sp
          WHERE sp.tenant_id = si.tenant_id AND sp.equb_cycle_id = si.equb_cycle_id
            AND sp.status <> 'WAIVED'
            AND (
              sp.equb_obligation_id = si.equb_obligation_id
              OR (
                sp.equb_obligation_id IS NULL
                AND sp.cycle_participation_id = si.cycle_participation_id
                AND 1 = (
                  SELECT count(*)
                  FROM equb.contribution_schedule_item only_round
                  WHERE only_round.tenant_id = si.tenant_id
                    AND only_round.equb_cycle_id = si.equb_cycle_id
                    AND only_round.cycle_participation_id = si.cycle_participation_id
                    AND only_round.status NOT IN ('CANCELLED','VOID')
                )
              )
            )
        ) pen ON true
        WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
          AND cp.current_status = 'ACTIVE'
        ORDER BY cp.participation_no ASC, si.due_session_no ASC NULLS LAST`;

        const roundMap = new Map<number, string | null>();
        const rowMap = new Map<string, EqubContracts.EqubCollectionRow>();
        for (const cell of cells) {
          let row = rowMap.get(cell.cycleParticipationId);
          if (!row) {
            row = {
              cycleParticipationId: cell.cycleParticipationId,
              userId: cell.userId,
              personName: cell.personName ?? undefined,
              phone: cell.phone ?? undefined,
              participationNo: cell.participationNo,
              contributionFraction: Number(cell.contributionFraction),
              holderCount: cell.holderCount,
              cells: [],
              expectedAmount: "0",
              paidAmount: "0",
              outstandingAmount: "0",
              penaltyOutstanding: "0",
            };
            rowMap.set(cell.cycleParticipationId, row);
          }
          if (!cell.obligationId || cell.roundNo === null) continue;
          if (!roundMap.has(cell.roundNo))
            roundMap.set(cell.roundNo, cell.dueDate);
          const expected = new Prisma.Decimal(cell.expectedAmount ?? 0);
          const paid = new Prisma.Decimal(cell.paidAmount ?? 0);
          const penalty = new Prisma.Decimal(cell.penaltyAmount ?? 0);
          const penaltyPaid = new Prisma.Decimal(cell.penaltyPaid ?? 0);
          row.cells.push({
            obligationId: cell.obligationId,
            roundNo: cell.roundNo,
            dueDate: cell.dueDate,
            expectedAmount: expected.toString(),
            paidAmount: paid.toString(),
            outstandingAmount: Prisma.Decimal.max(
              new Prisma.Decimal(0),
              expected.minus(paid),
            ).toString(),
            penaltyAmount: penalty.toString(),
            penaltyOutstanding: Prisma.Decimal.max(
              new Prisma.Decimal(0),
              penalty.minus(penaltyPaid),
            ).toString(),
            currency: rules.currency,
            status: cell.status ?? "PENDING",
            hasPendingRequest: cell.hasPendingRequest === true,
          });
          row.expectedAmount = new Prisma.Decimal(row.expectedAmount)
            .plus(expected)
            .toString();
          row.paidAmount = new Prisma.Decimal(row.paidAmount)
            .plus(paid)
            .toString();
          row.outstandingAmount = new Prisma.Decimal(row.outstandingAmount)
            .plus(
              Prisma.Decimal.max(new Prisma.Decimal(0), expected.minus(paid)),
            )
            .toString();
          row.penaltyOutstanding = new Prisma.Decimal(row.penaltyOutstanding)
            .plus(
              Prisma.Decimal.max(
                new Prisma.Decimal(0),
                penalty.minus(penaltyPaid),
              ),
            )
            .toString();
        }
        const rounds = [...roundMap.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([roundNo, dueDate]) => ({ roundNo, dueDate }));
        return {
          rounds,
          rows: [...rowMap.values()].sort(
            (a, b) => a.participationNo - b.participationNo,
          ),
          savingPerRound: rules.contributionAmount,
          currency: rules.currency,
          roundsGenerated: rounds.length > 0,
          paymentMethods: rules.paymentMethods?.length
            ? rules.paymentMethods
            : DEFAULT_METHODS,
          penaltyType: rules.penaltyType ?? "NONE",
          penaltyValue: rules.penaltyValue,
          penaltyGraceDays: rules.penaltyGraceDays,
          suggestedPenalty: this.suggestedPenalty(rules),
        } satisfies EqubContracts.EqubCollectionMatrix;
      },
    );
  }

  /** The cell panel: expected, received, outstanding and penalty kept apart (AC-405-04/07). */
  cellDetail(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    obligationId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_READ",
      workspaceId,
      async (tx, tenant, actor) => {
        await assertEqubCycleMembership(
          tx,
          tenant,
          actor,
          workspaceId,
          cycleId,
        );
        const { rules } = await this.cycleRules(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        if (!SharedValidation.UuidSchema.safeParse(obligationId).success)
          throw new BadRequestException();
        const round = await tx.equbContributionScheduleItem.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            equbObligationId: obligationId,
          },
          select: {
            equbObligationId: true,
            obligationIdentityId: true,
            cycleParticipationId: true,
            dueSessionNo: true,
            dueDate: true,
            amount: true,
            currency: true,
            status: true,
            cycleParticipationRef: {
              select: {
                participationNo: true,
                userId: true,
                contributionFraction: true,
                userRef: {
                  select: {
                    givenName: true,
                    fatherName: true,
                    grandfatherName: true,
                  },
                },
              },
            },
          },
        });
        if (!round) throw new NotFoundException();

        const coHolders = await tx.$queryRaw<
          Array<{ personName: string | null; share: string }>
        >`
        SELECT concat_ws(' ', p.given_name, p.father_name, p.grandfather_name) AS "personName",
          ccp.contribution_fraction::text AS share
        FROM equb.position_share_holder ccp
        JOIN platform.user_account p ON p.user_id = ccp.user_id
        WHERE ccp.primary_participation_id = ${round.cycleParticipationId}::uuid
          AND ccp.current_status = 'ACTIVE'
        ORDER BY ccp.joined_at ASC`;
        // Reported-but-unapproved payments ride along so an officer can review them from
        // the same place they collect, instead of a separate queue.
        const [paid, penalties, payments, positions, additionalRows] =
          await Promise.all([
            tx.$queryRaw<Array<{ total: string }>>`
          SELECT COALESCE(sum(a.allocated_amount), 0)::text AS total
          FROM finance.payment_allocation a
          JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
          WHERE a.tenant_id = ${tenant}::uuid
            AND a.obligation_identity_id = ${round.obligationIdentityId}::uuid AND ${ACTIVE_PAYMENT}`,
            this.penaltyRows(tx, tenant, round.equbObligationId),
            this.obligationPayments(tx, tenant, round.obligationIdentityId),
            tx.$queryRaw<Array<{ positions: string | null }>>`
          SELECT string_agg(p2.participation_no::text, ', ' ORDER BY p2.participation_no) AS positions
          FROM equb.cycle_participation p2
          WHERE p2.tenant_id = ${tenant}::uuid AND p2.equb_cycle_id = ${cycleId}::uuid
            AND p2.user_id = ${round.cycleParticipationRef.userId}::uuid AND p2.current_status = 'ACTIVE'`,
            // The additional expense charged with this round (its own obligation, paid alongside).
            tx.$queryRaw<
              Array<{
                additionalContributionId: string;
                obligationIdentityId: string;
                amount: string;
                paid: string;
              }>
            >`
          SELECT ac.additional_contribution_id AS "additionalContributionId",
            ac.obligation_identity_id AS "obligationIdentityId", ac.amount::text AS amount,
            COALESCE(sum(a.allocated_amount) FILTER (WHERE pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0)::text AS paid
          FROM equb.additional_contribution ac
          LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = ac.obligation_identity_id AND a.tenant_id = ac.tenant_id
          LEFT JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = ac.tenant_id
          WHERE ac.tenant_id = ${tenant}::uuid AND ac.equb_obligation_id = ${obligationId}::uuid AND ac.status <> 'VOID'
          GROUP BY ac.additional_contribution_id, ac.obligation_identity_id, ac.amount
          LIMIT 1`,
          ]);

        const person = round.cycleParticipationRef.userRef;
        const expected = new Prisma.Decimal(round.amount);
        const received = new Prisma.Decimal(paid[0]?.total ?? 0);
        const outstanding = Prisma.Decimal.max(
          new Prisma.Decimal(0),
          expected.minus(received),
        );
        const penaltyCharged = penalties
          .filter((row) => row.status !== "WAIVED")
          .reduce((sum, row) => sum.plus(row.amount), new Prisma.Decimal(0));
        const penaltyOutstanding = penalties
          .filter((row) => row.status !== "WAIVED")
          .reduce(
            (sum, row) => sum.plus(row.outstandingAmount),
            new Prisma.Decimal(0),
          );
        const additionalRow = additionalRows[0];
        const pendingObligationIds = new Set([
          obligationId,
          ...penalties.map((penalty) => penalty.savingPenaltyId),
          ...(additionalRow ? [additionalRow.additionalContributionId] : []),
        ]);
        const [pendingForPosition, penaltyPaymentRequests] = await Promise.all([
          this.requestRows(tx, tenant, cycleId, undefined, "PENDING", [
            ...pendingObligationIds,
          ]),
          penalties.length
            ? this.requestRows(
                tx,
                tenant,
                cycleId,
                undefined,
                undefined,
                penalties.map((penalty) => penalty.savingPenaltyId),
              )
            : Promise.resolve([]),
        ]);
        const pendingRequests = pendingForPosition.filter((request) =>
          request.allocations.some((allocation) =>
            pendingObligationIds.has(allocation.obligationId),
          ),
        );
        const additionalPayments = additionalRow
          ? await this.obligationPayments(
              tx,
              tenant,
              additionalRow.obligationIdentityId,
            )
          : [];
        const futurePayments = await this.futurePaymentRows(
          tx,
          tenant,
          cycleId,
          round.cycleParticipationId,
        );
        const additionalAmount = new Prisma.Decimal(additionalRow?.amount ?? 0);
        const additionalOutstanding = Prisma.Decimal.max(
          new Prisma.Decimal(0),
          additionalAmount.minus(new Prisma.Decimal(additionalRow?.paid ?? 0)),
        );
        const graceDays = rules.penaltyGraceDays ?? 0;
        const overdueFrom = round.dueDate ? new Date(round.dueDate) : null;
        if (overdueFrom)
          overdueFrom.setUTCDate(overdueFrom.getUTCDate() + graceDays);

        return {
          obligationId: round.equbObligationId,
          cycleParticipationId: round.cycleParticipationId,
          personName:
            [person.givenName, person.fatherName, person.grandfatherName]
              .filter(Boolean)
              .join(" ") || null,
          participationNo: round.cycleParticipationRef.participationNo,
          positions: positions[0]?.positions ?? null,
          holders: [
            {
              personName:
                [person.givenName, person.fatherName, person.grandfatherName]
                  .filter(Boolean)
                  .join(" ") || null,
              share: Number(round.cycleParticipationRef.contributionFraction),
              isHolder: true,
            },
            ...coHolders.map((row) => ({
              personName: row.personName,
              share: Number(row.share),
              isHolder: false,
            })),
          ],
          roundNo: round.dueSessionNo,
          dueDate: round.dueDate
            ? round.dueDate.toISOString().slice(0, 10)
            : null,
          expectedAmount: expected.toString(),
          receivedAmount: received.toString(),
          outstandingAmount: outstanding.toString(),
          penaltyAmount: penaltyCharged.toString(),
          penaltyOutstanding: penaltyOutstanding.toString(),
          additionalId: additionalRow?.additionalContributionId ?? null,
          additionalAmount: additionalAmount.toString(),
          additionalOutstanding: additionalOutstanding.toString(),
          totalOutstanding: outstanding
            .plus(additionalOutstanding)
            .plus(penaltyOutstanding)
            .toString(),
          currency: round.currency || rules.currency,
          status: received.greaterThanOrEqualTo(expected)
            ? "PAID"
            : received.greaterThan(0)
              ? "PARTIALLY_PAID"
              : round.status,
          payments: [
            ...payments.map((payment) => ({
              ...payment,
              source: "SAVING" as const,
            })),
            ...additionalPayments.map((payment) => ({
              ...payment,
              source: "ADDITIONAL_SAVING" as const,
            })),
            ...futurePayments,
          ],
          pendingRequests,
          penalties: penalties.map((row) => ({
            ...row,
            amount: row.amount.toString(),
            paidAmount: row.paidAmount.toString(),
            outstandingAmount: row.outstandingAmount.toString(),
            paymentRequests: penaltyPaymentRequests.filter((request) =>
              request.allocations.some(
                (allocation) => allocation.obligationId === row.savingPenaltyId,
              ),
            ),
          })),
          paymentMethods: rules.paymentMethods?.length
            ? rules.paymentMethods
            : DEFAULT_METHODS,
          suggestedPenalty: this.suggestedPenalty(
            rules,
            round.amount.toString(),
          ),
          graceDays,
          isOverdue:
            !!overdueFrom &&
            overdueFrom < new Date() &&
            outstanding.greaterThan(0),
        } satisfies EqubContracts.EqubCollectionCellDetail;
      },
    );
  }

  private async penaltyRows(
    tx: TenantTransaction,
    tenant: string,
    obligationId: string,
  ) {
    const rows = await tx.$queryRaw<
      Array<{
        savingPenaltyId: string;
        equbObligationId: string | null;
        roundNo: number | null;
        amount: string;
        paidAmount: string;
        paidAt: string | null;
        currency: string;
        reason: string;
        status: string;
        createdAt: string;
        createdByName: string | null;
        waivedAt: string | null;
        waiveReason: string | null;
        obligationIdentityId: string | null;
      }>
    >`
      SELECT sp.saving_penalty_id AS "savingPenaltyId",
        sp.obligation_identity_id AS "obligationIdentityId",
        sp.equb_obligation_id AS "equbObligationId",
        si.due_session_no AS "roundNo",
        sp.amount::text AS amount,
        COALESCE(paid.total, 0)::text AS "paidAmount",
        paid."paidAt"::text AS "paidAt",
        sp.currency AS currency,
        sp.reason AS reason,
        sp.status AS status,
        sp.created_at::text AS "createdAt",
        COALESCE(NULLIF(concat_ws(' ', u.given_name, u.father_name), ''), u.login_identifier) AS "createdByName",
        sp.waived_at::text AS "waivedAt",
        sp.waive_reason AS "waiveReason"
      FROM equb.saving_penalty sp
      LEFT JOIN equb.contribution_schedule_item si
        ON si.equb_obligation_id = sp.equb_obligation_id AND si.tenant_id = sp.tenant_id
      LEFT JOIN platform.user_account u ON u.user_id = sp.created_by_user_id
      LEFT JOIN LATERAL (
        SELECT sum(a.allocated_amount) AS total, max(pay.paid_at) AS "paidAt"
        FROM finance.payment_allocation a
        JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
        WHERE a.obligation_identity_id = sp.obligation_identity_id AND a.tenant_id = sp.tenant_id
          AND ${ACTIVE_PAYMENT}
      ) paid ON true
      WHERE sp.tenant_id = ${tenant}::uuid
        AND (
          sp.equb_obligation_id = ${obligationId}::uuid
          OR (
            sp.equb_obligation_id IS NULL
            AND sp.cycle_participation_id = (
              SELECT target.cycle_participation_id
              FROM equb.contribution_schedule_item target
              WHERE target.tenant_id = ${tenant}::uuid
                AND target.equb_obligation_id = ${obligationId}::uuid
              LIMIT 1
            )
            AND 1 = (
              SELECT count(*)
              FROM equb.contribution_schedule_item only_round
              WHERE only_round.tenant_id = ${tenant}::uuid
                AND only_round.equb_cycle_id = sp.equb_cycle_id
                AND only_round.cycle_participation_id = sp.cycle_participation_id
                AND only_round.status NOT IN ('CANCELLED','VOID')
            )
          )
        )
      ORDER BY sp.created_at ASC`;
    // Recorded payments for each penalty (reference and evidence for the details view).
    const paymentsByPenalty = await Promise.all(
      rows.map((row) =>
        row.obligationIdentityId
          ? this.obligationPayments(tx, tenant, row.obligationIdentityId)
          : Promise.resolve([]),
      ),
    );
    return rows.map((row, index) => {
      const amount = new Prisma.Decimal(row.amount);
      const paidAmount = new Prisma.Decimal(row.paidAmount);
      return {
        payments: paymentsByPenalty[index] ?? [],
        savingPenaltyId: row.savingPenaltyId,
        equbObligationId: row.equbObligationId,
        roundNo: row.roundNo,
        amount,
        paidAmount,
        paidAt: row.paidAt,
        outstandingAmount:
          row.status === "WAIVED"
            ? new Prisma.Decimal(0)
            : Prisma.Decimal.max(
                new Prisma.Decimal(0),
                amount.minus(paidAmount),
              ),
        currency: row.currency,
        reason: row.reason,
        status: row.status,
        createdAt: row.createdAt,
        createdByName: row.createdByName,
        waivedAt: row.waivedAt,
        waiveReason: row.waiveReason,
      };
    });
  }

  /** Payments touching one obligation identity; `amount` is this obligation's share, not the payment total. */
  private async obligationPayments(
    tx: TenantTransaction,
    tenant: string,
    identityId: string,
  ) {
    const rows = await tx.$queryRaw<
      Array<
        Omit<PaymentRow, "allocationsJson"> & {
          evidenceUrl: string | null;
          evidenceFileId: string | null;
        }
      >
    >`
      SELECT pay.payment_id AS "paymentId",
        a.allocated_amount::text AS amount,
        pay.currency AS currency,
        pay.payment_method AS "paymentMethod",
        pay.paid_at::text AS "paidAt",
        pay.external_reference AS "externalReference",
        pay.bank_account_id AS "bankAccountId",
        pay.bank_account_name AS "bankAccountName",
        pay.bank_account_number AS "bankAccountNumber",
        pay.status AS status,
        pay.payer_user_id AS "payerUserId",
        concat_ws(' ', payer.given_name, payer.father_name) AS "payerName",
        COALESCE(NULLIF(concat_ws(' ', u.given_name, u.father_name), ''), u.login_identifier) AS "recordedByName",

        pay.recorded_by_user_id AS "recordedByUserId",
        ev.external_reference AS "evidenceUrl",
        ev.file_id AS "evidenceFileId"
      FROM finance.payment_allocation a
      JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
      LEFT JOIN platform.user_account payer ON payer.user_id = pay.payer_user_id
      LEFT JOIN platform.user_account u ON u.user_id = pay.recorded_by_user_id
      LEFT JOIN LATERAL (
        SELECT e.external_reference, e.file_id FROM finance.payment_evidence e
        WHERE e.payment_id = pay.payment_id AND e.tenant_id = pay.tenant_id
        ORDER BY e.captured_at DESC LIMIT 1
      ) ev ON true
      WHERE a.tenant_id = ${tenant}::uuid AND a.obligation_identity_id = ${identityId}::uuid
        AND ${ACTIVE_PAYMENT}
      ORDER BY pay.paid_at DESC`;
    return rows.map((row) => ({
      paymentId: row.paymentId,
      amount: row.amount,
      currency: row.currency,
      paymentMethod: row.paymentMethod,
      paidAt: row.paidAt,
      externalReference: row.externalReference,
      bankAccountId: row.bankAccountId,
      bankAccountName: row.bankAccountName,
      bankAccountNumber: row.bankAccountNumber,
      status: row.status,
      payerUserId: row.payerUserId,
      payerName: row.payerName,
      recordedByName: row.recordedByName,
      recordedByUserId: row.recordedByUserId,
      allocations: [],
      evidenceUrl: row.evidenceUrl,
      evidenceFileId: row.evidenceFileId,
    }));
  }

  /** Pending advance receipts appear in the payment detail until their round opens. */
  private async futurePaymentRows(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    participationId: string,
  ) {
    const rows = await tx.$queryRaw<
      Array<{
        paymentId: string;
        targetRoundNo: number;
        amount: string;
        currency: string;
        paymentMethod: string;
        paidAt: string;
        externalReference: string | null;
        status: string;
        payerUserId: string | null;
        payerName: string | null;
        recordedByName: string | null;
        recordedByUserId: string | null;
        evidenceUrl: string | null;
        evidenceFileId: string | null;
      }>
    >`
      SELECT pay.payment_id AS "paymentId", advance.round_no AS "targetRoundNo",
        advance.amount::text AS amount, pay.currency, pay.payment_method AS "paymentMethod",
        pay.paid_at::text AS "paidAt", pay.external_reference AS "externalReference", pay.status,
        pay.payer_user_id AS "payerUserId",
        concat_ws(' ', payer.given_name, payer.father_name) AS "payerName",
        COALESCE(NULLIF(concat_ws(' ', recorder.given_name, recorder.father_name), ''), recorder.login_identifier) AS "recordedByName",

        pay.recorded_by_user_id AS "recordedByUserId",
        ev.external_reference AS "evidenceUrl", ev.file_id AS "evidenceFileId"
      FROM equb.advance_round_payment advance
      JOIN finance.payment pay ON pay.payment_id = advance.payment_id AND pay.tenant_id = advance.tenant_id
      LEFT JOIN platform.user_account payer ON payer.user_id = pay.payer_user_id
      LEFT JOIN platform.user_account recorder ON recorder.user_id = pay.recorded_by_user_id
      LEFT JOIN LATERAL (
        SELECT e.external_reference, e.file_id FROM finance.payment_evidence e
        WHERE e.payment_id = pay.payment_id AND e.tenant_id = pay.tenant_id
        ORDER BY e.captured_at DESC LIMIT 1
      ) ev ON true
      WHERE advance.tenant_id = ${tenant}::uuid AND advance.equb_cycle_id = ${cycleId}::uuid
        AND advance.cycle_participation_id = ${participationId}::uuid AND advance.status = 'PENDING'
        AND ${ACTIVE_PAYMENT}
      ORDER BY advance.round_no, pay.paid_at DESC`;
    return rows.map((row) => ({
      paymentId: row.paymentId,
      targetRoundNo: row.targetRoundNo,
      source: "FUTURE_ROUND" as const,
      amount: row.amount,
      currency: row.currency,
      paymentMethod: row.paymentMethod,
      paidAt: row.paidAt,
      externalReference: row.externalReference,
      status: row.status,
      payerUserId: row.payerUserId,
      payerName: row.payerName,
      recordedByName: row.recordedByName,
      recordedByUserId: row.recordedByUserId,
      allocations: [],
      evidenceUrl: row.evidenceUrl,
      evidenceFileId: row.evidenceFileId,
    }));
  }

  /* -------------------------------------------------------------- penalty */

  addPenalty(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    const body =
      input && typeof input === "object" && !Array.isArray(input)
        ? (input as Record<string, unknown>)
        : {};
    const {
      obligationId: providedObligationId,
      equbObligationId: providedEqubObligationId,
      ...penaltyInput
    } = body;
    const obligationId = String(
      providedObligationId ?? providedEqubObligationId ?? "",
    );
    if (!SharedValidation.UuidSchema.safeParse(obligationId).success) {
      throw new BadRequestException(
        "A penalty must be linked to a specific round.",
      );
    }
    return this.addPenaltyForObligation(
      headers,
      tenantId,
      workspaceId,
      cycleId,
      obligationId,
      penaltyInput,
    );
  }

  addPenaltyForObligation(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    obligationId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_RECORD",
      workspaceId,
      async (tx, tenant, actor) => {
        const parsed = EqubValidation.AddSavingPenaltySchema.safeParse(input);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ?? "Give a reason for the penalty.",
          );
        if (!SharedValidation.UuidSchema.safeParse(obligationId).success)
          throw new BadRequestException();
        const { rules } = await this.cycleRules(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        const round = await tx.equbContributionScheduleItem.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            equbObligationId: obligationId,
            status: { notIn: LIVE_OBLIGATION },
          },
          select: {
            equbObligationId: true,
            cycleParticipationId: true,
            amount: true,
            currency: true,
          },
        });
        if (!round) throw new NotFoundException();

        const suggested = this.suggestedPenalty(rules, round.amount.toString());
        const amount = parsed.data.amount ?? suggested;
        if (!amount)
          throw new BadRequestException(
            "This cycle has no penalty rule configured, so enter the penalty amount explicitly.",
          );

        const identity = await tx.financeObligationIdentity.create({
          data: {
            tenantId: tenant,
            domain: "EQUB",
            obligationType: "EQUB_SAVING_PENALTY",
            status: "ACTIVE",
          },
          select: { obligationIdentityId: true },
        });
        const penalty = await tx.equbSavingPenalty.create({
          data: {
            obligationIdentityId: identity.obligationIdentityId,
            tenantId: tenant,
            equbCycleId: cycleId,
            cycleParticipationId: round.cycleParticipationId,
            equbObligationId: round.equbObligationId,
            amount,
            currency: round.currency || rules.currency,
            reason: parsed.data.reason,
            status: "OUTSTANDING",
            createdByUserId: actor,
          },
          select: { savingPenaltyId: true, amount: true, status: true },
        });
        await this.audit(
          tx,
          tenant,
          actor,
          penalty.savingPenaltyId,
          "EQUB_SAVING_PENALTY_ADDED",
          {
            cycleId,
            obligationId,
            amount: penalty.amount.toString(),
            reason: parsed.data.reason,
          },
        );
        await createInAppNotifications(tx, {
          tenantId: tenant,
          sourceDomain: "EQUB",
          workspaceId,
          eventType: "EQUB_PENALTY_ADDED",
          userIds: await equbParticipantUserIds(tx, tenant, cycleId, [
            round.cycleParticipationId,
          ]),
          payload: {
            cycleId,
            amount: penalty.amount.toString(),
            reason: parsed.data.reason,
          },
        });
        return {
          savingPenaltyId: penalty.savingPenaltyId,
          amount: penalty.amount.toString(),
          status: penalty.status,
        };
      },
    );
  }

  waivePenalty(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    penaltyId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_RECORD",
      workspaceId,
      async (tx, tenant, actor) => {
        const parsed = EqubValidation.WaiveSavingPenaltySchema.safeParse(input);
        if (!parsed.success)
          throw new BadRequestException(
            "Give a reason for waiving this penalty.",
          );
        if (!SharedValidation.UuidSchema.safeParse(penaltyId).success)
          throw new BadRequestException();
        await this.cycleRules(tx, tenant, workspaceId, cycleId);
        const penalty = await tx.equbSavingPenalty.findFirst({
          where: {
            savingPenaltyId: penaltyId,
            tenantId: tenant,
            equbCycleId: cycleId,
          },
          select: {
            savingPenaltyId: true,
            status: true,
            obligationIdentityId: true,
            cycleParticipationId: true,
            amount: true,
          },
        });
        if (!penalty) throw new NotFoundException();
        if (penalty.status === "WAIVED")
          throw new ConflictException("This penalty is already waived.");
        const paid = await tx.$queryRaw<Array<{ total: string }>>`
        SELECT COALESCE(sum(a.allocated_amount), 0)::text AS total
        FROM finance.payment_allocation a
        JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
        WHERE a.tenant_id = ${tenant}::uuid
          AND a.obligation_identity_id = ${penalty.obligationIdentityId}::uuid AND ${ACTIVE_PAYMENT}`;
        if (new Prisma.Decimal(paid[0]?.total ?? 0).greaterThan(0))
          throw new ConflictException(
            "A penalty that has money recorded against it cannot be waived.",
          );
        await tx.equbSavingPenalty.update({
          where: { savingPenaltyId: penaltyId },
          data: {
            status: "WAIVED",
            waivedByUserId: actor,
            waivedAt: new Date(),
            waiveReason: parsed.data.reason,
          },
        });
        await this.audit(
          tx,
          tenant,
          actor,
          penaltyId,
          "EQUB_SAVING_PENALTY_WAIVED",
          { cycleId, reason: parsed.data.reason },
        );
        await createInAppNotifications(tx, {
          tenantId: tenant,
          sourceDomain: "EQUB",
          workspaceId,
          eventType: "EQUB_PENALTY_WAIVED",
          userIds: await equbParticipantUserIds(tx, tenant, cycleId, [
            penalty.cycleParticipationId,
          ]),
          payload: {
            cycleId,
            amount: penalty.amount.toString(),
            reason: parsed.data.reason,
          },
        });
        return { savingPenaltyId: penaltyId, status: "WAIVED" as const };
      },
    );
  }

  /* ------------------------------------------------------------ admin read */

  /** One row per position with its savings standing, for the admin member list. */
  members(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_READ",
      workspaceId,
      async (tx, tenant) => {
        const { cycle, rules } = await this.cycleRules(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        await this.syncMissingRounds(
          tx,
          tenant,
          cycleId,
          rules,
          cycle.startsOn,
        );
        const page = EqubValidation.SavingDirectorySchema.safeParse(
          input ?? {},
        );
        if (!page.success)
          throw new BadRequestException("Invalid savings filter.");
        const { page: pageNo, pageSize, search, standing } = page.data;
        const rows = await tx.$queryRaw<MemberRow[]>`
        WITH directory AS (
          SELECT cp.cycle_participation_id AS "cycleParticipationId",
            cp.user_id AS "userId",
            concat_ws(' ', p.given_name, p.father_name, p.grandfather_name) AS "personName",
            p.phone AS phone,
            cp.participation_no AS "participationNo",
            pos.positions AS positions,
            cp.contribution_fraction::text AS "contributionFraction",
            COALESCE(s.expected, 0)::text AS "expectedAmount",
            COALESCE(s.paid, 0)::text AS "paidAmount",
            GREATEST(COALESCE(s.expected, 0) - COALESCE(s.paid, 0), 0)::text AS "outstandingAmount",
            COALESCE(s.rounds_total, 0)::int AS "roundsTotal",
            COALESCE(s.rounds_paid, 0)::int AS "roundsPaid",
            COALESCE(s.rounds_missed, 0)::int AS "roundsMissed",
            COALESCE(req.pending, 0)::int AS "pendingRequests"
          FROM equb.cycle_participation cp
          JOIN platform.user_account p ON p.user_id = cp.user_id
          LEFT JOIN LATERAL (
            SELECT string_agg(p2.participation_no::text, ', ' ORDER BY p2.participation_no) AS positions
            FROM equb.cycle_participation p2
            WHERE p2.tenant_id = cp.tenant_id AND p2.equb_cycle_id = cp.equb_cycle_id
              AND p2.user_id = cp.user_id AND p2.current_status = 'ACTIVE'
          ) pos ON true
          LEFT JOIN LATERAL (
            SELECT sum(o.amount) AS expected,
              sum(LEAST(o.recorded, o.amount)) AS paid,
              count(*) AS rounds_total,
              count(*) FILTER (WHERE o.recorded >= o.amount) AS rounds_paid,
              count(*) FILTER (WHERE o.status = 'MISSED') AS rounds_missed
            FROM (
              SELECT si.amount, si.status,
                COALESCE(sum(a.allocated_amount) FILTER (WHERE ${ACTIVE_PAYMENT}), 0) AS recorded
              FROM equb.contribution_schedule_item si
              LEFT JOIN finance.payment_allocation a
                ON a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
              LEFT JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = si.tenant_id
              WHERE si.tenant_id = cp.tenant_id AND si.equb_cycle_id = cp.equb_cycle_id
                AND si.cycle_participation_id = cp.cycle_participation_id
                AND si.status NOT IN ('CANCELLED','VOID')
              GROUP BY si.equb_obligation_id, si.amount, si.status
            ) o
          ) s ON true
          LEFT JOIN LATERAL (
            SELECT count(*) AS pending FROM equb.saving_payment_request r
            WHERE r.cycle_participation_id = cp.cycle_participation_id AND r.status = 'PENDING'
          ) req ON true
          WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
            AND cp.current_status = 'ACTIVE'
        )
        SELECT directory.*, count(*) OVER()::int AS "totalCount" FROM directory
        WHERE (${search} = '' OR COALESCE(directory."personName", '') ILIKE '%' || ${search} || '%'
            OR COALESCE(directory.phone, '') ILIKE '%' || ${search} || '%'
            OR directory."participationNo"::text ILIKE '%' || ${search} || '%')
          AND (${standing} = 'ALL'
            OR (${standing} = 'SETTLED' AND directory."outstandingAmount"::numeric = 0 AND directory."roundsTotal" > 0)
            OR (${standing} = 'OUTSTANDING' AND directory."outstandingAmount"::numeric > 0)
            OR (${standing} = 'MISSED' AND directory."roundsMissed" > 0))
        ORDER BY directory."participationNo" ASC
        LIMIT ${pageSize} OFFSET ${(pageNo - 1) * pageSize}`;

        const roundCount = await tx.equbCycleParticipation.count({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            currentStatus: "ACTIVE",
          },
        });
        const generated = await tx.equbContributionScheduleItem.count({
          where: { tenantId: tenant, equbCycleId: cycleId },
        });
        return {
          items: rows.map((row) => this.memberRow(row, rules.currency)),
          totalItems: rows[0]?.totalCount ?? 0,
          page: pageNo,
          pageSize,
          savingPerRound: rules.contributionAmount,
          currency: rules.currency,
          roundsGenerated: generated > 0,
          roundCount,
        } satisfies EqubContracts.EqubSavingMemberPage;
      },
    );
  }

  private memberRow(
    row: MemberRow,
    currency: string,
  ): EqubContracts.EqubSavingMemberRow {
    const outstanding = Number(row.outstandingAmount);
    return {
      cycleParticipationId: row.cycleParticipationId,
      userId: row.userId,
      personName: row.personName ?? undefined,
      phone: row.phone ?? undefined,
      participationNo: row.participationNo,
      positions: row.positions ?? undefined,
      contributionFraction: Number(row.contributionFraction),
      expectedAmount: row.expectedAmount,
      paidAmount: row.paidAmount,
      outstandingAmount: row.outstandingAmount,
      currency,
      roundsTotal: row.roundsTotal,
      roundsPaid: row.roundsPaid,
      roundsMissed: row.roundsMissed,
      pendingRequests: row.pendingRequests,
      standing:
        row.roundsTotal === 0
          ? "NO_ROUNDS"
          : row.roundsMissed > 0
            ? "MISSED"
            : outstanding === 0
              ? "SETTLED"
              : row.roundsPaid > 0
                ? "PARTIAL"
                : "OUTSTANDING",
    };
  }

  /** Round-by-round detail plus payment history for one position. */
  memberDetail(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    participationId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_READ",
      workspaceId,
      async (tx, tenant) => {
        const { rules } = await this.cycleRules(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        if (!SharedValidation.UuidSchema.safeParse(participationId).success)
          throw new BadRequestException();
        const participation = await tx.equbCycleParticipation.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            cycleParticipationId: participationId,
          },
          select: { cycleParticipationId: true },
        });
        if (!participation) throw new NotFoundException();
        const [rounds, payments, requests, futurePayments] = await Promise.all([
          this.roundRows(tx, tenant, cycleId, participationId),
          this.paymentRows(tx, tenant, cycleId, participationId),
          this.requestRows(tx, tenant, cycleId, participationId, undefined),
          this.futurePaymentRows(tx, tenant, cycleId, participationId),
        ]);
        return {
          rounds: rounds.map((row) => this.roundContract(row, rules.currency)),
          payments: [
            ...payments.map((row) => this.paymentContract(row)),
            ...futurePayments,
          ],
          requests,
          currency: rules.currency,
          savingPerRound: rules.contributionAmount,
          paymentMethods: rules.paymentMethods?.length
            ? rules.paymentMethods
            : DEFAULT_METHODS,
        };
      },
    );
  }

  private roundRows(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    participationId: string,
  ) {
    return tx.$queryRaw<RoundRow[]>`
      SELECT si.equb_obligation_id AS "obligationId",
        si.due_session_no AS "roundNo",
        si.due_date::text AS "dueDate",
        si.amount::text AS "expectedAmount",
        COALESCE(paid.total, 0)::text AS "paidAmount",
        GREATEST(si.amount - COALESCE(paid.total, 0), 0)::text AS "outstandingAmount",
        si.currency AS currency,
        CASE
          WHEN COALESCE(paid.total, 0) >= si.amount THEN 'PAID'
          WHEN COALESCE(paid.total, 0) > 0 THEN 'PARTIALLY_PAID'
          ELSE si.status
        END AS status
      FROM equb.contribution_schedule_item si
      LEFT JOIN LATERAL (
        SELECT sum(a.allocated_amount) AS total
        FROM finance.payment_allocation a
        JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
        WHERE a.obligation_identity_id = si.obligation_identity_id AND a.tenant_id = si.tenant_id
          AND ${ACTIVE_PAYMENT}
      ) paid ON true
      WHERE si.tenant_id = ${tenant}::uuid AND si.equb_cycle_id = ${cycleId}::uuid
        AND si.cycle_participation_id = ${participationId}::uuid
        AND si.status NOT IN ('CANCELLED','VOID')
      ORDER BY si.due_session_no ASC NULLS LAST, si.due_date ASC`;
  }

  private paymentRows(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    participationId?: string,
    limit: number | null = 200,
  ) {
    const limitClause =
      limit === null ? Prisma.empty : Prisma.sql`LIMIT ${limit}`;
    return tx.$queryRaw<PaymentRow[]>`
      SELECT pay.payment_id AS "paymentId",
        pay.amount::text AS amount,
        pay.currency AS currency,
        pay.payment_method AS "paymentMethod",
        pay.paid_at::text AS "paidAt",
        pay.external_reference AS "externalReference",
        pay.bank_account_id AS "bankAccountId",
        pay.bank_account_name AS "bankAccountName",
        pay.bank_account_number AS "bankAccountNumber",
        pay.status AS status,
        pay.payer_user_id AS "payerUserId",
        concat_ws(' ', payer.given_name, payer.father_name) AS "payerName",
        COALESCE(NULLIF(concat_ws(' ', u.given_name, u.father_name), ''), u.login_identifier) AS "recordedByName",

        pay.recorded_by_user_id AS "recordedByUserId",
        (
          SELECT json_agg(json_build_object(
            'obligationId', si2.equb_obligation_id,
            'roundNo', si2.due_session_no,
            'amount', a2.allocated_amount
          ) ORDER BY si2.due_session_no)
          FROM finance.payment_allocation a2
          JOIN equb.contribution_schedule_item si2
            ON si2.obligation_identity_id = a2.obligation_identity_id AND si2.tenant_id = a2.tenant_id
          WHERE a2.payment_id = pay.payment_id AND a2.tenant_id = pay.tenant_id
        )::text AS "allocationsJson"
      FROM finance.payment pay
      LEFT JOIN platform.user_account payer ON payer.user_id = pay.payer_user_id
      LEFT JOIN platform.user_account u ON u.user_id = pay.recorded_by_user_id
      WHERE pay.tenant_id = ${tenant}::uuid
        AND EXISTS (
          SELECT 1 FROM finance.payment_allocation a
          JOIN equb.contribution_schedule_item si
            ON si.obligation_identity_id = a.obligation_identity_id AND si.tenant_id = a.tenant_id
          WHERE a.payment_id = pay.payment_id AND a.tenant_id = pay.tenant_id
            AND si.equb_cycle_id = ${cycleId}::uuid
            AND (${participationId ?? null}::uuid IS NULL OR si.cycle_participation_id = ${participationId ?? null}::uuid)
        )
      ORDER BY pay.paid_at DESC
      ${limitClause}`;
  }

  private async requestRows(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    participationId?: string,
    status?: string,
    obligationIds?: string[],
  ): Promise<EqubContracts.EqubSavingRequest[]> {
    const requestStatus = status ?? null;
    const matchingRequestIds = obligationIds
      ? await tx.$queryRaw<Array<{ requestId: string }>>`
          SELECT r.request_id AS "requestId"
          FROM equb.saving_payment_request r
          WHERE r.tenant_id = ${tenant}::uuid
            AND r.equb_cycle_id = ${cycleId}::uuid
            AND (${requestStatus}::text IS NULL OR r.status::text = ${requestStatus}::text)
            AND EXISTS (
              SELECT 1
              FROM jsonb_array_elements(COALESCE(r.allocations_json, '[]'::jsonb)) alloc
              WHERE alloc->>'obligationId' = ANY(${obligationIds}::text[])
            )
          ORDER BY r.submitted_at DESC, r.request_id
          LIMIT 200`
      : undefined;
    const rows = await tx.equbSavingPaymentRequest.findMany({
      where: {
        tenantId: tenant,
        equbCycleId: cycleId,
        ...(participationId ? { cycleParticipationId: participationId } : {}),
        ...(status ? { status } : {}),
        ...(matchingRequestIds
          ? {
              requestId: { in: matchingRequestIds.map((row) => row.requestId) },
            }
          : {}),
      },
      orderBy: { submittedAt: "desc" },
      take: 200,
      select: {
        requestId: true,
        cycleParticipationId: true,
        submittedByUserId: true,
        amount: true,
        currency: true,
        paymentMethod: true,
        paidAt: true,
        externalReference: true,
        evidenceUrl: true,
        evidenceFileId: true,
        memberNote: true,
        allocationsJson: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        bankAccountId: true,
        bankAccountName: true,
        bankAccountNumber: true,
        reviewNote: true,
        participationRef: { select: { participationNo: true } },
        submittedByUserRef: { select: { givenName: true, fatherName: true } },
      },
    });
    return rows.map((row) => ({
      requestId: row.requestId,
      cycleParticipationId: row.cycleParticipationId,
      participationNo: row.participationRef.participationNo,
      submittedByUserId: row.submittedByUserId,
      submittedByName:
        [row.submittedByUserRef.givenName, row.submittedByUserRef.fatherName]
          .filter(Boolean)
          .join(" ") || null,
      amount: row.amount.toString(),
      currency: row.currency,
      paymentMethod: row.paymentMethod,
      paidAt: row.paidAt.toISOString(),
      externalReference: row.externalReference,
      bankAccountId: row.bankAccountId,
      bankAccountName: row.bankAccountName,
      bankAccountNumber: row.bankAccountNumber,
      evidenceUrl: row.evidenceUrl,
      evidenceFileId: row.evidenceFileId,
      memberNote: row.memberNote,
      allocations: this.parseAllocations(row.allocationsJson),
      status: row.status,
      submittedAt: row.submittedAt.toISOString(),
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      reviewNote: row.reviewNote,
    }));
  }

  private parseAllocations(
    value: unknown,
  ): EqubContracts.EqubSavingPaymentAllocation[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const row = entry as {
        obligationId?: unknown;
        amount?: unknown;
        roundNo?: unknown;
      };
      if (typeof row.obligationId !== "string") return [];
      return [
        {
          obligationId: row.obligationId,
          amount: String(row.amount ?? "0"),
          roundNo: typeof row.roundNo === "number" ? row.roundNo : null,
        },
      ];
    });
  }

  private parseFutureRoundPayments(
    value: unknown,
  ): Array<{
    roundNo: number;
    cycleParticipationIds: string[];
    amountPerPosition: string;
  }> {
    if (!Array.isArray(value)) return [];
    const grouped = new Map<number, { cycleParticipationIds: string[]; amountPerPosition: string }>();
    for (const entry of value) {
      if (!entry || typeof entry !== "object" || !("futureRoundNo" in entry)) continue;
      const row = entry as { futureRoundNo?: unknown; cycleParticipationId?: unknown; amount?: unknown };
      const roundNo = row.futureRoundNo;
      const participationId = row.cycleParticipationId;
      const amountPerPosition = String(row.amount ?? "");
      if (typeof roundNo !== "number" || !Number.isInteger(roundNo) || roundNo < 1
        || typeof participationId !== "string" || !participationId
        || !/^\d+(?:\.\d+)?$/.test(amountPerPosition) || Number(amountPerPosition) <= 0) {
        throw new BadRequestException("The future round payment details are invalid.");
      }
      const group = grouped.get(roundNo);
      if (group) {
        if (group.amountPerPosition !== amountPerPosition || group.cycleParticipationIds.includes(participationId)) {
          throw new BadRequestException("The future round payment details are inconsistent.");
        }
        group.cycleParticipationIds.push(participationId);
      } else {
        grouped.set(roundNo, { cycleParticipationIds: [participationId], amountPerPosition });
      }
    }
    return [...grouped].map(([roundNo, payment]) => ({ roundNo, ...payment }));
  }

  private roundContract(
    row: RoundRow,
    currency: string,
  ): EqubContracts.EqubSavingRound {
    return {
      obligationId: row.obligationId,
      roundNo: row.roundNo,
      dueDate: row.dueDate,
      expectedAmount: row.expectedAmount,
      paidAmount: row.paidAmount,
      outstandingAmount: row.outstandingAmount,
      currency: row.currency || currency,
      status: row.status,
    };
  }

  private paymentContract(row: PaymentRow): EqubContracts.EqubSavingPayment {
    return {
      paymentId: row.paymentId,
      amount: row.amount,
      currency: row.currency,
      paymentMethod: row.paymentMethod,
      paidAt: row.paidAt,
      externalReference: row.externalReference,
      bankAccountId: row.bankAccountId,
      bankAccountName: row.bankAccountName,
      bankAccountNumber: row.bankAccountNumber,
      status: row.status,
      payerUserId: row.payerUserId,
      payerName: row.payerName,
      recordedByName: row.recordedByName,
      recordedByUserId: row.recordedByUserId,
      allocations: this.parseAllocations(
        row.allocationsJson ? JSON.parse(row.allocationsJson) : [],
      ),
    };
  }

  /** All payments recorded against this cycle, for the admin history tab. */
  history(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_READ",
      workspaceId,
      async (tx, tenant) => {
        await this.cycleRules(tx, tenant, workspaceId, cycleId);
        const rows = await this.paymentRows(tx, tenant, cycleId, undefined, null);
        return rows.map((row) => this.paymentContract(row));
      },
    );
  }

  /** Pending member submissions awaiting review. */
  pendingRequests(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_READ",
      workspaceId,
      async (tx, tenant) => {
        await this.cycleRules(tx, tenant, workspaceId, cycleId);
        return this.requestRows(tx, tenant, cycleId, undefined, "PENDING");
      },
    );
  }

  /* ---------------------------------------------------------- admin writes */

  /**
   * Turn collected money into a payment plus one allocation per round.
   * Shared by the admin "record" path and the approval of a member request.
   */
  private async applyPayment(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    participationId: string,
    input: {
      payerUserId: string | null;
      paymentMethod: string;
      paidAt: Date;
      bankAccount?: {
        id: string;
        bankName: string;
        accountNumber: string;
      } | null;
      externalReference?: string;
      evidenceFileId?: string;
      allocations: Array<{ obligationId: string; amount: string }>;
      futureRoundPayments?: Array<{
        roundNo: number;
        cycleParticipationIds: string[];
        amountPerPosition?: string;
      }>;
      contributionAmount: string;
      additionalContributionAmount?: string;
      paymentRequestId?: string;
      recordedByUserId: string;
    },
  ) {
    const futureRoundPayments = input.futureRoundPayments ?? [];
    const obligationIds = input.allocations.map((entry) => entry.obligationId);
    // An allocation target is either a saving round or a penalty, so one payment can
    // settle both together (AC-502-05) while staying reported apart (AC-405-07).
    // Multi-position members have obligations across participations, so we match by
    // tenant + cycle + id only, then verify the user via the participation lookup above.
    const [rounds, penalties, additionals] = await Promise.all([
      tx.equbContributionScheduleItem.findMany({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          equbObligationId: { in: obligationIds },
          status: { notIn: LIVE_OBLIGATION },
        },
        select: {
          equbObligationId: true,
          obligationIdentityId: true,
          amount: true,
          dueSessionNo: true,
          cycleParticipationId: true,
        },
      }),
      tx.equbSavingPenalty.findMany({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          savingPenaltyId: { in: obligationIds },
          status: { notIn: ["WAIVED"] },
        },
        select: {
          savingPenaltyId: true,
          obligationIdentityId: true,
          amount: true,
          cycleParticipationId: true,
          roundRef: { select: { dueSessionNo: true } },
        },
      }),
      tx.equbAdditionalContribution.findMany({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          additionalContributionId: { in: obligationIds },
          status: { notIn: ["VOID"] },
        },
        select: {
          additionalContributionId: true,
          obligationIdentityId: true,
          amount: true,
          cycleParticipationId: true,
          roundRef: { select: { dueSessionNo: true } },
        },
      }),
    ]);
    let obligations = [
      ...rounds.map((row) => ({
        kind: "ROUND" as const,
        targetId: row.equbObligationId,
        obligationIdentityId: row.obligationIdentityId,
        amount: row.amount,
        label: `round ${row.dueSessionNo ?? "?"}`,
      })),
      ...additionals.map((row) => ({
        kind: "ADDITIONAL" as const,
        targetId: row.additionalContributionId,
        obligationIdentityId: row.obligationIdentityId,
        amount: row.amount,
        label: `the additional expense for round ${row.roundRef?.dueSessionNo ?? "?"}`,
      })),
      ...penalties.map((row) => ({
        kind: "PENALTY" as const,
        targetId: row.savingPenaltyId,
        obligationIdentityId: row.obligationIdentityId,
        amount: row.amount,
        label: `the penalty for round ${row.roundRef?.dueSessionNo ?? "?"}`,
      })),
    ];
    if (obligations.length !== obligationIds.length)
      throw new BadRequestException(
        "One or more selected items do not belong to this member.",
      );
    const participationIds = new Set([
      ...rounds.map((r) => r.cycleParticipationId),
      ...penalties.map((p) => p.cycleParticipationId),
      ...additionals.map((a) => a.cycleParticipationId),
    ]);
    const ownerCheck = await tx.equbCycleParticipation.findMany({
      where: {
        cycleParticipationId: { in: [...participationIds] },
        tenantId: tenant,
      },
      select: { userId: true },
    });
    const users = new Set(ownerCheck.map((r) => r.userId));
    if (users.size > 1)
      throw new BadRequestException(
        "All items must belong to the same member.",
      );

    const configuredFutureAmount = new Prisma.Decimal(
      input.contributionAmount,
    ).plus(input.additionalContributionAmount ?? 0);
    const futureRows = futureRoundPayments.flatMap((future) =>
      future.cycleParticipationIds.map((cycleParticipationId) => ({
        roundNo: future.roundNo,
        cycleParticipationId,
        amount: new Prisma.Decimal(
          future.amountPerPosition ?? configuredFutureAmount.toString(),
        ),
      })),
    );
    const deferredFutureRows: typeof futureRows = [];
    const futureRoundObligations: Array<{
      roundNo: number;
      kind: "ROUND" | "ADDITIONAL";
      obligationId: string;
      identityId: string;
      amount: Prisma.Decimal;
    }> = [];
    if (futureRows.length) {
      const highest = await tx.equbContributionScheduleItem.aggregate({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          status: { notIn: ["CANCELLED", "VOID"] },
        },
        _max: { dueSessionNo: true },
      });
      const firstFutureRound = (highest._max.dueSessionNo ?? 0) + 1;
      if (
        futureRoundPayments.some(
          (future, index) =>
            index > 0 &&
            future.roundNo !== futureRoundPayments[index - 1]!.roundNo + 1,
        )
      )
        throw new ConflictException(
          "Future payments must cover consecutive rounds.",
        );
      const maxRounds = await tx.equbCycleParticipation.count({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          currentStatus: "ACTIVE",
        },
      });
      if (futureRoundPayments.some((future) => future.roundNo > maxRounds))
        throw new BadRequestException(
          "A future payment cannot exceed the number of positions in this cycle.",
        );
      const futureParticipationIds = [
        ...new Set(futureRows.map((row) => row.cycleParticipationId)),
      ];
      if (!input.paymentRequestId) {
        const lastSavedAdvance = await tx.equbAdvanceRoundPayment.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            status: "PENDING",
            cycleParticipationId: { in: futureParticipationIds },
          },
          orderBy: { roundNo: "desc" },
          select: { roundNo: true },
        });
        const [lastPendingRequest] = await tx.$queryRaw<
          Array<{ roundNo: number | null }>
        >`
          SELECT max((item->>'futureRoundNo')::int)::int AS "roundNo"
          FROM equb.saving_payment_request r
          CROSS JOIN LATERAL jsonb_array_elements(r.allocations_json) item
          WHERE r.tenant_id = ${tenant}::uuid AND r.equb_cycle_id = ${cycleId}::uuid
            AND r.status = 'PENDING'
            AND (${input.paymentRequestId ?? null}::uuid IS NULL OR r.request_id <> ${input.paymentRequestId ?? null}::uuid)
            AND item->>'cycleParticipationId' = ANY(${futureParticipationIds}::text[])`;
        const nextReservedRound = Math.max(
          firstFutureRound,
          (lastSavedAdvance?.roundNo ?? 0) + 1,
          (lastPendingRequest?.roundNo ?? 0) + 1,
        );
        if (futureRoundPayments[0]!.roundNo !== nextReservedRound)
          throw new ConflictException(
            "Future payments must start after this member’s last recorded future round.",
          );
      }
      const firstRoundIds = new Set(
        futureRoundPayments[0]!.cycleParticipationIds,
      );
      if (
        futureRoundPayments.some(
          (future) =>
            future.cycleParticipationIds.length !== firstRoundIds.size ||
            future.cycleParticipationIds.some((id) => !firstRoundIds.has(id)),
        )
      )
        throw new BadRequestException(
          "Each future round must cover the same member positions.",
        );
      const activeFuturePositions = await tx.equbCycleParticipation.findMany({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          currentStatus: "ACTIVE",
          cycleParticipationId: { in: futureParticipationIds },
        },
        select: { cycleParticipationId: true, userId: true },
      });
      if (activeFuturePositions.length !== futureParticipationIds.length)
        throw new BadRequestException(
          "A future payment includes a position that is no longer active in this cycle.",
        );
      const selectedParticipation = await tx.equbCycleParticipation.findFirst({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          cycleParticipationId: participationId,
          currentStatus: "ACTIVE",
        },
        select: { userId: true },
      });
      if (
        !selectedParticipation ||
        activeFuturePositions.some(
          (position) => position.userId !== selectedParticipation.userId,
        )
      )
        throw new BadRequestException(
          "Future round payments must belong to the same member as the current payment.",
        );
      const existingFutureItems =
        await tx.equbContributionScheduleItem.findMany({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            dueSessionNo: {
              in: futureRoundPayments.map((future) => future.roundNo),
            },
            cycleParticipationId: { in: futureParticipationIds },
            status: { notIn: ["CANCELLED", "VOID"] },
          },
          select: {
            equbObligationId: true,
            obligationIdentityId: true,
            cycleParticipationId: true,
            dueSessionNo: true,
            amount: true,
          },
        });
      const scheduleByKey = new Map(
        existingFutureItems.map((item) => [
          `${item.dueSessionNo}:${item.cycleParticipationId}`,
          item,
        ]),
      );
      const futureAdditionals = existingFutureItems.length
        ? await tx.equbAdditionalContribution.findMany({
            where: {
              tenantId: tenant,
              equbCycleId: cycleId,
              equbObligationId: {
                in: existingFutureItems.map((item) => item.equbObligationId),
              },
              status: { not: "VOID" },
            },
            select: {
              additionalContributionId: true,
              equbObligationId: true,
              obligationIdentityId: true,
              amount: true,
            },
          })
        : [];
      const additionalByObligation = new Map(
        futureAdditionals.map((item) => [item.equbObligationId, item]),
      );
      for (const row of futureRows) {
        const existingSchedule = scheduleByKey.get(
          `${row.roundNo}:${row.cycleParticipationId}`,
        );
        if (existingSchedule) {
          if (!input.paymentRequestId)
            throw new ConflictException(
              "The selected future round has already opened. Refresh Collections and try again.",
            );
          const additional = additionalByObligation.get(
            existingSchedule.equbObligationId,
          );
          const savingOnlyAmount = new Prisma.Decimal(existingSchedule.amount);
          const completeAmount = savingOnlyAmount.plus(additional?.amount ?? 0);
          const coversAdditional = row.amount.equals(completeAmount);
          if (!coversAdditional && !row.amount.equals(savingOnlyAmount))
            throw new ConflictException(
              "The saved future payment does not match the round amount.",
            );
          futureRoundObligations.push({
            roundNo: row.roundNo,
            kind: "ROUND",
            obligationId: existingSchedule.equbObligationId,
            identityId: existingSchedule.obligationIdentityId,
            amount: savingOnlyAmount,
          });
          if (coversAdditional && additional)
            futureRoundObligations.push({
              roundNo: row.roundNo,
              kind: "ADDITIONAL",
              obligationId: additional.additionalContributionId,
              identityId: additional.obligationIdentityId,
              amount: new Prisma.Decimal(additional.amount),
            });
        } else {
          if (row.roundNo <= (highest._max.dueSessionNo ?? 0))
            throw new ConflictException(
              "The target round is no longer available for an advance payment.",
            );
          deferredFutureRows.push(row);
        }
      }
      const existingAdvances = await tx.equbAdvanceRoundPayment.findMany({
        where: {
          tenantId: tenant,
          equbCycleId: cycleId,
          status: "PENDING",
          OR: deferredFutureRows.map((row) => ({
            cycleParticipationId: row.cycleParticipationId,
            roundNo: row.roundNo,
          })),
        },
        select: { cycleParticipationId: true, roundNo: true },
      });
      if (existingAdvances.length)
        throw new ConflictException(
          "A future payment is already recorded for one of these positions and rounds.",
        );
      for (const row of deferredFutureRows) {
        const [pendingRequest] = await tx.$queryRaw<
          Array<{ requestId: string }>
        >`
          SELECT r.request_id AS "requestId"
          FROM equb.saving_payment_request r
          CROSS JOIN LATERAL jsonb_array_elements(r.allocations_json) item
          WHERE r.tenant_id = ${tenant}::uuid AND r.equb_cycle_id = ${cycleId}::uuid
            AND r.status = 'PENDING'
            AND (${input.paymentRequestId ?? null}::uuid IS NULL OR r.request_id <> ${input.paymentRequestId ?? null}::uuid)
            AND item->>'futureRoundNo' = ${String(row.roundNo)}
            AND item->>'cycleParticipationId' = ${row.cycleParticipationId}
          LIMIT 1`;
        if (pendingRequest)
          throw new ConflictException(
            "A future payment is already awaiting review for one of these positions and rounds.",
          );
      }
    }

    obligations = obligations.concat(
      futureRoundObligations.map((item) => ({
        kind: item.kind,
        targetId: item.obligationId,
        obligationIdentityId: item.identityId,
        amount: item.amount,
        label: `round ${item.roundNo}`,
      })),
    );

    const paidSoFar = await tx.$queryRaw<
      Array<{ obligationIdentityId: string; total: string }>
    >`
      SELECT a.obligation_identity_id AS "obligationIdentityId", sum(a.allocated_amount)::text AS total
      FROM finance.payment_allocation a
      JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
      WHERE a.tenant_id = ${tenant}::uuid
        AND a.obligation_identity_id = ANY(${obligations.map((row) => row.obligationIdentityId)}::uuid[])
        AND ${ACTIVE_PAYMENT}
      GROUP BY a.obligation_identity_id`;
    const already = new Map(
      paidSoFar.map((row) => [
        row.obligationIdentityId,
        new Prisma.Decimal(row.total),
      ]),
    );

    let total = deferredFutureRows.reduce(
      (sum, row) => sum.plus(row.amount),
      new Prisma.Decimal(0),
    );
    const planned: Array<{
      kind: "ROUND" | "PENALTY" | "ADDITIONAL";
      identityId: string;
      targetId: string;
      amount: Prisma.Decimal;
      settles: boolean;
    }> = [];
    const paymentAllocations = [
      ...input.allocations,
      ...futureRoundObligations.map((item) => ({
        obligationId: item.obligationId,
        amount: item.amount.toString(),
      })),
    ];
    for (const allocation of paymentAllocations) {
      const obligation = obligations.find(
        (row) => row.targetId === allocation.obligationId,
      )!;
      const amount = new Prisma.Decimal(allocation.amount);
      const outstanding = new Prisma.Decimal(obligation.amount).minus(
        already.get(obligation.obligationIdentityId) ?? 0,
      );
      if (outstanding.lessThanOrEqualTo(0))
        throw new ConflictException(
          `The amount for ${obligation.label} is already fully paid.`,
        );
      if (amount.greaterThan(outstanding))
        throw new ConflictException(
          `The amount for ${obligation.label} exceeds its remaining balance of ${outstanding.toString()}.`,
        );
      // A penalty is settled in full or not at all; it is never part paid.
      if (obligation.kind === "PENALTY" && !amount.equals(outstanding))
        throw new ConflictException(
          `${obligation.label} must be paid in full, which is ${outstanding.toString()}.`,
        );
      total = total.plus(amount);
      planned.push({
        kind: obligation.kind,
        identityId: obligation.obligationIdentityId,
        targetId: obligation.targetId,
        amount,
        settles: amount.equals(outstanding),
      });
    }

    // Recorded through the shared helper, so a repeated reference is reported the
    // same way here as it is in EDIR instead of surfacing as a database error.
    if (!planned.length && !deferredFutureRows.length)
      throw new BadRequestException("Add a current or future round payment.");
    const paymentId = await recordPayment(tx, tenant, {
      payerUserId: input.payerUserId,
      amount: total,
      paymentMethod: input.paymentMethod,
      paidAt: input.paidAt,
      externalReference: input.externalReference ?? null,
      recordedByUserId: input.recordedByUserId,
    });
    if (input.bankAccount) {
      await tx.financePayment.update({
        where: { paymentId },
        data: {
          bankAccountId: input.bankAccount.id,
          bankAccountName: input.bankAccount.bankName,
          bankAccountNumber: input.bankAccount.accountNumber,
        },
      });
    }
    await allocatePayment(
      tx,
      tenant,
      paymentId,
      planned.map((entry) => ({
        obligationIdentityId: entry.identityId,
        allocatedAmount: entry.amount,
      })),
    );
    if (deferredFutureRows.length) {
      const savingAmount = new Prisma.Decimal(input.contributionAmount);
      const additionalAmount = new Prisma.Decimal(
        input.additionalContributionAmount ?? 0,
      );
      const fullFutureAmount = savingAmount.plus(additionalAmount);
      const advances = deferredFutureRows.map((row) => {
        const includedAdditional = row.amount.equals(fullFutureAmount)
          ? additionalAmount
          : row.amount.equals(savingAmount)
            ? new Prisma.Decimal(0)
            : null;
        if (includedAdditional === null)
          throw new ConflictException(
            "A future round payment does not match the saved contribution and additional-saving amounts.",
          );
        return { row, includedAdditional };
      });
      // Keep Prisma createMany limited to fields supported by clients generated before
      // additional_amount was added. The deployed migration provides the column; write
      // it with SQL in this same transaction so the advance and income split stay atomic.
      await tx.equbAdvanceRoundPayment.createMany({
        data: advances.map(({ row }) => ({
          tenantId: tenant,
          equbCycleId: cycleId,
          cycleParticipationId: row.cycleParticipationId,
          paymentId,
          roundNo: row.roundNo,
          amount: row.amount,
        })),
      });
      for (const { row, includedAdditional } of advances) {
        await tx.$executeRaw`
          UPDATE equb.advance_round_payment
          SET additional_amount = ${includedAdditional}
          WHERE tenant_id = ${tenant}::uuid AND equb_cycle_id = ${cycleId}::uuid
            AND cycle_participation_id = ${row.cycleParticipationId}::uuid
            AND payment_id = ${paymentId}::uuid AND round_no = ${row.roundNo}`;
      }
    }
    for (const entry of planned) {
      if (entry.kind === "ROUND") {
        await tx.equbContributionScheduleItem.update({
          where: { equbObligationId: entry.targetId },
          data: { status: entry.settles ? "PAID" : "PARTIALLY_PAID" },
        });
      } else if (entry.kind === "ADDITIONAL") {
        // The additional expense can be part paid alongside the saving, like a round.
        await tx.equbAdditionalContribution.update({
          where: { additionalContributionId: entry.targetId },
          data: { status: entry.settles ? "PAID" : "PARTIALLY_PAID" },
        });
      } else {
        // Full payment is enforced above, so a penalty only ever becomes PAID.
        await tx.equbSavingPenalty.update({
          where: { savingPenaltyId: entry.targetId },
          data: { status: "PAID" },
        });
      }
    }
    if (input.evidenceFileId) {
      const file = await tx.recordsFileObject.findFirst({
        where: {
          tenantId: tenant,
          fileId: input.evidenceFileId,
          status: "ACTIVE",
        },
        select: { fileId: true, mediaType: true },
      });
      if (!file)
        throw new BadRequestException(
          "The attached evidence could not be found.",
        );
      await tx.financePaymentEvidence.create({
        data: {
          tenantId: tenant,
          paymentId: paymentId,
          fileId: file.fileId,
          evidenceType:
            file.mediaType === "application/pdf" ? "DOCUMENT" : "IMAGE",
          capturedByUserId: input.recordedByUserId,
        },
      });
    }
    return {
      paymentId: paymentId,
      amount: total.toString(),
      rounds: planned.length + futureRows.length,
    };
  }

  /** Queue an SMS to a single EQUB member, if they have an active phone. */
  private async notifyMember(
    tx: TenantTransaction,
    tenant: string,
    userId: string,
    opts: {
      eventType: string;
      subject: string;
      message: string;
      sourceEntityType: string;
      sourceEntityId: string;
      createdByUserId: string;
      cycleId: string;
    },
  ) {
    const account = await tx.platformUserAccount.findFirst({
      where: { userId, accountStatus: "ACTIVE", phone: { not: null } },
      select: { userId: true, phone: true },
    });
    if (!account?.phone) return;
    await queueSms(tx, {
      tenantId: tenant,
      sourceDomain: "EQUB",
      equbCycleId: opts.cycleId,
      sourceEntityType: opts.sourceEntityType,
      sourceEntityId: opts.sourceEntityId,
      eventType: opts.eventType,
      subject: opts.subject,
      message: opts.message,
      recipients: [
        {
          userId: account.userId,
          phone: account.phone,
          roleContext: "EQUB_PARTICIPANT",
        },
      ],
      createdByUserId: opts.createdByUserId,
    });
  }

  recordPayment(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_RECORD",
      workspaceId,
      async (tx, tenant, actor) => {
        const parsed =
          EqubValidation.RecordSavingPaymentSchema.safeParse(input);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ?? "Review the payment details.",
          );
        const value = parsed.data;
        const { cycle, rules } = await this.cycleRules(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        if (!["READY", "ACTIVE"].includes(cycle.lifecycleStatus))
          throw new ConflictException(
            "Savings can only be recorded for a ready or active cycle.",
          );
        const bankAccount = await selectedEqubBankAccount(
          tx,
          tenant,
          workspaceId,
          value.bankAccountId,
        );
        const participation = await tx.equbCycleParticipation.findFirst({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            cycleParticipationId: value.cycleParticipationId,
            currentStatus: "ACTIVE",
          },
          select: { userId: true },
        });
        if (!participation) throw new NotFoundException();
        if (value.payerUserId) {
          const payer = await tx.platformUserAccount.findFirst({
            where: { userId: value.payerUserId, accountStatus: "ACTIVE" },
            select: { userId: true },
          });
          if (!payer)
            throw new BadRequestException(
              "The selected payer is not an active member.",
            );
        }
        const result = await this.applyPayment(
          tx,
          tenant,
          cycleId,
          value.cycleParticipationId,
          {
            payerUserId: value.payerUserId ?? participation.userId,
            paymentMethod: value.paymentMethod,
            paidAt: new Date(`${value.paidAt}T00:00:00.000Z`),
            bankAccount: bankAccount
              ? {
                  id: bankAccount.id,
                  bankName: bankAccount.bankName,
                  accountNumber: bankAccount.accountNumber,
                }
              : null,
            externalReference: value.externalReference,
            evidenceFileId: value.evidenceFileId,
            allocations: value.allocations ?? [],
            futureRoundPayments: value.futureRoundPayments,
            contributionAmount: rules.contributionAmount,
            additionalContributionAmount: rules.hospitalityContribution,
            recordedByUserId: actor,
          },
        );
        await this.audit(
          tx,
          tenant,
          actor,
          result.paymentId,
          "EQUB_SAVING_RECORDED",
          {
            cycleId,
            cycleParticipationId: value.cycleParticipationId,
            ...result,
          },
        );
        // SMS: notify the member whose round was paid.
        await this.notifyMember(tx, tenant, participation.userId, {
          eventType: "EQUB_SAVING_PAYMENT_RECORDED",
          subject: "EQUB payment recorded",
          message: "Your EQUB saving payment has been recorded. Thank you.",
          sourceEntityType: "EQUB_PAYMENT",
          sourceEntityId: result.paymentId,
          createdByUserId: actor,
          cycleId,
        });
        await createInAppNotifications(tx, {
          tenantId: tenant,
          sourceDomain: "EQUB",
          workspaceId,
          eventType: "EQUB_PAYMENT_RECORDED",
          userIds: (
            await equbParticipantUserIds(tx, tenant, cycleId, [
              value.cycleParticipationId,
            ])
          ).filter((userId) => userId !== actor),
          payload: { cycleId, amount: result.amount, rounds: result.rounds },
        });
        return result;
      },
    );
  }

  markMissed(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_RECORD",
      workspaceId,
      async (tx, tenant, actor) => {
        const parsed = EqubValidation.MarkRoundsMissedSchema.safeParse(input);
        if (!parsed.success)
          throw new BadRequestException(
            "Select at least one round to mark as missed.",
          );
        const { obligationIds, reason } = parsed.data;
        await this.cycleRules(tx, tenant, workspaceId, cycleId);
        const rows = await tx.equbContributionScheduleItem.findMany({
          where: {
            tenantId: tenant,
            equbCycleId: cycleId,
            equbObligationId: { in: obligationIds },
            status: { notIn: LIVE_OBLIGATION },
          },
          select: {
            equbObligationId: true,
            obligationIdentityId: true,
            amount: true,
            cycleParticipationId: true,
            dueSessionNo: true,
          },
        });
        if (!rows.length) throw new NotFoundException();
        let marked = 0;
        for (const row of rows) {
          const paid = await tx.$queryRaw<Array<{ total: string }>>`
          SELECT COALESCE(sum(a.allocated_amount), 0)::text AS total
          FROM finance.payment_allocation a
          JOIN finance.payment pay ON pay.payment_id = a.payment_id AND pay.tenant_id = a.tenant_id
          WHERE a.tenant_id = ${tenant}::uuid
            AND a.obligation_identity_id = ${row.obligationIdentityId}::uuid
            AND ${ACTIVE_PAYMENT}`;
          if (new Prisma.Decimal(paid[0]?.total ?? 0).greaterThan(0))
            throw new ConflictException(
              "A round that already has money recorded cannot be marked missed.",
            );
          await tx.equbContributionScheduleItem.update({
            where: { equbObligationId: row.equbObligationId },
            data: { status: "MISSED" },
          });
          marked += 1;
        }
        await this.audit(
          tx,
          tenant,
          actor,
          cycleId,
          "EQUB_SAVING_ROUNDS_MISSED",
          { marked, reason: reason ?? null },
        );
        for (const participationId of new Set(
          rows.map((row) => row.cycleParticipationId),
        )) {
          const rounds = rows
            .filter((row) => row.cycleParticipationId === participationId)
            .map((row) => row.dueSessionNo)
            .filter((roundNo): roundNo is number => roundNo !== null);
          await createInAppNotifications(tx, {
            tenantId: tenant,
            sourceDomain: "EQUB",
            workspaceId,
            eventType: "EQUB_ROUND_MISSED",
            userIds: await equbParticipantUserIds(tx, tenant, cycleId, [
              participationId,
            ]),
            payload: { cycleId, rounds, reason: reason ?? null },
          });
        }
        return { marked };
      },
    );
  }

  reviewRequest(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    cycleId: string,
    requestId: string,
    input: unknown,
  ) {
    return this.operation(
      headers,
      tenantId,
      "EQUB_SAVING_RECORD",
      workspaceId,
      async (tx, tenant, actor) => {
        const parsed =
          EqubValidation.ReviewSavingRequestSchema.safeParse(input);
        if (!parsed.success)
          throw new BadRequestException(
            "State whether the request is approved.",
          );
        if (!SharedValidation.UuidSchema.safeParse(requestId).success)
          throw new BadRequestException();
        const { rules } = await this.cycleRules(
          tx,
          tenant,
          workspaceId,
          cycleId,
        );
        const request = await tx.equbSavingPaymentRequest.findFirst({
          where: {
            requestId,
            tenantId: tenant,
            equbCycleId: cycleId,
            status: "PENDING",
          },
        });
        if (!request) throw new NotFoundException();

        if (!parsed.data.approved) {
          await tx.equbSavingPaymentRequest.update({
            where: { requestId },
            data: {
              status: "REJECTED",
              reviewedAt: new Date(),
              reviewedByUserId: actor,
              reviewNote: parsed.data.reviewNote ?? null,
            },
          });
          await this.audit(
            tx,
            tenant,
            actor,
            requestId,
            "EQUB_SAVING_REQUEST_REJECTED",
            { cycleId },
          );
          await createInAppNotifications(tx, {
            tenantId: tenant,
            sourceDomain: "EQUB",
            workspaceId,
            eventType: "EQUB_PAYMENT_REQUEST_REJECTED",
            userIds: [
              request.submittedByUserId,
              ...(await equbParticipantUserIds(tx, tenant, cycleId, [
                request.cycleParticipationId,
              ])),
            ],
            payload: {
              cycleId,
              requestId,
              amount: request.amount.toString(),
              reviewNote: parsed.data.reviewNote ?? null,
            },
          });
          return { requestId, status: "REJECTED" as const };
        }

        const result = await this.applyPayment(
          tx,
          tenant,
          cycleId,
          request.cycleParticipationId,
          {
            payerUserId: request.submittedByUserId,
            paymentMethod: request.paymentMethod,
            paidAt: request.paidAt,
            bankAccount:
              request.bankAccountId &&
              request.bankAccountName &&
              request.bankAccountNumber
                ? {
                    id: request.bankAccountId,
                    bankName: request.bankAccountName,
                    accountNumber: request.bankAccountNumber,
                  }
                : null,
            externalReference: request.externalReference ?? undefined,
            // Evidence the member attached when reporting moves onto the recorded payment.
            evidenceFileId: request.evidenceFileId ?? undefined,
            allocations: this.parseAllocations(request.allocationsJson).map(
              (entry) => ({
                obligationId: entry.obligationId,
                amount: entry.amount,
              }),
            ),
            futureRoundPayments: this.parseFutureRoundPayments(
              request.allocationsJson,
            ),
            contributionAmount: rules.contributionAmount,
            additionalContributionAmount: rules.hospitalityContribution,
            paymentRequestId: request.requestId,
            recordedByUserId: actor,
          },
        );
        await tx.equbSavingPaymentRequest.update({
          where: { requestId },
          data: {
            status: "APPROVED",
            reviewedAt: new Date(),
            reviewedByUserId: actor,
            reviewNote: parsed.data.reviewNote ?? null,
            approvedPaymentId: result.paymentId,
          },
        });
        await this.audit(
          tx,
          tenant,
          actor,
          requestId,
          "EQUB_SAVING_REQUEST_APPROVED",
          { cycleId, ...result },
        );
        // SMS: notify the member who submitted the request that it was approved.
        await this.notifyMember(tx, tenant, request.submittedByUserId, {
          eventType: "EQUB_PAYMENT_REQUEST_APPROVED",
          templateCode: "EQUB_PAYMENT_REQUEST_APPROVED",
          templateVariables: {
            amount: result.amount,
            currency: rules.currency,
            rounds: String(result.rounds),
          },
          subject: "EQUB payment approved",
          message: "Your EQUB payment request has been approved and recorded.",
          sourceEntityType: "EQUB_PAYMENT",
          sourceEntityId: result.paymentId,
          createdByUserId: actor,
          cycleId,
        });
        await createInAppNotifications(tx, {
          tenantId: tenant,
          sourceDomain: "EQUB",
          workspaceId,
          eventType: "EQUB_PAYMENT_REQUEST_APPROVED",
          userIds: [
            request.submittedByUserId,
            ...(await equbParticipantUserIds(tx, tenant, cycleId, [
              request.cycleParticipationId,
            ])),
          ],
          payload: {
            cycleId,
            requestId,
            amount: result.amount,
            rounds: result.rounds,
          },
        });
        return { requestId, status: "APPROVED" as const, ...result };
      },
    );
  }
}
