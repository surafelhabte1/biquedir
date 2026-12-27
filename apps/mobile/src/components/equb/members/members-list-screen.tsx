import { MemberAvatar } from "@/src/components/common/member-avatar";
import Button from "@/src/components/ui/button";
import { Chips, Pill, SearchField } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { router, type Href } from "expo-router";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  UserPlus,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { WorkspaceMessage } from "../workspace-shared";
import { useParticipants } from "./members-data";
import { memberStatus, tr } from "./member-status";
import {
  payoutStatusOptions,
  positionsLabel,
  type EqubCycle,
  type EqubParticipation,
  type MembersScope,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const PAGE_SIZE = 10;

type QuickFilter = "ALL" | "PAID";

export function MembersListScreen({
  scope,
  cycle,
  canRead,
  canReadPersons,
  isMemberView = false,
  onAdd,
  onCountChange,
}: {
  scope: MembersScope;
  cycle: EqubCycle;
  canRead: boolean;
  canReadPersons: boolean;
  /** Members see names and photos only, not contact details. */
  isMemberView?: boolean;
  /** Shown as the floating "Add member" button when set. */
  onAdd?: () => void;
  /** Reports the number of active members, for the screen header. */
  onCountChange?: (count: number) => void;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("ALL");
  const [payoutFilter, setPayoutFilter] = useState("ALL");

  // The list is searched on the server, so wait for typing to pause.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const query = useParticipants(
    scope,
    {
      page,
      pageSize: PAGE_SIZE,
      search,
      // Members who left the cycle are not listed.
      status: "ACTIVE",
      payoutStatus: quickFilter === "PAID" ? "PAID" : payoutFilter,
    },
    canRead,
  );
  // Unfiltered count of active members for the header.
  const activeCountQuery = useParticipants(
    scope,
    { page: 1, pageSize: 1, status: "ACTIVE", payoutStatus: "ALL" },
    canRead,
  );

  const activeCount = activeCountQuery.data?.totalItems;
  useEffect(() => {
    if (activeCount !== undefined) onCountChange?.(activeCount);
  }, [activeCount, onCountChange]);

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

  const items = query.data?.items ?? [];
  const total = query.data?.totalItems ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const restricted = canReadPersons ? "Name unavailable" : "Restricted";

  const quickOptions: { value: QuickFilter; label: string }[] = [
    { value: "ALL", label: tr(en.common.all) },
    { value: "PAID", label: tr(en.equb.members.filterReceivedPayout) },
  ];
  const payoutOptions = [
    { value: "ALL", label: tr(en.common.all) },
    ...payoutStatusOptions.map((option) => ({
      value: option.value,
      label: tr(option.label),
    })),
  ];

  function openPayoutFilter() {
    openBottomSheet({
      title: tr(en.equb.members.payoutStatus),
      snapPoints: "auto",
      showCloseIcon: true,
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20, paddingBottom: 24 },
      },
      content: (
        <View>
          {payoutOptions.map((option) => {
            const selected = option.value === payoutFilter;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  setPayoutFilter(option.value);
                  if (quickFilter === "PAID") setQuickFilter("ALL");
                  setPage(1);
                  closeBottomSheet();
                }}
                style={[
                  styles.option,
                  {
                    backgroundColor: selected
                      ? colors.primaryContainer
                      : "transparent",
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    styles.optionText,
                    {
                      color: selected ? colors.primary : colors.onSurface,
                      fontFamily: selected
                        ? "PlusJakartaSansBold"
                        : "PlusJakartaSansMedium",
                    },
                  ]}
                >
                  {option.label}
                </Text>
                {selected ? (
                  <Check size={16} color={colors.primary} strokeWidth={2.5} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ),
    });
  }

  const header = (
    <View style={styles.header}>
      <View style={styles.searchRow}>
        <SearchField
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder={tr(en.equb.members.searchNamePhoneOrPosition)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr(en.equb.members.payoutStatus)}
          onPress={openPayoutFilter}
          android_ripple={{ color: "rgba(8, 126, 164, 0.12)" }}
          style={[
            styles.filterButton,
            {
              backgroundColor: colors.surface,
              borderColor:
                payoutFilter === "ALL" ? colors.outline : colors.primary,
            },
          ]}
        >
          <SlidersHorizontal size={18} color={colors.onSurface} />
          {payoutFilter !== "ALL" ? (
            <View
              style={[styles.filterDot, { backgroundColor: colors.primary }]}
            />
          ) : null}
        </Pressable>
      </View>

      <Chips
        options={quickOptions}
        value={quickFilter}
        onChange={(next) => {
          setQuickFilter(next);
          setPage(1);
        }}
      />
    </View>
  );

  const emptyState = query.isLoading ? (
    <ActivityIndicator style={styles.loading} />
  ) : query.error && !query.data ? (
    <View style={styles.empty}>
      <Text
        disableTranslation
        style={[styles.emptyText, { color: colors.onSurfaceVariant }]}
      >
        {tr(en.equb.members.weCouldNotLoadEqubMembers)}
      </Text>
      <Button
        title={translateKey(en.common.tryAgain)}
        onPress={() => void query.refetch()}
        style={styles.retry}
      />
    </View>
  ) : (
    <View style={styles.empty}>
      <Text
        disableTranslation
        style={[styles.emptyTitle, { color: colors.onSurface }]}
      >
        {search || quickFilter !== "ALL" || payoutFilter !== "ALL"
          ? tr(en.members.noMembersMatchTheseFilters)
          : tr(en.members.noMembersYet)}
      </Text>
      {!search && quickFilter === "ALL" && payoutFilter === "ALL" ? (
        <Text
          disableTranslation
          style={[styles.emptyText, { color: colors.onSurfaceVariant }]}
        >
          {cycle.lifecycleStatus === "READY"
            ? "Add a member and assign one or more numbers in this cycle."
            : "No numbers have been enrolled in this cycle."}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <FlatList
        data={items.length ? [items] : []}
        keyExtractor={() => "members"}
        contentContainerStyle={[
          styles.content,
          onAdd ? { paddingBottom: 80 } : null,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isLoading}
            onRefresh={() => {
              void query.refetch();
              void activeCountQuery.refetch();
            }}
          />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={emptyState}
        renderItem={({ item: rows }) => (
          <View
            style={[
              styles.listCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            {rows.map((member, index) => (
              <MemberRow
                key={member.cycleParticipationId}
                member={member}
                tenantId={scope.tenantId}
                restricted={restricted}
                hideContact={isMemberView}
                last={index === rows.length - 1}
              />
            ))}
          </View>
        )}
        ListFooterComponent={
          total > 0 ? (
            <View style={styles.pager}>
              <Text
                disableTranslation
                style={[styles.pagerText, { color: colors.onSurfaceVariant }]}
              >
                {tr(en.equb.members.pageRange, { from, to, total })}
              </Text>
              <View style={styles.pagerButtons}>
                <PageButton
                  icon="prev"
                  disabled={page <= 1}
                  onPress={() => setPage((current) => current - 1)}
                />
                <PageButton
                  icon="next"
                  disabled={page >= lastPage}
                  onPress={() => setPage((current) => current + 1)}
                />
              </View>
            </View>
          ) : undefined
        }
      />
      {onAdd ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr(en.equb.members.addMember)}
          onPress={onAdd}
          android_ripple={{ color: "rgba(255,255,255,0.18)" }}
          style={[styles.fab, { backgroundColor: colors.primary }]}
        >
          <UserPlus size={18} color={colors.onPrimary} />
          <Text
            disableTranslation
            style={[styles.fabLabel, { color: colors.onPrimary }]}
          >
            {tr(en.equb.members.addMember)}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function MemberRow({
  member,
  tenantId,
  restricted,
  last,
  hideContact,
}: {
  member: EqubParticipation;
  tenantId: string;
  restricted: string;
  last: boolean;
  hideContact: boolean;
}) {
  // Solid blue initials when there is no photo, like the round screen.
  const { colors, dark } = useTheme();
  const name = member.personName ?? restricted;
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?";
  const role = member.role && member.role !== "Member" ? member.role : "";
  const subtitle = [
    `#${positionsLabel(member)}`,
    role || (hideContact ? "" : member.phone),
  ]
    .filter(Boolean)
    .join(" · ");
  const status = memberStatus(member);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={() =>
        router.push(`/equb/member/${member.cycleParticipationId}` as Href)
      }
      android_ripple={{ color: "rgba(0,0,0,0.06)" }}
      style={[
        styles.row,
        !last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.outlineVariant,
        },
      ]}
    >
      {member.avatarUri ? (
        <MemberAvatar
          name={name}
          tenantId={tenantId}
          avatarUri={member.avatarUri}
          size={scale(34)}
        />
      ) : (
        <View
          style={[
            styles.avatar,
            { backgroundColor: dark ? "#2B6CB0" : "#5691E8" },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.initials, { color: "#FFFFFF" }]}
          >
            {initials}
          </Text>
        </View>
      )}
      <View style={styles.rowText}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.rowName, { color: colors.onSurface }]}
        >
          {name}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.rowSub, { color: colors.onSurfaceVariant }]}
        >
          {subtitle}
        </Text>
      </View>
      <Pill label={status.label} tone={status.tone} />
    </Pressable>
  );
}

function PageButton({
  icon,
  disabled,
  onPress,
}: {
  icon: "prev" | "next";
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const Icon = icon === "prev" ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={icon === "prev" ? "Previous page" : "Next page"}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: "rgba(0,0,0,0.06)" }}
      style={[
        styles.pageButton,
        {
          backgroundColor: colors.surface,
          borderColor: colors.outlineVariant,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Icon size={16} color={colors.onSurface} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 16,
  },
  header: { gap: 8, marginBottom: 8 },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  filterButton: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  filterDot: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  listCard: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  avatar: {
    width: scale(34),
    height: scale(34),
    borderRadius: scale(17),
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowName: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  rowSub: { fontSize: scale(10.5) },
  pager: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
  },
  pagerText: { fontSize: scale(11) },
  pagerButtons: { flexDirection: "row", gap: 8 },
  pageButton: {
    width: 32,
    height: 32,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  optionText: { fontSize: scale(12.5) },
  loading: { marginTop: 32 },
  empty: { alignItems: "center", gap: 6, paddingTop: 40 },
  emptyTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "center",
  },
  emptyText: { fontSize: scale(11.5), textAlign: "center" },
  retry: { marginTop: 8, marginBottom: 0, alignSelf: "center" },
  fab: {
    position: "absolute",
    right: 16,
    bottom: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 50,
    paddingHorizontal: 20,
    borderRadius: 16,
    overflow: "hidden",
    elevation: 4,
    shadowColor: "#087EA4",
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  fabLabel: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
});
