import {
  SearchableFilterListScreen,
  type WorkspaceMemberFilterGroup,
} from "@/src/components/common/workspace-members";
import { router, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { WorkspaceMemberCard } from "../../common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Select } from "@/src/components/ui/select";
import { Text } from "@/src/components/ui/text";
import {
  PasswordInput,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useSignOut } from "@/src/hooks/use-sign-out";
import Toast from "@/src/utils/toast";
import { useTheme } from "react-native-paper";
import { formatStatus, WorkspaceMessage } from "../workspace-shared";
import {
  transferOwnership,
  useAllParticipants,
  useParticipants,
} from "./members-data";
import {
  memberStatusOptions,
  payoutStatusOptions,
  positionsLabel,
  savingLabel,
  type EqubCycle,
  type EqubParticipation,
  type MembersScope,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

export function MembersListScreen({
  scope,
  cycle,
  canRead,
  canReadPersons,
}: {
  scope: MembersScope;
  cycle: EqubCycle;
  canRead: boolean;
  canReadPersons: boolean;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const { handleSignOut } = useSignOut();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [payoutFilter, setPayoutFilter] = useState("ALL");
  const query = useParticipants(
    scope,
    {
      page,
      pageSize,
      search,
      status: statusFilter,
      payoutStatus: payoutFilter,
    },
    canRead,
  );
  const transferMembers = useAllParticipants(
    scope,
    query.data?.currentUserIsChairperson === true,
    "ACTIVE",
  );
  const candidates = useMemo(() => {
    const candidateMap = new Map<string, EqubParticipation>();
    for (const member of transferMembers.data ?? []) {
      const holdsChairpersonRole =
        member.roles?.some((role) => role.toUpperCase() === "CHAIRPERSON") ||
        member.role?.toUpperCase() === "CHAIRPERSON";
      if (!holdsChairpersonRole && !candidateMap.has(member.userId)) {
        candidateMap.set(member.userId, member);
      }
    }
    return [...candidateMap.values()];
  }, [transferMembers.data]);

  function openTransferSheet() {
    openBottomSheet({
      show: true,
      title: translateKey(en.equb.members.transferOwnership),
      showCloseIcon: true,
      snapPoints: "auto",
      keyboardBehavior: "interactive",
      fitToContents: true,
      containerStyle: {
        body: {
          paddingBottom: 16,
          paddingHorizontal: 16,
        },
        header: {
          paddingBottom: 8,
          paddingHorizontal: 5,
        },
      },
      children: (
        <TransferOwnershipContent
          scope={scope}
          candidates={candidates}
          onTransferred={async () => {
            closeBottomSheet();
            Toast.show({
              type: "success",
              text1: translateKey(
                en.equb.members.ownershipTransferredSmsNotice,
              ),
            });
            await handleSignOut();
          }}
        />
      ),
    });
  }

  function openTransferOwnership() {
    if (transferMembers.isLoading) {
      openBottomSheet({
        show: true,
        title: translateKey(en.equb.members.transferOwnership),
        showCloseIcon: true,
        children: <Text>{translateKey(en.equb.members.loadingMembers)}</Text>,
      });
      return;
    }
    if (transferMembers.error) {
      openBottomSheet({
        show: true,
        title: translateKey(en.equb.members.transferOwnership),
        showCloseIcon: true,
        children: (
          <View>
            <Text>
              {translateKey(en.equb.members.couldNotLoadActiveMembers)}
            </Text>
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => {
                closeBottomSheet();
                void transferMembers.refetch();
              }}
              mode={buttonMode.OUTLINE}
            />
          </View>
        ),
      });
      return;
    }
    openTransferSheet();
  }

  if (!canRead) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.members.memberAccessUnavailable)}
        description={translateKey(
          en.equb.youDoNotHavePermissionToViewEqubMembers,
        )}
      />
    );
  }

  const restricted = canReadPersons ? "Name unavailable" : "Restricted";
  const items = (query.data?.items ?? []).map((member: EqubParticipation) => ({
    id: member.cycleParticipationId,
    name: member.personName ?? restricted,
    details: [
      `Position ${positionsLabel(member)}`,
      member.phone,
      `${savingLabel(member, cycle)} / round`,
      member.role && member.role !== "Member" ? member.role : undefined,
    ]
      .filter(Boolean)
      .join(" · "),
    status: formatStatus(member.currentStatus),
    searchText: member.payoutStatus ?? "NOT_SCHEDULED",
    onPress: () =>
      router.push(`/equb/member/${member.cycleParticipationId}` as Href),
  }));
  const filterGroups: WorkspaceMemberFilterGroup[] = [
    {
      id: "status",
      label: translateKey(en.edir.member.status, "edir.member.status"),
      options: memberStatusOptions,
    },
    {
      id: "payoutStatus",
      label: translateKey(en.equb.members.payoutStatus),
      options: payoutStatusOptions,
    },
  ];

  return (
    <View style={{ flex: 1 }}>
      <SearchableFilterListScreen
        items={items}
        totalCount={query.data?.totalItems ?? 0}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(next) => {
          setPageSize(next);
          setPage(1);
        }}
        loading={query.isLoading}
        error={
          query.error && !query.data
            ? translateKey(en.equb.members.weCouldNotLoadEqubMembers)
            : undefined
        }
        onRetry={() => void query.refetch()}
        onSearch={(nextSearch) => {
          setSearch(nextSearch);
          setPage(1);
        }}
        searchTextForItem={() => search}
        matchesFilter={() => true}
        defaultPageSize={10}
        title={translateKey(en.equb.members.currentCycle)}
        itemLabel={translateKey(en.edir.members)}
        pageSizeLabel={translateKey(en.members.membersPerPage)}
        searchPlaceholder={translateKey(
          en.equb.members.searchNamePhoneOrPosition,
        )}
        searchAccessibilityLabel={translateKey(en.equb.searchEqubMembers)}
        clearSearchAccessibilityLabel={translateKey(
          en.members.clearMemberSearch,
        )}
        filterLabel={translateKey(en.edir.member.status, "edir.member.status")}
        singleSelectFilterGroups={filterGroups}
        initialSingleSelectFilters={{
          status: statusFilter,
          payoutStatus: payoutFilter,
        }}
        onSingleSelectFilterGroupsChange={(filters) => {
          setStatusFilter(filters.status ?? "ALL");
          setPayoutFilter(filters.payoutStatus ?? "ALL");
          setPage(1);
        }}
        emptyTitle={translateKey(en.members.noMembersYet)}
        emptyMessage={
          cycle.lifecycleStatus === "READY"
            ? "Add a member and assign one or more positions in this cycle."
            : "No positions have been enrolled in this cycle."
        }
        noResultsMessage={translateKey(en.members.noMembersMatchTheseFilters)}
        renderItem={(item) => (
          <WorkspaceMemberCard
            name={item.name}
            details={item.details}
            status={item.status}
            onPress={item.onPress}
          />
        )}
      />
      {query.data?.currentUserIsChairperson && (
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <Button
            title={translateKey(en.equb.members.transferOwnership)}
            onPress={openTransferOwnership}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      )}
    </View>
  );
}

function TransferOwnershipContent({
  scope,
  candidates,
  onTransferred,
}: {
  scope: MembersScope;
  candidates: EqubParticipation[];
  onTransferred: () => Promise<void>;
}) {
  const [selectedParticipationId, setSelectedParticipationId] = useState("");
  const [password, setPassword] = useState("");
  const [transferring, setTransferring] = useState(false);
  const selectedMember = candidates.find(
    (member) => member.cycleParticipationId === selectedParticipationId,
  );

  async function submitTransfer() {
    if (!selectedParticipationId || !password || transferring) return;
    setTransferring(true);
    try {
      await transferOwnership(scope, selectedParticipationId, password);
      await onTransferred();
    } catch {
      // The API request interceptor presents the failure to the user.
    } finally {
      setTransferring(false);
    }
  }

  return (
    <View className="gap-0">
      <Text>{translateKey(en.equb.members.chooseNewChairperson)}</Text>
      {candidates.length ? (
        <Select
          label={translateKey(en.equb.members.newChairperson)}
          placeholder={translateKey(en.equb.members.searchAndSelectMember)}
          headerTitle={translateKey(en.equb.members.selectNewChairperson)}
          value={
            selectedMember
              ? `${selectedMember.personName ?? translateKey(en.equb.members.member)} · ${selectedMember.phone ?? ""}`
              : undefined
          }
          data={candidates.map((member) => ({
            title: `${member.personName ?? translateKey(en.equb.members.member)} · ${member.phone ?? ""}`,
            value: member.cycleParticipationId,
            onPress: () =>
              setSelectedParticipationId(member.cycleParticipationId),
          }))}
          menuSearch={{
            placeholder: translateKey(
              en.equb.members.searchMembersByNameOrPhone,
            ),
            filterKey: "title",
            emptyText: translateKey(en.equb.members.noMatchingMembers),
          }}
          containerStyle={{ marginTop: 0, marginBottom: 10 }}
        />
      ) : (
        <Text>
          {translateKey(en.equb.members.noOtherActiveMembersForChairperson)}
        </Text>
      )}
      <PasswordInput
        bottomSheetInput
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        style={{ marginTop: 0, marginBottom: 0 }}
        label={translateKey(en.equb.members.currentPassword)}
        mode={textInputMode.OUTLINE}
        outlineStyle={{
          borderRadius: 7,
        }}
        disabled={transferring}
      />
      <View>
        <Button
          title={translateKey(en.equb.members.transferOwnership)}
          onPress={() => void submitTransfer()}
          loading={transferring}
          disabled={!selectedParticipationId || !password || transferring}
          style={{ marginBottom: 0 }}
        />
      </View>
    </View>
  );
}
