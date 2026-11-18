BEGIN;

-- Restore the built-in pricing templates if the preceding cleanup migration
-- was already applied; admin-created plans are stored separately by actor ID.
INSERT INTO platform.subscription_plan
  (product_code, tier_name, name, description, billing_interval, price_etb, min_member_count, member_limit,
   min_tenure_years, max_tenure_years, included_sms, extra_sms_price_etb, status)
VALUES
  ('EDIR','Basic','EDIR Basic Monthly','Monthly dues, fines, basic death payout tracking; monthly collection summary and unpaid-member list; 30-day login and payment audit history; self-service Excel member import.','MONTHLY',600,NULL,100,0,3,150,0.75,'ACTIVE'),
  ('EDIR','Basic','EDIR Basic Yearly','Annual billing (10 monthly payments; two months free). Includes 150 SMS per month and self-service Excel member import.','YEARLY',6000,NULL,100,0,3,150,0.75,'ACTIVE'),
  ('EDIR','Standard','EDIR Standard Monthly','Full treasury ledger, asset maintenance costs, multi-category expense vouchers; general-assembly statements, fine reports and bereavement breakdowns; one-year immutable financial and status audit history; assisted member and dependent import.','MONTHLY',1500,101,350,4,15,600,NULL,'ACTIVE'),
  ('EDIR','Standard','EDIR Standard Yearly','Annual billing (10 monthly payments; two months free). Includes 600 SMS per month and assisted member and dependent import.','YEARLY',15000,101,350,4,15,600,NULL,'ACTIVE'),
  ('EDIR','Premium','EDIR Premium Monthly','Multi-account treasury, inter-EDIR liability invoices and budget forecasting; custom committee reports and annual comparative audits; unlimited forensic audit history; custom sender ID and urgent funeral broadcasts; assisted member and dependent import.','MONTHLY',3200,351,NULL,15,NULL,2000,NULL,'ACTIVE'),
  ('EDIR','Premium','EDIR Premium Yearly','Annual billing (10 monthly payments; two months free). Includes 2,000 SMS per month, custom sender ID and urgent funeral broadcasts.','YEARLY',32000,351,NULL,15,NULL,2000,NULL,'ACTIVE')
ON CONFLICT (product_code, name) DO NOTHING;

INSERT INTO platform.subscription_plan
  (product_code, tier_name, name, description, billing_interval, price_etb, min_member_count, participant_limit,
   min_pool_etb, max_pool_etb, cycle_frequency, status)
VALUES
  ('EQUB','Basic','EQUB Basic Under 100k — Monthly/Bi-weekly','Basic tier supports monthly or bi-weekly cycles, manual winner logging and a basic contribution checklist.','PER_CYCLE',500,1,15,0,99999.99,'MONTHLY_BIWEEKLY','ACTIVE'),
  ('EQUB','Basic','EQUB Basic Under 100k — Daily/Weekly','Basic tier supports monthly or bi-weekly cycles, manual winner logging and a basic contribution checklist. High-frequency cycle price.','PER_CYCLE',650,1,15,0,99999.99,'DAILY_WEEKLY','ACTIVE'),
  ('EQUB','Basic / Standard','EQUB 100k–500k — Monthly/Bi-weekly','Recommended Basic or Standard tier for this pool size.','PER_CYCLE',1000,1,30,100000,500000,'MONTHLY_BIWEEKLY','ACTIVE'),
  ('EQUB','Basic / Standard','EQUB 100k–500k — Daily/Weekly','Recommended Basic or Standard tier for this pool size. High-frequency cycle price.','PER_CYCLE',1400,1,30,100000,500000,'DAILY_WEEKLY','ACTIVE'),
  ('EQUB','Standard','EQUB 500k–1m — Monthly/Bi-weekly','Standard tier supports weekly, bi-weekly or monthly cycles; live digital lottery, receipt verification and penalty tracking.','PER_CYCLE',3000,1,50,500001,1000000,'MONTHLY_BIWEEKLY','ACTIVE'),
  ('EQUB','Standard','EQUB 500k–1m — Daily/Weekly','Standard tier supports weekly, bi-weekly or monthly cycles; live digital lottery, receipt verification and penalty tracking. High-frequency cycle price.','PER_CYCLE',3400,1,50,500001,1000000,'DAILY_WEEKLY','ACTIVE'),
  ('EQUB','Premium','EQUB 1m–10m — Monthly/Bi-weekly','Premium tier supports daily, weekly, bi-weekly, monthly and custom cycles; auction/bidding, guarantors, full audit, automated SMS and split shares.','PER_CYCLE',5000,1,100,1000001,10000000,'MONTHLY_BIWEEKLY','ACTIVE'),
  ('EQUB','Premium','EQUB 1m–10m — Daily/Weekly','Premium tier supports daily, weekly, bi-weekly, monthly and custom cycles; auction/bidding, guarantors, full audit, automated SMS and split shares. High-frequency cycle price.','PER_CYCLE',6000,1,100,1000001,10000000,'DAILY_WEEKLY','ACTIVE'),
  ('EQUB','Premium Enterprise','EQUB Over 10m — Monthly/Bi-weekly','Premium enterprise tier; unlimited participants with premium operational features.','PER_CYCLE',10000,1,NULL,10000000.01,NULL,'MONTHLY_BIWEEKLY','ACTIVE'),
  ('EQUB','Premium Enterprise','EQUB Over 10m — Daily/Weekly','Premium enterprise tier; unlimited participants with premium operational features. High-frequency cycle price.','PER_CYCLE',15000,1,NULL,10000000.01,NULL,'DAILY_WEEKLY','ACTIVE')
ON CONFLICT (product_code, name) DO NOTHING;

COMMIT;
