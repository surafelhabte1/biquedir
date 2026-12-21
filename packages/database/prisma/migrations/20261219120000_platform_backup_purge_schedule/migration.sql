ALTER TABLE app.platform_backup_settings
  ADD COLUMN purge_hour_utc integer NOT NULL DEFAULT 3
    CHECK (purge_hour_utc BETWEEN 0 AND 23),
  ADD COLUMN last_purge_at timestamptz(6);
