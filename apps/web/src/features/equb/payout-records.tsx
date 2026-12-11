"use client"; import { useT } from "../../i18n/client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  EqubCycle, PayoutTable, PayoutRow, PayoutDetail, PayoutSignatureSlot,
} from "../../../../../packages/contracts/src/equb/index";
import {
  Button, SectionCard, StatusBadge, DataTable, Notice, EmptyState, LoadingState,
  Field, Input, Select, DirectoryToolbar, EvidenceUpload, ConfirmationDialog,
} from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { evidenceHint, isTransfer, paymentMethodLabel, paymentMethodOptions } from "../../lib/payment-methods";
import { equbRequest } from "./request";
import { equbPath } from "./presentation";
import { SellTurnDialog } from "./sell-turn-dialog";

const DECISION_LABEL: Record<string, string> = {
  DRAWN: "Drawn", SOLD: "Sold", TRANSFERRED: "Transferred",
};

const ROLE_LABEL: Record<string, string> = {
  WINNER: "Winner", CHAIRPERSON: "Chairperson", SECRETARY: "Secretary", COLLECTOR: "Collector", OFFICER: "Officer",
};

export function PayoutRecords({ tenantId, workspaceId, cycle, canManage }: {
  tenantId: string; workspaceId: string; cycle: EqubCycle; canManage: boolean;
}) { const t = useT();
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}`;
  const path = `${base}/payout-records`;
  const [table, setTable] = useState<PayoutTable>();
  const [openId, setOpenId] = useState<string>();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [decisionFilter, setDecisionFilter] = useState("ALL");
  const [exitSettlementId, setExitSettlementId] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(""), [success, setSuccess] = useState("");
  const lock = useRef(false);

  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { await work(); }
    catch (e) { setError(e instanceof Error ? e.message : t("We couldn't load the payout records.")); }
    finally { lock.current = false; setPending(false); }
  }

  async function load() { setTable(await equbRequest<PayoutTable>(path)); }
  useEffect(() => { void run(() => load()); }, [path]);

  function money(value?: string) {
    return new Intl.NumberFormat("en-ET", {
      style: "currency", currency: table?.currency ?? "ETB", maximumFractionDigits: 0,
    }).format(Number(value ?? 0));
  }

  function rowStatus(row: PayoutRow) {
    if (row.finished) {
      const newlyPayable = Math.min(
        Number(row.collectedAmount) - Number(row.paidAmount),
        Number(row.outstandingAmount),
      );
      return newlyPayable > 0 ? "TOP_UP_DUE" : "FINISHED";
    }
    if (Number(row.paidAmount) > 0) return "PART_PAID";
    if (row.requiredSignatureCount > 0 && row.signedCount >= row.requiredSignatureCount) return "READY_TO_PAY";
    return "AWAITING_SIGNATURES";
  }

  const term = search.trim().toLowerCase();
  const filtered = (table?.rows ?? []).filter(row => {
    if (statusFilter !== "ALL" && rowStatus(row) !== statusFilter) return false;
    if (decisionFilter !== "ALL" && row.decision !== decisionFilter) return false;
    if (term) {
      const name = (row.winnerName ?? "").toLowerCase();
      const round = String(row.period);
      const pos = row.winnerPosition ? String(row.winnerPosition) : "";
      const fromName = (row.transferredFromName ?? "").toLowerCase();
      const toName = (row.transferredToName ?? "").toLowerCase();
      if (!name.includes(term) && !round.includes(term) && !pos.includes(term) && !fromName.includes(term) && !toName.includes(term)) {
        return false;
      }
    }
    return true;
  });

  return <div aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(() => load())}>{t("Try again")}</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}

    {!!table?.exitSettlements.length && <SectionCard title={t("Savings to return")}>
      <DataTable caption={t("Savings returned to members who left")}>
        <thead><tr>
          <th scope="col">{t("Member")}</th><th scope="col">{t("Positions")}</th>
          <th scope="col">{t("Amount")}</th><th scope="col">{t("Status")}</th><th scope="col">{t("Action")}</th>
        </tr></thead>
        <tbody>{table.exitSettlements.map(item => <tr key={item.exitSettlementId}>
          <td>{item.memberName}</td>
          <td>{item.positions.join(", ") || "—"}</td>
          <td>{money(item.amount)}</td>
          <td><StatusBadge status={item.status === "DUE" ? "UNPAID" : "PAID"} label={item.status === "DUE" ? t("To return") : t("Paid")} /></td>
          <td>{item.status === "DUE" && canManage
            ? <Button type="button" variant="secondary" disabled={pending} onClick={() => setExitSettlementId(item.exitSettlementId)}>{t("Record payment")}</Button>
            : <span className="ui-muted">{item.status === "DUE" ? t("To return") : item.paidAt ? formatDate(item.paidAt, t.locale) : t("Paid")}</span>}</td>
        </tr>)}</tbody>
      </DataTable>
    </SectionCard>}

    <SectionCard>
      {!table ? !error && <LoadingState label={t("Loading payouts...")} />
        : !table.rows.length ? <EmptyState title={t("No winner payouts yet")}>{t("Draw a winner to open a payout.")}</EmptyState>
        : <>
          <DirectoryToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search winner, round or position"
            filters={[
              {
                id: "payout-status",
                label: t("Status"),
                value: statusFilter,
                onChange: setStatusFilter,
                options: [
                  { value: "TOP_UP_DUE", label: t("Additional payment due") },
                  { value: "FINISHED", label: t("Finished") },
                  { value: "PART_PAID", label: t("Part paid") },
                  { value: "READY_TO_PAY", label: t("Ready to pay") },
                  { value: "AWAITING_SIGNATURES", label: t("Awaiting signatures") },
                ],
              },
              {
                id: "payout-decision",
                label: t("Method"),
                value: decisionFilter,
                onChange: setDecisionFilter,
                options: [
                  { value: "DRAWN", label: t("Drawn") },
                  { value: "SOLD", label: t("Sold") },
                  { value: "TRANSFERRED", label: t("Transferred") },
                ],
              },
            ]}
            onClearFilters={() => { setSearch(""); setStatusFilter("ALL"); setDecisionFilter("ALL"); }}
            idPrefix="equb-payouts"
          />
          {!filtered.length ? (
            <EmptyState
              title={t("Nothing matches")}
              action={<Button variant="secondary" onClick={() => { setSearch(""); setStatusFilter("ALL"); setDecisionFilter("ALL"); }}>{t("Clear filters")}</Button>}
            >
              No payouts match the current search or filter.
            </EmptyState>
          ) : (
            <DataTable caption={t("Payouts by round")}>
              <thead><tr>
                <th scope="col">{t("Round")}</th><th scope="col">{t("Winner")}</th><th scope="col">{t("Pot")}</th>
                <th scope="col">{t("Amount paid")}</th><th scope="col">{t("Status")}</th><th scope="col">{t("Action")}</th>
              </tr></thead>
              <tbody>
                {filtered.map(row => (
                  <tr key={row.payoutId}>
                    <td>{row.period}</td>
                    <td>{row.winnerName ? [row.winnerName, ...row.winnerCoNames].join(", ") : "—"}</td>
                    <td>{money(row.potAmount)}</td>
                    <td>{money(row.paidAmount)}</td>
                    <td><StatusBadge status={rowStatus(row)} /></td>
                    <td>
                      <Button type="button" variant="secondary" onClick={() => setOpenId(row.payoutId)}>{t("Open")}</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          )}
        </>}
    </SectionCard>

    {openId && <PayoutDetailDialog
      base={base} path={path} tenantId={tenantId} workspaceId={workspaceId} cycleId={cycle.equbCycleId}
      payoutId={openId}
      currency={table?.currency ?? "ETB"}
      onClose={() => setOpenId(undefined)}
      onSaved={message => { setSuccess(message); void run(() => load()); }}
    />}
    {exitSettlementId && table && <ExitSettlementPaymentDialog
      settlement={table.exitSettlements.find(item => item.exitSettlementId === exitSettlementId)!}
      currency={table.currency}
      path={path}
      onClose={() => setExitSettlementId(undefined)}
      onPaid={() => { setExitSettlementId(undefined); setSuccess(t("Savings return recorded.")); void run(() => load()); }}
    />}
  </div>;
}

function ExitSettlementPaymentDialog({ settlement, currency, path, onClose, onPaid }: {
  settlement: NonNullable<PayoutTable["exitSettlements"]>[number];
  currency: string;
  path: string;
  onClose: () => void;
  onPaid: () => void;
}) { const t = useT();
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [externalReference, setExternalReference] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      await equbRequest(
        `${path}/exit-settlements/${encodeURIComponent(settlement.exitSettlementId)}/pay`,
        { paymentMethod, externalReference: externalReference.trim() || undefined },
        "POST",
      );
      onPaid();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Could not record the payment."));
    } finally {
      setPending(false);
    }
  }

  return <Dialog title={t("Return savings")} onClose={onClose}>
    <form onSubmit={submit} className="ui-stack">
      {error && <Notice tone="error">{error}</Notice>}
      <p style={{ margin: 0 }}><strong>{settlement.memberName}</strong> · Position{settlement.positions.length === 1 ? "" : "s"} {settlement.positions.join(", ")}</p>
      <p style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700 }}>{new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(settlement.amount))}</p>
      <Field id="exit-return-method" label={t("Payment method")}>
        <Select id="exit-return-method" value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)}>
          {paymentMethodOptions.map(option => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
        </Select>
      </Field>
      <Field id="exit-return-reference" label={t("Reference (optional)")}>
        <Input id="exit-return-reference" value={externalReference} onChange={event => setExternalReference(event.target.value)} maxLength={200} />
      </Field>
      <div className="ui-dialog-footer">
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>{t("Cancel")}</Button>
        <Button type="submit" variant="primary" disabled={pending}>{pending ? t("Saving...") : t("Confirm payment")}</Button>
      </div>
    </form>
  </Dialog>;
}

/** The whole life of one payout: how it was decided, who signed, what was handed over. */
function PayoutDetailDialog({ base, path, tenantId, workspaceId, cycleId, payoutId, currency, onClose, onSaved }: {
  base: string; path: string; tenantId: string; workspaceId: string; cycleId: string; payoutId: string; currency: string;
  onClose: () => void; onSaved: (message: string) => void;
}) { const t = useT();
  const [detail, setDetail] = useState<PayoutDetail>();
  const [action, setAction] = useState<"none" | "pay" | "sell" | "keep">("none");
  const [method, setMethod] = useState("CASH");
  const [evidenceFileId, setEvidenceFileId] = useState<string>();
  const [codes, setCodes] = useState<Array<{ role: string; code: string; label: string }>>();
  const [signing, setSigning] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  async function load() {
    setDetail(await equbRequest<PayoutDetail>(`${path}/${encodeURIComponent(payoutId)}`));
  }
  useEffect(() => {
    void (async () => {
      try { await load(); }
      catch (e) { setError(e instanceof Error ? e.message : t("We couldn't load this payout.")); }
    })();
  }, [path, payoutId]);

  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { await work(); }
    catch (e) { setError(e instanceof Error ? e.message : t("We couldn't complete this action.")); }
    finally { lock.current = false; setPending(false); }
  }

  function money(value?: string) {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 0 })
      .format(Number(value ?? 0));
  }

  const signatures = `${base}/payouts/${encodeURIComponent(payoutId)}/signatures`;

  async function requestCodes() {
    await run(async () => {
      const result = await equbRequest<{ demoCodes: Array<{ role: string; code: string; label: string }> }>(
        `${signatures}/codes`, {},
      );
      setCodes(result.demoCodes);
      // Prefill each role's input with its issued code so the officer only has to
      // press Sign instead of retyping the six digits.
      setSigning(prev => ({
        ...prev,
        ...Object.fromEntries(result.demoCodes.map(entry => [entry.role, entry.code])),
      }));
      await load();
    });
  }

  async function sign(role: string) {
    const code = (signing[role] ?? "").trim();
    if (!/^\d{6}$/.test(code)) { setError(t("Enter the six digit code.")); return; }
    await run(async () => {
      await equbRequest(signatures, { role, code });
      setSigning(prev => ({ ...prev, [role]: "" }));
      await load();
      onSaved(t("{role} signed.", { role: t(ROLE_LABEL[role] ?? role) }));
    });
  }

  async function disburse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const data = new FormData(event.currentTarget);
    const amount = String(data.get("amount") ?? "").trim();
    await run(async () => {
      await equbRequest(`${path}/${encodeURIComponent(payoutId)}/disbursements`, {
        ...(amount ? { amount } : {}),
        paymentMethod: method,
        ...(String(data.get("reference") ?? "").trim() ? { reference: String(data.get("reference")).trim() } : {}),
        ...(evidenceFileId ? { evidence: evidenceFileId } : {}),
      });
      setAction("none");
      await load();
      onSaved("Payment to the winner recorded.");
    });
  }

  async function finish() {
    await run(async () => {
      await equbRequest(`${path}/${encodeURIComponent(payoutId)}/finish`, {});
      await load();
      setConfirmFinish(false);
      onSaved("Payout finished.");
    });
  }

  const missingSignerRoles = detail?.signatures.filter((slot: PayoutSignatureSlot) => !slot.assigned) ?? [];
  const fullySigned = !!detail && detail.signatures.length > 0
    && detail.signatures.every((slot: PayoutSignatureSlot) => slot.assigned && slot.signed);
  const available = detail
    ? Math.max(0, Math.min(
        Number(detail.collectedAmount) - Number(detail.paidAmount),
        Number(detail.outstandingAmount),
      ))
    : 0;
  const canPay = !!detail && (!detail.finished || available > 0);

  return <Dialog
    title={detail ? `Round ${detail.period} payout` : t("Payout")}
    busy={pending}
    placement="right"
    size="wide"
    onClose={onClose}
  >
    {error && <Notice tone="error">{error}</Notice>}
    {confirmFinish && <ConfirmationDialog
      title={t("Finish payout?")}
      description={t("This payout will be closed even if the pot never filled.")}
      confirmLabel={t("Finish payout")}
      confirmVariant="danger"
      busy={pending}
      onCancel={() => setConfirmFinish(false)}
      onConfirm={() => { setConfirmFinish(false); void finish(); }}
    />}
    {!detail ? <LoadingState label={t("Loading payout...")} /> : <>
      <dl className="ui-config-grid">
        <div><dt>{t("Winner")}</dt><dd>{detail.winnerName ?? t("No winner")}</dd></div>
        {detail.winnerPosition != null && (
          <div><dt>{t("Position")}</dt><dd>{detail.winnerPosition}</dd></div>
        )}
        <div><dt>{t("Payout outcome")}</dt><dd>{t(DECISION_LABEL[detail.decision] ?? detail.decision)}</dd></div>
        <div><dt>{t("Pot")}</dt><dd>{money(detail.potAmount)}</dd></div>
        <div><dt>{t("Collected")}</dt><dd>{money(detail.collectedAmount)}</dd></div>
        <div><dt>{t("Paid to winner")}</dt><dd>{money(detail.paidAmount)}</dd></div>
        <div><dt>{t("Remaining payout")}</dt><dd>{money(detail.outstandingAmount)}</dd></div>
        {detail.decidedAt && <div><dt>{t("Drawn at")}</dt><dd>{formatDate(detail.decidedAt, t.locale)}</dd></div>}
        {detail.decidedBy && <div><dt>{t("Drawn by")}</dt><dd>{t(ROLE_LABEL[detail.decidedBy] ?? detail.decidedBy)}</dd></div>}
        {/* A turn that moved between members reads as from and to. */}
        {detail.transferredFromName && (
          <div style={{ gridColumn: "1 / -1" }}><dt>{t("Turn moved")}</dt>
            <dd>{detail.transferredFromName} → {detail.transferredToName ?? "—"}</dd></div>
        )}
        {/* A shared position is paid to all its holders, each by their share. */}
        {detail.holders.length > 1 && (
          <div style={{ gridColumn: "1 / -1" }}><dt>{t("Shared between")}</dt>
            <dd>{detail.holders.map(holder => (
              <div key={holder.name}>{holder.name} · {Math.round(Number(holder.fraction) * 100)}% · {money(holder.amount)}</div>
            ))}</dd></div>
        )}
      </dl>

      {/* Sell decision — must come BEFORE signatures. Once sold, the payout switches to SOLD and signatures authorize payment to the buyer. */}
      {detail.decision === "DRAWN" && !detail.finished && Number(detail.paidAmount) === 0 && !detail.signatures.some((s: PayoutSignatureSlot) => s.signed) && action !== "sell" && (
        <div style={{ marginTop: "1.25rem", padding: "1rem", border: "1px solid var(--ui-border, #e5e7eb)", borderRadius: "var(--ui-radius, 0.5rem)", background: "var(--ui-surface-alt, #f9fafb)" }}>
          <p style={{ margin: 0, fontWeight: 600, fontSize: "0.95rem" }}>{t("Do you want to sell this turn?")}</p>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => { setAction("sell"); setError(""); }}>{t("Sell turn")}</Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => { setAction("keep"); setError(""); }}>{t("Keep")}</Button>
          </div>
        </div>
      )}

      {action === "sell" && detail && (
        <div style={{ marginTop: "1.25rem" }}>
          <SellTurnDialog
            tenantId={tenantId}
            workspaceId={workspaceId}
            cycleId={cycleId}
            round={detail.period}
            currency={currency}
            onCancel={() => setAction("none")}
            pending={pending}
            onSubmit={async (data) => {
              await run(async () => {
                await equbRequest(`${base}/payouts/sell-turn`, { ...data, round: detail.period });
                setAction("none");
                await load();
                onSaved("The turn has been sold.");
              });
            }}
          />
        </div>
      )}

      {/* Signatures — only show after the sell/keep decision is settled (decision !== DRAWN, or user chose keep, or already has signatures/payments) */}
      {(detail.decision !== "DRAWN" || action === "keep" || detail.signatures.some((s: PayoutSignatureSlot) => s.signed) || Number(detail.paidAmount) > 0 || detail.finished) && (
      <div style={{ marginTop: "1.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Signatures")}</h4>
        {!detail.finished && !fullySigned && (missingSignerRoles.length
          ? <p className="payout-missing-role-note" role="alert">
            {t("Assign EQUB members to: {roles}.", { roles: missingSignerRoles.map(slot => t(ROLE_LABEL[slot.role] ?? slot.role)).join(", ") })}{" "}
            <a className="payout-members-link" href={equbPath(tenantId, "participants", workspaceId, cycleId)} aria-label={t("Open EQUB members")}>{t("Assign members")}</a>
          </p>
          : <p className="ui-help">{t("All listed roles must sign before the pot can be handed over.")}</p>)}
        <DataTable caption={t("Payout signatures")}>
          <thead><tr><th scope="col">{t("Role")}</th><th scope="col">{t("Who")}</th><th scope="col">{t("Signed")}</th><th scope="col">{t("Code")}</th></tr></thead>
          <tbody>
            {detail.signatures.map(slot => (
              <tr key={slot.role}>
                <td>{t(ROLE_LABEL[slot.role] ?? slot.role)}</td>
                <td>{slot.label ?? (!slot.assigned ? t("Not assigned") : slot.codeIssued ? t("No one holds this role") : "—")}</td>
                <td>{slot.signed
                  ? <>Yes{slot.signedAt && <div style={{ fontSize: "0.8rem", color: "var(--ui-muted, #6b7280)" }}>{formatDate(slot.signedAt, t.locale)}</div>}</>
                  : t("No")}</td>
                <td>
                  {slot.signed ? "—" : !slot.assigned ? "—" : slot.codeIssued ? (
                    <div style={{ display: "flex", gap: "0.35rem", alignItems: "center" }}>
                      <Input
                        value={signing[slot.role] ?? ""} inputMode="numeric" maxLength={6}
                        disabled={pending} placeholder="000000"
                        onChange={e => setSigning(prev => ({ ...prev, [slot.role]: e.target.value }))}
                      />
                      <Button type="button" variant="ghost" disabled={pending} onClick={() => void sign(slot.role)}>{t("Sign")}</Button>
                    </div>
                  ) : t("Not issued")}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {!detail.finished && !fullySigned && (
          <div className="ui-actions" style={{ marginTop: "0.5rem" }}>
            <Button type="button" className="payout-request-codes" variant="secondary" disabled={pending || missingSignerRoles.length > 0} onClick={() => void requestCodes()}>
              {codes ? t("Reissue codes") : t("Request codes")}
            </Button>
          </div>
        )}
      </div>
      )}

      {!!detail.disbursements.length && <div style={{ marginTop: "1.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Payments to the winner")}</h4>
        <DataTable caption={t("Payments to the winner")}>
          <thead><tr>
            <th scope="col">{t("Date")}</th><th scope="col">{t("Amount")}</th><th scope="col">{t("Method")}</th>
            <th scope="col">{t("Reference")}</th><th scope="col">{t("Recorded by")}</th>
          </tr></thead>
          <tbody>
            {detail.disbursements.map(row => (
              <tr key={row.fulfillmentId}>
                <td>{formatDate(row.paidAt, t.locale)}</td>
                <td>{money(row.amount)}</td>
                <td>{t(paymentMethodLabel(row.paymentMethod))}</td>
                <td>{row.reference ?? "—"}</td>
                <td>{row.recordedBy ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>}

      {(detail.decision !== "DRAWN" || action === "keep" || detail.signatures.some((s: PayoutSignatureSlot) => s.signed) || Number(detail.paidAmount) > 0 || detail.finished) && (
      <>
      {action === "none" && canPay && <div className="ui-actions" style={{ flexWrap: "wrap", gap: "0.5rem", marginTop: "1.5rem" }}>
        <Button
          type="button" variant="primary"
          disabled={pending || !fullySigned || available <= 0}
          onClick={() => { setAction("pay"); setError(""); }}
        >
          {Number(detail.paidAmount) > 0 ? t("Add payment") : t("Pay the winner")}
        </Button>
        {Number(detail.paidAmount) > 0 && (
          <Button type="button" variant="ghost" disabled={pending} onClick={() => setConfirmFinish(true)}>{t("Finish")}</Button>
        )}
      </div>}
      {action === "keep" && canPay && <div className="ui-actions" style={{ flexWrap: "wrap", gap: "0.5rem", marginTop: "1.5rem" }}>
        <Button
          type="button" variant="primary"
          disabled={pending || !fullySigned || available <= 0}
          onClick={() => { setAction("pay"); setError(""); }}
        >
          Pay the winner
        </Button>
      </div>}

      {!detail.finished && fullySigned && available <= 0 && action !== "pay" && (
        <Notice>{t("Everything collected has been paid out. More can be handed over as late savings arrive.")}</Notice>
      )}
      </>
      )}

      {action === "pay" && <form noValidate onSubmit={disburse} style={{ marginTop: "1.25rem" }}>
        <Field id="payout-amount" label={t("Amount")} hint={`${money(String(available))} collected and not yet paid out.`}>
          <Input name="amount" type="number" min={0.01} step={0.01} max={available} defaultValue={String(available)} disabled={pending} autoFocus />
        </Field>
        <Field id="payout-method" label={t("Payment method")}>
          <Select name="paymentMethod" value={method} onChange={e => setMethod(e.target.value)} disabled={pending}>
            {paymentMethodOptions.map(o => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
          </Select>
        </Field>
        {isTransfer(method) && <>
          <Field id="payout-reference" label={t("Transaction ID")}>
            <Input name="reference" maxLength={200} placeholder="e.g. TXN-123456" disabled={pending} />
          </Field>
          <EvidenceUpload id="payout-evidence" tenantId={tenantId} hint={evidenceHint(method)} value={evidenceFileId} disabled={pending} preview onChange={setEvidenceFileId} />
        </>}
        <div className="ui-dialog-footer">
          <Button variant="secondary" type="button" disabled={pending} onClick={() => { setAction("none"); setError(""); }}>{t("Back")}</Button>
          <Button disabled={pending}>{pending ? t("Recording...") : t("Record payment")}</Button>
        </div>
      </form>}
    </>}
  </Dialog>;
}
