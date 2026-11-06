"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { EqubCycle, EqubParticipation, EqubParticipantPage, EqubContributionHistoryItem, EqubCoParticipant } from "../../../../../packages/contracts/src/equb/index";
import type { PersonCandidate, PersonIdentity } from "../../../../../packages/contracts/src/platform/person";
import { Button, SectionCard, StatusBadge, DataTable, Notice, EmptyState, LoadingState, Field, Input, Select, DirectoryTable, DirectoryToolbar } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { formErrors } from "../../components/ui/forms";
import { PersonPicker, personName } from "../person/person-picker";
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
  const [selected, setSelected] = useState<PersonCandidate>();
  const [addMode, setAddMode] = useState<"register" | "existing">("register");
  const [activePosition, setActivePosition] = useState<EqubParticipation>();
  const [dialogMode, setDialogMode] = useState<"details" | "position" | "deactivate" | "edit">();
  const [contributionHistory, setContributionHistory] = useState<EqubContributionHistoryItem[]>();
  const [modal, setModal] = useState(false);
  const [pending, setPending] = useState(false), [error, setError] = useState(""), [dialogError, setDialogError] = useState(""), [success, setSuccess] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [coPickerOpen, setCoPickerOpen] = useState(false);
  const [coParticipants, setCoParticipants] = useState<{ personId: string; personName: string; fraction: number }[]>([]);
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

  async function personRequest<T>(url: string, body: unknown): Promise<T> {
    if (lock.current) throw new Error("An action is already pending.");
    lock.current = true; setPending(true); setDialogError("");
    try { return await equbRequest<T>(url, body); }
    catch (e) { setDialogError(e instanceof Error ? e.message : "We couldn't load this person."); throw e; }
    finally { lock.current = false; setPending(false); }
  }

  function close() { setModal(false); setSelected(undefined); setAddMode("register"); setErrors({}); setDialogError(""); setCoParticipants([]); setCoPickerOpen(false); }

  // Register a brand-new member (create the Person) and enroll them in one step, auto-assigning the next position.
  async function registerMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    const data = new FormData(form);
    const fullName = String(data.get("name") ?? "").trim();
    const parts = fullName.split(/\s+/).filter(Boolean);
    const [givenName, fatherName, grandfatherName] = [parts[0], parts[1], parts.slice(2).join(" ") || undefined];
    const phone = String(data.get("phone") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const role = String(data.get("role") ?? "Member").trim();
    const positionRaw = String(data.get("participationNo") ?? "").trim();
    await run(async () => {
      const person = await equbRequest<PersonIdentity>(persons, {
        givenName, ...(fatherName ? { fatherName } : {}), ...(grandfatherName ? { grandfatherName } : {}),
        ...(phone ? { phone } : {}), ...(email ? { email } : {}),
      });
      const fractionRaw = String(data.get("contributionFraction") ?? "1").trim();
      const fraction = fractionRaw ? Number(fractionRaw) : 1;
      const enrolled = await equbRequest<EqubParticipation>(`${path}/participants`, {
        personId: person.personId,
        ...(positionRaw ? { participationNo: Number(positionRaw) } : {}),
        contributionFraction: fraction,
        ...(coParticipants.length ? { coParticipants: coParticipants.map(c => ({ personId: c.personId, contributionFraction: c.fraction })) } : {}),
      });
      if (role && role !== "Member") {
        await equbRequest(`${path}/participants/${encodeURIComponent(enrolled.cycleParticipationId)}/profile`, { name: fullName, phone, email, role }, "PUT");
      }
      close(); setSuccess("Member registered and enrolled in this cycle."); await load();
    }, true);
  }
  function closePositionDialog() { setDialogMode(undefined); setActivePosition(undefined); setContributionHistory(undefined); setDialogError(""); setErrors({}); }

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

  async function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    if (!selected) return;
    const data = new FormData(form);
    const fractionRaw = String(data.get("contributionFraction") ?? "1").trim();
    const fraction = fractionRaw ? Number(fractionRaw) : 1;
    await run(async () => {
      await equbRequest(`${path}/participants`, {
        personId: selected.personId,
        participationNo: Number(data.get("participationNo")),
        contributionFraction: fraction,
        ...(coParticipants.length ? { coParticipants: coParticipants.map(c => ({ personId: c.personId, contributionFraction: c.fraction })) } : {}),
      });
      close(); setSuccess("Member enrolled in this cycle. They can set a password later from Sign in > Set up your password with OTP."); await load();
    }, true);
  }

  async function changePosition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length || !activePosition) return;
    const data = new FormData(form);
    await run(async () => {
      await equbRequest(`${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/position`, { participationNo: Number(data.get("participationNo")) }, "PUT");
      closePositionDialog(); setSuccess("Participation position updated."); await load();
    }, true);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length || !activePosition) return;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const role = String(data.get("role") ?? "").trim();
    await run(async () => {
      await equbRequest(
        `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/profile`,
        { name, phone, email, role },
        "PUT"
      );
      closePositionDialog(); setSuccess("Member profile updated."); await load();
    }, true);
  }

  async function deactivate() {
    if (!activePosition) return;
    await run(async () => {
      await equbRequest(`${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}`, undefined, "DELETE");
      closePositionDialog(); setSuccess("Member position deactivated."); await load();
    }, true);
  }

  async function saveFraction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length || !activePosition) return;
    const data = new FormData(form);
    const contributionFraction = Number(data.get("contributionFraction"));
    await run(async () => {
      await equbRequest(`${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/fraction`, { contributionFraction }, "PUT");
      closePositionDialog(); setSuccess("Contribution fraction updated."); await load();
    }, true);
  }

  async function addCoParticipant(coPersonId: string, coPersonName: string, fraction: number) {
    if (!activePosition) return;
    await run(async () => {
      await equbRequest(`${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/co-participants`, { personId: coPersonId, contributionFraction: fraction });
      setActivePosition(prev => prev ? {
        ...prev,
        coParticipants: [...(prev.coParticipants ?? []), { coParticipationId: "", personId: coPersonId, contributionFraction: fraction, currentStatus: "ACTIVE", personName: coPersonName }],
      } : prev);
      setCoPickerOpen(false);
      setSuccess("Co-participant added."); await load();
    }, true);
  }

  async function removeCoParticipant(coParticipationId: string) {
    if (!activePosition) return;
    await run(async () => {
      await equbRequest(`${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/co-participants/${encodeURIComponent(coParticipationId)}`, undefined, "DELETE");
      setActivePosition(prev => prev ? { ...prev, coParticipants: prev.coParticipants?.filter(c => c.coParticipationId !== coParticipationId) } : prev);
      setSuccess("Co-participant removed."); await load();
    }, true);
  }

  const canEnroll = cycle.lifecycleStatus === "READY" && actions.includes("EQUB_PARTICIPATION_CREATE") && (actions.includes("PERSON_READ") || actions.includes("PERSON_CREATE"));

  function amount(value?: string, currency = cycle.snapshot.rules.currency) {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(value ?? 0));
  }

  return <div aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(() => load())}>Try again</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    <SectionCard title="Cycle members" description="Each row is a membership position in this cycle. Click any row to view full details." actions={canEnroll && <Button disabled={pending} onClick={() => { setDialogError(""); setAddMode(actions.includes("PERSON_CREATE") ? "register" : "existing"); setModal(true); }}>Add member</Button>}>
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
              <th scope="col">Phone</th>
              <th scope="col">Role</th>
              <th scope="col">Positions</th>
              <th scope="col">Expected contribution</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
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
                <td>{row.phone ?? (actions.includes("PERSON_READ") ? "Not provided" : "Restricted")}</td>
                <td>{row.role ?? "Member"}</td>
                <td>
                  {row.positions ?? row.participationNo}
                  {row.contributionFraction !== undefined && row.contributionFraction !== 1 && (
                    <span style={{ marginLeft: "0.4em", fontSize: "0.8em", color: "var(--ui-muted, #6b7280)" }}>×{row.contributionFraction}</span>
                  )}
                  {row.coParticipants && row.coParticipants.length > 0 && (
                    <span style={{ marginLeft: "0.4em", fontSize: "0.8em", color: "var(--ui-muted, #6b7280)" }}>+{row.coParticipants.length} co</span>
                  )}
                </td>
                <td>{amount(row.expectedContributions, row.currency)}</td>
                <td><StatusBadge status={row.currentStatus} /></td>
                <td>
                  <div className="ui-actions" onClick={e => e.stopPropagation()}>
                    <Button type="button" variant="ghost" onClick={() => { setActivePosition(row); setDialogMode("edit"); }}>Edit</Button>
                    {canEnroll && row.currentStatus === "ACTIVE" && (
                      <>
                        <Button type="button" variant="ghost" onClick={() => { setActivePosition(row); setDialogMode("position"); }}>Change position</Button>
                        <Button type="button" variant="ghost" onClick={() => { setActivePosition(row); setDialogMode("deactivate"); }}>Deactivate</Button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DirectoryTable> : <EmptyState title={roster.totalItems ? "No positions on this page" : (search || statusFilter !== "ALL" || payoutFilter !== "ALL" ? "No matching members" : "No members yet")} action={(search || statusFilter !== "ALL" || payoutFilter !== "ALL") && <Button variant="secondary" onClick={() => { setSearch(""); setStatusFilter("ALL"); setPayoutFilter("ALL"); setPageNumber(1); }}>Clear filters</Button>}>{roster.totalItems ? "Choose another page." : cycle.lifecycleStatus === "READY" ? "Register a member and assign one or more positions in this cycle." : "No positions have been enrolled in this cycle."}</EmptyState>}
      </>}
      {cycle.lifecycleStatus === "ACTIVE" && <Notice>This cycle is active. Ordinary member setup is closed.</Notice>}
    </SectionCard>
    {modal && <Dialog title={selected ? "Enroll member" : "Add member"} description={cycle.name} busy={pending} onClose={close}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      {selected ? <form noValidate data-participation-enroll onSubmit={enroll}>
        <div className="ui-selected-person"><div><p className="ui-eyebrow">Selected person</p><strong>{personName(selected)}</strong></div><Button variant="ghost" disabled={pending} onClick={() => { setSelected(undefined); setErrors({}); setDialogError(""); }}>Change</Button></div>
        <Field id="participation-number" label="Position number" hint="Leave blank to auto-assign the next position, or enter a unique one." optional error={errors["participation-number"]}><Input name="participationNo" type="number" min={1} max={100000} disabled={pending} autoFocus /></Field>
        <Field id="enroll-fraction" label="Contribution fraction" hint="1 = full share, 0.5 = half share, 2 = double share, etc." optional error={errors["enroll-fraction"]}><Input name="contributionFraction" type="number" min={0.01} max={100} step={0.01} defaultValue={1} disabled={pending} /></Field>
        {coParticipants.length > 0 && <div style={{ margin: "0.5rem 0" }}>
          <p className="ui-eyebrow" style={{ marginBottom: "0.25rem" }}>Co-participants</p>
          {coParticipants.map((co, i) => <div key={co.personId} style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem" }}>
            <span style={{ flex: 1 }}>{co.personName}</span>
            <Input type="number" min={0.01} max={100} step={0.01} defaultValue={co.fraction} style={{ width: "5rem" }} onChange={e => setCoParticipants(prev => prev.map((c, j) => j === i ? { ...c, fraction: Number(e.target.value) } : c))} />
            <Button type="button" variant="ghost" onClick={() => setCoParticipants(prev => prev.filter((_, j) => j !== i))}>Remove</Button>
          </div>)}
        </div>}
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setCoPickerOpen(v => !v)}>+ Add co-participant</Button>
        {coPickerOpen && <PersonPicker tenantId={tenantId} canRead={actions.includes("PERSON_READ")} canCreate={false} busy={pending} request={personRequest} onSelected={p => { setCoParticipants(prev => [...prev, { personId: p.personId, personName: personName(p), fraction: 1 }]); setCoPickerOpen(false); }} />}
        <div className="ui-dialog-footer"><Button disabled={pending}>{pending ? "Enrolling..." : "Enroll member"}</Button></div>
      </form> : addMode === "register" ? <form noValidate data-member-register onSubmit={registerMember}>
        <p className="ui-help">Register a new member with their details and enroll them in this cycle. This does not create a login account.</p>
        <Field id="register-name" label="Full name" hint="e.g. Dawit Bekele Tadesse" error={errors["register-name"]}><Input name="name" required minLength={2} maxLength={200} disabled={pending} autoFocus /></Field>
        <Field id="register-phone" label="Phone number" hint="E.g. +251911223344" optional error={errors["register-phone"]}><Input name="phone" type="tel" maxLength={64} disabled={pending} /></Field>
        <Field id="register-email" label="Email address" optional error={errors["register-email"]}><Input name="email" type="email" maxLength={254} disabled={pending} /></Field>
        <Field id="register-role" label="Role"><Select name="role" defaultValue="Member" disabled={pending}><option value="Member">Member</option><option value="Collector">Collector</option><option value="Secretary">Secretary</option><option value="Chairperson">Chairperson</option></Select></Field>
        <Field id="register-position" label="Position number" hint="Leave blank to auto-assign the next position." optional error={errors["register-position"]}><Input name="participationNo" type="number" min={1} max={100000} disabled={pending} /></Field>
        <Field id="register-fraction" label="Contribution fraction" hint="1 = full share, 0.5 = half share, 2 = double share, etc." optional error={errors["register-fraction"]}><Input name="contributionFraction" type="number" min={0.01} max={100} step={0.01} defaultValue={1} disabled={pending} /></Field>
        <div className="ui-dialog-footer">{actions.includes("PERSON_READ") && <Button variant="ghost" type="button" disabled={pending} onClick={() => { setAddMode("existing"); setErrors({}); setDialogError(""); }}>Find an existing member</Button>}<Button disabled={pending}>{pending ? "Registering..." : "Register member"}</Button></div>
      </form> : <>
        <PersonPicker tenantId={tenantId} canRead={actions.includes("PERSON_READ")} canCreate={actions.includes("PERSON_CREATE")} busy={pending} request={personRequest} onSelected={person => { setSelected(person); setDialogError(""); }} />
        {actions.includes("PERSON_CREATE") && <div className="ui-dialog-footer"><Button variant="ghost" type="button" disabled={pending} onClick={() => { setAddMode("register"); setErrors({}); setDialogError(""); }}>Register a new member instead</Button></div>}
      </>}
    </Dialog>}
    {dialogMode === "details" && activePosition && <Dialog title={activePosition.personName ?? "Member details"} description={activePosition.phone ?? (activePosition.email ?? "Member profile")} onClose={closePositionDialog}>
      <dl className="ui-config-grid">
        <div><dt>Full name</dt><dd>{activePosition.personName ?? (actions.includes("PERSON_READ") ? "Name unavailable" : "Restricted")}</dd></div>
        <div><dt>Phone</dt><dd>{activePosition.phone ?? (actions.includes("PERSON_READ") ? "Not provided" : "Restricted")}</dd></div>
        <div><dt>Email</dt><dd>{activePosition.email ?? (actions.includes("PERSON_READ") ? "Not provided" : "Restricted")}</dd></div>
        <div><dt>Role</dt><dd>{activePosition.role ?? "Member"}</dd></div>
        <div><dt>Assigned positions</dt><dd>{activePosition.positions ?? activePosition.participationNo}</dd></div>
        <div><dt>Contribution fraction</dt><dd>{activePosition.contributionFraction ?? 1}× ({activePosition.contributionFraction === 1 || activePosition.contributionFraction === undefined ? "Full share" : activePosition.contributionFraction > 1 ? `${activePosition.contributionFraction}× share` : `${activePosition.contributionFraction}× share`})</dd></div>
        {activePosition.coParticipants && activePosition.coParticipants.length > 0 && (
          <div style={{ gridColumn: "1 / -1" }}><dt>Co-participants</dt><dd>
            {activePosition.coParticipants.map(co => (
              <div key={co.coParticipationId}>{co.personName ?? co.personId} · ×{co.contributionFraction}</div>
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

      <div style={{ marginTop: "1.5rem" }}>
        <p className="ui-eyebrow" style={{ marginBottom: "0.5rem" }}>Actions</p>
        <div className="ui-actions" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
          <Button type="button" variant="primary" onClick={() => setDialogMode("edit")}>Edit profile</Button>
          {canEnroll && activePosition.currentStatus === "ACTIVE" && (
            <>
              <Button type="button" variant="ghost" onClick={() => setDialogMode("position")}>Change position</Button>
              <Button type="button" variant="ghost" onClick={() => setDialogMode("deactivate")}>Deactivate</Button>
            </>
          )}
        </div>
      </div>

      <div className="ui-dialog-footer" style={{ marginTop: "1rem" }}>
        <Button variant="secondary" onClick={closePositionDialog}>Close</Button>
      </div>
    </Dialog>}
    {dialogMode === "edit" && activePosition && <Dialog title="Edit member profile" description={activePosition.personName ?? "Member"} busy={pending} onClose={closePositionDialog}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <form noValidate onSubmit={saveProfile}>
        <Field id="edit-participant-name" label="Full name" error={errors["name"]}>
          <Input name="name" defaultValue={activePosition.personName ?? ""} required disabled={pending} autoFocus />
        </Field>
        <Field id="edit-participant-phone" label="Phone number" hint="E.g. +251911223344" error={errors["phone"]}>
          <Input name="phone" defaultValue={activePosition.phone ?? ""} disabled={pending} />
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
        <div className="ui-dialog-footer">
          <Button variant="secondary" disabled={pending} onClick={closePositionDialog}>Cancel</Button>
          <Button disabled={pending}>{pending ? "Saving..." : "Save changes"}</Button>
        </div>
      </form>
      {canEnroll && activePosition.currentStatus === "ACTIVE" && <>
        <hr style={{ margin: "1.5rem 0", border: "none", borderTop: "1px solid var(--ui-border, #e5e7eb)" }} />
        <h4 style={{ margin: "0 0 0.75rem 0", fontSize: "0.95rem", fontWeight: 600 }}>Contribution fraction</h4>
        <p style={{ fontSize: "0.875rem", color: "var(--ui-muted, #6b7280)", marginBottom: "0.75rem" }}>
          Current: ×{activePosition.contributionFraction ?? 1} — 1 = full share, 0.5 = half share, 2 = double, etc.
        </p>
        <form noValidate onSubmit={saveFraction} style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}>
            <Field id="edit-fraction" label="New fraction">
              <Input name="contributionFraction" type="number" required min={0.01} max={100} step={0.01} defaultValue={activePosition.contributionFraction ?? 1} disabled={pending} />
            </Field>
          </div>
          <Button disabled={pending}>{pending ? "Saving..." : "Update fraction"}</Button>
        </form>
        <hr style={{ margin: "1.5rem 0", border: "none", borderTop: "1px solid var(--ui-border, #e5e7eb)" }} />
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>Co-participants for position {activePosition.participationNo}</h4>
        <p style={{ fontSize: "0.875rem", color: "var(--ui-muted, #6b7280)", marginBottom: "0.75rem" }}>
          People who share this position and each contribute a fraction of the saving amount.
        </p>
        {(activePosition.coParticipants ?? []).length > 0 ? (
          <div style={{ marginBottom: "0.75rem" }}>
            {(activePosition.coParticipants ?? []).map((co: EqubCoParticipant) => (
              <div key={co.coParticipationId} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.4rem 0", borderBottom: "1px solid var(--ui-border, #e5e7eb)" }}>
                <span style={{ flex: 1 }}>{co.personName ?? co.personId} · ×{co.contributionFraction}</span>
                <Button type="button" variant="ghost" disabled={pending} onClick={() => void removeCoParticipant(co.coParticipationId)}>Remove</Button>
              </div>
            ))}
          </div>
        ) : <p style={{ fontSize: "0.875rem", color: "var(--ui-muted, #6b7280)", marginBottom: "0.75rem" }}>No co-participants yet.</p>}
        {coPickerOpen ? <>
          <PersonPicker tenantId={tenantId} canRead={actions.includes("PERSON_READ")} canCreate={false} busy={pending} request={personRequest} onSelected={p => { void addCoParticipant(p.personId, personName(p), 1); }} />
          <Button type="button" variant="ghost" disabled={pending} onClick={() => setCoPickerOpen(false)}>Cancel</Button>
        </> : <Button type="button" variant="ghost" disabled={pending} onClick={() => setCoPickerOpen(true)}>+ Add co-participant</Button>}
      </>}
    </Dialog>}
    {dialogMode === "position" && activePosition && <Dialog title="Update assigned position" description={activePosition.personName ?? "Member"} busy={pending} onClose={closePositionDialog}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <form noValidate onSubmit={changePosition}><Field id="updated-position-number" label="Assigned position" hint="Position numbers must be unique within this cycle." error={errors["updated-position-number"]}><Input name="participationNo" type="number" required min={1} max={100000} defaultValue={activePosition.participationNo} disabled={pending} autoFocus /></Field><div className="ui-dialog-footer"><Button disabled={pending}>{pending ? "Saving..." : "Save position"}</Button></div></form>
    </Dialog>}
    {dialogMode === "deactivate" && activePosition && <Dialog title="Deactivate this position?" description={`${activePosition.personName ?? "Member"} · Position ${activePosition.participationNo}`} busy={pending} onClose={closePositionDialog}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <p>The position will be retained in the cycle history and marked withdrawn. This is only allowed before activation and when it has no financial records.</p><div className="ui-dialog-footer"><Button variant="secondary" disabled={pending} onClick={closePositionDialog}>Cancel</Button><Button disabled={pending} onClick={() => void deactivate()}>{pending ? "Deactivating..." : "Deactivate position"}</Button></div>
    </Dialog>}
  </div>;
}
