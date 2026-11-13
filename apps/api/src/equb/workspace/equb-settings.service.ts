import { BadRequestException } from "@nestjs/common";
import { EqubValidation } from "@biquedir/validation";
import { Prisma } from "@biquedir/database";

const emptySettings = {
  penaltyAmounts: { LATE_PAYMENT: "", MISSED_ROUND: "", PARTIAL_PAYMENT: "", ABSENCE: "", OTHER: "" },
  feeAmounts: { REGISTRATION: "", ROUND_SALE: "", OTHER: "" },
  customPenaltyAmounts: [] as { id: string; name: string; amount: string }[],
  customFeeAmounts: [] as { id: string; name: string; amount: string }[],
};
const settingsKey = "financialAmountSettings";

export function currentEqubFinancialAmountSettings(profileJson: Prisma.JsonValue) {
  if (!profileJson || typeof profileJson !== "object" || Array.isArray(profileJson)) return emptySettings;
  const value = (profileJson as Prisma.JsonObject)[settingsKey];
  if (!value || typeof value !== "object" || Array.isArray(value)) return emptySettings;
  const saved = value as unknown as Partial<typeof emptySettings>;
  return {
    ...emptySettings,
    ...saved,
    penaltyAmounts: { ...emptySettings.penaltyAmounts, ...saved.penaltyAmounts },
    feeAmounts: { ...emptySettings.feeAmounts, ...saved.feeAmounts },
    customPenaltyAmounts: Array.isArray(saved.customPenaltyAmounts) ? saved.customPenaltyAmounts : [],
    customFeeAmounts: Array.isArray(saved.customFeeAmounts) ? saved.customFeeAmounts : [],
  };
}

export function applyEqubSettingsSection(
  before: ReturnType<typeof currentEqubFinancialAmountSettings>,
  input: unknown,
): ReturnType<typeof currentEqubFinancialAmountSettings> {
  const parsed = EqubValidation.EqubSettingsSectionUpdate.safeParse(input);
  if (!parsed.success)
    throw new BadRequestException(parsed.error.issues[0]?.message ?? "Enter valid amounts for this section.");
  const after = { ...before };
  if (parsed.data.section === "penalties") {
    after.penaltyAmounts = parsed.data.penaltyAmounts;
    after.customPenaltyAmounts = parsed.data.customPenaltyAmounts;
  }
  if (parsed.data.section === "fees") {
    after.feeAmounts = parsed.data.feeAmounts;
    after.customFeeAmounts = parsed.data.customFeeAmounts;
  }
  return after;
}

export function deleteEqubCustomAmount(
  before: ReturnType<typeof currentEqubFinancialAmountSettings>,
  group: string,
  customId: string,
): ReturnType<typeof currentEqubFinancialAmountSettings> {
  if (!/^[0-9a-f-]{36}$/i.test(customId))
    throw new BadRequestException("Choose a valid custom amount type.");
  const key = group === "penalty" ? "customPenaltyAmounts" : group === "fee" ? "customFeeAmounts" : null;
  if (!key) throw new BadRequestException("Unknown amount group.");
  const list = before[key];
  if (!list.some(item => item.id === customId))
    throw new BadRequestException("This custom type has already been removed.");
  return { ...before, [key]: list.filter(item => item.id !== customId) };
}
