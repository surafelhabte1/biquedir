-- Active EDIR officer memberships should be usable immediately. Two existing
-- secretary grants have future effective_from values despite their active
-- memberships, so workspace discovery correctly hides them. Bring only those
-- active officer grants forward; leave scheduled non-officer access untouched.
UPDATE platform.tenant_access access
   SET effective_from = now()
  FROM edir.membership membership
  JOIN platform.tenant tenant
    ON tenant.tenant_id = membership.tenant_id
   AND tenant.tenant_type = 'EDIR'
   AND tenant.lifecycle_status = 'ACTIVE'
  JOIN platform.user_account account
    ON account.user_id = membership.user_id
   AND account.account_status = 'ACTIVE'
 WHERE access.tenant_id = membership.tenant_id
   AND access.user_id = membership.user_id
   AND access.access_status = 'ACTIVE'
   AND access.effective_from > now()
   AND (access.effective_to IS NULL OR access.effective_to > now())
   AND membership.current_status = 'ACTIVE'
   AND membership.member_role IN ('SECRETARY', 'COLLECTOR', 'CHAIRPERSON');
