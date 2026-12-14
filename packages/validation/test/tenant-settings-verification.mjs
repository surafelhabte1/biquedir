import assert from "node:assert/strict";
import { TenantSettingUpdateSchema } from "../src/platform/tenant-settings.ts";
import { CreateWorkspaceSchema, ProfileSchema, RulesSchema, UpdateWorkspaceProfileSchema } from "../src/equb/index.ts";

for (const key of [
  "membershipRules",
  "penaltyRules",
  "meetingRequirements",
  "benefitRules",
  "roundDefaults",
  "expenseRules",
  "missedContributionRules",
]) {
  assert(TenantSettingUpdateSchema.safeParse({ key, value: "Local rule" }).success);
  assert(!TenantSettingUpdateSchema.safeParse({ key, value: "x".repeat(4001) }).success);
}
assert(TenantSettingUpdateSchema.safeParse({ key: "contributionDefaults", value: "500" }).success);
assert(TenantSettingUpdateSchema.safeParse({ key: "contributionRules", value: "500" }).success);

assert(TenantSettingUpdateSchema.safeParse({ key: "name", value: "Community EDIR" }).success);
assert(!TenantSettingUpdateSchema.safeParse({ key: "name", value: " " }).success);
assert(!TenantSettingUpdateSchema.safeParse({ key: "contributionDefaults", value: "five hundred" }).success);
assert(TenantSettingUpdateSchema.safeParse({ key: "payoutRules", value: "AGREED_ORDER" }).success);
assert(TenantSettingUpdateSchema.safeParse({ key: "payoutRules", value: "RANDOM_DRAW" }).success);
assert(!TenantSettingUpdateSchema.safeParse({ key: "payoutRules", value: "UNSUPPORTED" }).success);
assert(!TenantSettingUpdateSchema.safeParse({ key: "membershipRules", value: "invalid\u0000rule" }).success);
assert(!TenantSettingUpdateSchema.safeParse({ key: "unknownSetting", value: "value" }).success);

const cycleRules = { contributionAmount: "500", currency: "ETB", frequencyCode: "WEEKLY", expectedTurnCount: 12 };
const parsedCycleRules = RulesSchema.safeParse(cycleRules);
assert(parsedCycleRules.success);
assert.equal(parsedCycleRules.data.allowMultiplePositions, true, "New cycles allow multiple positions by default");
assert(!RulesSchema.safeParse({ ...cycleRules, frequencyCode: "CUSTOM" }).success, "Custom frequency requires an interval in days");
assert(RulesSchema.safeParse({ ...cycleRules, frequencyCode: "CUSTOM", frequencyIntervalDays: 14 }).success);
assert(!RulesSchema.safeParse({ ...cycleRules, frequencyIntervalDays: 7 }).success, "Only custom frequency accepts a custom interval");

const bankAccount = { bankName: "Local Bank", accountNumber: "123456", isActive: true };
assert(ProfileSchema.safeParse({ bankAccounts: [{ ...bankAccount, id: "bank-account-1" }] }).success);
assert(UpdateWorkspaceProfileSchema.safeParse({ bankAccounts: [bankAccount] }).success, "New bank accounts may receive IDs when saved");
assert(CreateWorkspaceSchema.safeParse({ name: "Community EQUB", profile: { administrator: { name: "", phone: "0912345678" }, bankAccounts: [bankAccount] } }).success);
assert(!ProfileSchema.safeParse({ bankAccounts: [{ ...bankAccount, id: "bank-account-1", unexpected: true }] }).success, "Bank account profiles remain strict");

console.log("[PASS] Tenant setting keys and values are validated, bounded, and reject unsupported keys.");
