import assert from "node:assert/strict";
import { TenantSettingUpdateSchema } from "../src/platform/tenant-settings.ts";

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

console.log("[PASS] Tenant setting keys and values are validated, bounded, and reject unsupported keys.");
