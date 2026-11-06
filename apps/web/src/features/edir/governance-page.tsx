"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, DataTable, Field, Input, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { edirAction } from "./actions";
import type { Operation } from "../../lib/edir";

type Member = { membershipId: string; memberNumber: string; name: string; phone?: string | null };
type Attendance = { membershipId: string; memberNumber: string; memberName: string; status: string };
type Meeting = { meetingId: string; title: string; meetingType: string; scheduledAt: string | null; heldAt: string | null; location: string | null; agenda: string | null; status: string; attendance: Attendance[]; workspaceName?: string; myAttendance?: string | null };
type Decision = { decisionId: string; meetingId?: string | null; meetingTitle?: string | null; workspaceName?: string; decisionType: string; decisionText: string; effectiveDate: string | null };
type Committee = { committeeId: string; name: string; status: string; effectiveFrom: string | null; effectiveTo: string | null; workspaceName?: string };
type OfficeHolder = { assignmentId: string; officeCode: string; memberNumber: string | null; memberName: string; committeeId?: string | null; committeeName: string | null; effectiveFrom: string; effectiveTo: string | null; workspaceName?: string };
export type GovernanceData = { members: Member[]; meetings: Meeting[]; decisions: Decision[]; committees: Committee[]; officeHolders: OfficeHolder[] };

const dateLabel = (date: string | null | undefined) => date ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: date.includes("T") ? "short" : undefined }).format(new Date(date)) : "—";
const today = () => new Date().toISOString().slice(0, 10);

export function EdirGovernancePage({ tenantId, workspaceId, memberView, actions, initial, loadError }: { tenantId: string; workspaceId?: string; memberView: boolean; actions: { manageMeetings: boolean; manageGovernance: boolean }; initial: GovernanceData; loadError: boolean }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"meeting" | "decision" | "committee" | "office" | null>(null);
  const [attendance, setAttendance] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  useEffect(() => setData(initial), [initial]);
  const selected = data.meetings.find((meeting) => meeting.meetingId === selectedId) ?? null;
  const activeCommittees = data.committees.filter((committee) => committee.status === "ACTIVE");
  const visibleMeetings = useMemo(() => data.meetings.filter((meeting) => `${meeting.title} ${meeting.meetingType} ${meeting.location ?? ""}`.toLowerCase().includes(search.toLowerCase())), [data.meetings, search]);

  async function submit(operation: Operation, input: unknown) {
    if (!workspaceId) return;
    setBusy(true); setMessage("");
    const result = await edirAction(tenantId, operation, workspaceId, input);
    setBusy(false);
    if (!result.ok) { setMessage(result.message); return; }
    setDialog(null);
    const resultValue = result.value as { recipientsQueued?: number } | undefined;
    setMessage(operation === "scheduleMeeting"
      ? `Meeting scheduled. ${resultValue?.recipientsQueued ?? 0} SMS notification${resultValue?.recipientsQueued === 1 ? "" : "s"} queued for delivery.`
      : "Saved successfully.");
    router.refresh();
  }

  function formSubmit(operation: Operation, transform: (form: FormData) => unknown) {
    return async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault(); await submit(operation, transform(new FormData(event.currentTarget)));
    };
  }

  return <main className="edir-governance-page">
    {loadError && <p role="alert" className="ui-alert">Meeting and governance records could not be loaded. Refresh or check your access.</p>}
    {message && <p role="status" className="ui-alert">{message}</p>}
    <section className="edir-governance-section">
      <div className="edir-governance-heading"><div><h2>Meetings</h2><p>Schedule EDIR meetings and record member attendance.</p></div>{!memberView && actions.manageMeetings && <Button onClick={() => setDialog("meeting")}>Schedule meeting</Button>}</div>
      <div className="edir-governance-tools"><Input aria-label="Search meetings" placeholder="Search meetings" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
      <DataTable caption="EDIR meetings"><thead><tr><th>Meeting</th>{memberView && <th>EDIR</th>}<th>Type</th><th>Scheduled</th><th>Status</th></tr></thead><tbody>
        {visibleMeetings.map((meeting) => <tr key={meeting.meetingId} onClick={() => setSelectedId(meeting.meetingId)} className="edir-governance-click-row" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") setSelectedId(meeting.meetingId); }}><td>{meeting.title}</td>{memberView && <td>{meeting.workspaceName}</td>}<td>{meeting.meetingType.replaceAll("_", " ")}</td><td>{dateLabel(meeting.scheduledAt)}</td><td>{meeting.status}{memberView && meeting.myAttendance ? ` · ${meeting.myAttendance}` : ""}</td></tr>)}
        {!visibleMeetings.length && <tr><td colSpan={memberView ? 5 : 4}>No meetings recorded.</td></tr>}
      </tbody></DataTable>
    </section>

    <section className="edir-governance-section">
      <div className="edir-governance-heading"><div><h2>Meeting decisions</h2><p>Decisions linked to a meeting or recorded as general governance.</p></div>{!memberView && actions.manageGovernance && <Button onClick={() => setDialog("decision")}>Record decision</Button>}</div>
      <DataTable caption="EDIR meeting decisions"><thead><tr><th>Decision</th>{memberView && <th>EDIR</th>}<th>Meeting</th><th>Effective date</th></tr></thead><tbody>{data.decisions.map((decision) => <tr key={decision.decisionId}><td><strong>{decision.decisionType}</strong><div>{decision.decisionText}</div></td>{memberView && <td>{decision.workspaceName}</td>}<td>{decision.meetingTitle ?? "General"}</td><td>{dateLabel(decision.effectiveDate)}</td></tr>)}{!data.decisions.length && <tr><td colSpan={memberView ? 4 : 3}>No decisions recorded.</td></tr>}</tbody></DataTable>
    </section>

    <section className="edir-governance-section">
      <div className="edir-governance-heading"><div><h2>Committees</h2><p>Current and historical EDIR committees.</p></div>{!memberView && actions.manageGovernance && <Button onClick={() => setDialog("committee")}>Add committee</Button>}</div>
      <DataTable caption="EDIR committees"><thead><tr><th>Name</th>{memberView && <th>EDIR</th>}<th>Status</th><th>Term</th></tr></thead><tbody>{data.committees.map((committee) => <tr key={committee.committeeId}><td>{committee.name}</td>{memberView && <td>{committee.workspaceName}</td>}<td>{committee.status}</td><td>{dateLabel(committee.effectiveFrom)} – {dateLabel(committee.effectiveTo)}</td></tr>)}{!data.committees.length && <tr><td colSpan={memberView ? 4 : 3}>No committees recorded.</td></tr>}</tbody></DataTable>
    </section>

    <section className="edir-governance-section">
      <div className="edir-governance-heading"><div><h2>Office holders</h2><p>Appointments to EDIR offices and committees.</p></div>{!memberView && actions.manageGovernance && <Button onClick={() => setDialog("office")}>Appoint office holder</Button>}</div>
      <DataTable caption="EDIR office holders"><thead><tr><th>Office</th>{memberView && <th>EDIR</th>}<th>Member</th><th>Committee</th><th>Term</th>{!memberView && actions.manageGovernance && <th>Action</th>}</tr></thead><tbody>{data.officeHolders.map((holder) => <tr key={holder.assignmentId}><td>{holder.officeCode}</td>{memberView && <td>{holder.workspaceName}</td>}<td>{holder.memberName}{holder.memberNumber ? ` · ${holder.memberNumber}` : ""}</td><td>{holder.committeeName ?? "—"}</td><td>{dateLabel(holder.effectiveFrom)} – {dateLabel(holder.effectiveTo)}</td>{!memberView && actions.manageGovernance && <td>{!holder.effectiveTo && <Button variant="outline" onClick={() => void submit("governanceEndOfficeHolder", { assignmentId: holder.assignmentId, body: { effectiveTo: today() } })}>End appointment</Button>}</td>}</tr>)}{!data.officeHolders.length && <tr><td colSpan={memberView ? 5 : 6}>No office holders recorded.</td></tr>}</tbody></DataTable>
    </section>

    {selected && <aside className="edir-governance-detail" aria-label="Meeting details"><Button variant="ghost" onClick={() => setSelectedId(null)}>Close</Button><h2>{selected.title}</h2><p>{selected.meetingType.replaceAll("_", " ")} · {selected.status}</p><dl><dt>Scheduled</dt><dd>{dateLabel(selected.scheduledAt)}</dd><dt>Held</dt><dd>{dateLabel(selected.heldAt)}</dd><dt>Location</dt><dd>{selected.location || "—"}</dd><dt>Agenda</dt><dd>{selected.agenda || "—"}</dd></dl>
      {selected.attendance.length > 0 && <DataTable caption="Recorded attendance"><thead><tr><th>Member</th><th>Status</th></tr></thead><tbody>{selected.attendance.map((row) => <tr key={row.membershipId}><td>{row.memberNumber} · {row.memberName}</td><td>{row.status}</td></tr>)}</tbody></DataTable>}
      {!memberView && actions.manageMeetings && <form className="edir-governance-attendance" onSubmit={formSubmit("meetingAttendance", (form) => ({ meetingId: selected.meetingId, body: { heldAt: new Date(`${String(form.get("heldAt") || today())}T12:00:00`).toISOString(), attendance: data.members.map((member) => ({ membershipId: member.membershipId, status: attendance[member.membershipId] })).filter((row) => row.status) } }))}><h3>Record attendance</h3><Field id="meeting-held-at" label="Meeting held date" required><Input name="heldAt" type="date" required defaultValue={selected.heldAt?.slice(0, 10) ?? today()} /></Field><DataTable caption="Set meeting attendance"><thead><tr><th>Member</th><th>Attendance</th></tr></thead><tbody>{data.members.map((member) => <tr key={member.membershipId}><td>{member.memberNumber} · {member.name}</td><td><Select aria-label={`Attendance for ${member.name}`} value={attendance[member.membershipId] ?? selected.attendance.find((item) => item.membershipId === member.membershipId)?.status ?? ""} onChange={(event) => setAttendance((current) => ({ ...current, [member.membershipId]: event.target.value }))}><option value="">Not recorded</option><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="EXCUSED">Excused</option></Select></td></tr>)}</tbody></DataTable><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save attendance"}</Button></form>}
    </aside>}

    {dialog === "meeting" && <Dialog title="Schedule EDIR meeting" onClose={() => setDialog(null)} busy={busy}><form className="ui-form" onSubmit={formSubmit("scheduleMeeting", (form) => ({ title: form.get("title"), meetingType: form.get("meetingType"), scheduledAt: new Date(String(form.get("scheduledAt"))).toISOString(), location: form.get("location"), agenda: form.get("agenda"), notifyMembers: form.get("notifyMembers") === "on" }))}><Field id="meeting-title" label="Meeting title" required><Input name="title" required minLength={2} maxLength={200} /></Field><Field id="meeting-type" label="Meeting type" required><Select name="meetingType"><option value="GENERAL_ASSEMBLY">General assembly</option><option value="COMMITTEE">Committee</option><option value="SPECIAL">Special meeting</option><option value="OTHER">Other</option></Select></Field><Field id="meeting-date" label="Date and time" required><Input name="scheduledAt" type="datetime-local" required /></Field><Field id="meeting-location" label="Location" optional><Input name="location" maxLength={300} /></Field><Field id="meeting-agenda" label="Agenda" optional><textarea name="agenda" maxLength={5000} rows={4} /></Field><label><input name="notifyMembers" type="checkbox" defaultChecked /> Queue SMS notification for members with a phone number</label><div className="ui-form-actions"><Button type="submit" disabled={busy}>{busy ? "Scheduling…" : "Schedule meeting"}</Button></div></form></Dialog>}
    {dialog === "decision" && <Dialog title="Record meeting decision" onClose={() => setDialog(null)} busy={busy}><form className="ui-form" onSubmit={formSubmit("governanceDecision", (form) => ({ meetingId: form.get("meetingId") || undefined, body: { meetingId: form.get("meetingId") || undefined, decisionType: form.get("decisionType"), decisionText: form.get("decisionText"), effectiveDate: form.get("effectiveDate") || undefined } }))}><Field id="decision-meeting" label="Meeting" optional><Select name="meetingId"><option value="">General decision</option>{data.meetings.map((meeting) => <option key={meeting.meetingId} value={meeting.meetingId}>{meeting.title}</option>)}</Select></Field><Field id="decision-type" label="Decision type" required><Input name="decisionType" required minLength={2} maxLength={120} /></Field><Field id="decision-text" label="Decision details" required><textarea name="decisionText" required minLength={3} maxLength={10000} rows={5} /></Field><Field id="decision-effective" label="Effective date" optional><Input name="effectiveDate" type="date" /></Field><Button type="submit" disabled={busy}>Save decision</Button></form></Dialog>}
    {dialog === "committee" && <Dialog title="Add committee" onClose={() => setDialog(null)} busy={busy}><form className="ui-form" onSubmit={formSubmit("governanceCommittee", (form) => ({ name: form.get("name"), effectiveFrom: form.get("effectiveFrom") }))}><Field id="committee-name" label="Committee name" required><Input name="name" required minLength={2} maxLength={200} /></Field><Field id="committee-start" label="Effective from" required><Input name="effectiveFrom" type="date" required defaultValue={today()} /></Field><Button type="submit" disabled={busy}>Create committee</Button></form></Dialog>}
    {dialog === "office" && <Dialog title="Appoint office holder" onClose={() => setDialog(null)} busy={busy}><form className="ui-form" onSubmit={formSubmit("governanceOfficeHolder", (form) => ({ officeCode: form.get("officeCode"), membershipId: form.get("membershipId"), committeeId: form.get("committeeId") || undefined, effectiveFrom: form.get("effectiveFrom") }))}><Field id="office-code" label="Office title" required><Input name="officeCode" required minLength={2} maxLength={120} placeholder="Chairperson" /></Field><Field id="office-member" label="Member" required><Select name="membershipId" required defaultValue=""><option value="" disabled>Select a member</option>{data.members.map((member) => <option key={member.membershipId} value={member.membershipId}>{member.memberNumber} · {member.name}</option>)}</Select></Field><Field id="office-committee" label="Committee" optional><Select name="committeeId"><option value="">No committee</option>{activeCommittees.map((committee) => <option key={committee.committeeId} value={committee.committeeId}>{committee.name}</option>)}</Select></Field><Field id="office-start" label="Effective from" required><Input name="effectiveFrom" type="date" required defaultValue={today()} /></Field><Button type="submit" disabled={busy}>Save appointment</Button></form></Dialog>}
  </main>;
}
