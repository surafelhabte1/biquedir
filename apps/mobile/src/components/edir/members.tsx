import {
  SearchableFilterListScreen,
  type WorkspaceMemberListItem,
} from "@/src/components/common/workspace-members";
import type { Membership } from "../../../../../packages/contracts/src/edir";
import type { EdirData } from "./types";
import { router } from "expo-router";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SetStateAction,
} from "react";
import { loadMembershipDirectoryPage } from "./data";
import { styles } from "../equb/workspace-shared";
import { Pressable, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { MemberAvatar } from "@/src/components/common/member-avatar";
import { Chips, Pill } from "@/src/components/ui/design-kit";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { UserPlus } from "lucide-react-native";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useTenantStore } from "@/src/store/tenant.store";
import Toast from "@/src/utils/toast";

const memberRoleTranslationKeys: Record<Membership["role"], string> = {
  CHAIRPERSON: translateKey(
    en.equb.setup.chairperson,
    "equb.setup.chairperson",
  ),
  SECRETARY: translateKey(en.equb.setup.secretary, "equb.setup.secretary"),
  COLLECTOR: translateKey(en.equb.setup.collector, "equb.setup.collector"),
  MEMBER: translateKey(en.equb.member.member, "equb.member.member"),
};

function mapMember(
  member: Membership,
  tenantId: string,
  canOpenDetail: boolean,
): WorkspaceMemberListItem {
  const person = member.person;
  const name = [person.givenName, person.fatherName, person.grandfatherName]
    .filter(Boolean)
    .join(" ");
  const dateLocale = i18n.language === "am" ? "am-ET-u-ca-gregory" : "en-US";
  const joinDate = new Date(`${member.joinDate}T00:00:00`).toLocaleDateString(
    dateLocale,
    { month: "short", year: "numeric" },
  );
  const role = i18n.t(memberRoleTranslationKeys[member.role]);

  return {
    id: member.membershipId,
    name,
    tenantId,
    avatarUri: person.avatarUri,
    details: i18n.t(
      translateKey(
        en.edir.memberstsx.memberListDetails,
        "edir.memberstsx.memberListDetails",
      ),
      {
        memberNumber: member.memberNumber,
        role,
        joinDate,
      },
    ),
    searchText: [
      person.givenName,
      person.fatherName,
      person.grandfatherName,
      member.memberNumber,
      member.role,
      member.joinDate,
    ]
      .filter(Boolean)
      .join(" "),
    onPress: canOpenDetail
      ? () =>
          router.push({
            pathname: "/edir/member/[membershipId]",
            params: { membershipId: member.membershipId },
          })
      : undefined,
  };
}

function MemberRow({
  item,
  status,
  first,
  last,
}: {
  item: WorkspaceMemberListItem;
  status: string;
  first: boolean;
  last: boolean;
}) {
  const { colors } = useTheme();
  const active = status === "ACTIVE";
  const content = (
    <>
      <MemberAvatar
        name={item.name ?? ""}
        tenantId={item.tenantId ?? ""}
        avatarUri={item.avatarUri}
        size={32}
      />
      <View style={rowStyles.copy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[rowStyles.name, { color: colors.onSurface }]}
        >
          {item.name}
        </Text>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[rowStyles.details, { color: colors.onSurfaceVariant }]}
        >
          {item.details}
        </Text>
      </View>
      <Pill
        label={i18n.t(
          translateKey(
            active ? en.edir.memberstsx.active : en.edir.memberstsx.inactive,
          ),
        )}
        tone={active ? "success" : "neutral"}
      />
    </>
  );
  const style = [
    rowStyles.row,
    {
      backgroundColor: colors.surface,
      borderColor: colors.outlineVariant,
    },
    !first && rowStyles.squareTop,
    !last && rowStyles.squareBottom,
  ];
  return item.onPress ? (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={item.name}
      onPress={item.onPress}
      style={style}
    >
      <View style={rowStyles.inner}>{content}</View>
    </TouchableOpacity>
  ) : (
    <View style={style}>
      <View style={rowStyles.inner}>{content}</View>
    </View>
  );
}

const rowStyles = StyleSheet.create({
  row: {
    borderWidth: 1,
    borderRadius: 16,
    marginTop: -1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inner: { flexDirection: "row", alignItems: "center", gap: 10 },
  squareTop: { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  squareBottom: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  details: { fontSize: scale(10.5), lineHeight: scale(14) },
  fab: {
    position: "absolute",
    right: 16,
    bottom: 20,
    minHeight: 48,
    borderRadius: 16,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  fabText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
});

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

export function Members({
  data,
  tenantId,
  registerImportMembersAction,
}: {
  data: EdirData;
  tenantId: string;
  registerImportMembersAction?: (onPress?: () => void) => void;
}) {
  const { t } = useTranslation();
  const localizedText = (value: string, keyPath?: string) =>
    t(translateKey(value, keyPath));
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [criteria, setCriteria] = useState<{
    search: string;
    status: "ALL" | "ACTIVE" | "INACTIVE";
  }>({ search: "", status: "ALL" });
  const queryClient = useQueryClient();
  const signedInRole = useTenantStore((state) => state.tenant?.role);
  const isChairperson = signedInRole?.toUpperCase() === "CHAIRPERSON";
  const isMember = signedInRole?.toUpperCase() === "MEMBER";
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const workspaceId = data.workspace?.workspaceId;
  const capacity = data.members?.capacity;
  const atCapacity =
    capacity?.maximum != null && capacity.activeCount >= capacity.maximum;
  const canRegisterMember = Boolean(
    data.workspace?.status === "ACTIVE" &&
    data.actions?.register &&
    (data.actions.findPerson || data.actions.createPerson) &&
    !atCapacity,
  );
  const canImport = Boolean(
    isChairperson &&
    data.actions?.importHouseholds &&
    data.workspace?.status === "ACTIVE" &&
    data.actions?.register &&
    (data.actions.findPerson || data.actions.createPerson) &&
    !atCapacity,
  );
  const { colors } = useTheme();
  const openImport = () => {
    if (!canImport || !data.workspace) return;
    router.push("/edir/import-members");
  };
  const query = useQuery({
    queryKey: [
      "edir-members",
      tenantId,
      workspaceId,
      criteria?.search,
      criteria?.status,
      page,
      pageSize,
    ],
    queryFn: () =>
      loadMembershipDirectoryPage(
        tenantId,
        workspaceId!,
        page,
        pageSize,
        criteria.search,
        criteria.status === "ALL" ? undefined : criteria.status,
      ),
    enabled: Boolean(tenantId && workspaceId && data.actions?.readMembers),
    retry: false,
  });
  // Chip counts: one 1-row page per status, read for its totalCount.
  const countQueries = useQueries({
    queries: (["ALL", "ACTIVE", "INACTIVE"] as StatusFilter[]).map(
      (status) => ({
        queryKey: ["edir-members", tenantId, workspaceId, "count", status],
        queryFn: () =>
          loadMembershipDirectoryPage(
            tenantId,
            workspaceId!,
            1,
            1,
            undefined,
            status === "ALL" ? undefined : status,
          ),
        enabled: Boolean(tenantId && workspaceId && data.actions?.readMembers),
        retry: false,
      }),
    ),
  });
  const counts = countQueries.map((count) => count.data?.totalCount);

  const openImportRef = useRef(openImport);
  openImportRef.current = openImport;
  const triggerImport = useCallback(() => openImportRef.current(), []);
  useEffect(() => {
    registerImportMembersAction?.(canImport ? triggerImport : undefined);
    return () => registerImportMembersAction?.(undefined);
  }, [canImport, registerImportMembersAction, triggerImport]);

  const memberships = query.data?.memberships ?? [];
  const statusById = new Map(
    memberships.map((member) => [member.membershipId, member.status]),
  );
  const members = memberships.map((member) =>
    mapMember(member, tenantId, !isMember),
  );
  if (!data.actions?.readMembers) {
    return (
      <View style={{ flex: 1, gap: 8, padding: 16 }}>
        <Text style={{ color: colors.onSurface }}>
          {localizedText(
            en.edir.memberstsx.membershipAccessUnavailable,
            "edir.memberstsx.membershipAccessUnavailable",
          )}
        </Text>
        <Text style={[styles.body, { color: colors.onSurfaceVariant }]}>
          {localizedText(
            en.edir.memberstsx
              .contactYourOrganizationAdministratorToRequestAccessToMembershipRecords,
            "edir.memberstsx.contactYourOrganizationAdministratorToRequestAccessToMembershipRecords",
          )}
        </Text>
      </View>
    );
  }

  const statusChips = (
    <Chips<StatusFilter>
      value={criteria.status}
      onChange={(status) => {
        setPage(1);
        setCriteria((current) => ({ ...current, status }));
      }}
      options={(
        [
          ["ALL", en.common.all],
          ["ACTIVE", en.edir.memberstsx.active],
          ["INACTIVE", en.edir.memberstsx.inactive],
        ] as [StatusFilter, string][]
      ).map(([value, label], index) => ({
        value,
        label:
          typeof counts[index] === "number"
            ? `${t(translateKey(label))} · ${counts[index]}`
            : t(translateKey(label)),
      }))}
    />
  );

  return (
    <View style={{ flex: 1 }}>
      <SearchableFilterListScreen
        items={members}
        totalCount={query.data?.totalCount ?? members.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        collapsible={false}
        compactToolbar
        hideCountSummary
        showFilterButton={false}
        toolbarActions={statusChips}
        itemGap={0}
        refreshing={query.isRefetching}
        onRefresh={() => void query.refetch()}
        renderItem={(item, index, count) => (
          <MemberRow
            item={item}
            status={statusById.get(item.id) ?? "ACTIVE"}
            first={index === 0}
            last={index === count - 1}
          />
        )}
        onPageSizeChange={(nextPageSize: SetStateAction<number>) => {
          setPageSize(nextPageSize);
          setPage(1);
        }}
        loading={query.isFetching}
        error={
          query.isError && !query.data
            ? localizedText(
                en.edir.memberstsx.couldNotLoadTheMembershipRegister,
                "edir.memberstsx.couldNotLoadTheMembershipRegister",
              )
            : undefined
        }
        onRetry={() => void query.refetch()}
        title={localizedText(en.more.members.title, "more.members.title")}
        itemLabel={localizedText(en.more.members.title, "more.members.title")}
        searchPlaceholder={localizedText(
          en.members.searchByMemberNameOrNumber,
          "members.searchByMemberNameOrNumber",
        )}
        searchAccessibilityLabel={localizedText(
          en.edir.memberstsx.searchEdirMembers,
          "edir.memberstsx.searchEdirMembers",
        )}
        filterLabel={localizedText(
          en.edir.memberstsx.membershipStatus,
          "edir.memberstsx.membershipStatus",
        )}
        filterOptions={[
          {
            value: "ACTIVE",
            label: localizedText(
              en.edir.memberstsx.active,
              "edir.memberstsx.active",
            ),
          },
          {
            value: "INACTIVE",
            label: localizedText(
              en.edir.memberstsx.inactive,
              "edir.memberstsx.inactive",
            ),
          },
        ]}
        onSearch={(search: string) => {
          setPage(1);
          // Status comes from the chips; the search box only sets the text.
          setCriteria((current) => ({ ...current, search: search.trim() }));
        }}
        defaultPageSize={10}
        allFilterLabel={localizedText(en.common.all, "common.all")}
        noResultsMessage={localizedText(
          en.members.noMembersMatchTheseFilters,
          "members.noMembersMatchTheseFilters",
        )}
        searchPromptTitle={localizedText(
          en.members.searchTheMemberRegister,
          "members.searchTheMemberRegister",
        )}
        searchPromptDescription={localizedText(
          en.members.searchByMemberNameOrNumberOrOpenFiltersToChooseAStatus,
          "members.searchByMemberNameOrNumberOrOpenFiltersToChooseAStatus",
        )}
        searchLoadingMessage={localizedText(
          en.members.searchingMembers,
          "members.searchingMembers",
        )}
        filterSheetTitle={localizedText(
          en.members.filterBy,
          "members.filterBy",
        )}
        pageSizeLabel={localizedText(
          en.members.membersPerPage,
          "members.membersPerPage",
        )}
        clearSearchAccessibilityLabel={localizedText(
          en.members.clearMemberSearch,
          "members.clearMemberSearch",
        )}
        emptyTitle={localizedText(
          en.members.noMembersYet,
          "members.noMembersYet",
        )}
        emptyMessage={localizedText(
          en.edir.memberstsx.addTheFirstMemberToBeginYourEdirRegister,
          "edir.memberstsx.addTheFirstMemberToBeginYourEdirRegister",
        )}
      />
      {canRegisterMember ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(translateKey(en.members.addMember))}
          onPress={() => router.push("/edir/add-member")}
          style={[rowStyles.fab, { backgroundColor: colors.primary }]}
        >
          <UserPlus size={20} color={colors.onPrimary} />
          <Text
            disableTranslation
            style={[rowStyles.fabText, { color: colors.onPrimary }]}
          >
            {t(translateKey(en.members.addMember))}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
