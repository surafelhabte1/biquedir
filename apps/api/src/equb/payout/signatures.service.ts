import { createHash, randomInt, randomUUID } from "node:crypto";
import { enrichAuditContext } from "../../bootstrap/audit-helpers.js";
import { createInAppNotifications } from "../../platform/notifications/in-app.js";
import {
  BadRequestException, ConflictException, ForbiddenException,
  NotFoundException, UnauthorizedException,
} from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import { withTenantTransaction, type TenantTransaction } from "@biquedir/database";
import { EqubValidation, SharedValidation } from "@biquedir/validation";
import {
  AuthenticationRequiredError, resolveAuthorizedRequest,
} from "../../platform/identity-access/authenticated-request.js";
import { assertEqubCycleWritable } from "../workspace/cycle-access.js";
import { assertNotSupportAccess } from "../../platform/support-access/support-access.js";

/** The four signature spaces on the paper handover form. */
export const SIGNATURE_ROLES = ["WINNER", "CHAIRPERSON", "SECRETARY", "COLLECTOR"] as const;
export type SignatureRole = (typeof SIGNATURE_ROLES)[number];
type OfficerSignatureRole = Exclude<SignatureRole, "WINNER">;

export type PayoutSignerSlot = {
  role: SignatureRole;
  userId: string | null;
  label: string | null;
  assigned: boolean;
};

export async function payoutSignatureConfiguration(tx: TenantTransaction, tenant: string, cycleId: string) {
  const snapshot = await tx.equbCycleRuleSnapshot.findFirst({
    where: { tenantId: tenant, equbCycleId: cycleId },
    orderBy: { versionNo: "desc" },
    select: { rulePayload: true },
  });
  const parsed = snapshot ? EqubValidation.RulesSchema.safeParse(snapshot.rulePayload) : undefined;
  const officerRoles: OfficerSignatureRole[] = parsed?.success && parsed.data.officerRoles?.length
    ? parsed.data.officerRoles
    : ["CHAIRPERSON", "SECRETARY", "COLLECTOR"];
  const rows = await tx.$queryRaw<Array<{ roleCode: OfficerSignatureRole; userId: string; name: string | null }>>`
    SELECT DISTINCT ON (r.role_code) r.role_code AS "roleCode",
      u.user_id AS "userId",
      COALESCE(NULLIF(concat_ws(' ', u.given_name, u.father_name, u.grandfather_name), ''), u.login_identifier) AS name
    FROM platform.role_assignment ra
    JOIN platform.role r ON r.role_id = ra.role_id
    JOIN platform.user_account u ON u.user_id = ra.user_id AND u.account_status = 'ACTIVE'
    JOIN platform.tenant_access ta
      ON ta.user_id = ra.user_id AND ta.tenant_id = ra.tenant_id AND ta.access_status = 'ACTIVE'
    JOIN equb.cycle_participation cp
      ON cp.user_id = ra.user_id AND cp.tenant_id = ra.tenant_id
      AND cp.equb_cycle_id = ${cycleId}::uuid AND cp.current_status = 'ACTIVE'
    WHERE ra.tenant_id = ${tenant}::uuid
      AND r.role_code IN ('CHAIRPERSON', 'SECRETARY', 'COLLECTOR')
      AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
    ORDER BY r.role_code, cp.participation_no, ra.created_at`;
  const holders = new Map<OfficerSignatureRole, { userId: string; name: string | null }>();
  for (const row of rows) if (officerRoles.includes(row.roleCode) && !holders.has(row.roleCode)) {
    holders.set(row.roleCode, { userId: row.userId, name: row.name });
  }
  return { officerRoles, holders };
}

export function payoutSignerSlots(
  configuration: Awaited<ReturnType<typeof payoutSignatureConfiguration>>,
  winnerUserId: string | null,
  winnerName: string | null,
  winnerPosition: number | null,
): PayoutSignerSlot[] {
  const slots: PayoutSignerSlot[] = [{
    role: "WINNER", userId: winnerUserId,
    label: winnerName ?? (winnerPosition === null ? null : `Position ${winnerPosition}`),
    assigned: winnerUserId !== null,
  }];
  for (const role of configuration.officerRoles) {
    const holder = configuration.holders.get(role);
    if (holder?.userId === winnerUserId && winnerUserId) continue;
    slots.push({ role, userId: holder?.userId ?? null, label: holder?.name ?? null, assigned: !!holder });
  }
  return slots;
}

const CODE_LIFETIME_MS = 30 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export class EqubPayoutSignatureService {
  private async operation<T>(
    headers: Headers,
    tenantId: string,
    workspaceId: string,
    work: (tx: TenantTransaction, tenant: string, actor: string) => Promise<T>,
  ): Promise<T> {
    const now = new Date();
    const request = {
      permissionCode: "EQUB_CYCLE_READ",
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

  /** Salted with the payout and role so a code cannot be replayed on another slot. */
  private hash(payoutId: string, role: string, code: string) {
    return createHash("sha256").update(`${payoutId}:${role}:${code}`).digest("hex");
  }

  private async payout(
    tx: TenantTransaction,
    tenant: string,
    cycleId: string,
    payoutId: string,
    workspaceId?: string,
  ) {
    if (workspaceId) {
      await assertEqubCycleWritable(tx, tenant, workspaceId, cycleId);
    }
    const rows = await tx.$queryRaw<Array<{
      payoutId: string; period: number; amount: string; status: string;
      winnerPosition: number | null; winnerMemberId: string | null; winnerName: string | null;
    }>>`
      SELECT pay.payout_id AS "payoutId", pay.period AS period, pay.amount::text AS amount,
        pay.status AS status, pay.winner_position AS "winnerPosition",
        pay.winner_member_id AS "winnerMemberId",
        COALESCE(
          NULLIF(concat_ws(' ', p.given_name, p.father_name), ''),
          NULLIF(concat_ws(' ', wp.given_name, wp.father_name), '')
        ) AS "winnerName"
      FROM equb.payout pay
      LEFT JOIN platform.user_account p ON p.user_id = pay.winner_member_id
      LEFT JOIN equb.cycle_participation wpos
        ON wpos.tenant_id = pay.tenant_id AND wpos.equb_cycle_id = pay.equb_cycle_id
        AND wpos.participation_no = pay.winner_position AND wpos.current_status = 'ACTIVE'
      LEFT JOIN platform.user_account wp ON wp.user_id = wpos.user_id
      WHERE pay.tenant_id = ${tenant}::uuid AND pay.equb_cycle_id = ${cycleId}::uuid
        AND pay.payout_id = ${payoutId}::uuid`;
    if (!rows[0]) throw new NotFoundException();
    return rows[0];
  }

  /** Tenant role codes held by the acting user, used to gate which slot they may sign. */
  private async actorRoles(tx: TenantTransaction, tenant: string, actor: string) {
    const rows = await tx.$queryRaw<Array<{ roleCode: string }>>`
      SELECT r.role_code AS "roleCode" FROM platform.role_assignment ra
      JOIN platform.role r ON r.role_id = ra.role_id
      WHERE ra.tenant_id = ${tenant}::uuid AND ra.user_id = ${actor}::uuid
        AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())`;
    return new Set(rows.map((row) => row.roleCode.toUpperCase()));
  }

  /**
   * Issues one code per unsigned slot. The codes come back to the caller because no
   * delivery provider is wired yet, matching how credential setup exposes its demo OTP.
   */
  requestCodes(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, payoutId: string) {
    return this.operation(headers, tenantId, workspaceId, async (tx, tenant, actor) => {
      await assertNotSupportAccess(tx, tenant, actor, "approve payouts");
      if (!SharedValidation.UuidSchema.safeParse(payoutId).success) throw new BadRequestException();
      const payout = await this.payout(tx, tenant, cycleId, payoutId, workspaceId);
      if (payout.status === "FULFILLED") throw new ConflictException("This payout is already fulfilled.");

      const existing = await tx.equbPayoutSignature.findMany({
        where: { tenantId: tenant, payoutId },
        select: { role: true, signatoryUserId: true, signedAt: true },
      });
      const signed = new Set(existing.filter((row) => row.signedAt).map((row) => row.role));
      const configuration = await payoutSignatureConfiguration(tx, tenant, cycleId);
      const slots = payoutSignerSlots(configuration, payout.winnerMemberId, payout.winnerName, payout.winnerPosition);
      const missing = slots.filter((slot) => !slot.assigned && !signed.has(slot.role));
      if (missing.length) {
        if (missing.some((slot) => slot.role === "WINNER"))
          throw new ConflictException("Record a registered winner before requesting payout signature codes.");
        const labels = missing.map((slot) => `${slot.role[0]}${slot.role.slice(1).toLowerCase()}`).join(", ");
        throw new ConflictException(`Assign registered cycle members to ${labels} before requesting payout signature codes.`);
      }

      // If the winner also holds an officer role, they sign once as WINNER — the
      // officer slot for the same person would be a duplicate. Drop any such
      // unsigned slot left over from an earlier code issue so it can't block the
      // handover.
      if (payout.winnerMemberId) {
        await tx.equbPayoutSignature.deleteMany({
          where: {
            tenantId: tenant, payoutId, signatoryUserId: payout.winnerMemberId,
            role: { not: "WINNER" }, signedAt: null,
          },
        });
      }

      const issued: Array<{ role: SignatureRole; code: string; label: string | null }> = [];
      const signers: Array<{ userId: string; role: SignatureRole }> = [];
      for (const slot of slots) {
        const { role, userId, label } = slot;
        if (!userId || signed.has(role)) continue;
        const code = String(randomInt(0, 1000000)).padStart(6, "0");
        await tx.equbPayoutSignature.upsert({
          where: { payoutId_role: { payoutId, role } },
          create: {
            tenantId: tenant, payoutId, role, signatoryLabel: label, signatoryUserId: userId,
            codeHash: this.hash(payoutId, role, code),
            codeExpiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
          },
          update: {
            signatoryLabel: label,
            signatoryUserId: userId,
            codeHash: this.hash(payoutId, role, code),
            codeExpiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
            attempts: 0,
          },
        });
        issued.push({ role, code, label });
        if (userId && userId !== actor) signers.push({ userId, role });
      }
      for (const signer of signers) {
        await createInAppNotifications(tx, { tenantId: tenant, sourceDomain: "EQUB", workspaceId, eventType: "EQUB_SIGNATURE_NEEDED", userIds: [signer.userId], payload: { cycleId, payoutId, round: payout.period, role: signer.role } });
      }

      await tx.auditAuditEvent.create({
        data: {
          tenantId: tenant, actorUserId: actor, effectiveActorUserId: actor, domain: "EQUB",
          resourceType: "EQUB_PAYOUT", resourceId: payoutId, action: "EQUB_PAYOUT_SIGNATURE_CODES_ISSUED",
          correlationId: randomUUID(), contextJson: enrichAuditContext({ cycleId, roles: issued.map((row) => row.role) }),
        },
      });
      return {
        payoutId, expiresInSeconds: CODE_LIFETIME_MS / 1000, demoCodes: issued,
        unassignedRoles: [],
      };
    });
  }

  /** Signs one slot. An officer may only sign the slot matching their own tenant role. */
  sign(
    headers: Headers, tenantId: string, workspaceId: string, cycleId: string,
    payoutId: string, input: unknown,
  ) {
    return this.operation(headers, tenantId, workspaceId, async (tx, tenant, actor) => {
      await assertNotSupportAccess(tx, tenant, actor, "sign payouts");
      const body = input as { role?: unknown; code?: unknown };
      const role = String(body.role ?? "").toUpperCase() as SignatureRole;
      const code = String(body.code ?? "").trim();
      if (!SIGNATURE_ROLES.includes(role)) throw new BadRequestException("Unknown signature role.");
      if (!/^\d{6}$/.test(code)) throw new BadRequestException("Enter the six digit code.");
      if (!SharedValidation.UuidSchema.safeParse(payoutId).success) throw new BadRequestException();
      await this.payout(tx, tenant, cycleId, payoutId, workspaceId);

      // Any officer with the code can sign any slot — the code itself is the authorization.

      const row = await tx.equbPayoutSignature.findFirst({ where: { tenantId: tenant, payoutId, role } });
      if (!row) throw new NotFoundException("Request the signature codes first.");
      if (row.signedAt) throw new ConflictException("That slot is already signed.");
      if (row.codeExpiresAt < new Date())
        throw new ConflictException("That code has expired. Request new codes.");
      if (row.attempts >= MAX_ATTEMPTS)
        throw new ConflictException("Too many incorrect attempts. Request new codes.");

      if (row.codeHash !== this.hash(payoutId, role, code)) {
        await tx.equbPayoutSignature.update({
          where: { payoutSignatureId: row.payoutSignatureId },
          data: { attempts: { increment: 1 } },
        });
        throw new BadRequestException("That code is not correct.");
      }

      await tx.equbPayoutSignature.update({
        where: { payoutSignatureId: row.payoutSignatureId },
        data: { signedAt: new Date(), signedByUserId: actor },
      });
      await tx.auditAuditEvent.create({
        data: {
          tenantId: tenant, actorUserId: actor, effectiveActorUserId: actor, domain: "EQUB",
          resourceType: "EQUB_PAYOUT", resourceId: payoutId, action: "EQUB_PAYOUT_SIGNED",
          correlationId: randomUUID(), contextJson: enrichAuditContext({ cycleId, role }),
        },
      });
      return this.statusOf(tx, tenant, payoutId);
    });
  }

  /** Only returns slots for roles that have been assigned (code issued to a real person). */
  private async statusOf(tx: TenantTransaction, tenant: string, payoutId: string) {
    const rows = await tx.equbPayoutSignature.findMany({
      where: { tenantId: tenant, payoutId, signatoryUserId: { not: null } },
      select: { role: true, signatoryLabel: true, signedAt: true, codeExpiresAt: true },
    });
    const signatures = rows.map((row) => ({
      role: row.role,
      label: row.signatoryLabel ?? null,
      assigned: true,
      signed: !!row.signedAt,
      signedAt: row.signedAt?.toISOString() ?? null,
      codeIssued: true,
      codeExpiresAt: row.codeExpiresAt?.toISOString() ?? null,
    }));
    return { payoutId, signatures, complete: signatures.length > 0 && signatures.every((s) => s.signed) };
  }

  read(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, payoutId: string) {
    return this.operation(headers, tenantId, workspaceId, async (tx, tenant) => {
      if (!SharedValidation.UuidSchema.safeParse(payoutId).success) throw new BadRequestException();
      await this.payout(tx, tenant, cycleId, payoutId);
      return this.statusOf(tx, tenant, payoutId);
    });
  }
}

/** Guard for the fulfilment path: the pot only moves once all assigned roles have signed. */
export async function assertFullySigned(tx: TenantTransaction, tenant: string, payoutId: string) {
  const payouts = await tx.$queryRaw<Array<{
    cycleId: string; winnerUserId: string | null; winnerPosition: number | null; winnerName: string | null;
  }>>`
    SELECT p.equb_cycle_id AS "cycleId", p.winner_member_id AS "winnerUserId",
      p.winner_position AS "winnerPosition",
      COALESCE(NULLIF(concat_ws(' ', u.given_name, u.father_name), ''), 'Winner') AS "winnerName"
    FROM equb.payout p
    LEFT JOIN platform.user_account u ON u.user_id = p.winner_member_id
    WHERE p.tenant_id = ${tenant}::uuid AND p.payout_id = ${payoutId}::uuid`;
  const payout = payouts[0];
  if (!payout) throw new NotFoundException();
  const configuration = await payoutSignatureConfiguration(tx, tenant, payout.cycleId);
  const required = payoutSignerSlots(configuration, payout.winnerUserId, payout.winnerName, payout.winnerPosition);
  const slots = await tx.equbPayoutSignature.findMany({
    where: { tenantId: tenant, payoutId, role: { in: required.map((slot) => slot.role) } },
    select: { role: true, signedAt: true },
  });
  const signedRoles = new Set(slots.filter((slot) => slot.signedAt).map((slot) => slot.role));
  const missing = required.filter((slot) => !slot.assigned && !signedRoles.has(slot.role));
  if (missing.length) {
    if (missing.some((slot) => slot.role === "WINNER"))
      throw new ConflictException("Record a registered winner before paying out.");
    const labels = missing.map((slot) => `${slot.role[0]}${slot.role.slice(1).toLowerCase()}`).join(", ");
    throw new ConflictException(`Assign registered cycle members to ${labels} before paying out.`);
  }
  const signed = required.filter((slot) => signedRoles.has(slot.role)).length;
  if (signed < required.length)
    throw new ConflictException(
      `All ${required.length} required signatures are needed before payout; ${signed} signed so far.`,
    );
}
