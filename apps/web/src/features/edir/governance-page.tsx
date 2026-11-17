"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, DataTable, DirectoryToolbar, Field, Input, Pagination, Select, Toast } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { validationMessage } from "../../components/ui/forms";
import { EdirValidation } from "../../../../../packages/validation/src/index.js";
import { edirAction } from "./actions";
import type { Operation } from "../../lib/edir";

type Member = { membershipId: string; memberNumber: string; name: string; phone?: string | null; role?: string };
type Attendance = { membershipId: string; memberNumber: string; memberName: string; status: string };
type Meeting = { meetingId: string; title: string; meetingType: string; scheduledAt: string | null; heldAt: string | null; location: string | null; agenda: string | null; status: string; attendance?: Attendance[]; workspaceName?: string; myAttendance?: string | null };
type Decision = { decisionId: string; meetingId?: string | null; meetingTitle?: string | null; workspaceName?: string; decisionType: string; decisionText: string; effectiveDate: string | null };
type Committee = { committeeId: string; name: string; status: string; effectiveFrom: string | null; effectiveTo: string | null; workspaceName?: string };
type OfficeHolder = { assignmentId: string; officeCode: string; memberNumber: string | null; memberName: string; committeeId?: string | null; committeeName: string | null; effectiveFrom: string; effectiveTo: string | null; workspaceName?: string };
export type GovernanceData = { members: Member[]; meetings: Meeting[]; decisions: Decision[]; committees: Committee[]; officeHolders: OfficeHolder[]; amountSettings?: { penaltyAmounts: Record<string, string> } };
type GovernancePayload = Partial<GovernanceData>;

function normalizeGovernanceData(value: GovernancePayload): GovernanceData {
  return {
    members: value.members ?? [],
    meetings: value.meetings ?? [],
    decisions: value.decisions ?? [],
    committees: value.committees ?? [],
    officeHolders: value.officeHolders ?? [],
    amountSettings: value.amountSettings,
  };
}

const dateLabel = (date: string | null | undefined) => date ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: date.includes("T") ? "short" : undefined }).format(new Date(date)) : "-";
const TABLE_PAGE_SIZE = 10;
const totalPages = (count: number) => Math.max(1, Math.ceil(count / TABLE_PAGE_SIZE));
const pageSlice = <T,>(items: T[], page: number) => items.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE);

export function EdirGovernancePage({ tenantId, workspaceId, memberView, actions, initial, loadError, focusMeetingId }: { tenantId: string; workspaceId?: string; memberView: boolean; actions: { manageMeetings: boolean; manageGovernance: boolean }; initial: GovernanceData; loadError: boolean; focusMeetingId?: string }) {
  const router = useRouter();
  const [data, setData] = useState(() => normalizeGovernanceData(initial));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"meeting" | "decision" | "view-decisions" | "penalty" | null>(null);
  const [meetingStep, setMeetingStep] = useState<1 | 2>(1);
  const [decisionMeetingId, setDecisionMeetingId] = useState("");
  const [attendance, setAttendance] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error">("success");
  const [penaltyError, setPenaltyError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [meetingTypeFilter, setMeetingTypeFilter] = useState("ALL");
  const [meetingStatusFilter, setMeetingStatusFilter] = useState("ALL");
  const [attendanceSearch, setAttendanceSearch] = useState("");
  const [attendanceFilter, setAttendanceFilter] = useState("");
  const [meetingPage, setMeetingPage] = useState(1);
  const [attendanceEntryPage, setAttendanceEntryPage] = useState(1);
  const [penaltyMemberPage, setPenaltyMemberPage] = useState(1);
  const [meetingMembers, setMeetingMembers] = useState<string[]>([]);
  const [meetingMemberSearch, setMeetingMemberSearch] = useState("");
  const [meetingMemberRole, setMeetingMemberRole] = useState("");
  const [meetingMemberPage, setMeetingMemberPage] = useState(1);
  useEffect(() => setData(normalizeGovernanceData(initial)), [initial]);
  useEffect(() => {
    if (!focusMeetingId || !initial.meetings.some((meeting) => meeting.meetingId === focusMeetingId)) return;
    setSelectedId(focusMeetingId);
    setAttendance({});
    setAttendanceSearch("");
    setAttendanceFilter("");
    setAttendanceEntryPage(1);
  }, [focusMeetingId, initial.meetings]);
  const selected = data.meetings.find((meeting) => meeting.meetingId === selectedId) ?? null;
  const selectedDecisions = selected
    ? data.decisions.filter((decision) =>
        decision.meetingId
          ? decision.meetingId === selected.meetingId
          : decision.meetingTitle === selected.title &&
            (!decision.workspaceName || decision.workspaceName === selected.workspaceName),
      )
    : [];
  const meetingTypeOptions = useMemo(() => [...new Set(data.meetings.map((meeting) => meeting.meetingType))].sort().map((type) => ({ value: type, label: type.replaceAll("_", " ") })), [data.meetings]);
  const meetingStatusOptions = useMemo(() => [...new Set(data.meetings.map((meeting) => meeting.status))].sort().map((status) => ({ value: status, label: status.replaceAll("_", " ") })), [data.meetings]);
  const visibleMeetings = useMemo(() => data.meetings.filter((meeting) =>
    `${meeting.title} ${meeting.meetingType} ${meeting.location ?? ""}`.toLowerCase().includes(search.toLowerCase())
    && (meetingTypeFilter === "ALL" || meeting.meetingType === meetingTypeFilter)
    && (meetingStatusFilter === "ALL" || meeting.status === meetingStatusFilter),
  ), [data.meetings, search, meetingTypeFilter, meetingStatusFilter]);
  const currentMeetingPage = Math.min(meetingPage, totalPages(visibleMeetings.length));
  const meetingMemberSet = useMemo(() => new Set(meetingMembers), [meetingMembers]);
  const matchingMeetingMembers = useMemo(() => {
    return data.members.filter((member) =>
      (!meetingMemberRole || member.role?.trim().toUpperCase() === meetingMemberRole) &&
      `${member.name} ${member.memberNumber}`.toLowerCase().includes(meetingMemberSearch.trim().toLowerCase()),
    );
  }, [data.members, meetingMemberSearch, meetingMemberRole]);
  const currentMeetingMemberPage = Math.min(meetingMemberPage, totalPages(matchingMeetingMembers.length));
  const meetingScopeMembers = selected?.attendance?.length
    ? selected.attendance.map((item) => data.members.find((member) => member.membershipId === item.membershipId) ?? { membershipId: item.membershipId, memberNumber: item.memberNumber, name: item.memberName })
    : data.members;
  const savedAttendanceStatus = (membershipId: string) => {
    const status = selected?.attendance?.find((item) => item.membershipId === membershipId)?.status;
    return status === "INVITED" ? "" : status ?? "";
  };
  const attendanceStatusFor = (membershipId: string) => attendance[membershipId] ?? savedAttendanceStatus(membershipId);
  const attendanceLabel = (status: string | null | undefined) => status === "INVITED" ? "Invited" : status ? status.replaceAll("_", " ") : "Not recorded";
  const matchingAttendanceMembers = meetingScopeMembers.filter((member) => {
    const matchesSearch = `${member.name} ${member.memberNumber}`.toLowerCase().includes(attendanceSearch.trim().toLowerCase());
    const status = attendanceStatusFor(member.membershipId);
    const matchesStatus = !attendanceFilter || (attendanceFilter === "NOT_RECORDED" ? !status : status === attendanceFilter);
    return matchesSearch && matchesStatus;
  });
  const currentAttendanceEntryPage = Math.min(attendanceEntryPage, totalPages(matchingAttendanceMembers.length));
  const attendanceEntries = selected ? meetingScopeMembers.map((member) => ({
    membershipId: member.membershipId,
    status: attendanceStatusFor(member.membershipId),
  })).filter((row): row is { membershipId: string; status: string } => !!row.status) : [];
  const attendanceMissingCount = Math.max(0, meetingScopeMembers.length - attendanceEntries.length);
  const absentMembers = selected ? meetingScopeMembers.filter((member) => attendanceStatusFor(member.membershipId) === "ABSENT") : [];
  const currentPenaltyMemberPage = Math.min(penaltyMemberPage, totalPages(absentMembers.length));
  const attendanceHasUnsavedChanges = !!selected && meetingScopeMembers.some((member) => attendanceStatusFor(member.membershipId) !== savedAttendanceStatus(member.membershipId));

  async function submit(operation: Operation, input: unknown) {
    if (!workspaceId) return;
    let payload = input;
    if (operation === "scheduleMeeting") {
      const parsed = EdirValidation.MeetingSchedule.safeParse(input);
      if (!parsed.success) { setFormError(validationMessage(parsed.error.issues)); return; }
      payload = parsed.data;
    } else if (operation === "meetingAttendance") {
      const current = input as { meetingId: string; body: unknown };
      const parsed = EdirValidation.MeetingAttendance.safeParse(current.body);
      if (!parsed.success) { setFormError(validationMessage(parsed.error.issues)); return; }
      payload = { ...current, body: parsed.data };
    } else if (operation === "governanceDecision") {
      const current = input as { meetingId?: unknown; body: unknown };
      const parsed = EdirValidation.GovernanceDecisionCreate.safeParse(current.body);
      if (!parsed.success) { setFormError(validationMessage(parsed.error.issues)); return; }
      payload = { ...current, body: parsed.data };
    }
    setFormError("");
    setBusy(true); setMessage("");
    const result = await edirAction(tenantId, operation, workspaceId, payload);
    setBusy(false);
    if (!result.ok) { setMessageTone("error"); setMessage(result.message); return; }
    setDialog(null);
    const resultValue = result.value as { recipientsQueued?: number; remainingCount?: number; recordedCount?: number } | undefined;
    setMessageTone("success");
    setMessage(operation === "meetingAttendance"
      ? "Attendance saved."
      : operation === "scheduleMeeting"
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
    {message && !selected && <Toast message={message} tone={messageTone} onDismiss={() => setMessage("")} />}
    <section className="edir-governance-section">
      <div className="edir-members-directory-toolbar"><DirectoryToolbar
        search={search}
        onSearchChange={(value) => { setSearch(value); setMeetingPage(1); }}
        searchPlaceholder="Search meetings"
        idPrefix="edir-meeting-directory"
        filters={[
          {
            id: "meeting-type",
            label: "Type",
            value: meetingTypeFilter,
            onChange: (value) => { setMeetingTypeFilter(value); setMeetingPage(1); },
            options: meetingTypeOptions,
            allLabel: "All types",
          },
          {
            id: "meeting-status",
            label: "Status",
            value: meetingStatusFilter,
            onChange: (value) => { setMeetingStatusFilter(value); setMeetingPage(1); },
            options: meetingStatusOptions,
            allLabel: "All statuses",
          },
        ]}
        onClearFilters={() => { setMeetingTypeFilter("ALL"); setMeetingStatusFilter("ALL"); setMeetingPage(1); }}
        action={!memberView && actions.manageMeetings && <Button onClick={() => { setMeetingStep(1); setFormError(""); setMeetingMembers([]); setMeetingMemberSearch(""); setMeetingMemberRole(""); setMeetingMemberPage(1); setDialog("meeting"); }}>Schedule meeting</Button>}
      /></div>
      <DataTable caption="EDIR meetings"><thead><tr><th>Meeting</th>{memberView && <th>EDIR</th>}<th>Type</th><th>Scheduled</th><th>Status</th></tr></thead><tbody>
        {pageSlice(visibleMeetings, currentMeetingPage).map((meeting) => <tr key={meeting.meetingId} onClick={() => { setSelectedId(meeting.meetingId); setAttendance({}); setAttendanceSearch(""); setAttendanceFilter(""); setAttendanceEntryPage(1); }} className="edir-governance-click-row" tabIndex={0} aria-label={`View details for ${meeting.title}`} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(meeting.meetingId); setAttendance({}); setAttendanceSearch(""); setAttendanceFilter(""); setAttendanceEntryPage(1); } }}><td>{meeting.title}</td>{memberView && <td>{meeting.workspaceName}</td>}<td>{meeting.meetingType.replaceAll("_", " ")}</td><td>{dateLabel(meeting.scheduledAt)}</td><td>{meeting.status}{memberView && meeting.myAttendance ? ` \u00B7 ${attendanceLabel(meeting.myAttendance)}` : ""}</td></tr>)}
        {!visibleMeetings.length && <tr><td colSpan={memberView ? 5 : 4}>No meetings recorded.</td></tr>}
      </tbody></DataTable>
      {visibleMeetings.length > 0 && <Pagination currentPage={currentMeetingPage} totalPages={totalPages(visibleMeetings.length)} totalItems={visibleMeetings.length} pageSize={TABLE_PAGE_SIZE} pageSizeOptions={[TABLE_PAGE_SIZE]} onPageChange={setMeetingPage} onPageSizeChange={() => {}} />}
    </section>

    {selected && <Dialog title={selected.title} description={`${selected.meetingType.replaceAll("_", " ")} \u00B7 ${selected.status}`} placement="right" size="wide" className="edir-meeting-detail-dialog" onClose={() => setSelectedId(null)}><div className="edir-governance-detail-content">{message && <Toast message={message} tone={messageTone} onDismiss={() => setMessage("")} />}<dl><dt>Scheduled</dt><dd>{dateLabel(selected.scheduledAt)}</dd><dt>Held</dt><dd>{dateLabel(selected.heldAt)}</dd><dt>Location</dt><dd>{selected.location || "-"}</dd><dt>Agenda</dt><dd>{selected.agenda || "-"}</dd>{memberView && <><dt>My attendance</dt><dd>{attendanceLabel(selected.myAttendance)}</dd></>}</dl>
      {memberView && <section className="edir-governance-detail-decisions"><h3>Meeting decisions</h3>{selectedDecisions.length ? selectedDecisions.map((decision) => <article key={decision.decisionId}><strong>{decision.decisionType}</strong><p>{decision.decisionText}</p><small>Effective {dateLabel(decision.effectiveDate)}</small></article>) : <p>No decisions recorded for this meeting.</p>}</section>}
      {!memberView && selectedDecisions.length > 0 && <Button type="button" onClick={() => setDialog("view-decisions")}>View meeting decision</Button>}
      {!memberView && actions.manageGovernance && selectedDecisions.length === 0 && <Button type="button" onClick={() => { setDecisionMeetingId(selected.meetingId); setDialog("decision"); }}>Record meeting decision</Button>}
      {!memberView && actions.manageMeetings && <form className="edir-governance-attendance" onSubmit={selected.status === "CLOSED" ? (event) => event.preventDefault() : formSubmit("meetingAttendance", () => ({ meetingId: selected.meetingId, body: { attendance: attendanceEntries } }))}>{formError && <p role="alert" className="ui-alert">{formError}</p>}
        <div className="edir-governance-attendance-filters">
          <Field id="meeting-attendance-search" label="Search members by name or number"><Input value={attendanceSearch} onChange={(event) => { setAttendanceSearch(event.target.value); setAttendanceEntryPage(1); }} placeholder="Search name or member number" /></Field>
          <Field id="meeting-attendance-filter" label="Filter by attendance status"><Select value={attendanceFilter} onChange={(event) => { setAttendanceFilter(event.target.value); setAttendanceEntryPage(1); }}><option value="">All statuses</option><option value="NOT_RECORDED">Not recorded</option><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="EXCUSED">Excused</option></Select></Field>
        </div>
        <h3>Attendance for invited members</h3>
        <DataTable caption="Set meeting attendance"><thead><tr><th>Member</th><th>Attendance</th></tr></thead><tbody>{pageSlice(matchingAttendanceMembers, currentAttendanceEntryPage).map((member) => {
          const status = attendanceStatusFor(member.membershipId);
          return <tr key={member.membershipId}><td>#{member.memberNumber.replace(/[\uFFFDÃ‚\u00B7]/g, "")} {member.name.replace(/^[\s\uFFFDÃ‚\u00B7]+/u, "")}</td><td>{selected.status === "CLOSED" ? attendanceLabel(status) : <fieldset className="edir-attendance-radio-group" aria-label={`Attendance for ${member.name}`}><label><input type="radio" name={`attendance-${member.membershipId}`} value="PRESENT" checked={status === "PRESENT"} onChange={() => setAttendance((current) => ({ ...current, [member.membershipId]: "PRESENT" }))} /><span>Present</span></label><label><input type="radio" name={`attendance-${member.membershipId}`} value="ABSENT" checked={status === "ABSENT"} onChange={() => setAttendance((current) => ({ ...current, [member.membershipId]: "ABSENT" }))} /><span>Absent</span></label><label><input type="radio" name={`attendance-${member.membershipId}`} value="EXCUSED" checked={status === "EXCUSED"} onChange={() => setAttendance((current) => ({ ...current, [member.membershipId]: "EXCUSED" }))} /><span>Excused</span></label></fieldset>}</td></tr>;
        })}{matchingAttendanceMembers.length === 0 && <tr><td colSpan={2}>No members match these filters.</td></tr>}</tbody></DataTable>
        {matchingAttendanceMembers.length > 0 && <Pagination currentPage={currentAttendanceEntryPage} totalPages={totalPages(matchingAttendanceMembers.length)} totalItems={matchingAttendanceMembers.length} pageSize={TABLE_PAGE_SIZE} pageSizeOptions={[TABLE_PAGE_SIZE]} onPageChange={setAttendanceEntryPage} onPageSizeChange={() => {}} />}
        {selected.status !== "CLOSED" && <>
          <Button type="submit" disabled={busy || attendanceEntries.length === 0}>{busy ? "Saving..." : "Save attendance"}</Button>
          <Button type="button" variant="secondary" disabled={busy || attendanceHasUnsavedChanges || attendanceMissingCount > 0} onClick={() => void submit("closeMeeting", { meetingId: selected.meetingId })}>Close meeting</Button>
        </>}
      </form>}
      {!memberView && selected.status === "CLOSED" && <section className="edir-governance-closed-meeting">{actions.manageMeetings && (absentMembers.length > 0 ? <Button type="button" onClick={() => { setPenaltyError(""); setPenaltyMemberPage(1); setDialog("penalty"); }}>Penalize absent members ({absentMembers.length})</Button> : <p>No absent members to penalize.</p>)}</section>}
    </div></Dialog>}

    {dialog === "meeting" && <Dialog title="Schedule EDIR meeting" description={`Step ${meetingStep} of 2  -  ${meetingStep === 1 ? "Meeting details" : "Invite members"}`} size="wide" className="edir-schedule-meeting-dialog" onClose={() => setDialog(null)} busy={busy}><form className="ui-form" onSubmit={formSubmit("scheduleMeeting", (form) => ({ title: form.get("title"), meetingType: form.get("meetingType"), scheduledAt: form.get("scheduledAt") ? new Date(String(form.get("scheduledAt"))).toISOString() : "", location: form.get("location"), agenda: form.get("agenda"), notifyMembers: form.get("notifyMembers") === "on", membershipIds: meetingMembers }))}>
      {formError && <p role="alert" className="ui-alert">{formError}</p>}
      <div hidden={meetingStep !== 1}>
      <Field id="meeting-title" label="Meeting title" required><Input name="title" required minLength={2} maxLength={200} /></Field>
      <Field id="meeting-type" label="Meeting type" required><Select name="meetingType"><option value="GENERAL_ASSEMBLY">General assembly</option><option value="COMMITTEE">Committee</option><option value="SPECIAL">Special meeting</option><option value="OTHER">Other</option></Select></Field>
      <Field id="meeting-date" label="Date and time" required><Input name="scheduledAt" type="datetime-local" required /></Field>
      <Field id="meeting-location" label="Location" optional><Input name="location" maxLength={300} /></Field>
      <Field id="meeting-agenda" label="Agenda" optional className="edir-meeting-agenda-field"><textarea name="agenda" maxLength={5000} rows={4} /></Field>
      </div>
      <div hidden={meetingStep !== 2}>
      <fieldset className="edir-meeting-member-list">
        <legend>Meeting members ({meetingMembers.length.toLocaleString()} of {data.members.length.toLocaleString()} selected)</legend>
        <div className="edir-meeting-member-tools">
          <Field id="meeting-member-search" label="Search members to invite"><Input type="search" value={meetingMemberSearch} onChange={(event) => { setMeetingMemberSearch(event.target.value); setMeetingMemberPage(1); }} placeholder="Search by name or member number" autoComplete="off" /></Field>
          <Field id="meeting-member-role" label="Filter by role"><Select value={meetingMemberRole} onChange={(event) => { setMeetingMemberRole(event.target.value); setMeetingMemberPage(1); }}><option value="">All roles</option><option value="SECRETARY">Secretary</option><option value="COLLECTOR">Collector</option><option value="CHAIRPERSON">Chairperson</option><option value="MEMBER">Member</option></Select></Field>
          <div className="edir-meeting-member-actions"><Button type="button" variant="secondary" onClick={() => setMeetingMembers(data.members.map((member) => member.membershipId))}>Select all</Button><Button type="button" variant="secondary" disabled={!matchingMeetingMembers.length} onClick={() => setMeetingMembers((current) => [...new Set([...current, ...matchingMeetingMembers.map((member) => member.membershipId)])])}>Select matching</Button><Button type="button" variant="secondary" onClick={() => setMeetingMembers([])}>Clear selection</Button></div>
        </div>
        {matchingMeetingMembers.length === 0 ? <p className="ui-muted">{data.members.length === 0 ? "No active members are available to invite." : "No members match this search."}</p> : <div className="edir-meeting-member-table"><DataTable caption="Select meeting members"><thead><tr><th>Member number</th><th>Name</th><th>Role</th><th>Invite</th></tr></thead><tbody>{pageSlice(matchingMeetingMembers, currentMeetingMemberPage).map((member) => <tr key={member.membershipId}><td>{member.memberNumber}</td><td>{member.name}</td><td>{member.role?.replaceAll("_", " ") ?? "-"}</td><td><input type="checkbox" aria-label={`Invite ${member.name}`} checked={meetingMemberSet.has(member.membershipId)} onChange={(event) => setMeetingMembers((current) => event.target.checked ? [...current, member.membershipId] : current.filter((id) => id !== member.membershipId))} /></td></tr>)}</tbody></DataTable></div>}
        {matchingMeetingMembers.length > 0 && <Pagination currentPage={currentMeetingMemberPage} totalPages={totalPages(matchingMeetingMembers.length)} totalItems={matchingMeetingMembers.length} pageSize={TABLE_PAGE_SIZE} pageSizeOptions={[TABLE_PAGE_SIZE]} onPageChange={setMeetingMemberPage} onPageSizeChange={() => {}} />}
      </fieldset>
      <label className="edir-meeting-sms-toggle"><input name="notifyMembers" type="checkbox" defaultChecked /> <span>Send SMS notification to selected members with a phone number</span></label>
      {meetingMembers.length === 0 && <p className="ui-help">Select at least one member to schedule this meeting.</p>}
      </div>
      <div className="ui-form-actions">{meetingStep === 1 ? <><Button type="button" variant="secondary" onClick={() => setDialog(null)}>Cancel</Button><Button type="button" onClick={(event) => { const form = event.currentTarget.form; if (form?.reportValidity()) { setFormError(""); setMeetingStep(2); } }}>Continue</Button></> : <><Button type="button" variant="secondary" onClick={() => { setFormError(""); setMeetingStep(1); }}>Back</Button><Button type="submit" disabled={busy || meetingMembers.length === 0}>{busy ? "Scheduling..." : "Schedule meeting"}</Button></>}</div>
    </form></Dialog>}
    {dialog === "view-decisions" && selected && <Dialog title={`Meeting decisions \u00B7 ${selected.title}`} size="wide" onClose={() => setDialog(null)}><section className="edir-governance-detail-decisions">{selectedDecisions.map((decision) => <article key={decision.decisionId}><strong>{decision.decisionType}</strong><p>{decision.decisionText}</p><small>Effective {dateLabel(decision.effectiveDate)}</small></article>)}</section></Dialog>}
    {dialog === "penalty" && selected && <Dialog title="Penalize absent members" description={`Absence penalties for ${selected.title}.`} className="edir-penalty-dialog" onClose={() => !busy && setDialog(null)} busy={busy}><form className="ui-form" onSubmit={async (event) => {
      event.preventDefault();
      if (!workspaceId || !absentMembers.length) return;
      const form = new FormData(event.currentTarget);
      const parsed = EdirValidation.OneOffObligationCreate.safeParse({
        membershipIds: absentMembers.map((member) => member.membershipId),
        type: "PENALTY",
        reason: `Absent from meeting: ${selected.title}`,
        amount: data.amountSettings?.penaltyAmounts.MEETING_ABSENCE ?? "",
        currency: "ETB",
        dueDate: (selected.heldAt ?? new Date().toISOString()).slice(0, 10),
      });
      if (!parsed.success) { setPenaltyError(validationMessage(parsed.error.issues)); return; }
      setBusy(true); setPenaltyError("");
      const result = await edirAction(tenantId, "createObligation", workspaceId, parsed.data);
      setBusy(false);
      if (!result.ok) { setPenaltyError(result.message); return; }
      setDialog(null); setMessageTone("success"); setMessage(`Penalty assigned to ${absentMembers.length} absent member${absentMembers.length === 1 ? "" : "s"}.`); router.refresh();
    }}>
      {penaltyError && <p role="alert" className="ui-alert">{penaltyError}</p>}
      <DataTable caption="Absent members receiving penalties"><thead><tr><th>Index</th><th>Member</th></tr></thead><tbody>{pageSlice(absentMembers, currentPenaltyMemberPage).map((member) => <tr key={member.membershipId}><td>{member.memberNumber}</td><td>{member.name}</td></tr>)}</tbody></DataTable>
      {absentMembers.length > 0 && <Pagination currentPage={currentPenaltyMemberPage} totalPages={totalPages(absentMembers.length)} totalItems={absentMembers.length} pageSize={TABLE_PAGE_SIZE} pageSizeOptions={[TABLE_PAGE_SIZE]} onPageChange={setPenaltyMemberPage} onPageSizeChange={() => {}} />}
      <Field id="meeting-penalty-amount" label="Penalty amount (ETB) per member" required><Input name="penaltyAmount" type="number" value={data.amountSettings?.penaltyAmounts.MEETING_ABSENCE ?? ""} readOnly required /></Field>
      <Button type="submit" disabled={busy}>{busy ? "Assigning penalties..." : "Assign penalties"}</Button>
    </form></Dialog>}
    {dialog === "decision" && <Dialog title="Record meeting decision" size="wide" className="edir-decision-dialog" onClose={() => setDialog(null)} busy={busy}><form className="ui-form" onSubmit={formSubmit("governanceDecision", (form) => ({ meetingId: form.get("meetingId") || undefined, body: { meetingId: form.get("meetingId") || undefined, decisionType: form.get("decisionType"), decisionText: form.get("decisionText"), effectiveDate: form.get("effectiveDate") || undefined } }))}>
      {formError && <p role="alert" className="ui-alert">{formError}</p>}
      {decisionMeetingId ? <><Field id="decision-meeting" label="Meeting" required><Select value={decisionMeetingId} disabled onChange={() => {}}><option value={decisionMeetingId}>{data.meetings.find((meeting) => meeting.meetingId === decisionMeetingId)?.title ?? "Selected meeting"}</option></Select></Field><input type="hidden" name="meetingId" value={decisionMeetingId} /></> : <Field id="decision-meeting" label="Meeting" optional><Select name="meetingId" defaultValue=""><option value="">General decision</option>{data.meetings.map((meeting) => <option key={meeting.meetingId} value={meeting.meetingId}>{meeting.title}</option>)}</Select></Field>}
      <Field id="decision-type" label="Decision type" required><Input name="decisionType" required minLength={2} maxLength={120} /></Field><Field id="decision-text" label="Decision details" required className="edir-decision-details-field"><textarea name="decisionText" required minLength={3} maxLength={10000} rows={5} /></Field><Field id="decision-effective" label="Effective date" optional><Input name="effectiveDate" type="date" /></Field><Button type="submit" disabled={busy}>Save decision</Button></form></Dialog>}
  </main>;
}
