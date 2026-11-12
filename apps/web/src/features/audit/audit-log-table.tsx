"use client";

import { useMemo, useState } from "react";
import {
  DataTable,
  Dialog,
  DirectoryToolbar,
  EmptyState,
  Pagination,
  type DirectorySelectFilter,
} from "../../components/ui";

export type AuditLogEntry = {
  id: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  resourceName?: string | null;
  occurredAt: string;
  performedByName: string;
  performedByRole: string;
  performedByEmail?: string | null;
  scope?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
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
  const details = event.details ?? {};
  for (const key of ["memberName", "subjectName", "personName", "title", "name", "workspaceName", "settingName", "cycleName", "resourceName", "target"]) {
    const value = details[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return event.resourceType
    ? resourceLabels[event.resourceType] ?? event.resourceType.replaceAll("_", " ").toLowerCase()
    : "Workspace record";
}

function readSnapshot(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function displaySnapshotValue(value: unknown): string {
  if (value === null || value === undefined || value === "" || value === "—") return "—";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function formatAuditDateTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return String(dateInput);

  const pad = (n: number) => String(n).padStart(2, "0");
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());

  return `${day}/${month}/${year}, ${hours}:${minutes}:${seconds}`;
}

function parseScope(scope: string | null | undefined) {
  if (!scope || !scope.trim()) return { primary: "—", secondary: null };
  const parts = scope.split("·").map((p) => p.trim());
  const primary = parts[0] || scope;
  const secondary = parts.length > 1 ? scope : null;
  return { primary, secondary };
}

interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

function extractFieldChanges(event: AuditLogEntry): FieldChange[] {
  const details = event.details || {};
  const before = readSnapshot(details.Before ?? details.before ?? details.previous);
  const after = readSnapshot(details.After ?? details.after ?? details.current);

  const hiddenSettingFields = event.action === "EDIR_SETTING_UPDATED" ? ["Description", "Rule or setting details"] : [];

  if (before && after) {
    const allKeys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    return allKeys
      .filter((key) => !hiddenSettingFields.includes(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      .map((key) => ({
        field: key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ").trim(),
        before: before[key],
        after: after[key],
      }));
  }

  if (Array.isArray(details.changes)) {
    return (details.changes as Array<Record<string, unknown>>).map((item) => ({
      field: String(item.field ?? item.name ?? item.key ?? "Field"),
      before: item.before ?? item.from ?? item.oldValue ?? "—",
      after: item.after ?? item.to ?? item.newValue ?? "—",
    }));
  }

  if (after && !before) {
    return Object.keys(after)
      .filter((key) => !hiddenSettingFields.includes(key))
      .map((key) => ({
        field: key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ").trim(),
        before: "—",
        after: after[key],
      }));
  }

  if (before && !after) {
    return Object.keys(before)
      .filter((key) => !hiddenSettingFields.includes(key))
      .map((key) => ({
        field: key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ").trim(),
        before: before[key],
        after: "—",
      }));
  }

  return [];
}

export function AuditLogTable({ events, error = false }: { events: AuditLogEntry[]; error?: boolean }) {
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedEvent, setSelectedEvent] = useState<AuditLogEntry | null>(null);

  const actions = useMemo(
    () => [...new Set(events.map((event) => event.action))].sort((left, right) => left.localeCompare(right)),
    [events],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return events.filter((event) => {
      const matchesAction = !actionFilter || event.action === actionFilter;
      const matchesSearch =
        !term ||
        [
          displayAction(event.action),
          readableTarget(event),
          event.resourceType,
          event.resourceId,
          event.performedByName,
          event.performedByRole,
          event.performedByEmail,
          event.scope,
          event.ipAddress,
          JSON.stringify(event.details),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(term);
      return matchesAction && matchesSearch;
    });
  }, [events, query, actionFilter]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  const filters: DirectorySelectFilter[] = useMemo(
    () => [
      {
        id: "action",
        label: "Action",
        value: actionFilter || "ALL",
        onChange: (val) => {
          setActionFilter(val === "ALL" ? "" : val);
          setPage(1);
        },
        options: actions.map((act) => ({
          value: act,
          label: displayAction(act),
        })),
        allValue: "ALL",
        allLabel: "All actions",
      },
    ],
    [actions, actionFilter],
  );

  const selectedScope = selectedEvent ? parseScope(selectedEvent.scope) : null;
  const selectedChanges = selectedEvent ? extractFieldChanges(selectedEvent) : [];
  return (
    <section className="ui-card" data-slot="card">
      {error ? (
        <EmptyState title="Audit history unavailable">
          Refresh the page or contact your administrator if this continues.
        </EmptyState>
      ) : events.length === 0 ? (
        <EmptyState title="No audit events yet">
          Administrator actions will appear here as they are recorded.
        </EmptyState>
      ) : (
        <>
          <DirectoryToolbar
            search={query}
            onSearchChange={(val) => {
              setQuery(val);
              setPage(1);
            }}
            searchPlaceholder="Search actions, entities, administrators, IP or details"
            filters={filters}
            onClearFilters={() => {
              setActionFilter("");
              setQuery("");
              setPage(1);
            }}
            idPrefix="audit-log"
          />

          {filtered.length === 0 ? (
            <EmptyState title="No matching events">
              Try changing the search or action filter.
            </EmptyState>
          ) : (
            <>
              <DataTable caption="Audit events">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Performed by</th>
                    <th>IP address</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((event) => {
                    const entityName = readableTarget(event);
                    const entityTypeLabel = event.resourceType
                      ? resourceLabels[event.resourceType] ?? event.resourceType.replaceAll("_", " ").toLowerCase()
                      : null;
                    return (
                      <tr
                        key={event.id}
                        className="audit-table-row"
                        tabIndex={0}
                        role="button"
                        aria-label={`View audit details for ${displayAction(event.action)}`}
                        onClick={() => setSelectedEvent(event)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedEvent(event);
                          }
                        }}
                      >
                        <td>
                          <span className="audit-table-action">
                            <strong>{displayAction(event.action)}</strong>
                          </span>
                        </td>
                        <td>
                          <div>
                            <strong>{entityName}</strong>
                            {entityTypeLabel && entityTypeLabel.toLowerCase() !== entityName.toLowerCase() && (
                              <span className="ui-muted" style={{ display: "block", fontSize: "12px" }}>
                                {entityTypeLabel}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div>
                            <strong>{event.performedByName}</strong>
                            {(event.performedByEmail || event.performedByRole) && (
                              <span className="ui-muted" style={{ display: "block", fontSize: "12px" }}>
                                {event.performedByEmail ?? event.performedByRole}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span style={{ fontFamily: "var(--ui-font-mono, monospace)", fontSize: "13px" }}>
                            {event.ipAddress || "—"}
                          </span>
                        </td>
                        <td>
                          <span style={{ whiteSpace: "nowrap" }}>
                            {formatAuditDateTime(event.occurredAt)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>

              <Pagination
                currentPage={page}
                totalPages={pages}
                totalItems={filtered.length}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(newSize) => {
                  setPageSize(newSize);
                  setPage(1);
                }}
                pageSizeOptions={[10, 20, 50, 100]}
              />
            </>
          )}

          {selectedEvent && (
            <Dialog
              title="Audit log details"
              description={`${displayAction(selectedEvent.action).toUpperCase()} · ${formatAuditDateTime(selectedEvent.occurredAt)}`}
              placement="right"
              size="wide"
              className="audit-detail-dialog"
              onClose={() => setSelectedEvent(null)}
            >
              <div className="audit-detail-body">
                <section className="audit-detail-section">
                  <h3 className="audit-section-title">Activity</h3>
                  <div className="audit-activity-grid">
                    <div className="audit-info-card">
                      <span className="audit-info-label">Entity</span>
                      <span className="audit-info-primary">
                        {readableTarget(selectedEvent)}
                      </span>
                      {selectedEvent.resourceId ? (
                        <span className="audit-info-secondary">
                          {selectedEvent.resourceId}
                        </span>
                      ) : (
                        <span className="audit-info-secondary">—</span>
                      )}
                    </div>

                    <div className="audit-info-card">
                      <span className="audit-info-label">Performed by</span>
                      <span className="audit-info-primary">
                        {selectedEvent.performedByName || "Administrator"}
                      </span>
                      <span className="audit-info-secondary" style={{ fontFamily: "inherit" }}>
                        {selectedEvent.performedByEmail || selectedEvent.performedByRole || "—"}
                      </span>
                    </div>

                    <div className="audit-info-card">
                      <span className="audit-info-label">Scope</span>
                      <span className="audit-info-primary">
                        {selectedScope?.primary}
                      </span>
                      {selectedScope?.secondary && selectedScope.secondary !== selectedScope.primary && (
                        <span className="audit-info-secondary" style={{ fontFamily: "inherit" }}>
                          {selectedScope.secondary}
                        </span>
                      )}
                    </div>

                    <div className="audit-info-card">
                      <span className="audit-info-label">Request metadata</span>
                      <span className="audit-info-primary" style={{ fontFamily: "var(--ui-font-mono, monospace)" }}>
                        IP: {selectedEvent.ipAddress || "—"}
                      </span>
                      <span className="audit-info-secondary">
                        {selectedEvent.userAgent || "—"}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="audit-detail-section">
                  <div className="audit-section-header">
                    <h3 className="audit-section-title">Field changes</h3>
                    <span className="audit-count-badge">
                      {selectedChanges.length} {selectedChanges.length === 1 ? "field changed" : "fields changed"}
                    </span>
                  </div>

                  {selectedChanges.length === 0 ? (
                    <div className="audit-empty-changes">
                      <p className="ui-muted" style={{ margin: 0 }}>No field changes recorded</p>
                    </div>
                  ) : (
                    <div className="audit-changes-list">
                      {selectedChanges.map((change) => (
                        <div key={change.field} className="audit-field-change-card">
                          <div className="audit-field-change-label">{change.field}</div>
                          <div className="audit-before-after-grid">
                            <div className="audit-diff-box audit-diff-box--before">
                              <span className="audit-diff-title">Before</span>
                              <span className="audit-diff-val">
                                {displaySnapshotValue(change.before)}
                              </span>
                            </div>
                            <div className="audit-diff-box audit-diff-box--after">
                              <span className="audit-diff-title">After</span>
                              <span className="audit-diff-val">
                                {displaySnapshotValue(change.after)}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

              </div>
            </Dialog>
          )}
        </>
      )}
    </section>
  );
}
