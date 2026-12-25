import { apiRequest } from "@/src/services/api";
import { useQuery } from "@tanstack/react-query";
import {
  auditEventsPath,
  auditEventsQueryKey,
  type AuditLogEntry,
  type AuditScope,
} from "./types";

// Newest first; the list and detail screens share this cached query.
export function useAuditEvents(scope: AuditScope, enabled = true) {
  return useQuery({
    queryKey: auditEventsQueryKey(scope),
    queryFn: async () => {
      const events = await apiRequest<AuditLogEntry[] | null>(
        auditEventsPath(scope),
      );
      return [...(events ?? [])].sort((left, right) =>
        right.occurredAt.localeCompare(left.occurredAt),
      );
    },
    enabled: enabled && Boolean(scope.tenantId && scope.workspaceId),
    retry: false,
  });
}
