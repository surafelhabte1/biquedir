BEGIN;

ALTER TABLE platform.subscription_plan
  ADD COLUMN features jsonb NOT NULL DEFAULT '{}'::jsonb;

UPDATE platform.subscription_plan
SET features = CASE tier_name
  WHEN 'Basic' THEN '{"financeLevel":"BASIC","deathPayoutTracking":true,"assetMaintenanceTracking":false,"interEdirLiabilityInvoices":false,"budgetForecasting":false,"reportLevel":"BASIC","auditLevel":"BASIC","auditRetentionDays":30,"memberImport":"SELF_SERVICE","smsCapability":"BASIC","customSenderId":false}'::jsonb
  WHEN 'Standard' THEN '{"financeLevel":"FULL_TREASURY","deathPayoutTracking":true,"assetMaintenanceTracking":true,"interEdirLiabilityInvoices":false,"budgetForecasting":false,"reportLevel":"GENERAL_ASSEMBLY","auditLevel":"IMMUTABLE_FINANCIAL","auditRetentionDays":365,"memberImport":"ASSISTED","smsCapability":"DUES_AND_MOURNING_ALERTS","customSenderId":false}'::jsonb
  WHEN 'Premium' THEN '{"financeLevel":"MULTI_ACCOUNT","deathPayoutTracking":true,"assetMaintenanceTracking":true,"interEdirLiabilityInvoices":true,"budgetForecasting":true,"reportLevel":"CUSTOM_COMMITTEE","auditLevel":"FORENSIC","auditRetentionDays":null,"memberImport":"ASSISTED","smsCapability":"URGENT_FUNERAL_BROADCASTS","customSenderId":true}'::jsonb
  ELSE '{}'::jsonb
END
WHERE product_code = 'EDIR';

COMMIT;
