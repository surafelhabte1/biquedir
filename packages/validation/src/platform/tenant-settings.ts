import { z } from "zod";

const cleanText = (max: number) => z.string().trim().min(1).max(max)
  .refine(value => !/[\u0000-\u001f\u007f]/.test(value));

export const TenantSettingKeySchema = z.enum([
  "name", "description",
  "membershipRules", "contributionRules", "penaltyRules", "meetingRequirements", "benefitRules",
  "contributionDefaults", "roundDefaults", "payoutRules", "expenseRules", "missedContributionRules",
]);

export const TenantSettingUpdateSchema = z.strictObject({
  key: TenantSettingKeySchema,
  value: z.unknown(),
}).superRefine((setting, context) => {
  if (setting.key === "name") {
    const result = cleanText(200).safeParse(setting.value);
    if (!result.success) context.addIssue({ code: "custom", path: ["value"], message: "Tenant name must be a non-empty string of at most 200 characters." });
  } else if (setting.key === "description") {
    const result = z.string().trim().max(2000).refine(value => !/[\u0000-\u001f\u007f]/.test(value)).safeParse(setting.value);
    if (!result.success) context.addIssue({ code: "custom", path: ["value"], message: "Tenant profile value is too long or contains unsupported characters." });
  } else if (setting.key === "contributionDefaults" || setting.key === "contributionRules") {
    const result = z.string().regex(/^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/).refine(value => Number(value) > 0).safeParse(setting.value);
    if (!result.success) context.addIssue({ code: "custom", path: ["value"], message: "Contribution amount must be a positive amount with up to two decimal places." });
  } else if (setting.key === "payoutRules") {
    if (setting.value !== "AGREED_ORDER" && setting.value !== "RANDOM_DRAW") context.addIssue({ code: "custom", path: ["value"], message: "Select an available payout order." });
  } else {
    const result = z.string().trim().max(4000).refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)).safeParse(setting.value);
    if (!result.success) context.addIssue({ code: "custom", path: ["value"], message: "Rule text must be at most 4,000 characters and contain no unsupported control characters." });
  }
});
