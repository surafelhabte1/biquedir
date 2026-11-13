import { randomUUID } from "node:crypto";
import {
  BadRequestException, ForbiddenException, UnauthorizedException,
} from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import { withTenantTransaction } from "@biquedir/database";
import { SharedValidation } from "@biquedir/validation";
import {
  AuthenticationRequiredError, resolveAuthenticatedTenantRequest,
} from "../identity-access/authenticated-request.js";
import { synchronizeEdirMembershipRole } from "../roles/officer-roles.js";

/** What the number turned out to be. */
export type MemberResolution = {
  status: "IN_TENANT" | "ACCOUNT_ELSEWHERE" | "NEW";
  phone: string;
  /**
   * They already take part in the thing being added to: the EDIR workspace, or
   * the EQUB cycle. Belonging to the organization is a different question, and
   * only this one makes adding them a dead end.
   */
  alreadyEnrolled?: boolean;
  enrolledLabel?: string | null;
  user?: {
    userId: string;
    givenName: string | null;
    fatherName: string | null;
    grandfatherName: string | null;
    phone: string | null;
    alternatePhone: string | null;
    email: string | null;
  };
};

type Row = {
  user_id: string;
  in_tenant: boolean;
  given_name: string | null;
  father_name: string | null;
  grandfather_name: string | null;
  phone: string | null;
  alternate_phone: string | null;
  email: string | null;
};

/**
 * Adding a member starts from their phone number, because that is what one
 * account per human is keyed on. Without this step the form would try to create
 * an account, collide with the unique phone index and leave the officer with
 * "this number already exists" and nowhere to go.
 */
export class MemberResolveService {
  resolve(headers: Headers, tenantId: string, product: "EDIR" | "EQUB", input: unknown) {
    const now = new Date();
    return (async () => {
      const body = input as { phone?: unknown; scopeId?: unknown };
      const parsed = SharedValidation.EthiopianPhoneSchema.safeParse(body?.phone);
      if (!parsed.success) throw new BadRequestException("Enter a valid Ethiopian mobile number.");
      const scopeId = typeof body?.scopeId === "string" && SharedValidation.UuidSchema.safeParse(body.scopeId).success
        ? body.scopeId
        : undefined;
      const request = {
        permissionCode: product === "EDIR" ? "EDIR_MEMBERSHIP_CREATE" : "EQUB_PARTICIPATION_CREATE",
        domainScope: product,
        productCode: product,
        ...(scopeId ? { resourceType: `${product}_WORKSPACE`, resourceId: scopeId } : {}),
      } as const;
      try {
        const resolved = await resolveAuthenticatedTenantRequest(headers, tenantId, now);
        return await withTenantTransaction(resolved.tenant.tenantId, async (tx) => {
          if (product === "EDIR" && scopeId) {
            // Older EDIRs may have membership roles without a matching platform
            // grant. The membership role is the source of truth for this mapping.
            await synchronizeEdirMembershipRole(tx, resolved.tenant.tenantId, scopeId, resolved.tenant.userId, now);
          }
          await Authorization.authorizeTenantOperation(resolved.tenant, request, now, tx);
          const rows = await tx.$queryRaw<Row[]>`
            SELECT * FROM platform.resolve_member_by_phone(${parsed.data}, ${resolved.tenant.tenantId}::uuid)`;
          const row = rows[0];
          if (!row) return { status: "NEW", phone: parsed.data } satisfies MemberResolution;
          const identity = {
            userId: row.user_id,
            givenName: row.given_name,
            fatherName: row.father_name,
            grandfatherName: row.grandfather_name,
            phone: row.phone,
            alternatePhone: row.alternate_phone,
            email: row.email,
          };

          // Reading someone's identity is worth a record of its own, since the
          // lookup is the one way past the account table's row policy.
          await tx.auditAuditEvent.create({
            data: {
              tenantId: resolved.tenant.tenantId,
              actorUserId: resolved.tenant.userId,
              effectiveActorUserId: resolved.tenant.userId,
              domain: product,
              resourceType: "PLATFORM_USER_ACCOUNT",
              resourceId: row.user_id,
              action: "MEMBER_RESOLVED_BY_PHONE",
              correlationId: randomUUID(),
              contextJson: { phone: parsed.data, inTenant: row.in_tenant },
            },
          });

          if (!row.in_tenant) {
            // Known to the platform but not to this organization: adding them
            // links the same account rather than making a second one.
            return {
              status: "ACCOUNT_ELSEWHERE",
              phone: parsed.data,
              user: identity,
            } satisfies MemberResolution;
          }
          // The workspace or cycle they would be added to, if one was named.
          let alreadyEnrolled = false;
          let enrolledLabel: string | null = null;
          if (scopeId) {
            if (product === "EDIR") {
              const membership = await tx.edirMembership.findFirst({
                where: {
                  tenantId: resolved.tenant.tenantId,
                  edirWorkspaceId: scopeId,
                  userId: row.user_id,
                  currentStatus: "ACTIVE",
                },
                select: { memberNumber: true },
              });
              alreadyEnrolled = !!membership;
              enrolledLabel = membership ? `member ${membership.memberNumber}` : null;
            } else {
              const positions = await tx.equbCycleParticipation.findMany({
                where: {
                  tenantId: resolved.tenant.tenantId,
                  equbCycleId: scopeId,
                  userId: row.user_id,
                  currentStatus: "ACTIVE",
                },
                select: { participationNo: true },
                orderBy: { participationNo: "asc" },
              });
              alreadyEnrolled = positions.length > 0;
              enrolledLabel = positions.length
                ? `position ${positions.map((item) => item.participationNo).join(", ")}`
                : null;
            }
          }
          return {
            status: "IN_TENANT",
            phone: parsed.data,
            alreadyEnrolled,
            enrolledLabel,
            user: identity,
          } satisfies MemberResolution;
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
    })();
  }
}
