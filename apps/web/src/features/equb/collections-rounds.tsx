"use client"; import { useT } from "../../i18n/client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  EqubCollectionRounds, EqubRoundGroup, EqubRoundMemberRow,
  EqubCollectionCellDetail, EqubSavingPenalty,
} from "../../../../../packages/contracts/src/equb/index";
import {
  Button, SectionCard, StatusBadge, DataTable, Notice, EmptyState, LoadingState,
  Field, Input, Select, EvidenceUpload, DirectoryToolbar, ConfirmationDialog,
} from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { evidenceHint, isTransfer, paymentMethodLabel, paymentMethodOptions } from "../../lib/payment-methods";
import { equbRequest } from "./request";

const ROUNDS_PER_PAGE = 5;

/**
 * Three states a collector acts on: settled, still owed, or reported by the member
 * and waiting on a decision. Part payment and a missed round are both still owed,
 * so they read as Unpaid with the detail shown beside the badge.
 */
function memberStatus(member: EqubRoundMemberRow) {
  if (member.hasPendingRequest) return { status: "IN_REVIEW", note: undefined as string | undefined };
  if (member.status === "PAID") return { status: "PAID", note: undefined };
  if (member.status === "MISSED") return { status: "UNPAID", note: undefined };
  if (member.status === "PARTIALLY_PAID") return { status: "UNPAID", note: "part paid" };
  return { status: "UNPAID", note: undefined };
}

type Target = { round: EqubRoundGroup; member: EqubRoundMemberRow };

export function CollectionsRounds({ path, tenantId, canRecord, memberUserId, cycleId }: {
  path: string; tenantId: string; canRecord: boolean; memberUserId?: string; cycleId?: string;
}) { const t = useT();
  const [data, setData] = useState<EqubCollectionRounds>();
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [target, setTarget] = useState<Target>();
  const [roundToRemove, setRoundToRemove] = useState<number | null>(null);
  const [roundSearch, setRoundSearch] = useState<Record<number, string>>({});
  const [roundStatusFilter, setRoundStatusFilter] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(""), [success, setSuccess] = useState("");
  const lock = useRef(false);

  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { await work(); }
    catch (e) { setError(e instanceof Error ? e.message : t("We couldn't load the saving records.")); }
    finally { lock.current = false; setPending(false); }
  }

  async function load() {
    const next = await equbRequest<EqubCollectionRounds>(`${path}/rounds`);
    setData(next);
    // Land on the round being collected now.
    setOpen(prev => prev.size ? prev : new Set(next.rounds.filter(r => r.isCurrent).map(r => r.roundNo)));
  }
  useEffect(() => { void run(() => load()); }, [path]);

  function money(value?: string, currency = data?.currency ?? "ETB") {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 0 })
      .format(Number(value ?? 0));
  }

  function toggle(roundNo: number) {
    setOpen(prev => {
      const next = new Set(prev);
      next.has(roundNo) ? next.delete(roundNo) : next.add(roundNo);
      return next;
    });
  }

  async function addRound() {
    await run(async () => {
      const result = await equbRequest<{ round: number }>(`${path}/rounds`, {});
      setSuccess(`Round ${result.round} opened.`);
      setOpen(prev => new Set(prev).add(result.round));
      setPage(1);
      await load();
    });
  }

  async function removeRound(roundNo: number) {
    await run(async () => {
      await equbRequest(`${path}/rounds/${roundNo}`, undefined, "DELETE");
      setSuccess(`Round ${roundNo} removed.`);
      await load();
    });
  }

  async function confirmRemoveRound() {
    if (roundToRemove === null) return;
    await removeRound(roundToRemove);
    setRoundToRemove(null);
  }


  // Newest round first, so the one being collected is at the top of the page.
  const term = search.trim().toLowerCase();
  const filtered = (data?.rounds ?? [])
    .map(round => ({
      ...round,
      members: round.members.filter(member => {
        if (memberUserId && !canRecord && member.userId !== memberUserId) return false;
        if (term && !(
          (member.personName ?? "").toLowerCase().includes(term)
          || member.positions.some(p => String(p).includes(term))
          || member.coMemberNames.some(n => n.toLowerCase().includes(term))
        )) return false;
        return statusFilter === "ALL" || memberStatus(member).status === statusFilter;
      }),
    }))
    .filter(round => !term && statusFilter === "ALL" ? true : round.members.length > 0)
    .sort((a, b) => b.roundNo - a.roundNo);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ROUNDS_PER_PAGE));
  const current = Math.min(page, totalPages);
  const visible = filtered.slice((current - 1) * ROUNDS_PER_PAGE, current * ROUNDS_PER_PAGE);
  const currentRound = data?.rounds.find(round => round.isCurrent);
  const canAddRound = !!data
    && data.rounds.length < data.positionCount
    && (data.rounds.length === 0 ? data.positionCount > 0 : (currentRound?.paidPositionCount ?? 0) > 0);

  return <div aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(() => load())}>{t("Try again")}</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}

    <SectionCard>
      {!data ? !error && <LoadingState label={t("Loading saving records...")} />
        : !data.roundsGenerated ? <EmptyState title={t("No rounds opened yet")} action={canRecord ? <Button disabled={pending || !canAddRound} onClick={() => void addRound()}>{t("Add round")}</Button> : undefined}>{canRecord ? t("Add the first round to start collecting.") : t("No savings rounds have been opened for this cycle yet.")}</EmptyState>
        : <>
        {canRecord && <DirectoryToolbar
          action={<Button disabled={pending || !canAddRound} onClick={() => void addRound()}>{t("Add round")}</Button>}
          search={search} onSearchChange={value => { setSearch(value); setPage(1); }}
          searchPlaceholder="Search member or position"
          filters={[{
            id: "round-status", label: t("Status"), value: statusFilter,
            onChange: value => { setStatusFilter(value); setPage(1); },
            options: [
              { value: "UNPAID", label: t("Unpaid") },
              { value: "PAID", label: t("Paid") },
              { value: "IN_REVIEW", label: t("In review") },
            ],
          }]}
          onClearFilters={() => { setSearch(""); setStatusFilter("ALL"); setPage(1); }}
          idPrefix="equb-rounds"
        />}
        {!visible.length ? <EmptyState
          title={t("Nothing matches")}
          action={<Button variant="secondary" onClick={() => { setSearch(""); setStatusFilter("ALL"); setPage(1); }}>{t("Clear filters")}</Button>}
        /> : <div className="round-list">
          {visible.map(round => {
            const expanded = open.has(round.roundNo);
            // Only the current round that still has something to collect is "collecting now".
            // Once everything is paid (finished equb, nothing outstanding) the badge is hidden.
            const collectingNow = round.isCurrent && Number(round.outstandingAmount) > 0;
            return <section key={round.roundNo} className={`round${collectingNow ? " round--current" : ""}`}>
              <div className="round-head">
                <button type="button" className="round-toggle" aria-expanded={expanded} onClick={() => toggle(round.roundNo)}>
                  <span className="round-caret" aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                  <span className="round-label">{round.label}</span>
                  {collectingNow && <span className="round-now">{t("Collecting now")}</span>}
                  <span className="round-meta">
                    {round.settledCount}/{round.memberCount} paid
                    {Number(round.outstandingAmount) > 0 && <> · {money(round.outstandingAmount)} outstanding</>}
                  </span>
                </button>
                {/* The server decides: newest round, nobody paid, nothing awaiting approval. */}
                {canRecord && round.canRemove && (
                  <Button type="button" variant="ghost" disabled={pending} onClick={() => setRoundToRemove(round.roundNo)}>{t("Remove")}</Button>
                )}
              </div>

              {expanded && <div className="round-body">{round.members.length ? (() => {
                const isMemberView = !!memberUserId && !canRecord;
                const mSearch = (roundSearch[round.roundNo] ?? "").trim().toLowerCase();
                const mFilter = roundStatusFilter[round.roundNo] ?? "ALL";
                const filtered = round.members.filter(m => {
                  if (mFilter !== "ALL" && memberStatus(m).status !== mFilter) return false;
                  if (mSearch) {
                    const hay = `${m.personName ?? ""} ${m.positions.join(" ")} ${m.coMemberNames.join(" ")}`.toLowerCase();
                    if (!hay.includes(mSearch)) return false;
                  }
                  return true;
                });
                return <>
                  {!isMemberView && <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "0.5rem", flexWrap: "wrap" }}>
                    <Input
                      type="search" placeholder={t("Search member or position")}
                      value={roundSearch[round.roundNo] ?? ""}
                      onChange={e => setRoundSearch(prev => ({ ...prev, [round.roundNo]: e.target.value }))}
                      style={{ flex: "1 1 180px", minWidth: 0, maxWidth: "260px" }}
                    />
                    <Select
                      value={mFilter}
                      onChange={e => setRoundStatusFilter(prev => ({ ...prev, [round.roundNo]: e.target.value }))}
                      style={{ width: "auto", minWidth: "140px" }}
                    >
                      <option value="ALL">{t("All statuses")}</option>
                      <option value="PAID">{t("Paid")}</option>
                      <option value="UNPAID">{t("Unpaid")}</option>
                      <option value="IN_REVIEW">{t("In review")}</option>
                    </Select>
                  </div>}
                  {!filtered.length ? <EmptyState title={t("No members match")} action={<Button variant="secondary" onClick={() => { setRoundSearch(prev => ({ ...prev, [round.roundNo]: "" })); setRoundStatusFilter(prev => ({ ...prev, [round.roundNo]: "ALL" })); }}>{t("Clear")}</Button>} />
                  : <DataTable caption={t("Members in {label}", { label: round.label })}>
                    <thead><tr>
                      {!isMemberView && <th scope="col">{t("Name")}</th>}<th scope="col">{t("Position")}</th><th scope="col">{t("Expected")}</th>
                      <th scope="col">{t("Paid")}</th><th scope="col">{t("Remaining")}</th><th scope="col">{t("Status")}</th>
                      <th scope="col">{t("Action")}</th>
                    </tr></thead>
                    <tbody>
                      {filtered.map(member => (
                        <tr key={member.userId}>
                          {!isMemberView && <td>
                            {member.personName ?? t("Name unavailable")}
                            {!!member.coMemberNames.length && (
                              <span style={{ marginLeft: "0.35rem", fontSize: "0.75rem", padding: "1px 6px", borderRadius: "4px", background: "var(--ui-subtle, #f3f4f6)", color: "var(--ui-muted, #6b7280)", fontWeight: 500 }}>{t("Shared")}</span>
                            )}
                          </td>}
                          <td>{member.positions.join(", ")}</td>
                          <td>{money(member.expectedAmount, member.currency)}</td>
                          <td>{money(member.paidAmount, member.currency)}</td>
                          <td>{Number(member.outstandingAmount) > 0 ? money(member.outstandingAmount, member.currency) : "—"}</td>
                          <td>
                            {(() => {
                              const state = memberStatus(member);
                              return <>
                                <StatusBadge status={state.status} />
                                {state.note && (
                                  <div style={{ fontSize: "0.8rem", color: "var(--ui-muted, #6b7280)" }}>{t(state.note)}</div>
                                )}
                              </>;
                            })()}
                          </td>
                          <td>
                            {canRecord && <Button type="button" variant="secondary" onClick={() => setTarget({ round, member })}>
                              {member.hasPendingRequest ? t("Review")
                                : Number(member.outstandingAmount) > 0 ? t("Record payment") : t("Open")}
                            </Button>}
                            {!canRecord && memberUserId && member.userId === memberUserId && (
                              <Button type="button" variant="secondary" onClick={() => setTarget({ round, member })}>
                                {Number(member.outstandingAmount) > 0 && !member.hasPendingRequest ? t("Report payment") : t("View")}
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </DataTable>}
                </>;
              })() : <EmptyState title={t("No members in this round")} />}</div>}
            </section>;
          })}
        </div>}
        {totalPages > 1 && <div className="round-pager">
          <Button type="button" variant="secondary" disabled={pending || current === 1} onClick={() => setPage(current - 1)}>{t("Previous")}</Button>
          <span>Page {current} of {totalPages}</span>
          <Button type="button" variant="secondary" disabled={pending || current === totalPages} onClick={() => setPage(current + 1)}>{t("Next")}</Button>
        </div>}
      </>}
    </SectionCard>

    {roundToRemove !== null && <ConfirmationDialog
      title={t("Remove round?")}
      description={t("Remove round {roundToRemove}? Every member in it is still unpaid, so nothing will be lost.", { roundToRemove })}
      confirmLabel={t("Remove round")}
      confirmVariant="danger"
      busy={pending}
      onCancel={() => setRoundToRemove(null)}
      onConfirm={() => void confirmRemoveRound()}
    />}

    {target && data && <RoundMemberDialog
      path={path} tenantId={tenantId} canRecord={canRecord} memberUserId={memberUserId} cycleId={cycleId}
      rounds={data.rounds} round={target.round} member={target.member}
      methods={data.paymentMethods} currency={data.currency}
      onClose={() => setTarget(undefined)}
      onSaved={message => { setSuccess(message); setTarget(undefined); void run(() => load()); }}
    />}

    <style jsx>{`
      .round-list { display: flex; flex-direction: column; gap: 0.5rem; }
      .round {
        border: 1px solid var(--ui-border, #e5e7eb);
        border-radius: 0.5rem;
        overflow: hidden;
      }
      .round--current { border-color: var(--ui-primary, #087ea4); }
      .round-head {
        display: flex; align-items: center; gap: 0.5rem;
        padding: 0.5rem 0.75rem;
        background: var(--ui-surface-muted, #f9fafb);
      }
      .round-toggle {
        display: flex; align-items: center; gap: 0.6rem; flex: 1;
        padding: 0.25rem 0; border: 0; background: none; cursor: pointer;
        font: inherit; text-align: left; color: var(--ui-ink, #1f2937);
      }
      .round-caret { width: 0.9rem; color: var(--ui-muted, #6b7280); }
      .round-label { font-weight: 700; font-size: 1rem; }
      .round-now {
        padding: 0.1rem 0.45rem; border-radius: 999px; font-size: 0.72rem; font-weight: 600;
        background: var(--ui-selected, #e0f2fe); color: var(--ui-primary, #087ea4);
      }
      .round-meta { margin-left: auto; font-size: 0.8rem; color: var(--ui-muted, #6b7280); }
      /* Indented and ruled so the member list reads as belonging to the round above it. */
      .round-body {
        padding: 0.5rem 0.75rem 0.75rem 1.65rem;
        border-left: 3px solid var(--ui-selected, #e0f2fe);
        margin-left: 0.75rem;
      }
      .round-pager {
        display: flex; align-items: center; justify-content: center; gap: 0.75rem;
        margin-top: 0.75rem; font-size: 0.85rem; color: var(--ui-muted, #6b7280);
      }
    `}</style>
  </div>;
}

/**
 * One member's money for one round. Records against every position they hold in the
 * round, and can spread a payment into later rounds for someone paying ahead.
 */
function RoundMemberDialog({ path, tenantId, canRecord, memberUserId, cycleId, rounds, round, member, methods, currency, onClose, onSaved }: {
  path: string; tenantId: string; canRecord: boolean; memberUserId?: string; cycleId?: string;
  rounds: EqubRoundGroup[]; round: EqubRoundGroup; member: EqubRoundMemberRow;
  methods: string[]; currency: string;
  onClose: () => void; onSaved: (message: string) => void;
}) { const t = useT();
  const isMemberSelf = !!memberUserId && member.userId === memberUserId && !canRecord;
  const [details, setDetails] = useState<EqubCollectionCellDetail[]>();
  const [action, setAction] = useState<"none" | "record" | "penalty">("none");
  const [method, setMethod] = useState("CASH");
  const [evidenceFileId, setEvidenceFileId] = useState<string>();
  const [roundAmount, setRoundAmount] = useState(member.outstandingAmount);
  const [ahead, setAhead] = useState<Record<string, string>>({});
  const [payPenalties, setPayPenalties] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<
    | { kind: "payment"; requestId: string; approved: boolean }
    | { kind: "waive"; penalty: EqubSavingPenalty }
    | null
  >(null);
  const [confirmationNote, setConfirmationNote] = useState("");
  const [confirmationError, setConfirmationError] = useState("");
  const lock = useRef(false);

  useEffect(() => {
    void (async () => {
      try {
        // Every position this member holds in the round, so penalties and payments are complete.
        setDetails(await Promise.all(member.obligationIds.map(id =>
          equbRequest<EqubCollectionCellDetail>(`${path}/obligations/${encodeURIComponent(id)}`),
        )));
      } catch (e) {
        setError(e instanceof Error ? e.message : t("We couldn't load this record."));
      }
    })();
  }, [path, member.obligationIds.join(",")]);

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

  const penalties = [...new Map((details ?? []).flatMap(d => d.penalties).map(p => [p.savingPenaltyId, p])).values()];
  const payments = [...new Map((details ?? []).flatMap(d => d.payments).map(p => [p.paymentId, p])).values()];
  const requests = (details ?? []).flatMap(d => d.pendingRequests);
  const unpaidPenalties = penalties.filter(p => Number(p.outstandingAmount) > 0);
  const suggested = details?.[0]?.suggestedPenalty;

  /** Later rounds this member still owes, for someone paying before they travel. */
  const laterRounds = rounds
    .filter(r => r.roundNo > round.roundNo)
    .map(r => ({ round: r, member: r.members.find(m => m.userId === member.userId) }))
    .filter((entry): entry is { round: EqubRoundGroup; member: EqubRoundMemberRow } =>
      !!entry.member && Number(entry.member.outstandingAmount) > 0);

  const aheadTotal = Object.values(ahead).reduce((sum, v) => sum + (Number(v) || 0), 0);
  const penaltyTotal = payPenalties.reduce((sum, id) => {
    const p = unpaidPenalties.find(x => x.savingPenaltyId === id);
    return sum + (p ? Number(p.outstandingAmount) : 0);
  }, 0);
  const grandTotal = (Number(roundAmount) || 0) + aheadTotal + penaltyTotal;

  /** Fills each obligation up to its outstanding, in order, until the amount runs out. */
  function spread(obligationIds: string[], outstandingByObligation: Map<string, number>, amount: number) {
    const allocations: Array<{ obligationId: string; amount: string }> = [];
    let left = amount;
    for (const id of obligationIds) {
      if (left <= 0) break;
      const room = outstandingByObligation.get(id) ?? 0;
      if (room <= 0) continue;
      const take = Math.min(room, left);
      allocations.push({ obligationId: id, amount: String(Number(take.toFixed(4))) });
      left -= take;
    }
    return { allocations, leftover: left };
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const thisRound = Number(String(data.get("amount") ?? "0"));
    if (thisRound <= 0 && aheadTotal <= 0 && !payPenalties.length) {
      setError(t("Enter the amount received, or select a penalty to settle."));
      return;
    }

    const outstanding = new Map<string, number>();
    for (const detail of details ?? []) outstanding.set(detail.obligationId, Number(detail.outstandingAmount));
    const planned = spread(member.obligationIds, outstanding, thisRound);
    if (planned.leftover > 0) { setError(t("That is more than this round still owes.")); return; }

    const allocations = [...planned.allocations];
    // Anything selected for later rounds rides on the same payment.
    for (const entry of laterRounds) {
      const value = Number(ahead[String(entry.round.roundNo)] ?? "0");
      if (value <= 0) continue;
      const room = new Map(entry.member.obligationIds.map(id =>
        [id, Number(entry.member.outstandingAmount) / entry.member.obligationIds.length]));
      const spreadAhead = spread(entry.member.obligationIds, room, value);
      if (spreadAhead.leftover > 0) { setError(`Round ${entry.round.roundNo} cannot take that much.`); return; }
      allocations.push(...spreadAhead.allocations);
    }
    // Each selected penalty goes on at its full outstanding amount.
    for (const penaltyId of payPenalties) {
      const penalty = unpaidPenalties.find(p => p.savingPenaltyId === penaltyId);
      if (penalty) allocations.push({ obligationId: penaltyId, amount: penalty.outstandingAmount });
    }
    if (!allocations.length) { setError(t("Enter the amount received.")); return; }

    await run(async () => {
      await equbRequest(`${path}/payments`, {
        cycleParticipationId: member.cycleParticipationIds[0],
        paymentMethod: method,
        paidAt: String(data.get("paidAt") ?? ""),
        ...(String(data.get("externalReference") ?? "").trim() ? { externalReference: String(data.get("externalReference")).trim() } : {}),
        ...(evidenceFileId ? { evidenceFileId } : {}),
        allocations,
      });
      onSaved("Payment recorded.");
    });
  }

  async function reportPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cycleId) return;
    const data = new FormData(event.currentTarget);
    const thisRound = Number(String(data.get("amount") ?? "0"));
    if (thisRound <= 0 && aheadTotal <= 0 && !payPenalties.length) {
      setError(t("Enter the amount you paid, or select a penalty to settle."));
      return;
    }
    const outstanding = new Map<string, number>();
    for (const detail of details ?? []) outstanding.set(detail.obligationId, Number(detail.outstandingAmount));
    const planned = spread(member.obligationIds, outstanding, thisRound);
    if (planned.leftover > 0) { setError(t("That is more than this round still owes.")); return; }
    const allocations = [...planned.allocations];
    // Later rounds this member chose to pay ahead on, on the same report.
    for (const entry of laterRounds) {
      const value = Number(ahead[String(entry.round.roundNo)] ?? "0");
      if (value <= 0) continue;
      const room = new Map(entry.member.obligationIds.map(id =>
        [id, Number(entry.member.outstandingAmount) / entry.member.obligationIds.length]));
      const spreadAhead = spread(entry.member.obligationIds, room, value);
      if (spreadAhead.leftover > 0) { setError(`Round ${entry.round.roundNo} cannot take that much.`); return; }
      allocations.push(...spreadAhead.allocations);
    }
    // Each selected penalty rides on the same report, settled in full.
    for (const penaltyId of payPenalties) {
      const penalty = unpaidPenalties.find(p => p.savingPenaltyId === penaltyId);
      if (penalty) allocations.push({ obligationId: penaltyId, amount: penalty.outstandingAmount });
    }
    if (!allocations.length) { setError(t("Enter the amount you paid.")); return; }
    await run(async () => {
      const memberPortalPath = `/api/member-portal/${encodeURIComponent(tenantId)}/EQUB/payment-requests`;
      const response = await fetch(memberPortalPath, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          cycleId,
          paymentMethod: method,
          paidAt: String(data.get("paidAt") ?? ""),
          ...(String(data.get("externalReference") ?? "").trim() ? { externalReference: String(data.get("externalReference")).trim() } : {}),
          ...(evidenceFileId ? { evidenceFileId } : {}),
          ...(String(data.get("memberNote") ?? "").trim() ? { memberNote: String(data.get("memberNote")).trim() } : {}),
          allocations,
        }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(typeof err?.message === "string" ? err.message : t("Could not submit payment report."));
      }
      onSaved("Payment sent for approval.");
    });
  }

  async function addPenalty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const amount = String(data.get("amount") ?? "").trim();
    const reason = String(data.get("reason") ?? "").trim();
    if (!reason) { setError(t("Give a reason for the penalty.")); return; }
    await run(async () => {
      await equbRequest(`${path}/penalties`, {
        cycleParticipationId: member.cycleParticipationIds[0],
        ...(amount ? { amount } : {}), reason,
      });
      onSaved("Penalty added.");
    });
  }

  async function confirmMemberAction() {
    if (!confirmation) return;
    const note = confirmationNote.trim();
    if ((confirmation.kind === "waive" || !confirmation.approved) && !note) {
      setConfirmationError(confirmation.kind === "waive" ? t("Enter a reason for waiving this penalty.") : t("Enter a reason for rejecting this request."));
      return;
    }
    await run(async () => {
      if (confirmation.kind === "payment") {
        await equbRequest(`${path}/requests/${encodeURIComponent(confirmation.requestId)}`, {
          approved: confirmation.approved, ...(note ? { reviewNote: note } : {}),
        }, "PUT");
        setConfirmation(null);
        onSaved(confirmation.approved ? t("Payment approved and recorded.") : t("Payment request rejected."));
      } else {
        await equbRequest(`${path}/penalties/${encodeURIComponent(confirmation.penalty.savingPenaltyId)}/waive`, { reason: note }, "PUT");
        setConfirmation(null);
        onSaved("Penalty waived.");
      }
    });
  }

  function openConfirmation(next: NonNullable<typeof confirmation>) {
    setConfirmation(next);
    setConfirmationNote("");
    setConfirmationError("");
  }

  const positions = member.positions.join(", ");
  const partlyPaid = Number(member.paidAmount) > 0 && Number(member.outstandingAmount) > 0;

  return <Dialog
    title={member.personName ?? t("Member")}
    description={`${round.label} · Position ${positions}${member.coMemberNames.length ? ` · with ${member.coMemberNames.join(", ")}` : ""}`}
    busy={pending}
    placement="right"
    onClose={onClose}
  >
    {error && <Notice tone="error">{error}</Notice>}
    {confirmation && <ConfirmationDialog
      title={confirmation.kind === "waive" ? t("Waive penalty?") : confirmation.approved ? t("Approve payment?") : t("Reject payment request?")}
      description={confirmation.kind === "waive"
        ? t("Waive the {amount} penalty for {reason}?", { amount: money(confirmation.penalty.amount), reason: confirmation.penalty.reason })
        : confirmation.approved ? t("Approve and record this payment request?") : t("Reject this payment request?")}
      confirmLabel={confirmation.kind === "waive" ? t("Waive penalty") : confirmation.approved ? t("Approve and record") : t("Reject request")}
      confirmVariant={confirmation.kind === "waive" || !confirmation.approved ? "danger" : "primary"}
      busy={pending}
      onCancel={() => setConfirmation(null)}
      onConfirm={() => void confirmMemberAction()}
    >
      <Field
        id="equb-confirmation-note"
        label={confirmation.kind === "waive" ? t("Reason for waiving") : confirmation.approved ? t("Note for the member") : t("Reason for rejection")}
        optional={confirmation.kind === "payment" && confirmation.approved}
      >
        <Input
          id="equb-confirmation-note"
          value={confirmationNote}
          maxLength={500}
          required={confirmation.kind === "waive" || !confirmation.approved}
          autoFocus
          disabled={pending}
          onChange={event => { setConfirmationNote(event.target.value); setConfirmationError(""); }}
        />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      {confirmationError && <Notice tone="error">{confirmationError}</Notice>}
    </ConfirmationDialog>}

    {requests.map(request => (
      <div key={request.requestId} style={{ margin: "0 0 1rem 0", padding: "0.75rem", background: "var(--ui-surface-muted, #f9fafb)", borderRadius: "0.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Reported by the member")}</h4>
        <dl className="ui-config-grid">
          <div><dt>{t("Amount")}</dt><dd>{money(request.amount)}</dd></div>
          <div><dt>{t("Method")}</dt><dd>{t(paymentMethodLabel(request.paymentMethod))}</dd></div>
          <div><dt>{t("Paid on")}</dt><dd>{formatDate(request.paidAt, t.locale)}</dd></div>
          <div><dt>{t("Transaction ID")}</dt><dd>{request.externalReference ?? "—"}</dd></div>
          <div><dt>{t("Evidence")}</dt><dd>{request.evidenceFileId
            ? <a href={`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(request.evidenceFileId)}`} target="_blank" rel="noreferrer noopener">{t("Open")}</a>
            : "—"}</dd></div>
          {request.memberNote && <div style={{ gridColumn: "1 / -1" }}><dt>{t("Member note")}</dt><dd>{request.memberNote}</dd></div>}
        </dl>
        {canRecord && <div className="ui-actions" style={{ gap: "0.5rem", marginTop: "0.5rem" }}>
          <Button type="button" disabled={pending} onClick={() => openConfirmation({ kind: "payment", requestId: request.requestId, approved: true })}>{t("Approve and record")}</Button>
          <Button type="button" variant="ghost" disabled={pending} onClick={() => openConfirmation({ kind: "payment", requestId: request.requestId, approved: false })}>{t("Reject")}</Button>
        </div>}
      </div>
    ))}

    {payments.length > 0 && (
      <div style={{ margin: "0 0 1rem 0" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Payments")}</h4>
        <DataTable caption={t("Payments recorded for this round")}>
          <thead><tr><th scope="col">{t("Paid on")}</th><th scope="col">{t("Amount")}</th><th scope="col">{t("Method")}</th><th scope="col">{t("Status")}</th></tr></thead>
          <tbody>
            {payments.map(p => (
              <tr key={p.paymentId}>
                <td>{formatDate(p.paidAt, t.locale)}</td>
                <td>{money(p.amount)}</td>
                <td>{t(paymentMethodLabel(p.paymentMethod))}</td>
                <td><StatusBadge status={p.status} /></td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
    )}

    <dl className="ui-config-grid">
      <div><dt>{t("Status")}</dt><dd><StatusBadge status={memberStatus(member).status} /></dd></div>
      <div><dt>{t("Expected")}</dt><dd>{money(member.expectedAmount)}</dd></div>
      <div><dt>{t("Paid")}</dt><dd>{money(member.paidAmount)}</dd></div>
      <div><dt>{t("Outstanding")}</dt><dd>{money(member.outstandingAmount)}</dd></div>
    </dl>

    {!details ? <LoadingState label={t("Loading record...")} /> : <>
      {canRecord && action === "none" && <div className="ui-actions" style={{ flexWrap: "wrap", gap: "0.5rem", marginTop: "1.25rem" }}>
        {(Number(member.outstandingAmount) > 0 || unpaidPenalties.length > 0) && (
          <Button type="button" variant="primary" onClick={() => { setAction("record"); setError(""); }}>
            {partlyPaid ? t("Fulfil remaining") : t("Add payment")}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={() => { setAction("penalty"); setError(""); }}>{t("Add penalty")}</Button>
      </div>}
      {isMemberSelf && action === "none" && (Number(member.outstandingAmount) > 0 || unpaidPenalties.length > 0) && (
        <div className="ui-actions" style={{ marginTop: "1.25rem" }}>
          <Button type="button" variant="primary" onClick={() => { setAction("record"); setError(""); }}>{t("Report payment")}</Button>
        </div>
      )}

      {action === "record" && <form noValidate onSubmit={isMemberSelf ? reportPayment : recordPayment} style={{ display: "grid", gap: "var(--ui-space-4, 1rem)", marginTop: "1.25rem" }}>
        {isMemberSelf && <p className="ui-help">{t("Your collector confirms this before it appears on your record.")}</p>}
        <Field id="round-amount" label={isMemberSelf ? t("Amount for {label}", { label: round.label }) : t("Saving for {label}", { label: round.label })}>
          <Input name="amount" type="number" min={0} step={0.01} value={roundAmount} onChange={e => setRoundAmount(e.target.value)} disabled={pending} autoFocus />
        </Field>
        {/* A penalty is settled in full or not at all, so it is a choice, not an amount. */}
        {!!unpaidPenalties.length && <div style={{ display: "grid", gap: "0.5rem" }}>
          {unpaidPenalties.map(p => (
            <label key={p.savingPenaltyId} htmlFor={`pay-penalty-${p.savingPenaltyId}`} style={{ display: "flex", alignItems: "center", gap: "0.5rem", margin: 0, cursor: "pointer", fontSize: "0.875rem" }}>
              <input
                id={`pay-penalty-${p.savingPenaltyId}`} type="checkbox" disabled={pending}
                style={{ width: "16px", height: "16px", margin: 0, flexShrink: 0 }}
                checked={payPenalties.includes(p.savingPenaltyId)}
                onChange={e => setPayPenalties(prev => e.target.checked
                  ? [...prev, p.savingPenaltyId]
                  : prev.filter(id => id !== p.savingPenaltyId))}
              />
              Also pay the {money(p.outstandingAmount)} penalty in full
            </label>
          ))}
        </div>}
        <Field id="round-method" label={t("Payment method")}>
          <Select name="paymentMethod" value={method} onChange={e => setMethod(e.target.value)} disabled={pending}>
            {paymentMethodOptions.map(o => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
          </Select>
        </Field>
        <Field required id="round-paid-at" label={t("Payment date")}>
          <Input name="paidAt" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} disabled={pending} />
        </Field>
        {isTransfer(method) && <>
          <Field id="round-reference" label={t("Transaction ID")}>
            <Input name="externalReference" maxLength={200} placeholder="e.g. TXN-123456" disabled={pending} />
          </Field>
          <EvidenceUpload
            id="round-evidence" tenantId={tenantId} hint={evidenceHint(method)}
            value={evidenceFileId} disabled={pending} onChange={setEvidenceFileId}
          />
        </>}

        {/* Someone who will miss the next collection can settle it now, on one payment. */}
        {!!laterRounds.length && <div style={{ margin: "1rem 0", padding: "0.75rem", background: "var(--ui-surface-muted, #f9fafb)", borderRadius: "0.5rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.5rem" }}>
            <h4 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 600 }}>{t("Also cover later rounds")}</h4>
            {aheadTotal > 0 && <strong>{money(String(aheadTotal))}</strong>}
          </div>
          {laterRounds.map(entry => (
            <div key={entry.round.roundNo} style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", gap: "0.5rem", padding: "0.3rem 0", borderBottom: "1px solid var(--ui-border, #e5e7eb)" }}>
              <span style={{ flex: "1 1 0", minWidth: 0, fontSize: "0.875rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{entry.round.label} · owes {money(entry.member.outstandingAmount)}</span>
              <Input
                style={{ width: "5.5rem", flexShrink: 0 }}
                type="number" min={0} step={0.01} max={Number(entry.member.outstandingAmount)} placeholder="0"
                value={ahead[String(entry.round.roundNo)] ?? ""} disabled={pending}
                onChange={e => setAhead(prev => ({ ...prev, [String(entry.round.roundNo)]: e.target.value }))}
              />
              <Button type="button" variant="ghost" style={{ flexShrink: 0 }} disabled={pending} onClick={() => setAhead(prev => ({
                ...prev, [String(entry.round.roundNo)]: entry.member.outstandingAmount,
              }))}>{t("Full")}</Button>
            </div>
          ))}
        </div>}

        {grandTotal > 0 && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.75rem 0", borderTop: "1px solid var(--ui-border, #e5e7eb)", fontWeight: 600 }}>
          <span>{t("Total")}</span>
          <span>{money(String(grandTotal))}</span>
        </div>}
        {isMemberSelf && <Field id="round-note" label={t("Note (optional)")}>
          <Input name="memberNote" maxLength={500} disabled={pending} />
        </Field>}
        <div className="ui-dialog-footer">
          <Button variant="secondary" type="button" disabled={pending} onClick={() => { setAction("none"); setError(""); }}>{t("Back")}</Button>
          <Button disabled={pending}>{pending ? (isMemberSelf ? t("Sending...") : t("Recording...")) : (isMemberSelf ? t("Report payment") : t("Record payment"))}</Button>
        </div>
      </form>}

      {action === "penalty" && <form noValidate onSubmit={addPenalty} style={{ marginTop: "1.25rem" }}>
        <Field
          id="round-penalty-amount" label={t("Penalty amount")} optional
          hint={suggested ? t("Leave blank to use this cycle's rule ({suggested}).", { suggested: money(suggested) }) : undefined}
        >
          <Input name="amount" type="number" min={0.01} step={0.01} defaultValue={suggested ?? ""} disabled={pending} autoFocus />
        </Field>
        <Field required id="round-penalty-reason" label={t("Reason")}>
          <Input name="reason" required maxLength={500} disabled={pending} />
        </Field>
        {member.obligationIds.length > 1 && (
          <p className="ui-help">Applied to each of this member's {member.obligationIds.length} positions in this round.</p>
        )}
        <div className="ui-dialog-footer">
          <Button variant="secondary" type="button" disabled={pending} onClick={() => { setAction("none"); setError(""); }}>{t("Back")}</Button>
          <Button disabled={pending}>{pending ? t("Adding...") : t("Add penalty")}</Button>
        </div>
      </form>}

      {!!penalties.length && <div style={{ marginTop: "1.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Penalties")}</h4>
        <DataTable caption={t("Penalties")}>
          <thead><tr><th scope="col">{t("Amount")}</th><th scope="col">{t("Reason")}</th><th scope="col">{t("Status")}</th><th scope="col">{t("Actions")}</th></tr></thead>
          <tbody>
            {penalties.map(p => (
              <tr key={p.savingPenaltyId}>
                <td>{money(p.amount)}</td>
                <td>{p.reason}</td>
                <td><StatusBadge status={p.status} /></td>
                <td>{canRecord && p.status !== "WAIVED" && Number(p.paidAmount) === 0 && (
                  <Button type="button" variant="ghost" disabled={pending} onClick={() => openConfirmation({ kind: "waive", penalty: p })}>{t("Waive")}</Button>
                )}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>}

      {!!payments.length && <div style={{ marginTop: "1.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Payments")}</h4>
        <DataTable caption={t("Payments against this round")}>
          <thead><tr>
            <th scope="col">{t("Date")}</th><th scope="col">{t("Amount")}</th><th scope="col">{t("Method")}</th>
            <th scope="col">{t("Reference")}</th><th scope="col">{t("Evidence")}</th>
          </tr></thead>
          <tbody>
            {payments.map(p => (
              <tr key={p.paymentId}>
                <td>{formatDate(p.paidAt, t.locale)}</td>
                <td>{money(p.amount)}</td>
                <td>{t(paymentMethodLabel(p.paymentMethod))}</td>
                <td>{p.externalReference ?? "—"}</td>
                <td>{p.evidenceFileId
                  ? <a href={`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(p.evidenceFileId)}`} target="_blank" rel="noreferrer noopener">{t("Open")}</a>
                  : "—"}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>}

    </>}
  </Dialog>;
}
