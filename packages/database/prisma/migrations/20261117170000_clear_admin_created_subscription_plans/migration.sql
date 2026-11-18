BEGIN;

DELETE FROM platform.subscription_plan
WHERE product_code IN ('EDIR', 'EQUB')
  AND created_by_user_id IS NOT NULL;

COMMIT;
