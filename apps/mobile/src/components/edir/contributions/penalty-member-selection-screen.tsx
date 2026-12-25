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
import { create } from "zustand";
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

// The sheet title shows the live selection count, which lives in the screen.
const useSheetSelectionCount = create<{ count: number }>(() => ({ count: 0 }));

function SheetSelectionTitle() {
  const count = useSheetSelectionCount((state) => state.count);
  const { colors } = useTheme();
  return (
    <Text
      disableTranslation
      style={[styles.sheetTitle, { color: colors.onSurface }]}
    >
      {i18n.t(translateKey(en.edir.contributions.selectedCount), { count })}
    </Text>
  );
}

export function openMemberSelectionSheet({
  members,
  selectedMembershipIds,
  onConfirm,
  confirmButtonLabel,
  onCancel,
  onClose,
  containerStyle,
}: MemberSelectionSheetOptions) {
  useSheetSelectionCount.setState({ count: selectedMembershipIds.length });
  useBottomSheetStore.getState().openBottomSheet({
    title: <SheetSelectionTitle />,
    // Fit the sheet to its content; only the list scrolls, so the actions stay at the bottom.
    snapPoints: "auto",
    scrollableContent: false,
    children: (
      <PenaltyMemberSelectionScreen
        embedded
        countInSheetTitle
        listMaxHeight={Dimensions.get("window").height * 0.5}
        members={members}
        selectedMembershipIds={selectedMembershipIds}
        onConfirm={onConfirm}
        confirmButtonLabel={confirmButtonLabel}
        onCancel={onCancel}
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
  countInSheetTitle = false,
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
  /** The selection count is shown in the sheet title instead of the toolbar. */
  countInSheetTitle?: boolean;
}) {
  const { colors } = useTheme();
  const [page, setPage] = useState(1);
  const defaultPageSize = Math.max(10, members.length);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [selectionDraft, setSelectionDraft] = useState(
    singleSelect ? selectedMembershipIds.slice(0, 1) : selectedMembershipIds,
  );
  const selectedMembershipIdsRef = useRef(selectedMembershipIds);
  const selectionIds = onConfirm ? selectionDraft : selectedMembershipIds;
  const confirmButtonText = i18n.t(confirmButtonLabel ?? "common.add");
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

  useEffect(() => {
    if (countInSheetTitle) {
      useSheetSelectionCount.setState({ count: selectionIds.length });
    }
  }, [countInSheetTitle, selectionIds.length]);

  return (
    <View style={!embedded && styles.screen}>
      {showSelectionActions && availableMembers.length > 0 && !singleSelect ? (
        <View style={styles.toolbar}>
          <View
            style={[
              styles.toolbarRow,
              countInSheetTitle ? styles.toolbarRowEnd : null,
            ]}
          >
            {countInSheetTitle ? null : (
              <Text
                disableTranslation
                style={[styles.selectedCount, { color: colors.onSurface }]}
              >
                {i18n.t(translateKey(en.edir.contributions.selectedCount), {
                  count: selectionIds.length,
                })}
              </Text>
            )}
            <View style={styles.toolbarLinks}>
              {!allMembersSelected ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={i18n.t(
                    translateKey(en.edir.contributions.selectAllMembers),
                  )}
                  onPress={() =>
                    updateSelection(
                      availableMembers.map((member) => member.membershipId),
                    )
                  }
                  style={styles.link}
                >
                  <Text
                    disableTranslation
                    style={[styles.linkText, { color: colors.primary }]}
                  >
                    {translateKey(en.edir.contributions.selectAll)}
                  </Text>
                </Pressable>
              ) : null}
              {selectionIds.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={i18n.t(
                    translateKey(en.edir.contributions.deselectAllMembers),
                  )}
                  onPress={() => updateSelection([])}
                  style={styles.link}
                >
                  <Text
                    disableTranslation
                    style={[styles.linkText, { color: colors.error }]}
                  >
                    {translateKey(en.edir.contributions.clearAll)}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      ) : null}
      <SearchableFilterListScreen<SelectionItem>
        embedded={embedded}
        items={items}
        totalCount={listOptions?.totalCount ?? items.length}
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
        renderItem={(item) => {
          const checked = item.status === "SELECTED";
          return (
            <Pressable
              accessibilityRole={singleSelect ? "radio" : "checkbox"}
              accessibilityState={{ checked }}
              accessibilityLabel={item.name}
              onPress={() => toggleMember(item.id)}
              style={[
                styles.row,
                {
                  borderColor: checked ? colors.primary : colors.outlineVariant,
                  backgroundColor: checked
                    ? colors.secondaryContainer
                    : colors.surface,
                },
              ]}
            >
              <View
                style={[
                  singleSelect ? styles.radio : styles.checkbox,
                  {
                    borderColor: checked ? colors.primary : colors.outline,
                    backgroundColor:
                      checked && !singleSelect ? colors.primary : "transparent",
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
                    <Check size={13} color={colors.onPrimary} strokeWidth={3} />
                  )
                ) : null}
              </View>
              <View
                style={[
                  styles.avatar,
                  {
                    backgroundColor: checked
                      ? colors.primary
                      : colors.primaryContainer,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    styles.avatarText,
                    { color: checked ? colors.onPrimary : colors.primary },
                  ]}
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
                  #{item.memberNumber}
                  {item.caption ? ` · ${item.caption}` : ""}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
      {onConfirm ? (
        <View
          style={[styles.footer, { borderTopColor: colors.outlineVariant }]}
        >
          <View style={styles.footerItem}>
            <Button
              title={`${confirmButtonText} (${selectionIds.length})`}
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
  toolbar: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
  },
  toolbarRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  toolbarRowEnd: { justifyContent: "flex-end" },
  sheetTitle: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
  selectedCount: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  toolbarLinks: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  link: { paddingVertical: 4 },
  linkText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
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
    width: 32,
    height: 32,
    borderRadius: 16,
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
  footerButton: { marginBottom: 0 },
  footerButtonContent: { height: 44 },
  footerButtonLabel: { fontSize: scale(13) },
});
