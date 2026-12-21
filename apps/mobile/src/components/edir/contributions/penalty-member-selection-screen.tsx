import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import type { bottomSheetContainerStyleType } from "@/src/components/common/bottom-sheet";
import type { ContributionMember } from "./types";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Checkbox, useTheme } from "react-native-paper";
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
  useBottomSheetStore.getState().openBottomSheet({
    title: translateKey(en.edir.contributions.selectMembers),
    snapPoints: ["85%"],
    scrollableContent: false,
    children: (
      <PenaltyMemberSelectionScreen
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
}) {
  const { colors } = useTheme();
  const [page, setPage] = useState(1);
  const defaultPageSize = Math.max(10, members.length);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [filterValue, setFilterValue] = useState("ALL");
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
  const filteredItems = useMemo(
    () =>
      singleSelect || filterValue === "ALL"
        ? items
        : items.filter((item) => item.status === filterValue),
    [filterValue, items, singleSelect],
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

  const filterOptions = [
    {
      value: "ALL",
      label: translateKey(en.edir.contributions.allMembers),
    },
    {
      value: "SELECTED",
      label: translateKey(en.edir.contributions.selected),
    },
    {
      value: "NOT_SELECTED",
      label: translateKey(en.edir.contributions.notSelected),
    },
  ];

  return (
    <View style={!embedded && styles.screen}>
      {showSelectionActions && availableMembers.length > 0 && !singleSelect ? (
        <>
          <View style={styles.selectionActions}>
            {!allMembersSelected ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  updateSelection(
                    availableMembers.map((member) => member.membershipId),
                  )
                }
              >
                <Text
                  disableTranslation
                  style={{
                    color: colors.primary,
                    fontFamily: "PlusJakartaSansSemiBold",
                  }}
                >
                  {translateKey(en.edir.contributions.selectAllMembers)}
                </Text>
              </Pressable>
            ) : null}
            {selectionIds.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => updateSelection([])}
              >
                <Text
                  disableTranslation
                  style={{
                    color: colors.primary,
                    fontFamily: "PlusJakartaSansSemiBold",
                  }}
                >
                  {translateKey(en.edir.contributions.deselectAllMembers)}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.filterActions}>
            {filterOptions.map((option) => {
              const active = filterValue === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setFilterValue(option.value);
                    setPage(1);
                  }}
                  style={[
                    styles.filterOption,
                    {
                      backgroundColor: active
                        ? colors.primaryContainer
                        : colors.surface,
                      borderColor: active ? colors.primary : colors.outline,
                    },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={{
                      color: active ? colors.primary : colors.onSurfaceVariant,
                      fontFamily: "PlusJakartaSansSemiBold",
                      fontSize: scale(12),
                    }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      <SearchableFilterListScreen<SelectionItem>
        embedded={embedded}
        items={filteredItems}
        totalCount={
          listOptions?.totalCount ??
          Math.max(filteredItems.length, items.length)
        }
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
            <View
              style={[
                styles.row,
                {
                  borderColor: checked ? colors.primary : colors.outlineVariant,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <Checkbox
                status={checked ? "checked" : "unchecked"}
                onPress={() => toggleMember(item.id)}
              />
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() => toggleMember(item.id)}
                style={styles.member}
              >
                <Text
                  disableTranslation
                  style={[styles.name, { color: colors.onSurface }]}
                >
                  {item.name}
                </Text>
                <Text
                  disableTranslation
                  style={{ color: colors.onSurfaceVariant }}
                >
                  #{item.memberNumber}
                  {item.caption ? ` · ${item.caption}` : ""}
                </Text>
              </Pressable>
            </View>
          );
        }}
      />
      {onConfirm ? (
        <View style={styles.confirmActions}>
          <Button
            title={`${confirmButtonText} (${selectionIds.length})`}
            onPress={() => onConfirm(selectionIds)}
            mode={buttonMode.CONTAINED}
            disabled={singleSelect && selectionIds.length !== 1}
            style={{ marginBottom: 0 }}
          />
          {onCancel ? (
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              style={styles.cancelAction}
            >
              <Text
                disableTranslation
                style={{
                  color: colors.primary,
                  fontFamily: "PlusJakartaSansSemiBold",
                }}
              >
                {translateKey(en.common.cancel, "common.cancel")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  selectionActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  filterActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  filterOption: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 4,
    paddingRight: 10,
  },
  member: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontFamily: "PlusJakartaSansSemiBold",
  },
  confirmActions: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 8,
  },
  cancelAction: {
    alignItems: "center",
    paddingVertical: 8,
  },
});
