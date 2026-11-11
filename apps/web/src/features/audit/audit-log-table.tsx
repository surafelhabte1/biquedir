"use client";

import { Fragment, useMemo, useState } from "react";
import { DataTable, EmptyState, Field, Input, Pagination, Select } from "../../components/ui";

export type AuditLogEntry = {
  id: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  resourceName?: string | null;
  occurredAt: string;
  performedByName: string;
  performedByRole: string;
  details: Record<string, unknown>;
};

const resourceLabels: Record<string, string> = {
  EDIR_MEMBERSHIP: "EDIR member",
  EDIR_CUSTOM_SETTING: "EDIR rule or setting",
  EDIR_MEETING: "EDIR meeting",
  EDIR_GOVERNANCE_DECISION: "Meeting decision",
  EDIR_COMMITTEE: "Committee",
  EDIR_OFFICE_HOLDER: "Office appointment",
  EDIR_DEATH_EVENT: "Member event",
  EDIR_BENEFIT_CASE: "Member support case",
  EDIR_EVENT_ASSISTANCE: "Member activity assignment",
  EDIR_CONTRIBUTION_SCHEDULE: "Contribution schedule",
  FINANCE_PAYMENT: "Payment",
  EDIR_PAYMENT_REQUEST: "Payment request",
  EDIR_OBLIGATION: "EDIR obligation",
  EDIR_OBLIGATION_BATCH: "EDIR obligation assignment",
  EQUB_CYCLE: "EQUB cycle",
  EQUB_PARTICIPATION: "EQUB member participation",
  EQUB_PAYOUT: "EQUB payout",
  EQUB_EXPENSE: "EQUB expense",
  EQUB_SAVING: "EQUB saving",
  EQUB_TEMPLATE: "EQUB template",
  EDIR_WORKSPACE: "EDIR workspace",
  EQUB_WORKSPACE: "EQUB workspace",
};

function displayAction(action: string) {
  const rulesActionLabels: Record<string, string> = {
    EDIR_SETTING_CREATED: "EDIR RULES & REGULATIONS CREATED",
    EDIR_SETTING_UPDATED: "EDIR RULES & REGULATIONS UPDATED",
    EDIR_SETTING_DELETED: "EDIR RULES & REGULATIONS DELETED",
  };
  return rulesActionLabels[action] ?? action.replaceAll("_", " ");
}

function readableTarget(event: AuditLogEntry) {
  if (event.resourceName?.trim()) return event.resourceName;
  const details = event.details;
  for (const key of ["memberName", "subjectName", "personName", "title", "name", "workspaceName", "settingName", "cycleName"]) {
    const value = details[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return event.resourceType ? resourceLabels[event.resourceType] ?? event.resourceType.replaceAll("_", " ").toLocaleLowerCase() : "Workspace record";
}

function readSnapshot(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function displaySnapshotValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "Not set";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function displayDetailValue(key: string, value: unknown) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    const date = new Date(value);
    if (Number.isFinite(date.getTime())) {
      return new Intl.DateTimeFormat("en-ET", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Addis_Ababa",
      }).format(date);
    }
  }
  if (key === "Action") {
    const legacyAction = String(value).toLocaleUpperCase().replaceAll(" ", "_");
    if (["EDIR_SETTING_CREATED", "EDIR_SETTING_UPDATED", "EDIR_SETTING_DELETED"].includes(legacyAction)) return displayAction(legacyAction);
  }
  return key === "Action" ? String(value).replaceAll("_", " ").toLocaleLowerCase() : String(value);
}

export function AuditLogTable({ events, error = false }: { events: AuditLogEntry[]; error?: boolean }) {
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [assignedMembersPageByEvent, setAssignedMembersPageByEvent] = useState<Record<string, number>>({});
  const pageSize = 10;
  const actions = useMemo(() => [...new Set(events.map((event) => event.action))].sort((left, right) => left.localeCompare(right)), [events]);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return events.filter((event) => {
      const matchesAction = !actionFilter || event.action === actionFilter;
      const matchesSearch = !term || [displayAction(event.action), readableTarget(event), event.performedByName, event.performedByRole, JSON.stringify(event.details)]
        .join(" ")
        .toLocaleLowerCase()
        .includes(term);
      return matchesAction && matchesSearch;
    });
  }, [events, query, actionFilter]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  return <section className="ui-card" data-slot="card">
    {error ? <EmptyState title="Audit history unavailable">Refresh the page or contact your administrator if this continues.</EmptyState> : events.length === 0 ? <EmptyState title="No audit events yet">Administrator actions will appear here as they are recorded.</EmptyState> : <>
      <div className="admin-audit-filters"><div className="admin-audit-search"><Input aria-label="Search audit log" type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); setExpandedId(null); }} placeholder="Search actions, administrators, or details" /></div><Field id="audit-action-filter" label="Filter by action"><Select value={actionFilter} onChange={(event) => { setActionFilter(event.target.value); setPage(1); setExpandedId(null); }}><option value="">All actions</option>{actions.map((action) => <option key={action} value={action}>{displayAction(action)}</option>)}</Select></Field></div>
      {filtered.length === 0 ? <EmptyState title="No matching events">Try changing the search or action filter.</EmptyState> : <>
        <DataTable caption="Administrator audit events">
          <thead><tr><th>Action</th><th>Performed by</th><th>Role</th><th>Performed at</th></tr></thead>
          <tbody>{visible.map((event) => {
            const expanded = expandedId === event.id;
            const before = readSnapshot(event.details.Before);
            const after = readSnapshot(event.details.After);
            const hiddenSettingFields = event.action === "EDIR_SETTING_UPDATED" ? ["Description", "Rule or setting details"] : [];
            const changedFields = before && after
              ? [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => !hiddenSettingFields.includes(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]))
              : [];
            const detailEntries = Object.entries(event.details).filter(([key, value]) => !["performedByName", "performedByRole", "workspaceId", "Before", "After", ...hiddenSettingFields].includes(key) && !/(^id$|Id$|_id$)/.test(key) && value !== null && value !== "");
            const memberListKey = ["assignedMembers", "invitedMembers"].find((key) => Array.isArray(event.details[key]));
            const memberList = memberListKey && Array.isArray(event.details[memberListKey]) ? event.details[memberListKey] : [];
            const memberListTotalPages = Math.max(1, Math.ceil(memberList.length / 10));
            const memberListPage = Math.min(assignedMembersPageByEvent[event.id] ?? 1, memberListTotalPages);
            const visibleMemberList = memberList.slice((memberListPage - 1) * 10, memberListPage * 10);
            return <Fragment key={event.id}>
              <tr className="admin-audit-row" role="button" tabIndex={0} aria-expanded={expanded} aria-label={`${expanded ? "Hide" : "Show"} details for ${displayAction(event.action)}`} onClick={() => setExpandedId(expanded ? null : event.id)} onKeyDown={(keyEvent) => { if (keyEvent.key === "Enter" || keyEvent.key === " ") { keyEvent.preventDefault(); setExpandedId(expanded ? null : event.id); } }}>
                <td><span className="admin-audit-action"><span aria-hidden="true">{expanded ? "−" : "+"}</span><strong>{displayAction(event.action)}</strong></span></td>
                <td>{event.performedByName}</td><td>{event.performedByRole}</td><td>{new Intl.DateTimeFormat("en-ET", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" }).format(new Date(event.occurredAt))}</td>
              </tr>
              {expanded && <tr className="admin-audit-detail-row"><td colSpan={4}><div className="admin-audit-detail-panel">
                {event.action === "EDIR_MEMBER_INFORMATION_UPDATED" && (!event.details.Before || !event.details.After) && <p className="admin-audit-snapshot-unavailable">This entry was recorded before before-and-after snapshots were available. Its earlier values cannot be recovered. Restart the API, then make a new edit to capture the comparison.</p>}
                {changedFields.length > 0 && before && after && <section className="admin-audit-comparison">
                  <DataTable caption="Before and after values">
                    <thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead>
                    <tbody>{changedFields.map((field) => <tr key={field}><th scope="row">{field}</th><td>{displaySnapshotValue(before[field])}</td><td>{displaySnapshotValue(after[field])}</td></tr>)}</tbody>
                  </DataTable>
                </section>}
                <dl>
                  {detailEntries.map(([key, value]) => <div key={key}><dt>{key === "invitedMembers" ? "Invited members" : key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ").trim()}</dt><dd>{["assignedMembers", "invitedMembers"].includes(key) && Array.isArray(value) ? <><ul className="admin-audit-member-list">{visibleMemberList.map((item, index) => <li key={(memberListPage - 1) * 10 + index}>{item && typeof item === "object" && "memberName" in item ? `#${String(item.memberNumber)} ${String(item.memberName)}` : String(item)}</li>)}</ul>{memberList.length > 10 && <Pagination currentPage={memberListPage} totalPages={memberListTotalPages} totalItems={memberList.length} pageSize={10} onPageChange={(nextPage) => setAssignedMembersPageByEvent((current) => ({ ...current, [event.id]: nextPage }))} onPageSizeChange={() => undefined} pageSizeOptions={[10]} />}</> : Array.isArray(value) ? <ul className="admin-audit-member-list">{value.map((item, index) => <li key={index}>{item && typeof item === "object" && "memberName" in item ? `#${String(item.memberNumber)} ${String(item.memberName)}` : String(item)}</li>)}</ul> : value !== null && typeof value === "object" ? <pre>{JSON.stringify(value, null, 2)}</pre> : displayDetailValue(key, value)}</dd></div>)}
                  {detailEntries.length === 0 && !event.resourceId && <div><dt>Details</dt><dd>No additional details recorded.</dd></div>}
                </dl>
              </div></td></tr>}
            </Fragment>;
          })}</tbody>
        </DataTable>
        <Pagination currentPage={page} totalPages={pages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={() => setPage(1)} pageSizeOptions={[pageSize]} />
      </>}
    </>}
  </section>;
}
