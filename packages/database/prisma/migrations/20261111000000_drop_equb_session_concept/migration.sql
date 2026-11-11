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
DROP TABLE IF EXISTS equb.session;
