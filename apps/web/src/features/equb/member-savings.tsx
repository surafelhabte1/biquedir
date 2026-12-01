"use client"; import { useT } from "../../i18n/client";
import { useState, type FormEvent } from "react";
import { Button, SectionCard, StatusBadge, DataTable, Notice, EmptyState, Field, Input, Select, EvidenceUpload } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { evidenceHint, isTransfer, paymentMethodOptions } from "../../lib/payment-methods";

export type MemberSavingRound = {
  obligationId: string;
  roundNo: number | null;
  dueDate: string | null;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  currency: string;
  status: string;
};

export type MemberSavingRequest = {
  requestId: string;
  amount: string;
  currency: string;
  paymentMethod: string;
  paidAt: string;
  externalReference: string | null;
  evidenceUrl: string | null;
  memberNote: string | null;
  allocations: Array<{ obligationId?: string; roundNo?: number | null; amount?: string }>;
  status: string;
  submittedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
};

export type MemberSavingCycle = {
  cycleId: string;
  cycleName: string;
  cycleStatus: string;
  cycleParticipationId: string;
  participationNo: number;
  contributionFraction: number;
  savingPerRound: string;
  currency: string;
  paymentMethods: string[];
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  penaltyChargedAmount?: string;
  penaltyPaidAmount?: string;
  penaltyOutstandingAmount?: string;
  rounds: MemberSavingRound[];
  requests: MemberSavingRequest[];
};

export function MemberSavings({ tenantId, cycles, loadError }: {
  tenantId: string; cycles: MemberSavingCycle[]; loadError: boolean;
}) { const t = useT();
  const base = `/api/member-portal/${encodeURIComponent(tenantId)}/EQUB`;
  const [active, setActive] = useState<MemberSavingCycle>();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [method, setMethod] = useState<string>("CASH");
  const [evidenceFileId, setEvidenceFileId] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(""), [success, setSuccess] = useState("");

  function money(value?: string, currency = "ETB") {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(value ?? 0));
  }

  async function send(url: string, body?: unknown, method?: "POST" | "PUT") {
    const response = await fetch(url, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      credentials: "same-origin", cache: "no-store",
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      let message = "We couldn't complete this action.";
      try {
        const data = await response.json();
        if (typeof data?.message === "string") message = data.message;
      } catch { /* keep the fallback message */ }
      throw new Error(message);
    }
    return response.json().catch(() => ({}));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || pending) return;
    const data = new FormData(event.currentTarget);
    const allocations = Object.entries(picked)
      .filter(([, value]) => Number(value) > 0)
      .map(([obligationId, value]) => ({ obligationId, amount: String(value) }));
    if (!allocations.length) { setError(t("Enter an amount for at least one round.")); return; }
    setPending(true); setError("");
    try {
      await send(`${base}/payment-requests`, {
        cycleId: active.cycleId,
        paymentMethod: method,
        paidAt: String(data.get("paidAt") ?? ""),
        ...(String(data.get("externalReference") ?? "").trim() ? { externalReference: String(data.get("externalReference")).trim() } : {}),
        ...(evidenceFileId ? { evidenceFileId } : {}),
        ...(String(data.get("memberNote") ?? "").trim() ? { memberNote: String(data.get("memberNote")).trim() } : {}),
        allocations,
      });
      setActive(undefined); setPicked({});
      setSuccess(t("Payment sent for approval. Your collector will confirm it shortly."));
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("We couldn't submit this payment."));
    } finally { setPending(false); }
  }

  async function withdraw(requestId: string) {
    if (pending) return;
    setPending(true); setError("");
    try {
      await send(`${base}/payment-requests/${encodeURIComponent(requestId)}/withdraw`, {}, "PUT");
      setSuccess(t("Payment request withdrawn."));
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("We couldn't withdraw this request."));
    } finally { setPending(false); }
  }

  if (loadError) return <Notice tone="error">{t("Your savings are unavailable right now. Please try again shortly.")}</Notice>;
  if (!cycles.length) return <EmptyState title={t("No active savings")} />;

  const unpaid = (active?.rounds ?? []).filter(r => Number(r.outstandingAmount) > 0);
  const pickedTotal = Object.values(picked).reduce((sum, v) => sum + (Number(v) || 0), 0);

  return <div aria-busy={pending}>
    {error && <Notice tone="error" onDismiss={() => setError("")}>{error}</Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}

    {cycles.map(cycle => {
      const pendingRequests = cycle.requests.filter(r => r.status === "PENDING");
      const reviewed = cycle.requests.filter(r => r.status !== "PENDING");
      return <SectionCard
        key={cycle.cycleParticipationId}
        title={cycle.cycleName}
        description={`Position ${cycle.participationNo}`}
        actions={cycle.rounds.some(r => Number(r.outstandingAmount) > 0) && (
          <Button disabled={pending} onClick={() => { setActive(cycle); setPicked({}); setError(""); }}>{t("Report a payment")}</Button>
        )}
      >
        <dl className="ui-config-grid">
          <div><dt>{t("Expected")}</dt><dd>{money(cycle.expectedAmount, cycle.currency)}</dd></div>
          <div><dt>{t("Paid")}</dt><dd>{money(cycle.paidAmount, cycle.currency)}</dd></div>
          <div><dt>{t("Still to pay")}</dt><dd>{money(cycle.outstandingAmount, cycle.currency)}</dd></div>
          <div><dt>{t("Rounds paid")}</dt><dd>{cycle.rounds.filter(r => r.status === "PAID").length} of {cycle.rounds.length}</dd></div>
        </dl>

        {!!pendingRequests.length && <Notice>
          {pendingRequests.length} payment{pendingRequests.length === 1 ? "" : "s"} waiting for approval.
        </Notice>}

        <div style={{ marginTop: "1.25rem" }}>
          <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Rounds")}</h4>
          {cycle.rounds.length ? <DataTable caption={t("Saving rounds for {cycleName}", { cycleName: cycle.cycleName })}>
            <thead><tr>
              <th scope="col">{t("Round")}</th><th scope="col">{t("Due")}</th><th scope="col">{t("Expected")}</th>
              <th scope="col">{t("Paid")}</th><th scope="col">{t("Status")}</th>
            </tr></thead>
            <tbody>
              {cycle.rounds.map(r => (
                <tr key={r.obligationId}>
                  <td>{r.roundNo ?? "-"}</td>
                  <td>{r.dueDate ? formatDate(r.dueDate, t.locale) : "-"}</td>
                  <td>{money(r.expectedAmount, r.currency)}</td>
                  <td>{money(r.paidAmount, r.currency)}</td>
                  <td><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </DataTable> : <EmptyState title={t("No rounds yet")} />}
        </div>

        {!!cycle.requests.length && <div style={{ marginTop: "1.25rem" }}>
          <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Reported payments")}</h4>
          <DataTable caption={t("Reported payments")}>
            <thead><tr>
              <th scope="col">{t("Paid on")}</th><th scope="col">{t("Amount")}</th><th scope="col">{t("Rounds")}</th>
              <th scope="col">{t("Status")}</th><th scope="col">{t("Note")}</th><th scope="col">{t("Actions")}</th>
            </tr></thead>
            <tbody>
              {[...pendingRequests, ...reviewed].map(r => (
                <tr key={r.requestId}>
                  <td>{formatDate(r.paidAt, t.locale)}</td>
                  <td>{money(r.amount, r.currency)}</td>
                  <td>{r.allocations.map(a => a.roundNo ?? "?").join(", ")}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td>{r.reviewNote ?? "-"}</td>
                  <td>
                    {r.status === "PENDING" && (
                      <Button type="button" variant="secondary" disabled={pending} onClick={() => void withdraw(r.requestId)}>{t("Withdraw")}</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>}
      </SectionCard>;
    })}

    {active && <Dialog title={t("Report a payment")} description={active.cycleName} busy={pending} onClose={() => { setActive(undefined); setPicked({}); }}>
      {error && <Notice tone="error">{error}</Notice>}
      <form noValidate onSubmit={submit}>
        <p className="ui-help">{t("Your collector confirms this before it appears on your record.")}</p>
        <Field id="my-method" label={t("How did you pay?")}>
          <Select name="paymentMethod" value={method} onChange={e => setMethod(e.target.value)} disabled={pending}>
            {paymentMethodOptions.map(o => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
          </Select>
        </Field>
        <Field required id="my-paid-at" label={t("When did you pay?")}>
          <Input name="paidAt" type="date" required max={new Date().toISOString().slice(0, 10)} defaultValue={new Date().toISOString().slice(0, 10)} disabled={pending} />
        </Field>
        {/* Cash is handed over in person, so it needs neither a transaction id nor proof. */}
        {isTransfer(method) && <>
          <Field id="my-reference" label={t("Transaction ID")}>
            <Input name="externalReference" maxLength={200} placeholder="e.g. TXN-123456" disabled={pending} />
          </Field>
          <EvidenceUpload
            id="my-evidence" tenantId={tenantId} hint={evidenceHint(method)} required
            value={evidenceFileId} disabled={pending}
            onChange={fileId => setEvidenceFileId(fileId)}
          />
        </>}
        <div style={{ margin: "1rem 0", padding: "0.75rem", background: "var(--ui-surface-muted, #f9fafb)", borderRadius: "0.5rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.5rem" }}>
            <h4 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 600 }}>{t("Rounds covered")}</h4>
            <strong>{money(String(pickedTotal), active.currency)}</strong>
          </div>
          {unpaid.length ? unpaid.map(r => (
            <div key={r.obligationId} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.35rem 0", borderBottom: "1px solid var(--ui-border, #e5e7eb)" }}>
              <span style={{ flex: 1 }}>Round {r.roundNo ?? "-"}  -  {money(r.outstandingAmount, r.currency)} left</span>
              <Input
                type="number" min={0} step={0.01} max={Number(r.outstandingAmount)} placeholder="0"
                value={picked[r.obligationId] ?? ""} disabled={pending}
                onChange={e => setPicked(prev => ({ ...prev, [r.obligationId]: e.target.value }))}
              />
              <Button type="button" variant="ghost" disabled={pending} onClick={() => setPicked(prev => ({ ...prev, [r.obligationId]: r.outstandingAmount }))}>{t("All")}</Button>
            </div>
          )) : <p style={{ fontSize: "0.85rem", color: "var(--ui-muted, #6b7280)", margin: 0 }}>{t("You have nothing left to pay.")}</p>}
        </div>
        <Field id="my-note" label={t("Note")} optional>
          <Input name="memberNote" maxLength={1000} disabled={pending} />
        </Field>
        <div className="ui-dialog-footer">
          <Button variant="secondary" type="button" disabled={pending} onClick={() => { setActive(undefined); setPicked({}); }}>{t("Cancel")}</Button>
          <Button disabled={pending || !unpaid.length}>{pending ? t("Sending...") : t("Send for approval")}</Button>
        </div>
      </form>
    </Dialog>}
  </div>;
}
