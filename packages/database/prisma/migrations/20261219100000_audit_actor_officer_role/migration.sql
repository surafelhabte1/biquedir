-- An office held at the time wins over the plain member role when audit entries record
-- the performer's role (a successor appointed collector also holds an EDIR_MEMBER role).
CREATE OR REPLACE FUNCTION audit.enrich_admin_audit_event()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  actor_name text;
  actor_role text;
  workspace_id text;
BEGIN
  IF NEW.actor_user_id IS NOT NULL THEN
    -- The person's profile name; the sign-in name only when the profile has none
    -- (it can be a placeholder such as "Member" or a phone number).
    SELECT CASE
             WHEN profile.full_name ~ '[[:alpha:]]' AND profile.full_name !~ '^[+0-9]'
               AND lower(profile.full_name) NOT IN ('member', 'administrator') THEN profile.full_name
             WHEN btrim(coalesce(u.name, '')) <> '' AND lower(btrim(u.name)) NOT IN ('member', 'administrator') THEN btrim(u.name)
           END
      INTO actor_name
      FROM platform.user_account AS account
      LEFT JOIN auth."user" AS u ON u.id = account.auth_user_id
      CROSS JOIN LATERAL (
        SELECT btrim(concat_ws(' ', NULLIF(btrim(account.given_name), ''), NULLIF(btrim(account.father_name), ''), NULLIF(btrim(account.grandfather_name), ''))) AS full_name
      ) AS profile
     WHERE account.user_id = NEW.actor_user_id;

    workspace_id := CASE NEW.domain
      WHEN 'EDIR' THEN NULLIF(current_setting('app.edir_workspace_id', true), '')
      WHEN 'EQUB' THEN NULLIF(current_setting('app.equb_workspace_id', true), '')
      ELSE NULL
    END;
    workspace_id := COALESCE(
      workspace_id,
      CASE
        WHEN NEW.resource_type = 'EDIR_WORKSPACE' AND NEW.domain = 'EDIR' THEN NEW.resource_id::text
        WHEN NEW.resource_type = 'EQUB_WORKSPACE' AND NEW.domain = 'EQUB' THEN NEW.resource_id::text
        ELSE NEW.context_json ->> 'workspaceId'
      END
    );

    SELECT role.name
      INTO actor_role
      FROM platform.role_assignment AS assignment
      JOIN platform.role AS role ON role.role_id = assignment.role_id
     WHERE assignment.user_id = NEW.actor_user_id
       AND (
         assignment.tenant_id IS NOT DISTINCT FROM NEW.tenant_id
         OR (assignment.tenant_id IS NULL AND role.owner_scope = 'PLATFORM')
       )
       AND assignment.effective_from <= COALESCE(NEW.occurred_at, now())
       AND (assignment.effective_to IS NULL OR assignment.effective_to > COALESCE(NEW.occurred_at, now()))
       AND (assignment.domain_scope IS NULL OR assignment.domain_scope = NEW.domain)
       AND (
         assignment.resource_id IS NULL
         OR (workspace_id IS NOT NULL AND assignment.resource_id::text = workspace_id)
       )
     ORDER BY (role.role_code NOT LIKE '%\_MEMBER') DESC, (assignment.resource_id IS NOT NULL) DESC, assignment.effective_from DESC
     LIMIT 1;
  END IF;

  NEW.context_json := COALESCE(NEW.context_json, '{}'::jsonb)
    || jsonb_strip_nulls(jsonb_build_object(
      'performedByName', actor_name,
      'performedByRole', actor_role,
      'workspaceId', workspace_id
    ));
  RETURN NEW;
END;
$$;
