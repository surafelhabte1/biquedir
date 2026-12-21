import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { WorkspaceMemberCard } from "@/src/components/common/workspace-components";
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
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";
import { ChevronDown, ChevronUp, SlidersHorizontal } from "lucide-react-native";
import { Checkbox, useTheme } from "react-native-paper";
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

function ImportSourceAccordion({
  source,
  sourceCycle,
  sourceFilter,
  expanded,
  onToggle,
  onSourceFilterChange,
  onChangeSource,
  children,
}: {
  source?: MemberImportSource;
  sourceCycle?: EqubCycle;
  sourceFilter: SourceFilter;
  expanded: boolean;
  onToggle: () => void;
  onSourceFilterChange: (filter: SourceFilter) => void;
  onChangeSource?: () => void;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const sourceTypeLabel = source
    ? i18n.t(
        translateKey(
          source.kind === "CYCLE"
            ? en.equb.members.previousClosedCycle
            : en.equb.members.otherOrganization,
        ),
      )
    : i18n.t(translateKey(en.equb.members.importSourceType));
  const sourceDescription = source
    ? source.kind === "CYCLE"
      ? `${source.name} · ${source.details}`
      : `${source.name}${sourceCycle ? ` · ${sourceCycle.name}` : ""}`
    : i18n.t(
        translateKey(
          sourceFilter === "ALL"
            ? en.equb.members.allImportSources
            : sourceFilter === "CYCLE"
              ? en.equb.members.previousClosedCycle
              : en.equb.members.otherOrganization,
        ),
      );
  const filters: { value: SourceFilter; label: string }[] = [
    {
      value: "ALL",
      label: i18n.t(translateKey(en.equb.members.allImportSources)),
    },
    {
      value: "CYCLE",
      label: i18n.t(translateKey(en.equb.members.previousClosedCycle)),
    },
    {
      value: "ORGANIZATION",
      label: i18n.t(translateKey(en.equb.members.otherOrganization)),
    },
  ];

  return (
    <View
      style={{
        flex: expanded && !source ? 1 : undefined,
        marginHorizontal: 16,
        marginTop: 8,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
        borderRadius: 12,
        backgroundColor: colors.surface,
        overflow: "hidden",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={{
          minHeight: 54,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingHorizontal: 12,
          paddingVertical: 8,
        }}
      >
        <SlidersHorizontal size={18} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text
            disableTranslation
            style={{ color: colors.onSurface, fontSize: 13 }}
            numberOfLines={1}
          >
            {sourceTypeLabel}
          </Text>
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: 11 }}
            numberOfLines={1}
          >
            {sourceDescription}
          </Text>
        </View>
        {expanded ? (
          <ChevronUp size={18} color={colors.onSurfaceVariant} />
        ) : (
          <ChevronDown size={18} color={colors.onSurfaceVariant} />
        )}
      </Pressable>
      {expanded ? (
        <View
          style={{
            flex: source ? undefined : 1,
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
          }}
        >
          {source ? (
            <View style={{ padding: 10, gap: 8 }}>
              <Button
                title={translateKey(en.equb.members.changeImportSource)}
                mode={buttonMode.OUTLINE}
                textColor={colors.primary}
                onPress={() => onChangeSource?.()}
                style={{ marginBottom: 0 }}
              />
              <Text
                style={{
                  color: colors.onSurfaceVariant,
                  fontSize: scale(12),
                  textAlign: "center",
                }}
              >
                {translateKey(en.equb.members.importMemberDefaults)}
              </Text>
            </View>
          ) : (
            <>
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 8,
                  padding: 10,
                }}
              >
                {filters.map((filter) => {
                  const selected = sourceFilter === filter.value;
                  return (
                    <Pressable
                      key={filter.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => onSourceFilterChange(filter.value)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 16,
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.outline,
                        backgroundColor: selected
                          ? colors.secondaryContainer
                          : colors.surface,
                      }}
                    >
                      <Text
                        disableTranslation
                        style={{
                          color: selected
                            ? colors.primary
                            : colors.onSurfaceVariant,
                          fontSize: scale(12),
                        }}
                      >
                        {filter.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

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
  const [sourceAccordionExpanded, setSourceAccordionExpanded] = useState(true);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isImporting, setIsImporting] = useState(false);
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
    setSourceAccordionExpanded(false);
    setSelectedUserIds(new Set());
    setPage(1);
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
    return (
      <View style={{ flex: 1 }}>
        <ImportSourceAccordion
          sourceFilter={sourceFilter}
          expanded={sourceAccordionExpanded}
          onToggle={() => setSourceAccordionExpanded((expanded) => !expanded)}
          onSourceFilterChange={(filter) => {
            setSourceFilter(filter);
            setPage(1);
          }}
        >
          <SearchableFilterListScreen
            items={visibleSourceItems}
            totalCount={visibleSourceItems.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            clientSidePagination
            loading={sourcesQuery.isLoading}
            error={
              sourcesQuery.error
                ? getErrorMessage(
                    sourcesQuery.error,
                    translateKey(en.equb.members.couldNotLoadImportSources),
                  )
                : undefined
            }
            onRetry={() => void sourcesQuery.refetch()}
            defaultPageSize={10}
            title={translateKey(en.equb.members.selectImportSource)}
            itemLabel={translateKey(en.equb.members.importSources)}
            pageSizeLabel={translateKey(en.members.membersPerPage)}
            searchPlaceholder={translateKey(
              en.equb.members.searchImportSources,
            )}
            searchAccessibilityLabel={translateKey(
              en.equb.members.searchImportSources,
            )}
            filterOptions={[]}
            showFilterButton={false}
            emptyTitle={translateKey(en.equb.members.noImportSources)}
            emptyMessage={translateKey(
              sourceItems.length > 0 && sourceFilter !== "ALL"
                ? en.equb.members.noSourcesMatchFilter
                : en.equb.members.noImportSourcesDescription,
            )}
            noResultsMessage={translateKey(
              en.members.noMembersMatchTheseFilters,
            )}
            renderItem={(item) => (
              <WorkspaceMemberCard
                name={item.name}
                details={item.details}
                onPress={() => chooseSource(item.source)}
              />
            )}
          />
        </ImportSourceAccordion>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ImportSourceAccordion
        source={source}
        sourceCycle={sourceMembersQuery.data?.cycle}
        sourceFilter={sourceFilter}
        expanded={sourceAccordionExpanded}
        onToggle={() => setSourceAccordionExpanded((expanded) => !expanded)}
        onSourceFilterChange={setSourceFilter}
        onChangeSource={() => {
          setSource(undefined);
          setSelectedUserIds(new Set());
          setPage(1);
          setSourceAccordionExpanded(true);
        }}
      />
      <SearchableFilterListScreen
        collapsible
        key={source.id}
        items={memberItems}
        totalCount={memberItems.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(next) => {
          setPageSize(next);
          setPage(1);
        }}
        clientSidePagination
        loading={sourceMembersQuery.isLoading}
        error={
          sourceMembersQuery.error
            ? getErrorMessage(
                sourceMembersQuery.error,
                translateKey(en.equb.members.couldNotLoadSourceMembers),
              )
            : undefined
        }
        onRetry={() => void sourceMembersQuery.refetch()}
        defaultPageSize={10}
        title={translateKey(en.equb.members.selectMembersToImport)}
        itemLabel={translateKey(en.edir.members)}
        pageSizeLabel={translateKey(en.members.membersPerPage)}
        searchPlaceholder={translateKey(
          en.equb.members.searchNamePhoneOrPosition,
        )}
        searchAccessibilityLabel={translateKey(
          en.equb.members.searchNamePhoneOrPosition,
        )}
        emptyTitle={translateKey(en.equb.members.noSourceMembers)}
        emptyMessage={
          sourceMembersQuery.data?.cycle
            ? translateKey(en.equb.members.noSourceMembersDescription)
            : translateKey(en.equb.members.noCycleInOrganization)
        }
        noResultsMessage={translateKey(en.members.noMembersMatchTheseFilters)}
        renderItem={(item) => {
          const alreadyImported = existingUserIds.has(item.member.userId);
          const selected = selectedUserIds.has(item.member.userId);
          return (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 16,
              }}
            >
              <Checkbox
                status={selected || alreadyImported ? "checked" : "unchecked"}
                disabled={alreadyImported || !readyForImport || isImporting}
                onPress={() => toggleMember(item.member)}
              />
              <View style={{ flex: 1 }}>
                <WorkspaceMemberCard
                  name={item.name}
                  details={item.details}
                  status={item.status}
                  onPress={
                    alreadyImported
                      ? undefined
                      : () => toggleMember(item.member)
                  }
                  containerStyle={{
                    borderWidth: 1.5,
                    borderColor:
                      selected || alreadyImported
                        ? colors.primary
                        : colors.outline,
                  }}
                />
              </View>
            </View>
          );
        }}
      />
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 10,
          paddingBottom: 12,
          borderTopWidth: 1,
          borderTopColor: colors.outlineVariant,
          gap: 8,
        }}
      >
        <Text
          disableTranslation
          style={{ color: colors.onSurfaceVariant, textAlign: "center" }}
        >
          {i18n.t(translateKey(en.equb.members.importSelectionSummary), {
            selected: selectedMembers.length,
            available: Number.isFinite(capacity)
              ? capacity
              : i18n.t(translateKey(en.equb.members.unlimited)),
          })}
        </Text>
        <Button
          title={translateKey(en.equb.members.importSelectedMembers)}
          onPress={() => void importSelectedMembers()}
          loading={isImporting}
          disabled={!selectedMembers.length || !readyForImport || isImporting}
          style={{ marginBottom: 0 }}
        />
      </View>
    </View>
  );
}
