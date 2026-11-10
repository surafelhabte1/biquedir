import {
  BadRequestException, ForbiddenException, UnauthorizedException,
} from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import { withTenantTransaction } from "@biquedir/database";
import { SharedValidation } from "@biquedir/validation";
import {
  AuthenticationRequiredError, resolveAuthorizedRequest,
} from "../identity-access/authenticated-request.js";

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
    const request = {
      permissionCode: product === "EDIR" ? "EDIR_MEMBERSHIP_CREATE" : "EQUB_PARTICIPATION_CREATE",
      domainScope: product,
      productCode: product,
      resourceType: `${product}_WORKSPACE`,
    } as const;
    return (async () => {
      const body = input as { phone?: unknown; scopeId?: unknown };
      const parsed = SharedValidation.EthiopianPhoneSchema.safeParse(body?.phone);
      if (!parsed.success) throw new BadRequestException("Enter a valid Ethiopian mobile number.");
      const scopeId = typeof body?.scopeId === "string" && SharedValidation.UuidSchema.safeParse(body.scopeId).success
        ? body.scopeId
        : undefined;
      try {
        const resolved = await resolveAuthorizedRequest(headers, tenantId, request, now);
        return await withTenantTransaction(resolved.tenant.tenantId, async (tx) => {
          await Authorization.authorizeTenantOperation(resolved.tenant, request, now, tx);
          const rows = await tx.$queryRaw<Row[]>`
            SELECT * FROM platform.resolve_member_by_phone(${parsed.data}, ${resolved.tenant.tenantId}::uuid)`;
          const row = rows[0];
          if (!row) return { status: "NEW", phone: parsed.data } satisfies MemberResolution;
          if (!row.in_tenant) {
            // The account exists in another organization. Its owner's details
            // belong to that organization, so only the link is offered here.
            return {
              status: "ACCOUNT_ELSEWHERE",
              phone: parsed.data,
              user: {
                userId: row.user_id,
                givenName: null, fatherName: null, grandfatherName: null,
                phone: null, alternatePhone: null, email: null,
              },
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
            user: {
              userId: row.user_id,
              givenName: row.given_name,
              fatherName: row.father_name,
              grandfatherName: row.grandfather_name,
              phone: row.phone,
              alternatePhone: row.alternate_phone,
              email: row.email,
            },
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
