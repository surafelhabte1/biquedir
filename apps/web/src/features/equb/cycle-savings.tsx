"use client";
import { useEffect, useRef, useState } from "react";
import type { EqubCycle, EqubSavingPayment, EqubSavingRequest } from "../../../../../packages/contracts/src/equb/index";
import { Button, SectionCard, StatusBadge, DataTable, Notice, EmptyState, LoadingState, Field, Input } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { paymentMethodLabel } from "../../lib/payment-methods";
import { equbRequest } from "./request";
import { CollectionsMatrix } from "./collections-matrix";


export function CycleSavings({ tenantId, workspaceId, cycle, actions }: {
  tenantId: string; workspaceId: string; cycle: EqubCycle; actions: string[];
}) {
  const path = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}/savings`;
  const [tab, setTab] = useState<"records" | "approvals" | "history">("records");
  const [requests, setRequests] = useState<EqubSavingRequest[]>();
  const [history, setHistory] = useState<EqubSavingPayment[]>();
  const [reviewTarget, setReviewTarget] = useState<EqubSavingRequest>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(""), [dialogError, setDialogError] = useState(""), [success, setSuccess] = useState("");
  const lock = useRef(false);

  const canRecord = actions.includes("EQUB_SAVING_RECORD");

  async function run(work: () => Promise<void>, inDialog = false) {
    if (lock.current) return;
    lock.current = true; setPending(true); inDialog ? setDialogError("") : setError("");
    try { await work(); }
    catch (e) {
      const message = e instanceof Error ? e.message : "We couldn't complete this action.";
      inDialog ? setDialogError(message) : setError(message);
    }
    finally { lock.current = false; setPending(false); }
  }

  async function loadRequests() { setRequests(await equbRequest<EqubSavingRequest[]>(`${path}/requests`)); }
  async function loadHistory() { setHistory(await equbRequest<EqubSavingPayment[]>(`${path}/history`)); }

  useEffect(() => {
    if (tab === "approvals") void run(() => loadRequests());
    if (tab === "history") void run(() => loadHistory());
  }, [tab, path]);

  function money(value?: string, currency = cycle.snapshot.rules.currency) {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(value ?? 0));
  }

  async function review(approved: boolean, note: string) {
    if (!reviewTarget) return;
    await run(async () => {
      await equbRequest(`${path}/requests/${encodeURIComponent(reviewTarget.requestId)}`, {
        approved, ...(note.trim() ? { reviewNote: note.trim() } : {}),
      }, "PUT");
      setReviewTarget(undefined); setDialogError("");
      setSuccess(approved ? "Payment approved and recorded." : "Payment request rejected.");
      await loadRequests(); setHistory(undefined);
    }, true);
  }

  const tabs: Array<[typeof tab, string, number | undefined]> = [
    ["records", "Saving records", undefined],
    ["approvals", "Approvals", requests?.length],
    ["history", "History", undefined],
  ];

  return <div aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(() => tab === "approvals" ? loadRequests() : loadHistory())}>Try again</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}

    <div role="tablist" style={{ display: "flex", gap: "0.25rem", padding: "0.25rem", background: "var(--ui-surface-muted, #f3f4f6)", borderRadius: "0.5rem", marginBottom: "1rem" }}>
      {tabs.map(([id, label, count]) => (
        <Button key={id} type="button" variant={tab === id ? "primary" : "ghost"} style={{ flex: 1 }} onClick={() => setTab(id)}>
          {label}{count ? ` (${count})` : ""}
        </Button>
      ))}
    </div>

    {tab === "records" && <CollectionsMatrix
      path={path} tenantId={tenantId} canRecord={canRecord}
      onChanged={() => { setHistory(undefined); setRequests(undefined); }}
    />}

    {tab === "approvals" && <SectionCard title="Pending member payments">
      {!requests ? !error && <LoadingState label="Loading pending payments..." />
        : requests.length ? <DataTable caption="Pending payments">
          <thead><tr>
            <th scope="col">Member</th><th scope="col">Amount</th><th scope="col">Method</th>
            <th scope="col">Paid on</th><th scope="col">Rounds</th><th scope="col">Actions</th>
          </tr></thead>
          <tbody>
            {requests.map(row => (
              <tr key={row.requestId}>
                <td>
                  {row.submittedByName ?? "Member"}
                  <div style={{ fontSize: "0.8rem", color: "var(--ui-muted, #6b7280)" }}>Position {String(row.participationNo).padStart(2, "0")}</div>
                </td>
                <td>{money(row.amount, row.currency)}</td>
                <td>{paymentMethodLabel(row.paymentMethod)}</td>
                <td>{formatDate(row.paidAt)}</td>
                <td>{row.allocations.map(a => a.roundNo ?? "?").join(", ")}</td>
                <td>
                  <div className="ui-actions">
                    {canRecord && <Button type="button" variant="ghost" onClick={() => { setReviewTarget(row); setDialogError(""); }}>Review</Button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable> : <EmptyState title="Nothing waiting" />}
    </SectionCard>}

    {tab === "history" && <SectionCard title="Recorded savings">
      {!history ? !error && <LoadingState label="Loading payment history..." />
        : history.length ? <DataTable caption="Recorded savings">
          <thead><tr>
            <th scope="col">Paid on</th><th scope="col">Payer</th><th scope="col">Amount</th>
            <th scope="col">Method</th><th scope="col">Rounds</th><th scope="col">Reference</th>
          </tr></thead>
          <tbody>
            {history.map(row => (
              <tr key={row.paymentId}>
                <td>{formatDate(row.paidAt)}</td>
                <td>{row.payerName ?? "—"}</td>
                <td>{money(row.amount, row.currency)}</td>
                <td>{paymentMethodLabel(row.paymentMethod)}</td>
                <td>{row.allocations.map(a => a.roundNo ?? "?").join(", ")}</td>
                <td>{row.externalReference ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </DataTable> : <EmptyState title="No savings recorded yet" />}
    </SectionCard>}

    {reviewTarget && <ReviewDialog
      request={reviewTarget} tenantId={tenantId} pending={pending} error={dialogError}
      money={money} onClose={() => { setReviewTarget(undefined); setDialogError(""); }} onDecide={review}
    />}
  </div>;
}

function ReviewDialog({ request, tenantId, pending, error, money, onClose, onDecide }: {
  request: EqubSavingRequest; tenantId: string; pending: boolean; error: string;
  money: (value?: string, currency?: string) => string;
  onClose: () => void; onDecide: (approved: boolean, note: string) => void;
}) {
  const [note, setNote] = useState("");
  return <Dialog
    title="Review reported payment"
    description={`${request.submittedByName ?? "Member"} · Position ${String(request.participationNo).padStart(2, "0")}`}
    busy={pending} onClose={onClose}
  >
    {error && <Notice tone="error">{error}</Notice>}
    <dl className="ui-config-grid">
      <div><dt>Amount</dt><dd>{money(request.amount, request.currency)}</dd></div>
      <div><dt>Method</dt><dd>{paymentMethodLabel(request.paymentMethod)}</dd></div>
      <div><dt>Paid on</dt><dd>{formatDate(request.paidAt)}</dd></div>
      <div><dt>Transaction ID</dt><dd>{request.externalReference ?? "—"}</dd></div>
      <div><dt>Evidence</dt><dd>{request.evidenceFileId
        ? <a href={`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(request.evidenceFileId)}`} target="_blank" rel="noreferrer noopener">Open</a>
        : request.evidenceUrl
          ? <a href={request.evidenceUrl} target="_blank" rel="noreferrer noopener">Open</a>
          : "—"}</dd></div>
      <div style={{ gridColumn: "1 / -1" }}><dt>Rounds claimed</dt><dd>
        {request.allocations.map(a => <div key={a.obligationId}>Round {a.roundNo ?? "?"} · {money(a.amount, request.currency)}</div>)}
      </dd></div>
      {request.memberNote && <div style={{ gridColumn: "1 / -1" }}><dt>Member note</dt><dd>{request.memberNote}</dd></div>}
    </dl>
    <Field id="review-note" label="Review note" hint="Shown to the member." optional>
      <Input value={note} maxLength={1000} disabled={pending} onChange={e => setNote(e.target.value)} />
    </Field>
    <div className="ui-dialog-footer">
      <Button variant="secondary" type="button" disabled={pending} onClick={onClose}>Cancel</Button>
      <Button variant="ghost" type="button" disabled={pending} onClick={() => onDecide(false, note)}>{pending ? "Working..." : "Reject"}</Button>
      <Button type="button" disabled={pending} onClick={() => onDecide(true, note)}>{pending ? "Working..." : "Approve and record"}</Button>
    </div>
  </Dialog>;
}
