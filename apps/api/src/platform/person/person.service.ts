import { randomUUID } from "node:crypto";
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
import { EdirValidation, PlatformValidation, SharedValidation } from "@biquedir/validation";
import type { PersonIdentity, PersonLookupResult } from "@biquedir/contracts";
import { splitFullName } from "../roles/officer-roles.js";
import {
  AuthenticationRequiredError,
  resolveAuthorizedRequest,
} from "../identity-access/authenticated-request.js";

const personFields = {
  userId: true,
  givenName: true,
  fatherName: true,
  grandfatherName: true,
  phone: true,
  email: true,
  identityType: true,
  identityValue: true,
  accountStatus: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class PersonService {
  createEdirMember(headers: Headers, tenantId: string, input: unknown, workspaceId?: string) {
    const parsed = EdirValidation.MemberPersonCreate.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? "Complete all required member details.");
    }
    // A member writes their name once; the account keeps it in three parts.
    const { name, identityType, identityValue, role: _role, ...contact } = parsed.data;
    const nameParts = splitFullName(name);
    // CreatePersonSchema treats absent name parts as omitted, not null. The
    // shared splitter uses null for persistence-oriented callers, so strip
    // those empty parts before validating this account-creation payload.
    const personInput = {
      givenName: nameParts.givenName,
      ...(nameParts.fatherName ? { fatherName: nameParts.fatherName } : {}),
      ...(nameParts.grandfatherName ? { grandfatherName: nameParts.grandfatherName } : {}),
      ...contact,
      ...(identityType && identityValue ? { identityType, identityValue } : {}) };

    return (async () => {
      // Matching on an identifier only makes sense when one was given. Where it
      // was not, the unique phone index is what keeps a human to one account.
      if (!identityType || !identityValue)
        return this.create(headers, tenantId, personInput, workspaceId);

      let matches: PersonLookupResult;
      try {
        matches = await this.lookup(headers, tenantId, {
          identityType,
          identityValue,
          limit: 1,
        }, workspaceId);
      } catch (error) {
        // Person creation remains available to callers who do not have read
        // authority. The unique database index still rejects a duplicate.
        if (error instanceof ForbiddenException) return this.create(headers, tenantId, personInput, workspaceId);
        throw error;
      }
      const match = matches.candidates[0];
      if (!match) return this.create(headers, tenantId, personInput, workspaceId);

      const existing = await this.retrieve(headers, tenantId, match.userId, workspaceId);
      const sameDetails = existing.status === "ACTIVE"
        && existing.givenName === personInput.givenName
        && (existing.fatherName ?? null) === personInput.fatherName
        && (existing.grandfatherName ?? null) === personInput.grandfatherName
        && existing.phone === personInput.phone
        && existing.identityType === identityType
        && existing.identityValue === identityValue;
      if (!sameDetails) {
        throw new ConflictException("This identifier is already attached to a person with different details. Check the identifier or ask your administrator to review the existing record.");
      }
      return existing;
    })();
  }

  private async operation<T>(
    headers: Headers,
    tenantId: string,
    permissionCode: "PERSON_READ" | "PERSON_CREATE",
    work: (
      tx: TenantTransaction,
      actorId: string,
      authorizedTenantId: string,
    ) => Promise<T>,
    workspaceId?: string,
  ): Promise<T> {
    const now = new Date();
    const request = workspaceId
      ? { permissionCode, domainScope: "EDIR" as const, productCode: "EDIR" as const, resourceType: "EDIR_WORKSPACE", resourceId: workspaceId }
      : { permissionCode, domainScope: "EQUB" as const, productCode: "EQUB" as const };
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
          if (
            user?.accountStatus !== "ACTIVE" ||
            user.authUserId !== resolved.authUserId
          )
            throw new Permissions.AuthorizationDeniedError();
          const tenant = await tx.platformTenant.findFirst({
            where: {
              tenantId: resolved.tenant.tenantId,
              lifecycleStatus: "ACTIVE",
            },
            select: { tenantId: true },
          });
          if (!tenant) throw new Permissions.AuthorizationDeniedError();
          await Authorization.authorizeTenantOperation(
            resolved.tenant,
            request,
            now,
            tx,
          );
        if (workspaceId) {
          const workspace = await tx.edirWorkspace.findFirst({ where: { tenantId: resolved.tenant.tenantId, edirWorkspaceId: workspaceId, status: { not: "DECOMMISSIONED" } }, select: { edirWorkspaceId: true } });
          if (!workspace) throw new NotFoundException();
        }
          return work(tx, resolved.tenant.userId, resolved.tenant.tenantId);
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

  async retrieve(
    headers: Headers,
    tenantId: string,
    userId: string,
    workspaceId?: string,
  ): Promise<PersonIdentity> {
    return this.operation(
      headers,
      tenantId,
      "PERSON_READ",
      async (tx, _actor, authorizedTenantId) => {
        if (!SharedValidation.UuidSchema.safeParse(userId).success)
          throw new BadRequestException();
        const person = await tx.platformUserAccount.findFirst({
          where: {
            userId,
            platformtenantaccessByUserId: { some: { tenantId: authorizedTenantId, accessStatus: "ACTIVE" } },
            ...(workspaceId ? { edirMembershipByUserId: { some: { edirWorkspaceId: workspaceId } } } : {}),
          },
          select: personFields,
        });
        if (!person) throw new NotFoundException();
        return this.identity(person);
      }, workspaceId,
    );
  }

  async lookup(
    headers: Headers,
    tenantId: string,
    input: unknown,
    workspaceId?: string,
    excludeWorkspaceId?: string,
  ): Promise<PersonLookupResult> {
    return this.operation(
      headers,
      tenantId,
      "PERSON_READ",
      async (tx, _actor, authorizedTenantId) => {
        if (
          excludeWorkspaceId &&
          (!workspaceId ||
            excludeWorkspaceId !== workspaceId ||
            !SharedValidation.UuidSchema.safeParse(excludeWorkspaceId).success)
        )
          throw new BadRequestException();
        const parsed = PlatformValidation.PersonLookupSchema.safeParse(input);
        if (!parsed.success) throw new BadRequestException();
        const value = parsed.data;
        const conditions: Prisma.PlatformUserAccountWhereInput[] = [];
        if (value.name) {
          const literalName = value.name.replace(/[\\%_]/g, "\\$&");
          conditions.push({
            OR: [
              "givenName",
              "fatherName",
              "grandfatherName",
            ].map((field) => ({
              [field]: { contains: literalName, mode: "insensitive" },
            })),
          });
        }
        if (value.phone) {
          const digits = value.phone.replace(/\D/g, "");
          const localNumber = digits.startsWith("251")
            ? digits.slice(3)
            : digits.startsWith("0")
              ? digits.slice(1)
              : digits;
          if (/^[79]\d{8}$/.test(localNumber)) {
            conditions.push({
              OR: [
                { phone: value.phone },
                { phone: localNumber },
                { phone: `0${localNumber}` },
                { phone: `+251${localNumber}` },
              ],
            });
          } else {
            conditions.push({ phone: value.phone });
          }
        }
        if (value.email)
          conditions.push({
            email: { equals: value.email, mode: "insensitive" },
          });
        if (value.identityType && value.identityValue) {
          // SQL normalization also covers legacy records containing surrounding spaces.
          const matches = await tx.$queryRaw<
            { user_id: string }[]
          >`SELECT ua.user_id FROM platform.user_account ua JOIN platform.tenant_access ta ON ta.user_id = ua.user_id AND ta.tenant_id=${authorizedTenantId}::uuid AND ta.access_status='ACTIVE' WHERE btrim(ua.identity_type, ' ')=${value.identityType} AND btrim(ua.identity_value, ' ')=${value.identityValue} LIMIT 21`;
          conditions.push({
            userId: { in: matches.map((row) => row.user_id) },
          });
        }
        const rows = await tx.platformUserAccount.findMany({
          where: {
            platformtenantaccessByUserId: { some: { tenantId: authorizedTenantId, accessStatus: "ACTIVE" } },
            ...(workspaceId
              ? {
                  edirMembershipByUserId: excludeWorkspaceId
                    ? { none: { edirWorkspaceId: workspaceId } }
                    : { some: { edirWorkspaceId: workspaceId } },
                }
              : {}),
            AND: conditions,
          },
          orderBy: { userId: "asc" },
          take: value.limit + 1,
          select: {
            userId: true,
            givenName: true,
            fatherName: true,
            grandfatherName: true,
          },
        });
        return {
          candidates: rows
            .slice(0, value.limit)
            .map((row) => ({
              userId: row.userId,
              givenName: row.givenName,
              fatherName: row.fatherName ?? undefined,
              grandfatherName: row.grandfatherName ?? undefined,
            })),
          hasMore: rows.length > value.limit,
        };
      }, workspaceId,
    );
  }

  async create(
    headers: Headers,
    tenantId: string,
    input: unknown,
    workspaceId?: string,
  ): Promise<PersonIdentity> {
    return this.operation(
      headers,
      tenantId,
      "PERSON_CREATE",
      async (tx, actorId, authorizedTenantId) => {
        const parsed = PlatformValidation.CreatePersonSchema.safeParse(input);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          const field = issue?.path?.[0];
          throw new BadRequestException(
            issue?.message
              ? `${typeof field === "string" ? `${field}: ` : ""}${issue.message}`
              : "Check the member details and try again.",
          );
        }
        // A brand-new account is tenant-agnostic, so it is inserted with no tenant context.
        // Deliberately avoid INSERT ... RETURNING here: RETURNING re-applies the
        // user_account_read RLS policy to the new row, which has no auth link, is not the
        // caller, and has no tenant_access yet, so it would fail with "new row violates
        // row-level security policy". Instead generate the id, insert without returning, grant
        // tenant access, then read the row back once that access row makes it visible.
        const userId = randomUUID();
        await tx.$executeRaw`SELECT set_config('app.tenant_id', '', true)`;
        await tx.platformUserAccount
          .createMany({
            data: [{ userId, ...parsed.data, accountStatus: "ACTIVE" }],
          })
          .catch((error) => {
            if (
              error instanceof Prisma.PrismaClientKnownRequestError &&
              error.code === "P2002"
            )
              throw new ConflictException("Person identifier already exists.");
            throw error;
          });
        await tx.$executeRaw`SELECT set_config('app.tenant_id', ${authorizedTenantId}, true)`;
        const tenantAccess = await tx.platformTenantAccess.findFirst({
          where: {
            tenantId: authorizedTenantId,
            userId,
            accessStatus: "ACTIVE",
            effectiveTo: null,
          },
          select: { tenantAccessId: true },
        });
        if (!tenantAccess) {
          await tx.platformTenantAccess.create({
            data: {
              tenantId: authorizedTenantId,
              userId,
              accessStatus: "ACTIVE",
              grantedByUserId: actorId,
            },
          });
        }
        // The tenant_access row above now satisfies user_account_read, so this read succeeds.
        const person = await tx.platformUserAccount.findUniqueOrThrow({
          where: { userId },
          select: personFields,
        });
        await tx.auditAuditEvent.create({
          data: {
            tenantId: authorizedTenantId,
            actorUserId: actorId,
            effectiveActorUserId: actorId,
            domain: "SHARED",
            resourceType: "PERSON",
            resourceId: person.userId,
            action: "PERSON_CREATED",
            correlationId: randomUUID(),
            contextJson: {},
          },
        });
        return this.identity(person);
      }, workspaceId,
    );
  }

  private identity(
    person: Prisma.PlatformUserAccountGetPayload<{ select: typeof personFields }>,
  ): PersonIdentity {
    return {
      ...person,
      status: person.accountStatus,
      fatherName: person.fatherName ?? undefined,
      grandfatherName: person.grandfatherName ?? undefined,
      phone: person.phone ?? undefined,
      email: person.email ?? undefined,
      identityType: person.identityType ?? undefined,
      identityValue: person.identityValue ?? undefined,
      createdAt: person.createdAt.toISOString(),
      updatedAt: person.updatedAt.toISOString(),
    };
  }
}
