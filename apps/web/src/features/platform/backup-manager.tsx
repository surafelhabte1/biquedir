"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, DataTable, EmptyState, Field, Input, Notice, Pagination, SectionCard, Select, StatusBadge } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { ContentSkeleton } from "../../components/ui/skeleton";
import { useT } from "../../i18n/client";

type BackupType = "FULL" | "DIFFERENTIAL" | "INCREMENTAL";
type BackupRow = { id: string; label: string; type: BackupType; sizeBytes: string | number | null; clusterSizeBytes?: string | number | null; status: string; triggerType: string; startedAt: string | null; completedAt: string | null; durationMs?: number | null; note?: string | null; error?: string | null };
type RestoreRow = { restoreId: string; targetTimestamp: string; status: string; requestedBy: string; approvedBy: string | null; reason: string; rejectedReason: string | null; startedAt: string; diffReport?: { tablesCompared?: number; tablesWithRowCountDifferences?: number; differences?: Array<{ table: string; currentRows: number; restoredRows: number; difference: number }> } | null; error?: string | null };
type BackupSettings = { enabled: boolean; scheduleHourUtc: number; fullDayOfWeek: number; retentionDays: number; autoPurge: boolean; purgeHourUtc: number };
type BackupData = { configured: boolean; stanzaInitialized: boolean; stanza: string | null; pgBackRestVersion: string | null; backups: BackupRow[]; recoveryWindow: { earliest: string | null; latest: string | null; backupCount: number; latestWal: { name: string | null; time: string | null } } | null; settings: BackupSettings | null; restores: RestoreRow[] };

const PAGE_SIZES = [10, 20, 50];
const UTC_HOURS = Array.from({ length: 24 }, (_, hour) => hour);
function formatSize(bytes: number | string | null) {
  const amount = bytes === null ? NaN : Number(bytes);
  if (!Number.isFinite(amount)) return "—";
  if (amount < 1024) return `${amount} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = amount / 1024; let index = 0;
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1; }
  return `${value.toFixed(2)} ${units[index]}`;
}
function formatDate(value: string | null | undefined, locale: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}
function displayBackupName(row: BackupRow) {
  const kind: Record<BackupType, string> = { FULL: "full", DIFFERENTIAL: "diff", INCREMENTAL: "incr" };
  if (!row.startedAt) return row.label;
  const startedAt = new Date(row.startedAt);
  if (Number.isNaN(startedAt.getTime())) return row.label;
  const timestamp = startedAt.toISOString().replace(/\.\d+Z$/, "Z").replace(/:/g, "-");
  return `biquedir_${kind[row.type]}_system_${timestamp}`;
}

function readableStatus(status: string, t: ReturnType<typeof useT>) {
  const labels: Record<string, string> = { COMPLETED: "Completed", FAILED: "Failed", IN_PROGRESS: "In progress", STAGING: "Preparing recovery", AWAITING_APPROVAL: "Waiting for approval", APPROVED: "Approved", APPLYING: "Applying recovery", REJECTED: "Rejected" };
  return t(labels[status] ?? status);
}
async function responseMessage(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as { message?: unknown } | null;
  return typeof body?.message === "string" ? body.message : fallback;
}

export function BackupManager() {
  const t = useT();
  const router = useRouter();
  const [data, setData] = useState<BackupData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedBackup, setSelectedBackup] = useState<BackupRow | null>(null);
  const [recoveryBackup, setRecoveryBackup] = useState<BackupRow | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"backup" | "removal">("backup");
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [backupType, setBackupType] = useState<BackupType>("FULL");
  const [restoreTarget, setRestoreTarget] = useState("");
  const [restoreReason, setRestoreReason] = useState("");
  const [preview, setPreview] = useState<{ reachable: boolean; reason: string | null; baseBackup: string | null; baseTime: string | null; targetTime: string } | null>(null);
  const [settings, setSettings] = useState<BackupSettings>({ enabled: false, scheduleHourUtc: 2, fullDayOfWeek: 0, retentionDays: 30, autoPurge: true, purgeHourUtc: 3 });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/platform/backups", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(await responseMessage(response, t("Unable to load backup information.")));
      const result = await response.json() as BackupData;
      setData({ ...result, backups: Array.isArray(result.backups) ? result.backups : [], restores: Array.isArray(result.restores) ? result.restores : [] });
      if (result.settings) setSettings(result.settings);
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("Unable to load backup information.")); setData(null); }
    finally { setLoading(false); }
  }, [t]);
  useEffect(() => { void load(); }, [load]);

  const matching = useMemo(() => {
    const value = query.trim().toLowerCase(); const rows = data?.backups ?? [];
    return value ? rows.filter((row) => `${displayBackupName(row)} ${row.label} ${row.type} ${row.status} ${row.triggerType}`.toLowerCase().includes(value)) : rows;
  }, [data?.backups, query]);
  const totalPages = Math.max(1, Math.ceil(matching.length / pageSize));
  const visible = matching.slice((page - 1) * pageSize, page * pageSize);
  const completed = (data?.backups ?? []).filter((row) => row.status === "COMPLETED").sort((a, b) => (b.completedAt ?? b.startedAt ?? "").localeCompare(a.completedAt ?? a.startedAt ?? ""));
  const pendingRestores = (data?.restores ?? []).filter((row) => ["STAGING", "IN_PROGRESS", "AWAITING_APPROVAL", "APPROVED", "APPLYING"].includes(row.status));
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  const request = async (path: string, method: string, body?: unknown) => {
    const response = await fetch(`/api/platform/backups${path}`, { method, credentials: "same-origin", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!response.ok) throw new Error(await responseMessage(response, t("The backup operation failed.")));
    return response.status === 204 ? null : response.json().catch(() => null);
  };
  async function withBusy(action: () => Promise<void>, refreshData = true) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); if (refreshData) await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : t("The backup operation failed.")); }
    finally { setBusy(false); }
  }
  const typeLabel = (type: BackupType) => type === "FULL" ? t("Full") : type === "DIFFERENTIAL" ? t("Differential") : t("Incremental");
  async function runBackup() {
    await withBusy(async () => { await request("/run", "POST", { type: backupType }); setCreateOpen(false); setNotice(t("Backup completed.")); });
  }
  async function previewRecovery() {
    setBusy(true); setError(""); setPreview(null);
    try {
      const targetTimestamp = new Date(restoreTarget).toISOString();
      const value = await request("/recovery/preview", "POST", { targetTimestamp }) as typeof preview;
      setPreview(value);
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("Unable to check this recovery time.")); }
    finally { setBusy(false); }
  }
  async function stageRecovery() {
    setBusy(true); setError("");
    const targetTimestamp = new Date(restoreTarget).toISOString();
    const reason = restoreReason.trim();
    const requestedAt = Date.now();
    try {
      const result = await request("/recovery/stage", "POST", { targetTimestamp, reason }) as { restoreId?: string } | null;
      if (!result?.restoreId) throw new Error(t("The recovery request did not return a review ID."));
      setRestoreOpen(false); setRecoveryBackup(null); setPreview(null); setError(""); setNotice(t("Recovery staged for review."));
      router.push(`/platform/backups/recovery/${encodeURIComponent(result.restoreId)}`);
    } catch (cause) {
      // A connection can fail after the API has committed the staged recovery. Check
      // the durable record before telling the operator that staging failed.
      try {
        const response = await fetch("/api/platform/backups", { credentials: "same-origin", cache: "no-store" });
        if (response.ok) {
          const latest = await response.json() as BackupData;
          const staged = (latest.restores ?? []).find((row) =>
            row.targetTimestamp === targetTimestamp && row.reason === reason &&
            new Date(row.startedAt).getTime() >= requestedAt - 10_000 &&
            ["STAGING", "IN_PROGRESS", "AWAITING_APPROVAL", "APPROVED", "APPLYING"].includes(row.status));
          if (staged) {
            setData({ ...latest, backups: Array.isArray(latest.backups) ? latest.backups : [], restores: Array.isArray(latest.restores) ? latest.restores : [] });
            setRestoreOpen(false); setRecoveryBackup(null); setPreview(null); setError("");
            router.push(`/platform/backups/recovery/${encodeURIComponent(staged.restoreId)}`);
            return;
          }
        }
      } catch { /* Keep the original failure when the status check is unavailable. */ }
      setError(cause instanceof Error ? cause.message : t("The backup operation failed."));
    }
    finally { setBusy(false); }
  }
  function openRecovery(backup?: BackupRow) {
    setRecoveryBackup(backup ?? null);
    const value = backup?.completedAt ?? "";
    const date = value ? new Date(value) : null;
    setRestoreTarget(date && Number.isFinite(date.getTime())
      ? new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
      : "");
    setRestoreReason(""); setPreview(null); setError(""); setRestoreOpen(true);
  }
  async function saveSettings() {
    await withBusy(async () => { await request("/settings", "POST", settings); setSettingsOpen(false); setNotice(t("Backup settings saved.")); }, false);
  }
  if (loading && !data) return <ContentSkeleton variant="table" />;

  return <div className="ui-workflow platform-backups">
    {pendingRestores.length > 0 && <SectionCard className="platform-backups__pending">
      <h3>{t("Pending restores")}</h3>
      <div className="platform-backups__restore-list">{pendingRestores.map((row) => <article className="platform-backups__restore" key={row.restoreId}>
        <div className="platform-backups__restore-heading"><div><strong>{formatDate(row.targetTimestamp, t.locale)}</strong><small>{row.reason}</small></div><StatusBadge status={row.status} label={readableStatus(row.status, t)} /></div>
        {row.error && <Notice tone="error">{row.error}</Notice>}{row.rejectedReason && <p className="platform-backups__error">{t("Reason")}: {row.rejectedReason}</p>}
        {row.diffReport?.differences && <p className="ui-muted">{t("{count} tables have row-count differences", { count: row.diffReport.tablesWithRowCountDifferences ?? row.diffReport.differences.length })}</p>}
        <div className="platform-backups__restore-actions"><Button variant="secondary" onClick={() => router.push(`/platform/backups/recovery/${encodeURIComponent(row.restoreId)}`)}>{t("Review recovery")}</Button></div>
      </article>)}</div>
    </SectionCard>}
    <SectionCard className="platform-backups__protection">
      <div className="platform-backups__header">
        <h2>{t("PostgreSQL cluster backups")}</h2>
        <div className="platform-backups__actions">
          <Button variant="secondary" onClick={() => { setSettingsTab("backup"); setSettingsOpen(true); }}>{t("Settings")}</Button>
          <Button variant="secondary" onClick={() => openRecovery()}>{t("Recover data")}</Button>
          <Button onClick={() => setCreateOpen(true)}>{t("Create backup")}</Button>
        </div>
      </div>
      {!data?.configured && !loading && <Notice tone="error">{t("pgBackRest is unavailable. Backup and recovery may fail.")}</Notice>}
      <div className="platform-backups__metrics">
        <div><span>{t("Last successful backup")}</span><strong>{loading ? "…" : formatDate(completed[0]?.completedAt, t.locale)}</strong></div>
        <div><span>{t("Available backups")}</span><strong>{loading ? "…" : completed.length.toLocaleString()}</strong></div>
        <div><span>{t("Recovery begins")}</span><strong>{loading ? "…" : formatDate(data?.recoveryWindow?.earliest, t.locale)}</strong></div>
      </div>
    </SectionCard>
    {error && <Notice tone="error">{error}</Notice>}{notice && <Notice tone="success">{notice}</Notice>}
    <SectionCard className="platform-backups__list">
      <div className="platform-backups__toolbar"><Input aria-label={t("Search backups")} placeholder={t("Search backups")} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></div>
      {loading ? <p className="ui-muted">{t("Loading backups...")}</p> : matching.length === 0 ? <EmptyState title={t("No backups found")}>{t("Completed and failed backup runs will appear here.")}</EmptyState> : <>
        <DataTable caption={t("Platform backup history")}>
          <thead><tr><th>{t("Backup")}</th><th>{t("Type")}</th><th>{t("Size")}</th><th>{t("Run")}</th><th>{t("Status")}</th><th>{t("Date")}</th></tr></thead>
          <tbody>{visible.map((row) => <tr
            key={row.id}
            className="platform-backups__row"
            tabIndex={0}
            aria-label={`${t("Open backup details")}: ${displayBackupName(row)}`}
            onClick={() => setSelectedBackup(row)}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedBackup(row); } }}
          >
            <td className="platform-backups__name"><button type="button" className="platform-backups__backup-link" title={row.label} onClick={(event) => { event.stopPropagation(); setSelectedBackup(row); }}>{displayBackupName(row)}</button></td>
            <td>{typeLabel(row.type)}</td>
            <td>{formatSize(row.sizeBytes)}</td>
            <td>{t(row.triggerType === "SCHEDULED" ? "Automatic" : "Manual")}</td>
            <td><StatusBadge status={row.status} label={readableStatus(row.status, t)} />{row.error && <small className="platform-backups__error">{row.error}</small>}</td>
            <td>{formatDate(row.startedAt, t.locale)}</td>
          </tr>)}</tbody>
        </DataTable>
        <Pagination currentPage={page} totalPages={totalPages} totalItems={matching.length} pageSize={pageSize} pageSizeOptions={PAGE_SIZES} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
      </>}
    </SectionCard>

    {createOpen && <Dialog title={t("Create platform backup")} description={t("Back up the BIQUEDIR PostgreSQL database.")} busy={busy} onClose={() => !busy && setCreateOpen(false)}>
      <Field id="backup-type" label={t("Backup type")}><Select value={backupType} onChange={(event) => setBackupType(event.target.value as BackupType)} disabled={busy}><option value="FULL">{t("Full backup")}</option><option value="DIFFERENTIAL">{t("Differential backup")}</option><option value="INCREMENTAL">{t("Incremental backup")}</option></Select></Field>
      <div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setCreateOpen(false)}>{t("Cancel")}</Button><Button disabled={busy} onClick={() => void runBackup()}>{busy ? t("Starting...") : t("Start backup")}</Button></div>
    </Dialog>}

    {selectedBackup && <Dialog title={t("Backup details")} description={displayBackupName(selectedBackup)} busy={busy} onClose={() => !busy && setSelectedBackup(null)}>
      <dl className="platform-backups__details">
        <div><dt>{t("Repository label")}</dt><dd className="platform-backups__repository-label">{selectedBackup.label}</dd></div>
        <div><dt>{t("Status")}</dt><dd><StatusBadge status={selectedBackup.status} label={readableStatus(selectedBackup.status, t)} /></dd></div>
        <div><dt>{t("Type")}</dt><dd>{typeLabel(selectedBackup.type)}</dd></div>
        <div><dt>{t("Backup size")}</dt><dd>{formatSize(selectedBackup.sizeBytes)}</dd></div>
        <div><dt>{t("Cluster size")}</dt><dd>{formatSize(selectedBackup.clusterSizeBytes ?? null)}</dd></div>
        <div><dt>{t("Started")}</dt><dd>{formatDate(selectedBackup.startedAt, t.locale)}</dd></div>
        <div><dt>{t("Completed")}</dt><dd>{formatDate(selectedBackup.completedAt, t.locale)}</dd></div>
        <div><dt>{t("Run")}</dt><dd>{t(selectedBackup.triggerType === "SCHEDULED" ? "Automatic" : "Manual")}</dd></div>
        {selectedBackup.note && <div><dt>{t("Note")}</dt><dd>{selectedBackup.note}</dd></div>}
        {selectedBackup.error && <div><dt>{t("Error")}</dt><dd className="platform-backups__error">{selectedBackup.error}</dd></div>}
      </dl>
      <div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setSelectedBackup(null)}>{t("Close")}</Button><Button disabled={busy || selectedBackup.status !== "COMPLETED" || !selectedBackup.completedAt} onClick={() => { const backup = selectedBackup; setSelectedBackup(null); openRecovery(backup); }}>{t("Recover this backup")}</Button></div>
    </Dialog>}

    {settingsOpen && <Dialog title={t("Backup settings")} description={t("Set the automatic backup schedule and retention period.")} busy={busy} onClose={() => !busy && setSettingsOpen(false)}>
      <div className="platform-backups__settings-tabs" role="tablist" aria-label={t("Backup settings")}>
        <button type="button" role="tab" aria-selected={settingsTab === "backup"} onClick={() => setSettingsTab("backup")}>{t("Create Backup Setting")}</button>
        <button type="button" role="tab" aria-selected={settingsTab === "removal"} onClick={() => setSettingsTab("removal")}>{t("Backup File Remove Setting")}</button>
      </div>
      {settingsTab === "backup" ? <>
        <label className="platform-backups__toggle"><input type="checkbox" checked={settings.enabled} onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })} />{t("Enable scheduled backups")}</label>
        <Field id="backup-full-day" label={t("Full backup day")}><Select value={settings.fullDayOfWeek} onChange={(event) => setSettings({ ...settings, fullDayOfWeek: Number(event.target.value) })}>{[t("Sunday"),t("Monday"),t("Tuesday"),t("Wednesday"),t("Thursday"),t("Friday"),t("Saturday")].map((day, index) => <option value={index} key={day}>{day}</option>)}</Select></Field>
        <Field id="backup-hour" label={t("Backup time (UTC)")}><Select value={settings.scheduleHourUtc} onChange={(event) => setSettings({ ...settings, scheduleHourUtc: Number(event.target.value) })}>{UTC_HOURS.map((hour) => <option key={hour} value={hour}>{String(hour).padStart(2, "0")}:00</option>)}</Select></Field>
      </> : <>
        <label className="platform-backups__toggle"><input type="checkbox" checked={settings.autoPurge} onChange={(event) => setSettings({ ...settings, autoPurge: event.target.checked })} />{t("Auto-remove expired backups")}</label>
        <Field id="backup-retention" label={t("Keep backups for (days)")}><Input type="number" min={1} max={3650} value={settings.retentionDays} onChange={(event) => setSettings({ ...settings, retentionDays: Number(event.target.value) })} /></Field>
        <Field id="backup-purge-hour" label={t("Removal time (UTC)")}><Select value={settings.purgeHourUtc} onChange={(event) => setSettings({ ...settings, purgeHourUtc: Number(event.target.value) })}>{UTC_HOURS.map((hour) => <option key={hour} value={hour}>{String(hour).padStart(2, "0")}:00</option>)}</Select></Field>
      </>}
      <div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setSettingsOpen(false)}>{t("Cancel")}</Button><Button disabled={busy} onClick={() => void saveSettings()}>{t("Save settings")}</Button></div>
    </Dialog>}

    {restoreOpen && <Dialog title={t("Recover platform data")} description={recoveryBackup ? t("Review this backup before staging recovery.") : t("Choose a recovery time and enter a reason.")} busy={busy} onClose={() => { if (!busy) { setRestoreOpen(false); setRecoveryBackup(null); } }}>
      {recoveryBackup && <p className="platform-backups__selected-backup">{displayBackupName(recoveryBackup)} · {formatDate(recoveryBackup.completedAt, t.locale)}</p>}
      {error && <Notice tone="error">{error}</Notice>}
      <Field id="recovery-target" label={t("Recover to this time")}><Input type="datetime-local" value={restoreTarget} onChange={(event) => { setRestoreTarget(event.target.value); setPreview(null); }} /></Field>
      <div className="ui-dialog-footer"><Button variant="secondary" disabled={busy || !restoreTarget} onClick={() => void previewRecovery()}>{t("Check recovery time")}</Button></div>
      {preview && <Notice tone={preview.reachable ? "success" : "error"}>{preview.reachable ? t("Recovery is available from backup {backup}.", { backup: preview.baseBackup ?? "" }) : t(preview.reason ?? "This time cannot be recovered.")}</Notice>}
      {preview?.reachable && <><Field id="recovery-reason" label={t("Reason for recovery")}><Input value={restoreReason} onChange={(event) => setRestoreReason(event.target.value)} maxLength={500} /></Field><div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setRestoreOpen(false)}>{t("Cancel")}</Button><Button disabled={busy || restoreReason.trim().length < 3} onClick={() => void stageRecovery()}>{busy ? t("Staging...") : t("Stage for review")}</Button></div></>}
    </Dialog>}

  </div>;
}
