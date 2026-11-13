"use client";

import { Fragment, useMemo, useState } from "react";
import { DataTable, DirectoryToolbar, EmptyState, Pagination } from "../../components/ui";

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

function withoutIpAddress(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutIpAddress);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !["ipaddress", "ip", "remoteaddress"].includes(key.replaceAll(/[^a-z]/gi, "").toLocaleLowerCase()))
      .map(([key, nested]) => [key, withoutIpAddress(nested)]),
  );
}

function displaySnapshotValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function comparisonValue(key: string, value: unknown) {
  if (Array.isArray(value)) {
    return value.map((item) => item && typeof item === "object" && "memberName" in item
      ? `#${String(item.memberNumber)} ${String(item.memberName)}`
      : displaySnapshotValue(item)).join(", ") || "None";
  }
  return displaySnapshotValue(value);
}

function normalizeComparisonField(value: string) {
  return value.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ").replaceAll(/\s+/g, " ").trim().toLocaleLowerCase();
}

type AuditComparison = { field: string; before: string; after: string };
function financialAmountChanges(details: Record<string, unknown>) {
  const sectionConfig = {
    obligations: { title: "Obligations", amountsKey: "obligationAmounts", customKey: "customObligationAmounts" },
    penalties: { title: "Penalties", amountsKey: "penaltyAmounts", customKey: "customPenaltyAmounts" },
    support: { title: "Member support", amountsKey: "supportAmounts", customKey: "customSupportAmounts" },
  } as const;
  const section = typeof details.section === "string" && details.section in sectionConfig
    ? sectionConfig[details.section as keyof typeof sectionConfig]
    : null;
  if (!section) return null;
  const beforeSnapshot = readSnapshot(details.before ?? details.Before);
  const afterSnapshot = readSnapshot(details.after ?? details.After);
  if (!beforeSnapshot || !afterSnapshot) return { title: section.title, rows: [] as AuditComparison[] };
  const beforeAmounts = readSnapshot(beforeSnapshot[section.amountsKey]) ?? {};
  const afterAmounts = readSnapshot(afterSnapshot[section.amountsKey]) ?? {};
  const rows: AuditComparison[] = [];
  for (const key of new Set([...Object.keys(beforeAmounts), ...Object.keys(afterAmounts)])) {
    if (JSON.stringify(beforeAmounts[key]) === JSON.stringify(afterAmounts[key])) continue;
    const field = key.replaceAll("_", " ").toLocaleLowerCase().replace(/^\w/, (char) => char.toLocaleUpperCase());
    const format = (value: unknown) => value === undefined || value === null || value === "" ? "Not set" : `ETB ${String(value)}`;
    rows.push({ field, before: format(beforeAmounts[key]), after: format(afterAmounts[key]) });
  }
  const beforeCustom = Array.isArray(beforeSnapshot[section.customKey]) ? beforeSnapshot[section.customKey] as Record<string, unknown>[] : [];
  const afterCustom = Array.isArray(afterSnapshot[section.customKey]) ? afterSnapshot[section.customKey] as Record<string, unknown>[] : [];
  const beforeById = new Map(beforeCustom.map((item) => [String(item.id), item]));
  const afterById = new Map(afterCustom.map((item) => [String(item.id), item]));
  for (const id of new Set([...beforeById.keys(), ...afterById.keys()])) {
    const oldItem = beforeById.get(id);
    const newItem = afterById.get(id);
    if (JSON.stringify(oldItem) === JSON.stringify(newItem)) continue;
    const name = String(newItem?.name ?? oldItem?.name ?? "Custom type");
    const describe = (item: Record<string, unknown> | undefined) => item
      ? `${String(item.name ?? name)}  -  ETB ${String(item.amount ?? "Not set")}`
      : "Not set";
    rows.push({ field: name, before: describe(oldItem), after: describe(newItem) });
  }
  return { title: section.title, rows };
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
  const safeEvents = useMemo(
    () => events.map((event) => ({ ...event, details: withoutIpAddress(event.details) as Record<string, unknown> })),
    [events],
  );
  const actions = useMemo(() => [...new Set(safeEvents.map((event) => event.action))].sort((left, right) => left.localeCompare(right)), [safeEvents]);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return safeEvents.filter((event) => {
      const matchesAction = !actionFilter || event.action === actionFilter;
      const matchesSearch = !term || [displayAction(event.action), readableTarget(event), event.performedByName, event.performedByRole, JSON.stringify(event.details)]
        .join(" ")
        .toLocaleLowerCase()
        .includes(term);
      return matchesAction && matchesSearch;
    });
  }, [safeEvents, query, actionFilter]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  return <section className="ui-card" data-slot="card">
    {error ? <EmptyState title="Audit history unavailable">Refresh the page or contact your administrator if this continues.</EmptyState> : events.length === 0 ? <EmptyState title="No audit events yet">Administrator actions will appear here as they are recorded.</EmptyState> : <>
      <div className="edir-members-directory-toolbar"><DirectoryToolbar
        search={query}
        onSearchChange={(value) => { setQuery(value); setPage(1); setExpandedId(null); }}
        searchPlaceholder="Search actions, administrators, or details"
        filters={[{
          id: "audit-action",
          label: "Action",
          value: actionFilter,
          allValue: "",
          allLabel: "All actions",
          onChange: (value) => { setActionFilter(value); setPage(1); setExpandedId(null); },
          options: actions.map((action) => ({ value: action, label: displayAction(action) })),
        }]}
        onClearFilters={() => { setActionFilter(""); setPage(1); setExpandedId(null); }}
        idPrefix="audit-log-directory"
      /></div>
      {filtered.length === 0 ? <EmptyState title="No matching events">Try changing the search or action filter.</EmptyState> : <>
        <DataTable caption="Administrator audit events">
          <thead><tr><th>Action</th><th>Performed by</th><th>Role</th><th>Performed at</th></tr></thead>
          <tbody>{visible.map((event) => {
            const expanded = expandedId === event.id;
            const before = readSnapshot(event.details.Before ?? event.details.before);
            const after = readSnapshot(event.details.After ?? event.details.after);
            if (event.action === "EDIR_MEETING_SCHEDULED") {
              for (const snapshot of [before, after]) {
                if (!snapshot) continue;
                for (const key of Object.keys(snapshot)) {
                  if (key.toLocaleLowerCase() === "invitedmembers") delete snapshot[key];
                }
              }
            }
            const isFinancialAmountUpdate = event.action === "EDIR_FINANCIAL_AMOUNT_SETTINGS_UPDATED";
            const amountChanges = isFinancialAmountUpdate ? financialAmountChanges(event.details) : null;
            const hiddenSettingFields = event.action === "EDIR_SETTING_UPDATED" ? ["Description", "Rule or setting details"] : [];
            const changedFields = !isFinancialAmountUpdate && before && after
              ? [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => !hiddenSettingFields.includes(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]))
              : [];
            const hiddenDetails = isFinancialAmountUpdate ? ["before", "after", "Before", "After", "section"] : ["Before", "After", "before", "after"];
            const detailEntries = Object.entries(event.details).filter(([key, value]) => !["performedByName", "performedByRole", "workspaceId", ...hiddenDetails, ...hiddenSettingFields].includes(key) && !/(^id$|Id$|_id$)/.test(key) && value !== null && value !== "");
            const fallbackComparison = (() => {
              if (before && after) return [...new Set([...Object.keys(before), ...Object.keys(after)])].map((key) => ({
                field: key,
                before: comparisonValue(key, before[key]),
                after: comparisonValue(key, after[key]),
              }));
              const action = event.action.toLocaleUpperCase();
              const isCreate = /(CREATED|RECORDED|OPENED|SCHEDULED|ASSIGNED|SUBMITTED|REPORTED)/.test(action);
              const isDelete = /(DELETED|REMOVED|CANCELLED)/.test(action);
              const previousValue = event.details.previousValue ?? event.details.priorStatus;
              const nextValue = event.details.newValue ?? event.details.status;
              if (previousValue !== undefined || nextValue !== undefined) {
                return [{ field: String(event.details.settingKey ?? event.details.field ?? "Changed value"), before: comparisonValue("before", previousValue), after: comparisonValue("after", nextValue) }];
              }
              if (before && !after) {
                return Object.entries(before).map(([key, value]) => ({ field: key, before: comparisonValue(key, value), after: isDelete ? "Deleted" : "Not recorded" }));
              }
              if (after && !before) {
                return Object.entries(after).map(([key, value]) => ({ field: key, before: "-", after: comparisonValue(key, value) }));
              }
              const entries = detailEntries.filter(([key]) => !["Action", "Record type", "performedByName", "performedByRole"].includes(key));
              const rows = entries.map(([key, value]) => ({
                field: key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ").trim(),
                before: isCreate || !isDelete ? "-" : comparisonValue(key, value),
                after: isDelete ? "Deleted" : comparisonValue(key, value),
              }));
              return rows.length ? rows : [{ field: "Record", before: "-", after: isDelete ? "Deleted" : readableTarget(event) }];
            })();
            const comparisonFields = new Set([
              ...changedFields,
              ...fallbackComparison.map((row) => row.field),
            ].map(normalizeComparisonField));
            const displayDetailEntries = detailEntries.filter(([key]) =>
              !comparisonFields.has(normalizeComparisonField(key)) &&
              !(event.action === "EDIR_MEETING_SCHEDULED" && key === "invitedMembers")
            );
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
                {!isFinancialAmountUpdate && changedFields.length === 0 && fallbackComparison.length > 0 && <section className="admin-audit-comparison">
                  <DataTable caption="Before and after values">
                    <thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead>
                    <tbody>{fallbackComparison.map((row) => <tr key={row.field}><th scope="row">{row.field}</th><td>{row.before}</td><td>{row.after}</td></tr>)}</tbody>
                  </DataTable>
                </section>}
                {amountChanges && <section className="admin-audit-comparison">
                  <h4>{amountChanges.title}</h4>
                  {amountChanges.rows.length ? <DataTable caption={`${amountChanges.title} amount changes`}><thead><tr><th>Type</th><th>Before</th><th>After</th></tr></thead><tbody>{amountChanges.rows.map((row) => <tr key={row.field}><th scope="row">{row.field}</th><td>{row.before}</td><td>{row.after}</td></tr>)}</tbody></DataTable> : <p>No changed amounts were recorded.</p>}
                </section>}
                <dl>
                  {displayDetailEntries.map(([key, value]) => <div key={key}><dt>{key === "invitedMembers" ? "Invited members" : key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ").trim()}</dt><dd>{["assignedMembers", "invitedMembers"].includes(key) && Array.isArray(value) ? <><ul className="admin-audit-member-list">{visibleMemberList.map((item, index) => <li key={(memberListPage - 1) * 10 + index}>{item && typeof item === "object" && "memberName" in item ? `#${String(item.memberNumber)} ${String(item.memberName)}` : String(item)}</li>)}</ul>{memberList.length > 10 && <Pagination currentPage={memberListPage} totalPages={memberListTotalPages} totalItems={memberList.length} pageSize={10} onPageChange={(nextPage) => setAssignedMembersPageByEvent((current) => ({ ...current, [event.id]: nextPage }))} onPageSizeChange={() => undefined} pageSizeOptions={[10]} />}</> : Array.isArray(value) ? <ul className="admin-audit-member-list">{value.map((item, index) => <li key={index}>{item && typeof item === "object" && "memberName" in item ? `#${String(item.memberNumber)} ${String(item.memberName)}` : String(item)}</li>)}</ul> : value !== null && typeof value === "object" ? <pre>{JSON.stringify(value, null, 2)}</pre> : displayDetailValue(key, value)}</dd></div>)}
                  {displayDetailEntries.length === 0 && !event.resourceId && <div><dt>Details</dt><dd>No additional details recorded.</dd></div>}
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
