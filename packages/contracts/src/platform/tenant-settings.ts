export const TENANT_PROFILE_SETTING_KEYS = [
  "name",
  "description",
] as const;

export const EDIR_TENANT_SETTING_KEYS = [
  "membershipRules",
  "contributionRules",
  "penaltyRules",
  "meetingRequirements",
  "benefitRules",
] as const;

export const EQUB_TENANT_SETTING_KEYS = [
  "contributionDefaults",
  "roundDefaults",
  "payoutRules",
  "expenseRules",
  "missedContributionRules",
] as const;

export const TENANT_SETTING_KEYS = [
  ...TENANT_PROFILE_SETTING_KEYS,
  ...EDIR_TENANT_SETTING_KEYS,
  ...EQUB_TENANT_SETTING_KEYS,
] as const;

export type TenantSettingKey = (typeof TENANT_SETTING_KEYS)[number];
export type TenantProductCode = "EDIR" | "EQUB";
export type TenantSettingValue = string | number | boolean;

export interface TenantSetting {
  tenantId: string;
  key: TenantSettingKey;
  value: TenantSettingValue;
  updatedBy: string | null;
  updatedAt: string;
}

export interface TenantSettings {
  tenantId: string;
  product: TenantProductCode;
  settings: TenantSetting[];
}
