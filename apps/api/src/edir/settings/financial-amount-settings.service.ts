import { BadRequestException, NotFoundException } from "@nestjs/common";
import { EdirValidation } from "@biquedir/validation";
import { Prisma } from "@biquedir/database";
import { audit, edirOperation, ownedWorkspace } from "../workspace/edir-operation.js";

const emptySettings = {
  contributionAmount: "",
  obligationAmounts: { PENALTY: "", ACCIDENT: "", DONATION: "", EVENT: "" },
  penaltyAmounts: { MEETING_ABSENCE: "", LATE_CONTRIBUTION: "" },
  supportAmounts: { HEAD_OF_HOUSEHOLD: "", SPOUSE: "", CHILD: "", FATHER: "", MOTHER: "" },
  customObligationAmounts: [] as { id: string; name: string; amount: string }[],
  customSupportAmounts: [] as { id: string; name: string; amount: string }[],
};
const profileKey = "financialAmountSettings";

export function currentEdirFinancialAmountSettings(profileJson: Prisma.JsonValue) {
  if (!profileJson || typeof profileJson !== "object" || Array.isArray(profileJson)) return emptySettings;
  const value = (profileJson as Prisma.JsonObject)[profileKey];
  if (!value || typeof value !== "object" || Array.isArray(value)) return emptySettings;
  const saved = value as unknown as Partial<typeof emptySettings>;
  return {
    contributionAmount: typeof saved.contributionAmount === "string" ? saved.contributionAmount : emptySettings.contributionAmount,
    obligationAmounts: {
      PENALTY: saved.obligationAmounts?.PENALTY ?? emptySettings.obligationAmounts.PENALTY,
      ACCIDENT: saved.obligationAmounts?.ACCIDENT ?? emptySettings.obligationAmounts.ACCIDENT,
      DONATION: saved.obligationAmounts?.DONATION ?? emptySettings.obligationAmounts.DONATION,
      EVENT: saved.obligationAmounts?.EVENT ?? emptySettings.obligationAmounts.EVENT,
    },
    penaltyAmounts: {
      MEETING_ABSENCE: saved.penaltyAmounts?.MEETING_ABSENCE ?? emptySettings.penaltyAmounts.MEETING_ABSENCE,
      LATE_CONTRIBUTION: saved.penaltyAmounts?.LATE_CONTRIBUTION ?? emptySettings.penaltyAmounts.LATE_CONTRIBUTION,
    },
    supportAmounts: { ...emptySettings.supportAmounts, ...saved.supportAmounts },
    customObligationAmounts: Array.isArray(saved.customObligationAmounts) ? saved.customObligationAmounts : [],
    customSupportAmounts: Array.isArray(saved.customSupportAmounts) ? saved.customSupportAmounts : [],
  };
}

export class EdirFinancialAmountSettingsService {
  get(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_READ", workspace, async (tx, _actor, tenantId) => {
      const row = await ownedWorkspace(tx, tenantId, workspace);
      return currentEdirFinancialAmountSettings(row.profileJson);
    });
  }

  /**
   * Which amounts on the Amount settings page are still empty, for the reminder shown
   * to officers who may set them (EDIR_CONTRIBUTION_CONFIGURE; anyone else gets 403).
   * Custom obligation and support types are optional and never counted.
   */
  setupStatus(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_CONFIGURE", workspace, async (tx, _actor, tenantId) => {
      const row = await ownedWorkspace(tx, tenantId, workspace);
      const settings = currentEdirFinancialAmountSettings(row.profileJson);
      const schedule = await tx.edirContributionSchedule.findFirst({ where: { tenantId, edirWorkspaceId: workspace }, select: { scheduleId: true } });
      const empty = (value: string | undefined) => !value || !(Number(value) > 0);
      const missing: string[] = [];
      if (!schedule) missing.push("CONTRIBUTION_SCHEDULE");
      for (const [key, value] of Object.entries(settings.obligationAmounts)) if (empty(value)) missing.push(`obligationAmounts.${key}`);
      for (const [key, value] of Object.entries(settings.penaltyAmounts)) if (empty(value)) missing.push(`penaltyAmounts.${key}`);
      for (const [key, value] of Object.entries(settings.supportAmounts)) if (empty(value as string)) missing.push(`supportAmounts.${key}`);
      return { complete: missing.length === 0, missing };
    });
  }

  save(headers: Headers, tenant: string, workspace: string, input: unknown) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_CONFIGURE", workspace, async (tx, actor, tenantId, now) => {
      const parsed = EdirValidation.EdirFixedAmountSettingsSectionUpdate.safeParse(input);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Enter valid amounts for this section.");
      const row = await ownedWorkspace(tx, tenantId, workspace);
      const before = currentEdirFinancialAmountSettings(row.profileJson);
      const after = { ...before };
      if (parsed.data.section === "contribution") after.contributionAmount = parsed.data.contributionAmount;
      if (parsed.data.section === "obligations") {
        after.obligationAmounts = parsed.data.obligationAmounts;
        after.customObligationAmounts = parsed.data.customObligationAmounts;
      }
      if (parsed.data.section === "penalties") {
        after.penaltyAmounts = parsed.data.penaltyAmounts;
      }
      if (parsed.data.section === "support") {
        after.supportAmounts = parsed.data.supportAmounts;
        after.customSupportAmounts = parsed.data.customSupportAmounts;
      }
      const profile = row.profileJson && typeof row.profileJson === "object" && !Array.isArray(row.profileJson)
        ? row.profileJson as Prisma.InputJsonObject
        : {};
      await tx.edirWorkspace.update({
        where: { edirWorkspaceId: workspace },
        data: { profileJson: { ...profile, [profileKey]: after } as Prisma.InputJsonObject, updatedAt: now },
      });
      await audit(tx, tenantId, actor, "EDIR_FINANCIAL_AMOUNT_SETTINGS", workspace, "EDIR_FINANCIAL_AMOUNT_SETTINGS_UPDATED", {
        section: parsed.data.section,
        before: before as Prisma.InputJsonValue,
        after: after as Prisma.InputJsonValue,
      });
      return { section: parsed.data.section, settings: after };
    });
  }

  deleteCustom(headers: Headers, tenant: string, workspace: string, group: string, customId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(customId)) throw new BadRequestException("Choose a valid custom amount type.");
    const settingsKey = group === "obligation" ? "customObligationAmounts"
      : group === "support" ? "customSupportAmounts"
      : null;
    if (!settingsKey) throw new BadRequestException("Choose a valid custom amount section.");
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_CONFIGURE", workspace, async (tx, actor, tenantId, now) => {
      const row = await ownedWorkspace(tx, tenantId, workspace);
      const before = currentEdirFinancialAmountSettings(row.profileJson);
      const current = before[settingsKey];
      const deleted = current.find((item) => item.id === customId);
      if (!deleted) throw new NotFoundException("This custom amount type is no longer configured.");
      const after = { ...before, [settingsKey]: current.filter((item) => item.id !== customId) };
      const profile = row.profileJson && typeof row.profileJson === "object" && !Array.isArray(row.profileJson)
        ? row.profileJson as Prisma.InputJsonObject
        : {};
      await tx.edirWorkspace.update({
        where: { edirWorkspaceId: workspace },
        data: { profileJson: { ...profile, [profileKey]: after } as Prisma.InputJsonObject, updatedAt: now },
      });
      await audit(tx, tenantId, actor, "EDIR_FINANCIAL_AMOUNT_SETTINGS", workspace, "EDIR_FINANCIAL_CUSTOM_AMOUNT_DELETED", {
        section: group,
        name: deleted.name,
        amount: deleted.amount,
      });
      return { deleted: true, group, customId };
    });
  }
}
