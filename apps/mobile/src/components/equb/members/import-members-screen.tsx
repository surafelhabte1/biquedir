import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import {
  enrollImportedParticipant,
  useAllParticipants,
  useInvalidateMembers,
  useReadiness,
} from "@/src/components/equb/members/members-data";
import {
  ownPositions,
  type EqubCycle,
  type EqubParticipation,
  type MembersScope,
} from "@/src/components/equb/members/types";
import {
  loadImportSourceMembers,
  loadMemberImportSources,
  type MemberImportSource,
} from "@/src/components/equb/members/import-data";
import {
  formatStatus,
  WorkspaceMessage,
} from "@/src/components/equb/workspace-shared";
import { getErrorMessage } from "@/src/utils/error-message";
import Toast from "@/src/utils/toast";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { Building2, Check, ChevronRight, History } from "lucide-react-native";
import {
  Banner,
  Chips,
  IconTile,
  Pill,
  SearchField,
} from "@/src/components/ui/design-kit";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

type SourceListItem = {
  id: string;
  name: string;
  details: string;
  status: string;
  searchText: string;
  source: MemberImportSource;
};

type MemberListItem = {
  id: string;
  name: string;
  details: string;
  status: string;
  searchText: string;
  member: EqubParticipation;
};

type SourceFilter = "ALL" | "CYCLE" | "ORGANIZATION";

function availableCapacity(
  readiness: {
    positionCount: number;
    maximumPositions?: number;
    participantCount?: number;
    maximumParticipants?: number;
  },
  cycle: EqubCycle,
) {
  const maximumPositions =
    readiness.maximumPositions ?? cycle.snapshot.rules.memberCapacity;
  const positions =
    maximumPositions == null
      ? Number.POSITIVE_INFINITY
      : Math.max(0, maximumPositions - readiness.positionCount);
  const participants =
    readiness.maximumParticipants == null
      ? Number.POSITIVE_INFINITY
      : Math.max(
          0,
          readiness.maximumParticipants - (readiness.participantCount ?? 0),
        );
  return Math.min(positions, participants);
}

function availablePositionNumbers(
  roster: EqubParticipation[],
  maximumPositions: number | null | undefined,
  count: number,
) {
  const occupied = new Set(
    roster
      .filter((member) => member.currentStatus === "ACTIVE")
      .flatMap(ownPositions),
  );
  const positions: number[] = [];

  for (
    let position = 1;
    (maximumPositions == null || position <= maximumPositions) &&
    positions.length < count;
    position += 1
  ) {
    if (!occupied.has(position)) positions.push(position);
  }
  return positions;
}

export function ImportMembersScreen({
  scope,
  cycle,
  workspaceName,
  canReadCycles,
}: {
  scope: MembersScope;
  cycle: EqubCycle;
  workspaceName: string;
  canReadCycles: boolean;
}) {
  const { colors } = useTheme();
  const [source, setSource] = useState<MemberImportSource>();
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("ALL");
  const [sourceSearch, setSourceSearch] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [isImporting, setIsImporting] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const targetRoster = useAllParticipants(scope, true, "ALL");
  const readiness = useReadiness(scope);
  const invalidate = useInvalidateMembers(scope);
  const sourcesQuery = useQuery({
    queryKey: [
      "equb-member-import-sources",
      scope.tenantId,
      scope.workspaceId,
      workspaceName,
      canReadCycles,
    ],
    queryFn: () => loadMemberImportSources(scope, workspaceName, canReadCycles),
    retry: false,
  });
  const sourceMembersQuery = useQuery({
    queryKey: [
      "equb-member-import-source-members",
      scope.tenantId,
      scope.workspaceId,
      source?.id,
    ],
    queryFn: () => {
      if (!source) throw new Error("Choose an import source first.");
      return loadImportSourceMembers(source);
    },
    enabled: Boolean(source),
    retry: false,
  });

  const targetMembers = targetRoster.data ?? [];
  const existingUserIds = new Set(targetMembers.map((member) => member.userId));
  const readyForImport =
    Boolean(targetRoster.data) &&
    Boolean(readiness.data) &&
    !targetRoster.error &&
    !readiness.error;
  const capacity =
    readiness.data && readyForImport
      ? availableCapacity(readiness.data, cycle)
      : 0;
  const members = sourceMembersQuery.data?.members ?? [];
  const selectedMembers = members.filter(
    (member) =>
      selectedUserIds.has(member.userId) && !existingUserIds.has(member.userId),
  );

  const sourceItems: SourceListItem[] = (sourcesQuery.data ?? []).map(
    (item) => ({
      id: item.id,
      name: item.name,
      details:
        item.kind === "CYCLE"
          ? `${i18n.t(translateKey(en.equb.members.previousClosedCycle))} · ${item.details}`
          : `${i18n.t(translateKey(en.equb.members.otherOrganization))} · ${item.details}`,
      status: item.kind,
      searchText: `${item.details} ${
        item.kind === "CYCLE"
          ? i18n.t(translateKey(en.equb.members.previousClosedCycle))
          : i18n.t(translateKey(en.equb.members.otherOrganization))
      }`,
      source: item,
    }),
  );
  const visibleSourceItems = sourceItems.filter(
    (item) => sourceFilter === "ALL" || item.status === sourceFilter,
  );
  const memberItems: MemberListItem[] = members.map((member) => {
    const alreadyImported = existingUserIds.has(member.userId);
    const phone = member.phone?.trim();
    const details = [
      phone || i18n.t(translateKey(en.equb.members.phoneNotSet)),
      `Position ${member.positions ?? member.participationNo}`,
      member.role && member.role !== "Member" ? member.role : undefined,
      alreadyImported
        ? i18n.t(translateKey(en.equb.members.alreadyInCurrentCycle))
        : undefined,
    ]
      .filter(Boolean)
      .join(" · ");

    return {
      id: member.userId,
      name:
        member.personName ??
        i18n.t(translateKey(en.equb.members.nameUnavailable)),
      details,
      status: formatStatus(member.currentStatus),
      searchText: `${member.personName ?? ""} ${member.phone ?? ""} ${member.userId}`,
      member,
    };
  });

  function chooseSource(nextSource: MemberImportSource) {
    setSource(nextSource);
    setSelectedUserIds(new Set());
  }

  function toggleMember(member: EqubParticipation) {
    if (isImporting || !readyForImport || existingUserIds.has(member.userId)) {
      return;
    }

    const isSelected = selectedUserIds.has(member.userId);
    if (!isSelected && selectedUserIds.size >= capacity) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.members.noImportCapacity),
      });
      return;
    }
    setSelectedUserIds((previous) => {
      const next = new Set(previous);
      if (next.has(member.userId)) next.delete(member.userId);
      else next.add(member.userId);
      return next;
    });
  }

  async function importSelectedMembers() {
    if (!source || !selectedMembers.length || isImporting) return;
    setIsImporting(true);
    let importedCount = 0;
    let failedMember: EqubParticipation | undefined;
    let importError: unknown;
    let allMembersImported = false;
    const importedUserIds = new Set<string>();

    try {
      const [rosterResult, readinessResult] = await Promise.all([
        targetRoster.refetch(),
        readiness.refetch(),
      ]);
      if (rosterResult.error) throw rosterResult.error;
      if (readinessResult.error) throw readinessResult.error;
      if (!rosterResult.data || !readinessResult.data) {
        throw new Error(
          translateKey(en.equb.members.couldNotVerifyImportCapacity),
        );
      }

      const currentRoster = rosterResult.data;
      const currentUserIds = new Set(
        currentRoster.map((member) => member.userId),
      );
      const candidates = members.filter(
        (member) =>
          selectedUserIds.has(member.userId) &&
          !currentUserIds.has(member.userId),
      );
      const currentCapacity = availableCapacity(readinessResult.data, cycle);

      if (candidates.length !== selectedUserIds.size) {
        setSelectedUserIds((previous) => {
          const next = new Set(previous);
          for (const member of members) {
            if (currentUserIds.has(member.userId)) next.delete(member.userId);
          }
          return next;
        });
      }
      if (!candidates.length) {
        Toast.show({
          type: "error",
          text1: translateKey(en.equb.members.membersAlreadyImported),
        });
        return;
      }
      if (candidates.length > currentCapacity) {
        Toast.show({
          type: "error",
          text1: i18n.t(translateKey(en.equb.members.importCapacityExceeded), {
            count: currentCapacity,
          }),
        });
        return;
      }

      const positions = availablePositionNumbers(
        currentRoster,
        readinessResult.data.maximumPositions ??
          cycle.snapshot.rules.memberCapacity,
        candidates.length,
      );
      if (positions.length !== candidates.length) {
        Toast.show({
          type: "error",
          text1: translateKey(en.equb.members.noImportCapacity),
        });
        return;
      }

      for (let index = 0; index < candidates.length; index += 1) {
        const member = candidates[index];
        failedMember = member;
        await enrollImportedParticipant(scope, {
          userId: member.userId,
          participationNos: [positions[index]],
          positionCount: 1,
          contributionFraction: 1,
        });
        importedCount += 1;
        importedUserIds.add(member.userId);
      }

      allMembersImported = true;
      setSelectedUserIds(new Set());
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.equb.members.importedCount), {
          count: importedCount,
        }),
      });
      await invalidate();
    } catch (error) {
      importError = error;
      const errorMessage = getErrorMessage(
        importError,
        translateKey(
          failedMember
            ? en.common.anErrorOccurred
            : en.equb.members.couldNotImportMembers,
        ),
      );
      if (allMembersImported) {
        Toast.show({
          type: "error",
          text1: translateKey(en.equb.members.importRefreshFailed),
          text2: getErrorMessage(
            importError,
            translateKey(en.equb.members.couldNotImportMembers),
          ),
        });
      } else {
        if (importedCount > 0) {
          try {
            await invalidate();
          } catch (refreshError) {
            Toast.show({
              type: "error",
              text1: translateKey(en.equb.members.importRefreshFailed),
              text2: getErrorMessage(
                refreshError,
                translateKey(en.equb.members.couldNotImportMembers),
              ),
            });
          }
        }
        Toast.show({
          type: "error",
          text1: importedCount
            ? i18n.t(translateKey(en.equb.members.importStoppedCount), {
                count: importedCount,
              })
            : translateKey(en.equb.members.couldNotImportMembers),
          text2: failedMember
            ? `${failedMember.personName ?? failedMember.userId}: ${errorMessage}`
            : errorMessage,
        });
      }
    } finally {
      if (importedUserIds.size) {
        setSelectedUserIds((previous) => {
          const next = new Set(previous);
          for (const userId of importedUserIds) next.delete(userId);
          return next;
        });
      }
      setIsImporting(false);
    }
  }

  if (targetRoster.isError || readiness.isError) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.members.couldNotVerifyImportCapacity)}
        description={getErrorMessage(
          targetRoster.error ?? readiness.error,
          translateKey(en.equb.members.couldNotVerifyImportCapacity),
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => {
              void targetRoster.refetch();
              void readiness.refetch();
            }}
            loading={targetRoster.isFetching || readiness.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  if (targetRoster.isLoading || readiness.isLoading) {
    return (
      <SearchableFilterListScreen
        items={[]}
        totalCount={0}
        page={1}
        pageSize={10}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
        loading
        title={translateKey(en.equb.members.importMembers)}
      />
    );
  }

  if (!source) {
    const sourceQuery = sourceSearch.trim().toLowerCase();
    const pickerItems = sourceQuery
      ? visibleSourceItems.filter((item) =>
          `${item.name} ${item.searchText}`.toLowerCase().includes(sourceQuery),
        )
      : visibleSourceItems;
    const sourceFilters: { value: SourceFilter; label: string }[] = [
      { value: "ALL", label: tr(en.equb.members.allImportSources) },
      { value: "CYCLE", label: tr(en.equb.members.previousClosedCycle) },
      { value: "ORGANIZATION", label: tr(en.equb.members.otherOrganization) },
    ];
    return (
      <View
        style={[importStyles.screen, { backgroundColor: colors.background }]}
      >
        <FlatList
          data={pickerItems}
          keyExtractor={(item) => item.id}
          contentContainerStyle={importStyles.content}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={importStyles.header}>
              <View style={importStyles.pickerIntro}>
                <Text
                  disableTranslation
                  style={[
                    importStyles.pickerTitle,
                    { color: colors.onSurface },
                  ]}
                >
                  {tr(en.equb.members.selectImportSource)}
                </Text>
                <Text
                  disableTranslation
                  style={[
                    importStyles.sourceSub,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {tr(en.equb.members.importMemberDefaults)}
                </Text>
              </View>
              <SearchField
                value={sourceSearch}
                onChangeText={setSourceSearch}
                placeholder={tr(en.equb.members.searchImportSources)}
              />
              <Chips
                options={sourceFilters}
                value={sourceFilter}
                onChange={setSourceFilter}
              />
            </View>
          }
          ListEmptyComponent={
            sourcesQuery.isLoading ? (
              <ActivityIndicator style={importStyles.loading} />
            ) : (
              <View style={importStyles.empty}>
                <Text
                  disableTranslation
                  style={[importStyles.emptyTitle, { color: colors.onSurface }]}
                >
                  {sourcesQuery.error
                    ? getErrorMessage(
                        sourcesQuery.error,
                        translateKey(en.equb.members.couldNotLoadImportSources),
                      )
                    : sourceQuery
                      ? tr(en.members.noMembersMatchTheseFilters)
                      : sourceItems.length > 0 && sourceFilter !== "ALL"
                        ? tr(en.equb.members.noSourcesMatchFilter)
                        : tr(en.equb.members.noImportSourcesDescription)}
                </Text>
                {sourcesQuery.error ? (
                  <Button
                    title={translateKey(en.common.tryAgain)}
                    onPress={() => void sourcesQuery.refetch()}
                    mode={buttonMode.OUTLINE}
                    tranparent
                    textColor={colors.primary}
                    style={{ marginBottom: 0 }}
                  />
                ) : null}
              </View>
            )
          }
          renderItem={({ item, index }) => {
            const first = index === 0;
            const last = index === pickerItems.length - 1;
            const isCycle = item.source.kind === "CYCLE";
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => chooseSource(item.source)}
                android_ripple={{ color: "rgba(0,0,0,0.06)" }}
                style={[
                  importStyles.row,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.outlineVariant,
                    borderTopWidth: first ? 1 : 0,
                    borderTopLeftRadius: first ? 16 : 0,
                    borderTopRightRadius: first ? 16 : 0,
                    borderBottomLeftRadius: last ? 16 : 0,
                    borderBottomRightRadius: last ? 16 : 0,
                    borderBottomWidth: last ? 1 : 0,
                  },
                ]}
              >
                <View
                  style={[
                    importStyles.rowInner,
                    !last && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.outlineVariant,
                    },
                  ]}
                >
                  <IconTile
                    icon={isCycle ? History : Building2}
                    tone="neutral"
                    size={scale(36)}
                  />
                  <View style={importStyles.rowText}>
                    <Text
                      disableTranslation
                      style={[
                        importStyles.eyebrow,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {tr(
                        isCycle
                          ? en.equb.members.previousClosedCycle
                          : en.equb.members.otherOrganization,
                      ).toUpperCase()}
                    </Text>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[importStyles.name, { color: colors.onSurface }]}
                    >
                      {item.name}
                    </Text>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[
                        importStyles.sub,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {item.source.details}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={colors.onSurfaceVariant} />
                </View>
              </Pressable>
            );
          }}
        />
      </View>
    );
  }

  const query = memberSearch.trim().toLowerCase();
  const visibleMembers = query
    ? memberItems.filter((item) =>
        `${item.searchText} ${item.member.positions ?? item.member.participationNo}`
          .toLowerCase()
          .includes(query),
      )
    : memberItems;
  const importable = memberItems.filter(
    (item) => !existingUserIds.has(item.member.userId),
  );
  const allSelected =
    importable.length > 0 &&
    importable
      .slice(0, Number.isFinite(capacity) ? capacity : importable.length)
      .every((item) => selectedUserIds.has(item.member.userId));

  function toggleAll() {
    if (isImporting || !readyForImport) return;
    if (allSelected) {
      setSelectedUserIds(new Set());
      return;
    }
    const limit = Number.isFinite(capacity) ? capacity : importable.length;
    if (importable.length > limit) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.members.noImportCapacity),
      });
    }
    setSelectedUserIds(
      new Set(importable.slice(0, limit).map((item) => item.member.userId)),
    );
  }

  const sourceEyebrow = i18n.t(
    translateKey(
      source.kind === "CYCLE"
        ? en.equb.members.previousClosedCycle
        : en.equb.members.otherOrganization,
    ),
  );
  const sourceCycleName = sourceMembersQuery.data?.cycle?.name;
  const availableLabel = Number.isFinite(capacity)
    ? String(capacity)
    : i18n.t(translateKey(en.equb.members.unlimited));

  return (
    <View style={[importStyles.screen, { backgroundColor: colors.background }]}>
      <FlatList
        data={visibleMembers}
        keyExtractor={(item) => item.id}
        contentContainerStyle={importStyles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={importStyles.header}>
            <View
              style={[
                importStyles.sourceCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              <IconTile
                icon={source.kind === "CYCLE" ? History : Building2}
                tone="neutral"
                size={scale(32)}
              />
              <View style={importStyles.sourceText}>
                <Text
                  disableTranslation
                  style={[
                    importStyles.eyebrow,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {sourceEyebrow.toUpperCase()}
                </Text>
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[importStyles.sourceName, { color: colors.onSurface }]}
                >
                  {source.kind === "CYCLE" || !sourceCycleName
                    ? source.name
                    : `${source.name} · ${sourceCycleName}`}
                </Text>
                <Text
                  disableTranslation
                  numberOfLines={2}
                  style={[
                    importStyles.sourceSub,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {source.details}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                disabled={isImporting}
                onPress={() => {
                  setSource(undefined);
                  setSelectedUserIds(new Set());
                  setMemberSearch("");
                }}
                style={[
                  importStyles.changeSource,
                  { borderColor: colors.primary },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    importStyles.changeSourceText,
                    { color: colors.primary },
                  ]}
                >
                  {i18n.t(translateKey(en.equb.members.changeSource))}
                </Text>
              </Pressable>
            </View>

            <Banner
              compact
              message={i18n.t(
                translateKey(en.equb.members.importMemberDefaults),
              )}
            />

            <SearchField
              value={memberSearch}
              onChangeText={setMemberSearch}
              placeholder={i18n.t(
                translateKey(en.equb.members.searchNamePhoneOrPosition),
              )}
            />

            <View style={importStyles.toolbar}>
              <Text
                disableTranslation
                style={[
                  importStyles.toolbarText,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    importStyles.toolbarStrong,
                    { color: colors.onSurface },
                  ]}
                >
                  {i18n.t(translateKey(en.equb.members.selectedCount), {
                    count: selectedMembers.length,
                  })}
                </Text>
                {` · ${i18n.t(translateKey(en.equb.members.availableCount), {
                  count: availableLabel,
                })}`}
              </Text>
              {importable.length ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={toggleAll}
                  disabled={isImporting || !readyForImport}
                >
                  <Text
                    disableTranslation
                    style={[importStyles.link, { color: colors.primary }]}
                  >
                    {i18n.t(
                      translateKey(
                        allSelected
                          ? en.edir.contributions.clearAll
                          : en.edir.contributions.selectAll,
                      ),
                    )}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          sourceMembersQuery.isLoading ? (
            <ActivityIndicator style={importStyles.loading} />
          ) : (
            <View style={importStyles.empty}>
              <Text
                disableTranslation
                style={[importStyles.emptyTitle, { color: colors.onSurface }]}
              >
                {sourceMembersQuery.error
                  ? getErrorMessage(
                      sourceMembersQuery.error,
                      translateKey(en.equb.members.couldNotLoadSourceMembers),
                    )
                  : query
                    ? i18n.t(
                        translateKey(en.members.noMembersMatchTheseFilters),
                      )
                    : i18n.t(translateKey(en.equb.members.noSourceMembers))}
              </Text>
              {sourceMembersQuery.error ? (
                <Button
                  title={translateKey(en.common.tryAgain)}
                  onPress={() => void sourceMembersQuery.refetch()}
                  mode={buttonMode.OUTLINE}
                  tranparent
                  textColor={colors.primary}
                  style={{ marginBottom: 0 }}
                />
              ) : null}
            </View>
          )
        }
        renderItem={({ item, index }) => {
          const alreadyImported = existingUserIds.has(item.member.userId);
          const selected = selectedUserIds.has(item.member.userId);
          const first = index === 0;
          const last = index === visibleMembers.length - 1;
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{
                checked: selected || alreadyImported,
                disabled: alreadyImported,
              }}
              disabled={alreadyImported || !readyForImport || isImporting}
              onPress={() => toggleMember(item.member)}
              android_ripple={{ color: "rgba(0,0,0,0.06)" }}
              style={[
                importStyles.row,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                  borderTopWidth: first ? 1 : 0,
                  borderTopLeftRadius: first ? 16 : 0,
                  borderTopRightRadius: first ? 16 : 0,
                  borderBottomLeftRadius: last ? 16 : 0,
                  borderBottomRightRadius: last ? 16 : 0,
                  borderBottomWidth: last ? 1 : 0,
                },
              ]}
            >
              <View
                style={[
                  importStyles.rowInner,
                  !last && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.outlineVariant,
                  },
                ]}
              >
                <View
                  style={[
                    importStyles.checkbox,
                    { opacity: alreadyImported ? 0.45 : 1 },
                    {
                      borderColor:
                        selected && !alreadyImported
                          ? colors.primary
                          : colors.outline,
                      backgroundColor:
                        selected && !alreadyImported
                          ? colors.primary
                          : colors.surface,
                    },
                  ]}
                >
                  {selected && !alreadyImported ? (
                    <Check size={14} color={colors.onPrimary} strokeWidth={3} />
                  ) : null}
                </View>
                <View
                  style={[
                    importStyles.avatar,
                    { opacity: alreadyImported ? 0.45 : 1 },
                    { backgroundColor: colors.primaryContainer },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[importStyles.initials, { color: colors.primary }]}
                  >
                    {initialsOf(item.name)}
                  </Text>
                </View>
                <View
                  style={[
                    importStyles.rowText,
                    { opacity: alreadyImported ? 0.45 : 1 },
                  ]}
                >
                  <Text
                    disableTranslation
                    numberOfLines={2}
                    style={[importStyles.name, { color: colors.onSurface }]}
                  >
                    {item.name}
                  </Text>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[
                      importStyles.sub,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {item.member.phone?.trim() ||
                      i18n.t(translateKey(en.equb.members.phoneNotSet))}
                  </Text>
                </View>
                {alreadyImported ? (
                  <Pill
                    label={i18n.t(
                      translateKey(en.equb.members.alreadyInThisCycle),
                    )}
                    tone="neutral"
                  />
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
      <View
        style={[
          importStyles.footer,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.outlineVariant,
          },
        ]}
      >
        <Button
          title={
            selectedMembers.length
              ? i18n.t(translateKey(en.equb.members.importNSelectedMembers), {
                  count: selectedMembers.length,
                })
              : translateKey(en.equb.members.importSelectedMembers)
          }
          onPress={() => void importSelectedMembers()}
          loading={isImporting}
          disabled={!selectedMembers.length || !readyForImport || isImporting}
          style={{ marginBottom: 0 }}
          contentStyle={{ height: 44 }}
          labelStyle={{ fontSize: scale(12.5) }}
        />
      </View>
    </View>
  );
}

function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?"
  );
}

const tr = (key: string) => i18n.t(translateKey(key));

const importStyles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 24 },
  header: { gap: 12, marginBottom: 12 },
  sourceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  sourceText: { flex: 1, minWidth: 0, gap: 1 },
  eyebrow: {
    fontSize: scale(8.5),
    letterSpacing: 0.8,
    fontFamily: "PlusJakartaSansBold",
  },
  sourceName: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  sourceSub: { fontSize: scale(9.5) },
  changeSource: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  changeSourceText: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
  },
  pickerIntro: { gap: 2 },
  pickerTitle: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  link: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  toolbarText: { flex: 1, fontSize: scale(11) },
  toolbarStrong: { fontFamily: "PlusJakartaSansBold" },
  row: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 14,
    overflow: "hidden",
  },
  rowInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: {
    width: scale(36),
    height: scale(36),
    borderRadius: scale(18),
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  sub: { fontSize: scale(10.5) },
  loading: { marginTop: 24 },
  empty: { alignItems: "center", gap: 10, paddingTop: 24 },
  emptyTitle: {
    fontSize: scale(12.5),
    textAlign: "center",
    fontFamily: "PlusJakartaSansSemiBold",
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
