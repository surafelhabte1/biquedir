import {
  SearchableFilterListScreen,
  type WorkspaceMemberListItem,
} from "@/src/components/common/workspace-members";
import type { Membership } from "../../../../../packages/contracts/src/edir";
import type { EdirData } from "./types";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type SetStateAction } from "react";
import { loadMembershipDirectoryPage } from "./data";
import { styles } from "../equb/workspace-shared";
import { Pressable, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { FileUp } from "lucide-react-native";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useTenantStore } from "@/src/store/tenant.store";
import { EdirMemberImport } from "./member-import";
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
    { dateStyle: "medium" },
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

export function Members({
  data,
  tenantId,
}: {
  data: EdirData;
  tenantId: string;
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
    openBottomSheet({
      snapPoints: "auto",
      fitToContents: true,
      keyboardBehavior: "interactive",
      children: (
        <EdirMemberImport
          tenantId={tenantId}
          workspace={data.workspace}
          data={data}
          onClose={closeBottomSheet}
          onImported={(summary) => {
            closeBottomSheet();
            void Promise.all([
              queryClient.invalidateQueries({
                queryKey: ["edir-members", tenantId, workspaceId],
              }),
              queryClient.invalidateQueries({
                queryKey: ["edir-workspace", tenantId],
              }),
            ]);
            Toast.show({
              type: "success",
              text1: t(
                translateKey(
                  en.edir.memberstsx.householdMembersImported,
                  "edir.memberstsx.householdMembersImported",
                ),
                {
                  totalMembers: summary.totalMembers,
                  totalFamilyMembers: summary.totalFamilyMembers,
                },
              ),
            });
          }}
        />
      ),
      containerStyle: {
        body: {
          paddingHorizontal: 0,
        },
        header: {
          paddingHorizontal: 15,
        },
      },
    });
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
  const memberships = query.data?.memberships ?? [];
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

  return (
    <SearchableFilterListScreen
      items={members}
      totalCount={query.data?.totalCount ?? members.length}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      collapsible={true}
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
      onSearch={(search: string, status: string) => {
        const normalizedSearch = search.trim();
        const normalizedStatus =
          status === "ACTIVE" || status === "INACTIVE" ? status : "ALL";
        setPage(1);
        setCriteria({ search: normalizedSearch, status: normalizedStatus });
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
      filterSheetTitle={localizedText(en.members.filterBy, "members.filterBy")}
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
      headerActions={
        canImport ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={localizedText(
              en.edir.memberstsx.importHouseholdMembersFromXlsx,
              "edir.memberstsx.importHouseholdMembersFromXlsx",
            )}
            onPress={openImport}
            style={{
              minHeight: 40,
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              paddingHorizontal: 8,
            }}
          >
            <FileUp size={18} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 11 }}>
              {localizedText(
                en.edir.memberstsx.importXlsx,
                "edir.memberstsx.importXlsx",
              )}
            </Text>
          </Pressable>
        ) : null
      }
    />
  );
}
