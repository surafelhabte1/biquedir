import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { CalendarDays, X } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import { Text } from "@/src/components/ui/text";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { statusColors as lightStatusColors } from "@/src/themes/light-theme";
import { statusColors as darkStatusColors } from "@/src/themes/dark-theme";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useMemberContributionScheduleStore } from "@/src/store/member-contribution-schedule.store";
import { ContributionTabs, type ContributionTab } from "./contribution-tabs";
import type { MemberContributionRouteContext } from "./member-contribution-route-shell";
import { MemberContributionRow } from "./member-contribution-row";
import {
  formatDate,
  formatEtb,
  matchesPaymentStatusFilter,
  pendingRequestsByObligation,
  paymentStatusFor,
  paymentStatusOptions,
  type Obligation,
  type PaymentStatus,
} from "./types";
import { openMemberContributionObligation } from "./contribution-routes";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

type MemberObligationItem = {
  id: string;
  name: string;
  status: PaymentStatus;
  searchText: string;
  obligation: Obligation;
};

function ContributionScheduleCards({
  schedules,
  onDismiss,
}: {
  schedules: MemberContributionRouteContext["data"]["schedules"];
  onDismiss: (workspaceId: string) => void;
}) {
  const { colors, dark } = useTheme();
  const warning = (dark ? darkStatusColors : lightStatusColors).warning;
  const upcomingSchedules = schedules.filter(
    (schedule) => schedule.nextContributionDate,
  );
  if (!upcomingSchedules.length) return null;

  return (
    <View style={styles.scheduleCards}>
      {upcomingSchedules.map((schedule) => (
        <View
          key={schedule.workspaceId}
          style={[
            styles.scheduleCard,
            {
              backgroundColor: `${warning.bgColor}33`,
              borderColor: warning.bgColor,
            },
          ]}
        >
          <View style={styles.scheduleHeading}>
            <CalendarDays size={18} color={warning.textColor} />
            <View style={styles.scheduleTitle}>
              <Text
                disableTranslation
                variant="labelLarge"
                style={{ color: warning.textColor }}
              >
                {i18n.t(
                  translateKey(en.edir.contributions.contributionSchedule),
                )}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={i18n.t(translateKey(en.common.close))}
              hitSlop={8}
              onPress={() => onDismiss(schedule.workspaceId)}
              style={styles.dismissButton}
            >
              <X size={18} color={warning.textColor} />
            </Pressable>
          </View>
          <View style={styles.scheduleValues}>
            <View style={styles.scheduleMetric}>
              <Text
                disableTranslation
                variant="labelSmall"
                style={{ color: colors.onSurfaceVariant }}
              >
                {i18n.t(translateKey(en.edir.memberOverview.nextDueDate))}
              </Text>
              <Text
                disableTranslation
                variant="bodyMedium"
                style={{
                  color: colors.onSurface,
                  fontFamily: "PlusJakartaSansSemiBold",
                }}
              >
                {formatDate(schedule.nextContributionDate)}
              </Text>
            </View>
            <View style={styles.scheduleMetric}>
              <Text
                disableTranslation
                variant="labelSmall"
                style={{ color: colors.onSurfaceVariant }}
              >
                {i18n.t(translateKey(en.edir.contributions.amountEtb))}
              </Text>
              <Text
                disableTranslation
                variant="bodyMedium"
                style={{
                  color: colors.onSurface,
                  fontFamily: "PlusJakartaSansSemiBold",
                }}
              >
                {formatEtb(schedule.amount)}
              </Text>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

function MemberObligationList({
  obligations,
  pending,
  tab,
  loading,
  refreshing,
  onRefresh,
}: {
  obligations: Obligation[];
  pending: ReturnType<typeof pendingRequestsByObligation>;
  tab: ContributionTab;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const isContributionsTab = tab === "contributions";
  const items = useMemo<MemberObligationItem[]>(
    () =>
      obligations.map((obligation) => ({
        id: obligation.obligationId,
        name: obligation.memberName,
        status: paymentStatusFor(obligation, pending),
        searchText: [
          obligation.memberName,
          obligation.memberNumber,
          obligation.workspaceName,
          obligation.reason,
          obligation.dueDate,
        ]
          .filter(Boolean)
          .join(" "),
        obligation,
      })),
    [obligations, pending],
  );

  return (
    <SearchableFilterListScreen<MemberObligationItem>
      items={items}
      totalCount={items.length}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      onPageSizeChange={(size) => {
        setPageSize(size);
        setPage(1);
      }}
      defaultPageSize={10}
      clientSidePagination
      collapsible={true}
      loading={loading}
      searchLoadingMessage={i18n.t(
        translateKey(en.edir.contributions.loadingContributions),
      )}
      refreshing={refreshing}
      onRefresh={onRefresh}
      title={
        isContributionsTab
          ? i18n.t(translateKey(en.edir.contributions.myContributions))
          : i18n.t(translateKey(en.edir.contributions.myPenaltyFees))
      }
      itemLabel={i18n.t(
        translateKey(
          isContributionsTab
            ? en.edir.contributions.contributions
            : en.edir.contributions.penaltyFees,
        ),
      )}
      searchPlaceholder={i18n.t(
        translateKey(en.edir.contributions.searchMyContributions),
      )}
      searchAccessibilityLabel={i18n.t(
        translateKey(en.edir.contributions.searchMyContributions),
      )}
      filterLabel={i18n.t(translateKey(en.edir.contributions.paymentStatus))}
      filterSheetTitle={i18n.t(
        translateKey(en.edir.contributions.filterByPaymentStatus),
      )}
      filterOptions={paymentStatusOptions}
      allFilterValue="ALL"
      allFilterLabel={i18n.t(translateKey(en.edir.contributions.allStatuses))}
      emptyTitle={
        isContributionsTab
          ? i18n.t(translateKey(en.edir.contributions.noMemberContributions))
          : i18n.t(translateKey(en.edir.contributions.noMemberPenaltyFees))
      }
      emptyMessage={
        isContributionsTab
          ? i18n.t(
              translateKey(
                en.edir.contributions.noMemberContributionsDescription,
              ),
            )
          : i18n.t(
              translateKey(
                en.edir.contributions.noMemberPenaltyFeesDescription,
              ),
            )
      }
      noResultsMessage={i18n.t(
        translateKey(
          isContributionsTab
            ? en.edir.contributions.noMemberContributionsMatch
            : en.edir.contributions.noMemberPenaltyFeesMatch,
        ),
      )}
      matchesFilter={(item, value) =>
        matchesPaymentStatusFilter(item.obligation, value, pending)
      }
      searchTextForItem={(item) => item.searchText}
      renderItem={(item) => (
        <MemberContributionRow
          obligation={item.obligation}
          status={item.status}
          onPress={() => openMemberContributionObligation(item.id)}
        />
      )}
    />
  );
}

export function MemberContributionsHomeScreen({
  context,
}: {
  context: MemberContributionRouteContext;
}) {
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const dismissedScheduleKeys = useMemberContributionScheduleStore(
    (state) => state.dismissedScheduleKeys,
  );
  const dismissSchedule = useMemberContributionScheduleStore(
    (state) => state.dismissSchedule,
  );
  const params = useLocalSearchParams<{ tab?: string }>();
  const requestedTab: ContributionTab | null =
    params.tab === "penalty-fees" || params.tab === "contributions"
      ? params.tab
      : null;
  const [tab, setTab] = useState<ContributionTab>(
    requestedTab ?? "contributions",
  );
  useEffect(() => {
    if (requestedTab) setTab(requestedTab);
  }, [requestedTab]);

  const contributions = useMemo(
    () =>
      context.data.obligations.filter(
        (obligation) => obligation.type === "REGULAR_CONTRIBUTION",
      ),
    [context.data.obligations],
  );
  const penaltyFees = useMemo(
    () =>
      context.data.obligations.filter(
        (obligation) => obligation.type !== "REGULAR_CONTRIBUTION",
      ),
    [context.data.obligations],
  );
  const pending = useMemo(() => {
    return pendingRequestsByObligation(context.data.paymentRequests);
  }, [context.data.paymentRequests]);

  function confirmDismissSchedule(workspaceId: string) {
    openConfirmationModal({
      title: i18n.t(translateKey(en.common.confirmation)),
      content: i18n.t(
        translateKey(en.edir.contributions.hideScheduleCardConfirmation),
      ),
      okButtonText: i18n.t(translateKey(en.common.hide)),
      cancelButtonText: i18n.t(translateKey(en.common.cancel)),
      onOk: () => dismissSchedule(`${context.tenantId}:${workspaceId}`),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  return (
    <View style={{ flex: 1 }}>
      <ContributionTabs
        value={tab}
        onChange={setTab}
        contributions={
          <View style={{ flex: 1 }}>
            <ContributionScheduleCards
              schedules={context.data.schedules.filter(
                (schedule) =>
                  !dismissedScheduleKeys.includes(
                    `${context.tenantId}:${schedule.workspaceId}`,
                  ),
              )}
              onDismiss={confirmDismissSchedule}
            />
            <MemberObligationList
              obligations={contributions}
              pending={pending}
              tab="contributions"
              loading={context.loading}
              refreshing={context.refreshing}
              onRefresh={context.onRefresh}
            />
          </View>
        }
        penaltyFees={
          <MemberObligationList
            obligations={penaltyFees}
            pending={pending}
            tab="penalty-fees"
            loading={context.loading}
            refreshing={context.refreshing}
            onRefresh={context.onRefresh}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scheduleCards: {
    width: "100%",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 8,
  },
  scheduleCard: {
    width: "100%",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  scheduleHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  dismissButton: {
    padding: 4,
  },
  scheduleTitle: {
    flex: 1,
    gap: 1,
  },
  scheduleValues: {
    flexDirection: "row",
    gap: 12,
  },
  scheduleMetric: {
    flex: 1,
    gap: 2,
  },
});
