import { BadRequestException, Body, ConflictException, Controller, Header, Post } from "@nestjs/common";
import { hashPassword } from "better-auth/crypto";
import { PlatformValidation, SharedValidation } from "@biquedir/validation";
import { Prisma, prisma } from "@biquedir/database";

@Controller("api/registration-requests")
export class RegistrationController {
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
    const passwordHash = await hashPassword(request.password);
    let created;
    try {
      created = await prisma.platformRegistrationRequest.create({
        data: {
          productCode: request.product,
          workspaceName: request.name,
          description: request.description || null,
          administratorName: request.administrator.name,
          administratorPhone: request.administrator.phone,
          passwordHash,
        },
        select: { registrationRequestId: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException(request.product === "EDIR"
          ? "An EDIR with this name or administrator phone number is already registered or created."
          : "An EQUB with this name or administrator phone number is already registered.");
      }
      throw error;
    }
    return { requestId: created.registrationRequestId, status: "PENDING" };
  }
}
