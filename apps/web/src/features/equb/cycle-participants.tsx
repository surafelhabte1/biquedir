"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { EqubCycle, EqubParticipation, EqubActivationReadiness } from "../../../../../packages/contracts/src/equb/index";
import type { PersonCandidate, PersonIdentity } from "../../../../../packages/contracts/src/platform/person";
import { Button, SectionCard, SummaryMetric, StatusBadge, DataTable, Notice, EmptyState, LoadingState, Field, Input } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formErrors } from "../../components/ui/forms";
import { PersonPicker, personName } from "../person/person-picker";
import { equbRequest } from "./request";

export function CycleParticipants({ tenantId, workspaceId, cycle, actions, refresh, activationOnly = false }: {
  tenantId: string; workspaceId: string; cycle: EqubCycle; actions: string[]; refresh: () => Promise<void>; activationOnly?: boolean;
}) {
  const path = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}`;
  const persons = `/api/platform/tenants/${encodeURIComponent(tenantId)}/persons`;
  const [roster, setRoster] = useState<{ items: EqubParticipation[]; nextCursor?: string }>();
  const [names, setNames] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<PersonCandidate>();
  const [readiness, setReadiness] = useState<EqubActivationReadiness>();
  const [modal, setModal] = useState(false), [confirmActivation, setConfirmActivation] = useState(false);
  const [pending, setPending] = useState(false), [error, setError] = useState(""), [dialogError, setDialogError] = useState(""), [success, setSuccess] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lock = useRef(false);
  async function run(work: () => Promise<void>, inDialog = false) {
    if (lock.current) return;
    lock.current = true; setPending(true); inDialog ? setDialogError("") : setError("");
    try { await work(); } catch (e) { const message = e instanceof Error ? e.message : "We couldn't complete this action."; inDialog ? setDialogError(message) : setError(message); }
    finally { lock.current = false; setPending(false); }
  }
  async function load(cursor?: string) {
    if (!activationOnly) {
      const page = await equbRequest<{ items: EqubParticipation[]; nextCursor?: string }>(`${path}/participants${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
      setRoster(current => ({ items: cursor ? [...(current?.items ?? []), ...page.items] : page.items, nextCursor: page.nextCursor }));
      if (actions.includes("PERSON_READ")) {
        const values = await Promise.allSettled([...new Set(page.items.map(row => row.personId))].map(async id => ({ id, person: await equbRequest<PersonIdentity>(`${persons}/${encodeURIComponent(id)}`) })));
        setNames(current => { const next = { ...current }; for (const value of values) if (value.status === "fulfilled") next[value.value.id] = personName(value.value.person); return next; });
      }
    }
    setReadiness(await equbRequest(`${path}/activation-readiness`));
  }
  useEffect(() => { void run(() => load()); }, [path, cycle.lifecycleStatus, activationOnly]);
  async function personRequest<T>(url: string, body: unknown): Promise<T> {
    if (lock.current) throw new Error("An action is already pending.");
    lock.current = true; setPending(true); setDialogError("");
    try { return await equbRequest<T>(url, body); }
    catch (e) { setDialogError(e instanceof Error ? e.message : "We couldn't load this person."); throw e; }
    finally { lock.current = false; setPending(false); }
  }
  function close() { setModal(false); setSelected(undefined); setErrors({}); setDialogError(""); }
  async function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    if (!selected) return;
    const data = new FormData(form);
    await run(async () => { await equbRequest(`${path}/participants`, { personId: selected.personId, participationNo: Number(data.get("participationNo")) }); close(); setSuccess("Participant enrolled in this cycle."); await load(); }, true);
  }
  const canEnroll = cycle.lifecycleStatus === "READY" && actions.includes("EQUB_PARTICIPATION_CREATE") && (actions.includes("PERSON_READ") || actions.includes("PERSON_CREATE"));
  return <div aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(() => load())}>Try again</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    {!activationOnly && <SectionCard title="Cycle roster" description="Each row is a participation position in this cycle." actions={canEnroll && <Button disabled={pending} onClick={() => { setDialogError(""); setModal(true); }}>Add participant</Button>}>
      {!roster ? !error && <LoadingState label="Loading participants..." /> : !roster.items.length ? <EmptyState title="No participants yet">{cycle.lifecycleStatus === "READY" ? "Find or create a person, then enroll them in an available position." : "Mark the draft cycle ready before enrolling participants."}</EmptyState> : <DataTable caption="Cycle participation positions"><thead><tr><th scope="col">Position</th><th scope="col">Person</th><th scope="col">Status</th></tr></thead><tbody>{roster.items.map(row => <tr key={row.cycleParticipationId}><td>{row.participationNo}</td><td>{names[row.personId] ?? "Person details unavailable"}</td><td><StatusBadge status={row.currentStatus} /></td></tr>)}</tbody></DataTable>}
      {roster && <div className="ui-table-footer"><span className="ui-help">{roster.items.length} positions loaded{roster.nextCursor ? " · More available" : ""}</span>{roster.nextCursor && <Button variant="secondary" disabled={pending} onClick={() => void run(() => load(roster.nextCursor))}>More participants</Button>}</div>}
      {cycle.lifecycleStatus === "ACTIVE" && <Notice>This cycle is active. Ordinary participant setup is closed.</Notice>}
    </SectionCard>}
    <div className="equb-activation"><SectionCard title="Activation" description="Activation starts the cycle and closes ordinary configuration and participant setup.">
      {readiness && <div className="ui-summary"><SummaryMetric label="Participation positions" value={readiness.positionCount} hint={readiness.maximumPositions === undefined ? "No maximum configured" : `Maximum ${readiness.maximumPositions}; filling all positions is not required`} /><SummaryMetric label="Cycle status" value={<StatusBadge status={cycle.lifecycleStatus} />} /></div>}
      {cycle.lifecycleStatus === "ACTIVE" ? <Notice tone="success">The cycle is active. Its saved rule version is retained.</Notice> : !readiness ? !error && <LoadingState label="Checking activation readiness..." /> : <>
        <h3>{readiness.ready ? "Ready to activate" : "Activation prerequisites"}</h3>
        {!readiness.ready && <ul>{readiness.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
        {cycle.lifecycleStatus === "READY" && actions.includes("EQUB_CYCLE_ACTIVATE") && <Button disabled={pending || !readiness.ready} onClick={() => { setDialogError(""); setConfirmActivation(true); }}>Activate cycle</Button>}
        {cycle.lifecycleStatus === "READY" && !actions.includes("EQUB_CYCLE_ACTIVATE") && <p className="ui-help">An authorized operator must activate this cycle.</p>}
      </>}
    </SectionCard></div>
    {modal && <Dialog title={selected ? "Enroll participant" : "Add participant"} description={cycle.name} busy={pending} onClose={close}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      {!selected ? <PersonPicker tenantId={tenantId} canRead={actions.includes("PERSON_READ")} canCreate={actions.includes("PERSON_CREATE")} busy={pending} request={personRequest} onSelected={person => { setSelected(person); setDialogError(""); }} /> : <form noValidate data-participation-enroll onSubmit={enroll}>
        <div className="ui-selected-person"><div><p className="ui-eyebrow">Selected person</p><strong>{personName(selected)}</strong></div><Button variant="ghost" disabled={pending} onClick={() => { setSelected(undefined); setErrors({}); setDialogError(""); }}>Change</Button></div>
        <Field id="participation-number" label="Participation position number" hint="Enter a unique position number for this cycle. Position numbers are assigned explicitly within EQUB." error={errors["participation-number"]}><Input name="participationNo" type="number" required min={1} max={100000} disabled={pending} autoFocus /></Field>
        <div className="ui-dialog-footer"><Button disabled={pending}>{pending ? "Enrolling..." : "Enroll participant"}</Button></div>
      </form>}
    </Dialog>}
    {confirmActivation && <Dialog title="Activate this cycle?" description={cycle.name} busy={pending} onClose={() => setConfirmActivation(false)}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <p>Configuration and participant setup will close. The server will check the saved rules and eligible positions again before activation.</p>
      <div className="ui-dialog-footer"><Button disabled={pending} onClick={() => void run(async () => { await equbRequest(`${path}/activate`, {}); setConfirmActivation(false); setSuccess("Cycle activated."); await refresh(); }, true)}>{pending ? "Activating..." : "Confirm activation"}</Button></div>
    </Dialog>}
  </div>;
}
