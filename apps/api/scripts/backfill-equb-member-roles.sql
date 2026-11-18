-- One-time backfill: enrolled EQUB members created before member-role provisioning
-- have a cycle position + tenant access but no role, so they resolve to "No workspace
-- access". This grants each active participant the EQUB_MEMBER role (workspace-scoped),
-- matching what the enroll flow now does automatically. Safe to re-run.
BEGIN;

-- 1. An EQUB_MEMBER role for every EQUB tenant that has participants.
INSERT INTO platform.role (owner_scope, tenant_id, role_code, name, domain_scope, status)
SELECT 'TENANT', t.tenant_id, 'EQUB_MEMBER', 'EQUB Member', 'EQUB', 'ACTIVE'
FROM platform.tenant t
WHERE t.tenant_type = 'EQUB'
  AND EXISTS (SELECT 1 FROM equb.cycle_participation cp WHERE cp.tenant_id = t.tenant_id)
  AND NOT EXISTS (SELECT 1 FROM platform.role r WHERE r.tenant_id = t.tenant_id AND r.role_code = 'EQUB_MEMBER');

-- 2. The member permission set on that role.
INSERT INTO platform.role_permission (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM platform.role r
JOIN platform.permission p ON p.permission_code = ANY(ARRAY[
  'EQUB_WORKSPACE_ACCESS','EQUB_WORKSPACE_READ','EQUB_CYCLE_READ',
  'EQUB_PARTICIPATION_READ','EQUB_SAVING_READ','PERSON_READ'
])
WHERE r.role_code = 'EQUB_MEMBER' AND r.status = 'ACTIVE'
ON CONFLICT DO NOTHING;

-- 3. Assign the role, scoped to the workspace, to active participants who don't have it.
INSERT INTO platform.role_assignment
  (user_id, role_id, tenant_access_id, tenant_id, domain_scope, resource_type, resource_id, assigned_by_user_id)
SELECT DISTINCT cp.user_id, r.role_id, ta.tenant_access_id, cp.tenant_id, 'EQUB', 'EQUB_WORKSPACE', cy.equb_workspace_id, cp.user_id
FROM equb.cycle_participation cp
JOIN equb.cycle cy ON cy.equb_cycle_id = cp.equb_cycle_id AND cy.tenant_id = cp.tenant_id
JOIN platform.role r ON r.tenant_id = cp.tenant_id AND r.role_code = 'EQUB_MEMBER' AND r.status = 'ACTIVE'
JOIN platform.tenant_access ta ON ta.tenant_id = cp.tenant_id AND ta.user_id = cp.user_id AND ta.access_status = 'ACTIVE'
WHERE cp.current_status = 'ACTIVE'
  AND NOT EXISTS (
    SELECT 1 FROM platform.role_assignment ra
    WHERE ra.tenant_id = cp.tenant_id AND ra.user_id = cp.user_id AND ra.role_id = r.role_id
      AND ra.resource_type = 'EQUB_WORKSPACE' AND ra.resource_id = cy.equb_workspace_id
      AND (ra.effective_to IS NULL OR ra.effective_to > now())
  );

COMMIT;

-- Who now has the member role, per tenant:
SELECT t.name AS tenant, count(DISTINCT ra.user_id) AS members_with_access
FROM platform.role_assignment ra
JOIN platform.role r ON r.role_id = ra.role_id AND r.role_code = 'EQUB_MEMBER'
JOIN platform.tenant t ON t.tenant_id = ra.tenant_id
GROUP BY t.name ORDER BY t.name;
