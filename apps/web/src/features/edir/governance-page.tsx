"use client"; import { useT } from "../../i18n/client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, DataTable, DirectoryToolbar, Field, Input, Pagination, Select, Toast } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { validationMessage } from "../../components/ui/forms";
import { EdirValidation } from "../../../../../packages/validation/src/index.ts";
import { edirAction } from "./actions";
import type { Operation } from "../../lib/edir";
import { addisCalendarDate, formatEthiopian } from "../../i18n/ethiopian.ts";
import { DecisionDetails } from "./decision-details";
import { DecisionEditor } from "./decision-editor";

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

const dateLabel = (date: string | null | undefined, locale: "en" | "am" = "en") => formatEthiopian(date, locale, date?.includes("T") ? "dateTime" : "date");
const TABLE_PAGE_SIZE = 10;
const totalPages = (count: number) => Math.max(1, Math.ceil(count / TABLE_PAGE_SIZE));
const pageSlice = <T,>(items: T[], page: number) => items.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE);

export function EdirGovernancePage({ tenantId, workspaceId, memberView, actions, initial, loadError, focusMeetingId }: { tenantId: string; workspaceId?: string; memberView: boolean; actions: { manageMeetings: boolean; manageGovernance: boolean }; initial: GovernanceData; loadError: boolean; focusMeetingId?: string }) { const t = useT();
  const router = useRouter();
  const [data, setData] = useState(() => normalizeGovernanceData(initial));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"meeting" | "add-members" | "decision" | "view-decisions" | "penalty" | null>(null);
  const [addingMeetingId, setAddingMeetingId] = useState<string | null>(null);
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
  const addingMeeting = dialog === "add-members" ? data.meetings.find((meeting) => meeting.meetingId === addingMeetingId) ?? null : null;
  const pickerMembers = useMemo(() => {
    if (!addingMeeting) return data.members;
    const invited = new Set((addingMeeting.attendance ?? []).map((item) => item.membershipId));
    return data.members.filter((member) => !invited.has(member.membershipId));
  }, [data.members, addingMeeting]);
  const matchingMeetingMembers = useMemo(() => {
    return pickerMembers.filter((member) =>
      (!meetingMemberRole || member.role?.trim().toUpperCase() === meetingMemberRole) &&
      `${member.name} ${member.memberNumber}`.toLowerCase().includes(meetingMemberSearch.trim().toLowerCase()),
    );
  }, [pickerMembers, meetingMemberSearch, meetingMemberRole]);
  const currentMeetingMemberPage = Math.min(meetingMemberPage, totalPages(matchingMeetingMembers.length));
  const meetingScopeMembers = selected?.attendance?.length
    ? selected.attendance.map((item) => data.members.find((member) => member.membershipId === item.membershipId) ?? { membershipId: item.membershipId, memberNumber: item.memberNumber, name: item.memberName })
    : data.members;
  const savedAttendanceStatus = (membershipId: string) => {
    const status = selected?.attendance?.find((item) => item.membershipId === membershipId)?.status;
    return status === "INVITED" ? "" : status ?? "";
  };
  const attendanceStatusFor = (membershipId: string) => attendance[membershipId] ?? savedAttendanceStatus(membershipId);
  const attendanceLabel = (status: string | null | undefined) => status === "INVITED" ? t("Invited") : status ? status.replaceAll("_", " ") : t("Not recorded");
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
    } else if (operation === "addMeetingMembers") {
      const current = input as { meetingId: string; body: unknown };
      const parsed = EdirValidation.MeetingAddMembers.safeParse(current.body);
      if (!parsed.success) { setFormError(validationMessage(parsed.error.issues)); return; }
      payload = { ...current, body: parsed.data };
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
    if (!result.ok) {
      // Errors from the add-members dialog stay in the dialog.
      if (operation === "addMeetingMembers") { setFormError(result.message); return; }
      setMessageTone("error"); setMessage(result.message); return;
    }
    setDialog(null);
    const resultValue = result.value as { recipientsQueued?: number; remainingCount?: number; recordedCount?: number; addedCount?: number } | undefined;
    setMessageTone("success");
    setMessage(operation === "meetingAttendance"
      ? t("Attendance saved.")
      : operation === "addMeetingMembers"
        ? t("Members added: {count}. SMS notifications queued: {sms}.", { count: resultValue?.addedCount ?? 0, sms: resultValue?.recipientsQueued ?? 0 })
      : operation === "scheduleMeeting"
        ? t(resultValue?.recipientsQueued === 1 ? "Meeting scheduled. {count} SMS notification queued for delivery." : "Meeting scheduled. {count} SMS notifications queued for delivery.", { count: resultValue?.recipientsQueued ?? 0 })
        : t("Saved successfully."));
    router.refresh();
  }

  function formSubmit(operation: Operation, transform: (form: FormData) => unknown) {
    return async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault(); await submit(operation, transform(new FormData(event.currentTarget)));
    };
  }

  const meetingMemberPicker = <>
      <fieldset className="edir-meeting-member-list">
        <legend>{t("Meeting members ({selected} of {total} selected)", { selected: meetingMembers.length.toLocaleString(), total: pickerMembers.length.toLocaleString() })}</legend>
        <div className="edir-meeting-member-tools">
          <Field id="meeting-member-search" label={t("Search members to invite")}><Input type="search" value={meetingMemberSearch} onChange={(event) => { setMeetingMemberSearch(event.target.value); setMeetingMemberPage(1); }} placeholder={t("Search by name or member number")} autoComplete="off" /></Field>
          <Field id="meeting-member-role" label={t("Filter by role")}><Select value={meetingMemberRole} onChange={(event) => { setMeetingMemberRole(event.target.value); setMeetingMemberPage(1); }}><option value="">{t("All roles")}</option><option value="SECRETARY">{t("Secretary")}</option><option value="COLLECTOR">{t("Collector")}</option><option value="CHAIRPERSON">{t("Chairperson")}</option><option value="MEMBER">{t("Member")}</option></Select></Field>
          <div className="edir-meeting-member-actions"><Button type="button" variant="secondary" onClick={() => setMeetingMembers(pickerMembers.map((member) => member.membershipId))}>{t("Select all")}</Button><Button type="button" variant="secondary" disabled={!matchingMeetingMembers.length} onClick={() => setMeetingMembers((current) => [...new Set([...current, ...matchingMeetingMembers.map((member) => member.membershipId)])])}>{t("Select matching")}</Button><Button type="button" variant="secondary" onClick={() => setMeetingMembers([])}>{t("Clear selection")}</Button></div>
        </div>
        {matchingMeetingMembers.length === 0 ? <p className="ui-muted">{pickerMembers.length === 0 ? (addingMeeting ? t("Every active member is already invited to this meeting.") : t("No active members are available to invite.")) : t("No members match this search.")}</p> : <div className="edir-meeting-member-table"><DataTable caption={t("Select meeting members")}><thead><tr><th>{t("Member number")}</th><th>{t("Name")}</th><th>{t("Role")}</th><th>{t("Invite")}</th></tr></thead><tbody>{pageSlice(matchingMeetingMembers, currentMeetingMemberPage).map((member) => <tr key={member.membershipId}><td>{member.memberNumber}</td><td>{member.name}</td><td>{member.role?.replaceAll("_", " ") ?? "-"}</td><td><input type="checkbox" aria-label={`Invite ${member.name}`} checked={meetingMemberSet.has(member.membershipId)} onChange={(event) => setMeetingMembers((current) => event.target.checked ? [...current, member.membershipId] : current.filter((id) => id !== member.membershipId))} /></td></tr>)}</tbody></DataTable></div>}
        {matchingMeetingMembers.length > 0 && <Pagination currentPage={currentMeetingMemberPage} totalPages={totalPages(matchingMeetingMembers.length)} totalItems={matchingMeetingMembers.length} pageSize={TABLE_PAGE_SIZE} pageSizeOptions={[TABLE_PAGE_SIZE]} onPageChange={setMeetingMemberPage} onPageSizeChange={() => {}} />}
      </fieldset>
  </>;
  const canAddMeetingMembers = (meeting: Meeting) => meeting.status === "SCHEDULED" && !!meeting.scheduledAt && new Date(meeting.scheduledAt).getTime() > Date.now();
  const openAddMembers = (meeting: Meeting) => {
    setAddingMeetingId(meeting.meetingId); setFormError(""); setMeetingMembers([]); setMeetingMemberSearch(""); setMeetingMemberRole(""); setMeetingMemberPage(1); setDialog("add-members");
  };
  const addMembersButton = (meeting: Meeting, variant: "primary" | "secondary" = "secondary") => !memberView && actions.manageMeetings && meeting.status === "SCHEDULED"
    ? <Button type="button" variant={variant} disabled={!canAddMeetingMembers(meeting)} title={!canAddMeetingMembers(meeting) ? t("Members can only be added before the meeting starts.") : undefined} onClick={(event) => { event.stopPropagation(); openAddMembers(meeting); }}>{t("Add members")}</Button>
    : null;

  return <main className="edir-governance-page">
    {loadError && <p role="alert" className="ui-alert">{t("Meeting and governance records could not be loaded. Refresh or check your access.")}</p>}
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
            label: t("Type"),
            value: meetingTypeFilter,
            onChange: (value) => { setMeetingTypeFilter(value); setMeetingPage(1); },
            options: meetingTypeOptions,
            allLabel: t("All types"),
          },
          {
            id: "meeting-status",
            label: t("Status"),
            value: meetingStatusFilter,
            onChange: (value) => { setMeetingStatusFilter(value); setMeetingPage(1); },
            options: meetingStatusOptions,
            allLabel: t("All statuses"),
          },
        ]}
        onClearFilters={() => { setMeetingTypeFilter("ALL"); setMeetingStatusFilter("ALL"); setMeetingPage(1); }}
        action={!memberView && actions.manageMeetings && <Button onClick={() => { setMeetingStep(1); setFormError(""); setMeetingMembers([]); setMeetingMemberSearch(""); setMeetingMemberRole(""); setMeetingMemberPage(1); setDialog("meeting"); }}>{t("Schedule meeting")}</Button>}
      /></div>
      <DataTable caption={t("EDIR meetings")}><thead><tr><th>{t("Meeting")}</th>{memberView && <th>EDIR</th>}<th>{t("Type")}</th><th>{t("Scheduled")}</th><th>{t("Status")}</th>{!memberView && actions.manageMeetings && <th><span className="visually-hidden">{t("Actions")}</span></th>}</tr></thead><tbody>
        {pageSlice(visibleMeetings, currentMeetingPage).map((meeting) => <tr key={meeting.meetingId} onClick={() => { setSelectedId(meeting.meetingId); setAttendance({}); setAttendanceSearch(""); setAttendanceFilter(""); setAttendanceEntryPage(1); }} className="edir-governance-click-row" tabIndex={0} aria-label={t("View details for {title}", { title: meeting.title })} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(meeting.meetingId); setAttendance({}); setAttendanceSearch(""); setAttendanceFilter(""); setAttendanceEntryPage(1); } }}><td>{meeting.title}</td>{memberView && <td>{meeting.workspaceName}</td>}<td>{meeting.meetingType.replaceAll("_", " ")}</td><td>{dateLabel(meeting.scheduledAt, t.locale)}</td><td>{meeting.status}{memberView && meeting.myAttendance ? ` \u00B7 ${attendanceLabel(meeting.myAttendance)}` : ""}</td>{!memberView && actions.manageMeetings && <td onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>{addMembersButton(meeting)}</td>}</tr>)}
        {!visibleMeetings.length && <tr><td colSpan={memberView ? 5 : actions.manageMeetings ? 5 : 4}>{t("No meetings recorded.")}</td></tr>}
      </tbody></DataTable>
      {visibleMeetings.length > 0 && <Pagination currentPage={currentMeetingPage} totalPages={totalPages(visibleMeetings.length)} totalItems={visibleMeetings.length} pageSize={TABLE_PAGE_SIZE} pageSizeOptions={[TABLE_PAGE_SIZE]} onPageChange={setMeetingPage} onPageSizeChange={() => {}} />}
    </section>

    {selected && <Dialog title={selected.title} description={`${selected.meetingType.replaceAll("_", " ")} \u00B7 ${selected.status}`} placement="right" size="wide" className="edir-meeting-detail-dialog" onClose={() => setSelectedId(null)}><div className="edir-governance-detail-content">{message && <Toast message={message} tone={messageTone} onDismiss={() => setMessage("")} />}<dl><dt>{t("Scheduled")}</dt><dd>{dateLabel(selected.scheduledAt, t.locale)}</dd><dt>{t("Held")}</dt><dd>{dateLabel(selected.heldAt, t.locale)}</dd><dt>{t("Location")}</dt><dd>{selected.location || "-"}</dd><dt>{t("Agenda")}</dt><dd>{selected.agenda || "-"}</dd>{memberView && <><dt>{t("My attendance")}</dt><dd>{attendanceLabel(selected.myAttendance)}</dd></>}</dl>
      {memberView && <section className="edir-governance-detail-decisions"><h3>{t("Meeting decisions")}</h3>{selectedDecisions.length ? selectedDecisions.map((decision) => <article key={decision.decisionId}><strong>{decision.decisionType}</strong><DecisionDetails text={decision.decisionText} /><small>Effective {dateLabel(decision.effectiveDate, t.locale)}</small></article>) : <p>{t("No decisions recorded for this meeting.")}</p>}</section>}
      {!memberView && selectedDecisions.length > 0 && <Button type="button" onClick={() => setDialog("view-decisions")}>{t("View meeting decision")}</Button>}
      {!memberView && actions.manageGovernance && selectedDecisions.length === 0 && <Button type="button" onClick={() => { setDecisionMeetingId(selected.meetingId); setDialog("decision"); }}>{t("Record meeting decision")}</Button>}
      {!memberView && actions.manageMeetings && <form className="edir-governance-attendance" onSubmit={selected.status === "CLOSED" ? (event) => event.preventDefault() : formSubmit("meetingAttendance", () => ({ meetingId: selected.meetingId, body: { attendance: attendanceEntries } }))}>{formError && <p role="alert" className="ui-alert">{formError}</p>}
        <div className="edir-governance-attendance-filters">
          <Field id="meeting-attendance-search" label={t("Search members by name or number")}><Input value={attendanceSearch} onChange={(event) => { setAttendanceSearch(event.target.value); setAttendanceEntryPage(1); }} placeholder={t("Search name or member number")} /></Field>
          <Field id="meeting-attendance-filter" label={t("Filter by attendance status")}><Select value={attendanceFilter} onChange={(event) => { setAttendanceFilter(event.target.value); setAttendanceEntryPage(1); }}><option value="">{t("All statuses")}</option><option value="NOT_RECORDED">{t("Not recorded")}</option><option value="PRESENT">{t("Present")}</option><option value="ABSENT">{t("Absent")}</option><option value="EXCUSED">{t("Excused")}</option></Select></Field>
        </div>
        <h3>{t("Attendance for invited members")}</h3>
        <DataTable caption={t("Set meeting attendance")}><thead><tr><th>{t("Member")}</th><th>{t("Attendance")}</th></tr></thead><tbody>{pageSlice(matchingAttendanceMembers, currentAttendanceEntryPage).map((member) => {
          const status = attendanceStatusFor(member.membershipId);
          return <tr key={member.membershipId}><td>#{member.memberNumber.replace(/[\uFFFDÃ‚\u00B7]/g, "")} {member.name.replace(/^[\s\uFFFDÃ‚\u00B7]+/u, "")}</td><td>{selected.status === "CLOSED" ? attendanceLabel(status) : <fieldset className="edir-attendance-radio-group" aria-label={t("Attendance for {name}", { name: member.name })}><label><input type="radio" name={`attendance-${member.membershipId}`} value="PRESENT" checked={status === "PRESENT"} onChange={() => setAttendance((current) => ({ ...current, [member.membershipId]: "PRESENT" }))} /><span>{t("Present")}</span></label><label><input type="radio" name={`attendance-${member.membershipId}`} value="ABSENT" checked={status === "ABSENT"} onChange={() => setAttendance((current) => ({ ...current, [member.membershipId]: "ABSENT" }))} /><span>{t("Absent")}</span></label><label><input type="radio" name={`attendance-${member.membershipId}`} value="EXCUSED" checked={status === "EXCUSED"} onChange={() => setAttendance((current) => ({ ...current, [member.membershipId]: "EXCUSED" }))} /><span>{t("Excused")}</span></label></fieldset>}</td></tr>;
        })}{matchingAttendanceMembers.length === 0 && <tr><td colSpan={2}>{t("No members match these filters.")}</td></tr>}</tbody></DataTable>
        {matchingAttendanceMembers.length > 0 && <Pagination currentPage={currentAttendanceEntryPage} totalPages={totalPages(matchingAttendanceMembers.length)} totalItems={matchingAttendanceMembers.length} pageSize={TABLE_PAGE_SIZE} pageSizeOptions={[TABLE_PAGE_SIZE]} onPageChange={setAttendanceEntryPage} onPageSizeChange={() => {}} />}
        {selected.status !== "CLOSED" && <>
          <Button type="submit" disabled={busy || attendanceEntries.length === 0}>{busy ? t("Saving...") : t("Save attendance")}</Button>
          <Button type="button" variant="secondary" disabled={busy || attendanceHasUnsavedChanges || attendanceMissingCount > 0} onClick={() => void submit("closeMeeting", { meetingId: selected.meetingId })}>{t("Close meeting")}</Button>
        </>}
      </form>}
      {!memberView && selected.status === "CLOSED" && <section className="edir-governance-closed-meeting">{actions.manageMeetings && (absentMembers.length > 0 ? <Button type="button" onClick={() => { setPenaltyError(""); setPenaltyMemberPage(1); setDialog("penalty"); }}>Penalize absent members ({absentMembers.length})</Button> : <p>{t("No absent members to penalize.")}</p>)}</section>}
    </div></Dialog>}

    {dialog === "meeting" && <Dialog title={t("Schedule EDIR meeting")} description={`Step ${meetingStep} of 2  -  ${meetingStep === 1 ? t("Meeting details") : t("Invite members")}`} size="wide" className="edir-schedule-meeting-dialog" onClose={() => setDialog(null)} busy={busy}><form className="ui-form" onSubmit={formSubmit("scheduleMeeting", (form) => ({ title: form.get("title"), meetingType: form.get("meetingType"), scheduledAt: form.get("scheduledAt") ? new Date(String(form.get("scheduledAt"))).toISOString() : "", location: form.get("location"), agenda: form.get("agenda"), notifyMembers: form.get("notifyMembers") === "on", membershipIds: meetingMembers }))}>
      {formError && <p role="alert" className="ui-alert">{formError}</p>}
      <div hidden={meetingStep !== 1}>
      <Field id="meeting-title" label={t("Meeting title")} required><Input name="title" required minLength={2} maxLength={200} /></Field>
      <Field id="meeting-type" label={t("Meeting type")} required><Select name="meetingType"><option value="GENERAL_ASSEMBLY">{t("General assembly")}</option><option value="COMMITTEE">{t("Committee")}</option><option value="SPECIAL">{t("Special meeting")}</option><option value="OTHER">{t("Other")}</option></Select></Field>
      <Field id="meeting-date" label={t("Date and time")} required><Input name="scheduledAt" type="datetime-local" required /></Field>
      <Field id="meeting-location" label={t("Location")} optional><Input name="location" maxLength={300} /></Field>
      <Field id="meeting-agenda" label={t("Agenda")} optional className="edir-meeting-agenda-field"><textarea name="agenda" maxLength={5000} rows={4} /></Field>
      </div>
      <div hidden={meetingStep !== 2}>
      {meetingMemberPicker}
      <label className="edir-meeting-sms-toggle"><input name="notifyMembers" type="checkbox" defaultChecked /> <span>{t("Send SMS notification to selected members with a phone number")}</span></label>
      {meetingMembers.length === 0 && <p className="ui-help">{t("Select at least one member to schedule this meeting.")}</p>}
      </div>
      <div className="ui-form-actions">{meetingStep === 1 ? <><Button type="button" variant="secondary" onClick={() => setDialog(null)}>{t("Cancel")}</Button><Button type="button" onClick={(event) => { const form = event.currentTarget.form; if (form?.reportValidity()) { setFormError(""); setMeetingStep(2); } }}>{t("Continue")}</Button></> : <><Button type="button" variant="secondary" onClick={() => { setFormError(""); setMeetingStep(1); }}>{t("Back")}</Button><Button type="submit" disabled={busy || meetingMembers.length === 0}>{busy ? t("Scheduling...") : t("Schedule meeting")}</Button></>}</div>
    </form></Dialog>}
    {dialog === "add-members" && addingMeeting && <Dialog title={t("Add members to meeting")} description={t("{title} · {date}. Added members get the meeting SMS and notification.", { title: addingMeeting.title, date: dateLabel(addingMeeting.scheduledAt, t.locale) })} size="wide" className="edir-schedule-meeting-dialog" onClose={() => { if (!busy) { setDialog(null); setAddingMeetingId(null); } }} busy={busy}><form className="ui-form" onSubmit={(event) => { event.preventDefault(); void submit("addMeetingMembers", { meetingId: addingMeeting.meetingId, body: { membershipIds: meetingMembers } }); }}>
      {formError && <p role="alert" className="ui-alert">{formError}</p>}
      {meetingMemberPicker}
      {meetingMembers.length === 0 && pickerMembers.length > 0 && <p className="ui-help">{t("Select at least one member to add.")}</p>}
      <div className="ui-form-actions"><Button type="button" variant="secondary" disabled={busy} onClick={() => { setDialog(null); setAddingMeetingId(null); }}>{t("Cancel")}</Button><Button type="submit" disabled={busy || meetingMembers.length === 0}>{busy ? t("Adding...") : t("Add members")}</Button></div>
    </form></Dialog>}
    {dialog === "view-decisions" && selected && <Dialog title={t("Meeting decisions · {title}", { title: selected.title })} size="wide" onClose={() => setDialog(null)}><section className="edir-governance-detail-decisions">{selectedDecisions.map((decision) => <article key={decision.decisionId}><strong>{decision.decisionType}</strong><DecisionDetails text={decision.decisionText} /><small>Effective {dateLabel(decision.effectiveDate, t.locale)}</small></article>)}</section></Dialog>}
    {dialog === "penalty" && selected && <Dialog title={t("Penalize absent members")} description={t("Absence penalties for {title}.", { title: selected.title })} className="edir-penalty-dialog" onClose={() => !busy && setDialog(null)} busy={busy}><form className="ui-form" onSubmit={async (event) => {
      event.preventDefault();
      if (!workspaceId || !absentMembers.length) return;
      const form = new FormData(event.currentTarget);
      const parsed = EdirValidation.OneOffObligationCreate.safeParse({
        membershipIds: absentMembers.map((member) => member.membershipId),
        type: "PENALTY",
        // Saved as data and matched by the API to pick the absence amount, so it stays in English.
        reason: `Absent from meeting: ${selected.title}`,
        amount: data.amountSettings?.penaltyAmounts.MEETING_ABSENCE ?? "",
        currency: "ETB",
        dueDate: selected.heldAt?.slice(0, 10) ?? addisCalendarDate(),
      });
      if (!parsed.success) { setPenaltyError(validationMessage(parsed.error.issues)); return; }
      setBusy(true); setPenaltyError("");
      const result = await edirAction(tenantId, "createObligation", workspaceId, parsed.data);
      setBusy(false);
      if (!result.ok) { setPenaltyError(result.message); return; }
      setDialog(null); setMessageTone("success"); setMessage(t(absentMembers.length === 1 ? "Penalty assigned to {count} absent member." : "Penalty assigned to {count} absent members.", { count: absentMembers.length })); router.refresh();
    }}>
      {penaltyError && <p role="alert" className="ui-alert">{penaltyError}</p>}
      <DataTable caption={t("Absent members receiving penalties")}><thead><tr><th>{t("Index")}</th><th>{t("Member")}</th></tr></thead><tbody>{pageSlice(absentMembers, currentPenaltyMemberPage).map((member) => <tr key={member.membershipId}><td>{member.memberNumber}</td><td>{member.name}</td></tr>)}</tbody></DataTable>
      {absentMembers.length > 0 && <Pagination currentPage={currentPenaltyMemberPage} totalPages={totalPages(absentMembers.length)} totalItems={absentMembers.length} pageSize={TABLE_PAGE_SIZE} pageSizeOptions={[TABLE_PAGE_SIZE]} onPageChange={setPenaltyMemberPage} onPageSizeChange={() => {}} />}
      <Field id="meeting-penalty-amount" label={t("Penalty amount (ETB) per member")} required><Input name="penaltyAmount" type="number" value={data.amountSettings?.penaltyAmounts.MEETING_ABSENCE ?? ""} readOnly required /></Field>
      <Button type="submit" disabled={busy}>{busy ? t("Assigning penalties...") : t("Assign penalties")}</Button>
    </form></Dialog>}
    {dialog === "decision" && <Dialog title={t("Record meeting decision")} size="wide" className="edir-decision-dialog" onClose={() => setDialog(null)} busy={busy}><form className="ui-form" onSubmit={(event) => {
        const decisionText = String(new FormData(event.currentTarget).get("decisionText") ?? "");
        const words = decisionText.replace(/<[^>]*>/g, " ").replace(/&[a-z]+;|&#\d+;/gi, " ").replace(/\s+/g, " ").trim();
        if (words.length < 3) { event.preventDefault(); setFormError(t("Write the decision details.")); return; }
        if (decisionText.length > 10000) { event.preventDefault(); setFormError(t("The decision details are too long. Shorten them or remove some formatting.")); return; }
        return formSubmit("governanceDecision", (form) => ({ meetingId: form.get("meetingId") || undefined, body: { meetingId: form.get("meetingId") || undefined, decisionType: form.get("decisionType"), decisionText: form.get("decisionText"), effectiveDate: form.get("effectiveDate") || undefined } }))(event);
      }}>
      {formError && <p role="alert" className="ui-alert">{formError}</p>}
      {decisionMeetingId ? <><Field id="decision-meeting" label={t("Meeting")} required><Select value={decisionMeetingId} disabled onChange={() => {}}><option value={decisionMeetingId}>{data.meetings.find((meeting) => meeting.meetingId === decisionMeetingId)?.title ?? t("Selected meeting")}</option></Select></Field><input type="hidden" name="meetingId" value={decisionMeetingId} /></> : <Field id="decision-meeting" label={t("Meeting")} optional><Select name="meetingId" defaultValue=""><option value="">{t("General decision")}</option>{data.meetings.map((meeting) => <option key={meeting.meetingId} value={meeting.meetingId}>{meeting.title}</option>)}</Select></Field>}
      <Field id="decision-type" label={t("Decision type")} required><Input name="decisionType" required minLength={2} maxLength={120} /></Field><Field id="decision-text" label={t("Decision details")} required className="edir-decision-details-field"><DecisionEditor name="decisionText" disabled={busy} /></Field><Field id="decision-effective" label={t("Effective date")} optional><Input name="effectiveDate" type="date" /></Field><Button type="submit" disabled={busy}>{t("Save decision")}</Button></form></Dialog>}
  </main>;
}
