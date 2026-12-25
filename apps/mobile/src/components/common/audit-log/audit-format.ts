// Presentation helpers ported from apps/web/src/features/audit/audit-log-table.tsx.
import type {
  AuditComparison,
  AuditDetailEntry,
  AuditEventDetail,
  AuditLogEntry,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

const resourceLabels: Record<string, string> = {
  EDIR_MEMBERSHIP: translateKey(en.audit.recordTypes.edirMember),
  EDIR_CUSTOM_SETTING: translateKey(en.audit.recordTypes.edirRuleOrSetting),
  EDIR_MEETING: translateKey(en.audit.recordTypes.edirMeeting),
  EDIR_GOVERNANCE_DECISION: translateKey(en.audit.recordTypes.meetingDecision),
  EDIR_COMMITTEE: translateKey(en.common.committee, "common.committee"),
  EDIR_OFFICE_HOLDER: translateKey(en.audit.recordTypes.officeAppointment),
  EDIR_DEATH_EVENT: translateKey(en.audit.recordTypes.memberEvent),
  EDIR_BENEFIT_CASE: translateKey(en.audit.recordTypes.memberSupportCase),
  EDIR_EVENT_ASSISTANCE: translateKey(
    en.audit.recordTypes.memberActivityAssignment,
  ),
  EDIR_CONTRIBUTION_SCHEDULE: translateKey(
    en.audit.recordTypes.contributionSchedule,
  ),
  FINANCE_PAYMENT: translateKey(en.audit.payment),
  EDIR_PAYMENT_REQUEST: translateKey(en.audit.recordTypes.paymentRequest),
  EDIR_OBLIGATION: translateKey(en.audit.recordTypes.edirObligation),
  EDIR_OBLIGATION_BATCH: translateKey(
    en.audit.recordTypes.edirObligationAssignment,
  ),
  EQUB_CYCLE: translateKey(en.audit.recordTypes.equbCycle),
  EQUB_PARTICIPATION: translateKey(
    en.audit.recordTypes.equbMemberParticipation,
  ),
  EQUB_PAYOUT: translateKey(en.audit.recordTypes.equbPayout),
  EQUB_EXPENSE: translateKey(en.audit.recordTypes.equbExpense),
  EQUB_SAVING: translateKey(en.audit.recordTypes.equbSaving),
  EQUB_TEMPLATE: translateKey(en.audit.recordTypes.equbTemplate),
  EDIR_WORKSPACE: translateKey(en.audit.recordTypes.edirWorkspace),
  BYLAW_DOCUMENT: translateKey(en.audit.recordTypes.bylawsDocument),
  EQUB_WORKSPACE: translateKey(en.audit.recordTypes.equbWorkspace),
};

const actionLabels: Record<string, string> = {
  EDIR_SETTING_CREATED: translateKey(
    en.audit.actions.edirRulesRegulationsCreated,
  ),
  EDIR_SETTING_UPDATED: translateKey(
    en.audit.actions.edirRulesRegulationsUpdated,
  ),
  EDIR_SETTING_DELETED: translateKey(
    en.audit.actions.edirRulesRegulationsDeleted,
  ),
  PAYOUT_WINNER_SELECTED: translateKey(en.audit.actions.drawWinnerSelected),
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
  if (!event.resourceType) {
    return i18n.t(translateKey(en.audit.workspaceRecord));
  }
  const resourceLabel = resourceLabels[event.resourceType];
  return resourceLabel
    ? i18n.t(resourceLabel)
    : event.resourceType.replaceAll("_", " ").toLocaleLowerCase();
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
  if (value === null || value === undefined || value === "") {
    return i18n.t(translateKey(en.common.notSet));
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function displayBeforeValue(value: string) {
  return /^(not present|not captured|not set)$/i.test(value.trim())
    ? "-"
    : value;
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
            const lines = [
              `${String(sub.number ?? "").trim()}  ${String(sub.text ?? "").trim()}`.trim(),
            ];
            if (Array.isArray(sub.points)) {
              for (const point of sub.points) {
                const entry = readSnapshot(point);
                if (entry)
                  lines.push(
                    `   ${String(entry.letter ?? "").trim()}) ${String(entry.text ?? "").trim()}`,
                  );
              }
            }
            return lines.filter(Boolean).join("\n");
          })
          .filter(Boolean)
          .join("\n\n") || "-"
      );
    }
  }
  if (Array.isArray(value)) {
    return (
      value.map(memberLine).join(", ") ||
      i18n.t(translateKey(en.equb.members.none))
    );
  }
  return displaySnapshotValue(value);
}

const humanize = (key: string) =>
  key
    .replaceAll(/([A-Z])/g, " $1")
    .replaceAll("_", " ")
    .replaceAll(/\s+/g, " ")
    .trim();

const normalizeField = (value: string) => humanize(value).toLocaleLowerCase();

function isRequestMetadataField(value: string) {
  const normalized = value.replaceAll(/[^a-z]/gi, "").toLocaleLowerCase();
  return ["ip", "ipaddress", "remoteaddress", "useragent"].includes(normalized);
}

export const comparisonFieldLabel = (field: string) =>
  field.toLocaleLowerCase() === "body"
    ? i18n.t(translateKey(en.bylaws.articleText))
    : field;

function financialAmountChanges(details: Record<string, unknown>) {
  const sections = {
    obligations: {
      title: translateKey(en.common.obligations),
      amountsKey: "obligationAmounts",
      customKey: "customObligationAmounts",
    },
    penalties: {
      title: translateKey(en.common.penalties),
      amountsKey: "penaltyAmounts",
      customKey: "customPenaltyAmounts",
    },
    support: {
      title: translateKey(en.audit.recordTypes.memberSupport),
      amountsKey: "supportAmounts",
      customKey: "customSupportAmounts",
    },
  } as const;
  const section =
    typeof details.section === "string" && details.section in sections
      ? sections[details.section as keyof typeof sections]
      : null;
  if (!section) return null;
  const before = readSnapshot(details.before ?? details.Before);
  const after = readSnapshot(details.after ?? details.After);
  if (!before || !after)
    return { title: section.title, rows: [] as AuditComparison[] };
  const rows: AuditComparison[] = [];
  const beforeAmounts = readSnapshot(before[section.amountsKey]) ?? {};
  const afterAmounts = readSnapshot(after[section.amountsKey]) ?? {};
  const money = (value: unknown) =>
    value === undefined || value === null || value === ""
      ? i18n.t(translateKey(en.common.notSet))
      : `ETB ${String(value)}`;
  for (const key of new Set([
    ...Object.keys(beforeAmounts),
    ...Object.keys(afterAmounts),
  ])) {
    if (
      JSON.stringify(beforeAmounts[key]) === JSON.stringify(afterAmounts[key])
    )
      continue;
    rows.push({
      field: key
        .replaceAll("_", " ")
        .toLocaleLowerCase()
        .replace(/^\w/, (char) => char.toLocaleUpperCase()),
      before: money(beforeAmounts[key]),
      after: money(afterAmounts[key]),
    });
  }
  const list = (snapshot: Record<string, unknown>) =>
    Array.isArray(snapshot[section.customKey])
      ? (snapshot[section.customKey] as Record<string, unknown>[])
      : [];
  const beforeById = new Map(
    list(before).map((item) => [String(item.id), item]),
  );
  const afterById = new Map(list(after).map((item) => [String(item.id), item]));
  for (const id of new Set([...beforeById.keys(), ...afterById.keys()])) {
    const oldItem = beforeById.get(id);
    const newItem = afterById.get(id);
    if (JSON.stringify(oldItem) === JSON.stringify(newItem)) continue;
    const name = String(
      newItem?.name ??
        oldItem?.name ??
        i18n.t(translateKey(en.audit.customType)),
    );
    const describe = (item?: Record<string, unknown>) =>
      item
        ? `${String(item.name ?? name)}  -  ETB ${String(item.amount ?? i18n.t(translateKey(en.common.notSet)))}`
        : i18n.t(translateKey(en.common.notSet));
    rows.push({
      field: name,
      before: describe(oldItem),
      after: describe(newItem),
    });
  }
  return { title: section.title, rows };
}

function displayDetailValue(key: string, value: unknown) {
  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)
  ) {
    return formatAuditDateTime(value);
  }
  if (key === "Action") {
    const legacy = String(value).toLocaleUpperCase().replaceAll(" ", "_");
    if (legacy in actionLabels && legacy.startsWith("EDIR_SETTING_"))
      return displayAction(legacy);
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
  const isAmountUpdate =
    event.action === "EDIR_FINANCIAL_AMOUNT_SETTINGS_UPDATED";
  const amountChanges = isAmountUpdate ? financialAmountChanges(details) : null;
  const hiddenSettingFields =
    event.action === "EDIR_SETTING_UPDATED"
      ? ["Description", "Rule or setting details"]
      : [];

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
      ![
        "performedByName",
        "performedByRole",
        "workspaceId",
        ...hiddenDetails,
        ...hiddenSettingFields,
      ].includes(key) &&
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
    const isCreate =
      /(CREATED|RECORDED|OPENED|SCHEDULED|ASSIGNED|SUBMITTED|REPORTED|ADDED)/.test(
        action,
      );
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
          after: isDelete
            ? i18n.t(translateKey(en.common.deleted))
            : i18n.t(translateKey(en.common.notRecorded)),
        }));
    }
    if (after && !before) {
      return Object.entries(after)
        .filter(([key]) => !isRequestMetadataField(key))
        .map(([key, value]) => ({
          field: key,
          before: isCreate
            ? i18n.t(translateKey(en.common.notPresent))
            : i18n.t(translateKey(en.common.notCaptured)),
          after: comparisonValue(key, value),
        }));
    }
    const rows = detailEntries
      .filter(
        ([key]) =>
          ![
            "Action",
            "Record type",
            "performedByName",
            "performedByRole",
          ].includes(key),
      )
      .map(([key, value]) => ({
        field: humanize(key),
        before: isCreate
          ? i18n.t(translateKey(en.common.notPresent))
          : isDelete
            ? comparisonValue(key, value)
            : i18n.t(translateKey(en.common.notCaptured)),
        after: isDelete
          ? i18n.t(translateKey(en.common.deleted))
          : comparisonValue(key, value),
      }));
    return rows.length
      ? rows
      : [
          {
            field: i18n.t(translateKey(en.common.record)),
            before: isCreate
              ? i18n.t(translateKey(en.common.notPresent))
              : i18n.t(translateKey(en.common.notCaptured)),
            after: isDelete
              ? i18n.t(translateKey(en.common.deleted))
              : readableTarget(event),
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
    [...changedFields, ...fallbackComparison.map((row) => row.field)].map(
      normalizeField,
    ),
  );
  const entries: AuditDetailEntry[] = detailEntries
    .filter(([key]) => !comparedFields.has(normalizeField(key)))
    .map(([key, value]) => {
      const label =
        key === "invitedMembers"
          ? i18n.t(translateKey(en.members.invitedMembers))
          : humanize(key);
      if (Array.isArray(value))
        return { key, label, value: value.map(memberLine), kind: "list" };
      if (value !== null && typeof value === "object") {
        return {
          key,
          label,
          value: JSON.stringify(value, null, 2),
          kind: "json",
        };
      }
      return {
        key,
        label,
        value: displayDetailValue(key, value),
        kind: "text",
      };
    });

  return {
    snapshotUnavailable:
      event.action === "EDIR_MEMBER_INFORMATION_UPDATED" &&
      (!details.Before || !details.After),
    comparisons,
    amountChanges,
    entries,
    noDetails: entries.length === 0 && !event.resourceId,
  };
}

// ---------------------------------------------------------------------------
// List presentation: sentence-case titles, categories, icons and day groups.

export type AuditCategory = "payments" | "members" | "settings" | "other";

const PRODUCT_PREFIX = /^(EDIR|EQUB|PLATFORM)_/;

/** "EQUB_SAVING_RECORDED" → "Saving recorded". */
export function auditTitle(action: string) {
  const label = actionLabels[action];
  if (label) return i18n.t(label);
  const words = action.replace(PRODUCT_PREFIX, "").replaceAll("_", " ");
  const lower = words.toLocaleLowerCase();
  return lower.charAt(0).toLocaleUpperCase() + lower.slice(1);
}

const has = (action: string, parts: string[]) =>
  parts.some((part) => action.includes(part));

export function auditCategory(action: string): AuditCategory {
  if (
    has(action, [
      "PAYMENT",
      "PAYOUT",
      "SAVING",
      "INCOME",
      "EXPENSE",
      "PENALTY",
      "CASH_SUPPORT",
      "OBLIGATION",
      "CONTRIBUTION",
      "ROUND_SOLD",
      "BUY_REQUEST",
    ])
  )
    return "payments";
  if (
    has(action, [
      "MEMBER",
      "PARTICIPA",
      "PERSON",
      "FAMILY",
      "HOUSEHOLD",
      "COMMITTEE",
      "OFFICE",
      "OWNERSHIP",
    ])
  )
    return "members";
  if (
    has(action, [
      "SETTING",
      "PROFILE",
      "RENAMED",
      "BYLAW",
      "SUBSCRIPTION",
      "CYCLE",
      "TEMPLATE",
      "WORKSPACE",
    ])
  )
    return "settings";
  return "other";
}

export type AuditVisualKind =
  | "payment"
  | "penalty"
  | "member"
  | "memberRemoved"
  | "setting"
  | "bylaw"
  | "meeting"
  | "event"
  | "draw"
  | "other";

/** Icon family for an action; the screen maps it to an icon and tone. */
export function auditVisualKind(action: string): AuditVisualKind {
  if (action.includes("BYLAW")) return "bylaw";
  if (action.includes("PENALTY")) return "penalty";
  if (has(action, ["WINNER", "DRAW"])) return "draw";
  if (has(action, ["MEETING", "GOVERNANCE"])) return "meeting";
  if (has(action, ["DEATH", "DECEASED", "BENEFIT", "EVENT_"])) return "event";
  const category = auditCategory(action);
  if (category === "payments") return "payment";
  if (category === "members")
    return has(action, ["REMOVED", "DELETED", "WITHDRAWN"])
      ? "memberRemoved"
      : "member";
  if (category === "settings") return "setting";
  return "other";
}

const ADDIS = "Africa/Addis_Ababa";

/** Calendar day in Addis Ababa, as YYYY-MM-DD. */
export function auditDayKey(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ADDIS,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function auditTime(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: ADDIS,
        hour: "2-digit",
        minute: "2-digit",
      }).format(date)
    : "";
}

/** "Today", "Yesterday" or a medium date for older events. */
export function auditDayLabel(value: string) {
  const key = auditDayKey(value);
  const now = new Date();
  if (key === auditDayKey(now)) return i18n.t(translateKey(en.audit.today));
  if (key === auditDayKey(new Date(now.getTime() - 86_400_000)))
    return i18n.t(translateKey(en.audit.yesterday));
  const date = new Date(value);
  return new Intl.DateTimeFormat("en-ET", {
    timeZone: ADDIS,
    dateStyle: "medium",
  }).format(date);
}

/** "Dec 24, 2026 · 09:02". */
export function auditDateTimeShort(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone: ADDIS,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
  return `${day} · ${auditTime(value)}`;
}
