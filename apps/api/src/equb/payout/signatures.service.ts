import { createHash, randomInt, randomUUID } from "node:crypto";
import {
  BadRequestException, ConflictException, ForbiddenException,
  NotFoundException, UnauthorizedException,
} from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import { withTenantTransaction, type TenantTransaction } from "@biquedir/database";
import { SharedValidation } from "@biquedir/validation";
import {
  AuthenticationRequiredError, resolveAuthorizedRequest,
} from "../../platform/identity-access/authenticated-request.js";

/** The four signature spaces on the paper handover form. */
export const SIGNATURE_ROLES = ["WINNER", "CHAIRPERSON", "SECRETARY", "COLLECTOR"] as const;
export type SignatureRole = (typeof SIGNATURE_ROLES)[number];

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

  private async payout(tx: TenantTransaction, tenant: string, cycleId: string, payoutId: string) {
    const rows = await tx.$queryRaw<Array<{
      payoutId: string; period: number; amount: string; status: string;
      winnerPosition: number | null; winnerMemberId: string | null; winnerName: string | null;
    }>>`
      SELECT pay.payout_id AS "payoutId", pay.period AS period, pay.amount::text AS amount,
        pay.status AS status, pay.winner_position AS "winnerPosition",
        pay.winner_member_id AS "winnerMemberId",
        COALESCE(NULLIF(p.display_name, ''), concat_ws(' ', p.given_name, p.father_name)) AS "winnerName"
      FROM equb.payout pay
      LEFT JOIN platform.person p ON p.person_id = pay.winner_member_id AND p.tenant_id = pay.tenant_id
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
   * The people who actually hold each officer role, so a signature space carries a
   * name rather than the word for the job. A role nobody holds resolves to nothing,
   * which is reported rather than hidden.
   */
  private async officerHolders(tx: TenantTransaction, tenant: string) {
    const rows = await tx.$queryRaw<Array<{
      roleCode: string; personId: string | null; name: string | null;
    }>>`
      SELECT r.role_code AS "roleCode",
        ta.person_id AS "personId",
        COALESCE(
          NULLIF(p.display_name, ''),
          NULLIF(concat_ws(' ', p.given_name, p.father_name), ''),
          u.login_identifier
        ) AS name
      FROM platform.role_assignment ra
      JOIN platform.role r ON r.role_id = ra.role_id
      JOIN platform.user_account u ON u.user_id = ra.user_id
      LEFT JOIN platform.tenant_access ta
        ON ta.user_id = ra.user_id AND ta.tenant_id = ra.tenant_id
        AND ta.access_status = 'ACTIVE'
      LEFT JOIN platform.person p
        ON p.person_id = ta.person_id AND p.tenant_id = ra.tenant_id
      WHERE ra.tenant_id = ${tenant}::uuid
        AND r.role_code IN ('CHAIRPERSON', 'SECRETARY', 'COLLECTOR')
        AND ra.effective_from <= NOW() AND (ra.effective_to IS NULL OR ra.effective_to > NOW())
      ORDER BY r.role_code, ta.person_id NULLS LAST`;
    const holders = new Map<string, { personId: string | null; name: string | null }>();
    for (const row of rows) {
      const role = row.roleCode.toUpperCase();
      // First assignment wins; a role held by several people still needs one signature.
      if (!holders.has(role)) holders.set(role, { personId: row.personId, name: row.name });
    }
    return holders;
  }

  /**
   * Issues one code per unsigned slot. The codes come back to the caller because no
   * delivery provider is wired yet, matching how credential setup exposes its demo OTP.
   */
  requestCodes(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, payoutId: string) {
    return this.operation(headers, tenantId, workspaceId, async (tx, tenant, actor) => {
      if (!SharedValidation.UuidSchema.safeParse(payoutId).success) throw new BadRequestException();
      const payout = await this.payout(tx, tenant, cycleId, payoutId);
      if (payout.status === "FULFILLED") throw new ConflictException("This payout is already fulfilled.");

      const existing = await tx.equbPayoutSignature.findMany({
        where: { tenantId: tenant, payoutId },
        select: { role: true, signedAt: true },
      });
      const signed = new Set(existing.filter((row) => row.signedAt).map((row) => row.role));

      const holders = await this.officerHolders(tx, tenant);
      const unassigned = SIGNATURE_ROLES.filter(
        (role) => role !== "WINNER" && !signed.has(role) && !holders.has(role),
      );

      const issued: Array<{ role: SignatureRole; code: string; label: string | null }> = [];
      for (const role of SIGNATURE_ROLES) {
        if (signed.has(role)) continue;
        const code = String(randomInt(0, 1000000)).padStart(6, "0");
        const holder = holders.get(role);
        const label = role === "WINNER"
          ? payout.winnerName ?? `Position ${payout.winnerPosition ?? "?"}`
          : holder?.name ?? null;
        // The winner slot belongs to the member who won; the rest to the role holder.
        const personId = role === "WINNER" ? payout.winnerMemberId : holder?.personId ?? null;
        await tx.equbPayoutSignature.upsert({
          where: { payoutId_role: { payoutId, role } },
          create: {
            tenantId: tenant, payoutId, role, signatoryLabel: label, signatoryPersonId: personId,
            codeHash: this.hash(payoutId, role, code),
            codeExpiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
          },
          update: {
            signatoryLabel: label,
            signatoryPersonId: personId,
            codeHash: this.hash(payoutId, role, code),
            codeExpiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
            attempts: 0,
          },
        });
        issued.push({ role, code, label });
      }

      await tx.auditAuditEvent.create({
        data: {
          tenantId: tenant, actorUserId: actor, effectiveActorUserId: actor, domain: "EQUB",
          resourceType: "EQUB_PAYOUT", resourceId: payoutId, action: "EQUB_PAYOUT_SIGNATURE_CODES_ISSUED",
          correlationId: randomUUID(), contextJson: { cycleId, roles: issued.map((row) => row.role) },
        },
      });
      return {
        payoutId, expiresInSeconds: CODE_LIFETIME_MS / 1000, demoCodes: issued,
        unassignedRoles: unassigned,
      };
    });
  }

  /** Signs one slot. An officer may only sign the slot matching their own tenant role. */
  sign(
    headers: Headers, tenantId: string, workspaceId: string, cycleId: string,
    payoutId: string, input: unknown,
  ) {
    return this.operation(headers, tenantId, workspaceId, async (tx, tenant, actor) => {
      const body = input as { role?: unknown; code?: unknown };
      const role = String(body.role ?? "").toUpperCase() as SignatureRole;
      const code = String(body.code ?? "").trim();
      if (!SIGNATURE_ROLES.includes(role)) throw new BadRequestException("Unknown signature role.");
      if (!/^\d{6}$/.test(code)) throw new BadRequestException("Enter the six digit code.");
      if (!SharedValidation.UuidSchema.safeParse(payoutId).success) throw new BadRequestException();
      await this.payout(tx, tenant, cycleId, payoutId);

      // The winner signs in person with an officer present, so an officer may submit
      // their code; an officer slot can only be signed by someone holding that role.
      if (role !== "WINNER") {
        const roles = await this.actorRoles(tx, tenant, actor);
        if (!roles.has(role))
          throw new ForbiddenException(`Only the ${role.toLowerCase()} can sign that slot.`);
      }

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
          correlationId: randomUUID(), contextJson: { cycleId, role },
        },
      });
      return this.statusOf(tx, tenant, payoutId);
    });
  }

  /** All four slots and whether the payout may now be paid out. */
  private async statusOf(tx: TenantTransaction, tenant: string, payoutId: string) {
    const rows = await tx.equbPayoutSignature.findMany({
      where: { tenantId: tenant, payoutId },
      select: { role: true, signatoryLabel: true, signedAt: true, codeExpiresAt: true },
    });
    const byRole = new Map(rows.map((row) => [row.role, row]));
    const signatures = SIGNATURE_ROLES.map((role) => {
      const row = byRole.get(role);
      return {
        role,
        label: row?.signatoryLabel ?? null,
        signed: !!row?.signedAt,
        signedAt: row?.signedAt?.toISOString() ?? null,
        codeIssued: !!row,
        codeExpiresAt: row?.codeExpiresAt?.toISOString() ?? null,
      };
    });
    return { payoutId, signatures, complete: signatures.every((row) => row.signed) };
  }

  read(headers: Headers, tenantId: string, workspaceId: string, cycleId: string, payoutId: string) {
    return this.operation(headers, tenantId, workspaceId, async (tx, tenant) => {
      if (!SharedValidation.UuidSchema.safeParse(payoutId).success) throw new BadRequestException();
      await this.payout(tx, tenant, cycleId, payoutId);
      return this.statusOf(tx, tenant, payoutId);
    });
  }
}

/** Guard for the fulfilment path: the pot only moves once all four have signed. */
export async function assertFullySigned(tx: TenantTransaction, tenant: string, payoutId: string) {
  const signed = await tx.equbPayoutSignature.count({
    where: { tenantId: tenant, payoutId, signedAt: { not: null } },
  });
  if (signed < SIGNATURE_ROLES.length)
    throw new ConflictException(
      `All ${SIGNATURE_ROLES.length} signatures are required before the payout can be made; ${signed} so far.`,
    );
}
