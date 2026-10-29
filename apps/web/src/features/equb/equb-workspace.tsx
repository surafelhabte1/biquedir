"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { EqubWorkspace, EqubCycle, EqubTemplate, EqubActivationReadiness } from "../../../../../packages/contracts/src/equb/index";
import { Button, PageHeader, SectionCard, StatusBadge, SummaryMetric, Field, Input, Select, Tabs, Notice, EmptyState, LoadingState, DataTable } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formErrors } from "../../components/ui/forms";
import { formatDate } from "../../components/ui/format";
import { CycleParticipants } from "./cycle-participants";
import { CycleConfiguration, CycleRules } from "./cycle-configuration";
import { equbPath, type EqubView } from "./presentation";
import { equbRequest } from "./request";

type Page<T> = { items: T[]; nextCursor?: string; canCreateWorkspace?: boolean };
export function EqubWorkspaceView({ tenantId, workspaceId, cycleId, view = "overview" }: { tenantId: string; workspaceId?: string; cycleId?: string; view?: EqubView }) {
  const router = useRouter();
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces`;
  const [workspaces, setWorkspaces] = useState<Page<EqubWorkspace>>({ items: [] });
  const [selected, setSelected] = useState<EqubWorkspace>();
  const [cycles, setCycles] = useState<Page<EqubCycle>>({ items: [] });
  const [cyclesFailed, setCyclesFailed] = useState(false);
  const [cycle, setCycle] = useState<EqubCycle>();
  const [templates, setTemplates] = useState<Page<EqubTemplate>>({ items: [] });
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState(""), [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false), [loaded, setLoaded] = useState(false), [establishing, setEstablishing] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [draftChanged, setDraftChanged] = useState(false);
  const lock = useRef(false), generation = useRef(0);
  const actions = selected?.allowedActions ?? [];
  const can = (action: string) => actions.includes(action);
  const href = (target: EqubView, id?: string) => equbPath(tenantId, target, selected?.equbWorkspaceId, id);
  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : "EQUB service unavailable."); }
    finally { lock.current = false; setPending(false); }
  }
  async function load() {
    const current = ++generation.current;
    setLoaded(false); setSelected(undefined); setCycle(undefined); setCounts({}); setCyclesFailed(false);
    const collection = await equbRequest<Page<EqubWorkspace>>(base);
    if (current !== generation.current) return;
    setWorkspaces(collection);
    const id = workspaceId ?? collection.items[0]?.equbWorkspaceId;
    if (!id) { setLoaded(true); return; }
    // Authorize requested workspaces directly, including those beyond the first collection page.
    const workspace = await equbRequest<EqubWorkspace>(`${base}/${encodeURIComponent(id)}`);
    if (current !== generation.current) return;
    setSelected(workspace);
    const available = workspace.allowedActions ?? [], path = `${base}/${encodeURIComponent(id)}`;
    const results = await Promise.allSettled([
      available.includes("EQUB_CYCLE_READ") ? equbRequest<Page<EqubCycle>>(`${path}/cycles`) : Promise.resolve({ items: [] } as Page<EqubCycle>),
      view === "configuration" && available.includes("EQUB_TEMPLATE_READ") ? equbRequest<Page<EqubTemplate>>(`${path}/templates`) : Promise.resolve({ items: [] } as Page<EqubTemplate>),
      cycleId && available.includes("EQUB_CYCLE_READ") ? equbRequest<EqubCycle>(`${path}/cycles/${encodeURIComponent(cycleId)}`) : Promise.resolve(undefined),
    ]);
    if (current !== generation.current) return;
    if (results[0].status === "fulfilled") setCycles(results[0].value); else { setCyclesFailed(true); setError(results[0].reason.message); }
    if (results[1].status === "fulfilled") setTemplates(results[1].value); else setError(results[1].reason.message);
    if (results[2].status === "fulfilled") setCycle(results[2].value); else setError(results[2].reason.message);
    setLoaded(true);
    if (view === "overview" && available.includes("EQUB_PARTICIPATION_READ") && results[0].status === "fulfilled") {
      const values = await Promise.allSettled(results[0].value.items.slice(0, 5).map(async c => ({ id: c.equbCycleId, value: await equbRequest<EqubActivationReadiness>(`${path}/cycles/${c.equbCycleId}/activation-readiness`) })));
      if (current === generation.current) setCounts(Object.fromEntries(values.filter(value => value.status === "fulfilled").map(value => [value.value.id, value.value.value.positionCount])));
    }
  }
  useEffect(() => {
    let active = true;
    setPending(true); setError("");
    void load().catch(e => { if (active) setError(e instanceof Error ? e.message : "EQUB service unavailable."); })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; generation.current++; };
  }, [tenantId, workspaceId, cycleId, view]);
  async function establish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    if (lock.current) return;
    lock.current = true; setPending(true); setDialogError(""); const data = new FormData(form);
    try {
      const profile = Object.fromEntries(["description", "venue", "sessionSchedule"].filter(key => String(data.get(key) ?? "").trim()).map(key => [key, String(data.get(key)).trim()]));
      const workspace = await equbRequest<EqubWorkspace>(base, { name: String(data.get("name")).trim(), profile });
      setEstablishing(false); router.push(equbPath(tenantId, "overview", workspace.equbWorkspaceId));
    } catch (e) { setDialogError(e instanceof Error ? e.message : "We couldn't establish this EQUB."); }
    finally { lock.current = false; setPending(false); }
  }
  function cycleTable(preview = false) {
    if (!can("EQUB_CYCLE_READ")) return <Notice>You don't have access to cycle records. Contact your administrator.</Notice>;
    if (cyclesFailed) return <Notice>Cycle records couldn't be loaded. Use Try again above to refresh this view.</Notice>;
    if (!cycles.items.length) return <EmptyState title="No cycles yet" action={can("EQUB_CYCLE_CREATE") && <a className="ui-button ui-button--primary" href={href("configuration")}>Create cycle</a>}>Create a draft cycle and save its rules before setting up participants.</EmptyState>;
    const rows = preview ? cycles.items.slice(0, 5) : cycles.items;
    return <><DataTable caption="EQUB cycles"><thead><tr><th scope="col">Cycle</th><th scope="col">Status</th><th scope="col">Schedule</th><th scope="col">Rule version</th>{preview && <th scope="col">Positions</th>}<th scope="col">Action</th></tr></thead><tbody>{rows.map(c => <tr key={c.equbCycleId}><td><a href={href("cycles", c.equbCycleId)}>{c.name}</a></td><td><StatusBadge status={c.lifecycleStatus} /></td><td>{c.startsOn ? formatDate(c.startsOn) : "Start not set"}<br />{c.endsOn ? formatDate(c.endsOn) : "End not set"}</td><td>{c.snapshot.versionNo}</td>{preview && <td>{counts[c.equbCycleId] ?? "Unavailable"}</td>}<td><a className="ui-button ui-button--ghost" href={href(c.lifecycleStatus === "DRAFT" ? "configuration" : can("EQUB_PARTICIPATION_READ") ? "participants" : "cycles", c.equbCycleId)}>{c.lifecycleStatus === "DRAFT" ? "Review configuration" : can("EQUB_PARTICIPATION_READ") ? "View participants" : "View cycle"}</a></td></tr>)}</tbody></DataTable><div className="ui-table-footer"><span className="ui-help">Showing {rows.length} {preview ? "cycles in this preview" : "cycles loaded"}{cycles.nextCursor ? " · More available" : ""}</span>{preview ? <a className="ui-button ui-button--ghost" href={href("cycles")}>View all cycles</a> : cycles.nextCursor && <Button variant="secondary" disabled={pending} onClick={() => void run(async () => { const page = await equbRequest<Page<EqubCycle>>(`${base}/${selected!.equbWorkspaceId}/cycles?cursor=${encodeURIComponent(cycles.nextCursor!)}`); setCycles({ ...page, items: [...cycles.items, ...page.items] }); })}>More cycles</Button>}</div></>;
  }
  const viewTitle = view === "overview" ? selected?.name ?? "EQUB" : view === "cycles" ? cycle?.name ?? "Cycles" : view === "participants" ? "Participants" : "Configuration";
  return <div className="ui-workflow equb-workspace" aria-busy={pending}>
    <PageHeader eyebrow={view === "overview" ? "EQUB WORKSPACE" : selected?.name ?? "EQUB"} title={viewTitle} description={view === "overview" ? "Workspace profile and cycle setup at a glance." : cycle ? `${cycle.name} · Rule version ${cycle.snapshot.versionNo}` : "Each cycle has its own rules and participation positions."} badge={view === "overview" && selected ? <StatusBadge status={selected.status} /> : cycle ? <StatusBadge status={cycle.lifecycleStatus} /> : undefined} actions={workspaces.canCreateWorkspace && view === "overview" && <Button variant={selected ? "secondary" : "primary"} disabled={pending} onClick={() => { setDialogError(""); setErrors({}); setEstablishing(true); }}>Establish EQUB</Button>} />
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(load)}>Try again</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    {!loaded && !error && <LoadingState label="Loading EQUB workspace..." />}
    {loaded && !selected && !error && <EmptyState title="No EQUB has been established">{workspaces.canCreateWorkspace ? "Establish an EQUB workspace to begin configuring independent cycles." : "An authorized operator must establish a workspace for this organization."}</EmptyState>}
    {selected && loaded && <>
      {(workspaces.items.length > 1 || workspaces.nextCursor) && <div className="ui-workspace-control"><Field id="equb-workspace" label="EQUB workspace"><Select value={selected.equbWorkspaceId} disabled={pending} onChange={event => router.push(equbPath(tenantId, view, event.target.value))}>{!workspaces.items.some(w => w.equbWorkspaceId === selected.equbWorkspaceId) && <option value={selected.equbWorkspaceId}>{selected.name}</option>}{workspaces.items.map(w => <option key={w.equbWorkspaceId} value={w.equbWorkspaceId}>{w.name}</option>)}</Select></Field>{workspaces.nextCursor && <Button variant="ghost" disabled={pending} onClick={() => void run(async () => { const page = await equbRequest<Page<EqubWorkspace>>(`${base}?cursor=${encodeURIComponent(workspaces.nextCursor!)}`); setWorkspaces({ ...page, canCreateWorkspace: workspaces.canCreateWorkspace, items: [...workspaces.items, ...page.items] }); })}>More workspaces</Button>}</div>}
      <Tabs items={(["overview", "cycles", ...(cycle ? ["participants"] : []), "configuration"] as EqubView[]).filter(v => v !== "participants" || can("EQUB_PARTICIPATION_READ")).map(v => ({ label: v.charAt(0).toUpperCase() + v.slice(1), href: href(v, v === "overview" ? undefined : cycle?.equbCycleId), current: view === v }))} />
      {view === "overview" && <><SectionCard title="Operating profile"><dl className="ui-config-grid"><div><dt>Description</dt><dd>{selected.profile.description ?? "Not specified"}</dd></div><div><dt>Venue</dt><dd>{selected.profile.venue ?? "Not specified"}</dd></div><div><dt>Session schedule</dt><dd>{selected.profile.sessionSchedule ?? "Not specified"}</dd></div></dl></SectionCard><div className="ui-summary"><SummaryMetric label="Cycles loaded" value={can("EQUB_CYCLE_READ") && !cyclesFailed ? cycles.items.length : "Unavailable"} hint={cycles.nextCursor ? "More cycles are available" : "Current workspace"} /><SummaryMetric label="Workspace status" value={<StatusBadge status={selected.status} />} /></div><SectionCard title="Cycle summary" description="Review configuration for drafts; open the roster for configured cycles.">{cycleTable(true)}</SectionCard></>}
      {view === "cycles" && (cycleId ? cycle ? <><SectionCard title="Cycle details" actions={<a className="ui-button ui-button--secondary" href={href("configuration", cycle.equbCycleId)}>Review configuration</a>}><dl className="ui-config-grid"><div><dt>Start date</dt><dd>{cycle.startsOn ? formatDate(cycle.startsOn) : "Not specified"}</dd></div><div><dt>End date</dt><dd>{cycle.endsOn ? formatDate(cycle.endsOn) : "Not specified"}</dd></div><div><dt>Rule version</dt><dd>{cycle.snapshot.versionNo}</dd></div><div><dt>Rules source</dt><dd>{cycle.equbTemplateId ? "Saved reusable template" : "Cycle-specific configuration"}</dd></div></dl></SectionCard>{can("EQUB_PARTICIPATION_READ") && <CycleParticipants key={cycle.equbCycleId} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} cycle={cycle} actions={actions} refresh={load} activationOnly />}</> : !error && <Notice>You don't have access to this cycle.</Notice> : <SectionCard title="Cycles" actions={can("EQUB_CYCLE_CREATE") && <a className="ui-button ui-button--primary" href={href("configuration")}>Create cycle</a>}>{cycleTable()}</SectionCard>)}
      {view === "participants" && (cycle && can("EQUB_PARTICIPATION_READ") ? <CycleParticipants key={cycle.equbCycleId} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} cycle={cycle} actions={actions} refresh={load} /> : <EmptyState title={cycle ? "Participant access unavailable" : "Choose a cycle"} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View cycles</a>}>{cycle ? "Contact your administrator for access to this cycle's participants." : "Participants belong to a cycle. Open a cycle from the cycle list to view its roster."}</EmptyState>)}
      {view === "configuration" && (cycleId ? cycle ? <>
        {cycle.lifecycleStatus === "DRAFT" && can("EQUB_CYCLE_CONFIGURE") ? <CycleConfiguration key={`${cycle.equbCycleId}-${cycle.snapshot.versionNo}`} path={`${base}/${selected.equbWorkspaceId}`} cycle={cycle} templates={templates.items} actions={actions} onDirtyChange={setDraftChanged} onSaved={saved => { setDraftChanged(false); setCycle(saved); setSuccess("Draft configuration saved."); }} /> : <SectionCard title="Saved configuration" description={`Rule version ${cycle.snapshot.versionNo}`}><CycleRules rules={cycle.snapshot.rules} /></SectionCard>}
        <SectionCard title="Configuration status" description={draftChanged ? "Save your draft changes before marking the cycle ready." : "Mark a draft ready only after reviewing its saved configuration."}><StatusBadge status={cycle.lifecycleStatus} />{cycle.lifecycleStatus === "DRAFT" ? can("EQUB_CYCLE_CONFIGURE") ? <div className="ui-actions"><Button disabled={pending || draftChanged} onClick={() => void run(async () => { const saved = await equbRequest<EqubCycle>(`${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/ready`, {}); setCycle(saved); setSuccess("Cycle is ready for participant setup."); })}>Mark ready / configured</Button></div> : <p className="ui-help">An authorized operator must mark this draft ready.</p> : <Notice>{cycle.lifecycleStatus === "ACTIVE" ? "This cycle is active. Ordinary configuration changes are closed." : "Configuration is saved. Open Participants to enroll positions and review activation readiness."}</Notice>}</SectionCard>
      </> : !error && <Notice>You don't have access to this cycle.</Notice> : can("EQUB_CYCLE_CREATE") ? <CycleConfiguration path={`${base}/${selected.equbWorkspaceId}`} templates={templates.items} actions={actions} moreTemplates={templates.nextCursor ? () => run(async () => { const page = await equbRequest<Page<EqubTemplate>>(`${base}/${selected.equbWorkspaceId}/templates?cursor=${encodeURIComponent(templates.nextCursor!)}`); setTemplates({ ...page, items: [...templates.items, ...page.items] }); }) : undefined} onSaved={saved => router.push(href("configuration", saved.equbCycleId))} /> : <Notice>You don't have access to create cycles. Select an existing cycle to review its saved configuration.</Notice>)}
    </>}
    {establishing && <Dialog title="Establish EQUB" description="Create the operating workspace. Cycle rules are configured separately." busy={pending} onClose={() => setEstablishing(false)}>{dialogError && <Notice tone="error">{dialogError}</Notice>}<form noValidate data-equb-establish onSubmit={establish}><fieldset disabled={pending}><div className="ui-form-grid">{[["name", "EQUB name", 200], ["description", "Description", 1000], ["venue", "Venue", 300], ["sessionSchedule", "Session schedule", 500]].map(([name, label, length]) => <Field key={name} id={`workspace-${name}`} label={String(label)} optional={name !== "name"} error={errors[`workspace-${name}`]}><Input name={String(name)} required={name === "name"} maxLength={Number(length)} autoFocus={name === "name"} /></Field>)}</div><div className="ui-dialog-footer"><Button disabled={pending}>{pending ? "Establishing..." : "Establish EQUB"}</Button></div></fieldset></form></Dialog>}
  </div>;
}
