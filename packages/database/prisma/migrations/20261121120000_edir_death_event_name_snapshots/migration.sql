BEGIN;

ALTER TABLE edir.death_event
  ADD COLUMN subject_name_snapshot text,
  ADD COLUMN household_name_snapshot text;

UPDATE edir.death_event AS event
SET subject_name_snapshot = COALESCE(
  (
    SELECT NULLIF(concat_ws(' ',
      NULLIF(btrim(ae.context_json #>> '{Before,Given name}'), ''),
      NULLIF(btrim(ae.context_json #>> '{Before,Father name}'), ''),
      NULLIF(btrim(ae.context_json #>> '{Before,Grandfather name}'), '')
    ), '')
    FROM audit.audit_event AS ae
    JOIN edir.membership AS membership
      ON membership.tenant_id = ae.tenant_id
     AND membership.edir_membership_id = ae.resource_id
    WHERE ae.tenant_id = event.tenant_id
      AND ae.domain = 'EDIR'
      AND ae.resource_type = 'EDIR_MEMBERSHIP'
      AND ae.action = 'EDIR_MEMBER_INFORMATION_UPDATED'
      AND ae.occurred_at > event.reported_at
      AND membership.edir_membership_id = event.subject_membership_id
      AND membership.user_id = event.subject_user_id
    ORDER BY ae.occurred_at ASC, ae.audit_event_id ASC
    LIMIT 1
  ),
  (
    SELECT succession.previous_head_name
    FROM edir.household_head_succession AS succession
    WHERE succession.tenant_id = event.tenant_id
      AND succession.edir_workspace_id = event.edir_workspace_id
      AND succession.previous_head_user_id = event.subject_user_id
    ORDER BY succession.effective_at ASC, succession.recorded_at ASC
    LIMIT 1
  ),
  (
    SELECT concat_ws(' ', NULLIF(btrim(account.given_name), ''), NULLIF(btrim(account.father_name), ''), NULLIF(btrim(account.grandfather_name), ''))
    FROM platform.user_account AS account
    WHERE account.user_id = event.subject_user_id
  ),
  'EDIR member'
),
household_name_snapshot = COALESCE(
  (
    SELECT NULLIF(concat_ws(' ',
      NULLIF(btrim(ae.context_json #>> '{Before,Given name}'), ''),
      NULLIF(btrim(ae.context_json #>> '{Before,Father name}'), ''),
      NULLIF(btrim(ae.context_json #>> '{Before,Grandfather name}'), '')
    ), '')
    FROM audit.audit_event AS ae
    WHERE ae.tenant_id = event.tenant_id
      AND ae.domain = 'EDIR'
      AND ae.resource_type = 'EDIR_MEMBERSHIP'
      AND ae.resource_id = event.subject_membership_id
      AND ae.action = 'EDIR_MEMBER_INFORMATION_UPDATED'
      AND ae.occurred_at > event.reported_at
    ORDER BY ae.occurred_at ASC, ae.audit_event_id ASC
    LIMIT 1
  ),
  (
    SELECT succession.successor_name
    FROM edir.household_head_succession AS succession
    WHERE succession.tenant_id = event.tenant_id
      AND succession.edir_workspace_id = event.edir_workspace_id
      AND succession.edir_membership_id = event.subject_membership_id
      AND succession.effective_at <= event.reported_at
    ORDER BY succession.effective_at DESC, succession.recorded_at DESC
    LIMIT 1
  ),
  (
    SELECT succession.previous_head_name
    FROM edir.household_head_succession AS succession
    WHERE succession.tenant_id = event.tenant_id
      AND succession.edir_workspace_id = event.edir_workspace_id
      AND succession.edir_membership_id = event.subject_membership_id
    ORDER BY succession.effective_at ASC, succession.recorded_at ASC
    LIMIT 1
  ),
  (
    SELECT concat_ws(' ', NULLIF(btrim(account.given_name), ''), NULLIF(btrim(account.father_name), ''), NULLIF(btrim(account.grandfather_name), ''))
    FROM edir.membership AS membership
    JOIN platform.user_account AS account ON account.user_id = membership.user_id
    WHERE membership.tenant_id = event.tenant_id
      AND membership.edir_membership_id = event.subject_membership_id
  ),
  'EDIR member'
);

COMMIT;
