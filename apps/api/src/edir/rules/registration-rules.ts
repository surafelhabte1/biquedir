import { ConflictException } from "@nestjs/common";
import { Prisma, type TenantTransaction } from "@biquedir/database";
import type { EdirContracts } from "@biquedir/contracts";
import { addisInstantDayStart } from "../../bootstrap/time.js";
export const registrationRules: EdirContracts.RegistrationRules = {
  membership: {
    initialStatus: "ACTIVE",
    memberNumberAssignment: "SYSTEM_SEQUENTIAL",
    memberNumberUniqueness: "WORKSPACE",
    joiningDateRequired: true,
  },
};

// Registration dates are calendar dates. Rules created during approval or
// activation must therefore start at the beginning of that UTC day so a
// member joining on the same date can use them.
export function utcDayStart(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/**
 * Active workspaces created by older flows may have lost their initial rule
 * version. Restore the standard version only when the workspace has no rule
 * history at all; never replace a deliberately dated or historical version.
 * Callers must hold the workspace row lock before using this helper.
 */
export async function ensureBaselineRegistrationRules(
  tx: TenantTransaction,
  tenantId: string,
  workspaceId: string,
  createdAt: Date,
  actorUserId: string,
) {
  const existing = await tx.edirRuleVersion.findFirst({
    where: { tenantId, edirWorkspaceId: workspaceId },
    select: { edirRuleVersionId: true },
  });
  if (existing) return null;
  const created = await tx.edirRuleVersion.create({
    data: {
      tenantId,
      edirWorkspaceId: workspaceId,
      versionNo: 1,
      effectiveFrom: addisInstantDayStart(createdAt),
      status: "ACTIVE",
      rulePayload: registrationRules as unknown as Prisma.InputJsonValue,
      createdByUserId: actorUserId,
    },
    select: { edirRuleVersionId: true, effectiveFrom: true },
  });
  return created;
}

export async function effectiveRules(
  tx: TenantTransaction,
  tenantId: string,
  workspaceId: string,
  date: Date,
) {
  return tx.edirRuleVersion.findFirst({
    where: {
      tenantId,
      edirWorkspaceId: workspaceId,
      status: "ACTIVE",
      effectiveFrom: { lte: date },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: date } }],
    },
    orderBy: { effectiveFrom: "desc" },
  });
}
export function assertRegistrationRules(payload: unknown) {
  const m = (payload as Partial<EdirContracts.RegistrationRules> | null)
    ?.membership;
  // Retained MANUAL versions describe historical configuration. Ordinary
  // registration now always allocates on the server, including under them.
  if (
    !m ||
    m.initialStatus !== "ACTIVE" ||
    !["MANUAL", "SYSTEM_SEQUENTIAL"].includes(m.memberNumberAssignment) ||
    m.memberNumberUniqueness !== "WORKSPACE" ||
    m.joiningDateRequired !== true
  )
    throw new ConflictException("Registration configuration is not supported.");
}
