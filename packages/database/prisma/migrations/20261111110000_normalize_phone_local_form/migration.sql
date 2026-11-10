-- The normalizer missed the bare local form. 911000005 has no leading zero and
-- no country code, so it fell through to '+911000005' and compared unequal to
-- +251911000005 - letting a second account for the same human be created.
CREATE OR REPLACE FUNCTION platform.normalize_phone(raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  WITH d AS (SELECT regexp_replace(COALESCE(raw, ''), '\D', '', 'g') AS digits)
  SELECT CASE
    WHEN digits = '' THEN NULL
    -- already carries the country code
    WHEN digits LIKE '251%' THEN '+' || digits
    -- national form: a single leading zero stands in for the country code
    WHEN left(digits, 1) = '0' THEN '+251' || substr(digits, 2)
    -- bare local subscriber number, as typed into a phone
    WHEN length(digits) = 9 AND left(digits, 1) IN ('9', '7') THEN '+251' || digits
    ELSE '+' || digits
  END
  FROM d
$$;

-- Re-normalize anything stored under the old reading, then rebuild the index so
-- it is computed from the corrected function.
UPDATE platform.user_account
   SET phone = platform.normalize_phone(phone)
 WHERE phone IS NOT NULL AND phone <> platform.normalize_phone(phone);

DROP INDEX IF EXISTS platform.uq_user_account_phone;
CREATE UNIQUE INDEX uq_user_account_phone
  ON platform.user_account (platform.normalize_phone(phone))
  WHERE phone IS NOT NULL;
