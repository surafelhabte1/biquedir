import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import type { bottomSheetContainerStyleType } from "@/src/components/common/bottom-sheet";
import type { ContributionMember } from "./types";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dimensions, Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { Check } from "lucide-react-native";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { scale } from "react-native-size-matters";

type SelectionItem = {
  id: string;
  name: string;
  status: "SELECTED" | "NOT_SELECTED";
  searchText: string;
  memberNumber: string;
  caption?: string;
};

type SelectableContributionMember = ContributionMember & {
  caption?: string;
};

type MemberSelectionSheetOptions = {
  members: SelectableContributionMember[];
  selectedMembershipIds: string[];
  onConfirm: (membershipIds: string[]) => void;
  confirmButtonLabel?: string;
  onCancel: () => void;
  onClose?: () => void;
  containerStyle?: bottomSheetContainerStyleType;
};

type MemberSelectionListOptions = {
  page: number;
  pageSize: number;
  totalCount: number;
  clientSidePagination?: boolean;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  onSearch?: (search: string) => void;
};

export function openMemberSelectionSheet({
  members,
  selectedMembershipIds,
  onConfirm,
  confirmButtonLabel,
  onCancel,
  onClose,
  containerStyle,
}: MemberSelectionSheetOptions) {
  // The picker hides the close icon; restore it before the caller reopens
  // its own sheet (open merges options into the previous ones).
  const restoreCloseIcon = () =>
    useBottomSheetStore.getState().setBottomSheetProps({ showCloseIcon: true });
  useBottomSheetStore.getState().openBottomSheet({
    showCloseIcon: false,
    // Fit the sheet to its content; only the list scrolls, so the actions stay at the bottom.
    snapPoints: "auto",
    scrollableContent: false,
    children: (
      <PenaltyMemberSelectionScreen
        embedded
        listMaxHeight={Dimensions.get("window").height * 0.5}
        members={members}
        selectedMembershipIds={selectedMembershipIds}
        onConfirm={(membershipIds) => {
          restoreCloseIcon();
          onConfirm(membershipIds);
        }}
        confirmButtonLabel={confirmButtonLabel}
        onCancel={() => {
          restoreCloseIcon();
          onCancel();
        }}
      />
    ),
    onClose,
    containerStyle: containerStyle ?? {
      header: { paddingHorizontal: 10 },
      body: { paddingHorizontal: 10 },
    },
  });
}

export const openPenaltyMemberSelectionSheet = openMemberSelectionSheet;

export function PenaltyMemberSelectionScreen({
  members,
  pinnedMembers = [],
  selectedMembershipIds,
  onSelectionChange,
  onConfirm,
  confirmButtonLabel,
  onCancel,
  singleSelect = false,
  showSelectionActions = true,
  listOptions,
  embedded = false,
  listMaxHeight,
  countInSheetTitle: _countInSheetTitle = false,
}: {
  members: SelectableContributionMember[];
  pinnedMembers?: SelectableContributionMember[];
  selectedMembershipIds: string[];
  onSelectionChange?: (membershipIds: string[]) => void;
  onConfirm?: (membershipIds: string[]) => void;
  confirmButtonLabel?: string;
  onCancel?: () => void;
  singleSelect?: boolean;
  showSelectionActions?: boolean;
  listOptions?: MemberSelectionListOptions;
  embedded?: boolean;
  /** Embedded only: cap the list height and scroll it inside. */
  listMaxHeight?: number;
  /** @deprecated The count now shows in the tabs and count row. */
  countInSheetTitle?: boolean;
}) {
  const { colors, dark } = useTheme();
  const [page, setPage] = useState(1);
  const defaultPageSize = Math.max(10, members.length);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [selectionDraft, setSelectionDraft] = useState(
    singleSelect ? selectedMembershipIds.slice(0, 1) : selectedMembershipIds,
  );
  const selectedMembershipIdsRef = useRef(selectedMembershipIds);
  const selectionIds = onConfirm ? selectionDraft : selectedMembershipIds;
  const confirmButtonText = i18n.t(
    confirmButtonLabel ?? translateKey(en.common.done),
  );
  const [view, setView] = useState<"ALL" | "SELECTED" | "NOT_SELECTED">("ALL");
  const multiSelect = !singleSelect;
  const selectedIds = useMemo(() => new Set(selectionIds), [selectionIds]);
  const availableMembers = useMemo(() => {
    const membersById = new Map(
      pinnedMembers.map((member) => [member.membershipId, member]),
    );
    for (const member of members) {
      membersById.set(member.membershipId, member);
    }
    return [...membersById.values()];
  }, [members, pinnedMembers]);
  const allMembersSelected =
    availableMembers.length > 0 &&
    availableMembers.every((member) => selectedIds.has(member.membershipId));
  const items = useMemo<SelectionItem[]>(
    () =>
      [...availableMembers]
        .sort((left, right) =>
          left.memberNumber.localeCompare(right.memberNumber, undefined, {
            numeric: true,
          }),
        )
        .map((member) => ({
          id: member.membershipId,
          name: member.memberName,
          status: selectedIds.has(member.membershipId)
            ? "SELECTED"
            : "NOT_SELECTED",
          searchText: `${member.memberName} ${member.memberNumber}`,
          memberNumber: member.memberNumber,
          caption: member.caption,
        })),
    [availableMembers, selectedIds],
  );

  const visibleItems = useMemo(
    () =>
      view === "ALL" || singleSelect
        ? items
        : items.filter((item) => item.status === view),
    [items, singleSelect, view],
  );

  useEffect(() => {
    const unchanged =
      selectedMembershipIdsRef.current.length ===
        selectedMembershipIds.length &&
      selectedMembershipIdsRef.current.every(
        (membershipId, index) => membershipId === selectedMembershipIds[index],
      );
    if (unchanged) return;

    selectedMembershipIdsRef.current = [...selectedMembershipIds];
    setSelectionDraft(
      singleSelect ? selectedMembershipIds.slice(0, 1) : selectedMembershipIds,
    );
  }, [selectedMembershipIds, singleSelect]);

  useEffect(() => {
    setPageSize(defaultPageSize);
    setPage(1);
  }, [defaultPageSize]);

  const updateSelection = (membershipIds: string[]) => {
    setPage(1);
    const nextMembershipIds = singleSelect
      ? membershipIds.slice(-1)
      : membershipIds;
    if (onConfirm) {
      setSelectionDraft(nextMembershipIds);
    } else {
      onSelectionChange?.(nextMembershipIds);
    }
  };

  const toggleMember = (membershipId: string) => {
    if (singleSelect) {
      updateSelection(selectedIds.has(membershipId) ? [] : [membershipId]);
      return;
    }

    updateSelection(
      selectedIds.has(membershipId)
        ? selectionIds.filter((id) => id !== membershipId)
        : [...selectionIds, membershipId],
    );
  };

  return (
    <View style={!embedded && styles.screen}>
      {showSelectionActions && availableMembers.length > 0 && multiSelect ? (
        <View style={styles.tabsWrap}>
          <View
            accessibilityRole="tablist"
            style={[
              styles.tabs,
              { backgroundColor: dark ? colors.surfaceVariant : "#E3ECF2" },
            ]}
          >
            {(
              [
                {
                  value: "ALL",
                  label: i18n.t(translateKey(en.edir.contributions.allMembers)),
                },
                {
                  value: "SELECTED",
                  label: i18n.t(
                    translateKey(en.edir.contributions.selectedTab),
                    { count: selectionIds.length },
                  ),
                },
                {
                  value: "NOT_SELECTED",
                  label: i18n.t(
                    translateKey(en.edir.contributions.notSelected),
                  ),
                },
              ] as const
            ).map((tab) => {
              const selected = view === tab.value;
              return (
                <Pressable
                  key={tab.value}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setView(tab.value);
                    setPage(1);
                  }}
                  style={[
                    styles.tab,
                    selected && [
                      styles.tabSelected,
                      { backgroundColor: colors.surface },
                    ],
                  ]}
                >
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[
                      styles.tabText,
                      {
                        color: selected
                          ? colors.primary
                          : colors.onSurfaceVariant,
                        fontFamily: selected
                          ? "PlusJakartaSansBold"
                          : "PlusJakartaSansSemiBold",
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      {showSelectionActions && availableMembers.length > 0 && multiSelect ? (
        <View style={styles.countRow}>
          <Text
            disableTranslation
            style={[styles.countText, { color: colors.onSurfaceVariant }]}
          >
            <Text
              disableTranslation
              style={[styles.countStrong, { color: colors.onSurface }]}
            >
              {selectionIds.length.toLocaleString()}
            </Text>
            {` ${i18n.t(translateKey(en.edir.contributions.ofTotalSelected), {
              total: availableMembers.length.toLocaleString(),
            })}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              updateSelection(
                allMembersSelected
                  ? []
                  : availableMembers.map((member) => member.membershipId),
              )
            }
            style={styles.link}
          >
            <Text
              disableTranslation
              style={[
                styles.linkText,
                { color: allMembersSelected ? colors.error : colors.primary },
              ]}
            >
              {i18n.t(
                translateKey(
                  allMembersSelected
                    ? en.edir.contributions.deselectAllMembers
                    : en.edir.contributions.selectAllMembers,
                ),
              )}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <SearchableFilterListScreen<SelectionItem>
        embedded={embedded}
        items={visibleItems}
        totalCount={listOptions?.totalCount ?? visibleItems.length}
        page={listOptions?.page ?? page}
        pageSize={listOptions?.pageSize ?? pageSize}
        onPageChange={listOptions?.onPageChange ?? setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
          listOptions?.onPageSizeChange?.(size);
        }}
        defaultPageSize={listOptions?.pageSize ?? defaultPageSize}
        clientSidePagination={listOptions?.clientSidePagination ?? true}
        loading={listOptions?.loading}
        error={listOptions?.error}
        onRetry={listOptions?.onRetry}
        onSearch={listOptions?.onSearch}
        collapsible={!singleSelect}
        searchOnly
        itemGap={0}
        listMaxHeight={listMaxHeight}
        showFilterButton={false}
        title={translateKey(
          singleSelect
            ? en.edir.eventsupport.selectAnEdirMember
            : en.edir.contributions.selectMembers,
        )}
        itemLabel={translateKey(
          singleSelect ? en.edir.memberstsx.member : en.edir.members,
        )}
        searchPlaceholder={translateKey(en.edir.searchByNameOrMemberNumber)}
        allFilterValue="ALL"
        allFilterLabel={i18n.t(translateKey(en.edir.contributions.allMembers))}
        emptyTitle={i18n.t(translateKey(en.edir.governance.noActiveMembers))}
        emptyMessage={i18n.t(
          translateKey(en.members.noMembersMatchTheseFilters),
        )}
        noResultsMessage={i18n.t(
          translateKey(en.members.noMembersMatchTheseFilters),
        )}
        renderItem={(item, index, count) => {
          const checked = item.status === "SELECTED";
          const first = index === 0;
          const last = index === count - 1;
          return (
            <Pressable
              accessibilityRole={singleSelect ? "radio" : "checkbox"}
              accessibilityState={{ checked }}
              accessibilityLabel={item.name}
              onPress={() => toggleMember(item.id)}
              style={[
                styles.row,
                {
                  borderColor: colors.outlineVariant,
                  backgroundColor: colors.surface,
                },
                first && styles.rowFirst,
                last && styles.rowLast,
              ]}
            >
              <View
                style={[
                  styles.rowInner,
                  !last && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.outlineVariant,
                  },
                ]}
              >
                <View
                  style={[
                    singleSelect ? styles.radio : styles.checkbox,
                    {
                      borderColor: checked ? colors.primary : colors.outline,
                      backgroundColor:
                        checked && !singleSelect
                          ? colors.primary
                          : "transparent",
                    },
                  ]}
                >
                  {checked ? (
                    singleSelect ? (
                      <View
                        style={[
                          styles.radioDot,
                          { backgroundColor: colors.primary },
                        ]}
                      />
                    ) : (
                      <Check
                        size={13}
                        color={colors.onPrimary}
                        strokeWidth={3}
                      />
                    )
                  ) : null}
                </View>
                <View
                  style={[
                    styles.avatar,
                    {
                      backgroundColor: colors.primaryContainer,
                    },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[styles.avatarText, { color: colors.primary }]}
                  >
                    {initials(item.name)}
                  </Text>
                </View>
                <View style={styles.member}>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[styles.name, { color: colors.onSurface }]}
                  >
                    {item.name}
                  </Text>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[styles.meta, { color: colors.onSurfaceVariant }]}
                  >
                    {i18n.t(
                      translateKey(en.edir.contributions.memberNumberLabel),
                      {
                        number: item.memberNumber,
                      },
                    )}
                    {item.caption ? ` · ${item.caption}` : ""}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        }}
      />
      {onConfirm ? (
        <View
          style={[styles.footer, { borderTopColor: colors.outlineVariant }]}
        >
          {onCancel ? (
            <View style={styles.footerCancel}>
              <Button
                title={translateKey(en.common.cancel)}
                onPress={onCancel}
                mode={buttonMode.OUTLINE}
                textColor={colors.primary}
                style={styles.footerButton}
                contentStyle={styles.footerButtonContent}
                labelStyle={styles.footerButtonLabel}
              />
            </View>
          ) : null}
          <View style={styles.footerItem}>
            <Button
              title={
                singleSelect
                  ? confirmButtonText
                  : i18n.t(translateKey(en.edir.contributions.doneSelected), {
                      label: confirmButtonText,
                      count: selectionIds.length,
                    })
              }
              onPress={() => onConfirm(selectionIds)}
              mode={buttonMode.CONTAINED}
              disabled={singleSelect && selectionIds.length !== 1}
              style={styles.footerButton}
              contentStyle={styles.footerButtonContent}
              labelStyle={styles.footerButtonLabel}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const initials = (name: string) =>
  name
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "?";

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  tabsWrap: { paddingHorizontal: 16, paddingBottom: 10 },
  tabs: { flexDirection: "row", borderRadius: 12, padding: 3, gap: 3 },
  tab: {
    flex: 1,
    minHeight: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  tabSelected: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tabText: { fontSize: scale(11.5) },
  countRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  countText: { fontSize: scale(11.5) },
  countStrong: { fontFamily: "PlusJakartaSansBold" },
  link: { paddingVertical: 4 },
  linkText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  row: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 12,
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  rowLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
  },
  rowInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  member: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  name: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  meta: { fontSize: scale(10.5) },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerItem: { flex: 1 },
  footerCancel: { flex: 0.5 },
  footerButton: { marginBottom: 0 },
  footerButtonContent: { height: 44 },
  footerButtonLabel: { fontSize: scale(13) },
});
