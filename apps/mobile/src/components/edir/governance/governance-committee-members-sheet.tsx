import { getErrorMessage } from "@/src/utils/error-message";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  PenaltyMemberSelectionScreen,
} from "../contributions/penalty-member-selection-screen";
import type { ContributionMember } from "../contributions/types";
import {
  loadMembershipDirectoryPage,
  type EdirCommitteeMember,
} from "../data";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

type SelectionMember = ContributionMember & { caption?: string };

export function GovernanceCommitteeMembersSheet({
  tenantId,
  workspaceId,
  committeeMembers,
  onConfirm,
  onCancel,
}: {
  tenantId: string;
  workspaceId: string;
  committeeMembers: EdirCommitteeMember[];
  onConfirm: (membershipIds: string[]) => void;
  onCancel: () => void;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const membersQuery = useQuery({
    queryKey: [
      "edir-committee-member-options",
      tenantId,
      workspaceId,
      page,
      pageSize,
      search,
    ],
    queryFn: () =>
      loadMembershipDirectoryPage(
        tenantId,
        workspaceId,
        page,
        pageSize,
        search,
        "ACTIVE",
      ),
    retry: false,
  });

  const members: SelectionMember[] =
    membersQuery.data?.memberships.map((member) => ({
      membershipId: member.membershipId,
      memberNumber: member.memberNumber,
      memberName: [
        member.person.givenName,
        member.person.fatherName,
        member.person.grandfatherName,
      ]
        .filter(Boolean)
        .join(" "),
    })) ?? [];
  const pinnedMembers: SelectionMember[] = committeeMembers.map((member) => ({
    membershipId: member.membershipId,
    memberNumber: member.memberNumber,
    memberName: member.memberName,
    ...(member.status === "ACTIVE"
      ? {}
      : { caption: i18n.t(translateKey(en.common.inactive)) }),
  }));
  const inactiveSelectedCount = committeeMembers.filter(
    (member) => member.status !== "ACTIVE",
  ).length;

  return (
    <PenaltyMemberSelectionScreen
      embedded
      members={members}
      pinnedMembers={pinnedMembers}
      selectedMembershipIds={committeeMembers.map(
        (member) => member.membershipId,
      )}
      onConfirm={onConfirm}
      confirmButtonLabel={translateKey(en.common.save, "common.save")}
      onCancel={onCancel}
      showSelectionActions={false}
      listOptions={{
        page,
        pageSize,
        totalCount:
          (membersQuery.data?.totalCount ?? 0) + inactiveSelectedCount,
        clientSidePagination: false,
        loading: membersQuery.isFetching,
        error: membersQuery.error
          ? getErrorMessage(
              membersQuery.error,
              translateKey(en.edir.governance.membersCouldNotBeLoaded),
            )
          : undefined,
        onRetry: () => void membersQuery.refetch(),
        onPageChange: setPage,
        onPageSizeChange: (size) => {
          setPageSize(size);
          setPage(1);
        },
        onSearch: (value) => {
          setSearch(value);
          setPage(1);
        },
      }}
    />
  );
}
