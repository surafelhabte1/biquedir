-- EDIR members may read published bylaws for their own workspace.
INSERT INTO platform.permission (permission_code, description)
VALUES (
  'EDIR_BYLAW_READ',
  'Read recorded EDIR human governance bylaws and historical versions within an authorized workspace.'
)
ON CONFLICT (permission_code) DO NOTHING;

INSERT INTO platform.role_permission (role_id, permission_id)
SELECT role.role_id, permission.permission_id
FROM platform.role AS role
JOIN platform.permission AS permission
  ON permission.permission_code = 'EDIR_BYLAW_READ'
WHERE role.role_code = 'EDIR_MEMBER'
  AND role.domain_scope = 'EDIR'
  AND role.status = 'ACTIVE'
ON CONFLICT (role_id, permission_id) DO NOTHING;
