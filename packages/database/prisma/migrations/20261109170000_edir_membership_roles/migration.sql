ALTER TABLE edir.membership
  ADD COLUMN member_role varchar(24) NOT NULL DEFAULT 'MEMBER',
  ADD CONSTRAINT ck_edir_membership_member_role
    CHECK (member_role IN ('SECRETARY', 'COLLECTOR', 'CHAIRPERSON', 'MEMBER'));