import Button, { buttonMode } from "@/src/components/ui/button";
import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import type {
  EqubCycle,
  EqubParticipation,
  EqubParticipantPage,
} from "../../../../../packages/contracts/src/equb";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "react-native-paper";
import { apiRequest } from "@/src/services/api";
import { SetStateAction, useState } from "react";
import { workspacePath } from "./workspace-data";
import {
  formatStatus,
  LoadingWorkspace,
  WorkspaceMessage,
} from "./workspace-shared";

function mapParticipant(member: EqubParticipation) {
  return {
    id: member.cycleParticipationId,
    name: member.personName || `Position ${member.participationNo}`,
    details: `Position ${member.participationNo}${
      member.phone ? ` · ${member.phone}` : ""
    }`,
    status: formatStatus(member.currentStatus),
    searchText: [
      member.personName,
      member.phone,
      member.email,
      String(member.participationNo),
    ]
      .filter(Boolean)
      .join(" "),
  };
}

export function Members({
  tenantId,
  workspaceId,
  cycle,
  canRead,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle | null;
  canRead: boolean;
}) {
  const { colors } = useTheme();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const query = useQuery({
    queryKey: [
      "equb-participants",
      tenantId,
      workspaceId,
      cycle?.equbCycleId,
      page,
      pageSize,
    ],
    queryFn: () =>
      apiRequest<EqubParticipantPage>(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycle!.equbCycleId)}/participants?page=${page}&pageSize=${pageSize}`,
      ),
    enabled: Boolean(cycle && canRead),
    retry: false,
  });
  const participantRows = query.data?.items ?? [];

  if (!canRead) {
    return (
      <WorkspaceMessage
        title="Member access unavailable"
        description="You do not have permission to view Equb members."
      />
    );
  }
  if (!cycle) {
    return (
      <WorkspaceMessage
        title="No current cycle"
        description="Members will appear here when an active or ready cycle is available."
      />
    );
  }
  if (query.isLoading) return <LoadingWorkspace />;
  if (query.error && !query.data) {
    return (
      <WorkspaceMessage
        title="Members unavailable"
        description="We could not load Equb members. Check your connection and try again."
        action={
          <Button
            title="Try again"
            onPress={() => void query.refetch()}
            loading={query.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  return (
    <SearchableFilterListScreen
      items={participantRows.map(mapParticipant)}
      totalCount={query.data?.totalItems ?? 0}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      onPageSizeChange={(nextPageSize: SetStateAction<number>) => {
        setPageSize(nextPageSize);
        setPage(1);
      }}
      defaultPageSize={10}
      title="Members"
      itemLabel="members"
      pageSizeLabel="Participants per page"
      searchPlaceholder="Search by name, phone, or position"
      searchAccessibilityLabel="Search Equb members"
      filterLabel="Participation status"
      filterOptions={participantRows.map((member) => ({
        value: member.currentStatus.toUpperCase(),
        label: formatStatus(member.currentStatus),
      }))}
      emptyTitle="No members yet"
      emptyMessage="No members have joined this cycle yet."
    />
  );
}
