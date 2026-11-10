"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { EqubCycle, EqubParticipation, EqubParticipantPage, EqubContributionHistoryItem, EqubCoParticipant } from "../../../../../packages/contracts/src/equb/index";
import type { PersonIdentity } from "../../../../../packages/contracts/src/platform/person";
import { Button, SectionCard, StatusBadge, DataTable, Notice, EmptyState, LoadingState, Field, Input, Select, DirectoryTable, DirectoryToolbar } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { formErrors } from "../../components/ui/forms";
import { equbRequest } from "./request";

export function CycleParticipants({ tenantId, workspaceId, cycle, actions, refresh }: {
  tenantId: string; workspaceId: string; cycle: EqubCycle; actions: string[]; refresh: () => Promise<void>;
}) {
  const path = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}`;
  const persons = `/api/platform/tenants/${encodeURIComponent(tenantId)}/persons`;
  const [roster, setRoster] = useState<EqubParticipantPage>();
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [payoutFilter, setPayoutFilter] = useState("ALL");
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [activePosition, setActivePosition] = useState<EqubParticipation>();
  const [dialogMode, setDialogMode] = useState<"details" | "position" | "deactivate" | "edit">();
  const [contributionHistory, setContributionHistory] = useState<EqubContributionHistoryItem[]>();
  const [modal, setModal] = useState(false);
  const [pending, setPending] = useState(false), [error, setError] = useState(""), [dialogError, setDialogError] = useState(""), [success, setSuccess] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [coPickerOpen, setCoPickerOpen] = useState(false);
  const [pendingCoShare, setPendingCoShare] = useState("");
  const [pendingCoName, setPendingCoName] = useState("");
  const [editCoMembers, setEditCoMembers] = useState<{ personName: string; fraction: number }[]>([]);
  const [coParticipants, setCoParticipants] = useState<{ personName: string; fraction: number }[]>([]);
  const [hasCoMember, setHasCoMember] = useState(false);
  const [editHasCoMember, setEditHasCoMember] = useState(false);
  const [savingChoice, setSavingChoice] = useState("1");
  const [positionCount, setPositionCount] = useState(1);
  const [holderShare, setHolderShare] = useState("1");
  const lock = useRef(false);

  async function run(work: () => Promise<void>, inDialog = false) {
    if (lock.current) return;
    lock.current = true; setPending(true); inDialog ? setDialogError("") : setError("");
    try { await work(); } catch (e) { const message = e instanceof Error ? e.message : "We couldn't complete this action."; inDialog ? setDialogError(message) : setError(message); }
    finally { lock.current = false; setPending(false); }
  }

  async function load() {
    const query = new URLSearchParams({ page: String(pageNumber), pageSize: String(pageSize), search: appliedSearch, status: statusFilter, payoutStatus: payoutFilter });
    const page = await equbRequest<EqubParticipantPage>(`${path}/participants?${query}`);
    setRoster(page);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => { void run(() => load()); }, [path, cycle.lifecycleStatus, pageNumber, pageSize, appliedSearch, statusFilter, payoutFilter]);


  function close() {
    setModal(false); setErrors({}); setDialogError(""); setCoParticipants([]);
    setCoPickerOpen(false); setPendingCoShare(""); setPendingCoName(""); setHasCoMember(false);
    setSavingChoice("1");
    setPositionCount(1); setHolderShare("1");
  }

  // Register a brand-new member (create the Person) and enroll them in one step, auto-assigning the next position.
  async function registerMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    const data = new FormData(form);
    const fullName = String(data.get("name") ?? "").trim();
    const parts = fullName.split(/\s+/).filter(Boolean);
    const [givenName, fatherName, grandfatherName] = [parts[0], parts[1], parts.slice(2).join(" ") || undefined];
    const phone = String(data.get("phone") ?? "").trim();
    const alternatePhone = String(data.get("alternatePhone") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const role = String(data.get("role") ?? "Member").trim();
    await run(async () => {
      const person = await equbRequest<PersonIdentity>(persons, {
        givenName, ...(fatherName ? { fatherName } : {}), ...(grandfatherName ? { grandfatherName } : {}),
        ...(phone ? { phone } : {}), ...(alternatePhone ? { alternatePhone } : {}),
        ...(email ? { email } : {}),
      });
      const enrolled = await equbRequest<EqubParticipation>(`${path}/participants`, {
        personId: person.personId,
        positionCount: hasCoMember ? 1 : positionCount,
        contributionFraction: hasCoMember ? Number(holderShare) : 1,
        ...(coParticipants.length ? { coParticipants: coParticipants.map(c => ({ name: c.personName, contributionFraction: c.fraction })) } : {}),
      });
      if (role && role !== "Member") {
        await equbRequest(`${path}/participants/${encodeURIComponent(enrolled.cycleParticipationId)}/profile`, { name: fullName, phone, ...(alternatePhone ? { alternatePhone } : {}), email, role }, "PUT");
      }
      close(); setSuccess("Member registered and enrolled in this cycle."); await load();
    }, true);
  }
  function closePositionDialog() { setDialogMode(undefined); setActivePosition(undefined); setContributionHistory(undefined); setDialogError(""); setErrors({}); setCoPickerOpen(false); setPendingCoShare(""); setPendingCoName(""); setEditHasCoMember(false); setEditCoMembers([]); }

  async function openDetails(position: EqubParticipation) {
    setActivePosition(position);
    setDialogMode("details");
    setContributionHistory(undefined);
    try {
      const values = await equbRequest<EqubContributionHistoryItem[]>(
        `${path}/participants/${encodeURIComponent(position.cycleParticipationId)}/contributions`
      );
      setContributionHistory(values);
    } catch {
      setContributionHistory([]);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length || !activePosition) return;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const alternatePhone = String(data.get("alternatePhone") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const role = String(data.get("role") ?? "").trim();
    await run(async () => {
      await equbRequest(
        `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/profile`,
        { name, phone, alternatePhone, email, role },
        "PUT"
      );
      const wantedPosition = Number(String(data.get("participationNo") ?? "").trim());
      if (canEdit && wantedPosition && !ownPositions(activePosition).includes(wantedPosition)) {
        await equbRequest(
          `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/position`,
          { participationNo: wantedPosition },
          "PUT"
        );
      }
      const heldNow = heldPositionCount(activePosition);
      const wasShared = (activePosition.contributionFraction ?? 1) !== 1
        || (activePosition.coParticipants ?? []).length > 0;
      if (canEdit && editHasCoMember) {
        // The holder's share and every co-member go together, so neither waits on
        // the other to leave room.
        await equbRequest(
          `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/shares`,
          {
            contributionFraction: Number(holderShare || 1),
            coParticipants: editCoMembers.map(co => ({ name: co.personName, contributionFraction: co.fraction })),
          },
          "PUT"
        );
      } else if (canEdit && wasShared) {
        // Leaving a shared position means taking it in full again.
        await equbRequest(
          `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/shares`,
          { contributionFraction: 1, coParticipants: [] },
          "PUT"
        );
      }
      if (canEdit && !editHasCoMember && positionCount !== heldNow) {
        await equbRequest(
          `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/positions`,
          { positionCount },
          "PUT"
        );
      }
      closePositionDialog(); setSuccess("Member profile updated."); await load();
    }, true);
  }

  async function reactivate() {
    if (!activePosition) return;
    await run(async () => {
      await equbRequest(
        `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/reactivate`,
        {},
        "PUT",
      );
      closePositionDialog(); setSuccess("Member activated."); await load();
    }, true);
  }

  async function deactivate() {
    if (!activePosition) return;
    await run(async () => {
      await equbRequest(`${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}`, undefined, "DELETE");
      closePositionDialog(); setSuccess("Member deactivated."); await load();
    }, true);
  }

  const hasEnrollPermission = actions.includes("EQUB_PARTICIPATION_CREATE") && (actions.includes("PERSON_READ") || actions.includes("PERSON_CREATE"));
  const isCycleFinished = ["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"].includes(cycle.lifecycleStatus);
  const canAddMember = hasEnrollPermission && !isCycleFinished;
  const canEnroll = cycle.lifecycleStatus === "READY" && hasEnrollPermission;
  const canEdit = hasEnrollPermission && !isCycleFinished;
  // One full saving earns one position, so a member saving N full savings takes N positions.
  const savingOptions = [
    { value: "1", label: "1 full saving" },
    { value: "2", label: "Double" },
    { value: "3", label: "Triple" },
    { value: "custom", label: "Custom" },
    { value: "shared", label: "Shared with others" },
  ];

  /** Which of the three controls the saving select is currently showing. */
  function savingChoiceOf(count: number, shared: boolean) {
    if (shared) return "shared";
    return count > 3 ? "custom" : String(count);
  }

  /** The saving choice decides both how many positions are taken and whether the
      position is split, so one control sets both instead of a separate checkbox. */
  function chooseSaving(value: string, forEdit = false) {
    const setShared = forEdit ? setEditHasCoMember : setHasCoMember;
    if (value === "shared") {
      setShared(true);
      setSavingChoice("shared");
      setPositionCount(1);
      setHolderShare("0.5");
      return;
    }
    setShared(false);
    setCoParticipants([]);
    setCoPickerOpen(false);
    setPendingCoShare("");
    setHolderShare("1");
    setSavingChoice(value);
    // Custom keeps its own number; the named choices set it directly.
    if (value !== "custom") setPositionCount(Number(value));
    else setPositionCount(current => (current > 3 ? current : 4));
  }
  // A share is a portion of a single position; shares on a position must total one.
  const shareOptions = [
    { value: "0.5", label: "1/2" },
    { value: "0.3333", label: "1/3" },
    { value: "0.6667", label: "2/3" },
    { value: "0.25", label: "1/4" },
    { value: "0.75", label: "3/4" },
    { value: "0.2", label: "1/5" },
    { value: "0.125", label: "1/8" },
  ];
  const SHARE_TOLERANCE = 0.01;
  const assignedShare = (hasCoMember ? Number(holderShare) : 1)
    + coParticipants.reduce((total, co) => total + co.fraction, 0);
  const remainingShare = 1 - assignedShare;
  const sharesComplete = Math.abs(remainingShare) <= SHARE_TOLERANCE;

  /** The biggest listed share that still fits in what is free, so the dropdown
      always opens on a usable value rather than a blank. */
  function defaultCoShare(left: number) {
    const fits = shareOptions.filter(o => Number(o.value) <= left + SHARE_TOLERANCE);
    return fits.length ? fits.reduce((best, o) => Number(o.value) > Number(best.value) ? o : best).value : "";
  }

  function formatShare(v: number): string {
    const named: Array<[number, string]> = [
      [1, "full"], [0.5, "1/2"], [0.3333, "1/3"], [0.6667, "2/3"],
      [0.25, "1/4"], [0.75, "3/4"], [0.2, "1/5"], [0.125, "1/8"],
    ];
    const match = named.find(([amount]) => Math.abs(v - amount) < 0.005);
    return match ? match[1] : String(v);
  }

  /** Starts the edit dialog from the member's real saving and positions. */
  function openEdit(row: EqubParticipation) {
    const shared = (row.coParticipants ?? []).length > 0 || (row.contributionFraction ?? 1) !== 1;
    const held = heldPositionCount(row);
    setEditHasCoMember(shared);
    setPositionCount(held);
    setSavingChoice(savingChoiceOf(held, shared));
    setHolderShare(String(row.contributionFraction ?? 1));
    setDialogMode("edit");
  }

  /** Every position number this member holds, not just the one being edited. */
  function ownPositions(row: EqubParticipation) {
    return (row.positions ?? String(row.participationNo))
      .split(",")
      .map(part => Number(part.trim()))
      .filter(Boolean);
  }

  /** Maps every position number in the cycle to the member holding it. */
  function positionHolders() {
    const held = new Map<number, { name: string; personId: string }>();
    for (const row of roster?.items ?? []) {
      if (row.currentStatus !== "ACTIVE") continue;
      for (const part of (row.positions ?? String(row.participationNo)).split(",")) {
        const no = Number(part.trim());
        if (no) held.set(no, { name: row.personName ?? "another member", personId: row.personId });
      }
    }
    return held;
  }

  /** A member holds one or more positions, listed as the numbers they own. */
  function heldPositionCount(row: EqubParticipation) {
    return row.positions ? row.positions.split(",").filter(part => part.trim()).length : 1;
  }

  function positionsLabel(row: EqubParticipation) {
    const held = row.positions ?? String(row.participationNo);
    const shared = (row.coParticipants?.length ?? 0) > 0 || (row.contributionFraction ?? 1) !== 1;
    return shared ? `${held} (shared)` : held;
  }

  /** What this member puts in each round: a full share, several, or part of one. */
  function savingLabel(row: EqubParticipation) {
    const perShare = Number(cycle.snapshot.rules.contributionAmount || 0);
    const share = row.contributionFraction ?? 1;
    return amount(String(perShare * heldPositionCount(row) * share), row.currency);
  }

  function amount(value?: string, currency = cycle.snapshot.rules.currency) {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(value ?? 0));
  }

  return <div aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(() => load())}>Try again</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    <SectionCard title="Cycle members" description="Each row is a membership position in this cycle. Click any row to view full details." actions={canAddMember && <Button disabled={pending} onClick={() => { setDialogError(""); setModal(true); }}>Add member</Button>}>
      {!roster ? !error && <LoadingState label="Loading member positions..." /> : null}
      {roster && <>
        <DirectoryToolbar search={search} onSearchChange={value => { setSearch(value); setPageNumber(1); }} searchPlaceholder="Search members, phone, or position" filters={[
          { id: "position-status", label: "Position status", value: statusFilter, onChange: value => { setStatusFilter(value); setPageNumber(1); }, options: [{ value: "ACTIVE", label: "Active" }, { value: "WITHDRAWN", label: "Withdrawn" }] },
          { id: "payout-status", label: "Payout status", value: payoutFilter, onChange: value => { setPayoutFilter(value); setPageNumber(1); }, options: [{ value: "NOT_SCHEDULED", label: "Not scheduled" }, { value: "ORDER_ASSIGNED", label: "Order assigned" }, { value: "AUTHORIZED", label: "Authorized" }, { value: "PARTIALLY_PAID", label: "Partially paid" }, { value: "PAID", label: "Paid" }] },
        ]} onClearFilters={() => { setSearch(""); setStatusFilter("ALL"); setPayoutFilter("ALL"); setPageNumber(1); }} idPrefix="equb-participants" />
        {roster.items.length > 0 ? <DirectoryTable caption="Cycle member positions" pagination={{ currentPage: pageNumber, totalPages: Math.max(1, Math.ceil(roster.totalItems / pageSize)), totalItems: roster.totalItems, pageSize, onPageChange: setPageNumber, onPageSizeChange: size => { setPageSize(size); setPageNumber(1); } }}>
          <thead>
            <tr>
              <th scope="col">Full name</th>
              <th scope="col">Positions</th>
              <th scope="col">Phone / email</th>
              <th scope="col">Role</th>
              <th scope="col">Saving</th>
              <th scope="col">Status</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {roster.items.map(row => (
              <tr
                key={row.cycleParticipationId}
                onClick={() => void openDetails(row)}
                style={{ cursor: "pointer" }}
              >
                <td>{row.personName ?? (actions.includes("PERSON_READ") ? "Name unavailable" : "Restricted")}</td>
                <td>{positionsLabel(row)}</td>
                <td>{row.phone ?? row.email ?? (actions.includes("PERSON_READ") ? "Not provided" : "Restricted")}</td>
                <td>{row.role ?? "Member"}</td>
                <td>{savingLabel(row)}</td>
                <td><StatusBadge status={row.currentStatus} /></td>
                <td>
                  <div className="ui-actions" onClick={e => e.stopPropagation()}>
                    <Button type="button" variant="ghost" onClick={() => { setActivePosition(row); openEdit(row); }}>Edit</Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DirectoryTable> : <EmptyState title={roster.totalItems ? "No positions on this page" : (search || statusFilter !== "ALL" || payoutFilter !== "ALL" ? "No matching members" : "No members yet")} action={(search || statusFilter !== "ALL" || payoutFilter !== "ALL") && <Button variant="secondary" onClick={() => { setSearch(""); setStatusFilter("ALL"); setPayoutFilter("ALL"); setPageNumber(1); }}>Clear filters</Button>}>{roster.totalItems ? "Choose another page." : cycle.lifecycleStatus === "READY" ? "Register a member and assign one or more positions in this cycle." : "No positions have been enrolled in this cycle."}</EmptyState>}
      </>}
      {cycle.lifecycleStatus === "ACTIVE" && <Notice>This cycle is active. Ordinary member setup is closed.</Notice>}
    </SectionCard>
    {modal && <Dialog title="Add member" placement="right" busy={pending} onClose={close}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <form noValidate data-member-register onSubmit={registerMember}>
        <Field id="register-name" label="Full name" hint="e.g. Dawit Bekele Tadesse" error={errors["register-name"]}><Input name="name" required minLength={2} maxLength={200} disabled={pending} autoFocus /></Field>
        <Field id="register-phone" label="Phone number" hint="E.g. +251911223344" error={errors["register-phone"]}><Input name="phone" type="tel" required minLength={5} maxLength={64} disabled={pending} /></Field>
        <Field id="register-alternate-phone" label="Additional phone number" optional error={errors["register-alternate-phone"]}><Input name="alternatePhone" type="tel" maxLength={64} disabled={pending} /></Field>
        <Field id="register-email" label="Email address" optional error={errors["register-email"]}><Input name="email" type="email" maxLength={254} disabled={pending} /></Field>
        <Field id="register-role" label="Role"><Select name="role" defaultValue="Member" disabled={pending}><option value="Member">Member</option><option value="Collector">Collector</option><option value="Secretary">Secretary</option><option value="Chairperson">Chairperson</option></Select></Field>
        <Field id="register-saving" label="Saving" hint="One full saving takes one position.">
          <Select name="saving" value={savingChoiceOf(positionCount, hasCoMember)} onChange={e => chooseSaving(e.target.value)} disabled={pending}>
            {savingOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        {!hasCoMember && savingChoice === "custom" && (
          <Field id="register-saving-count" label="How many full savings">
            <Input
              type="number" min={1} max={20} value={String(positionCount)} disabled={pending}
              onChange={e => setPositionCount(Math.max(1, Number(e.target.value) || 1))}
            />
          </Field>
        )}
        {hasCoMember && (
          <div style={{ margin: "1rem 0", padding: "0.75rem", background: "var(--ui-surface-muted, #f9fafb)", borderRadius: "0.5rem" }}>
            <Field id="register-holder-share" label="This member's share">
              <Select value={holderShare} onChange={e => setHolderShare(e.target.value)} disabled={pending}>
                {shareOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </Field>
            {coParticipants.length > 0 && <div style={{ marginBottom: "0.5rem" }}>
              {coParticipants.map((co, i) => <div key={co.personName} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.4rem 0", borderBottom: "1px solid var(--ui-border, #e5e7eb)" }}>
                <span style={{ flex: 1 }}>{co.personName}</span>
                <Select value={String(co.fraction)} onChange={e => setCoParticipants(prev => prev.map((c, j) => j === i ? { ...c, fraction: Number(e.target.value) } : c))} disabled={pending}>
                  {shareOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
                <Button type="button" variant="ghost" disabled={pending} onClick={() => setCoParticipants(prev => prev.filter((_, j) => j !== i))}>Remove</Button>
              </div>)}
            </div>}
            {coPickerOpen ? <div style={{ padding: "0.75rem", background: "var(--ui-surface, #fff)", borderRadius: "0.4rem", border: "1px solid var(--ui-border, #e5e7eb)" }}>
              <Field id="enroll-co-name" label="Co-member name">
                <Input value={pendingCoName} maxLength={200} disabled={pending} autoFocus
                  onChange={e => setPendingCoName(e.target.value)} />
              </Field>
              <Field id="enroll-co-share" label="Their share">
                <Select value={pendingCoShare} onChange={e => setPendingCoShare(e.target.value)} disabled={pending}>
                  {shareOptions.filter(o => Number(o.value) <= remainingShare + SHARE_TOLERANCE)
                    .map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              </Field>
              <div className="ui-actions">
                <Button type="button" variant="secondary" disabled={pending || pendingCoName.trim().length < 2}
                  onClick={() => {
                    setCoParticipants(prev => [...prev, { personName: pendingCoName.trim(), fraction: Number(pendingCoShare) }]);
                    setCoPickerOpen(false); setPendingCoName(""); setPendingCoShare("");
                  }}>Add</Button>
                <Button type="button" variant="ghost" disabled={pending} onClick={() => { setCoPickerOpen(false); setPendingCoName(""); setPendingCoShare(""); }}>Cancel</Button>
              </div>
            </div> : remainingShare > SHARE_TOLERANCE && (
              <Button type="button" variant="ghost" disabled={pending} onClick={() => { setPendingCoShare(defaultCoShare(remainingShare)); setCoPickerOpen(true); }}>+ Add co-member</Button>
            )}
            <p className="ui-help" style={{ margin: "0.5rem 0 0 0", color: sharesComplete ? undefined : "var(--ui-error, #b91c1c)" }}>
              {sharesComplete
                ? "Shares add up to one full saving."
                : remainingShare > 0
                  ? `${formatShare(Number(remainingShare.toFixed(4)))} of the position is still unassigned.`
                  : "The shares add up to more than one full saving."}
            </p>
          </div>
        )}
        <div className="ui-dialog-footer"><Button disabled={pending || (hasCoMember && !sharesComplete)}>{pending ? "Registering..." : "Register member"}</Button></div>
      </form>
    </Dialog>}
    {dialogMode === "details" && activePosition && <Dialog title={activePosition.personName ?? "Member details"} placement="right" onClose={closePositionDialog}>
      <dl className="ui-config-grid">
        <div><dt>Full name</dt><dd>{activePosition.personName ?? (actions.includes("PERSON_READ") ? "Name unavailable" : "Restricted")}</dd></div>
        <div><dt>Phone</dt><dd>{activePosition.phone ?? (actions.includes("PERSON_READ") ? "Not provided" : "Restricted")}</dd></div>
        {activePosition.alternatePhone && (
          <div><dt>Additional phone</dt><dd>{activePosition.alternatePhone}</dd></div>
        )}
        <div><dt>Email</dt><dd>{activePosition.email ?? (actions.includes("PERSON_READ") ? "Not provided" : "Restricted")}</dd></div>
        <div><dt>Role</dt><dd>{activePosition.role ?? "Member"}</dd></div>
        <div><dt>Assigned positions</dt><dd>{activePosition.positions ?? activePosition.participationNo}</dd></div>
        <div><dt>Share of position</dt><dd>{formatShare(activePosition.contributionFraction ?? 1)}</dd></div>
        {activePosition.coParticipants && activePosition.coParticipants.length > 0 && (
          <div style={{ gridColumn: "1 / -1" }}><dt>Co-participants</dt><dd>
            {activePosition.coParticipants.map(co => (
              <div key={co.coParticipationId}>{co.personName ?? "Co-member"} · {formatShare(Number(co.contributionFraction))}</div>
            ))}
          </dd></div>
        )}
        <div><dt>Enrollment date</dt><dd>{activePosition.joinedAt ? formatDate(activePosition.joinedAt) : "Unavailable"}</dd></div>
        <div><dt>Position status</dt><dd><StatusBadge status={activePosition.currentStatus} /></dd></div>
        <div><dt>Turn / Winning round</dt><dd>{activePosition.turnNo ? `Round ${activePosition.turnNo}` : "Not assigned"}</dd></div>
        <div><dt>Expected contributions</dt><dd>{amount(activePosition.expectedContributions, activePosition.currency)}</dd></div>
        <div><dt>Recorded contributions</dt><dd>{amount(activePosition.recordedContributions, activePosition.currency)}</dd></div>
        <div><dt>Outstanding</dt><dd>{amount(activePosition.outstandingAmount, activePosition.currency)}</dd></div>
        <div><dt>Payout status</dt><dd><StatusBadge status={activePosition.payoutStatus ?? "NOT_SCHEDULED"} /></dd></div>
      </dl>

      <div style={{ marginTop: "1.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>Recent contribution history (latest 5)</h4>
        {!contributionHistory ? (
          <LoadingState label="Loading recent contributions..." />
        ) : contributionHistory.length > 0 ? (
          <DataTable caption="Recent contributions">
            <thead>
              <tr>
                <th scope="col">Due</th>
                <th scope="col">Expected</th>
                <th scope="col">Recorded</th>
                <th scope="col">Status</th>
                <th scope="col">Payments</th>
              </tr>
            </thead>
            <tbody>
              {[...contributionHistory].slice(-5).reverse().map(item => (
                <tr key={item.obligationId}>
                  <td>{item.dueDate ?? (item.dueSessionNo ? `Session ${item.dueSessionNo}` : "Not scheduled")}</td>
                  <td>{amount(item.expectedAmount, item.currency)}</td>
                  <td>{amount(item.recordedAmount, item.currency)}</td>
                  <td><StatusBadge status={item.status} /></td>
                  <td>
                    {item.payments.length ? item.payments.map((p, i) => (
                      <div key={`${p.paidAt}-${i}`}>{amount(p.amount, item.currency)} · ${p.method} · ${p.status}</div>
                    )) : "No payments"}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <p style={{ color: "var(--ui-muted, #6b7280)", fontSize: "0.875rem" }}>No contribution history recorded for this position.</p>
        )}
      </div>

      <div className="ui-dialog-footer">
        <Button type="button" variant="primary" onClick={() => { openEdit(activePosition); }}>Edit</Button>
      </div>
    </Dialog>}
    {dialogMode === "edit" && activePosition && <Dialog title={activePosition.personName ?? "Edit member"} placement="right" busy={pending} onClose={closePositionDialog}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <form noValidate onSubmit={saveProfile}>
        <Field id="edit-participant-name" label="Full name" error={errors["name"]}>
          <Input name="name" defaultValue={activePosition.personName ?? ""} required disabled={pending} autoFocus />
        </Field>
        <Field id="edit-participant-phone" label="Phone number" hint="E.g. +251911223344" error={errors["phone"]}>
          <Input name="phone" type="tel" required minLength={5} maxLength={64} defaultValue={activePosition.phone ?? ""} disabled={pending} />
        </Field>
        <Field id="edit-participant-alternate-phone" label="Additional phone number" optional error={errors["alternatePhone"]}>
          <Input name="alternatePhone" type="tel" maxLength={64} defaultValue={activePosition.alternatePhone ?? ""} disabled={pending} />
        </Field>
        <Field id="edit-participant-email" label="Email address" hint="E.g. member@example.com" error={errors["email"]}>
          <Input name="email" type="email" defaultValue={activePosition.email ?? ""} disabled={pending} />
        </Field>
        <Field id="edit-participant-role" label="Role" hint="Tenant role assigned to this member">
          <Select name="role" defaultValue={activePosition.role ?? "Member"} disabled={pending}>
            <option value="Member">Member</option>
            <option value="Collector">Collector</option>
            <option value="Secretary">Secretary</option>
            <option value="Chairperson">Chairperson</option>
          </Select>
        </Field>
        {(() => {
          const held = positionHolders();
          const mine = ownPositions(activePosition);
          const capacity = Math.max(held.size, ...mine);
          const slots = Array.from({ length: capacity }, (_, i) => i + 1);
          return <Field
            id="edit-position"
            label={mine.length > 1 ? "Positions" : "Position"}
            hint="Choosing a position another member holds swaps the two."
          >
            <Select
              name="participationNo"
              defaultValue={String(activePosition.participationNo)}
              disabled={pending || !canEdit}
            >
              {slots.map(no => {
                const holder = held.get(no);
                return <option key={no} value={no}>
                  {mine.includes(no) ? `${no} (current)` : holder ? `${no} — ${holder.name} (swap)` : `${no} — not taken`}
                </option>;
              })}
            </Select>
          </Field>;
        })()}
        <Field id="edit-saving" label="Saving" hint="One full saving takes one position.">
          <Select
            name="saving"
            value={savingChoiceOf(positionCount, editHasCoMember)}
            onChange={e => chooseSaving(e.target.value, true)}
            disabled={pending || !canEdit}
          >
            {savingOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        {!editHasCoMember && savingChoice === "custom" && (
          <Field id="edit-saving-count" label="How many full savings">
            <Input
              type="number" min={1} max={20} value={String(positionCount)} disabled={pending || !canEdit}
              onChange={e => setPositionCount(Math.max(1, Number(e.target.value) || 1))}
            />
          </Field>
        )}
        {editHasCoMember && (() => {
          // Shares are decimals of one full saving: easier to total than fractions,
          // and what is still free is shown as the holder types.
          const coTotal = editCoMembers.reduce((total, co) => total + co.fraction, 0);
          const free = Number((1 - Number(holderShare || 0) - coTotal).toFixed(4));
          const complete = Math.abs(free) <= SHARE_TOLERANCE;
          return <div style={{ margin: "1rem 0", padding: "0.75rem", background: "var(--ui-surface-muted, #f9fafb)", borderRadius: "0.5rem" }}>
            <Field id="edit-holder-share" label="This member's share" hint="A full saving is 1.00.">
              <Input
                name="savingAmount" type="number" min={0.01} max={1} step={0.01}
                value={holderShare} disabled={pending || !canEdit}
                onChange={e => setHolderShare(e.target.value)}
              />
            </Field>

            {editCoMembers.length > 0 && <div style={{ marginBottom: "0.5rem" }}>
              {editCoMembers.map((co, index) => (
                <div key={`${co.personName}-${index}`} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.4rem 0", borderBottom: "1px solid var(--ui-border, #e5e7eb)" }}>
                  {/* minWidth 0 stops the name being squeezed to one letter per line
                      by the share box and the button beside it. */}
                  <span style={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {co.personName}
                  </span>
                  <Input
                    type="number" min={0.01} max={1} step={0.01} value={String(co.fraction)}
                    disabled={pending || !canEdit}
                    style={{ flex: "0 0 5.5rem", width: "5.5rem" }}
                    onChange={e => setEditCoMembers(prev => prev.map((row, i) =>
                      i === index ? { ...row, fraction: Number(e.target.value) } : row))}
                  />
                  {canEdit && (
                    <Button type="button" variant="ghost" disabled={pending}
                      style={{ flex: "0 0 auto" }}
                      onClick={() => setEditCoMembers(prev => prev.filter((_, i) => i !== index))}>Remove</Button>
                  )}
                </div>
              ))}
            </div>}

            {canEdit && (coPickerOpen ? <div style={{ marginTop: "0.5rem", padding: "0.75rem", background: "var(--ui-surface, #fff)", borderRadius: "0.4rem", border: "1px solid var(--ui-border, #e5e7eb)" }}>
              <Field id="co-member-name" label="Co-member name">
                <Input value={pendingCoName} maxLength={200} disabled={pending} autoFocus
                  onChange={e => setPendingCoName(e.target.value)} />
              </Field>
              <Field id="co-member-share" label="Their share" hint={`${free.toFixed(2)} of this position is free.`}>
                <Input
                  type="number" min={0.01} max={1} step={0.01} value={pendingCoShare} disabled={pending}
                  onChange={e => setPendingCoShare(e.target.value)} />
              </Field>
              <div className="ui-actions">
                <Button type="button" variant="secondary"
                  disabled={pending || pendingCoName.trim().length < 2 || !(Number(pendingCoShare) > 0)}
                  onClick={() => {
                    setEditCoMembers(prev => [...prev, { personName: pendingCoName.trim(), fraction: Number(pendingCoShare) }]);
                    setCoPickerOpen(false); setPendingCoName(""); setPendingCoShare("");
                  }}>Add</Button>
                <Button type="button" variant="ghost" disabled={pending}
                  onClick={() => { setCoPickerOpen(false); setPendingCoName(""); setPendingCoShare(""); }}>Cancel</Button>
              </div>
            </div> : (
              <Button type="button" variant="ghost" disabled={pending}
                onClick={() => {
                  setPendingCoShare(free > 0 ? free.toFixed(2) : "");
                  setCoPickerOpen(true);
                }}>+ Add co-member</Button>
            ))}

            {/* Nothing is sent until the shares make exactly one full saving. */}
            <p className="ui-help" style={{ margin: "0.5rem 0 0 0", color: complete ? undefined : "var(--ui-error, #b91c1c)" }}>
              {complete
                ? "Shares add up to one full saving."
                : free > 0
                  ? `${free.toFixed(2)} of this position is still unassigned.`
                  : `The shares add up to ${(1 - free).toFixed(2)}; they must add up to 1.00.`}
            </p>
          </div>;
        })()}
        {/* Left of, and above, Save: reachable but never the easy misclick.
            Deactivating is destructive, so only that way round is coloured. */}
        {canEnroll && (activePosition.currentStatus === "ACTIVE" || activePosition.currentStatus === "WITHDRAWN") && (() => {
          const isActive = activePosition.currentStatus === "ACTIVE";
          return <div style={{ display: "flex", marginTop: "1.25rem" }}>
            <Button
              type="button" variant="ghost" disabled={pending}
              style={isActive ? { color: "var(--ui-error, #b91c1c)" } : undefined}
              onClick={() => isActive ? setDialogMode("deactivate") : void reactivate()}
            >
              {isActive ? "Deactivate member" : "Activate member"}
            </Button>
          </div>;
        })()}
        <div className="ui-dialog-footer">
          <Button disabled={pending}>{pending ? "Saving..." : "Save changes"}</Button>
        </div>
      </form>
    </Dialog>}
    {dialogMode === "deactivate" && activePosition && <Dialog title="Deactivate this member?" placement="right" busy={pending} onClose={closePositionDialog}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <dl className="ui-config-grid">
        <div><dt>Member</dt><dd>{activePosition.personName ?? "Member"}</dd></div>
        <div><dt>Positions</dt><dd>{activePosition.positions ?? activePosition.participationNo}</dd></div>
      </dl>
      <p>Savings and payouts already recorded are kept. The member stops taking part on all of their positions until they are activated again.</p>
      <div className="ui-dialog-footer">
        <Button disabled={pending} onClick={() => void deactivate()}>{pending ? "Deactivating..." : "Deactivate"}</Button>
      </div>
    </Dialog>}
  </div>;
}
