import { ConflictException, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const CONTROL_TABLES = [
  "app.platform_backup_history",
  "app.platform_restore_history",
  "app.platform_backup_settings",
  "auth.session",
  "auth.verification",
  "audit.audit_event",
  "audit.trust_event",
];
const POSTGRES_CONTAINER = "biquedir-postgres";
export const PGBACKREST_STANZA = "biquedir";
const POSTGRES_USER = "postgres";
const RESTORE_STAGING_ROOT = "/var/lib/postgresql/biquedir-staging";
const RESTORE_STAGING_PORT = 55432;
const COMMAND_TIMEOUT_MS = 3_600_000;

function databaseNameFromRuntimeUrl() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return "biquedir";
  try { return decodeURIComponent(new URL(connectionString).pathname.slice(1)) || "biquedir"; }
  catch { return "biquedir"; }
}

export type PgBackup = {
  label: string;
  type: "FULL" | "DIFFERENTIAL" | "INCREMENTAL";
  sizeBytes: number | null;
  clusterSizeBytes: number | null;
  startedAt: string | null;
  completedAt: string | null;
};

export type RecoveryWindow = { earliest: string | null; latest: string | null; backupCount: number; latestWal: { name: string | null; time: string | null } };
export type RecoveryPlan = { reachable: boolean; reason: string | null; baseBackup: string | null; baseTime: string | null; targetTime: string };
export type TableCount = { table: string; rows: number };
type RawBackup = { label?: string; type?: string; info?: { size?: number; repository?: { size?: number; delta?: number } }; timestamp?: { start?: number; stop?: number } };
type RawStanza = { name?: string; backup?: RawBackup[]; archive?: Array<{ max?: string; timestamp?: number }> };

@Injectable()
export class PgBackRestAdapter {
  private readonly logger = new Logger(PgBackRestAdapter.name);
  private readonly container = POSTGRES_CONTAINER;
  private readonly stanza = PGBACKREST_STANZA;
  private readonly database = databaseNameFromRuntimeUrl();
  private readonly dbUser = POSTGRES_USER;
  private readonly stagingRoot = RESTORE_STAGING_ROOT;
  private readonly stagingPort = RESTORE_STAGING_PORT;
  private readonly timeout = COMMAND_TIMEOUT_MS;
  private running = false;
  private repositoryInitialized = false;

  async availability() {
    // These checks are independent; run them together to avoid serial WSL/Docker startup delays.
    const [versionResult, infoResult] = await Promise.allSettled([
      // `version` is a client command and does not accept a stanza option.
      this.inContainer("pgbackrest", ["version"], 30_000),
      this.info(),
    ]);
    if (versionResult.status === "rejected") {
      const error = versionResult.reason;
      this.logger.warn(`pgBackRest is unavailable: ${this.errorText(error)}`);
      return { available: false, initialized: false, stanza: this.stanza, version: null, backups: [], latestWal: null, recoveryWindow: null };
    }
    const version = versionResult.value.trim();
    if (infoResult.status === "rejected") {
      this.logger.warn(`pgBackRest repository check failed: ${this.errorText(infoResult.reason)}`);
      return { available: true, initialized: false, stanza: this.stanza, version, backups: [], latestWal: null, recoveryWindow: null };
    }
    try {
      const info = infoResult.value;
      const stanza = info.find((item) => item.name === this.stanza);
      if (!stanza) return { available: true, initialized: false, stanza: this.stanza, version, backups: [], latestWal: null, recoveryWindow: null };
      const backups = (Array.isArray(stanza.backup) ? stanza.backup : []).map((backup) => {
        const type = String(backup.type ?? "full").toUpperCase();
        const repo = backup.info?.repository;
        const timestamp = backup.timestamp;
        return {
          label: String(backup.label ?? ""),
          type: type === "DIFF" ? "DIFFERENTIAL" : type === "INCR" ? "INCREMENTAL" : "FULL",
          sizeBytes: this.number(repo?.size ?? repo?.delta),
          clusterSizeBytes: this.number(backup.info?.size),
          startedAt: this.iso(timestamp?.start),
          completedAt: this.iso(timestamp?.stop),
        } satisfies PgBackup;
      }).sort((a, b) => (b.startedAt ?? "").localeCompare(a.startedAt ?? ""));
      const wal = { ...this.latestArchivedWal(info), time: await this.latestArchivedWalTime() };
      const fullBackups = backups.filter((backup) => backup.type === "FULL" && backup.completedAt);
      const recoveryWindow: RecoveryWindow = {
        earliest: fullBackups.at(-1)?.completedAt ?? null,
        latest: backups[0]?.completedAt ?? null,
        backupCount: backups.length,
        latestWal: wal,
      };
      return { available: true, initialized: true, stanza: this.stanza, version, backups, latestWal: wal, recoveryWindow };
    } catch (error) {
      this.logger.warn(`pgBackRest repository check failed: ${this.errorText(error)}`);
      return { available: true, initialized: false, stanza: this.stanza, version, backups: [], latestWal: null, recoveryWindow: null };
    }
  }

  async createBackup(type: "FULL" | "DIFFERENTIAL" | "INCREMENTAL") {
    if (this.running) throw new ConflictException("A backup operation is already running.");
    this.running = true;
    try {
      await this.ensureStanza();
      const known = await this.listBackups();
      const selected = type !== "FULL" && !known.some((backup) => backup.type === "FULL") ? "FULL" : type;
      const pgType = selected === "DIFFERENTIAL" ? "diff" : selected === "INCREMENTAL" ? "incr" : "full";
      const output = await this.runPgBackRest(["--log-level-console=info", "--type", pgType, "backup"]);
      const label = output.match(/new backup label\s*=\s*(\S+)/i)?.[1];
      const backups = await this.listBackups();
      const backup = (label && backups.find((item) => item.label === label))
        ?? backups.filter((item) => item.type === selected).at(-1)
        ?? backups.at(-1);
      if (!backup) throw new ServiceUnavailableException("pgBackRest completed without reporting the new backup set.");
      return { ...backup, output: output.slice(-4000) };
    } finally {
      this.running = false;
    }
  }

  async listBackups(): Promise<PgBackup[]> {
    const info = await this.info();
    const stanza = info.find((item) => item.name === this.stanza);
    if (!stanza) throw new ServiceUnavailableException(`pgBackRest stanza '${this.stanza}' is missing.`);
    return (Array.isArray(stanza.backup) ? stanza.backup : []).map((backup) => {
      const rawType = String(backup.type ?? "full").toUpperCase();
      const type: PgBackup["type"] =
        rawType === "DIFF" ? "DIFFERENTIAL" : rawType === "INCR" ? "INCREMENTAL" : "FULL";
      const repo = backup.info?.repository;
      return {
        label: String(backup.label ?? ""),
        type,
        sizeBytes: this.number(repo?.size ?? repo?.delta),
        clusterSizeBytes: this.number(backup.info?.size),
        startedAt: this.iso(backup.timestamp?.start),
        completedAt: this.iso(backup.timestamp?.stop),
      };
    }).sort((a, b) => (a.startedAt ?? "").localeCompare(b.startedAt ?? ""));
  }

  private async ensureStanza() {
    if (this.repositoryInitialized) return;
    await this.runPgBackRest(["stanza-create"], this.timeout);
    await this.runPgBackRest(["check"], this.timeout);
    this.repositoryInitialized = true;
  }

  async initializeRepository() {
    this.repositoryInitialized = false;
    await this.ensureStanza();
  }

  async recoveryWindow(): Promise<RecoveryWindow> {
    const backups = await this.listBackups();
    const info = await this.info();
    const fulls = backups.filter((backup) => backup.type === "FULL");
    const latestWal = { ...this.latestArchivedWal(info), time: await this.latestArchivedWalTime() };
    return {
      earliest: fulls[0]?.completedAt ?? null,
      latest: backups.at(-1)?.completedAt ?? null,
      backupCount: backups.length,
      latestWal,
    };
  }

  async expire(retentionDays: number) {
    if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) throw new Error("Backup retention must be between 1 and 3650 days.");
    await this.ensureStanza();
    await this.runPgBackRest([`--repo1-retention-full=${retentionDays}`, "--repo1-retention-full-type=time", "expire"], this.timeout);
  }

  async cleanupStaleBackupRuns() {
    const inspect = `SELECT
      (SELECT count(*) FROM app.platform_backup_history WHERE status='IN_PROGRESS' AND started_at < now() - interval '2 hours'),
      COALESCE((SELECT retention_days FROM app.platform_backup_settings WHERE singleton_key='GLOBAL'), 30)`;
    const output = await this.inContainer("psql", ["-U", this.dbUser, "-d", this.database, "-t", "-A", "-F", "\t", "-c", inspect], 30_000, false);
    const [staleCountText, retentionDaysText] = output.trim().split(/\s+/);
    const staleCount = Number(staleCountText);
    if (!Number.isFinite(staleCount) || staleCount < 1) return 0;
    const retentionDays = Number(retentionDaysText);
    if (Number.isInteger(retentionDays) && retentionDays >= 1 && retentionDays <= 3650) {
      await this.expire(retentionDays);
    }
    await this.inContainer("psql", ["-U", this.dbUser, "-d", this.database, "-v", "ON_ERROR_STOP=1", "-c", "DELETE FROM app.platform_backup_history WHERE status='IN_PROGRESS' AND started_at < now() - interval '2 hours'"], 30_000, false);
    this.logger.warn(`Removed ${staleCount} backup attempt(s) abandoned for more than two hours.`);
    return staleCount;
  }

  async cleanupFailedBackupArtifacts() {
    const output = await this.inContainer("psql", ["-U", this.dbUser, "-d", this.database, "-t", "-A", "-c", "SELECT COALESCE((SELECT retention_days FROM app.platform_backup_settings WHERE singleton_key='GLOBAL'), 30)"], 30_000, false);
    const retentionDays = Number(output.trim());
    if (Number.isInteger(retentionDays) && retentionDays >= 1 && retentionDays <= 3650) await this.expire(retentionDays);
  }

  async removeUntrackedBackupSet(label: string) {
    if (!/^[0-9]{8}-[0-9]{6}[A-F0-9]{16}$/i.test(label)) throw new Error("Backup label is invalid.");
    await this.runPgBackRest(["--set", label, "expire"], this.timeout);
  }

  async recoveryPlan(target: Date): Promise<RecoveryPlan> {
    if (!Number.isFinite(target.getTime()) || target.getTime() > Date.now()) throw new ConflictException("Choose a valid recovery time in the past.");
    await this.ensureWalArchivedThrough(target);
    const [backups, window] = await Promise.all([this.listBackups(), this.recoveryWindow()]);
    const base = backups.filter((backup) => backup.type === "FULL" && backup.completedAt && Date.parse(backup.completedAt) <= target.getTime()).at(-1);
    const earliest = window.earliest ? Date.parse(window.earliest) : NaN;
    const latestWalTime = window.latestWal.time ? Date.parse(window.latestWal.time) : null;
    const backupLatest = window.latest ? Date.parse(window.latest) : NaN;
    const latest = latestWalTime !== null && Number.isFinite(backupLatest) ? Math.max(latestWalTime, backupLatest) : latestWalTime ?? backupLatest;
    const reachable = Boolean(base && target.getTime() >= earliest && Number.isFinite(latest) && target.getTime() <= latest);
    return {
      reachable,
      reason: !window.backupCount ? "No pgBackRest backup is available." : !base ? "No retained full backup exists before this time." : target.getTime() < earliest ? "The target is older than the retained recovery window." : !Number.isFinite(latest) || target.getTime() > latest ? "Archived WAL does not cover the selected time." : null,
      baseBackup: base?.label ?? null,
      baseTime: base?.completedAt ?? null,
      targetTime: target.toISOString(),
    };
  }

  async stageRestore(target: Date, restoreId: string, signal?: AbortSignal) {
    const stagePath = `${this.stagingRoot}/${restoreId}`;
    const socketDir = `/tmp/biquedir-restore-${restoreId}`;
    const logPath = `/tmp/biquedir-restore-${restoreId}.log`;
    try {
      signal?.throwIfAborted();
      await this.inContainer("rm", ["-rf", stagePath, socketDir], 60_000, true, signal);
      await this.inContainer("mkdir", ["-p", stagePath, socketDir], 30_000, true, signal);
      await this.runPgBackRest([
        "--process-max=4", "--type=time", "--target", this.pgBackRestTarget(target), "--target-action=promote",
        `--pg1-path=${stagePath}`, "restore",
      ], this.timeout, signal);
      const serverOptions = `-p ${this.stagingPort} -c archive_mode=off -c archive_command=/bin/true -c unix_socket_directories=${socketDir} -c shared_buffers=64MB -c listen_addresses=''`;
      try {
        await this.inContainer("pg_ctl", ["-D", stagePath, "-l", logPath, "-w", "-t", "180", "-o", serverOptions, "start"], 210_000, true, signal);
      } catch (error) {
        const log = await this.inContainer("tail", ["-n", "60", logPath], 15_000, false).catch(() => "");
        throw new ServiceUnavailableException(log.trim() || this.errorText(error));
      }
      signal?.throwIfAborted();
      await this.waitUntilPromoted(stagePath, socketDir, logPath, signal);
      const tables = await this.readTables(this.stagingPort, socketDir, signal);
      const currentTables = await this.readTables(undefined, "/tmp", signal);
      const compareTables = [...new Set([...tables, ...currentTables])];
      const [counts, currentCounts] = await Promise.all([
        this.tableCounts(this.stagingPort, compareTables.filter((table) => tables.includes(table)), socketDir, signal),
        this.tableCounts(undefined, compareTables.filter((table) => currentTables.includes(table)), "/tmp", signal),
      ]);
      signal?.throwIfAborted();
      const currentByTable = new Map(currentCounts.map((item) => [item.table, item.rows]));
      const restoredByTable = new Map(counts.map((item) => [item.table, item.rows]));
      const differences = compareTables.map((table) => ({ table, currentRows: currentByTable.get(table) ?? 0, restoredRows: restoredByTable.get(table) ?? 0, difference: (restoredByTable.get(table) ?? 0) - (currentByTable.get(table) ?? 0) })).filter((item) => item.difference !== 0).sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
      const snapshotPath = `${this.stagingRoot}/snapshot-${restoreId}.sql`;
      const excludes = [...CONTROL_TABLES.map((table) => `--exclude-table='${table}'`), "--exclude-schema=audit"].join(" ");
      await this.inContainer("sh", ["-lc", `pg_dump -h '${socketDir}' -p ${this.stagingPort} -U '${this.dbUser}' -d '${this.database}' --data-only --no-owner --no-privileges ${excludes} -f '${snapshotPath}'`], this.timeout, true, signal);
      return { stagePath, snapshotPath, tables: compareTables, counts, differences, changedTables: differences.length };
    } finally {
      const serverRunning = await this.inContainer("pg_ctl", ["-D", stagePath, "status"], 15_000, false).then(() => true).catch(() => false);
      if (serverRunning) await this.inContainer("pg_ctl", ["-D", stagePath, "-m", "fast", "-w", "stop"], 60_000).catch(() => undefined);
      await this.inContainer("rm", ["-rf", stagePath, socketDir, logPath], 60_000).catch(() => undefined);
      if (signal?.aborted) await this.inContainer("rm", ["-f", `${this.stagingRoot}/snapshot-${restoreId}.sql`], 30_000).catch(() => undefined);
    }
  }

  async applySnapshot(snapshotPath: string, tables: string[]) {
    this.assertSnapshotPath(snapshotPath);
    const checked = tables.filter((table) => !CONTROL_TABLES.includes(table) && !table.startsWith("audit."));
    if (!checked.length || checked.some((table) => !/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/i.test(table))) throw new Error("Restore table list is invalid.");
    await this.createBackup("DIFFERENTIAL");
    const deletes = checked.map((table) => {
      const [schema, name] = table.split(".");
      return `DELETE FROM "${schema}"."${name}";`;
    }).join("\n");
    const scriptPath = `${this.stagingRoot}/apply-${snapshotPath.split("snapshot-").at(-1)}`;
    const sql = `SET session_replication_role = replica;\n${deletes}\n\\i '${snapshotPath}'\n`;
    await this.writeContainerFile(scriptPath, sql);
    try {
      await this.inContainer("psql", ["-U", this.dbUser, "-d", this.database, "-v", "ON_ERROR_STOP=1", "--single-transaction", "-f", scriptPath], this.timeout);
    } finally {
      await this.inContainer("rm", ["-f", scriptPath], 30_000).catch(() => undefined);
    }
  }

  async readAllRestoreTables() {
    return this.readTables();
  }

  async claimScheduledBackup(): Promise<{ updated_by: string; retention_days: number; auto_purge: boolean; full_day_of_week: number } | null> {
    const claim = `WITH clock AS (
      SELECT now() AS current_at,
             (now() AT TIME ZONE 'UTC')::date AS utc_date,
             extract(hour FROM now() AT TIME ZONE 'UTC')::integer AS utc_hour
    ), claimed AS (
      UPDATE app.platform_backup_settings AS settings
         SET last_scheduled_at = CASE
               WHEN settings.last_scheduled_at IS NULL
                 OR (settings.last_scheduled_at AT TIME ZONE 'UTC')::date < clock.utc_date
               THEN clock.current_at
               ELSE settings.last_scheduled_at
             END,
             lock_until = clock.current_at + interval '8 hours'
        FROM clock
       WHERE settings.singleton_key = 'GLOBAL'
         AND settings.enabled = true
         AND settings.updated_by IS NOT NULL
         AND settings.schedule_hour_utc <= clock.utc_hour
         AND (
           settings.last_scheduled_at IS NULL
           OR (settings.last_scheduled_at AT TIME ZONE 'UTC')::date < clock.utc_date
         )
         AND (settings.lock_until IS NULL OR settings.lock_until <= clock.current_at)
         AND NOT EXISTS (
           SELECT 1 FROM app.platform_backup_history AS active
            WHERE active.trigger_type = 'SCHEDULED'
              AND active.status = 'IN_PROGRESS'
              AND active.started_at > clock.current_at - interval '8 hours'
         )
       RETURNING settings.updated_by, settings.retention_days, settings.auto_purge, settings.full_day_of_week
    )
    SELECT updated_by, retention_days, auto_purge, full_day_of_week FROM claimed`;
    const output = await this.inContainer("psql", ["-U", this.dbUser, "-d", this.database, "-t", "-A", "-F", "\t", "-c", claim], 30_000);
    const line = output.trim().split(/\r?\n/).at(-1);
    if (!line) return null;
    const [updatedBy, retentionDays, autoPurge, fullDayOfWeek] = line.split("\t");
    if (!updatedBy) return null;
    return { updated_by: updatedBy, retention_days: Number(retentionDays), auto_purge: autoPurge === "t", full_day_of_week: Number(fullDayOfWeek) };
  }

  async claimScheduledPurge(): Promise<{ updated_by: string; retention_days: number } | null> {
    const claim = `WITH clock AS (
      SELECT now() AS current_at,
             (now() AT TIME ZONE 'UTC')::date AS utc_date,
             extract(hour FROM now() AT TIME ZONE 'UTC')::integer AS utc_hour
    ), claimed AS (
      UPDATE app.platform_backup_settings AS settings
         SET lock_until = clock.current_at + interval '2 hours'
        FROM clock
       WHERE settings.singleton_key = 'GLOBAL'
         AND settings.auto_purge = true
         AND settings.updated_by IS NOT NULL
         AND settings.purge_hour_utc <= clock.utc_hour
         AND (settings.last_purge_at IS NULL OR (settings.last_purge_at AT TIME ZONE 'UTC')::date < clock.utc_date)
         AND (settings.lock_until IS NULL OR settings.lock_until <= clock.current_at)
         AND NOT EXISTS (
           SELECT 1 FROM app.platform_backup_history AS active
            WHERE active.trigger_type = 'SCHEDULED'
              AND active.status = 'IN_PROGRESS'
              AND active.started_at > clock.current_at - interval '8 hours'
         )
       RETURNING settings.updated_by, settings.retention_days
    )
    SELECT updated_by, retention_days FROM claimed`;
    const output = await this.inContainer("psql", ["-U", this.dbUser, "-d", this.database, "-t", "-A", "-F", "\t", "-c", claim], 30_000);
    const line = output.trim().split(/\r?\n/).at(-1);
    if (!line) return null;
    const [updatedBy, retentionDays] = line.split("\t");
    if (!updatedBy) return null;
    return { updated_by: updatedBy, retention_days: Number(retentionDays) };
  }

  async deleteSnapshot(snapshotPath: string) {
    if (!snapshotPath) return;
    this.assertSnapshotPath(snapshotPath);
    await this.inContainer("rm", ["-f", snapshotPath], 30_000).catch(() => undefined);
  }

  async discardRestore(restoreId: string, snapshotPath?: string | null) {
    if (!/^[0-9a-f-]{36}$/i.test(restoreId)) throw new Error("Recovery ID is invalid.");
    const stagePath = `${this.stagingRoot}/${restoreId}`;
    const socketDir = `/tmp/biquedir-restore-${restoreId}`;
    const logPath = `/tmp/biquedir-restore-${restoreId}.log`;
    const serverRunning = await this.inContainer("pg_ctl", ["-D", stagePath, "status"], 15_000, false).then(() => true).catch(() => false);
    if (serverRunning) await this.inContainer("pg_ctl", ["-D", stagePath, "-m", "fast", "-w", "stop"], 60_000).catch(() => undefined);
    await this.inContainer("rm", ["-rf", stagePath, socketDir, logPath], 60_000);
    await this.deleteSnapshot(snapshotPath ?? `${this.stagingRoot}/snapshot-${restoreId}.sql`);
  }

  private async ensureWalArchivedThrough(target: Date) {
    const state = await this.readArchiverState();
    if (state.archivedAt && Date.parse(state.archivedAt) >= target.getTime()) return;
    const switchedSegment = (await this.inContainer("psql", ["-U", this.dbUser, "-d", this.database, "-tAc", "SELECT pg_switch_wal()"], 15_000, false)).trim();
    if (!/^[0-9A-F]{24}$/i.test(switchedSegment)) throw new ServiceUnavailableException("Could not flush the current PostgreSQL WAL segment for recovery preview.");
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      const current = await this.readArchiverState();
      if (current.lastArchivedWal && current.lastArchivedWal.localeCompare(switchedSegment) >= 0) return;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new ServiceUnavailableException("The WAL needed for this recovery time has not reached the backup repository yet. Try again shortly.");
  }

  private async readArchiverState() {
    const output = await this.inContainer("psql", ["-U", this.dbUser, "-d", this.database, "-t", "-A", "-F", "\t", "-c", "SELECT COALESCE(last_archived_wal, ''), COALESCE(last_archived_time::text, '') FROM pg_stat_archiver"], 10_000, false);
    const [lastArchivedWal = "", archivedAt = ""] = output.trim().split("\t");
    const parsed = archivedAt ? new Date(archivedAt.includes("+") || archivedAt.endsWith("Z") ? archivedAt : `${archivedAt}Z`) : null;
    return { lastArchivedWal, archivedAt: parsed && Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null };
  }

  private async waitUntilPromoted(stagePath: string, socketDir: string, logPath: string, signal?: AbortSignal) {
    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      signal?.throwIfAborted();
      const state = await this.inContainer("psql", ["-h", socketDir, "-p", String(this.stagingPort), "-U", this.dbUser, "-d", this.database, "-tAc", "SELECT pg_is_in_recovery()"], 3_000, false, signal).catch(() => "t");
      if (state.trim() === "f") return;
      const running = await this.inContainer("pg_ctl", ["-D", stagePath, "status"], 3_000, false, signal).then(() => true).catch(() => false);
      if (!running) {
        const log = await this.inContainer("tail", ["-n", "80", logPath], 10_000, false).catch(() => "");
        throw new ServiceUnavailableException(log.trim() || "The staged PostgreSQL server stopped before recovery completed.");
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    const log = await this.inContainer("tail", ["-n", "80", logPath], 10_000, false).catch(() => "");
    throw new ServiceUnavailableException(log.trim() || "Staged PostgreSQL did not reach the selected recovery time.");
  }

  private async readTables(port?: number, socketDir = "/tmp", signal?: AbortSignal) {
    const sql = `SELECT table_schema || '.' || table_name FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema NOT IN ('pg_catalog','information_schema','audit') AND NOT (table_schema || '.' || table_name = ANY(ARRAY[${CONTROL_TABLES.map((table) => `'${table}'`).join(",")}])) ORDER BY table_schema, table_name`;
    const args = [...(port ? ["-h", socketDir, "-p", String(port)] : []), "-U", this.dbUser, "-d", this.database, "-t", "-A", "-c", sql];
    const out = await this.inContainer("psql", args, 120_000, true, signal);
    return out.split(/\r?\n/).map((line) => line.trim()).filter((line) => /^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/i.test(line));
  }

  private async tableCounts(port: number | undefined, tables: string[], socketDir = "/tmp", signal?: AbortSignal) {
    if (!tables.length) return [];
    if (tables.some((table) => !/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/i.test(table))) throw new Error("Recovery comparison table name is invalid.");
    const statements = tables.map((table) => {
      const [schema, name] = table.split(".");
      return `SELECT '${table}' AS table_name, count(*)::bigint AS row_count FROM "${schema}"."${name}"`;
    });
    const sql = statements.join(" UNION ALL ");
    const hostArgs = port === undefined ? [] : ["-h", socketDir, "-p", String(port)];
    const output = await this.inContainer("psql", [...hostArgs, "-U", this.dbUser, "-d", this.database, "-t", "-A", "-F", "\t", "-c", sql], 120_000, true, signal);
    return output.split(/\r?\n/).flatMap((line): TableCount[] => {
      const [table, count] = line.trim().split("\t");
      if (!table || !count || !/^[0-9]+$/.test(count)) return [];
      return [{ table, rows: Number(count) }];
    });
  }

  private async info(): Promise<RawStanza[]> {
    const output = await this.runPgBackRest(["--output=json", "info"], 120_000);
    const decoded: unknown = JSON.parse(output);
    return Array.isArray(decoded) ? decoded as RawStanza[] : [];
  }

  private latestArchivedWal(info: RawStanza[]) {
    const stanza = info.find((entry) => entry.name === this.stanza);
    return { name: stanza?.archive?.map((archive) => archive.max).filter((value): value is string => typeof value === "string").sort().at(-1) ?? null, time: null };
  }

  private async latestArchivedWalTime() {
    return (await this.readArchiverState().catch(() => ({ lastArchivedWal: "", archivedAt: null }))).archivedAt;
  }

  private async runPgBackRest(args: string[], timeout = this.timeout, signal?: AbortSignal) {
    return this.inContainer("pgbackrest", [`--stanza=${this.stanza}`, ...args], timeout, true, signal);
  }

  private async inContainer(program: string, args: string[], timeout = this.timeout, logFailure = true, signal?: AbortSignal) {
    try {
      const dockerArgs = ["exec", "-u", "postgres", this.container, program, ...args];
      const { executable, args: commandArgs } = this.dockerCommand(dockerArgs);
      const result = await execFileAsync(executable, commandArgs, {
        timeout, windowsHide: true, maxBuffer: 32 * 1024 * 1024, signal,
      });
      return result.stdout;
    } catch (error) {
      const detail = this.errorText(error);
      if (logFailure) this.logger.error(`Docker command failed (${program}): ${detail}`);
      throw new ServiceUnavailableException(`Database backup operation failed: ${detail.slice(0, 1200)}`);
    }
  }

  private async writeContainerFile(path: string, value: string) {
    const prefix = `${this.stagingRoot}/apply-`;
    if (!path.startsWith(prefix) || !/^[a-z0-9./_-]+$/i.test(path)) throw new Error("Restore script path is invalid.");
    await new Promise<void>((resolve, reject) => {
      const { executable, args } = this.dockerCommand(["exec", "-i", this.container, "sh", "-c", `cat > '${path}'`]);
      const child = spawn(executable, args, { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] });
      let stderr = "";
      child.stderr.setEncoding("utf8").on("data", (chunk: string) => { stderr += chunk; });
      child.on("error", (error) => reject(new ServiceUnavailableException(`Could not transfer the recovery script to the database container: ${error.message}`)));
      child.on("close", (code) => code === 0 ? resolve() : reject(new ServiceUnavailableException(stderr.trim() || `Database container file transfer exited with code ${code}.`)));
      child.stdin.on("error", (error) => reject(new ServiceUnavailableException(`Could not send the recovery script to the database container: ${error.message}`)));
      child.stdin.end(value);
    });
  }

  private dockerCommand(args: string[]) {
    if (process.platform === "win32") {
      // Docker Desktop may be exposed directly to Windows or only inside WSL.
      // WSL's --exec mode preserves argv without routing commands through a shell.
      return { executable: "wsl.exe", args: ["--exec", "docker", ...args] };
    }
    return { executable: "docker", args };
  }

  private assertSnapshotPath(path: string) {
    if (!path.startsWith(`${this.stagingRoot}/snapshot-`) || !/^[a-z0-9./_-]+$/i.test(path)) throw new Error("Restore snapshot path is invalid.");
  }

  private pgBackRestTarget(target: Date) { return `${target.toISOString().slice(0, 19).replace("T", " ")}+00`; }
  private number(value: unknown): number | null { const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN; return Number.isFinite(parsed) && parsed >= 0 ? parsed : null; }
  private iso(value: unknown): string | null { const seconds = this.number(value); return seconds === null ? null : new Date(seconds * 1000).toISOString(); }
  private errorText(error: unknown) {
    const value = error as { stderr?: unknown; stdout?: unknown; message?: unknown };
    const stderr = typeof value?.stderr === "string" ? value.stderr.trim() : "";
    const stdout = typeof value?.stdout === "string" ? value.stdout.trim() : "";
    const message = error instanceof Error ? error.message : String(error);
    return [stderr, stdout, message].filter(Boolean).join("\n");
  }
}
