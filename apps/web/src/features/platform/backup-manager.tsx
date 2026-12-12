"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, DataTable, EmptyState, Field, Input, Notice, Pagination, SectionCard, Select, StatusBadge } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { useT } from "../../i18n/client";

type BackupType = "FULL" | "DIFFERENTIAL" | "INCREMENTAL";
type BackupRow = { id: string; label: string; type: BackupType; sizeBytes: string | number | null; status: string; triggerType: string; startedAt: string | null; completedAt: string | null; error?: string | null };
type RestoreRow = { restoreId: string; targetTimestamp: string; status: string; requestedBy: string; approvedBy: string | null; reason: string; rejectedReason: string | null; startedAt: string; diffReport?: { tablesWithRowCountDifferences?: number; differences?: Array<{ table: string; currentRows: number; restoredRows: number; difference: number }> } | null; error?: string | null };
type BackupSettings = { enabled: boolean; scheduleHourUtc: number; fullDayOfWeek: number; retentionDays: number; autoPurge: boolean };
type BackupData = { configured: boolean; stanzaInitialized: boolean; stanza: string | null; pgBackRestVersion: string | null; backups: BackupRow[]; recoveryWindow: { earliest: string | null; latest: string | null; backupCount: number; latestWal: { name: string | null; time: string | null } } | null; settings: BackupSettings | null; restores: RestoreRow[] };

const PAGE_SIZES = [10, 20, 50];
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
  const [settingsTab, setSettingsTab] = useState<"backup" | "removal">("backup");
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [confirmApply, setConfirmApply] = useState<RestoreRow | null>(null);
  const [rejecting, setRejecting] = useState<RestoreRow | null>(null);
  const [backupType, setBackupType] = useState<BackupType>("FULL");
  const [restoreTarget, setRestoreTarget] = useState("");
  const [restoreReason, setRestoreReason] = useState("");
  const [preview, setPreview] = useState<{ reachable: boolean; reason: string | null; baseBackup: string | null; baseTime: string | null; targetTime: string } | null>(null);
  const [settings, setSettings] = useState<BackupSettings>({ enabled: false, scheduleHourUtc: 2, fullDayOfWeek: 0, retentionDays: 30, autoPurge: true });
  const [rejectReason, setRejectReason] = useState("");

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
    return value ? rows.filter((row) => `${row.label} ${row.type} ${row.status} ${row.triggerType}`.toLowerCase().includes(value)) : rows;
  }, [data?.backups, query]);
  const totalPages = Math.max(1, Math.ceil(matching.length / pageSize));
  const visible = matching.slice((page - 1) * pageSize, page * pageSize);
  const completed = (data?.backups ?? []).filter((row) => row.status === "COMPLETED").sort((a, b) => (b.completedAt ?? b.startedAt ?? "").localeCompare(a.completedAt ?? a.startedAt ?? ""));
  const pendingRestores = (data?.restores ?? []).filter((row) => ["IN_PROGRESS", "AWAITING_APPROVAL", "APPROVED", "APPLYING"].includes(row.status));
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  const request = async (path: string, method: string, body?: unknown) => {
    const response = await fetch(`/api/platform/backups${path}`, { method, credentials: "same-origin", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!response.ok) throw new Error(await responseMessage(response, t("The backup operation failed.")));
    return response.status === 204 ? null : response.json().catch(() => null);
  };
  async function withBusy(action: () => Promise<void>) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); await load(); }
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
    await withBusy(async () => { await request("/recovery/stage", "POST", { targetTimestamp: new Date(restoreTarget).toISOString(), reason: restoreReason }); setRestoreOpen(false); setPreview(null); setNotice(t("Recovery staged for review.")); });
  }
  async function saveSettings() {
    await withBusy(async () => { await request("/settings", "POST", settings); setSettingsOpen(false); setNotice(t("Backup settings saved.")); });
  }
  async function reviewAction(row: RestoreRow, action: "approve" | "reject" | "promote", body?: unknown) {
    await withBusy(async () => { await request(`/recovery/${row.restoreId}/${action}`, "POST", body ?? {}); setRejecting(null); setConfirmApply(null); setNotice(t("Recovery request updated.")); });
  }

  return <div className="ui-workflow platform-backups">
    <SectionCard className="platform-backups__protection">
      <div className="platform-backups__header">
        <h2>{t("Database backups")}</h2>
        <div className="platform-backups__actions">
          <Button variant="secondary" onClick={() => { setSettingsTab("backup"); setSettingsOpen(true); }}>{t("Settings")}</Button>
          <Button variant="secondary" onClick={() => { setRestoreTarget(""); setRestoreReason(""); setPreview(null); setRestoreOpen(true); }}>{t("Recover data")}</Button>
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
    {pendingRestores.length > 0 && <SectionCard className="platform-backups__pending">
      <h3>{t("Pending restores")}</h3>
      <div className="platform-backups__restore-list">{pendingRestores.map((row) => <article className="platform-backups__restore" key={row.restoreId}>
        <div className="platform-backups__restore-heading"><div><strong>{formatDate(row.targetTimestamp, t.locale)}</strong><small>{row.reason}</small></div><StatusBadge status={row.status} label={readableStatus(row.status, t)} /></div>
        {row.error && <Notice tone="error">{row.error}</Notice>}{row.rejectedReason && <p className="platform-backups__error">{t("Reason")}: {row.rejectedReason}</p>}
        {row.diffReport?.differences && <details><summary>{t("{count} tables have row-count differences", { count: row.diffReport.tablesWithRowCountDifferences ?? row.diffReport.differences.length })}</summary><DataTable caption={t("Recovery comparison")}><thead><tr><th>{t("Table")}</th><th>{t("Current rows")}</th><th>{t("Recovered rows")}</th><th>{t("Difference")}</th></tr></thead><tbody>{row.diffReport.differences.map((item) => <tr key={item.table}><td>{item.table}</td><td>{item.currentRows}</td><td>{item.restoredRows}</td><td>{item.difference > 0 ? `+${item.difference}` : item.difference}</td></tr>)}</tbody></DataTable></details>}
        <div className="platform-backups__restore-actions">{row.status === "AWAITING_APPROVAL" && <><Button variant="secondary" disabled={busy} onClick={() => void withBusy(() => reviewAction(row, "approve"))}>{t("Approve")}</Button><Button variant="secondary" disabled={busy} onClick={() => { setRejecting(row); setRejectReason(""); }}>{t("Reject")}</Button></>}{row.status === "APPROVED" && <Button disabled={busy} onClick={() => setConfirmApply(row)}>{t("Apply recovery")}</Button>}</div>
      </article>)}</div>
    </SectionCard>}
    <SectionCard className="platform-backups__list">
      <div className="platform-backups__toolbar"><Input aria-label={t("Search backups")} placeholder={t("Search backups")} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></div>
      {loading ? <p className="ui-muted">{t("Loading backups...")}</p> : matching.length === 0 ? <EmptyState title={t("No backups found")}>{t("Completed and failed backup runs will appear here.")}</EmptyState> : <>
        <DataTable caption={t("Platform backup history")}><thead><tr><th>{t("Backup")}</th><th>{t("Type")}</th><th>{t("Size")}</th><th>{t("Run")}</th><th>{t("Status")}</th><th>{t("Date")}</th></tr></thead><tbody>{visible.map((row) => <tr key={row.id}><td className="platform-backups__name">{row.label}</td><td>{typeLabel(row.type)}</td><td>{formatSize(row.sizeBytes)}</td><td>{t(row.triggerType === "SCHEDULED" ? "Scheduled" : "Manual")}</td><td><StatusBadge status={row.status} label={readableStatus(row.status, t)} />{row.error && <small className="platform-backups__error">{row.error}</small>}</td><td>{formatDate(row.startedAt, t.locale)}</td></tr>)}</tbody></DataTable>
        <Pagination currentPage={page} totalPages={totalPages} totalItems={matching.length} pageSize={pageSize} pageSizeOptions={PAGE_SIZES} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
      </>}
    </SectionCard>

    {createOpen && <Dialog title={t("Create platform backup")} description={t("Back up the BIQUEDIR PostgreSQL database.")} busy={busy} onClose={() => !busy && setCreateOpen(false)}>
      <Field id="backup-type" label={t("Backup type")}><Select value={backupType} onChange={(event) => setBackupType(event.target.value as BackupType)} disabled={busy}><option value="FULL">{t("Full backup")}</option><option value="DIFFERENTIAL">{t("Differential backup")}</option><option value="INCREMENTAL">{t("Incremental backup")}</option></Select></Field>
      <div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setCreateOpen(false)}>{t("Cancel")}</Button><Button disabled={busy} onClick={() => void runBackup()}>{busy ? t("Starting...") : t("Start backup")}</Button></div>
    </Dialog>}

    {settingsOpen && <Dialog title={t("Backup settings")} description={t("Set the automatic backup schedule and retention period.")} busy={busy} onClose={() => !busy && setSettingsOpen(false)}>
      <div className="platform-backups__settings-tabs" role="tablist" aria-label={t("Backup settings")}>
        <button type="button" role="tab" aria-selected={settingsTab === "backup"} onClick={() => setSettingsTab("backup")}>{t("Create Backup Setting")}</button>
        <button type="button" role="tab" aria-selected={settingsTab === "removal"} onClick={() => setSettingsTab("removal")}>{t("Backup File Remove Setting")}</button>
      </div>
      {settingsTab === "backup" ? <>
        <label className="platform-backups__toggle"><input type="checkbox" checked={settings.enabled} onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })} />{t("Enable scheduled backups")}</label>
        <Field id="backup-full-day" label={t("Full backup day")}><Select value={settings.fullDayOfWeek} onChange={(event) => setSettings({ ...settings, fullDayOfWeek: Number(event.target.value) })}>{[t("Sunday"),t("Monday"),t("Tuesday"),t("Wednesday"),t("Thursday"),t("Friday"),t("Saturday")].map((day, index) => <option value={index} key={day}>{day}</option>)}</Select></Field>
        <Field id="backup-hour" label={t("Backup time (UTC hour)")}><Input type="number" min={0} max={23} value={settings.scheduleHourUtc} onChange={(event) => setSettings({ ...settings, scheduleHourUtc: Number(event.target.value) })} /></Field>
      </> : <>
        <label className="platform-backups__toggle"><input type="checkbox" checked={settings.autoPurge} onChange={(event) => setSettings({ ...settings, autoPurge: event.target.checked })} />{t("Auto-remove expired backups")}</label>
        <Field id="backup-retention" label={t("Keep backups for (days)")}><Input type="number" min={1} max={3650} value={settings.retentionDays} onChange={(event) => setSettings({ ...settings, retentionDays: Number(event.target.value) })} /></Field>
      </>}
      <div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setSettingsOpen(false)}>{t("Cancel")}</Button><Button disabled={busy} onClick={() => void saveSettings()}>{t("Save settings")}</Button></div>
    </Dialog>}

    {restoreOpen && <Dialog title={t("Recover platform data")} description={t("Select a time, review the recovery point, then submit it for a second administrator to approve.")} busy={busy} onClose={() => !busy && setRestoreOpen(false)}>
      <Field id="recovery-target" label={t("Recover to this time")}><Input type="datetime-local" value={restoreTarget} onChange={(event) => { setRestoreTarget(event.target.value); setPreview(null); }} /></Field>
      <div className="ui-dialog-footer"><Button variant="secondary" disabled={busy || !restoreTarget} onClick={() => void previewRecovery()}>{t("Check recovery time")}</Button></div>
      {preview && <Notice tone={preview.reachable ? "success" : "error"}>{preview.reachable ? t("Recovery is available from backup {backup}.", { backup: preview.baseBackup ?? "" }) : t(preview.reason ?? "This time cannot be recovered.")}</Notice>}
      {preview?.reachable && <><Field id="recovery-reason" label={t("Reason for recovery")}><Input value={restoreReason} onChange={(event) => setRestoreReason(event.target.value)} maxLength={500} /></Field><div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setRestoreOpen(false)}>{t("Cancel")}</Button><Button disabled={busy || restoreReason.trim().length < 3} onClick={() => void stageRecovery()}>{t("Stage for review")}</Button></div></>}
    </Dialog>}

    {rejecting && <Dialog title={t("Reject recovery request")} busy={busy} onClose={() => !busy && setRejecting(null)}><Field id="reject-reason" label={t("Reason")}><Input value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} maxLength={500} /></Field><div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setRejecting(null)}>{t("Cancel")}</Button><Button disabled={busy || rejectReason.trim().length < 3} onClick={() => void reviewAction(rejecting, "reject", { reason: rejectReason })}>{t("Reject")}</Button></div></Dialog>}
    {confirmApply && <Dialog title={t("Apply recovery")} description={t("This replaces current application data with the reviewed recovery point. Maintenance remains active afterward.")} busy={busy} onClose={() => !busy && setConfirmApply(null)}><div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setConfirmApply(null)}>{t("Cancel")}</Button><Button disabled={busy} onClick={() => void reviewAction(confirmApply, "promote")}>{t("Apply recovery")}</Button></div></Dialog>}
  </div>;
}
