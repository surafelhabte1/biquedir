-- A round is contribution_schedule_item.due_session_no. equb.session was a second,
-- parallel notion of the same thing: never written, never read, and a trap, since
-- anything keyed to it could not line up with the rounds the product actually uses.
-- The two tables hanging off it went unused for the same reason.
--
-- Attendance and the additional hospitality contribution are still wanted. They are
-- dropped here rather than left mis-keyed, so that when they are built they are keyed
-- to the round like everything else.
DROP TABLE IF EXISTS equb.attendance;
DROP TABLE IF EXISTS equb.hospitality_contribution;

-- Session references are not used by the application; round identity already
-- lives on selection_result.equb_cycle_id. Collection references retain their
-- EDIR meeting association, while EQUB references are date/type based.
ALTER TABLE finance.collection_reference
  DROP CONSTRAINT IF EXISTS collection_reference_equb_session_id_fkey,
  DROP CONSTRAINT IF EXISTS collection_reference_check,
  DROP CONSTRAINT IF EXISTS collection_reference_check1,
  DROP COLUMN IF EXISTS equb_session_id,
  ADD CONSTRAINT ck_collection_reference_domain_context CHECK (
    (domain = 'EDIR' AND edir_meeting_id IS NOT NULL)
    OR (domain = 'EQUB' AND edir_meeting_id IS NULL)
  );

ALTER TABLE equb.selection_result
  DROP CONSTRAINT IF EXISTS selection_result_equb_session_id_fkey,
  DROP COLUMN IF EXISTS equb_session_id;

DROP TABLE IF EXISTS equb.session;
