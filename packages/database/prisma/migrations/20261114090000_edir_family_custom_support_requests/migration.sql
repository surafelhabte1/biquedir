BEGIN;

ALTER TABLE edir.family_relationship_request
  DROP CONSTRAINT family_relationship_request_relationship_type_check,
  ADD CONSTRAINT family_relationship_request_relationship_type_check
    CHECK (
      relationship_type IN ('SPOUSE', 'CHILD', 'FATHER', 'MOTHER')
      OR relationship_type ~ '^CUSTOM_SUPPORT:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
    );

COMMIT;
