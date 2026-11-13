import {
  BadRequestException,
  ConflictException,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import twilio from "twilio";
import { PlatformValidation } from "@biquedir/validation";
import { Prisma, prisma } from "@biquedir/database";
import {
  registrationRules,
  utcDayStart,
} from "../../edir/rules/registration-rules.js";
import { EDIR_ADMIN_PERMISSION_CODES } from "../roles/officer-roles.js";

const OTP_LIFETIME_MS = 10 * 60 * 1000;
// Local/demo fallback used when SMS credentials are not configured.
const DEMO_OTP = "123456";
const logger = new Logger("CredentialSetupService");
type Product = "EDIR" | "EQUB";
type Candidate = {
  tenantId: string;
  product: Product;
  workspaceId: string;
  roleCode?: string;
  userId?: string;
  name: string;
};
type WorkspaceCandidates = {
  tenantId: string;
  product: Product;
  workspaceId: string;
  adminRoles: string[];
  people: Map<string, string>;
};

async function requestTwilioVerification(
  phone: string,
  code?: string,
): Promise<{ status: string }> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID;
  if (!accountSid || !authToken || !verifyServiceSid) {
    throw new ServiceUnavailableException(
      "Phone verification is not configured. Contact support.",
    );
  }

  const client = twilio(accountSid, authToken);
  try {
    const result =
      code === undefined
        ? await client.verify.v2
            .services(verifyServiceSid)
            .verifications.create({
              to: phone,
              channel: "sms",
            })
        : await client.verify.v2
            .services(verifyServiceSid)
            .verificationChecks.create({
              to: phone,
              code,
            });
    return { status: result.status };
  } catch (error) {
    const errorCode =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "number"
        ? error.code
        : undefined;
    if (code !== undefined && [20404, 60203].includes(errorCode ?? -1)) {
      throw new BadRequestException("The OTP is incorrect or has expired.");
    }

    logger.error(
      `Twilio Verify ${code === undefined ? "send" : "check"} request failed (code ${errorCode ?? "unknown"}).`,
      error instanceof Error ? error.stack : undefined,
    );
    throw new ServiceUnavailableException(
      "The OTP service is temporarily unavailable.",
    );
  }
}

function isTwilioConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_VERIFY_SERVICE_SID,
  );
}

function assertOtpProviderConfigured(useTwilio: boolean) {
  if (!useTwilio && process.env.NODE_ENV === "production") {
    throw new ServiceUnavailableException(
      "Phone verification is not configured. Contact support.",
    );
  }
}

function phoneValues(phone: string) {
  const digits = phone.replace(/\D/g, "");
  const international = digits.startsWith("0")
    ? `251${digits.slice(1)}`
    : digits;
  const e164 = `+${international}`;
  return {
    e164,
    username: international,
    variants: [e164, `0${international.slice(3)}`],
  };
}

function profileAdministrator(value: Prisma.JsonValue): {
  name?: string;
  phone?: string;
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const administrator = (value as Record<string, unknown>).administrator;
  if (
    !administrator ||
    typeof administrator !== "object" ||
    Array.isArray(administrator)
  )
    return {};
  const record = administrator as Record<string, unknown>;
  return {
    ...(typeof record.name === "string" ? { name: record.name } : {}),
    ...(typeof record.phone === "string" ? { phone: record.phone } : {}),
  };
}

async function candidates(
  tx: Prisma.TransactionClient,
  phone: string,
): Promise<Candidate[]> {
  const { variants } = phoneValues(phone);
  const tenants = await tx.platformTenant.findMany({
    where: { lifecycleStatus: "ACTIVE", tenantType: { in: ["EDIR", "EQUB"] } },
    select: { tenantId: true, tenantType: true },
  });
  const result: Candidate[] = [];
  for (const tenant of tenants) {
    const product = tenant.tenantType as Product;
    await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenant.tenantId}, true)`;
    const workspaces =
      product === "EDIR"
        ? await tx.edirWorkspace.findMany({
            where: {
              tenantId: tenant.tenantId,
              status: { not: "DECOMMISSIONED" },
            },
            select: { edirWorkspaceId: true, status: true, profileJson: true },
          })
        : await tx.equbWorkspace.findMany({
            where: {
              tenantId: tenant.tenantId,
              status: { not: "DECOMMISSIONED" },
            },
            select: { equbWorkspaceId: true, status: true, profileJson: true },
          });
    for (const workspace of workspaces) {
      const workspaceId =
        product === "EDIR"
          ? (workspace as { edirWorkspaceId: string }).edirWorkspaceId
          : (workspace as { equbWorkspaceId: string }).equbWorkspaceId;
      const administrator = profileAdministrator(workspace.profileJson);
      if (
        administrator.phone &&
        phoneValues(administrator.phone).e164 === phoneValues(phone).e164 &&
        administrator.name
      ) {
        result.push({
          tenantId: tenant.tenantId,
          product,
          workspaceId,
          roleCode: "SECRETARY",
          name: administrator.name,
        });
      }
    }

    if (product === "EDIR") {
      const memberships = await tx.edirMembership.findMany({
        where: {
          tenantId: tenant.tenantId,
          currentStatus: "ACTIVE",
          edirWorkspaceRef: { status: { not: "DECOMMISSIONED" } },
          userRef: { is: { accountStatus: "ACTIVE", phone: { in: variants } } },
        },
        select: {
          userId: true,
          edirWorkspaceId: true,
          memberRole: true,
          userRef: {
            select: {
              givenName: true,
              fatherName: true,
              grandfatherName: true,
            },
          },
        },
      });
      for (const membership of memberships) {
        const person = membership.userRef;
        result.push({
          tenantId: tenant.tenantId,
          product,
          workspaceId: membership.edirWorkspaceId,
          ...(membership.memberRole !== "MEMBER" ? { roleCode: membership.memberRole } : {}),
          userId: membership.userId,
          name:
            [person.givenName, person.fatherName, person.grandfatherName]
              .filter(Boolean)
              .join(" "),
        });
      }
    } else {
      const participations = await tx.equbCycleParticipation.findMany({
        where: {
          tenantId: tenant.tenantId,
          currentStatus: "ACTIVE",
          equbCycleRef: {
            equbWorkspaceRef: { status: { not: "DECOMMISSIONED" } },
          },
          userRef: { is: { accountStatus: "ACTIVE", phone: { in: variants } } },
        },
        select: {
          userId: true,
          equbCycleRef: { select: { equbWorkspaceId: true } },
          userRef: {
            select: {
              givenName: true,
              fatherName: true,
              grandfatherName: true,
            },
          },
        },
      });
      for (const participation of participations) {
        const person = participation.userRef;
        result.push({
          tenantId: tenant.tenantId,
          product,
          workspaceId: participation.equbCycleRef.equbWorkspaceId,
          userId: participation.userId,
          name:
            [person.givenName, person.fatherName, person.grandfatherName]
              .filter(Boolean)
              .join(" "),
        });
      }
    }
  }
  return result;
}

const administratorPermissions: Record<Product, string[]> = {
  EDIR: [...EDIR_ADMIN_PERMISSION_CODES],
  EQUB: [
    "EQUB_WORKSPACE_ACCESS",
    "EQUB_WORKSPACE_READ",
    "EQUB_TEMPLATE_READ",
    "EQUB_CYCLE_READ",
    "EQUB_PARTICIPATION_READ",
    "EQUB_SAVING_READ",
    "EQUB_WORKSPACE_CREATE",
    "EQUB_TEMPLATE_CREATE",
    "EQUB_CYCLE_CREATE",
    "EQUB_CYCLE_CONFIGURE",
    "EQUB_PARTICIPATION_CREATE",
    "EQUB_CYCLE_ACTIVATE",
    "EQUB_SAVING_RECORD",
    "PERSON_READ",
    "PERSON_CREATE",
  ],
};

export class CredentialSetupService {
  async requestOtp(input: unknown) {
    const parsed =
      PlatformValidation.CredentialOtpRequestSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException("Enter a valid registered phone number.");
    const { e164 } = phoneValues(parsed.data.phone);
    const useTwilio = isTwilioConfigured();
    assertOtpProviderConfigured(useTwilio);
    if (useTwilio) {
      const sent = await requestTwilioVerification(e164);
      if (sent.status !== "pending") {
        logger.error(
          `Twilio Verify returned unexpected send status: ${sent.status}.`,
        );
        throw new ServiceUnavailableException(
          "The OTP could not be sent. Please try again.",
        );
      }
    }

    const identifier = `credential-setup:${e164}`;
    await prisma.authVerification.deleteMany({ where: { identifier } });
    await prisma.authVerification.create({
      data: {
        identifier,
        value: "PENDING",
        expiresAt: new Date(Date.now() + OTP_LIFETIME_MS),
      },
    });
    return {
      sent: true,
      demo: !useTwilio,
      expiresInSeconds: OTP_LIFETIME_MS / 1000,
    };
  }

  async verifyOtp(input: unknown) {
    const parsed =
      PlatformValidation.CredentialOtpVerifySchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException("Enter the six-digit code.");
    const { e164, username } = phoneValues(parsed.data.phone);
    const identifier = `credential-setup:${e164}`;
    const verification = await prisma.authVerification.findFirst({
      where: { identifier, value: "PENDING", expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!verification)
      throw new BadRequestException("Request a new OTP and try again.");
    const existing = await prisma.authUser.findFirst({
      where: { username },
      select: { id: true },
    });
    if (existing)
      throw new ConflictException(
        "An account already exists for this phone number. Sign in instead.",
      );
    const eligible = await prisma.$transaction((tx) => candidates(tx, e164));
    if (!eligible.length)
      throw new BadRequestException(
        "No active organization administrator or member is registered with this phone number.",
      );
    const useTwilio = isTwilioConfigured();
    assertOtpProviderConfigured(useTwilio);
    if (useTwilio) {
      const checked = await requestTwilioVerification(e164, parsed.data.code);
      if (checked.status !== "approved") {
        throw new BadRequestException("The OTP is incorrect or has expired.");
      }
    } else if (parsed.data.code !== DEMO_OTP) {
      throw new BadRequestException("The OTP is incorrect or has expired.");
    }

    const token = randomUUID();
    await prisma.authVerification.update({
      where: { id: verification.id },
      data: { value: `VERIFIED:${token}` },
    });
    return { verified: true, token };
  }

  async complete(input: unknown) {
    const parsed =
      PlatformValidation.CredentialSetupCompleteSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(
        parsed.error.issues[0]?.message ??
          "Review your phone number and password.",
      );
    const { e164, username } = phoneValues(parsed.data.phone);
    const identifier = `credential-setup:${e164}`;
    const verifiedValue = `VERIFIED:${parsed.data.token}`;
    const verification = await prisma.authVerification.findFirst({
      where: {
        identifier,
        value: verifiedValue,
        expiresAt: { gt: new Date() },
      },
    });
    if (!verification)
      throw new BadRequestException(
        "Phone verification expired. Request a new OTP.",
      );

    const credentials = await hashPassword(parsed.data.password);
    try {
      await prisma.$transaction(async (tx) => {
        const eligible = await candidates(tx, e164);
        if (!eligible.length)
          throw new ConflictException(
            "This phone is no longer linked to an active organization or member.",
          );
        if (
          await tx.authUser.findFirst({
            where: { username },
            select: { id: true },
          })
        ) {
          throw new ConflictException(
            "An account already exists for this phone number. Sign in instead.",
          );
        }
        const authUser = await tx.authUser.create({
          data: {
            name: eligible[0]!.name,
            email: `phone-${username}@phone.biquedir.invalid`,
            username,
            displayUsername: parsed.data.phone,
            emailVerified: false,
          },
          select: { id: true },
        });
        await tx.authAccount.create({
          data: {
            accountId: authUser.id,
            providerId: "credential",
            userId: authUser.id,
            password: credentials,
          },
        });
        const candidateUserIds = [...new Set(eligible.flatMap((entry) => entry.userId ? [entry.userId] : []))];
        const existingAccount = candidateUserIds.length
          ? await tx.platformUserAccount.findFirst({
              where: { userId: { in: candidateUserIds } },
              select: { userId: true, authUserId: true },
            })
          : await tx.platformUserAccount.findFirst({
              where: { OR: [{ loginIdentifier: e164 }, { phone: e164 }] },
              select: { userId: true, authUserId: true },
            });
        if (existingAccount?.authUserId)
          throw new ConflictException(
            "An account already exists for this phone number. Sign in instead.",
          );
        const account = existingAccount
          ? await tx.platformUserAccount.update({
              where: { userId: existingAccount.userId },
              data: {
                authUserId: authUser.id,
                loginIdentifier: e164,
                phone: e164,
                accountStatus: "ACTIVE",
              },
              select: { userId: true },
            })
          : await tx.platformUserAccount.create({
              data: {
                authUserId: authUser.id,
                loginIdentifier: e164,
                phone: e164,
                givenName: eligible[0]!.name.split(/\s+/)[0] ?? "Unnamed",
                accountStatus: "ACTIVE",
              },
              select: { userId: true },
            });

        const groups = new Map<string, WorkspaceCandidates>();
        for (const entry of eligible) {
          const groupKey = `${entry.tenantId}:${entry.product}:${entry.workspaceId}`;
          let group = groups.get(groupKey);
          if (!group) {
            group = {
              tenantId: entry.tenantId,
              product: entry.product,
              workspaceId: entry.workspaceId,
              adminRoles: [],
              people: new Map(),
            };
            groups.set(groupKey, group);
          }
          if (entry.roleCode) group.adminRoles.push(entry.roleCode);
          if (entry.userId) group.people.set(entry.userId, entry.name);
        }

        const byTenant = new Map<string, WorkspaceCandidates[]>();
        for (const group of groups.values())
          byTenant.set(group.tenantId, [
            ...(byTenant.get(group.tenantId) ?? []),
            group,
          ]);
        for (const [tenantId, relatedGroups] of byTenant) {
          const userIds = [
            ...new Set(
              relatedGroups.flatMap((candidate) => [
                ...candidate.people.keys(),
              ]),
            ),
          ];
          if (userIds.length > 1)
            throw new ConflictException(
              "This phone is linked to multiple people in one organization. Ask the organization administrator to review the records.",
            );
          await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
          // A member created by an organization administrator already has
          // tenant access. Reuse it instead of inserting a duplicate active
          // user/tenant link during first-time credential setup.
          const existingAccess = await tx.platformTenantAccess.findFirst({
            where: {
              userId: account.userId,
              tenantId,
              accessStatus: "ACTIVE",
              effectiveTo: null,
            },
            select: { tenantAccessId: true },
          });
          const access = existingAccess ?? await tx.platformTenantAccess.create({
            data: {
              userId: account.userId,
              tenantId,
            },
            select: { tenantAccessId: true },
          });
          for (const entry of relatedGroups) {
            const adminRoleCode = entry.adminRoles[0];
            const isAdmin = Boolean(adminRoleCode);
            if (isAdmin && entry.product === "EDIR") {
              const workspace = await tx.edirWorkspace.findFirst({
                where: { tenantId, edirWorkspaceId: entry.workspaceId },
                select: { status: true },
              });
              if (workspace?.status === "SETUP") {
                await tx.edirWorkspace.update({
                  where: { edirWorkspaceId: entry.workspaceId },
                  data: { status: "ACTIVE", updatedAt: new Date() },
                });
                if (
                  !(await tx.edirRuleVersion.count({
                    where: { tenantId, edirWorkspaceId: entry.workspaceId },
                  }))
                ) {
                  await tx.edirRuleVersion.create({
                    data: {
                      tenantId,
                      edirWorkspaceId: entry.workspaceId,
                      versionNo: 1,
                      effectiveFrom: utcDayStart(new Date()),
                      status: "ACTIVE",
                      rulePayload:
                        registrationRules as unknown as Prisma.InputJsonValue,
                      createdByUserId: account.userId,
                    },
                  });
                }
                await tx.auditAuditEvent.create({
                  data: {
                    tenantId,
                    actorUserId: account.userId,
                    effectiveActorUserId: account.userId,
                    domain: "EDIR",
                    resourceType: "EDIR_WORKSPACE",
                    resourceId: entry.workspaceId,
                    action: "EDIR_WORKSPACE_ACTIVATED_ON_CREDENTIAL_SETUP",
                    correlationId: randomUUID(),
                    contextJson: { source: "credential-setup" },
                  },
                });
              }
            } else if (isAdmin && entry.product === "EQUB") {
              const workspace = await tx.equbWorkspace.findFirst({
                where: { tenantId, equbWorkspaceId: entry.workspaceId },
                select: { status: true },
              });
              if (workspace?.status === "SETUP") {
                await tx.equbWorkspace.update({
                  where: { equbWorkspaceId: entry.workspaceId },
                  data: { status: "ACTIVE", updatedAt: new Date() },
                });
                await tx.auditAuditEvent.create({
                  data: {
                    tenantId,
                    actorUserId: account.userId,
                    effectiveActorUserId: account.userId,
                    domain: "EQUB",
                    resourceType: "EQUB_WORKSPACE",
                    resourceId: entry.workspaceId,
                    action: "EQUB_WORKSPACE_ACTIVATED_ON_CREDENTIAL_SETUP",
                    correlationId: randomUUID(),
                    contextJson: { source: "credential-setup" },
                  },
                });
              }
            }
            const roleCode = adminRoleCode ?? `${entry.product}_MEMBER`;
            const existingRole = await tx.platformRole.findFirst({
              where: { tenantId: entry.tenantId, roleCode },
              select: { roleId: true },
            });
            const role =
              existingRole ??
              (await tx.platformRole.create({
                data: {
                  ownerScope: "TENANT",
                  tenantId: entry.tenantId,
                  roleCode,
                  name: isAdmin
                    ? roleCode.charAt(0) + roleCode.slice(1).toLowerCase()
                    : `${entry.product} Member`,
                  domainScope: isAdmin ? null : entry.product,
                  status: "ACTIVE",
                },
                select: { roleId: true },
              }));
            const permissionCodes = isAdmin
              ? administratorPermissions[entry.product]
              : [
                  `${entry.product}_WORKSPACE_ACCESS`,
                  `${entry.product}_WORKSPACE_READ`,
                  ...(entry.product === "EDIR" ? ["EDIR_BYLAW_READ"] : []),
                ];
            const permissions = await tx.platformPermission.findMany({
              where: { permissionCode: { in: permissionCodes } },
              select: { permissionId: true, permissionCode: true },
            });
            if (permissions.length !== permissionCodes.length)
              throw new ConflictException(
                "Required organization permissions are not installed. Contact the system administrator.",
              );
            await tx.platformRolePermission.createMany({
              data: permissions.map(({ permissionId }) => ({
                roleId: role.roleId,
                permissionId,
              })),
              skipDuplicates: true,
            });
            await tx.platformRoleAssignment.create({
              data: {
                userId: account.userId,
                roleId: role.roleId,
                tenantAccessId: access.tenantAccessId,
                tenantId: entry.tenantId,
                domainScope: entry.product,
                resourceType: `${entry.product}_WORKSPACE`,
                resourceId: entry.workspaceId,
              },
            });
          }
        }
        await tx.authVerification.delete({ where: { id: verification.id } });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "An account already uses this phone number. Sign in or contact your administrator.",
        );
      }
      throw error;
    }
    return { completed: true, phone: e164 };
  }
}
