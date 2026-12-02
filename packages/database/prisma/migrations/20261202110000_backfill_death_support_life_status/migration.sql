BEGIN;

WITH confirmed_deaths AS (
  SELECT DISTINCT
    benefit_case.tenant_id,
    benefit_case.edir_workspace_id,
    benefit_case.edir_membership_id,
    benefit_case.eligible_relationship_id,
    death_event.subject_user_id
  FROM edir.benefit_case AS benefit_case
  JOIN edir.death_event AS death_event
    ON death_event.tenant_id = benefit_case.tenant_id
   AND death_event.edir_workspace_id = benefit_case.edir_workspace_id
   AND death_event.death_event_id = benefit_case.death_event_id
  WHERE benefit_case.benefit_type = 'DEATH_SUPPORT'
    AND (
      EXISTS (
        SELECT 1
        FROM edir.benefit_approval AS approval
        WHERE approval.tenant_id = benefit_case.tenant_id
          AND approval.benefit_case_id = benefit_case.benefit_case_id
          AND approval.decision = 'APPROVED'
      )
      OR EXISTS (
        SELECT 1
        FROM edir.benefit_fulfillment AS fulfillment
        WHERE fulfillment.tenant_id = benefit_case.tenant_id
          AND fulfillment.benefit_case_id = benefit_case.benefit_case_id
          AND fulfillment.status = 'COMPLETED'
      )
    )
)
UPDATE edir.relationship AS relationship
SET life_status = 'DECEASED'
FROM confirmed_deaths
WHERE confirmed_deaths.tenant_id = relationship.tenant_id
  AND confirmed_deaths.edir_workspace_id = relationship.edir_workspace_id
  AND confirmed_deaths.edir_membership_id = relationship.edir_membership_id
  AND confirmed_deaths.eligible_relationship_id = relationship.edir_relationship_id
  AND confirmed_deaths.eligible_relationship_id IS NOT NULL
  AND relationship.life_status <> 'DECEASED';

WITH confirmed_deaths AS (
  SELECT DISTINCT
    benefit_case.tenant_id,
    benefit_case.edir_workspace_id,
    benefit_case.edir_membership_id,
    death_event.subject_user_id
  FROM edir.benefit_case AS benefit_case
  JOIN edir.death_event AS death_event
    ON death_event.tenant_id = benefit_case.tenant_id
   AND death_event.edir_workspace_id = benefit_case.edir_workspace_id
   AND death_event.death_event_id = benefit_case.death_event_id
  WHERE benefit_case.benefit_type = 'DEATH_SUPPORT'
    AND benefit_case.eligible_relationship_id IS NULL
    AND (
      EXISTS (
        SELECT 1
        FROM edir.benefit_approval AS approval
        WHERE approval.tenant_id = benefit_case.tenant_id
          AND approval.benefit_case_id = benefit_case.benefit_case_id
          AND approval.decision = 'APPROVED'
      )
      OR EXISTS (
        SELECT 1
        FROM edir.benefit_fulfillment AS fulfillment
        WHERE fulfillment.tenant_id = benefit_case.tenant_id
          AND fulfillment.benefit_case_id = benefit_case.benefit_case_id
          AND fulfillment.status = 'COMPLETED'
      )
    )
)
UPDATE edir.membership AS membership
SET head_life_status = 'DECEASED'
FROM confirmed_deaths
WHERE confirmed_deaths.tenant_id = membership.tenant_id
  AND confirmed_deaths.edir_workspace_id = membership.edir_workspace_id
  AND confirmed_deaths.edir_membership_id = membership.edir_membership_id
  AND confirmed_deaths.subject_user_id = COALESCE(membership.current_head_user_id, membership.user_id)
  AND membership.head_life_status <> 'DECEASED';

COMMIT;
