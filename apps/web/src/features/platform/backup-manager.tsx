"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, DataTable, EmptyState, Field, Input, Notice, Pagination, SectionCard, Select, StatusBadge } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { useT } from "../../i18n/client";

type BackupType = "FULL" | "DIFFERENTIAL" | "INCREMENTAL";
type BackupRow = { label: string; type: BackupType; sizeBytes: number | null; status: string; startedAt: string | null; completedAt: string | null };
type BackupData = { configured: boolean; stanza: string | null; backups: BackupRow[]; latestArchivedWal: string | null; message?: string };
const PAGE_SIZES = [10, 20, 50];

function formatSize(bytes: number | null) {
  if (bytes === null || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1; }
  return `${value.toFixed(2)} ${units[index]}`;
}

function formatDate(value: string | null, locale: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

async function responseMessage(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as { message?: unknown } | null;
  return typeof body?.message === "string" ? body.message : fallback;
}

export function BackupManager() {
  const t = useT();
  const [data, setData] = useState<BackupData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [createOpen, setCreateOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [backupType, setBackupType] = useState<BackupType>("FULL");
  const [restoreTarget, setRestoreTarget] = useState("");
  const [restoreReason, setRestoreReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/platform/backups", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(await responseMessage(response, t("Unable to load backup information.")));
      const result = await response.json() as BackupData;
      setData({ ...result, backups: Array.isArray(result.backups) ? result.backups : [] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Unable to load backup information."));
      setData(null);
    } finally { setLoading(false); }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const matching = useMemo(() => {
    const value = query.trim().toLowerCase();
    const rows = data?.backups ?? [];
    return value ? rows.filter((row) => `${row.label} ${row.type} ${row.status}`.toLowerCase().includes(value)) : rows;
  }, [data?.backups, query]);
  const totalPages = Math.max(1, Math.ceil(matching.length / pageSize));
  const visible = matching.slice((page - 1) * pageSize, page * pageSize);
  const completed = (data?.backups ?? []).filter((row) => row.status === "COMPLETED");
  const latest = completed[0] ?? null;
  const oldest = completed.at(-1) ?? null;

  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  async function runBackup() {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/platform/backups/run", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: backupType }),
      });
      if (!response.ok) throw new Error(await responseMessage(response, t("Backup could not be completed.")));
      setNotice(t("Backup completed."));
      setCreateOpen(false);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("Backup could not be completed.")); }
    finally { setBusy(false); }
  }

  const label = (type: BackupType) => type === "FULL" ? t("Full") : type === "DIFFERENTIAL" ? t("Differential") : t("Incremental");

  return <div className="ui-workflow platform-backups">
    <div className="platform-backups__header">
      <div><h2>{t("Database backups")}</h2><p>{t("Platform-wide PostgreSQL backup status and recovery points.")}</p></div>
      <div className="platform-backups__actions">
        <Button variant="secondary" onClick={() => setSettingsOpen(true)}>{t("Settings")}</Button>
        <Button variant="secondary" onClick={() => { setRestoreTarget(""); setRestoreReason(""); setRestoreOpen(true); }} disabled={!data?.configured}>{t("Restore")}</Button>
        <Button onClick={() => setCreateOpen(true)} disabled={!data?.configured}>{t("Create backup")}</Button>
      </div>
    </div>

    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success">{notice}</Notice>}
    {data && !data.configured && <Notice tone="info">{t(data.message ?? "pgBackRest is not connected. Configure the backup runner on the PostgreSQL host to enable backup and recovery actions.")}</Notice>}

    <SectionCard className="platform-backups__protection">
      <div className="platform-backups__protection-heading">
        <div><strong>{t("Backup protection status")}</strong><small>{data?.stanza ? t("Stanza: {name}", { name: data.stanza }) : t("PostgreSQL backup repository")}</small></div>
        <StatusBadge status={data?.configured ? "ACTIVE" : "PENDING"} label={data?.configured ? t("Connected") : t("Not connected")} />
      </div>
      <div className="platform-backups__metrics">
        <div><span>{t("Last successful backup")}</span><strong>{loading ? "…" : formatDate(latest?.completedAt ?? null, t.locale)}</strong></div>
        <div><span>{t("Backups available")}</span><strong>{loading ? "…" : completed.length.toLocaleString()}</strong></div>
        <div><span>{t("Latest archived WAL")}</span><strong className="platform-backups__wal">{loading ? "…" : data?.latestArchivedWal ?? "—"}</strong></div>
        <div><span>{t("Oldest backup")}</span><strong>{loading ? "…" : formatDate(oldest?.startedAt ?? null, t.locale)}</strong></div>
      </div>
    </SectionCard>

    <SectionCard className="platform-backups__list">
      <div className="platform-backups__toolbar">
        <Input aria-label={t("Search backups")} placeholder={t("Search by name, type, or status")} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
        <Button variant="secondary" onClick={() => void load()} disabled={loading}>{loading ? t("Refreshing...") : t("Refresh")}</Button>
      </div>
      {loading ? <p className="ui-muted">{t("Loading backups...")}</p> : matching.length === 0 ? <EmptyState title={data?.configured ? t("No backups found") : t("Backup history is unavailable")}>{data?.configured ? t("Successful backups reported by pgBackRest will appear here.") : t("Connect pgBackRest to view platform backup history.")}</EmptyState> : <>
        <DataTable caption={t("Platform backup history")}>
          <thead><tr><th>{t("Backup name")}</th><th>{t("Type")}</th><th>{t("Size")}</th><th>{t("Status")}</th><th>{t("Created")}</th></tr></thead>
          <tbody>{visible.map((row) => <tr key={`${row.label}-${row.startedAt}`}>
            <td className="platform-backups__name">{row.label}</td><td>{label(row.type)}</td><td>{formatSize(row.sizeBytes)}</td>
            <td><StatusBadge status={row.status} label={t(row.status === "COMPLETED" ? "Completed" : row.status)} /></td><td>{formatDate(row.startedAt, t.locale)}</td>
          </tr>)}</tbody>
        </DataTable>
        <Pagination currentPage={page} totalPages={totalPages} totalItems={matching.length} pageSize={pageSize} pageSizeOptions={PAGE_SIZES} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
      </>}
    </SectionCard>

    {createOpen && <Dialog title={t("Create platform backup")} description={t("Create a backup of the entire BIQUEDIR PostgreSQL database.")} busy={busy} onClose={() => !busy && setCreateOpen(false)}>
      <Field id="backup-type" label="Backup type"><Select value={backupType} onChange={(event) => setBackupType(event.target.value as BackupType)} disabled={busy}>
        <option value="FULL">{t("Full backup")}</option><option value="DIFFERENTIAL">{t("Differential backup")}</option><option value="INCREMENTAL">{t("Incremental backup")}</option>
      </Select></Field>
      <p className="ui-help">{t("pgBackRest will run this against the configured platform stanza.")}</p>
      <div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setCreateOpen(false)}>{t("Cancel")}</Button><Button disabled={busy || !data?.configured} onClick={() => void runBackup()}>{busy ? t("Starting...") : t("Start backup")}</Button></div>
    </Dialog>}

    {settingsOpen && <Dialog title={t("Backup settings")} description={t("Automated schedule and retention are managed on the Linux backup host.")} onClose={() => setSettingsOpen(false)}>
      <Notice tone="info">{t("Configure the schedule with the Linux scheduler, and WAL archiving, repository, and retention in pgBackRest host configuration. This page does not edit host files.")}</Notice>
      <div className="platform-backups__settings-summary"><strong>{t("Backup scope")}</strong><span>{t("Entire BIQUEDIR platform database")}</span><strong>{t("Backup engine")}</strong><span>pgBackRest</span><strong>{t("Stanza")}</strong><span>{data?.stanza ?? "—"}</span></div>
      <div className="ui-dialog-footer"><Button onClick={() => setSettingsOpen(false)}>{t("Close")}</Button></div>
    </Dialog>}

    {restoreOpen && <Dialog title={t("Stage platform recovery")} description={t("Restore the full platform database to an isolated staging location for review.")} onClose={() => setRestoreOpen(false)}>
      <Notice tone="info">{t("Staged restore and review are not connected yet. This page cannot restore or change production data.")}</Notice>
      <Field id="recovery-target" label="Recover to this time"><Input type="datetime-local" value={restoreTarget} onChange={(event) => setRestoreTarget(event.target.value)} disabled /></Field>
      <Field id="recovery-reason" label="Reason"><Input value={restoreReason} onChange={(event) => setRestoreReason(event.target.value)} placeholder={t("Describe why recovery is needed")} disabled /></Field>
      <div className="ui-dialog-footer"><Button onClick={() => setRestoreOpen(false)}>{t("Close")}</Button><Button disabled>{t("Stage recovery")}</Button></div>
    </Dialog>}
  </div>;
}
