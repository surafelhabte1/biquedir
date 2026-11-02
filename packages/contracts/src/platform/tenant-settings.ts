export const TENANT_SETTING_KEYS = ["name", "description", "contactInformation", "locale", "timezone"] as const;
export type TenantSettingKey = (typeof TENANT_SETTING_KEYS)[number];

export type TenantSettingValue = string;

export interface TenantSetting {
  tenantId: string;
  key: TenantSettingKey;
  value: TenantSettingValue;
  updatedBy: string | null;
  updatedAt: string;
}

export interface TenantSettings {
  tenantId: string;
  settings: TenantSetting[];
}
