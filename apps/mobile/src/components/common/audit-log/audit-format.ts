// Presentation helpers ported from apps/web/src/features/audit/audit-log-table.tsx.
import type {
  AuditComparison,
  AuditDetailEntry,
  AuditEventDetail,
  AuditLogEntry,
} from "./types";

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

const actionLabels: Record<string, string> = {
  EDIR_SETTING_CREATED: "EDIR RULES & REGULATIONS CREATED",
  EDIR_SETTING_UPDATED: "EDIR RULES & REGULATIONS UPDATED",
  EDIR_SETTING_DELETED: "EDIR RULES & REGULATIONS DELETED",
  PAYOUT_WINNER_SELECTED: "DRAW — WINNER SELECTED",
};

export function displayAction(action: string) {
  return actionLabels[action] ?? action.replaceAll("_", " ");
}

export function readableTarget(event: AuditLogEntry) {
  if (event.resourceName?.trim()) return event.resourceName;
  for (const key of [
    "memberName",
    "subjectName",
    "personName",
    "articleTitle",
    "title",
    "name",
    "workspaceName",
    "settingName",
    "cycleName",
  ]) {
    const value = event.details[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return event.resourceType
    ? (resourceLabels[event.resourceType] ??
        event.resourceType.replaceAll("_", " ").toLocaleLowerCase())
    : "Workspace record";
}

export function formatAuditDateTime(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en-ET", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Addis_Ababa",
      }).format(date)
    : value;
}

export function auditSearchText(event: AuditLogEntry) {
  return [
    displayAction(event.action),
    readableTarget(event),
    event.performedByName,
    event.performedByRole,
    JSON.stringify(event.details),
  ].join(" ");
}

function readSnapshot(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function displaySnapshotValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "Not set";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function displayBeforeValue(value: string) {
  return /^(not present|not captured|not set)$/i.test(value.trim()) ? "-" : value;
}

const memberLine = (item: unknown) =>
  item && typeof item === "object" && "memberName" in item
    ? `#${String((item as Record<string, unknown>).memberNumber)} ${String((item as Record<string, unknown>).memberName)}`
    : displaySnapshotValue(item);

function comparisonValue(key: string, value: unknown): string {
  if (key.toLocaleLowerCase() === "body" && readSnapshot(value)) {
    const body = value as Record<string, unknown>;
    if (typeof body.plainText === "string") return body.plainText || "-";
    if (Array.isArray(body.subArticles)) {
      return (
        body.subArticles
          .map((item) => {
            const sub = readSnapshot(item);
            if (!sub) return "";
            const lines = [`${String(sub.number ?? "").trim()}  ${String(sub.text ?? "").trim()}`.trim()];
            if (Array.isArray(sub.points)) {
              for (const point of sub.points) {
                const entry = readSnapshot(point);
                if (entry) lines.push(`   ${String(entry.letter ?? "").trim()}) ${String(entry.text ?? "").trim()}`);
              }
            }
            return lines.filter(Boolean).join("\n");
          })
          .filter(Boolean)
          .join("\n\n") || "-"
      );
    }
  }
  if (Array.isArray(value)) return value.map(memberLine).join(", ") || "None";
  return displaySnapshotValue(value);
}

const humanize = (key: string) =>
  key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ").replaceAll(/\s+/g, " ").trim();

const normalizeField = (value: string) => humanize(value).toLocaleLowerCase();

function isRequestMetadataField(value: string) {
  const normalized = value.replaceAll(/[^a-z]/gi, "").toLocaleLowerCase();
  return ["ip", "ipaddress", "remoteaddress", "useragent"].includes(normalized);
}

export const comparisonFieldLabel = (field: string) =>
  field.toLocaleLowerCase() === "body" ? "Article text" : field;

function financialAmountChanges(details: Record<string, unknown>) {
  const sections = {
    obligations: { title: "Obligations", amountsKey: "obligationAmounts", customKey: "customObligationAmounts" },
    penalties: { title: "Penalties", amountsKey: "penaltyAmounts", customKey: "customPenaltyAmounts" },
    support: { title: "Member support", amountsKey: "supportAmounts", customKey: "customSupportAmounts" },
  } as const;
  const section =
    typeof details.section === "string" && details.section in sections
      ? sections[details.section as keyof typeof sections]
      : null;
  if (!section) return null;
  const before = readSnapshot(details.before ?? details.Before);
  const after = readSnapshot(details.after ?? details.After);
  if (!before || !after) return { title: section.title, rows: [] as AuditComparison[] };
  const rows: AuditComparison[] = [];
  const beforeAmounts = readSnapshot(before[section.amountsKey]) ?? {};
  const afterAmounts = readSnapshot(after[section.amountsKey]) ?? {};
  const money = (value: unknown) =>
    value === undefined || value === null || value === "" ? "Not set" : `ETB ${String(value)}`;
  for (const key of new Set([...Object.keys(beforeAmounts), ...Object.keys(afterAmounts)])) {
    if (JSON.stringify(beforeAmounts[key]) === JSON.stringify(afterAmounts[key])) continue;
    rows.push({
      field: key.replaceAll("_", " ").toLocaleLowerCase().replace(/^\w/, (char) => char.toLocaleUpperCase()),
      before: money(beforeAmounts[key]),
      after: money(afterAmounts[key]),
    });
  }
  const list = (snapshot: Record<string, unknown>) =>
    Array.isArray(snapshot[section.customKey])
      ? (snapshot[section.customKey] as Record<string, unknown>[])
      : [];
  const beforeById = new Map(list(before).map((item) => [String(item.id), item]));
  const afterById = new Map(list(after).map((item) => [String(item.id), item]));
  for (const id of new Set([...beforeById.keys(), ...afterById.keys()])) {
    const oldItem = beforeById.get(id);
    const newItem = afterById.get(id);
    if (JSON.stringify(oldItem) === JSON.stringify(newItem)) continue;
    const name = String(newItem?.name ?? oldItem?.name ?? "Custom type");
    const describe = (item?: Record<string, unknown>) =>
      item ? `${String(item.name ?? name)}  -  ETB ${String(item.amount ?? "Not set")}` : "Not set";
    rows.push({ field: name, before: describe(oldItem), after: describe(newItem) });
  }
  return { title: section.title, rows };
}

function displayDetailValue(key: string, value: unknown) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    return formatAuditDateTime(value);
  }
  if (key === "Action") {
    const legacy = String(value).toLocaleUpperCase().replaceAll(" ", "_");
    if (legacy in actionLabels && legacy.startsWith("EDIR_SETTING_")) return displayAction(legacy);
    return String(value).replaceAll("_", " ").toLocaleLowerCase();
  }
  return String(value);
}

// Builds everything the detail screen shows for one event: the before/after
// comparison, amount-settings diffs and the remaining recorded details.
export function buildAuditEventDetail(event: AuditLogEntry): AuditEventDetail {
  const details = event.details ?? {};
  const before = readSnapshot(details.Before ?? details.before);
  const after = readSnapshot(details.After ?? details.after);
  const isAmountUpdate = event.action === "EDIR_FINANCIAL_AMOUNT_SETTINGS_UPDATED";
  const amountChanges = isAmountUpdate ? financialAmountChanges(details) : null;
  const hiddenSettingFields =
    event.action === "EDIR_SETTING_UPDATED" ? ["Description", "Rule or setting details"] : [];

  const changedFields =
    !isAmountUpdate && before && after
      ? [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
          (key) =>
            !isRequestMetadataField(key) &&
            !hiddenSettingFields.includes(key) &&
            JSON.stringify(before[key]) !== JSON.stringify(after[key]),
        )
      : [];

  const hiddenDetails = isAmountUpdate
    ? ["before", "after", "Before", "After", "section"]
    : ["Before", "After", "before", "after"];
  const detailEntries = Object.entries(details).filter(
    ([key, value]) =>
      !isRequestMetadataField(key) &&
      !["performedByName", "performedByRole", "workspaceId", ...hiddenDetails, ...hiddenSettingFields].includes(key) &&
      !/(^id$|Id$|_id$)/.test(key) &&
      value !== null &&
      value !== "",
  );

  const fallbackComparison = ((): AuditComparison[] => {
    if (before && after) {
      return [...new Set([...Object.keys(before), ...Object.keys(after)])]
        .filter((key) => !isRequestMetadataField(key))
        .map((key) => ({
          field: key,
          before: comparisonValue(key, before[key]),
          after: comparisonValue(key, after[key]),
        }));
    }
    const action = event.action.toLocaleUpperCase();
    const isCreate = /(CREATED|RECORDED|OPENED|SCHEDULED|ASSIGNED|SUBMITTED|REPORTED|ADDED)/.test(action);
    const isDelete = /(DELETED|REMOVED|CANCELLED)/.test(action);
    const previousValue = details.previousValue ?? details.priorStatus;
    const nextValue = details.newValue ?? details.status;
    if (previousValue !== undefined || nextValue !== undefined) {
      return [
        {
          field: String(details.settingKey ?? details.field ?? "Changed value"),
          before: comparisonValue("before", previousValue),
          after: comparisonValue("after", nextValue),
        },
      ];
    }
    if (before && !after) {
      return Object.entries(before)
        .filter(([key]) => !isRequestMetadataField(key))
        .map(([key, value]) => ({
          field: key,
          before: comparisonValue(key, value),
          after: isDelete ? "Deleted" : "Not recorded",
        }));
    }
    if (after && !before) {
      return Object.entries(after)
        .filter(([key]) => !isRequestMetadataField(key))
        .map(([key, value]) => ({
          field: key,
          before: isCreate ? "Not present" : "Not captured",
          after: comparisonValue(key, value),
        }));
    }
    const rows = detailEntries
      .filter(([key]) => !["Action", "Record type", "performedByName", "performedByRole"].includes(key))
      .map(([key, value]) => ({
        field: humanize(key),
        before: isCreate ? "Not present" : isDelete ? comparisonValue(key, value) : "Not captured",
        after: isDelete ? "Deleted" : comparisonValue(key, value),
      }));
    return rows.length
      ? rows
      : [
          {
            field: "Record",
            before: isCreate ? "Not present" : "Not captured",
            after: isDelete ? "Deleted" : readableTarget(event),
          },
        ];
  })();

  const comparisons: AuditComparison[] = isAmountUpdate
    ? []
    : changedFields.length > 0 && before && after
      ? changedFields.map((field) => ({
          field,
          before: comparisonValue(field, before[field]),
          after: comparisonValue(field, after[field]),
        }))
      : fallbackComparison;

  const comparedFields = new Set(
    [...changedFields, ...fallbackComparison.map((row) => row.field)].map(normalizeField),
  );
  const entries: AuditDetailEntry[] = detailEntries
    .filter(([key]) => !comparedFields.has(normalizeField(key)))
    .map(([key, value]) => {
      const label = key === "invitedMembers" ? "Invited members" : humanize(key);
      if (Array.isArray(value)) return { key, label, value: value.map(memberLine), kind: "list" };
      if (value !== null && typeof value === "object") {
        return { key, label, value: JSON.stringify(value, null, 2), kind: "json" };
      }
      return { key, label, value: displayDetailValue(key, value), kind: "text" };
    });

  return {
    snapshotUnavailable:
      event.action === "EDIR_MEMBER_INFORMATION_UPDATED" && (!details.Before || !details.After),
    comparisons,
    amountChanges,
    entries,
    noDetails: entries.length === 0 && !event.resourceId,
  };
}
