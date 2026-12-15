-- Each EQUB cycle gets a permanent number within its EQUB (1, 2, 3, ...), used in short page
-- URLs (/equb/EQ-0001/cycles?cycle=2) instead of the cycle's UUID.
ALTER TABLE equb.cycle ADD COLUMN cycle_no integer NOT NULL DEFAULT 0;

-- Number existing cycles in creation order. Pause the updated_at trigger so this backfill does
-- not change when the cycles were last updated. With row security off, a role that cannot see
-- every row fails here instead of silently numbering only some cycles.
SET LOCAL row_security = off;
ALTER TABLE equb.cycle DISABLE TRIGGER trg_equb_cycle_updated;
UPDATE equb.cycle AS cycle
SET cycle_no = numbered.cycle_no
FROM (
  SELECT equb_cycle_id,
         row_number() OVER (PARTITION BY equb_workspace_id ORDER BY created_at, equb_cycle_id)::integer AS cycle_no
  FROM equb.cycle
) AS numbered
WHERE numbered.equb_cycle_id = cycle.equb_cycle_id;
ALTER TABLE equb.cycle ENABLE TRIGGER trg_equb_cycle_updated;

CREATE UNIQUE INDEX uq_equb_cycle_workspace_cycle_no ON equb.cycle (equb_workspace_id, cycle_no);

-- New cycles take the next number in their EQUB. The lock serializes concurrent inserts for
-- the same EQUB so two cycles never get the same number.
CREATE OR REPLACE FUNCTION equb.assign_cycle_no()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.cycle_no IS NULL OR NEW.cycle_no <= 0 THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('equb.cycle_no:' || NEW.equb_workspace_id::text, 0));
    SELECT COALESCE(MAX(cycle_no), 0) + 1 INTO NEW.cycle_no
    FROM equb.cycle
    WHERE equb_workspace_id = NEW.equb_workspace_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_equb_cycle_assign_no
BEFORE INSERT ON equb.cycle
FOR EACH ROW EXECUTE FUNCTION equb.assign_cycle_no();
