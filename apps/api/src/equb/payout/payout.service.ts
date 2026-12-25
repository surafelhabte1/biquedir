import { randomUUID } from "node:crypto";
import { enrichAuditContext } from "../../bootstrap/audit-helpers.js";
import { createInAppNotifications, equbParticipantUserIds } from "../../platform/notifications/in-app.js";
import {
  BadRequestException, ConflictException, ForbiddenException,
  NotFoundException, UnauthorizedException,
} from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import { withTenantTransaction, Prisma, type TenantTransaction } from "@biquedir/database";
import type { EqubContracts } from "@biquedir/contracts";
import { EqubValidation, SharedValidation } from "@biquedir/validation";
import {
  AuthenticationRequiredError, resolveAuthorizedRequest,
} from "../../platform/identity-access/authenticated-request.js";
import {
  payoutSignatureConfiguration, payoutSignerSlots, assertFullySigned,
} from "./signatures.service.js";
import { paymentSmsText, queueSms } from "../../comms/emit-sms.js";
import { assertEqubCycleWritable } from "../workspace/cycle-access.js";
import { assertNotSupportAccess } from "../../platform/support-access/support-access.js";

const ACTIVE_PAYMENT = Prisma.sql`pay.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')`;

type PayoutRecord = {
  payoutId: string; period: number; status: string; selectionMethod: string | null;
  winnerPosition: number | null; winnerMemberId: string | null; winnerName: string | null; decidedAt: string | null;
  decidedBy: string | null; collectedAmount: string; paidAmount: string; signedCount: number;
  requiredSignatureCount: number;
  winnerCoNames: string[] | null; soldForIncome: boolean;
  transferredFromName: string | null; transferredToName: string | null;
};

export class EqubPayoutService {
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
      const resolved = await resolveAuthorizedRequest(headers, tenantId, request, now);
      return await withTenantTransaction(resolved.tenant.tenantId, async (tx) => {
        const user = await tx.platformUserAccount.findUnique({
          where: { userId: resolved.tenant.userId },
          select: { accountStatus: true, authUserId: true },
        });
        const tenant = await tx.platformTenant.findFirst({
          where: { tenantId: resolved.tenant.tenantId, lifecycleStatus: "ACTIVE" },
          select: { tenantId: true },
        });
        if (!tenant || user?.accountStatus !== "ACTIVE" || user.authUserId !== resolved.authUserId)
          throw new Permissions.AuthorizationDeniedError();
        await Authorization.authorizeTenantOperation(resolved.tenant, request, now, tx);
        return work(tx, tenant.tenantId, resolved.tenant.userId);
      });
    } catch (error) {
      if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
      if (
        error instanceof Permissions.AuthorizationDeniedError ||
        error instanceof TenantContext.TenantContextResolutionError
      )
        throw new ForbiddenException();
      throw error;
    }
  }

  private async rules(
    tx: TenantTransaction,
    tenant: string,
    workspaceId: string,
    cycleId: string,
    writable = false,
  ) {
    if (!SharedValidation.UuidSchema.safeParse(cycleId).success) throw new BadRequestException();
    if (writable) {
      await assertEqubCycleWritable(tx, tenant, workspaceId, cycleId);
    }
    const cycle = await tx.equbCycle.findFirst({
      where: { tenantId: tenant, equbWorkspaceId: workspaceId, equbCycleId: cycleId },
      select: { equbCycleId: true },
    });
    if (!cycle) throw new NotFoundException();
    const snapshot = await tx.equbCycleRuleSnapshot.findFirst({
      where: { tenantId: tenant, equbCycleId: cycleId },
      orderBy: { versionNo: "desc" },
      select: { rulePayload: true },
    });
    if (!snapshot) throw new ConflictException("Cycle has no configuration snapshot.");
    const parsed = EqubValidation.RulesSchema.safeParse(snapshot.rulePayload);
    if (!parsed.success) throw new ConflictException("Saved cycle configuration is invalid.");
    const positions = await tx.equbCycleParticipation.count({
      where: { tenantId: tenant, equbCycleId: cycleId, currentStatus: "ACTIVE" },
    });
    return { rules: parsed.data, positions };
  }

  /**
   * The pot is the round's saving times the number of positions. Collected is what
   * members actually paid for that round, and paid is what has reached the winner,
   * so a part-paid payout is visible rather than hidden behind a boolean.
   */
  private rows(tx: TenantTransaction, tenant: string, cycleId: string) {
    return tx.$queryRaw<PayoutRecord[]>`
      SELECT pay.payout_id AS "payoutId",
        pay.period AS period,
        pay.status AS status,
        pay.selection_method AS "selectionMethod",
        pay.winner_position AS "winnerPosition",
        pay.winner_member_id AS "winnerMemberId",
        COALESCE(
          NULLIF(concat_ws(' ', p.given_name, p.father_name), ''),
          NULLIF(concat_ws(' ', wp.given_name, wp.father_name), '')
        ) AS "winnerName",
        pay.selected_at::text AS "decidedAt",
        COALESCE(selector_role."roleCode", 'OFFICER') AS "decidedBy",
        COALESCE(collected.total, 0)::text AS "collectedAmount",
        COALESCE(paid.total, 0)::text AS "paidAmount",
        COALESCE(sig.total, 0)::int AS "signedCount",
        0::int AS "requiredSignatureCount",
        co.names AS "winnerCoNames",
        EXISTS (
          SELECT 1 FROM equb.cycle_income ci
          WHERE ci.payout_id = pay.payout_id AND ci.tenant_id = pay.tenant_id AND ci.source = 'ROUND_SALE'
        ) AS "soldForIncome",
        moved."fromName" AS "transferredFromName",
        moved."toName" AS "transferredToName"
      FROM equb.payout pay
      LEFT JOIN LATERAL (
        SELECT array_agg(COALESCE(
          NULLIF(sh.person_name, ''),
          NULLIF(concat_ws(' ', su.given_name, su.father_name), ''),
          'Share holder'
        ) ORDER BY sh.joined_at) AS names
        FROM equb.cycle_participation wcp
        JOIN equb.position_share_holder sh
          ON sh.primary_participation_id = wcp.cycle_participation_id AND sh.current_status = 'ACTIVE'
        LEFT JOIN platform.user_account su ON su.user_id = sh.user_id
        WHERE wcp.tenant_id = pay.tenant_id AND wcp.equb_cycle_id = pay.equb_cycle_id
          AND wcp.participation_no = pay.winner_position AND wcp.current_status = 'ACTIVE'
      ) co ON true
      LEFT JOIN LATERAL (
        SELECT concat_ws(' ', sp.given_name, sp.father_name) AS "fromName",
          concat_ws(' ', bp.given_name, bp.father_name) AS "toName"
        FROM equb.turn_transfer tt
        JOIN platform.user_account sp ON sp.user_id = tt.seller_user_id
        JOIN platform.user_account bp ON bp.user_id = tt.buyer_user_id
        WHERE tt.payout_id = pay.payout_id AND tt.tenant_id = pay.tenant_id AND tt.status = 'APPROVED'
        ORDER BY tt.requested_at DESC
        LIMIT 1
      ) moved ON true
      LEFT JOIN platform.user_account p ON p.user_id = pay.winner_member_id
      LEFT JOIN equb.cycle_participation wpos
        ON wpos.tenant_id = pay.tenant_id AND wpos.equb_cycle_id = pay.equb_cycle_id
        AND wpos.participation_no = pay.winner_position AND wpos.current_status = 'ACTIVE'
      LEFT JOIN platform.user_account wp ON wp.user_id = wpos.user_id
      LEFT JOIN LATERAL (
        SELECT r.role_code AS "roleCode"
        FROM platform.role_assignment ra
        JOIN platform.role r ON r.role_id = ra.role_id
        JOIN platform.tenant_access ta
          ON ta.user_id = ra.user_id AND ta.tenant_id = ra.tenant_id AND ta.access_status = 'ACTIVE'
        WHERE ra.user_id::text = pay.selected_by AND ra.tenant_id = pay.tenant_id
          AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
        ORDER BY CASE r.role_code
          WHEN 'CHAIRPERSON' THEN 1 WHEN 'SECRETARY' THEN 2 WHEN 'COLLECTOR' THEN 3 ELSE 4
        END
        LIMIT 1
      ) selector_role ON true
      LEFT JOIN LATERAL (
        SELECT sum(LEAST(COALESCE(a.allocated, 0), si.amount)) AS total
        FROM equb.contribution_schedule_item si
        LEFT JOIN LATERAL (
          SELECT sum(al.allocated_amount) AS allocated
          FROM finance.payment_allocation al
          JOIN finance.payment pay2 ON pay2.payment_id = al.payment_id AND pay2.tenant_id = al.tenant_id
          WHERE al.obligation_identity_id = si.obligation_identity_id AND al.tenant_id = si.tenant_id
            AND pay2.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')
        ) a ON true
        WHERE si.tenant_id = pay.tenant_id AND si.equb_cycle_id = pay.equb_cycle_id
          AND si.due_session_no = pay.period AND si.status NOT IN ('CANCELLED','VOID')
      ) collected ON true
      LEFT JOIN LATERAL (
        SELECT sum(COALESCE(pf.amount, 0)) AS total
        FROM equb.payout_disbursement pf
        WHERE pf.payout_id = pay.payout_id AND pf.tenant_id = pay.tenant_id AND pf.fulfilled
      ) paid ON true
      LEFT JOIN LATERAL (
        SELECT count(*) AS total FROM equb.payout_signature ps
        WHERE ps.payout_id = pay.payout_id AND ps.signed_at IS NOT NULL
      ) sig ON true
      WHERE pay.tenant_id = ${tenant}::uuid AND pay.equb_cycle_id = ${cycleId}::uuid
        AND pay.status NOT IN ('REVERSED','CANCELLED','VOID')
      ORDER BY pay.period DESC`;
  }

  private toRow(
    record: PayoutRecord,
    pot: Prisma.Decimal,
    currency: string,
  ): EqubContracts.PayoutRow {
    const paid = new Prisma.Decimal(record.paidAmount);
    // A sale or a turn that changed hands is known by its own record, not by the
    // selection method, which both leave as an agreed order.
    const decision: EqubContracts.PayoutDecision =
      record.soldForIncome || record.selectionMethod === "SOLD" ? "SOLD"
        : record.transferredFromName || record.selectionMethod === "TRANSFER" ? "TRANSFERRED" : "DRAWN";
    return {
      payoutId: record.payoutId,
      period: record.period,
      decision,
      status: record.status,
      winnerPosition: record.winnerPosition,
      winnerName: record.winnerName,
      winnerCoNames: record.winnerCoNames ?? [],
      transferredFromName: record.transferredFromName,
      transferredToName: record.transferredToName,
      potAmount: pot.toString(),
      collectedAmount: record.collectedAmount,
      paidAmount: record.paidAmount,
      outstandingAmount: Prisma.Decimal.max(new Prisma.Decimal(0), pot.minus(paid)).toString(),
      currency,
      signedCount: record.signedCount,
      requiredSignatureCount: record.requiredSignatureCount,
      decidedAt: record.decidedAt,
      finished: record.status === "FULFILLED",
    };
  }

  /** Newest round first; one row per round whether it was drawn, sold or transferred. */
  table(headers: Headers, tenantId: string, workspaceId: string, cycleId: string) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant) => {
      const { rules, positions } = await this.rules(tx, tenant, workspaceId, cycleId);
      const [records, settlements, signerConfiguration] = await Promise.all([
        this.rows(tx, tenant, cycleId),
        tx.equbParticipationExitSettlement.findMany({
          where: { tenantId: tenant, equbCycleId: cycleId, status: { not: "CANCELLED" } },
          include: {
            memberRef: { select: { givenName: true, fatherName: true, grandfatherName: true } },
          },
          orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        }),
        payoutSignatureConfiguration(tx, tenant, cycleId),
      ]);
      const signatureRows = records.length ? await tx.equbPayoutSignature.findMany({
        where: { tenantId: tenant, payoutId: { in: records.map((record) => record.payoutId) } },
        select: { payoutId: true, role: true, signatoryUserId: true, signedAt: true },
      }) : [];
      const signaturesByPayout = new Map<string, typeof signatureRows>();
      for (const row of signatureRows) signaturesByPayout.set(row.payoutId, [...(signaturesByPayout.get(row.payoutId) ?? []), row]);
      const pot = new Prisma.Decimal(rules.contributionAmount).mul(positions);
      return {
        rows: records.map((record) => {
          const required = payoutSignerSlots(signerConfiguration, record.winnerMemberId, record.winnerName, record.winnerPosition);
          const saved = signaturesByPayout.get(record.payoutId) ?? [];
          const signedCount = required.filter((slot) => saved.some((row) =>
            row.role === slot.role && row.signedAt !== null,
          )).length;
          return this.toRow({ ...record, signedCount, requiredSignatureCount: required.length }, pot, rules.currency);
        }),
        currency: rules.currency,
        savingPerRound: rules.contributionAmount,
        positions,
        exitSettlements: settlements.map((settlement) => ({
          exitSettlementId: settlement.exitSettlementId,
          positions: Array.isArray(settlement.positions) ? settlement.positions.map(Number) : [],
          memberName: [settlement.memberRef.givenName, settlement.memberRef.fatherName, settlement.memberRef.grandfatherName].filter(Boolean).join(" ") || "Member",
          amount: settlement.amount.toString(),
          currency: settlement.currency,
          status: settlement.status as "DUE" | "PAID",
          createdAt: settlement.createdAt.toISOString(),
          paidAt: settlement.paidAt?.toISOString(),
          paymentMethod: settlement.paymentMethod ?? undefined,
          externalReference: settlement.externalReference ?? undefined,
        })),
      } satisfies EqubContracts.PayoutTable;
    });
  }

  payExitSettlement(
    headers: Headers, tenantId: string, workspaceId: string, cycleId: string,
    settlementId: string, input: unknown,
  ) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_CONFIGURE", workspaceId, async (tx, tenant, actor) => {
      await assertNotSupportAccess(tx, tenant, actor, "pay out");
      await assertEqubCycleWritable(tx, tenant, workspaceId, cycleId);
      if (!SharedValidation.UuidSchema.safeParse(settlementId).success) throw new BadRequestException();
      if (!input || typeof input !== "object" || Array.isArray(input)) throw new BadRequestException("Enter payment details.");
      const body = input as Record<string, unknown>;
      const methods = ["CASH", "MOBILE_TRANSFER", "BRANCH_TRANSFER"];
      if (typeof body.paymentMethod !== "string" || !methods.includes(body.paymentMethod))
        throw new BadRequestException("Choose how the savings were returned.");
      const reference = typeof body.externalReference === "string" ? body.externalReference.trim() : "";
      if (reference.length > 200) throw new BadRequestException("Payment reference is too long.");

      const updated = await tx.equbParticipationExitSettlement.updateMany({
        where: { exitSettlementId: settlementId, tenantId: tenant, equbCycleId: cycleId, status: "DUE" },
        data: {
          status: "PAID", paidAt: new Date(), paidByUserId: actor,
          paymentMethod: body.paymentMethod, externalReference: reference || null,
        },
      });
      if (updated.count !== 1) {
        const exists = await tx.equbParticipationExitSettlement.findFirst({
          where: { exitSettlementId: settlementId, tenantId: tenant, equbCycleId: cycleId },
          select: { exitSettlementId: true },
        });
        if (!exists) throw new NotFoundException();
        throw new ConflictException("This return is already paid or cancelled.");
      }
      await tx.auditAuditEvent.create({
        data: {
          tenantId: tenant, actorUserId: actor, effectiveActorUserId: actor, domain: "EQUB",
          resourceType: "EQUB_PARTICIPATION_EXIT_SETTLEMENT", resourceId: settlementId,
          action: "EQUB_PARTICIPATION_SAVINGS_RETURNED", correlationId: randomUUID(),
          contextJson: enrichAuditContext({ cycleId, paymentMethod: body.paymentMethod, externalReference: reference || null }),
        },
      });
      return { exitSettlementId: settlementId, status: "PAID" as const };
    });
  }

  detail(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, payoutId: string) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_READ", workspaceId, async (tx, tenant) => {
      if (!SharedValidation.UuidSchema.safeParse(payoutId).success) throw new BadRequestException();
      const { rules, positions } = await this.rules(tx, tenant, workspaceId, cycleId);
      const pot = new Prisma.Decimal(rules.contributionAmount).mul(positions);
      const record = (await this.rows(tx, tenant, cycleId)).find((row) => row.payoutId === payoutId);
      if (!record) throw new NotFoundException();

      const [disbursements, signatureRows] = await Promise.all([
        tx.$queryRaw<Array<{
          fulfillmentId: string; amount: string; paidAt: string; paymentMethod: string;
          reference: string | null; evidence: string | null; recordedBy: string | null;
        }>>`
          SELECT pf.fulfillment_id AS "fulfillmentId",
            COALESCE(pf.amount, 0)::text AS amount,
            pf.fulfilled_at::text AS "paidAt",
            pf.payment_method AS "paymentMethod",
            pf.payment_reference AS reference,
            pf.payment_evidence AS evidence,
            COALESCE(NULLIF(concat_ws(' ', u.given_name, u.father_name), ''), u.login_identifier) AS "recordedBy"
          FROM equb.payout_disbursement pf
          LEFT JOIN platform.user_account u ON u.user_id::text = pf.fulfilled_by
          WHERE pf.payout_id = ${payoutId}::uuid AND pf.tenant_id = ${tenant}::uuid AND pf.fulfilled
          ORDER BY pf.fulfilled_at DESC`,
        tx.equbPayoutSignature.findMany({
          where: { tenantId: tenant, payoutId },
          select: { role: true, signatoryLabel: true, signatoryUserId: true, signedAt: true },
        }),
      ]);
      const byRole = new Map(signatureRows.map((row) => [row.role, row]));
      const signerConfiguration = await payoutSignatureConfiguration(tx, tenant, cycleId);
      const requiredSigners = payoutSignerSlots(
        signerConfiguration, record.winnerMemberId, record.winnerName, record.winnerPosition,
      );
      const signedRequiredCount = requiredSigners.filter((slot) => byRole.get(slot.role)?.signedAt).length;

      // A shared position is one winner made of several holders, so the pot
      // divides between them by the share each one saves.
      const holderRows = record.winnerPosition === null ? [] : await tx.$queryRaw<Array<{ name: string; fraction: string }>>`
        SELECT holder.name, holder.fraction::text AS fraction
        FROM equb.cycle_participation cp
        CROSS JOIN LATERAL (
          SELECT concat_ws(' ', p.given_name, p.father_name) AS name,
            cp.contribution_fraction AS fraction, 0 AS rank, cp.joined_at AS joined
          FROM platform.user_account p WHERE p.user_id = cp.user_id
          UNION ALL
          SELECT COALESCE(
              NULLIF(sh.person_name, ''),
              NULLIF(concat_ws(' ', su.given_name, su.father_name), ''),
              'Share holder'
            ), sh.contribution_fraction, 1, sh.joined_at
          FROM equb.position_share_holder sh
          LEFT JOIN platform.user_account su ON su.user_id = sh.user_id
          WHERE sh.primary_participation_id = cp.cycle_participation_id AND sh.current_status = 'ACTIVE'
        ) holder
        WHERE cp.tenant_id = ${tenant}::uuid AND cp.equb_cycle_id = ${cycleId}::uuid
          AND cp.participation_no = ${record.winnerPosition} AND cp.current_status = 'ACTIVE'
        ORDER BY holder.rank, holder.joined`;

      return {
        ...this.toRow({ ...record, signedCount: signedRequiredCount, requiredSignatureCount: requiredSigners.length }, pot, rules.currency),
        holders: holderRows.map((row) => ({
          name: row.name,
          fraction: row.fraction,
          amount: pot.mul(row.fraction).toDecimalPlaces(2).toString(),
        })),
        selectionMethod: record.selectionMethod,
        decidedBy: record.decidedBy,
        signatures: requiredSigners.map((slot) => {
            const row = byRole.get(slot.role);
            const signed = !!row?.signedAt;
            const sameSigner = !!row && row.signatoryUserId === slot.userId;
            return {
              role: slot.role,
              label: signed ? row?.signatoryLabel ?? slot.label : slot.label,
              assigned: slot.assigned || signed,
              signed,
              signedAt: row?.signedAt?.toISOString() ?? null,
              codeIssued: !!row && (sameSigner || signed),
            };
          }),
        disbursements,
      } satisfies EqubContracts.PayoutDetail;
    });
  }

  /**
   * Hands money to the winner. Defaults to everything collected that has not already
   * been paid out, and refuses to pay out more than has actually been collected.
   */
  disburse(
    headers: Headers, tenantId: string, workspaceId: string, cycleId: string,
    payoutId: string, input: unknown,
  ) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_CONFIGURE", workspaceId, async (tx, tenant, actor) => {
      await assertNotSupportAccess(tx, tenant, actor, "pay out");
      if (!SharedValidation.UuidSchema.safeParse(payoutId).success) throw new BadRequestException();
      const parsed = EqubValidation.DisbursePayoutSchema.safeParse(input);
      if (!parsed.success)
        throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the disbursement.");
      const value = parsed.data;

      const { rules, positions } = await this.rules(tx, tenant, workspaceId, cycleId, true);
      const pot = new Prisma.Decimal(rules.contributionAmount).mul(positions);
      // Serialize disbursements for this payout so concurrent requests cannot
      // both spend the same newly collected balance.
      const locked = await tx.$queryRaw<Array<{ payoutId: string }>>`
        SELECT payout_id AS "payoutId" FROM equb.payout
        WHERE payout_id = ${payoutId}::uuid AND tenant_id = ${tenant}::uuid
          AND equb_cycle_id = ${cycleId}::uuid
        FOR UPDATE`;
      if (!locked.length) throw new NotFoundException();
      const record = (await this.rows(tx, tenant, cycleId)).find((row) => row.payoutId === payoutId);
      if (!record) throw new NotFoundException();

      const collected = new Prisma.Decimal(record.collectedAmount);
      const alreadyPaid = new Prisma.Decimal(record.paidAmount);
      const available = Prisma.Decimal.max(
        new Prisma.Decimal(0),
        Prisma.Decimal.min(collected.minus(alreadyPaid), pot.minus(alreadyPaid)),
      );
      if (record.status === "FULFILLED" && available.lessThanOrEqualTo(0))
        throw new ConflictException("This payout is already finished and has no new collected amount to pay.");

      // A finished payout may be reopened only when later collections have created
      // a real unpaid balance. Existing winner, draw, and signatures stay in place.
      if (record.status === "FULFILLED") {
        await tx.$executeRaw`
          UPDATE equb.payout SET status = 'AUTHORIZED', updated_at = NOW()
          WHERE payout_id = ${payoutId}::uuid AND tenant_id = ${tenant}::uuid AND status = 'FULFILLED'`;
        await tx.auditAuditEvent.create({
          data: {
            tenantId: tenant, actorUserId: actor, effectiveActorUserId: actor, domain: "EQUB",
            resourceType: "EQUB_PAYOUT", resourceId: payoutId, action: "EQUB_PAYOUT_REOPENED_FOR_LATE_COLLECTION",
            correlationId: randomUUID(),
            contextJson: enrichAuditContext({ cycleId, collected: collected.toString(), alreadyPaid: alreadyPaid.toString(), available: available.toString() }),
          },
        });
      }

      // Draw, then signatures, then pay. The original completed signatures authorize
      // the top-up; no new draw or signature round is created.
      await assertFullySigned(tx, tenant, payoutId);
      const amount = value.amount !== undefined ? new Prisma.Decimal(value.amount) : available;

      if (amount.lessThanOrEqualTo(0))
        throw new ConflictException("Nothing has been collected that is not already paid out.");
      if (amount.greaterThan(available))
        throw new ConflictException(
          `Only ${available.toString()} has been collected and not yet paid out, so that cannot be handed over.`,
        );
      if (alreadyPaid.plus(amount).greaterThan(pot))
        throw new ConflictException(`That would pay more than the pot of ${pot.toString()}.`);

      await tx.$executeRaw`
        INSERT INTO equb.payout_disbursement (
          tenant_id, payout_id, fulfilled, fulfilled_by, fulfilled_at,
          payment_method, payment_reference, payment_evidence, notes, amount
        ) VALUES (
          ${tenant}::uuid, ${payoutId}::uuid, true, ${actor}, NOW(),
          ${value.paymentMethod}::text, ${value.reference ?? null}, ${value.evidence ?? null},
          ${value.notes ?? null}, ${amount.toString()}::numeric
        )`;

      const paid = alreadyPaid.plus(amount);
      // Finishing is the officer's call, so a fully paid pot still waits to be closed.
      const finish = value.finish === true || paid.greaterThanOrEqualTo(pot);
      if (finish) {
        await tx.$executeRaw`
          UPDATE equb.payout SET status = 'FULFILLED', updated_at = NOW()
          WHERE payout_id = ${payoutId}::uuid AND tenant_id = ${tenant}::uuid`;
      }
      await tx.auditAuditEvent.create({
        data: {
          tenantId: tenant, actorUserId: actor, effectiveActorUserId: actor, domain: "EQUB",
          resourceType: "EQUB_PAYOUT", resourceId: payoutId, action: "EQUB_PAYOUT_DISBURSED",
          correlationId: randomUUID(),
          contextJson: enrichAuditContext({ cycleId, amount: amount.toString(), paid: paid.toString(), finished: finish }),
        },
      });
      // SMS: notify the winner that their payout was disbursed.
      const [winner] = await tx.$queryRaw<Array<{ userId: string | null; phone: string | null }>>`
        SELECT p.winner_member_id AS "userId", u.phone AS phone
        FROM equb.payout p
        LEFT JOIN platform.user_account u ON u.user_id = p.winner_member_id AND u.account_status = 'ACTIVE'
        WHERE p.payout_id = ${payoutId}::uuid AND p.tenant_id = ${tenant}::uuid`;
      if (winner?.userId && winner.phone) {
        await queueSms(tx, {
          tenantId: tenant,
          sourceDomain: "EQUB",
          equbCycleId: cycleId,
          sourceEntityType: "EQUB_PAYOUT",
          sourceEntityId: payoutId,
          eventType: "EQUB_PAYOUT_DISBURSED",
          subject: "EQUB payout",
          message: paymentSmsText("sent", amount.toString(), "ETB"),
          recipients: [{ userId: winner.userId, phone: winner.phone, roleContext: "EQUB_WINNER" }],
          templateVariables: { amount: amount.toFixed(2), currency: "ETB" },
          createdByUserId: actor,
        });
      }
      const paidPayout = await tx.$queryRaw<Array<{ period: number; winnerPosition: number | null }>>`
        SELECT period, winner_position AS "winnerPosition" FROM equb.payout
        WHERE payout_id = ${payoutId}::uuid AND tenant_id = ${tenant}::uuid`;
      const winnerPosition = paidPayout[0]?.winnerPosition;
      const winnerRows = winnerPosition === null || winnerPosition === undefined ? [] : await tx.equbCycleParticipation.findMany({ where: { tenantId: tenant, equbCycleId: cycleId, participationNo: winnerPosition, currentStatus: "ACTIVE" }, select: { cycleParticipationId: true } });
      await createInAppNotifications(tx, { tenantId: tenant, sourceDomain: "EQUB", workspaceId, eventType: "EQUB_PAYOUT_PAID", userIds: await equbParticipantUserIds(tx, tenant, cycleId, winnerRows.map((row) => row.cycleParticipationId)), payload: { cycleId, payoutId, round: paidPayout[0]?.period ?? null, amount: amount.toString(), paid: paid.toString(), finished: finish } });
      return this.detail(headers, tenantId, workspaceId, cycleId, payoutId);
    });
  }

  /** Closes a payout the officers consider settled, even if the pot never filled. */
  finish(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, payoutId: string) {
    return this.operation(headers, tenantId, "EQUB_CYCLE_CONFIGURE", workspaceId, async (tx, tenant, actor) => {
      await assertNotSupportAccess(tx, tenant, actor, "finish payouts");
      if (!SharedValidation.UuidSchema.safeParse(payoutId).success) throw new BadRequestException();
      await this.rules(tx, tenant, workspaceId, cycleId, true);
      const record = (await this.rows(tx, tenant, cycleId)).find((row) => row.payoutId === payoutId);
      if (!record) throw new NotFoundException();
      if (record.status === "FULFILLED") throw new ConflictException("This payout is already finished.");
      if (new Prisma.Decimal(record.paidAmount).lessThanOrEqualTo(0))
        throw new ConflictException("Nothing has been paid to the winner yet.");
      await tx.$executeRaw`
        UPDATE equb.payout SET status = 'FULFILLED', updated_at = NOW()
        WHERE payout_id = ${payoutId}::uuid AND tenant_id = ${tenant}::uuid`;
      await tx.auditAuditEvent.create({
        data: {
          tenantId: tenant, actorUserId: actor, effectiveActorUserId: actor, domain: "EQUB",
          resourceType: "EQUB_PAYOUT", resourceId: payoutId, action: "EQUB_PAYOUT_FINISHED",
          correlationId: randomUUID(), contextJson: enrichAuditContext({ cycleId, paid: record.paidAmount }),
        },
      });
      return { payoutId, finished: true };
    });
  }
}
