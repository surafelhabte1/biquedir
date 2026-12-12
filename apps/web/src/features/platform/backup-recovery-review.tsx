"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, DataTable, Notice, SectionCard, StatusBadge } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { useT } from "../../i18n/client";

type TableDifference = { table: string; currentRows: number; restoredRows: number; difference: number };
type RowLevelDifference = { table: string; primaryKey: string[]; addedCount: number; removedCount: number; added: string[]; removed: string[]; truncated: boolean; unavailable?: boolean };
type Recovery = {
  restoreId: string;
  targetTimestamp: string;
  status: string;
  requestedBy: string;
  approvedBy: string | null;
  reason: string;
  rejectedReason: string | null;
  startedAt: string;
  completedAt: string | null;
  error: string | null;
  canCancel: boolean;
  canApprove: boolean;
  canApply: boolean;
  diffReport: {
    baseBackup?: string | null;
    recoveryWindow?: { earliest: string | null; latest: string | null } | null;
    tablesCompared?: number;
    tablesWithRowCountDifferences?: number;
    differences?: TableDifference[];
    rowLevel?: RowLevelDifference[];
  } | null;
};

function formatDate(value: string | null | undefined, locale: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function recoveryStatusLabel(status: string, t: ReturnType<typeof useT>) {
  const labels: Record<string, string> = {
    STAGING: "Preparing recovery",
    IN_PROGRESS: "In progress",
    AWAITING_APPROVAL: "Waiting for approval",
    APPROVED: "Approved",
    APPLYING: "Applying recovery",
    COMPLETED: "Completed",
    REJECTED: "Canceled",
    FAILED: "Failed",
  };
  return t(labels[status] ?? status);
}

function phaseState(status: string, index: number) {
  if (status === "FAILED") return index === 0 ? "failed" : "pending";
  if (status === "REJECTED") return index === 0 ? "complete" : index === 1 ? "rejected" : "pending";
  const active = status === "STAGING" || status === "IN_PROGRESS" ? 0
    : status === "AWAITING_APPROVAL" ? 1
    : status === "APPROVED" || status === "APPLYING" ? 2
    : status === "COMPLETED" ? 3 : 0;
  return index < active ? "complete" : index === active ? "current" : "pending";
}

async function responseError(response: Response, fallback: string) {
  const value = await response.json().catch(() => null) as { message?: unknown } | null;
  return typeof value?.message === "string" ? value.message : fallback;
}

export function BackupRecoveryReview({ restoreId }: { restoreId: string }) {
  const t = useT();
  const router = useRouter();
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmApply, setConfirmApply] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/platform/backups/recovery/${encodeURIComponent(restoreId)}`, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(await responseError(response, t("Unable to load recovery review.")));
      setRecovery(await response.json() as Recovery);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Unable to load recovery review."));
    } finally { if (!quiet) setLoading(false); }
  }, [restoreId, t]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!recovery || !["STAGING", "IN_PROGRESS", "APPLYING"].includes(recovery.status)) return;
    const timer = window.setInterval(() => void load(true), 4000);
    return () => window.clearInterval(timer);
  }, [load, recovery?.status, recovery]);

  async function act(action: "approve" | "promote" | "cancel") {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/platform/backups/recovery/${encodeURIComponent(restoreId)}/${action}`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!response.ok) throw new Error(await responseError(response, t("The recovery action failed.")));
      setConfirmApply(false);
      if (action === "cancel") {
        router.replace("/platform/backups");
        return;
      }
      if (action === "promote") {
        router.replace("/platform/backups");
        return;
      }
      setNotice(action === "approve" ? t("Recovery approved.") : "");
      await load(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("The recovery action failed."));
    } finally { setBusy(false); }
  }

  const differences = recovery?.diffReport?.differences ?? [];
  const isStaging = recovery && ["STAGING", "IN_PROGRESS"].includes(recovery.status);
  const canCancel = recovery?.canCancel ?? false;

  return <div className="ui-workflow platform-backups platform-backup-review">
    <div className="platform-backup-review__header">
      <div><h2>{t("Recovery review")}</h2></div>
      <Button variant="secondary" onClick={() => router.push("/platform/backups")}>{t("Backup list")}</Button>
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success">{notice}</Notice>}
    {loading && !recovery ? <p className="ui-muted">{t("Loading recovery review...")}</p> : recovery && <>
      {!(["FAILED", "REJECTED"].includes(recovery.status)) && <ol className="platform-backup-review__steps" aria-label={t("Recovery progress")}>
        {["Staged", "Approved", "Applied"].map((label, index) => {
          const state = phaseState(recovery.status, index);
          return <li key={label} data-state={state}>
            <span className="platform-backup-review__step-number">{state === "complete" ? <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10 4 4 8-8" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" /></svg> : index + 1}</span>
            <strong>{t(label)}</strong>
          </li>;
      })}</ol>}
      <SectionCard className="platform-backup-review__summary">
        <div className="platform-backup-review__summary-heading"><div><h3>{t("Recovery point")}</h3><strong>{formatDate(recovery.targetTimestamp, t.locale)}</strong></div><StatusBadge status={recovery.status} label={recoveryStatusLabel(recovery.status, t)} /></div>
        <dl>
          <div><dt>{t("Base backup")}</dt><dd>{recovery.diffReport?.baseBackup ?? "—"}</dd></div>
          <div><dt>{t("Requested")}</dt><dd>{formatDate(recovery.startedAt, t.locale)}</dd></div>
          <div><dt>{t("Reason")}</dt><dd>{recovery.reason}</dd></div>
          {recovery.rejectedReason && <div><dt>{t("Rejection reason")}</dt><dd>{recovery.rejectedReason}</dd></div>}
        </dl>
        {recovery.error && <Notice tone="error">{recovery.error}</Notice>}
      </SectionCard>

      <SectionCard className="platform-backup-review__diff">
        <div className="platform-backup-review__diff-heading"><h3>{t("Data comparison")}</h3>{!isStaging && <span>{t("{changed} changed tables of {total}", { changed: recovery.diffReport?.tablesWithRowCountDifferences ?? differences.length, total: recovery.diffReport?.tablesCompared ?? 0 })}</span>}</div>
        {isStaging ? <div className="platform-backup-review__staging" role="status"><span className="platform-backup-review__spinner" aria-hidden="true" /><StatusBadge status="IN_PROGRESS" label={t("Preparing recovery")} /></div> : differences.length === 0 ? <StatusBadge status="READY" label={t("No row-count differences")} /> : <DataTable caption={t("Recovery data comparison")}><thead><tr><th>{t("Table")}</th><th>{t("Current rows")}</th><th>{t("Recovered rows")}</th><th>{t("Difference")}</th></tr></thead><tbody>{differences.map((item) => <tr key={item.table}><td className="platform-backups__name">{item.table}</td><td>{item.currentRows.toLocaleString()}</td><td>{item.restoredRows.toLocaleString()}</td><td className={item.difference < 0 ? "platform-backup-review__decrease" : "platform-backup-review__increase"}>{item.difference > 0 ? `+${item.difference.toLocaleString()}` : item.difference.toLocaleString()}</td></tr>)}</tbody></DataTable>}
        {["STAGING", "AWAITING_APPROVAL"].includes(recovery.status) && <div className="platform-backup-review__actions-inline">
          {canCancel && <Button variant="secondary" disabled={busy} onClick={() => setConfirmCancel(true)}>{t("Cancel recovery")}</Button>}
          {recovery.canApprove && <Button disabled={busy} onClick={() => void act("approve")}>{t("Approve and proceed")}</Button>}
        </div>}
      </SectionCard>

      {!isStaging && (recovery.diffReport?.rowLevel?.length ?? 0) > 0 && <SectionCard className="platform-backup-review__row-diff">
        <h3>{t("Exact row changes")}</h3>
        <div className="platform-backup-review__row-diff-list">{recovery.diffReport!.rowLevel!.map((item) => <details key={item.table} open={recovery.status === "AWAITING_APPROVAL"}>
          <summary><span>{item.table}</span><small>{item.primaryKey.length ? `${t("Key")}: ${item.primaryKey.join(", ")}` : t("Primary key unavailable")}</small><StatusBadge status={item.unavailable ? "PENDING" : item.truncated ? "READY" : "COMPLETED"} label={item.unavailable ? t("Details unavailable") : item.truncated && !item.addedCount && !item.removedCount ? t("Count only") : t("{added} added · {removed} removed", { added: item.addedCount, removed: item.removedCount })} /></summary>
          {item.unavailable ? <span className="ui-muted">{t("Details unavailable")}</span> : item.truncated && !item.addedCount && !item.removedCount ? <span className="ui-muted">{t("Count only")}</span> : <div className="platform-backup-review__keys">
            <div><strong>{t("Rows restored")} ({item.addedCount})</strong>{item.added.length ? <ul>{item.added.map((key) => <li key={key}><code>{key}</code></li>)}</ul> : <p className="ui-muted">{t("None")}</p>}</div>
            <div><strong>{t("Rows removed")} ({item.removedCount})</strong>{item.removed.length ? <ul>{item.removed.map((key) => <li key={key}><code>{key}</code></li>)}</ul> : <p className="ui-muted">{t("None")}</p>}</div>
            {item.truncated && <p className="ui-muted">{t("Only the first {count} keys per change are shown.", { count: 100 })}</p>}
          </div>}
        </details>)}</div>
      </SectionCard>}

      {recovery.status === "APPROVED" && <SectionCard className="platform-backup-review__actions">
        {!confirmApply ? <div>
          {canCancel && <Button variant="secondary" disabled={busy} onClick={() => setConfirmCancel(true)}>{t("Cancel recovery")}</Button>}
          {recovery.canApply && <Button variant="danger" disabled={busy} onClick={() => setConfirmApply(true)}>{t("Apply recovery")}</Button>}
        </div> : <div className="platform-backup-review__final-check">
          <strong>{t("This replaces the current database.")}</strong>
          <div><Button variant="secondary" disabled={busy} onClick={() => setConfirmApply(false)}>{t("Back")}</Button><Button variant="danger" disabled={busy} onClick={() => void act("promote")}>{t("Confirm apply")}</Button></div>
        </div>}
      </SectionCard>}
      {["REJECTED", "FAILED"].includes(recovery.status) && <div><Button variant="secondary" onClick={() => router.push("/platform/backups")}>{t("Backup list")}</Button></div>}
      {confirmCancel && <Dialog title={t("Cancel recovery?")} description={t("The staged files and recovery request will be removed.")} busy={busy} onClose={() => !busy && setConfirmCancel(false)}>
        <div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => setConfirmCancel(false)}>{t("Keep recovery")}</Button><Button variant="danger" disabled={busy} onClick={() => void act("cancel")}>{busy ? t("Canceling...") : t("Cancel recovery")}</Button></div>
      </Dialog>}
    </>}

  </div>;
}
