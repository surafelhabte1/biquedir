import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { router, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { AuditEventCard } from "./audit-event-card";
import { useAuditEvents } from "./audit-log-data";
import { auditSearchText, displayAction } from "./audit-format";
import { auditEventRoute, type AuditLogEntry, type AuditScope } from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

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
        title={translateKey(en.audit.auditLogUnavailable)}
        description={translateKey(
          en.audit.youDoNotHavePermissionToViewThisWorkspacesAuditHistory,
        )}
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
      title={translateKey(en.audit.auditEvents)}
      itemLabel={translateKey(en.audit.events)}
      searchPlaceholder={translateKey(
        en.audit.searchActionsAdministratorsOrDetails,
      )}
      searchAccessibilityLabel={translateKey(en.audit.searchAuditEvents)}
      searchPromptTitle={translateKey(en.audit.searchTheAuditLog)}
      searchPromptDescription={translateKey(
        en.audit
          .searchByActionAdministratorOrDetailsOrOpenFiltersToChooseAnAction,
      )}
      searchPromptIcon="search"
      filterLabel={translateKey(en.common.action)}
      filterSheetTitle={translateKey(en.audit.filterByAction)}
      filterOptions={actionOptions}
      allFilterValue="ALL"
      allFilterLabel={translateKey(en.audit.allActions)}
      pageSizeLabel={translateKey(en.audit.eventsPerPage)}
      clearSearchAccessibilityLabel={translateKey(en.audit.clearAuditSearch)}
      matchesFilter={(item, value) => item.event.action === value}
      emptyTitle={translateKey(en.audit.noAuditEventsYet)}
      emptyMessage={translateKey(
        en.audit.administratorActionsWillAppearHereAsTheyAreRecorded,
      )}
      noResultsMessage={translateKey(
        en.audit.noMatchingEventsTryChangingTheSearchOrActionFilter,
      )}
      loading={query.isLoading}
      error={
        query.error
          ? translateKey(
              en.audit
                .auditHistoryUnavailableTryAgainOrContactYourAdministratorIfThisContinues,
            )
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
