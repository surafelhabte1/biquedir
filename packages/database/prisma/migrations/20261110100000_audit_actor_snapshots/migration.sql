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
    SELECT u.name
      INTO actor_name
      FROM platform.user_account AS account
      JOIN auth."user" AS u ON u.id = account.auth_user_id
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
     ORDER BY (assignment.resource_id IS NOT NULL) DESC, assignment.effective_from DESC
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

CREATE TRIGGER trg_audit_enrich_admin_event
BEFORE INSERT ON audit.audit_event
FOR EACH ROW
EXECUTE FUNCTION audit.enrich_admin_audit_event();
