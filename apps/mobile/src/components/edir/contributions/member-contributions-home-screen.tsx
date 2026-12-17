import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { InfoRow } from "@/src/components/common/workspace-components";
import { Text } from "@/src/components/ui/text";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { ContributionTabs, type ContributionTab } from "./contribution-tabs";
import type { MemberContributionRouteContext } from "./member-contribution-route-shell";
import { MemberContributionRow } from "./member-contribution-row";
import {
  matchesPaymentStatusFilter,
  paymentStatusFor,
  paymentStatusOptions,
  formatDate,
  formatEtb,
  intervalName,
  type Obligation,
  type PaymentStatus,
} from "./types";
import { openMemberContributionObligation } from "./contribution-routes";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type MemberObligationItem = {
  id: string;
  name: string;
  status: PaymentStatus;
  searchText: string;
  obligation: Obligation;
};

export function MemberContributionsHomeScreen({
  context,
}: {
  context: MemberContributionRouteContext;
}) {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ tab?: string }>();
  const requestedTab: ContributionTab | null =
    params.tab === "penalty-fees" || params.tab === "contributions"
      ? params.tab
      : null;
  const [tab, setTab] = useState<ContributionTab>(
    requestedTab ?? "contributions",
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  useEffect(() => {
    if (requestedTab) setTab(requestedTab);
  }, [requestedTab]);
  useEffect(() => {
    setPage(1);
  }, [tab]);

  const obligations = context.data.obligations.filter((obligation) =>
    tab === "contributions"
      ? obligation.type === "REGULAR_CONTRIBUTION"
      : obligation.type !== "REGULAR_CONTRIBUTION",
  );
  const pending = useMemo(() => {
    const result = new Map<string, typeof context.data.paymentRequests>();
    for (const request of context.data.paymentRequests) {
      if (request.status !== "PENDING") continue;
      const current = result.get(request.obligationId) ?? [];
      current.push(request);
      result.set(request.obligationId, current);
    }
    return result;
  }, [context.data.paymentRequests]);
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

  const isContributionsTab = tab === "contributions";
  const tabContent = (
    <>
      {isContributionsTab && context.data.schedules.length > 0 ? (
        <View
          style={{
            marginHorizontal: 16,
            marginTop: 12,
            padding: 14,
            borderRadius: 14,
            backgroundColor: colors.surface,
            borderColor: colors.outline,
            borderWidth: 1,
            gap: 8,
          }}
        >
          <Text
            disableTranslation
            style={{
              color: colors.onSurface,
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            {translateKey(en.edir.contributions.contributionSchedule)}
          </Text>
          {context.data.schedules.map((schedule) => (
            <View
              key={schedule.workspaceId}
              style={{
                borderTopWidth: 1,
                borderColor: colors.outlineVariant,
                paddingTop: 8,
              }}
            >
              <Text
                disableTranslation
                style={{
                  color: colors.onSurfaceVariant,
                  fontFamily: "PlusJakartaSansSemiBold",
                }}
              >
                {schedule.workspaceName}
              </Text>
              <InfoRow
                label={translateKey(en.edir.contributions.amountEtb)}
                value={formatEtb(schedule.amount)}
              />
              <InfoRow
                label={translateKey(en.edir.contributions.frequency)}
                value={
                  intervalName(
                    schedule.interval,
                    schedule.customIntervalDays,
                  ) ?? "-"
                }
              />
              <InfoRow
                label={translateKey(en.edir.contributions.firstDueDate)}
                value={formatDate(schedule.firstDueDate)}
              />
              <InfoRow
                label={translateKey(en.edir.contributions.collectionTime)}
                value={schedule.collectionTime}
              />
            </View>
          ))}
        </View>
      ) : null}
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
        title={
          isContributionsTab
            ? translateKey(en.edir.contributions.myContributions)
            : translateKey(en.edir.contributions.myPenaltyFees)
        }
        itemLabel={translateKey(en.edir.contributions.contributions)}
        searchPlaceholder={translateKey(
          en.edir.contributions.searchMyContributions,
        )}
        searchAccessibilityLabel={translateKey(
          en.edir.contributions.searchMyContributions,
        )}
        filterLabel={translateKey(en.edir.contributions.paymentStatus)}
        filterSheetTitle={translateKey(
          en.edir.contributions.filterByPaymentStatus,
        )}
        filterOptions={paymentStatusOptions}
        allFilterValue="ALL"
        allFilterLabel={translateKey(en.edir.contributions.allStatuses)}
        emptyTitle={
          isContributionsTab
            ? translateKey(en.edir.contributions.noMemberContributions)
            : translateKey(en.edir.contributions.noMemberPenaltyFees)
        }
        emptyMessage={
          isContributionsTab
            ? translateKey(
                en.edir.contributions.noMemberContributionsDescription,
              )
            : translateKey(
                en.edir.contributions.noMemberPenaltyFeesDescription,
              )
        }
        noResultsMessage={translateKey(
          en.edir.contributions.noMemberContributionsMatch,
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
    </>
  );

  return (
    <View style={{ flex: 1 }}>
      <ContributionTabs
        value={tab}
        onChange={setTab}
        contributions={tabContent}
        penaltyFees={tabContent}
      />
    </View>
  );
}
