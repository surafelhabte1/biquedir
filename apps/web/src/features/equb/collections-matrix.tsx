"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  EqubCollectionMatrix, EqubCollectionCell, EqubCollectionCellDetail, EqubSavingPenalty,
} from "../../../../../packages/contracts/src/equb/index";
import {
  Button, SectionCard, StatusBadge, DataTable, Notice, EmptyState, LoadingState,
  Field, Input, Select, DirectoryToolbar, EvidenceUpload,
} from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { evidenceHint, isTransfer, paymentMethodLabel, paymentMethodOptions } from "../../lib/payment-methods";
import { equbRequest } from "./request";

/** Shares are stored as decimals but read far better as the fraction people agreed on. */
export function formatShare(value: number) {
  const named: Array<[number, string]> = [
    [1, "full"], [0.5, "1/2"], [0.3333, "1/3"], [0.6667, "2/3"],
    [0.25, "1/4"], [0.75, "3/4"], [0.2, "1/5"], [0.125, "1/8"],
  ];
  const match = named.find(([amount]) => Math.abs(value - amount) < 0.005);
  return match ? match[1] : String(value);
}

const CELL_TONE: Record<string, { bg: string; fg: string; label: string }> = {
  PAID: { bg: "#dcfce7", fg: "#166534", label: "Paid" },
  PARTIALLY_PAID: { bg: "#fef9c3", fg: "#854d0e", label: "Partial" },
  MISSED: { bg: "#fee2e2", fg: "#991b1b", label: "Missed" },
  PENDING: { bg: "#f1f5f9", fg: "#475569", label: "Pending" },
  // The member reported this one, so it waits on the Approvals tab rather than collection.
  IN_REVIEW: { bg: "#ede9fe", fg: "#5b21b6", label: "In review" },
  // A prompt to collect, shown only on the round being collected now.
  ADD: { bg: "#e0f2fe", fg: "#075985", label: "+ Add" },
};

/**
 * A missed round keeps saying Missed because a penalty attaches to it; it is a
 * settled fact, not an outstanding task. Add only prompts the current round when
 * nothing has been paid and nothing is awaiting approval.
 */
function cellTone(cell: EqubCollectionCell, isCurrentRound: boolean) {
  if (cell.hasPendingRequest) return CELL_TONE.IN_REVIEW;
  if (isCurrentRound && cell.status === "PENDING") return CELL_TONE.ADD;
  return CELL_TONE[cell.status] ?? CELL_TONE.PENDING;
}

const HEAD_CELL: React.CSSProperties = {
  padding: "0.55rem 0.75rem", whiteSpace: "nowrap", fontWeight: 600,
  background: "var(--ui-surface-muted, #f3f4f6)",
  borderBottom: "1px solid var(--ui-border, #e5e7eb)",
};
const BODY_CELL: React.CSSProperties = {
  borderBottom: "1px solid var(--ui-border, #e5e7eb)",
};

export function CollectionsMatrix({ path, tenantId, canRecord, onChanged }: {
  path: string; tenantId: string; canRecord: boolean; onChanged: () => void;
}) {
  const [matrix, setMatrix] = useState<EqubCollectionMatrix>();
  const [openCell, setOpenCell] = useState<string>();
  const [search, setSearch] = useState("");
  const [standing, setStanding] = useState("ALL");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(""), [success, setSuccess] = useState("");
  const lock = useRef(false);

  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { await work(); }
    catch (e) { setError(e instanceof Error ? e.message : "We couldn't load the saving records."); }
    finally { lock.current = false; setPending(false); }
  }

  async function load() { setMatrix(await equbRequest<EqubCollectionMatrix>(`${path}/matrix`)); }
  useEffect(() => { void run(() => load()); }, [path]);

  function money(value?: string, currency = matrix?.currency ?? "ETB") {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 0 })
      .format(Number(value ?? 0));
  }

  async function openRecords() {
    await run(async () => {
      await equbRequest(`${path}/rounds`, {});
      setSuccess("Saving records opened.");
      await load(); onChanged();
    });
  }

  // The latest round whose due date has passed, marked in the header so the
  // collector can tell at a glance which round they are collecting for now.
  const today = new Date().toISOString().slice(0, 10);
  const currentRound = (matrix?.rounds ?? [])
    .filter(round => round.dueDate && round.dueDate <= today)
    .reduce<number | undefined>((latest, round) => round.roundNo, undefined)
    ?? matrix?.rounds[0]?.roundNo;

  const term = search.trim().toLowerCase();
  const visible = (matrix?.rows ?? []).filter(row => {
    if (term && !(
      (row.personName ?? "").toLowerCase().includes(term)
      || (row.phone ?? "").toLowerCase().includes(term)
      || String(row.participationNo).includes(term)
    )) return false;
    const owed = Number(row.outstandingAmount) + Number(row.penaltyOutstanding);
    if (standing === "OUTSTANDING") return owed > 0;
    if (standing === "SETTLED") return owed === 0 && row.cells.length > 0;
    if (standing === "MISSED") return row.cells.some(cell => cell.status === "MISSED");
    return true;
  });

  return <div aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(() => load())}>Try again</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}

    <SectionCard
      title="Saving records"
      actions={canRecord && matrix && !matrix.roundsGenerated && (
        <Button disabled={pending} onClick={() => void openRecords()}>Open saving records</Button>
      )}
    >
      {!matrix ? !error && <LoadingState label="Loading saving records..." />
        : !matrix.roundsGenerated ? <EmptyState title="No saving records yet">
            Open the records to start collecting.
          </EmptyState>
        : !matrix.rows.length ? <EmptyState title="No members enrolled" />
        : <>
          <DirectoryToolbar
            search={search} onSearchChange={setSearch}
            searchPlaceholder="Search member or position"
            filters={[{
              id: "matrix-standing", label: "Standing", value: standing, onChange: setStanding,
              options: [
                { value: "OUTSTANDING", label: "Owes money" },
                { value: "SETTLED", label: "Fully paid" },
                { value: "MISSED", label: "Has missed rounds" },
              ],
            }]}
            onClearFilters={() => { setSearch(""); setStanding("ALL"); }}
            idPrefix="equb-matrix"
          />
          {!visible.length ? <EmptyState
            title="No members match"
            action={<Button variant="secondary" onClick={() => { setSearch(""); setStanding("ALL"); }}>Clear filters</Button>}
          /> : <div style={{ overflowX: "auto", border: "1px solid var(--ui-border, #e5e7eb)", borderRadius: "0.5rem" }}>
            <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "max-content", minWidth: "100%", fontSize: "0.875rem" }}>
              <caption className="ui-visually-hidden">Saving records by member and round</caption>
              <thead>
                <tr>
                  <th scope="col" style={{
                    ...HEAD_CELL, position: "sticky", left: 0, zIndex: 2, textAlign: "left",
                    borderRight: "1px solid var(--ui-border, #e5e7eb)",
                  }}>Position</th>
                  {matrix.rounds.map(round => (
                    <th key={round.roundNo} scope="col" style={{
                      ...HEAD_CELL, textAlign: "center",
                      ...(round.roundNo === currentRound
                        ? { background: "var(--ui-selected, #e0e7ff)", color: "var(--ui-primary, #3730a3)" }
                        : {}),
                    }}>
                      <div>Round {round.roundNo}</div>
                      {round.dueDate && (
                        <div style={{ fontWeight: 400, fontSize: "0.75rem", opacity: 0.75 }}>
                          {formatDate(round.dueDate)}
                        </div>
                      )}
                    </th>
                  ))}
                  <th scope="col" style={{
                    ...HEAD_CELL, textAlign: "right",
                    borderLeft: "1px solid var(--ui-border, #e5e7eb)",
                  }}>Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(row => {
                  const byRound = new Map<number, EqubCollectionCell>();
                  for (const cell of row.cells) if (cell.roundNo != null) byRound.set(cell.roundNo, cell);
                  const owed = Number(row.outstandingAmount) + Number(row.penaltyOutstanding);
                  return <tr key={row.cycleParticipationId}>
                    <th scope="row" style={{
                      ...BODY_CELL, position: "sticky", left: 0, zIndex: 1, textAlign: "left",
                      fontWeight: 500, padding: "0.5rem 0.75rem", whiteSpace: "nowrap",
                      background: "var(--ui-surface, #fff)",
                      borderRight: "1px solid var(--ui-border, #e5e7eb)",
                    }}>
                      Position {String(row.participationNo).padStart(2, "0")}
                      {row.holderCount > 1 && (
                        <span style={{ fontWeight: 400, color: "var(--ui-muted, #6b7280)" }}> · shared by {row.holderCount}</span>
                      )}
                    </th>
                    {matrix.rounds.map(round => {
                      const cell = byRound.get(round.roundNo);
                      if (!cell) return <td key={round.roundNo} style={{ ...BODY_CELL, padding: "0.4rem", textAlign: "center", color: "var(--ui-muted, #6b7280)" }}>—</td>;
                      const look = cellTone(cell, round.roundNo === currentRound);
                      const isAdd = look === CELL_TONE.ADD;
                      return <td key={round.roundNo} style={{ ...BODY_CELL, padding: "0.3rem", textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => setOpenCell(cell.obligationId)}
                          style={{
                            display: "block", width: "100%", minWidth: "5.5rem", padding: "0.4rem 0.5rem",
                            border: isAdd ? "1px solid currentColor" : 0,
                            borderRadius: "0.35rem", cursor: "pointer",
                            background: look.bg, color: look.fg, font: "inherit",
                            fontSize: "0.8rem", fontWeight: isAdd ? 600 : 500,
                          }}
                        >
                          {look.label}{Number(cell.penaltyOutstanding) > 0 && " ⚠"}
                        </button>
                      </td>;
                    })}
                    <td style={{
                      ...BODY_CELL, padding: "0.5rem 0.75rem", textAlign: "right", whiteSpace: "nowrap",
                      borderLeft: "1px solid var(--ui-border, #e5e7eb)",
                      color: owed > 0 ? "var(--ui-error, #b91c1c)" : undefined,
                    }}>{money(String(owed), matrix.currency)}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>}
        </>}
    </SectionCard>

    {openCell && <CellDialog
      path={path} tenantId={tenantId} obligationId={openCell} canRecord={canRecord}
      onClose={() => setOpenCell(undefined)}
      onSaved={message => { setSuccess(message); setOpenCell(undefined); void run(() => load()); onChanged(); }}
    />}
  </div>;
}

function CellDialog({ path, tenantId, obligationId, canRecord, onClose, onSaved }: {
  path: string; tenantId: string; obligationId: string; canRecord: boolean;
  onClose: () => void; onSaved: (message: string) => void;
}) {
  const [detail, setDetail] = useState<EqubCollectionCellDetail>();
  const [action, setAction] = useState<"none" | "record" | "penalty" | "missed">("none");
  const [method, setMethod] = useState<string>("CASH");
  const [evidenceFileId, setEvidenceFileId] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  useEffect(() => {
    void (async () => {
      try {
        setDetail(await equbRequest<EqubCollectionCellDetail>(`${path}/obligations/${encodeURIComponent(obligationId)}`));
      } catch (e) {
        setError(e instanceof Error ? e.message : "We couldn't load this record.");
      }
    })();
  }, [path, obligationId]);

  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { await work(); }
    catch (e) { setError(e instanceof Error ? e.message : "We couldn't complete this action."); }
    finally { lock.current = false; setPending(false); }
  }

  function money(value?: string, currency = detail?.currency ?? "ETB") {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 0 })
      .format(Number(value ?? 0));
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const data = new FormData(event.currentTarget);
    const amount = String(data.get("amount") ?? "").trim();
    if (!amount || Number(amount) <= 0) { setError("Enter the amount received."); return; }
    await run(async () => {
      await equbRequest(`${path}/payments`, {
        cycleParticipationId: detail.cycleParticipationId,
        paymentMethod: method,
        paidAt: String(data.get("paidAt") ?? ""),
        ...(String(data.get("externalReference") ?? "").trim() ? { externalReference: String(data.get("externalReference")).trim() } : {}),
        ...(evidenceFileId ? { evidenceFileId } : {}),
        allocations: [{ obligationId: String(data.get("target") ?? detail.obligationId), amount }],
      });
      onSaved("Payment recorded.");
    });
  }

  async function addPenalty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const data = new FormData(event.currentTarget);
    const amount = String(data.get("amount") ?? "").trim();
    const reason = String(data.get("reason") ?? "").trim();
    if (!reason) { setError("Give a reason for the penalty."); return; }
    await run(async () => {
      await equbRequest(`${path}/obligations/${encodeURIComponent(detail.obligationId)}/penalties`, {
        ...(amount ? { amount } : {}), reason,
      });
      onSaved("Penalty added.");
    });
  }

  async function markMissed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    await run(async () => {
      await equbRequest(`${path}/missed`, { obligationIds: [detail.obligationId], ...(reason ? { reason } : {}) }, "PUT");
      onSaved("Round marked as missed.");
    });
  }

  async function waive(penalty: EqubSavingPenalty) {
    const reason = window.prompt("Why is this penalty being waived?")?.trim();
    if (!reason) return;
    await run(async () => {
      await equbRequest(`${path}/penalties/${encodeURIComponent(penalty.savingPenaltyId)}/waive`, { reason }, "PUT");
      onSaved("Penalty waived.");
    });
  }

  const unpaidPenalties = (detail?.penalties ?? []).filter(p => Number(p.outstandingAmount) > 0);
  const hasPenalty = !!detail && Number(detail.penaltyAmount) > 0;
  const partiallyPaid = !!detail && Number(detail.receivedAmount) > 0 && Number(detail.outstandingAmount) > 0;

  return <Dialog
    title={detail ? `${detail.personName ?? "Member"} · Round ${detail.roundNo ?? "—"}` : "Saving record"}
    description={detail
      ? `Position ${String(detail.participationNo).padStart(2, "0")}${detail.dueDate ? ` · due ${formatDate(detail.dueDate)}` : ""}`
      : undefined}
    busy={pending}
    onClose={onClose}
  >
    {error && <Notice tone="error">{error}</Notice>}
    {!detail ? <LoadingState label="Loading record..." /> : <>

      <dl className="ui-config-grid">
        <div><dt>Status</dt><dd><StatusBadge status={detail.status} /></dd></div>
        {detail.holders.length > 1 && (
          <div style={{ gridColumn: "1 / -1" }}><dt>Shared by</dt><dd>
            {detail.holders.map((h, i) => (
              <div key={i}>{h.personName ?? "Unknown"} · {formatShare(h.share)}{h.isHolder && " (holder)"}</div>
            ))}
          </dd></div>
        )}
        <div><dt>Expected</dt><dd>{money(detail.expectedAmount)}</dd></div>
        <div><dt>Received</dt><dd>{money(detail.receivedAmount)}</dd></div>
        <div><dt>Outstanding</dt><dd>{money(detail.outstandingAmount)}</dd></div>
        {hasPenalty && <>
          <div><dt>Penalty</dt><dd>{money(detail.penaltyAmount)}</dd></div>
          <div><dt>Total owed</dt><dd><strong>{money(detail.totalOutstanding)}</strong></dd></div>
        </>}
      </dl>

      {canRecord && action === "none" && <div className="ui-actions" style={{ flexWrap: "wrap", gap: "0.5rem", marginTop: "1.25rem" }}>
        {(Number(detail.outstandingAmount) > 0 || unpaidPenalties.length > 0) && (
          <Button type="button" variant="primary" onClick={() => { setAction("record"); setError(""); }}>
            {partiallyPaid ? "Fulfil remaining" : "Add saving"}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={() => { setAction("penalty"); setError(""); }}>Add penalty</Button>
        {Number(detail.receivedAmount) === 0 && detail.status !== "MISSED" && (
          <Button type="button" variant="ghost" onClick={() => { setAction("missed"); setError(""); }}>Mark missed</Button>
        )}
      </div>}

      {action === "record" && <form noValidate onSubmit={recordPayment} style={{ marginTop: "1.25rem" }}>
        {unpaidPenalties.length > 0 && (
          <Field id="cell-target" label="Paying for">
            <Select name="target" defaultValue={Number(detail.outstandingAmount) > 0 ? detail.obligationId : unpaidPenalties[0].savingPenaltyId} disabled={pending}>
              {Number(detail.outstandingAmount) > 0 && (
                <option value={detail.obligationId}>Saving · {money(detail.outstandingAmount)} left</option>
              )}
              {unpaidPenalties.map(p => (
                <option key={p.savingPenaltyId} value={p.savingPenaltyId}>Penalty · {money(p.outstandingAmount)} left</option>
              ))}
            </Select>
          </Field>
        )}
        <Field id="cell-amount" label="Amount received">
          <Input name="amount" type="number" required min={0.01} step={0.01} defaultValue={detail.outstandingAmount} disabled={pending} autoFocus />
        </Field>
        <Field id="cell-method" label="Payment method">
          <Select name="paymentMethod" value={method} onChange={e => setMethod(e.target.value)} disabled={pending}>
            {paymentMethodOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        <Field id="cell-paid-at" label="Payment date">
          <Input name="paidAt" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} disabled={pending} />
        </Field>
        {/* Cash is handed over in person, so it carries neither a transaction id nor evidence. */}
        {isTransfer(method) && <>
          <Field id="cell-reference" label="Transaction ID">
            <Input name="externalReference" required maxLength={200} disabled={pending} />
          </Field>
          <EvidenceUpload
            id="cell-evidence" tenantId={tenantId} hint={evidenceHint(method)}
            value={evidenceFileId} disabled={pending}
            onChange={fileId => setEvidenceFileId(fileId)}
          />
        </>}
        <div className="ui-dialog-footer">
          <Button variant="secondary" type="button" disabled={pending} onClick={() => { setAction("none"); setError(""); }}>Back</Button>
          <Button disabled={pending}>{pending ? "Recording..." : "Record payment"}</Button>
        </div>
      </form>}

      {action === "penalty" && <form noValidate onSubmit={addPenalty} style={{ marginTop: "1.25rem" }}>
        <Field
          id="cell-penalty-amount" label="Penalty amount" optional
          hint={detail.suggestedPenalty ? `Leave blank to use this cycle's rule (${money(detail.suggestedPenalty)}).` : undefined}
        >
          <Input name="amount" type="number" min={0.01} step={0.01} defaultValue={detail.suggestedPenalty ?? ""} disabled={pending} autoFocus />
        </Field>
        <Field id="cell-penalty-reason" label="Reason">
          <Input name="reason" required maxLength={500} disabled={pending} />
        </Field>
        <div className="ui-dialog-footer">
          <Button variant="secondary" type="button" disabled={pending} onClick={() => { setAction("none"); setError(""); }}>Back</Button>
          <Button disabled={pending}>{pending ? "Adding..." : "Add penalty"}</Button>
        </div>
      </form>}

      {action === "missed" && <form noValidate onSubmit={markMissed} style={{ marginTop: "1.25rem" }}>
        <Field id="cell-missed-reason" label="Reason" optional>
          <Input name="reason" maxLength={500} disabled={pending} autoFocus />
        </Field>
        <div className="ui-dialog-footer">
          <Button variant="secondary" type="button" disabled={pending} onClick={() => { setAction("none"); setError(""); }}>Back</Button>
          <Button disabled={pending}>{pending ? "Saving..." : "Mark missed"}</Button>
        </div>
      </form>}

      {!!detail.penalties.length && <div style={{ marginTop: "1.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>Penalties</h4>
        <DataTable caption="Penalties on this record">
          <thead><tr>
            <th scope="col">Amount</th><th scope="col">Reason</th><th scope="col">Status</th><th scope="col">Actions</th>
          </tr></thead>
          <tbody>
            {detail.penalties.map(p => (
              <tr key={p.savingPenaltyId}>
                <td>{money(p.amount, p.currency)}</td>
                <td>{p.reason}</td>
                <td><StatusBadge status={p.status} /></td>
                <td>
                  {canRecord && p.status !== "WAIVED" && Number(p.paidAmount) === 0 && (
                    <Button type="button" variant="ghost" disabled={pending} onClick={() => void waive(p)}>Waive</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>}

      {!!detail.payments.length && <div style={{ marginTop: "1.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>Payments</h4>
        <DataTable caption="Payments against this record">
          <thead><tr>
            <th scope="col">Date</th><th scope="col">Amount</th><th scope="col">Method</th>
            <th scope="col">Reference</th><th scope="col">Evidence</th>
          </tr></thead>
          <tbody>
            {detail.payments.map(p => (
              <tr key={p.paymentId}>
                <td>{formatDate(p.paidAt)}</td>
                <td>{money(p.amount, p.currency)}</td>
                <td>{paymentMethodLabel(p.paymentMethod)}</td>
                <td>{p.externalReference ?? "—"}</td>
                <td>{p.evidenceFileId
                  ? <a href={`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(p.evidenceFileId)}`} target="_blank" rel="noreferrer noopener">Open</a>
                  : p.evidenceUrl
                    ? <a href={p.evidenceUrl} target="_blank" rel="noreferrer noopener">Open</a>
                    : "—"}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>}

      {action === "none" && <div className="ui-dialog-footer" style={{ marginTop: "1rem" }}>
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>}
    </>}
  </Dialog>;
}
