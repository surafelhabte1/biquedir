BEGIN;

WITH current_successions AS (
  SELECT DISTINCT ON (
    membership.tenant_id,
    membership.edir_workspace_id,
    membership.edir_membership_id
  )
    membership.tenant_id,
    membership.edir_workspace_id,
    membership.edir_membership_id,
    membership.current_head_user_id,
    membership.head_life_status,
    succession.effective_at
  FROM edir.membership AS membership
  JOIN edir.household_head_succession AS succession
    ON succession.tenant_id = membership.tenant_id
   AND succession.edir_workspace_id = membership.edir_workspace_id
   AND succession.edir_membership_id = membership.edir_membership_id
   AND succession.successor_user_id = membership.current_head_user_id
  WHERE membership.current_head_user_id IS NOT NULL
  ORDER BY
    membership.tenant_id,
    membership.edir_workspace_id,
    membership.edir_membership_id,
    succession.recorded_at DESC,
    succession.succession_id DESC
),
successor_relationships AS (
  SELECT
    relationship.edir_relationship_id,
    succession.head_life_status,
    ROW_NUMBER() OVER (
      PARTITION BY relationship.tenant_id, relationship.edir_membership_id
      ORDER BY
        relationship.effective_from DESC,
        relationship.created_at DESC,
        relationship.edir_relationship_id DESC
    ) AS row_number
  FROM current_successions AS succession
  JOIN edir.relationship AS relationship
    ON relationship.tenant_id = succession.tenant_id
   AND relationship.edir_workspace_id = succession.edir_workspace_id
   AND relationship.edir_membership_id = succession.edir_membership_id
   AND relationship.related_user_id = succession.current_head_user_id
  WHERE relationship.status = 'ENDED'
    AND relationship.effective_to =
      (succession.effective_at AT TIME ZONE 'UTC')::date
)
UPDATE edir.relationship AS relationship
SET
  status = 'ACTIVE',
  effective_to = NULL,
  life_status = successor_relationships.head_life_status
FROM successor_relationships
WHERE successor_relationships.row_number = 1
  AND successor_relationships.edir_relationship_id =
    relationship.edir_relationship_id;

COMMIT;
