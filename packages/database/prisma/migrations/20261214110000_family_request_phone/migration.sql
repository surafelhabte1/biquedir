-- A family member requested through the member portal can carry their phone number
-- (NULL when the member said the family member has no phone).
ALTER TABLE edir.family_relationship_request
  ADD COLUMN related_person_phone text;
