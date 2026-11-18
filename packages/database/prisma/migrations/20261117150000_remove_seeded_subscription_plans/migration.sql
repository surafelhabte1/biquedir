BEGIN;

-- Remove the document-provided starter rows. Admin-created plans have a
-- created_by_user_id and remain in the catalog.
DELETE FROM platform.subscription_plan
WHERE product_code IN ('EDIR', 'EQUB')
  AND created_by_user_id IS NULL;

COMMIT;
