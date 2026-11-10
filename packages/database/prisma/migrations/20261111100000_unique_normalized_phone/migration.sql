-- One account per human, enforced on the number's meaning rather than on how it
-- happened to be typed. A plain unique index on phone treated 0911000005 and
-- +251911000005 as two different people, so a second account for the same human
-- was still possible through any path that stored the local form.
UPDATE platform.user_account
   SET phone = platform.normalize_phone(phone)
 WHERE phone IS NOT NULL AND phone <> platform.normalize_phone(phone);

DROP INDEX IF EXISTS platform.uq_user_account_phone;

CREATE UNIQUE INDEX uq_user_account_phone
  ON platform.user_account (platform.normalize_phone(phone))
  WHERE phone IS NOT NULL;
