import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { router, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { AuditEventCard } from "./audit-event-card";
import { useAuditEvents } from "./audit-log-data";
import { auditSearchText, displayAction } from "./audit-format";
import { auditEventRoute, type AuditLogEntry, type AuditScope } from "./types";

type AuditItem = {
  id: string;
  name: string;
  status: string;
  searchText: string;
  event: AuditLogEntry;
};

// Shared audit log list for the Edir and Equb workspaces.
export function AuditLogScreen({
  scope,
  canRead,
}: {
  scope: AuditScope;
  canRead: boolean;
}) {
  const query = useAuditEvents(scope, canRead);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const events = useMemo(() => query.data ?? [], [query.data]);

  const items = useMemo<AuditItem[]>(
    () =>
      events.map((event) => ({
        id: event.id,
        name: displayAction(event.action),
        status: event.action,
        searchText: auditSearchText(event),
        event,
      })),
    [events],
  );
  const actionOptions = useMemo(
    () =>
      [...new Set(events.map((event) => event.action))]
        .sort((left, right) => left.localeCompare(right))
        .map((action) => ({ value: action, label: displayAction(action) })),
    [events],
  );

  if (!canRead) {
    return (
      <WorkspaceMessage
        title="Audit log unavailable"
        description="You do not have permission to view this workspace's audit history."
      />
    );
  }

  return (
    <SearchableFilterListScreen<AuditItem>
      items={items}
      totalCount={items.length}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      onPageSizeChange={(size) => {
        setPageSize(size);
        setPage(1);
      }}
      defaultPageSize={10}
      clientSidePagination
      title="Audit events"
      itemLabel="events"
      searchPlaceholder="Search actions, administrators, or details"
      searchAccessibilityLabel="Search audit events"
      searchPromptTitle="Search the audit log"
      searchPromptDescription="Search by action, administrator or details, or open Filters to choose an action."
      searchPromptIcon="search"
      filterLabel="Action"
      filterSheetTitle="Filter by action"
      filterOptions={actionOptions}
      allFilterValue="ALL"
      allFilterLabel="All actions"
      pageSizeLabel="Events per page"
      clearSearchAccessibilityLabel="Clear audit search"
      matchesFilter={(item, value) => item.event.action === value}
      emptyTitle="No audit events yet"
      emptyMessage="Administrator actions will appear here as they are recorded."
      noResultsMessage="No matching events. Try changing the search or action filter."
      loading={query.isLoading}
      error={
        query.error
          ? "Audit history unavailable. Try again or contact your administrator if this continues."
          : undefined
      }
      onRetry={() => void query.refetch()}
      renderItem={(item) => (
        <AuditEventCard
          event={item.event}
          onPress={() =>
            router.push({
              pathname: auditEventRoute(scope.product),
              params: { eventId: item.id },
            } as Href)
          }
        />
      )}
    />
  );
}
