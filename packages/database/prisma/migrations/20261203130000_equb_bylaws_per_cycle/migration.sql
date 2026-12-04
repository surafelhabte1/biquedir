BEGIN;

-- EQUB bylaws are now scoped per cycle: platform.bylaw_document.workspace_id holds the
-- equb cycle id for EQUB rows, so each new cycle starts its own version history at 1 (a
-- new cycle is seeded from the predecessor's active bylaw as a fresh version 1). Existing
-- EQUB bylaw documents were keyed by the equb workspace id; re-point each to that
-- workspace's most recent cycle so the current cycle keeps its already-published bylaws.
-- EDIR bylaws are unchanged (EDIR has no cycles, so they stay workspace-scoped).
UPDATE platform.bylaw_document d
SET workspace_id = c.equb_cycle_id
FROM (
  SELECT DISTINCT ON (equb_workspace_id) equb_workspace_id, equb_cycle_id
  FROM equb.cycle
  ORDER BY equb_workspace_id, created_at DESC
) c
WHERE d.product = 'EQUB'
  AND d.workspace_id = c.equb_workspace_id;

COMMIT;
