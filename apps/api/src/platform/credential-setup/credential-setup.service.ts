import {
  BadRequestException,
  ConflictException,
  Logger,
  ForbiddenException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { hashPassword } from "better-auth/crypto";
import { householdHeadOf } from "../../edir/household-access.js";
import { randomUUID } from "node:crypto";
import twilio from "twilio";
import { MAX_WRONG_TRIES, RESEND_COOLDOWN_MS, newOtpCode, otpProvider, parseSmsPending, sendOtpSms, smsCodeMatches, smsPendingValue } from "./otp-sms.js";
import { PlatformValidation } from "@biquedir/validation";
import { Prisma, prisma, setPlatformUserDiscoveryContext } from "@biquedir/database";
import { registrationRules } from "../../edir/rules/registration-rules.js";
import { ensureOfficerRolePermissions } from "../roles/officer-roles.js";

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

async function setCredentialPassword(
  tx: Prisma.TransactionClient,
  userId: string,
  password: string,
) {
  const account = await tx.authAccount.findFirst({
    where: { userId, providerId: "credential" },
    select: { id: true },
  });
  if (account) {
    await tx.authAccount.update({
      where: { id: account.id },
      data: { password },
    });
    return;
  }

  await tx.authAccount.create({
    data: {
      accountId: userId,
      providerId: "credential",
      userId,
      password,
    },
  });
}

/** A head who has died and has a successor no longer signs in (platform.is_former_household_head). */
async function isFormerHouseholdHead(client: { $queryRaw: typeof prisma.$queryRaw }, authUserId: string) {
  const rows = await client.$queryRaw<{ blocked: boolean }[]>`SELECT platform.is_former_household_head(${authUserId}::uuid) AS blocked`;
  return rows[0]?.blocked === true;
}
/** Whether this phone signs in to a former head's account (its own number, or an earlier number kept as an alias). */
async function phoneOfFormerHouseholdHead(username: string) {
  const rows = await prisma.$queryRaw<{ blocked: boolean }[]>`
    SELECT platform.is_former_household_head(u.id) AS blocked
      FROM auth."user" u
     WHERE u.username = ${username}
        OR u.id IN (SELECT a.auth_user_id FROM auth.login_identifier_alias a WHERE a.alias_username = ${username})
  `;
  return rows.some((row) => row.blocked === true);
}
const formerHouseholdHead = () => new ForbiddenException({
  code: "FORMER_HOUSEHOLD_HEAD",
  message: "This household now has a new head. Sign in with the successor's account.",
});

async function candidates(
  tx: Prisma.TransactionClient,
  phone: string,
): Promise<Candidate[]> {
  const result: Candidate[] = [];

  // Credential setup has no authenticated platform user yet, so the normal
  // account row policy intentionally hides phone searches. This narrowly scoped
  // function returns only the matching UUID; all account and membership reads
  // below happen after installing the usual user-discovery context.
  const matches = await tx.$queryRaw<Array<{ user_id: string | null }>>`
    SELECT platform.credential_setup_user_by_phone(${phone}) AS user_id
  `;
  const userId = matches[0]?.user_id;
  if (!userId) return result;

  await setPlatformUserDiscoveryContext(tx, userId);
  const account = await tx.platformUserAccount.findFirst({
    where: { userId, accountStatus: "ACTIVE" },
    select: {
      userId: true,
      givenName: true,
      fatherName: true,
      grandfatherName: true,
    },
  });
  if (!account) return result;

  {
    const name = [account.givenName, account.fatherName, account.grandfatherName]
      .filter(Boolean)
      .join(" ") || "Member";

    const accesses = await tx.platformTenantAccess.findMany({
      where: { userId: account.userId, accessStatus: "ACTIVE" },
      select: {
        tenantId: true,
        tenantRef: { select: { tenantType: true, lifecycleStatus: true } },
      },
    });

    for (const access of accesses) {
      if (access.tenantRef.lifecycleStatus !== "ACTIVE") continue;
      const product = access.tenantRef.tenantType as Product;
      if (product !== "EDIR" && product !== "EQUB") continue;

      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${access.tenantId}, true)`;

      if (product === "EDIR") {
        const memberships = await tx.edirMembership.findMany({
          where: {
            tenantId: access.tenantId,
            // The household's current head: its original head, or the successor.
            ...householdHeadOf(account.userId),
            currentStatus: "ACTIVE",
            edirWorkspaceRef: { status: { not: "DECOMMISSIONED" } },
          },
          select: { edirWorkspaceId: true, memberRole: true, currentHeadUserId: true },
        });
        for (const membership of memberships) {
          // An office belongs to the person who was given it, not to a successor.
          const holdsOffice = membership.memberRole !== "MEMBER" && !membership.currentHeadUserId;
          result.push({
            tenantId: access.tenantId,
            product,
            workspaceId: membership.edirWorkspaceId,
            ...(holdsOffice ? { roleCode: membership.memberRole } : {}),
            userId: account.userId,
            name,
          });
        }
      } else {
        const participations = await tx.equbCycleParticipation.findMany({
          where: {
            tenantId: access.tenantId,
            userId: account.userId,
            currentStatus: "ACTIVE",
            equbCycleRef: {
              equbWorkspaceRef: { status: { not: "DECOMMISSIONED" } },
            },
          },
          select: { equbCycleRef: { select: { equbWorkspaceId: true } } },
        });
        // EQUB officers may not have a cycle participation yet.
        // Check workspace-level access via tenant access + officer membership.
        const workspaces = await tx.equbWorkspace.findMany({
          where: { tenantId: access.tenantId, status: { not: "DECOMMISSIONED" } },
          select: { equbWorkspaceId: true },
        });
        const participationWorkspaceIds = new Set(
          participations.map((p) => p.equbCycleRef.equbWorkspaceId),
        );
        // Check if user is an officer in this tenant.
        const officerAssignment = await tx.platformRoleAssignment.findFirst({
          where: {
            userId: account.userId,
            tenantId: access.tenantId,
            roleRef: { roleCode: { in: ["CHAIRPERSON", "SECRETARY", "COLLECTOR"] }, status: "ACTIVE" },
            effectiveFrom: { lte: new Date() },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
          },
          select: { roleRef: { select: { roleCode: true } } },
        });

        for (const workspace of workspaces) {
          if (participationWorkspaceIds.has(workspace.equbWorkspaceId) || officerAssignment) {
            result.push({
              tenantId: access.tenantId,
              product,
              workspaceId: workspace.equbWorkspaceId,
              ...(officerAssignment ? { roleCode: officerAssignment.roleRef.roleCode } : {}),
              userId: account.userId,
              name,
            });
          }
        }
      }
    }
  }
  return result;
}

/**
 * True when this phone already signs in with a password, so "Set up your password" would
 * replace it. A household waiting for its new successor phone to be verified counts as new.
 */
async function hasPasswordAccount(username: string) {
  const existing = await prisma.authUser.findFirst({ where: { username }, select: { id: true } });
  if (!existing) return false;
  const successorPending = await prisma.authVerification.findFirst({
    where: { identifier: `successor-verification:${existing.id}`, value: "REQUIRED" },
    select: { id: true },
  });
  if (successorPending) return false;
  const credential = await prisma.authAccount.findFirst({
    where: { userId: existing.id, providerId: "credential" },
    select: { password: true },
  });
  return Boolean(credential?.password);
}

export class CredentialSetupService {
  /** Checked before any SMS is sent, so the person can choose to set a new password. */
  async accountCheck(input: unknown) {
    const parsed = PlatformValidation.CredentialOtpRequestSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException("Enter a valid registered phone number.");
    const { username } = phoneValues(parsed.data.phone);
    if (await phoneOfFormerHouseholdHead(username)) throw formerHouseholdHead();
    return { accountExists: await hasPasswordAccount(username) };
  }

  async requestOtp(input: unknown) {
    const parsed =
      PlatformValidation.CredentialOtpRequestSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException("Enter a valid registered phone number.");
    const { e164, username } = phoneValues(parsed.data.phone);
    // Refuse before any SMS is sent: a former household head cannot set up a sign-in.
    if (await phoneOfFormerHouseholdHead(username)) throw formerHouseholdHead();
    const provider = otpProvider(e164, isTwilioConfigured());
    const identifier = `credential-setup:${e164}`;
    if (provider === "SMS") {
      // Each code is a paid SMS: one per phone per minute.
      const recent = await prisma.authVerification.findFirst({
        where: { identifier, value: { startsWith: "PENDING" }, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } },
        select: { id: true },
      });
      if (recent) throw new BadRequestException("A code was just sent. Wait a minute before asking for a new one.");
    }
    if (provider === "TWILIO") {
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

    const code = provider === "SMS" ? newOtpCode() : null;
    await prisma.authVerification.deleteMany({ where: { identifier } });
    const created = await prisma.authVerification.create({
      data: {
        identifier,
        value: code ? smsPendingValue(identifier, code) : "PENDING",
        expiresAt: new Date(Date.now() + OTP_LIFETIME_MS),
      },
      select: { id: true },
    });
    if (code) {
      try {
        await sendOtpSms(e164, code);
      } catch (error) {
        await prisma.authVerification.deleteMany({ where: { id: created.id } });
        logger.error("The OTP SMS could not be sent.", error instanceof Error ? error.stack : undefined);
        throw new ServiceUnavailableException("The OTP could not be sent. Please try again.");
      }
    }
    return {
      sent: true,
      demo: provider === "DEMO",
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
      where: { identifier, value: { startsWith: "PENDING" }, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!verification)
      throw new BadRequestException("Request a new OTP and try again.");
    const smsPending = parseSmsPending(verification.value);
    if (smsPending) {
      if (!smsCodeMatches(identifier, parsed.data.code, smsPending.hash)) {
        const wrongTries = smsPending.wrongTries + 1;
        if (wrongTries >= MAX_WRONG_TRIES) {
          await prisma.authVerification.deleteMany({ where: { id: verification.id } });
          throw new BadRequestException("Too many wrong codes. Request a new OTP.");
        }
        await prisma.authVerification.update({
          where: { id: verification.id },
          data: { value: `PENDING:SMS:${wrongTries}:${smsPending.hash}` },
        });
        throw new BadRequestException("The OTP is incorrect or has expired.");
      }
    } else if (isTwilioConfigured()) {
      const checked = await requestTwilioVerification(e164, parsed.data.code);
      if (checked.status !== "approved") {
        throw new BadRequestException("The OTP is incorrect or has expired.");
      }
    } else if (otpProvider(e164, false) !== "DEMO" || parsed.data.code !== DEMO_OTP) {
      throw new BadRequestException("The OTP is incorrect or has expired.");
    }

    const existing = await prisma.authUser.findFirst({
      where: { username },
      select: { id: true },
    });
    if (existing && await isFormerHouseholdHead(prisma, existing.id)) throw formerHouseholdHead();
    if (!existing) {
      const eligible = await prisma.$transaction((tx) => candidates(tx, e164));
      if (!eligible.length)
        throw new BadRequestException(
          "No active organization administrator or member is registered with this phone number.",
        );
    }

    const token = randomUUID();
    await prisma.authVerification.update({
      where: { id: verification.id },
      data: { value: `VERIFIED:${token}` },
    });
    // A household whose successor phone was just set: the successor verifies the
    // number and then sets a new password for the household account.
    const successorPending = existing
      ? await prisma.authVerification.findFirst({ where: { identifier: `successor-verification:${existing.id}`, value: "REQUIRED" }, select: { id: true } })
      : null;
    const existingCredential = existing
      ? await prisma.authAccount.findFirst({
          where: { userId: existing.id, providerId: "credential" },
          select: { password: true },
        })
      : null;
    if (existing && !successorPending && existingCredential?.password)
      throw new ConflictException({
        code: "ACCOUNT_ALREADY_EXISTS",
        message: "An account already exists for this phone number.",
        token,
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
        const existingAuthUser = await tx.authUser.findFirst({
          where: { username },
          select: { id: true },
        });
        if (existingAuthUser) {
          if (await isFormerHouseholdHead(tx, existingAuthUser.id)) throw formerHouseholdHead();
          await setCredentialPassword(tx, existingAuthUser.id, credentials);
          await tx.authSession.deleteMany({
            where: { userId: existingAuthUser.id },
          });
          const pending = await tx.authVerification.deleteMany({
            where: { identifier: `successor-verification:${existingAuthUser.id}` },
          });
          if (pending.count) {
            const account = await tx.platformUserAccount.findFirst({ where: { authUserId: existingAuthUser.id }, select: { userId: true } });
            await tx.auditAuditEvent.create({ data: {
              actorUserId: account?.userId ?? null, effectiveActorUserId: account?.userId ?? null, domain: "EDIR",
              resourceType: "PLATFORM_USER_ACCOUNT", resourceId: account?.userId ?? existingAuthUser.id,
              action: "EDIR_HOUSEHOLD_SUCCESSOR_PHONE_VERIFIED", correlationId: randomUUID(),
              contextJson: { "Verified phone": e164, source: "credential-setup" },
            } });
          }
          await tx.authVerification.delete({ where: { id: verification.id } });
          return;
        }

        const eligible = await candidates(tx, e164);
        if (!eligible.length)
          throw new ConflictException(
            "This phone is no longer linked to an active organization or member.",
          );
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
        await setCredentialPassword(tx, authUser.id, credentials);
        const candidateUserIds = [...new Set(eligible.flatMap((entry) => entry.userId ? [entry.userId] : []))];
        const existingAccount = candidateUserIds.length
          ? await tx.platformUserAccount.findFirst({
              where: { userId: { in: candidateUserIds } },
              select: { userId: true, authUserId: true, loginIdentifier: true, phone: true, alternatePhone: true },
            })
          : await tx.platformUserAccount.findFirst({
              where: { OR: [{ loginIdentifier: e164 }, { phone: e164 }, { alternatePhone: e164 }] },
              select: { userId: true, authUserId: true, loginIdentifier: true, phone: true, alternatePhone: true },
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
                phone: existingAccount.phone ?? e164,
                alternatePhone: existingAccount.alternatePhone,
                accountStatus: "ACTIVE",
              },
              select: { userId: true },
            })
          : await tx.platformUserAccount.create({
              data: {
                authUserId: authUser.id,
                loginIdentifier: e164,
                phone: e164,
                givenName: "",
                accountStatus: "ACTIVE",
              },
              select: { userId: true },
            });

        if (existingAccount) {
          const previousPhones = [existingAccount.loginIdentifier, existingAccount.phone, existingAccount.alternatePhone]
            .filter((value): value is string => typeof value === "string" && value !== e164 && /^(?:\+251[79]\d{8}|0[79]\d{8})$/.test(value));
          for (const previousPhone of previousPhones) {
            const aliasUsername = phoneValues(previousPhone).username;
            const existingAlias = await tx.$queryRaw<Array<{ auth_user_id: string }>>`
              SELECT auth_user_id FROM auth.login_identifier_alias WHERE alias_username=${aliasUsername} FOR UPDATE
            `;
            if (existingAlias[0] && existingAlias[0].auth_user_id !== authUser.id)
              throw new ConflictException("A phone number already belongs to another sign-in account.");
            await tx.$executeRaw`
              INSERT INTO auth.login_identifier_alias (alias_username, auth_user_id)
              VALUES (${aliasUsername}, ${authUser.id}::uuid)
              ON CONFLICT (alias_username) DO NOTHING
            `;
          }
        }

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
            };
            groups.set(groupKey, group);
          }
          if (entry.roleCode) group.adminRoles.push(entry.roleCode);
        }

        const byTenant = new Map<string, WorkspaceCandidates[]>();
        for (const group of groups.values())
          byTenant.set(group.tenantId, [
            ...(byTenant.get(group.tenantId) ?? []),
            group,
          ]);
        for (const [tenantId, relatedGroups] of byTenant) {
          await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
          const existingAccess = await tx.platformTenantAccess.findFirst({
            where: { userId: account.userId, tenantId, accessStatus: "ACTIVE" },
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
                      effectiveFrom: new Date(),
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
            if (isAdmin) {
              await ensureOfficerRolePermissions(tx, entry.tenantId, entry.product, [role.roleId]);
            } else {
              const permissionCodes = [
                `${entry.product}_WORKSPACE_ACCESS`,
                `${entry.product}_WORKSPACE_READ`,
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
            }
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
