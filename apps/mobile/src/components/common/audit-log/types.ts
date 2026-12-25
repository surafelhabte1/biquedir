// Shared audit log for the Edir and Equb workspaces - mirrors
// apps/web/src/features/audit/audit-log-table.tsx. Both products serve the
// same shape from /api/<product>/tenants/:tenantId/workspaces/:id/audit-events.

export type AuditProduct = "edir" | "equb";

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

export type AuditScope = {
  product: AuditProduct;
  tenantId: string;
  workspaceId: string;
};

export type AuditComparison = { field: string; before: string; after: string };

export type AuditDetailEntry = {
  key: string;
  label: string;
  // Plain text, a list of lines (members etc.) or pretty-printed JSON.
  value: string | string[];
  kind: "text" | "list" | "json";
};

export type AuditEventDetail = {
  snapshotUnavailable: boolean;
  comparisons: AuditComparison[];
  amountChanges: { title: string; rows: AuditComparison[] } | null;
  entries: AuditDetailEntry[];
  noDetails: boolean;
};

export const auditEventsPath = ({
  product,
  tenantId,
  workspaceId,
}: AuditScope) =>
  `/api/${product}/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/audit-events`;

export const auditEventsQueryKey = ({
  product,
  tenantId,
  workspaceId,
}: AuditScope) => ["audit-events", product, tenantId, workspaceId] as const;

export const auditEventRoute = (product: AuditProduct): string =>
  product === "edir"
    ? "/edir/audit-event/[eventId]"
    : "/equb/audit-event/[eventId]";
