BEGIN;

-- Net income distribution is now booked as a MEMBER_DISTRIBUTION expense in
-- equb.cycle_expense, so the dedicated distribution table is no longer used.
DROP TABLE IF EXISTS equb.cycle_distribution;

COMMIT;
