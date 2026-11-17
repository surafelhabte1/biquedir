import { auth } from "@biquedir/auth";
import {
  createDatabaseClient,
  disconnectDatabase,
  prisma,
  type Prisma,
} from "@biquedir/database";

const defaultEmail = "platformAdmin@gmail.com";
const email = (process.env.BIQUEDIR_SEED_DEFAULT_USER_EMAIL ?? defaultEmail)
  .trim()
  .toLowerCase();
const password = process.env.BIQUEDIR_SEED_DEFAULT_USER_PASSWORD;
const chairpersonEmail = (process.env.BIQUEDIR_SEED_CHAIRPERSON_EMAIL ?? process.env.BIQUEDIR_SEED_TENANT_ADMIN_EMAIL ?? "")
  .trim()
  .toLowerCase();
const chairpersonPassword = process.env.BIQUEDIR_SEED_CHAIRPERSON_PASSWORD ?? process.env.BIQUEDIR_SEED_TENANT_ADMIN_PASSWORD;
const directUrl = process.env.DIRECT_URL;
const tenantCode = "BIQUEDIR-LOCAL-DEMO";
const tenantName = "Biquedir Local Demo";
const equbTenantCode = "BIQUEDIR-LOCAL-DEMO-EQUB";
const equbTenantName = "Biquedir Local Demo EQUB";

const permissions = [
  [
    "EDIR_WORKSPACE_ACCESS",
    "Enter an entitled EDIR tenant context; grants no operational permissions.",
  ],
  [
    "EDIR_WORKSPACE_READ",
    "Read EDIR workspaces and effective registration configuration; grants no mutation authority.",
  ],
  [
    "EDIR_MEMBERSHIP_READ",
    "Read bounded EDIR membership records within authorized workspace scope.",
  ],
  [
    "EDIR_FAMILY_READ",
    "Read effective and historical family relationships within an authorized EDIR workspace.",
  ],
  [
    "EDIR_BYLAW_READ",
    "Read recorded EDIR human governance bylaws and historical versions within an authorized workspace.",
  ],
  ["EDIR_CONTRIBUTION_READ", "Read EDIR contribution obligations and recorded contributions within an authorized workspace."],
  ["EDIR_MEETING_READ", "Read scheduled EDIR meetings and attendance within an authorized workspace."],
  ["EDIR_GOVERNANCE_READ", "Read EDIR decisions, committees, and office holders within an authorized workspace."],
  [
    "EQUB_WORKSPACE_ACCESS",
    "Enter an entitled EQUB tenant context; grants no operational permissions.",
  ],
  [
    "EQUB_WORKSPACE_READ",
    "Read EQUB workspaces through explicit EQUB authority.",
  ],
  ["EQUB_TEMPLATE_READ", "Read and reuse EQUB workspace template versions."],
  ["EQUB_CYCLE_READ", "Read EQUB cycles and authoritative rule snapshots."],
  [
    "EQUB_PARTICIPATION_READ",
    "Read cycle-scoped EQUB participation positions.",
  ],
  [
    "EQUB_SAVING_READ",
    "Read EQUB cycle saving schedules, recorded savings, and member payment requests.",
  ],
  [
    "PERSON_READ",
    "Read and look up tenant-scoped Person identities through SHARED authority.",
  ],
] as const;

const tenantAdminPermissions = [
  ...permissions,
  [
    "EDIR_WORKSPACE_CREATE",
    "Establish an EDIR workspace in SETUP; grants no configuration or membership authority.",
  ],
  [
    "EDIR_RULES_CONFIGURE",
    "Establish effective initial EDIR registration rules and activate a SETUP workspace.",
  ],
  [
    "EDIR_MEMBERSHIP_CREATE",
    "Register a tenant Person in an operational EDIR workspace under effective rules.",
  ],
  [
    "EDIR_MEMBERSHIP_UPDATE",
    "Update member identity and contact details within an authorized EDIR workspace.",
  ],
  [
    "EDIR_FAMILY_MANAGE",
    "Establish and end EDIR family relationships; grants no Person mutation or benefit authority.",
  ],
  [
    "EDIR_BYLAW_MANAGE",
    "Prepare and adopt EDIR human governance bylaw versions; grants no executable configuration authority.",
  ],
  ["EDIR_CONTRIBUTION_CONFIGURE", "Configure recurring EDIR contribution amounts and collection intervals."],
  ["EDIR_CONTRIBUTION_RECORD", "Record EDIR member obligations and collected contributions within an authorized workspace."],
  ["EDIR_MEETING_MANAGE", "Schedule EDIR meetings, record attendance, and queue member notifications."],
  ["EDIR_GOVERNANCE_MANAGE", "Record EDIR decisions, committees, and office holder assignments within an authorized workspace."],
  [
    "EQUB_WORKSPACE_CREATE",
    "Establish an EQUB workspace; grants no other operational authority.",
  ],
  [
    "EQUB_TEMPLATE_CREATE",
    "Create immutable EQUB workspace template configuration.",
  ],
  [
    "EQUB_CYCLE_CREATE",
    "Create a draft EQUB cycle with a versioned rule snapshot.",
  ],
  [
    "EQUB_CYCLE_CONFIGURE",
    "Version draft EQUB configuration and mark it READY; grants no activation authority.",
  ],
  [
    "EQUB_PARTICIPATION_CREATE",
    "Enroll a tenant Person in a configured EQUB cycle before activation.",
  ],
  [
    "EQUB_CYCLE_ACTIVATE",
    "Activate a configured EQUB cycle after authoritative readiness checks.",
  ],
  [
    "EQUB_SAVING_RECORD",
    "Record EQUB member savings, mark missed rounds, and review member payment requests.",
  ],
  [
    "PERSON_CREATE",
    "Create tenant-scoped Person identities through SHARED authority; grants no product or account authority.",
  ],
] as const;

const chairpersonPermissions = [
  ["TENANT_SETTINGS_READ", "Read permitted settings for an authorized tenant."],
  ["TENANT_SETTINGS_UPDATE", "Update permitted settings for an authorized tenant."],
] as const;

const people = [
  { givenName: "Surafel", fatherName: "Habte", email },
  {
    givenName: "Mekdes",
    fatherName: "Tesfaye",
    email: "mekdes.demo@biquedir.test",
  },
  {
    givenName: "Dawit",
    fatherName: "Bekele",
    email: "dawit.demo@biquedir.test",
  },
] as const;

const equbRules = {
  contributionAmount: "500",
  currency: "ETB",
  frequencyCode: "MONTHLY",
  allowMultiplePositions: false,
  selectionMethod: "ROTATION",
  paymentMethods: ["CASH", "MOBILE_TRANSFER", "BRANCH_TRANSFER"],
  meetingDay: "SATURDAY",
  meetingTime: "15:00",
  venue: "Local Demo Hall",
  memberCapacity: people.length,
  // Gives the Collections page a penalty rule to suggest from.
  penaltyType: "PERCENT",
  penaltyValue: "10",
  penaltyGraceDays: 5,
} satisfies Prisma.InputJsonValue;

if (!email || !password || !directUrl) {
  throw new Error(
    "Set BIQUEDIR_SEED_DEFAULT_USER_PASSWORD and DIRECT_URL in the repository-root .env file.",
  );
}
if (email === chairpersonEmail) {
  throw new Error(
    "BIQUEDIR_SEED_DEFAULT_USER_EMAIL must differ from the tenant admin email.",
  );
}

const adminPrisma = createDatabaseClient(directUrl);

async function ensurePlatformUserAccount(
  userEmail: string,
  name: string,
  userPassword: string | undefined,
) {
  const demoPerson = people.find((person) => person.email === userEmail);
  const fallbackGivenName = userEmail.split("@")[0] ?? "Unnamed";
  const identity = demoPerson
    ? { givenName: demoPerson.givenName, fatherName: demoPerson.fatherName }
    : { givenName: fallbackGivenName };
  const identityForExistingAccount = (account: {
    userId: string;
    loginIdentifier: string | null;
    accountStatus: string;
    givenName: string;
    fatherName: string | null;
  }) =>
    demoPerson &&
    account.givenName === fallbackGivenName &&
    account.fatherName === null
      ? adminPrisma.platformUserAccount.update({
          where: { userId: account.userId },
          data: identity,
          select: {
            userId: true,
            loginIdentifier: true,
            accountStatus: true,
            givenName: true,
            fatherName: true,
          },
        })
      : account;

  let authUser = await prisma.authUser.findUnique({
    where: { email: userEmail },
    select: { id: true },
  });

  if (!authUser) {
    if (!userPassword) {
      throw new Error(
        `Set BIQUEDIR_SEED_CHAIRPERSON_PASSWORD to create the ${userEmail} login.`,
      );
    }
    const result = await auth.api.signUpEmail({
      body: { name, email: userEmail, password: userPassword },
    });
    authUser = { id: result.user.id };
  }

  let platformUser = await adminPrisma.platformUserAccount.findUnique({
    where: { authUserId: authUser.id },
    select: {
      userId: true,
      loginIdentifier: true,
      accountStatus: true,
      givenName: true,
      fatherName: true,
    },
  });

  if (platformUser && platformUser.loginIdentifier !== userEmail) {
    throw new Error(
      `The authentication user for ${userEmail} is linked to a different platform login identifier.`,
    );
  }
  if (platformUser && platformUser.accountStatus !== "ACTIVE") {
    throw new Error(`The platform account for ${userEmail} is not active.`);
  }
  if (platformUser) {
    platformUser = await identityForExistingAccount(platformUser);
  }

  if (!platformUser) {
    const existingAccount = await adminPrisma.platformUserAccount.findUnique({
      where: { loginIdentifier: userEmail },
      select: {
        userId: true,
        authUserId: true,
        accountStatus: true,
        loginIdentifier: true,
        givenName: true,
        fatherName: true,
      },
    });

    if (
      existingAccount?.authUserId &&
      existingAccount.authUserId !== authUser.id
    ) {
      throw new Error(
        `A different authentication user is already linked to ${userEmail}.`,
      );
    }
    if (existingAccount && existingAccount.accountStatus !== "ACTIVE") {
      throw new Error(`The platform account for ${userEmail} is not active.`);
    }

    platformUser = existingAccount
      ? await adminPrisma.platformUserAccount.update({
          where: { userId: existingAccount.userId },
          data: {
            authUserId: authUser.id,
            ...(demoPerson &&
            existingAccount.givenName === fallbackGivenName &&
            existingAccount.fatherName === null
              ? identity
              : {}),
          },
          select: {
            userId: true,
            loginIdentifier: true,
            accountStatus: true,
            givenName: true,
            fatherName: true,
          },
        })
      : await adminPrisma.platformUserAccount.create({
          data: {
            authUserId: authUser.id,
            loginIdentifier: userEmail,
            email: userEmail,
            ...identity,
          },
          select: {
            userId: true,
            loginIdentifier: true,
            accountStatus: true,
            givenName: true,
            fatherName: true,
          },
        });
  }

  return platformUser;
}

try {
  const platformUser = await ensurePlatformUserAccount(
    email,
    "Platform Admin",
    password,
  );
  const tenantAdminUser = await ensurePlatformUserAccount(
    chairpersonEmail,
    "Chairperson",
    chairpersonPassword,
  );

  let edirTenant = await adminPrisma.platformTenant.findUnique({
    where: { tenantCode },
    select: { tenantId: true, tenantType: true, name: true, lifecycleStatus: true },
  });

  if (!edirTenant) {
    edirTenant = await adminPrisma.platformTenant.create({
      data: {
        tenantCode,
        tenantType: "EDIR",
        edirWorkspaceCapacity: 1,
        name: tenantName,
        lifecycleStatus: "ACTIVE",
      },
      select: { tenantId: true, tenantType: true, name: true, lifecycleStatus: true },
    });
  } else if (
    edirTenant.tenantType !== "EDIR" ||
    edirTenant.name !== tenantName ||
    edirTenant.lifecycleStatus !== "ACTIVE"
  ) {
    throw new Error(
      `The ${tenantCode} tenant already exists but is not the active local demo tenant.`,
    );
  }

  const legacyEqubWorkspace = await adminPrisma.equbWorkspace.findFirst({
    where: { tenantId: edirTenant.tenantId },
    select: { equbWorkspaceId: true },
  });
  if (legacyEqubWorkspace) {
    throw new Error(
      "The existing local demo still has EQUB data under its EDIR tenant. Run the tenant-separation migration before reseeding so existing EQUB records are preserved.",
    );
  }

  let equbTenant = await adminPrisma.platformTenant.findUnique({
    where: { tenantCode: equbTenantCode },
    select: { tenantId: true, tenantType: true, name: true, lifecycleStatus: true },
  });
  if (!equbTenant) {
    equbTenant = await adminPrisma.platformTenant.create({
      data: {
        tenantCode: equbTenantCode,
        tenantType: "EQUB",
        edirWorkspaceCapacity: null,
        name: equbTenantName,
        lifecycleStatus: "ACTIVE",
      },
      select: { tenantId: true, tenantType: true, name: true, lifecycleStatus: true },
    });
  } else if (
    equbTenant.tenantType !== "EQUB" ||
    equbTenant.name !== equbTenantName ||
    equbTenant.lifecycleStatus !== "ACTIVE"
  ) {
    throw new Error(
      `The ${equbTenantCode} tenant already exists but is not the active local demo tenant.`,
    );
  }

  await adminPrisma.$transaction(async (tx) => {
    let tenant = edirTenant;
    await tx.$executeRaw`
      SELECT set_config('app.tenant_id', ${tenant.tenantId}, true)
    `;

    const now = new Date();
    const ensureActiveTenantAccess = async (tenantId: string, userId: string) => {
      const activeAccess = await tx.platformTenantAccess.findFirst({
        where: {
          userId,
          tenantId,
          accessStatus: "ACTIVE",
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        select: { tenantAccessId: true },
      });
      if (!activeAccess) {
        await tx.platformTenantAccess.create({
          data: { userId, tenantId, accessStatus: "ACTIVE", effectiveFrom: now },
          select: { tenantAccessId: true },
        });
      }
    };
    let personRows: {
      userId: string;
      givenName: string;
      fatherName: string | null;
    }[] = [];
    for (const person of people) {
      let row = await tx.platformUserAccount.findFirst({
        where: { email: person.email },
        select: {
          userId: true,
          givenName: true,
          fatherName: true,
          accountStatus: true,
        },
      });
      if (!row) {
        row = await tx.platformUserAccount.create({
          data: { ...person },
          select: {
            userId: true,
            givenName: true,
            fatherName: true,
            accountStatus: true,
          },
        });
      } else if (
        row.givenName !== person.givenName ||
        row.fatherName !== person.fatherName
      ) {
        throw new Error(
          `The local demo person ${person.email} already exists with different identity details.`,
        );
      }
      if (row.accountStatus !== "ACTIVE") {
        throw new Error(`The local demo account ${person.email} is not active.`);
      }
      personRows.push({
        userId: row.userId,
        givenName: row.givenName,
        fatherName: row.fatherName,
      });
    }
    const edirPersonRows = personRows;
    for (const person of personRows) {
      await ensureActiveTenantAccess(tenant.tenantId, person.userId);
    }

    const edirWorkspaceName = "Local Demo EDIR";
    let edirWorkspace = await tx.edirWorkspace.findFirst({
      where: { tenantId: tenant.tenantId, name: edirWorkspaceName },
      select: { edirWorkspaceId: true, status: true },
    });
    if (!edirWorkspace) {
      edirWorkspace = await tx.edirWorkspace.create({
        data: {
          tenantId: tenant.tenantId,
          name: edirWorkspaceName,
          status: "ACTIVE",
        },
        select: { edirWorkspaceId: true, status: true },
      });
    } else if (edirWorkspace.status !== "ACTIVE") {
      throw new Error("The local demo EDIR workspace is not active.");
    }

    const edirRules = {
      membership: {
        initialStatus: "ACTIVE",
        memberNumberAssignment: "SYSTEM_SEQUENTIAL",
        memberNumberUniqueness: "WORKSPACE",
        joiningDateRequired: true,
      },
    } satisfies Prisma.InputJsonValue;
    const existingEdirRules = await tx.edirRuleVersion.findFirst({
      where: {
        tenantId: tenant.tenantId,
        edirWorkspaceId: edirWorkspace.edirWorkspaceId,
        versionNo: 1,
      },
      select: { status: true, effectiveFrom: true, effectiveTo: true },
    });
    if (!existingEdirRules) {
      await tx.edirRuleVersion.create({
        data: {
          tenantId: tenant.tenantId,
          edirWorkspaceId: edirWorkspace.edirWorkspaceId,
          versionNo: 1,
          effectiveFrom: new Date("2024-01-01T00:00:00.000Z"),
          status: "ACTIVE",
          rulePayload: edirRules,
          createdByUserId: platformUser.userId,
        },
      });
    } else if (
      existingEdirRules.status !== "ACTIVE" ||
      existingEdirRules.effectiveFrom > now ||
      (existingEdirRules.effectiveTo !== null &&
        existingEdirRules.effectiveTo <= now)
    ) {
      throw new Error(
        "The local demo EDIR registration rules are not effective.",
      );
    }

    for (const [index, person] of personRows.entries()) {
      const memberNumber = `DEMO-${String(index + 1).padStart(4, "0")}`;
      const membership = await tx.edirMembership.findFirst({
        where: {
          edirWorkspaceId: edirWorkspace.edirWorkspaceId,
          memberNumber,
        },
        select: { userId: true, currentStatus: true },
      });
      if (!membership) {
        await tx.edirMembership.create({
          data: {
            tenantId: tenant.tenantId,
            edirWorkspaceId: edirWorkspace.edirWorkspaceId,
            userId: person.userId,
            memberNumber,
            currentStatus: "ACTIVE",
            joinDate: new Date("2024-01-01T00:00:00.000Z"),
          },
        });
      } else if (membership.userId !== person.userId) {
        throw new Error(
          `EDIR member number ${memberNumber} is already assigned to a different person.`,
        );
      } else if (membership.currentStatus !== "ACTIVE") {
        throw new Error(`EDIR member number ${memberNumber} is not active.`);
      }
    }

    tenant = equbTenant;
    await tx.$executeRaw`
      SELECT set_config('app.tenant_id', ${tenant.tenantId}, true)
    `;
    personRows = [];
    for (const person of people) {
      let row = await tx.platformUserAccount.findFirst({
        where: { email: person.email },
        select: { userId: true, givenName: true, fatherName: true, accountStatus: true },
      });
      if (!row) {
        // The account is global, so it carries no tenant of its own.
        row = await tx.platformUserAccount.create({
          data: { ...person },
          select: { userId: true, givenName: true, fatherName: true, accountStatus: true },
        });
      } else if (row.givenName !== person.givenName || row.fatherName !== person.fatherName) {
        throw new Error(
          `The local demo account ${person.email} already exists with different identity details.`,
        );
      }
      if (row.accountStatus !== "ACTIVE") {
        throw new Error(`The local demo account ${person.email} is not active.`);
      }
      personRows.push({
        userId: row.userId,
        givenName: row.givenName,
        fatherName: row.fatherName,
      });
    }
    const equbPersonRows = personRows;
    for (const person of personRows) {
      await ensureActiveTenantAccess(tenant.tenantId, person.userId);
    }

    const equbWorkspaceName = "Local Demo EQUB";
    let equbWorkspace = await tx.equbWorkspace.findFirst({
      where: { tenantId: tenant.tenantId, name: equbWorkspaceName },
      select: { equbWorkspaceId: true, status: true },
    });
    if (!equbWorkspace) {
      equbWorkspace = await tx.equbWorkspace.create({
        data: {
          tenantId: tenant.tenantId,
          name: equbWorkspaceName,
          status: "ACTIVE",
          profileJson: {
            venue: "Local Demo Hall",
            sessionSchedule: "Monthly",
            description: "Sample rotating savings group for local development.",
          },
        },
        select: { equbWorkspaceId: true, status: true },
      });
    } else if (equbWorkspace.status !== "ACTIVE") {
      throw new Error("The local demo EQUB workspace is not active.");
    }

    let equbTemplate = await tx.equbTemplate.findFirst({
      where: {
        tenantId: tenant.tenantId,
        equbWorkspaceId: equbWorkspace.equbWorkspaceId,
        name: "Monthly Demo",
        versionNo: 1,
      },
      select: { equbTemplateId: true, status: true },
    });
    if (!equbTemplate) {
      equbTemplate = await tx.equbTemplate.create({
        data: {
          tenantId: tenant.tenantId,
          equbWorkspaceId: equbWorkspace.equbWorkspaceId,
          name: "Monthly Demo",
          versionNo: 1,
          configurationJson: equbRules,
          status: "ACTIVE",
        },
        select: { equbTemplateId: true, status: true },
      });
    } else if (equbTemplate.status !== "ACTIVE") {
      throw new Error("The local demo EQUB template is not active.");
    }

    const cycleName = "Local Demo Cycle";
    let equbCycle = await tx.equbCycle.findFirst({
      where: {
        tenantId: tenant.tenantId,
        equbWorkspaceId: equbWorkspace.equbWorkspaceId,
        name: cycleName,
      },
      select: { equbCycleId: true, lifecycleStatus: true },
    });
    if (!equbCycle) {
      equbCycle = await tx.equbCycle.create({
        data: {
          tenantId: tenant.tenantId,
          equbWorkspaceId: equbWorkspace.equbWorkspaceId,
          equbTemplateId: equbTemplate.equbTemplateId,
          name: cycleName,
          lifecycleStatus: "READY",
          startsOn: new Date("2024-01-01T00:00:00.000Z"),
        },
        select: { equbCycleId: true, lifecycleStatus: true },
      });
    }

    const snapshot = await tx.equbCycleRuleSnapshot.findFirst({
      where: { equbCycleId: equbCycle.equbCycleId, versionNo: 1 },
      select: { cycleRuleSnapshotId: true, rulePayload: true },
    });
    if (snapshot) {
      // Rule versions are immutable, so when the seeded rule set gains new settings we
      // append a version instead. Only a draft cycle accepts one, which is the demo's state
      // before the collections block below marks it ready.
      const latest = await tx.equbCycleRuleSnapshot.findFirst({
        where: { equbCycleId: equbCycle.equbCycleId },
        orderBy: { versionNo: "desc" },
        select: { versionNo: true, rulePayload: true },
      });
      const saved = latest?.rulePayload as Record<string, unknown> | null;
      if (
        latest
        && equbCycle.lifecycleStatus === "READY"
        && (!saved || saved.penaltyType === undefined)
      ) {
        await tx.equbCycleRuleSnapshot.create({
          data: {
            tenantId: tenant.tenantId,
            equbCycleId: equbCycle.equbCycleId,
            versionNo: latest.versionNo + 1,
            contributionAmount: "500",
            currency: "ETB",
            frequencyCode: "MONTHLY",
            selectionMethod: "ROTATION",
            rulePayload: equbRules,
          },
        });
      }
    }
    if (!snapshot) {
      if (equbCycle.lifecycleStatus !== "READY") {
        throw new Error(
          "The local demo EQUB cycle must be ready before its initial rule snapshot is added.",
        );
      }
      await tx.equbCycleRuleSnapshot.create({
        data: {
          tenantId: tenant.tenantId,
          equbCycleId: equbCycle.equbCycleId,
          versionNo: 1,
          contributionAmount: "500",
          currency: "ETB",
          frequencyCode: "MONTHLY",
          selectionMethod: "ROTATION",
          rulePayload: equbRules,
        },
      });
    }

    for (const [index, person] of personRows.entries()) {
      const participationNo = index + 1;
      const participation = await tx.equbCycleParticipation.findFirst({
        where: {
          equbCycleId: equbCycle.equbCycleId,
          participationNo,
        },
        select: { userId: true, currentStatus: true },
      });
      if (!participation) {
        await tx.equbCycleParticipation.create({
          data: {
            tenantId: tenant.tenantId,
            equbCycleId: equbCycle.equbCycleId,
            userId: person.userId,
            participationNo,
            currentStatus: "ACTIVE",
          },
        });
      } else if (participation.userId !== person.userId) {
        throw new Error(
          `EQUB participation number ${participationNo} is already assigned to a different person.`,
        );
      } else if (participation.currentStatus !== "ACTIVE") {
        throw new Error(
          `EQUB participation number ${participationNo} is not active.`,
        );
      }
    }

    // ---------------------------------------------------------------------
    // Collections demo data: a ready cycle with saving rounds and a spread of
    // states so the matrix shows Paid, Partial, Missed and Pending cells, plus
    // a penalty and a member payment request waiting for approval.
    // ---------------------------------------------------------------------

    const seededRounds = await tx.equbContributionScheduleItem.count({
      where: { tenantId: tenant.tenantId, equbCycleId: equbCycle.equbCycleId },
    });
    if (seededRounds === 0) {
      const positions = await tx.equbCycleParticipation.findMany({
        where: {
          tenantId: tenant.tenantId,
          equbCycleId: equbCycle.equbCycleId,
          currentStatus: "ACTIVE",
        },
        orderBy: { participationNo: "asc" },
        select: { cycleParticipationId: true, participationNo: true, userId: true },
      });
      const savingPerRound = "500";
      const cycleStart = new Date("2024-01-01T00:00:00.000Z");
      // One round per position, a month apart, matching the cycle's MONTHLY rule.
      const rounds: Array<{ participationNo: number; roundNo: number; obligationId: string; identityId: string }> = [];
      for (const position of positions) {
        for (let roundNo = 1; roundNo <= positions.length; roundNo += 1) {
          const dueDate = new Date(cycleStart);
          dueDate.setUTCDate(dueDate.getUTCDate() + (roundNo - 1) * 30);
          const identity = await tx.financeObligationIdentity.create({
            data: { tenantId: tenant.tenantId, domain: "EQUB", obligationType: "EQUB_SAVING", status: "ACTIVE" },
            select: { obligationIdentityId: true },
          });
          const item = await tx.equbContributionScheduleItem.create({
            data: {
              obligationIdentityId: identity.obligationIdentityId,
              tenantId: tenant.tenantId,
              cycleParticipationId: position.cycleParticipationId,
              equbCycleId: equbCycle.equbCycleId,
              dueSessionNo: roundNo,
              dueDate,
              amount: savingPerRound,
              currency: "ETB",
              status: "PENDING",
            },
            select: { equbObligationId: true },
          });
          rounds.push({
            participationNo: position.participationNo,
            roundNo,
            obligationId: item.equbObligationId,
            identityId: identity.obligationIdentityId,
          });
        }
      }

      const positionByNo = new Map(positions.map((row) => [row.participationNo, row]));
      const findRound = (participationNo: number, roundNo: number) =>
        rounds.find((row) => row.participationNo === participationNo && row.roundNo === roundNo);

      /** Record a settled or partial saving the same way the Collections page would. */
      const recordSaving = async (participationNo: number, roundNo: number, amount: string) => {
        const round = findRound(participationNo, roundNo);
        const position = positionByNo.get(participationNo);
        if (!round || !position) return;
        const payment = await tx.financePayment.create({
          data: {
            tenantId: tenant.tenantId,
            payerUserId: position.userId,
            amount,
            currency: "ETB",
            paymentMethod: "CASH",
            paidAt: new Date("2024-01-05T09:00:00.000Z"),
            externalReference: `DEMO-R${roundNo}-P${participationNo}`,
            status: "RECORDED",
            recordedByUserId: platformUser.userId,
          },
          select: { paymentId: true },
        });
        await tx.financePaymentAllocation.create({
          data: {
            tenantId: tenant.tenantId,
            paymentId: payment.paymentId,
            obligationIdentityId: round.identityId,
            allocatedAmount: amount,
          },
        });
        await tx.equbContributionScheduleItem.update({
          where: { equbObligationId: round.obligationId },
          data: { status: amount === savingPerRound ? "PAID" : "PARTIALLY_PAID" },
        });
      };

      const markMissed = async (participationNo: number, roundNo: number) => {
        const round = findRound(participationNo, roundNo);
        if (!round) return;
        await tx.equbContributionScheduleItem.update({
          where: { equbObligationId: round.obligationId },
          data: { status: "MISSED" },
        });
      };

      // Round 1 is fully collected and round 2 carries a miss, while the final round is
      // left open on purpose: it is the round being collected now, so two positions show
      // Add and the third shows In review because that member reported their payment.
      for (const position of positions) await recordSaving(position.participationNo, 1, savingPerRound);
      if (positions.length >= 2) {
        await recordSaving(1, 2, savingPerRound);
        await markMissed(2, 2);
      }
      if (positions.length >= 3) {
        await recordSaving(3, 2, savingPerRound);
      }

      // A penalty on the missed round, priced by the cycle's own 10% rule.
      const missedRound = findRound(2, 2);
      if (missedRound) {
        const penaltyIdentity = await tx.financeObligationIdentity.create({
          data: { tenantId: tenant.tenantId, domain: "EQUB", obligationType: "EQUB_SAVING_PENALTY", status: "ACTIVE" },
          select: { obligationIdentityId: true },
        });
        const alreadyPenalised = await tx.equbSavingPenalty.count({
          where: { tenantId: tenant.tenantId, equbObligationId: missedRound.obligationId },
        });
        if (alreadyPenalised === 0) {
          await tx.equbSavingPenalty.create({
            data: {
              obligationIdentityId: penaltyIdentity.obligationIdentityId,
              tenantId: tenant.tenantId,
              equbCycleId: equbCycle.equbCycleId,
              cycleParticipationId: positionByNo.get(2)!.cycleParticipationId,
              equbObligationId: missedRound.obligationId,
              amount: "50",
              currency: "ETB",
              reason: "Missed the round without notice",
              status: "OUTSTANDING",
              createdByUserId: platformUser.userId,
            },
          });
        }
      }

      // A member-reported payment sitting in the Approvals tab.
      const pendingRound = findRound(2, 3);
      const pendingPosition = positionByNo.get(2);
      if (pendingRound && pendingPosition) {
        await tx.equbSavingPaymentRequest.create({
          data: {
            tenantId: tenant.tenantId,
            equbCycleId: equbCycle.equbCycleId,
            cycleParticipationId: pendingPosition.cycleParticipationId,
            submittedByUserId: pendingPosition.userId,
            amount: savingPerRound,
            currency: "ETB",
            paymentMethod: "MOBILE_TRANSFER",
            paidAt: new Date("2024-03-02T10:30:00.000Z"),
            externalReference: "TELEBIRR-DEMO-0001",
            memberNote: "Sent from my mobile money account.",
            allocationsJson: [
              { obligationId: pendingRound.obligationId, amount: savingPerRound, roundNo: 3 },
            ] as unknown as Prisma.InputJsonValue,
            status: "PENDING",
          },
        });
      }
    }

    for (const context of [
      { tenant: edirTenant, personRows: edirPersonRows, productCode: "EDIR" as const },
      { tenant: equbTenant, personRows: equbPersonRows, productCode: "EQUB" as const },
    ]) {
    const { tenant, personRows, productCode } = context;
    await tx.$executeRaw`
      SELECT set_config('app.tenant_id', ${tenant.tenantId}, true)
    `;

    const tenantAccess = await tx.platformTenantAccess.findFirst({
      where: {
        userId: platformUser.userId,
        tenantId: tenant.tenantId,
        accessStatus: "ACTIVE",
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      select: { tenantAccessId: true, userId: true },
    });
    let activeTenantAccess = tenantAccess;
    if (!activeTenantAccess) {
      activeTenantAccess = await tx.platformTenantAccess.create({
        data: {
          userId: platformUser.userId,
          tenantId: tenant.tenantId,
          accessStatus: "ACTIVE",
          effectiveFrom: now,
        },
        select: { tenantAccessId: true, userId: true },
      });
    }

    if (
      activeTenantAccess.userId &&
      activeTenantAccess.userId !== personRows[0]!.userId
    ) {
      throw new Error(
        "The default user's tenant access is linked to another person.",
      );
    }
    if (!activeTenantAccess.userId) {
      activeTenantAccess = await tx.platformTenantAccess.update({
        where: { tenantAccessId: activeTenantAccess.tenantAccessId },
        data: { userId: personRows[0]!.userId },
        select: { tenantAccessId: true, userId: true },
      });
    }

    const productPermissions = permissions.filter(
      ([permissionCode]) =>
        permissionCode.startsWith(`${productCode}_`) ||
        permissionCode.startsWith("PERSON_"),
    );
    const productTenantAdminPermissions = tenantAdminPermissions.filter(
      ([permissionCode]) =>
        permissionCode.startsWith(`${productCode}_`) ||
        permissionCode.startsWith("PERSON_"),
    );

    const platformRoleCode = "PLATFORM_ADMIN";
    let platformRole = await tx.platformRole.findFirst({
      where: { roleCode: platformRoleCode, tenantId: null },
      select: {
        roleId: true,
        ownerScope: true,
        status: true,
        domainScope: true,
      },
    });
    if (!platformRole) {
      platformRole = await tx.platformRole.create({
        data: {
          ownerScope: "PLATFORM",
          roleCode: platformRoleCode,
          name: "Platform Admin",
          domainScope: "PLATFORM",
          status: "ACTIVE",
        },
        select: {
          roleId: true,
          ownerScope: true,
          status: true,
          domainScope: true,
        },
      });
    } else if (
      platformRole.ownerScope !== "PLATFORM" ||
      platformRole.status !== "ACTIVE" ||
      platformRole.domainScope !== "PLATFORM"
    ) {
      throw new Error(
        "The platform admin role is not active and platform-scoped.",
      );
    }

    const platformPermission = await tx.platformPermission.upsert({
      where: { permissionCode: "PLATFORM_ACCESS" },
      update: {
        description:
          "Enter the platform context through effective global authority; grants no tenant authority.",
      },
      create: {
        permissionCode: "PLATFORM_ACCESS",
        description:
          "Enter the platform context through effective global authority; grants no tenant authority.",
      },
      select: { permissionId: true },
    });
    await tx.platformRolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: platformRole.roleId,
          permissionId: platformPermission.permissionId,
        },
      },
      update: {},
      create: {
        roleId: platformRole.roleId,
        permissionId: platformPermission.permissionId,
      },
    });

    const platformAssignment = await tx.platformRoleAssignment.findFirst({
      where: {
        userId: platformUser.userId,
        roleId: platformRole.roleId,
        tenantId: null,
        tenantAccessId: null,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      select: { roleAssignmentId: true },
    });
    if (!platformAssignment) {
      await tx.platformRoleAssignment.create({
        data: {
          userId: platformUser.userId,
          roleId: platformRole.roleId,
          tenantId: null,
          tenantAccessId: null,
          domainScope: "PLATFORM",
        },
      });
    }

    const roleCode = "LOCAL_DEMO_READ_ONLY";
    let role = await tx.platformRole.findFirst({
      where: { tenantId: tenant.tenantId, roleCode },
      select: { roleId: true, ownerScope: true, status: true },
    });
    if (!role) {
      role = await tx.platformRole.create({
        data: {
          ownerScope: "TENANT",
          tenantId: tenant.tenantId,
          roleCode,
          name: "Local Demo Read Only",
          status: "ACTIVE",
        },
        select: { roleId: true, ownerScope: true, status: true },
      });
    } else if (role.ownerScope !== "TENANT" || role.status !== "ACTIVE") {
      throw new Error(
        "The local demo read-only role is not active and tenant-scoped.",
      );
    }

    const readOnlyPermissionIds: string[] = [];
    for (const [permissionCode, description] of productPermissions) {
      const permission = await tx.platformPermission.upsert({
        where: { permissionCode },
        update: {},
        create: { permissionCode, description },
        select: { permissionId: true },
      });
      readOnlyPermissionIds.push(permission.permissionId);
      await tx.platformRolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.roleId,
            permissionId: permission.permissionId,
          },
        },
        update: {},
        create: {
          roleId: role.roleId,
          permissionId: permission.permissionId,
        },
      });
    }
    await tx.platformRolePermission.deleteMany({
      where: {
        roleId: role.roleId,
        permissionId: { notIn: readOnlyPermissionIds },
      },
    });

    const assignment = await tx.platformRoleAssignment.findFirst({
      where: {
        userId: platformUser.userId,
        roleId: role.roleId,
        tenantAccessId: activeTenantAccess.tenantAccessId,
        tenantId: tenant.tenantId,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      select: { roleAssignmentId: true },
    });
    if (!assignment) {
      await tx.platformRoleAssignment.create({
        data: {
          userId: platformUser.userId,
          roleId: role.roleId,
          tenantAccessId: activeTenantAccess.tenantAccessId,
          tenantId: tenant.tenantId,
        },
      });
    }

    let tenantAdminAccess = await tx.platformTenantAccess.findFirst({
      where: {
        userId: tenantAdminUser.userId,
        tenantId: tenant.tenantId,
        accessStatus: "ACTIVE",
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      select: { tenantAccessId: true },
    });
    if (!tenantAdminAccess) {
      tenantAdminAccess = await tx.platformTenantAccess.create({
        data: {
          userId: tenantAdminUser.userId,
          tenantId: tenant.tenantId,
          accessStatus: "ACTIVE",
          effectiveFrom: now,
        },
        select: { tenantAccessId: true },
      });
    }

    const tenantAdminRoleCode = "CHAIRPERSON";
    let tenantAdminRole = await tx.platformRole.findFirst({
      where: {
        roleCode: tenantAdminRoleCode,
        tenantId: tenant.tenantId,
      },
      select: {
        roleId: true,
        ownerScope: true,
        status: true,
        domainScope: true,
      },
    });
    if (!tenantAdminRole) {
      tenantAdminRole = await tx.platformRole.create({
        data: {
          ownerScope: "TENANT",
          tenantId: tenant.tenantId,
          roleCode: tenantAdminRoleCode,
          name: "Chairperson",
          status: "ACTIVE",
        },
        select: {
          roleId: true,
          ownerScope: true,
          status: true,
          domainScope: true,
        },
      });
    } else if (
      tenantAdminRole.ownerScope !== "TENANT" ||
      tenantAdminRole.status !== "ACTIVE" ||
      tenantAdminRole.domainScope !== null
    ) {
      throw new Error("The Chairperson role is not active and tenant-scoped.");
    }

    const tenantAdminPermissionIds: string[] = [];
    for (const [permissionCode, description] of productTenantAdminPermissions) {
      const permission = await tx.platformPermission.upsert({
        where: { permissionCode },
        update: {},
        create: { permissionCode, description },
        select: { permissionId: true },
      });
      tenantAdminPermissionIds.push(permission.permissionId);
      await tx.platformRolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: tenantAdminRole.roleId,
            permissionId: permission.permissionId,
          },
        },
        update: {},
        create: {
          roleId: tenantAdminRole.roleId,
          permissionId: permission.permissionId,
        },
      });
    }
    await tx.platformRolePermission.deleteMany({
      where: {
        roleId: tenantAdminRole.roleId,
        permissionId: { notIn: tenantAdminPermissionIds },
      },
    });

    const chairpersonPermissionRows = await Promise.all(
      [...productTenantAdminPermissions, ...chairpersonPermissions].map(([permissionCode, description]) =>
        tx.platformPermission.upsert({
          where: { permissionCode },
          update: {},
          create: { permissionCode, description },
          select: { permissionId: true },
        }),
      ),
    );
    const chairpersonRoleCode = "CHAIRPERSON";
    let chairpersonRole = await tx.platformRole.findFirst({
      where: { roleCode: chairpersonRoleCode, tenantId: tenant.tenantId },
      select: { roleId: true, ownerScope: true, status: true, domainScope: true },
    });
    if (!chairpersonRole) {
      chairpersonRole = await tx.platformRole.create({
        data: {
          ownerScope: "TENANT",
          tenantId: tenant.tenantId,
          roleCode: chairpersonRoleCode,
          name: "Chairperson",
          status: "ACTIVE",
        },
        select: { roleId: true, ownerScope: true, status: true, domainScope: true },
      });
    } else if (
      chairpersonRole.ownerScope !== "TENANT" ||
      chairpersonRole.status !== "ACTIVE" ||
      chairpersonRole.domainScope !== null
    ) {
      throw new Error("The Chairperson role is not active and tenant-scoped.");
    }

    for (const permission of chairpersonPermissionRows) {
      await tx.platformRolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: chairpersonRole.roleId,
            permissionId: permission.permissionId,
          },
        },
        update: {},
        create: {
          roleId: chairpersonRole.roleId,
          permissionId: permission.permissionId,
        },
      });
    }
    await tx.platformRolePermission.deleteMany({
      where: {
        roleId: chairpersonRole.roleId,
        permissionId: {
          notIn: chairpersonPermissionRows.map(({ permissionId }) => permissionId),
        },
      },
    });

    const chairpersonAssignment = await tx.platformRoleAssignment.findFirst({
      where: {
        userId: tenantAdminUser.userId,
        roleId: chairpersonRole.roleId,
        tenantAccessId: tenantAdminAccess.tenantAccessId,
        tenantId: tenant.tenantId,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      select: { roleAssignmentId: true, domainScope: true },
    });
    if (chairpersonAssignment && chairpersonAssignment.domainScope !== null) {
      throw new Error("The Chairperson role assignment is not tenant-wide.");
    }
    if (!chairpersonAssignment) {
      await tx.platformRoleAssignment.create({
        data: {
          userId: tenantAdminUser.userId,
          roleId: chairpersonRole.roleId,
          tenantAccessId: tenantAdminAccess.tenantAccessId,
          tenantId: tenant.tenantId,
        },
      });
    }

    const legacyTenantAdminRole = await tx.platformRole.findFirst({
      where: { roleCode: "TENANT_ADMIN", tenantId: tenant.tenantId },
      select: { roleId: true },
    });
    if (legacyTenantAdminRole) {
      await tx.platformRoleAssignment.deleteMany({
        where: { userId: tenantAdminUser.userId, roleId: legacyTenantAdminRole.roleId, tenantAccessId: tenantAdminAccess.tenantAccessId, tenantId: tenant.tenantId },
      });
      const remainingAssignments = await tx.platformRoleAssignment.count({ where: { roleId: legacyTenantAdminRole.roleId } });
      if (remainingAssignments === 0) {
        await tx.platformRolePermission.deleteMany({ where: { roleId: legacyTenantAdminRole.roleId } });
        await tx.platformRole.delete({ where: { roleId: legacyTenantAdminRole.roleId } });
      }
    }

    const officerPermissions = [...productTenantAdminPermissions, ...chairpersonPermissions];
    const operationalRoleDefinitions = [
      { code: "SECRETARY", name: "Secretary", permissions: officerPermissions },
      { code: "COLLECTOR", name: "Collector", permissions: officerPermissions },
    ] as const;
    for (const definition of operationalRoleDefinitions) {
      let operationalRole = await tx.platformRole.findFirst({
        where: { roleCode: definition.code, tenantId: tenant.tenantId },
        select: { roleId: true, ownerScope: true, status: true, domainScope: true },
      });
      if (!operationalRole) {
        operationalRole = await tx.platformRole.create({
          data: { ownerScope: "TENANT", tenantId: tenant.tenantId, roleCode: definition.code, name: definition.name, status: "ACTIVE" },
          select: { roleId: true, ownerScope: true, status: true, domainScope: true },
        });
      } else if (operationalRole.ownerScope !== "TENANT" || operationalRole.status !== "ACTIVE" || operationalRole.domainScope !== null) {
        throw new Error(`${definition.name} role is not active and tenant-scoped.`);
      }
      const assignedPermissionIds: string[] = [];
      for (const [permissionCode, description] of definition.permissions) {
        const permission = await tx.platformPermission.upsert({
          where: { permissionCode }, update: {}, create: { permissionCode, description }, select: { permissionId: true },
        });
        assignedPermissionIds.push(permission.permissionId);
        await tx.platformRolePermission.upsert({
          where: { roleId_permissionId: { roleId: operationalRole.roleId, permissionId: permission.permissionId } },
          update: {}, create: { roleId: operationalRole.roleId, permissionId: permission.permissionId },
        });
      }
      await tx.platformRolePermission.deleteMany({
        where: { roleId: operationalRole.roleId, permissionId: { notIn: assignedPermissionIds } },
      });
    }

    }
  });

  console.log(`Local demo seed is ready for ${email}.`);
  console.log(`Chairperson seed is ready for ${chairpersonEmail}.`);
  console.log(`EDIR tenant: ${tenantName} (${tenantCode})`);
  console.log(`EQUB tenant: ${equbTenantName} (${equbTenantCode})`);
  console.log(
    "Created/readied independent EDIR and EQUB tenants with separate people, workspaces, access, and tenant-scoped roles.",
  );
  console.log(
    "Platform admin has platform entry authority and read-only tenant permissions.",
  );
  console.log(
    "The Chairperson has product-scoped permissions in each tenant.",
  );
} finally {
  await Promise.all([adminPrisma.$disconnect(), disconnectDatabase()]);
}
