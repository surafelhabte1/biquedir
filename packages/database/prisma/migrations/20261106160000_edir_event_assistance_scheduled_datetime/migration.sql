ALTER TABLE edir.event_assistance_assignment
  ALTER COLUMN scheduled_date TYPE timestamptz(6)
  USING scheduled_date::timestamp AT TIME ZONE 'UTC';
