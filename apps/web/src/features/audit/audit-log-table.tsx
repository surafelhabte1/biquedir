"use client"; import { useT } from "../../i18n/client";

import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Button, DataTable, DirectoryToolbar, EmptyState, Pagination } from "../../components/ui";
import { formatEthiopian } from "../../i18n/ethiopian.ts";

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
  BYLAW_DOCUMENT: "Bylaws document",
  EQUB_WORKSPACE: "EQUB workspace",
};

function displayAction(action: string) {
  const rulesActionLabels: Record<string, string> = {
    EDIR_SETTING_CREATED: "EDIR RULES & REGULATIONS CREATED",
    EDIR_SETTING_UPDATED: "EDIR RULES & REGULATIONS UPDATED",
    EDIR_SETTING_DELETED: "EDIR RULES & REGULATIONS DELETED",
    PAYOUT_WINNER_SELECTED: "DRAW — WINNER SELECTED",
  };
  return rulesActionLabels[action] ?? action.replaceAll("_", " ");
}

function readableTarget(event: AuditLogEntry) {
  if (event.resourceName?.trim()) return event.resourceName;
  const details = event.details;
  for (const key of ["memberName", "subjectName", "personName", "articleTitle", "title", "name", "workspaceName", "settingName", "cycleName"]) {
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

function displayBeforeValue(value: unknown) {
  const display = displaySnapshotValue(value);
  return /^(not present|not captured|not set)$/i.test(display.trim()) ? "-" : display;
}

function translateAuditValue(value: string, translate: (text: string) => string) {
  const symbolic: Record<string, string> = {
    ACTIVE: "Active", ALIVE: "Alive", APPROVED: "Approved", BANK_TRANSFER: "Bank transfer", CAPACITY_ADDON: "Capacity add-on",
    CASH: "Cash", CHAIRPERSON: "Chairperson", COLLECTOR: "Collector", DECEASED: "Deceased", DUE: "Due",
    MANUAL_EARLY: "Manual early collection", MEMBER: "Member", MOBILE_TRANSFER: "Mobile transfer", PAID: "Paid",
    PENDING: "Pending", PER_CYCLE: "Per cycle", PER_ROUND: "Per round", REJECTED: "Rejected", SCHEDULED: "Scheduled",
    SECRETARY: "Secretary", SUBMITTED: "Submitted", AUTOMATIC: "Automatic", XLSX_HOUSEHOLD_IMPORT: "XLSX household import",
  };
  return translate(symbolic[value] ?? value);
}

function comparisonValue(key: string, value: unknown) {
  if (key.toLocaleLowerCase() === "body" && value && typeof value === "object" && !Array.isArray(value)) {
    const body = value as Record<string, unknown>;
    if (typeof body.plainText === "string") return body.plainText || "-";
    if (Array.isArray(body.subArticles)) {
      return body.subArticles.map((item) => {
        if (!item || typeof item !== "object") return "";
        const sub = item as Record<string, unknown>;
        const lines = [`${String(sub.number ?? "").trim()}  ${String(sub.text ?? "").trim()}`.trim()];
        if (Array.isArray(sub.points)) {
          for (const point of sub.points) {
            if (!point || typeof point !== "object") continue;
            const entry = point as Record<string, unknown>;
            lines.push(`   ${String(entry.letter ?? "").trim()}) ${String(entry.text ?? "").trim()}`);
          }
        }
        return lines.filter(Boolean).join("\n");
      }).filter(Boolean).join("\n\n") || "-";
    }
  }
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

function auditFieldLabel(value: string) {
  const spaced = value.replaceAll(/([a-z0-9])([A-Z])/g, "$1 $2").replaceAll("_", " ").replaceAll(/\s+/g, " ").trim();
  return spaced ? spaced[0]!.toLocaleUpperCase() + spaced.slice(1) : value;
}

function isRequestMetadataField(value: string) {
  const normalized = value.replaceAll(/[^a-z]/gi, "").toLocaleLowerCase();
  return ["ip", "ipaddress", "remoteaddress", "useragent"].includes(normalized);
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

function displayDetailValue(key: string, value: unknown, locale: "en" | "am" = "en", translate: (text: string) => string = (text) => text) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    const date = new Date(value);
    if (Number.isFinite(date.getTime())) return formatEthiopian(value, locale, "dateTime");
  }
  if (key === "Action") {
    const legacyAction = String(value).toLocaleUpperCase().replaceAll(" ", "_");
    if (["EDIR_SETTING_CREATED", "EDIR_SETTING_UPDATED", "EDIR_SETTING_DELETED"].includes(legacyAction)) return displayAction(legacyAction);
  }
  if (typeof value === "string") {
    return translateAuditValue(value, translate);
  }
  return key === "Action" ? String(value).replaceAll("_", " ").toLocaleLowerCase() : String(value);
}

type Translate = ((text: string, values?: Record<string, string | number>) => string) & { locale: "en" | "am" };

function listValue(value: unknown) {
  if (Array.isArray(value)) return comparisonValue("", value);
  if (value !== null && typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** One flat, readable row per audit event, for Excel/CSV export. */
function exportRow(event: AuditLogEntry, t: Translate) {
  const details = event.details;
  const before = readSnapshot(details.Before ?? details.before);
  const after = readSnapshot(details.After ?? details.after);
  const action = event.action.toLocaleUpperCase();
  const isCreate = /(CREATED|RECORDED|OPENED|SCHEDULED|ASSIGNED|SUBMITTED|REPORTED|ADDED)/.test(action);
  const isDelete = /(DELETED|REMOVED|CANCELLED)/.test(action);
  const label = (field: string) => field.toLocaleLowerCase() === "body" ? t("Article text") : t(auditFieldLabel(field));
  const value = (text: string) => translateAuditValue(text, t);
  let changes: AuditComparison[] = [];
  const amountChanges = event.action === "EDIR_FINANCIAL_AMOUNT_SETTINGS_UPDATED" ? financialAmountChanges(details) : null;
  if (amountChanges) changes = amountChanges.rows;
  else if (before && after) {
    changes = [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((key) => !isRequestMetadataField(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      .map((key) => ({ field: label(key), before: displayBeforeValue(value(comparisonValue(key, before[key]))), after: value(comparisonValue(key, after[key])) }));
  } else if (after) {
    changes = Object.entries(after).filter(([key]) => !isRequestMetadataField(key))
      .map(([key, item]) => ({ field: label(key), before: "-", after: value(comparisonValue(key, item)) }));
  } else if (before) {
    changes = Object.entries(before).filter(([key]) => !isRequestMetadataField(key))
      .map(([key, item]) => ({ field: label(key), before: value(comparisonValue(key, item)), after: isDelete ? t("Deleted") : t("Not recorded") }));
  } else if (details.previousValue !== undefined || details.newValue !== undefined) {
    changes = [{ field: String(details.settingKey ?? details.field ?? t("Changed value")), before: comparisonValue("before", details.previousValue), after: comparisonValue("after", details.newValue) }];
  }
  const hidden = new Set(["Before", "After", "before", "after", "section", "performedByName", "performedByRole", "workspaceId", "Action", "Record type"]);
  const otherDetails = Object.entries(details)
    .filter(([key, item]) => !hidden.has(key) && !isRequestMetadataField(key) && !/(^id$|Id$|_id$)/.test(key) && item !== null && item !== "")
    .map(([key, item]) => `${label(key)}: ${typeof item === "string" ? displayDetailValue(key, item, t.locale, t) : listValue(item)}`);
  return {
    performedAt: formatEthiopian(event.occurredAt, t.locale, "dateTime"),
    performedAtGregorian: new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(event.occurredAt)).replace(",", ""),
    action: t(displayAction(event.action)),
    record: t(readableTarget(event)),
    performedBy: event.performedByName,
    role: t(event.performedByRole),
    changes: changes.map((row) => `${row.field}: ${row.before} → ${row.after}`).join("\n") || (isCreate ? t("Created") : ""),
    details: otherDetails.join("\n"),
  };
}

function exportFileStem(name: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa" }).format(new Date());
  const safe = name.normalize("NFKC").replaceAll(/[\\/:*?"<>|]+/g, " ").replaceAll(/\s+/g, "-").replaceAll(/^-+|-+$/g, "") || "audit-log";
  return `${safe}-${today}`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const escapeHtml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/**
 * PDF export: a print-ready report in a hidden frame, opened in the browser's
 * print dialog (Save as PDF). The browser's own fonts render Amharic correctly.
 */
function printAuditEvents(events: AuditLogEntry[], title: string, fileStem: string, t: Translate) {
  const rows = events.map((event) => exportRow(event, t));
  const cell = (text: string) => escapeHtml(text).replaceAll("\n", "<br>");
  const generated = formatEthiopian(new Date().toISOString(), t.locale, "dateTime");
  const html = `<!DOCTYPE html><html lang="${t.locale}"><head><meta charset="utf-8"><title>${escapeHtml(fileStem)}</title><style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", "Nyala", "Noto Sans Ethiopic", "Abyssinica SIL", Arial, sans-serif; color: #10202e; font-size: 9pt; margin: 0; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f4c5c; padding-bottom: 6px; margin-bottom: 10px; }
    h1 { font-size: 15pt; margin: 0; color: #0f4c5c; }
    header p { margin: 0; color: #4a5a68; text-align: right; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    thead { display: table-header-group; }
    th { background: #e8eef4; text-align: left; font-weight: 600; }
    th, td { border: 1px solid #c9d3dc; padding: 4px 5px; vertical-align: top; overflow-wrap: anywhere; }
    tr { break-inside: avoid; }
    tbody tr:nth-child(even) td { background: #f7f9fb; }
    .when { width: 13%; } .action { width: 15%; } .record { width: 12%; } .who { width: 11%; } .role { width: 8%; } .changes { width: 22%; } .details { width: 19%; }
  </style></head><body>
    <header><h1>${escapeHtml(title)}</h1><p>${escapeHtml(t("{count} events", { count: rows.length }))}<br>${escapeHtml(t("Generated"))}: ${escapeHtml(generated)}</p></header>
    <table><thead><tr>
      <th class="when">${cell(t("Performed at"))}</th><th class="action">${cell(t("Action"))}</th><th class="record">${cell(t("Record"))}</th>
      <th class="who">${cell(t("Performed by"))}</th><th class="role">${cell(t("Role"))}</th><th class="changes">${cell(t("Changes (before → after)"))}</th><th class="details">${cell(t("Details"))}</th>
    </tr></thead><tbody>${rows.map((row) => `<tr><td>${cell(row.performedAt)}<br><small>${cell(row.performedAtGregorian)}</small></td><td>${cell(row.action)}</td><td>${cell(row.record)}</td><td>${cell(row.performedBy)}</td><td>${cell(row.role)}</td><td>${cell(row.changes)}</td><td>${cell(row.details)}</td></tr>`).join("")}</tbody></table>
  </body></html>`;
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const remove = () => window.setTimeout(() => frame.remove(), 1000);
  return new Promise<void>((resolve) => {
    frame.addEventListener("load", () => {
      const view = frame.contentWindow;
      if (!view) { remove(); resolve(); return; }
      view.addEventListener("afterprint", remove);
      // The parent's title names the saved PDF in some browsers.
      const previousTitle = document.title;
      document.title = fileStem;
      view.focus();
      view.print();
      document.title = previousTitle;
      resolve();
    }, { once: true });
    frame.srcdoc = html;
  });
}

async function exportAuditEvents(events: AuditLogEntry[], format: "xlsx" | "pdf", fileName: string, title: string, t: Translate) {
  const columns = [
    { key: "performedAt", header: t("Performed at"), width: 26 },
    { key: "performedAtGregorian", header: t("Performed at (Gregorian)"), width: 20 },
    { key: "action", header: t("Action"), width: 38 },
    { key: "record", header: t("Record"), width: 30 },
    { key: "performedBy", header: t("Performed by"), width: 26 },
    { key: "role", header: t("Role"), width: 20 },
    { key: "changes", header: t("Changes (before → after)"), width: 60 },
    { key: "details", header: t("Details"), width: 60 },
  ] as const;
  const rows = events.map((event) => exportRow(event, t));
  const stem = exportFileStem(fileName);
  if (format === "pdf") return printAuditEvents(events, title, stem, t);
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(t("Audit log"), { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = columns.map((column) => ({ key: column.key, header: column.header, width: column.width }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF4" } };
  for (const row of rows) sheet.addRow(row);
  sheet.eachRow((row, index) => { if (index > 1) row.alignment = { vertical: "top", wrapText: true }; });
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  const output = await workbook.xlsx.writeBuffer();
  downloadBlob(new Blob([output as unknown as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${stem}.xlsx`);
}

/** One "Export" button that opens a small menu: Excel or PDF. */
function ExportMenu({ count, busy, onExport, t }: { count: number; busy: "xlsx" | "pdf" | null; onExport: (format: "xlsx" | "pdf") => void; t: Translate }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    root.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key); };
  }, [open]);
  const moveFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [...(root.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
  };
  const options = [
    { format: "xlsx" as const, label: t("Excel (.xlsx)"), hint: t("Spreadsheet you can sort and filter") },
    { format: "pdf" as const, label: t("PDF"), hint: t("Printable report — choose Save as PDF") },
  ];
  return <div className="audit-log-export" ref={root}>
    <Button ref={trigger} type="button" aria-haspopup="menu" aria-expanded={open} disabled={!!busy || count === 0}
      title={t("Exports the {count} events that match the current search and filter.", { count })} onClick={() => setOpen((value) => !value)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></svg>
      {busy ? t("Exporting...") : t("Export")}
      <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
    </Button>
    {open && <div className="audit-log-export-menu" role="menu" aria-label={t("Export audit log")} onKeyDown={moveFocus}>
      {options.map((option) => <button key={option.format} type="button" role="menuitem" onClick={() => { setOpen(false); onExport(option.format); }}>
        <strong>{option.label}</strong><small>{option.hint}</small>
      </button>)}
    </div>}
  </div>;
}

export function AuditLogTable({ events, error = false, exportFileName = "audit-log", exportTitle = "Audit log" }: { events: AuditLogEntry[]; error?: boolean; exportFileName?: string; exportTitle?: string }) { const t = useT();
  const [exporting, setExporting] = useState<"xlsx" | "pdf" | null>(null);
  const [exportError, setExportError] = useState("");
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [assignedMembersPageByEvent, setAssignedMembersPageByEvent] = useState<Record<string, number>>({});
  const pageSize = 10;
  const actions = useMemo(() => [...new Set(events.map((event) => event.action))].sort((left, right) => left.localeCompare(right)), [events]);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return events.filter((event) => {
      const matchesAction = actionFilter === "ALL" || event.action === actionFilter;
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
    {error ? <EmptyState title={t("Audit history unavailable")}>{t("Refresh the page or contact your administrator if this continues.")}</EmptyState> : events.length === 0 ? <EmptyState title={t("No audit events yet")}>{t("Administrator actions will appear here as they are recorded.")}</EmptyState> : <>
      <div className="platform-management-toolbar"><DirectoryToolbar
        idPrefix="audit-log-directory"
        search={query}
        onSearchChange={(value) => { setQuery(value); setPage(1); setExpandedId(null); }}
        searchPlaceholder="Search actions, administrators, or details"
        filters={[{
          id: "action",
          label: t("Action"),
          value: actionFilter,
          onChange: (value) => { setActionFilter(value); setPage(1); setExpandedId(null); },
          options: actions.map((action) => ({ value: action, label: t(displayAction(action)) })),
          allLabel: t("All actions"),
        }]}
        onClearFilters={() => { setActionFilter("ALL"); setPage(1); setExpandedId(null); }}
        action={<ExportMenu count={filtered.length} busy={exporting} t={t as Translate} onExport={(format) => {
          setExporting(format); setExportError("");
          exportAuditEvents(filtered, format, exportFileName, exportTitle, t as Translate)
            .catch(() => setExportError(t("Could not export the audit log. Try again.")))
            .finally(() => setExporting(null));
        }} />}
      /></div>
      {exportError && <p className="ui-field-error" role="alert">{exportError}</p>}
      {filtered.length === 0 ? <EmptyState title={t("No matching events")}>{t("Try changing the search or action filter.")}</EmptyState> : <>
        <DataTable caption={t("Administrator audit events")}>
          <thead><tr><th>{t("Action")}</th><th>{t("Performed by")}</th><th>{t("Role")}</th><th>{t("Performed at")}</th></tr></thead>
          <tbody>{visible.map((event) => {
            const expanded = expandedId === event.id;
            const before = readSnapshot(event.details.Before ?? event.details.before);
            const after = readSnapshot(event.details.After ?? event.details.after);
            const isFinancialAmountUpdate = event.action === "EDIR_FINANCIAL_AMOUNT_SETTINGS_UPDATED";
            const amountChanges = isFinancialAmountUpdate ? financialAmountChanges(event.details) : null;
            const hiddenSettingFields = event.action === "EDIR_SETTING_UPDATED" ? ["Description", "Rule or setting details"] : [];
            const changedFields = !isFinancialAmountUpdate && before && after
              ? [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => !isRequestMetadataField(key) && !hiddenSettingFields.includes(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]))
              : [];
            const hiddenDetails = isFinancialAmountUpdate ? ["before", "after", "Before", "After", "section"] : ["Before", "After", "before", "after"];
            const detailEntries = Object.entries(event.details).filter(([key, value]) => !isRequestMetadataField(key) && !["performedByName", "performedByRole", "workspaceId", ...hiddenDetails, ...hiddenSettingFields].includes(key) && !/(^id$|Id$|_id$)/.test(key) && value !== null && value !== "");
            const fallbackComparison = (() => {
              if (before && after) return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => !isRequestMetadataField(key)).map((key) => ({
                field: key,
                before: comparisonValue(key, before[key]),
                after: comparisonValue(key, after[key]),
              }));
              const action = event.action.toLocaleUpperCase();
              const isCreate = /(CREATED|RECORDED|OPENED|SCHEDULED|ASSIGNED|SUBMITTED|REPORTED|ADDED)/.test(action);
              const isDelete = /(DELETED|REMOVED|CANCELLED)/.test(action);
              const previousValue = event.details.previousValue ?? event.details.priorStatus;
              const nextValue = event.details.newValue ?? event.details.status;
              if (previousValue !== undefined || nextValue !== undefined) {
                return [{ field: String(event.details.settingKey ?? event.details.field ?? t("Changed value")), before: comparisonValue("before", previousValue), after: comparisonValue("after", nextValue) }];
              }
              if (before && !after) {
                return Object.entries(before).filter(([key]) => !isRequestMetadataField(key)).map(([key, value]) => ({ field: key, before: comparisonValue(key, value), after: isDelete ? t("Deleted") : t("Not recorded") }));
              }
              if (after && !before) {
                return Object.entries(after).filter(([key]) => !isRequestMetadataField(key)).map(([key, value]) => ({ field: key, before: isCreate ? t("Not present") : t("Not captured"), after: comparisonValue(key, value) }));
              }
              const entries = detailEntries.filter(([key]) => !["Action", "Record type", "performedByName", "performedByRole"].includes(key));
              const rows = entries.map(([key, value]) => ({
                field: key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ").trim(),
                before: isCreate ? t("Not present") : isDelete ? comparisonValue(key, value) : t("Not captured"),
                after: isDelete ? t("Deleted") : comparisonValue(key, value),
              }));
              return rows.length ? rows : [{ field: t("Record"), before: isCreate ? t("Not present") : t("Not captured"), after: isDelete ? t("Deleted") : t(readableTarget(event)) }];
            })();
            const comparisonFields = new Set([
              ...changedFields,
              ...fallbackComparison.map((row) => row.field),
            ].map(normalizeComparisonField));
            const displayDetailEntries = detailEntries.filter(([key]) => !comparisonFields.has(normalizeComparisonField(key)));
            const memberListKey = ["assignedMembers", "invitedMembers"].find((key) => Array.isArray(event.details[key]));
            const memberList = memberListKey && Array.isArray(event.details[memberListKey]) ? event.details[memberListKey] : [];
            const memberListTotalPages = Math.max(1, Math.ceil(memberList.length / 10));
            const memberListPage = Math.min(assignedMembersPageByEvent[event.id] ?? 1, memberListTotalPages);
            const visibleMemberList = memberList.slice((memberListPage - 1) * 10, memberListPage * 10);
            return <Fragment key={event.id}>
              <tr className="admin-audit-row" role="button" tabIndex={0} aria-expanded={expanded} aria-label={`${expanded ? t("Hide") : t("Show")} details for ${t(displayAction(event.action))}`} onClick={() => setExpandedId(expanded ? null : event.id)} onKeyDown={(keyEvent) => { if (keyEvent.key === "Enter" || keyEvent.key === " ") { keyEvent.preventDefault(); setExpandedId(expanded ? null : event.id); } }}>
                <td><span className="admin-audit-action"><span aria-hidden="true">{expanded ? "−" : "+"}</span><strong>{t(displayAction(event.action))}</strong></span></td>
                <td>{event.performedByName}</td><td>{t(event.performedByRole)}</td><td>{formatEthiopian(event.occurredAt, t.locale, "dateTime")}</td>
              </tr>
              {expanded && <tr className="admin-audit-detail-row"><td colSpan={4}><div className="admin-audit-detail-panel">
                {event.action === "EDIR_MEMBER_INFORMATION_UPDATED" && (!event.details.Before || !event.details.After) && <p className="admin-audit-snapshot-unavailable">{t("This entry was recorded before before-and-after snapshots were available. Its earlier values cannot be recovered. Restart the API, then make a new edit to capture the comparison.")}</p>}
                {changedFields.length > 0 && before && after && <section className="admin-audit-comparison">
                  <DataTable caption={t("Before and after values")}>
                    <thead><tr><th>{t("Field")}</th><th>{t("Before")}</th><th>{t("After")}</th></tr></thead>
                    <tbody>{changedFields.map((field) => <tr key={field}><th scope="row">{field.toLocaleLowerCase() === "body" ? t("Article text") : t(auditFieldLabel(field))}</th><td className="admin-audit-comparison-text">{displayBeforeValue(translateAuditValue(comparisonValue(field, before[field]), t))}</td><td className="admin-audit-comparison-text">{translateAuditValue(comparisonValue(field, after[field]), t)}</td></tr>)}</tbody>
                  </DataTable>
                </section>}
                {!isFinancialAmountUpdate && changedFields.length === 0 && fallbackComparison.length > 0 && <section className="admin-audit-comparison">
                  <DataTable caption={t("Before and after values")}>
                    <thead><tr><th>{t("Field")}</th><th>{t("Before")}</th><th>{t("After")}</th></tr></thead>
                    <tbody>{fallbackComparison.map((row) => <tr key={row.field}><th scope="row">{row.field.toLocaleLowerCase() === "body" ? t("Article text") : t(auditFieldLabel(row.field))}</th><td className="admin-audit-comparison-text">{displayBeforeValue(translateAuditValue(row.before, t))}</td><td className="admin-audit-comparison-text">{translateAuditValue(row.after, t)}</td></tr>)}</tbody>
                  </DataTable>
                </section>}
                {amountChanges && <section className="admin-audit-comparison">
                  <h4>{amountChanges.title}</h4>
                  {amountChanges.rows.length ? <DataTable caption={t("{section} amount changes", { section: t(amountChanges.title) })}><thead><tr><th>{t("Type")}</th><th>{t("Before")}</th><th>{t("After")}</th></tr></thead><tbody>{amountChanges.rows.map((row) => <tr key={row.field}><th scope="row">{row.field}</th><td>{displayBeforeValue(row.before)}</td><td>{row.after}</td></tr>)}</tbody></DataTable> : <p>{t("No changed amounts were recorded.")}</p>}
                </section>}
                <dl>
                  {displayDetailEntries.map(([key, value]) => <div key={key}><dt>{key === "invitedMembers" ? t("Invited members") : t(auditFieldLabel(key))}</dt><dd>{["assignedMembers", "invitedMembers"].includes(key) && Array.isArray(value) ? <><ul className="admin-audit-member-list">{visibleMemberList.map((item, index) => <li key={(memberListPage - 1) * 10 + index}>{item && typeof item === "object" && "memberName" in item ? `#${String(item.memberNumber)} ${String(item.memberName)}` : String(item)}</li>)}</ul>{memberList.length > 10 && <Pagination currentPage={memberListPage} totalPages={memberListTotalPages} totalItems={memberList.length} pageSize={10} onPageChange={(nextPage) => setAssignedMembersPageByEvent((current) => ({ ...current, [event.id]: nextPage }))} onPageSizeChange={() => undefined} pageSizeOptions={[10]} />}</> : Array.isArray(value) ? <ul className="admin-audit-member-list">{value.map((item, index) => <li key={index}>{item && typeof item === "object" && "memberName" in item ? `#${String(item.memberNumber)} ${String(item.memberName)}` : String(item)}</li>)}</ul> : value !== null && typeof value === "object" ? <pre>{JSON.stringify(value, null, 2)}</pre> : displayDetailValue(key, value, t.locale, t)}</dd></div>)}
                  {displayDetailEntries.length === 0 && !event.resourceId && <div><dt>{t("Details")}</dt><dd>{t("No additional details recorded.")}</dd></div>}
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
