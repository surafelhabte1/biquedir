import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Header,
  Post,
} from "@nestjs/common";
import { PlatformValidation, SharedValidation } from "@biquedir/validation";
import { prisma } from "@biquedir/database";
import { notifyPlatformAdmins } from "../notifications/platform-notifications.js";

@Controller("api/registration-requests")
export class RegistrationController {
  @Post("pending-status")
  @Header("Cache-Control", "no-store")
  async pendingStatus(@Body() body: unknown) {
    const phone = body && typeof body === "object"
      ? SharedValidation.EthiopianPhoneSchema.safeParse((body as Record<string, unknown>).phone)
      : null;
    if (!phone?.success) throw new BadRequestException("Enter a valid Ethiopian mobile number.");
    const phoneDigits = phone.data.replace(/\D/g, "");
    const rows = await prisma.$queryRaw<{ pending: boolean }[]>`
      SELECT EXISTS (
        SELECT 1
        FROM platform.registration_request r
        WHERE r.status = 'PENDING'
          AND CASE
            WHEN regexp_replace(r.administrator_phone, '[^0-9]', '', 'g') LIKE '0%'
              THEN '251' || substr(regexp_replace(r.administrator_phone, '[^0-9]', '', 'g'), 2)
            ELSE regexp_replace(r.administrator_phone, '[^0-9]', '', 'g')
          END = ${phoneDigits}
      ) AS pending
    `;
    return { pending: rows[0]?.pending === true };
  }

  @Post("login-status")
  @Header("Cache-Control", "no-store")
  async loginStatus(@Body() body: unknown) {
    const phone = body && typeof body === "object"
      ? SharedValidation.EthiopianPhoneSchema.safeParse((body as Record<string, unknown>).phone)
      : null;
    if (!phone?.success) throw new BadRequestException("Enter a valid Ethiopian mobile number.");
    const digits = phone.data.replace(/\D/g, "");
    const username = digits.startsWith("0") ? `251${digits.slice(1)}` : digits;
    const rows = await prisma.$queryRaw<{ pending: boolean }[]>`
      SELECT EXISTS (
        SELECT 1
        FROM platform.registration_request r
        WHERE r.status = 'PENDING'
          AND CASE
            WHEN regexp_replace(r.administrator_phone, '[^0-9]', '', 'g') LIKE '0%'
              THEN '251' || substr(regexp_replace(r.administrator_phone, '[^0-9]', '', 'g'), 2)
            ELSE regexp_replace(r.administrator_phone, '[^0-9]', '', 'g')
          END = ${username}
          AND NOT EXISTS (SELECT 1 FROM auth.user u WHERE u.username = ${username})
      ) AS pending
    `;
    return { pending: rows[0]?.pending === true };
  }

  @Post()
  @Header("Cache-Control", "no-store")
  async create(@Body() body: unknown) {
    const parsed = PlatformValidation.RegistrationRequestSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new BadRequestException(firstIssue?.message ?? "Review the registration form and try again.");
    }

    const request = parsed.data;
    const phoneDigits = request.phone.replace(/\D/g, "");
    const created = await prisma.$transaction(async (tx) => {
      // This is the only actorless platform-audit event. Explicitly clear every
      // user/tenant scope so a pooled connection cannot inherit another scope.
      await tx.$executeRaw`SELECT set_config('app.tenant_id', '', true), set_config('app.platform_user_id', '', true), set_config('app.auth_user_id', '', true)`;
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtextextended('registration-chairperson:' || ${phoneDigits}, 0)
        )::text
      `;
      const pendingRequests = await tx.$queryRaw<{ pending: boolean }[]>`
        SELECT EXISTS (
          SELECT 1
          FROM platform.registration_request r
          WHERE r.status = 'PENDING'
            AND CASE
              WHEN regexp_replace(r.administrator_phone, '[^0-9]', '', 'g') LIKE '0%'
                THEN '251' || substr(regexp_replace(r.administrator_phone, '[^0-9]', '', 'g'), 2)
              ELSE regexp_replace(r.administrator_phone, '[^0-9]', '', 'g')
            END = ${phoneDigits}
        ) AS pending
      `;
      if (pendingRequests[0]?.pending) {
        throw new ConflictException({
          code: "PENDING_REGISTRATION_EXISTS",
          message:
            "A request for this chairperson's phone number is already pending. Wait until it is approved or rejected before submitting another request.",
        });
      }

      const registration = await tx.platformRegistrationRequest.create({
        data: {
          productCode: request.product,
          workspaceName: request.name,
          description: request.description || null,
          administratorPhone: request.phone,
        },
        select: { registrationRequestId: true },
      });
      // This actorless public event is allowed by the INSERT policy, while audit
      // reads require a platform identity. createMany avoids Prisma's RETURNING
      // read, which would be rejected by the audit SELECT policy.
      await tx.auditAuditEvent.createMany({ data: [{
        domain: "PLATFORM",
        resourceType: "REGISTRATION_REQUEST",
        resourceId: registration.registrationRequestId,
        action: "REGISTRATION_REQUEST_SUBMITTED",
        correlationId: randomUUID(),
        contextJson: { source: "public-registration", product: request.product, organizationName: request.name },
      }] });
      return registration;
    });
    await notifyPlatformAdmins({
      eventType: "PLATFORM_REGISTRATION_SUBMITTED", product: request.product,
      payload: { requestId: created.registrationRequestId, organizationName: request.name, phone: request.phone },
    });
    return { requestId: created.registrationRequestId, status: "PENDING" };
  }
}
