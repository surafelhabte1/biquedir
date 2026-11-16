-- Add EQUB_SAVING_READ and PERSON_READ to the EQUB_MEMBER role
-- so members can view the same savings/collections page as officers (read-only)
-- and see member names in round listings.

INSERT INTO platform.role_permission (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM platform.role r, platform.permission p
WHERE r.role_code = 'EQUB_MEMBER'
  AND p.permission_code IN ('EQUB_SAVING_READ', 'PERSON_READ')
  AND NOT EXISTS (
    SELECT 1 FROM platform.role_permission rp
    WHERE rp.role_id = r.role_id AND rp.permission_id = p.permission_id
  );
