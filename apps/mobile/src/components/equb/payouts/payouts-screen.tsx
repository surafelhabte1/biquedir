import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useQuery } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type {
  EqubCycle,
  EqubParticipationExitSettlement,
  PayoutRow,
} from "../../../../../../packages/contracts/src/equb";
import {
  formatMoney,
  SectionTitle,
  WorkspaceMessage,
} from "../workspace-shared";
import { PayoutCard, payoutRowStatus } from "./payout-card";
import {
  fetchPayoutTable,
  payoutRecordsQueryKey,
  type PayoutScope,
} from "./payout-data";
import { PayoutExitPaymentForm } from "./payout-exit-payment-form";
import { useState } from "react";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

type PayoutListItem = {
  id: string;
  name: string;
  details: string;
  status: string;
  searchText: string;
  row: PayoutRow;
};

const singleSelectFilterGroups = [
  {
    id: "status",
    label: i18n.t(translateKey(en.common.status, "common.status")),
    options: [
      {
        value: "AWAITING_SIGNATURES",
        label: i18n.t(translateKey(en.equb.payouts.awaitingSignatures)),
      },
      {
        value: "READY_TO_PAY",
        label: i18n.t(translateKey(en.equb.payouts.readyToPay)),
      },
      {
        value: "PART_PAID",
        label: i18n.t(translateKey(en.equb.payouts.partPaid)),
      },
      {
        value: "FINISHED",
        label: i18n.t(translateKey(en.equb.finished, "equb.finished")),
      },
    ],
  },
  {
    id: "method",
    label: i18n.t(translateKey(en.equb.payouts.method, "equb.payouts.method")),
    options: [
      { value: "DRAWN", label: i18n.t(translateKey(en.equb.payouts.drawn)) },
      { value: "SOLD", label: i18n.t(translateKey(en.equb.payouts.sold)) },
      {
        value: "TRANSFERRED",
        label: i18n.t(translateKey(en.equb.payouts.transferred)),
      },
    ],
  },
];

export function PayoutsScreen({
  tenantId,
  workspaceId,
  cycle,
  canRead,
  canManage,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle | null;
  canRead: boolean;
  canManage: boolean;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const scope: PayoutScope | undefined =
    cycle && tenantId && workspaceId
      ? { tenantId, workspaceId, cycleId: cycle.equbCycleId }
      : undefined;
  const query = useQuery({
    queryKey: scope
      ? payoutRecordsQueryKey(scope)
      : ["equb-payout-records", tenantId, workspaceId, null],
    queryFn: () => fetchPayoutTable(scope!),
    enabled: Boolean(scope && canRead),
    retry: false,
  });

  if (!canRead) {
    return (
      <WorkspaceMessage
        title={i18n.t(translateKey(en.equb.payouts.payoutAccessUnavailable))}
        description={i18n.t(
          translateKey(en.equb.youDoNotHavePermissionToViewEqubPayoutRecords),
        )}
      />
    );
  }
  if (!cycle || !scope) {
    return (
      <WorkspaceMessage
        title={i18n.t(translateKey(en.equb.overviewtsx.noCurrentCycle))}
        description={i18n.t(
          translateKey(
            en.equb.payoutRecordsWillAppearHereWhenAnEqubCycleIsAvailable,
          ),
        )}
      />
    );
  }

  const rows = query.data?.rows ?? [];
  const items: PayoutListItem[] = rows.map((row) => ({
    id: row.payoutId,
    name: row.winnerName ?? `Round ${row.period}`,
    details: "",
    status: payoutRowStatus(row),
    searchText: [
      row.period,
      row.winnerName,
      ...row.winnerCoNames,
      row.winnerPosition,
      row.transferredFromName,
      row.transferredToName,
      row.decision,
      payoutRowStatus(row),
    ]
      .filter(Boolean)
      .join(" "),
    row,
  }));
  const settlements = query.data?.exitSettlements ?? [];

  function openReturnForm(settlement: EqubParticipationExitSettlement) {
    if (!scope || !canManage || settlement.status !== "DUE") return;
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {i18n.t(translateKey(en.equb.payouts.returnSavings))}
        </Text>
      ),
      snapPoints: ["75%"],
      children: (
        <PayoutExitPaymentForm
          scope={scope}
          settlement={settlement}
          onCancel={closeBottomSheet}
          onSaved={closeBottomSheet}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
    });
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 10 }}>
        <SectionTitle eyebrow={i18n.t(translateKey(en.equb.equbPAYOUTS))} />
        {settlements.length ? (
          <View style={{ gap: 8 }}>
            <Text
              disableTranslation
              style={{
                color: colors.onSurface,
                fontFamily: "PlusJakartaSansSemiBold",
                fontSize: scale(13),
              }}
            >
              {i18n.t(translateKey(en.equb.payouts.savingsToReturn))}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {settlements.map((settlement) => (
                <View
                  key={settlement.exitSettlementId}
                  style={[
                    styles.settlement,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.outline,
                    },
                  ]}
                >
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={{
                      color: colors.onSurface,
                      fontFamily: "PlusJakartaSansSemiBold",
                      fontSize: scale(11),
                    }}
                  >
                    {settlement.memberName}
                  </Text>
                  <Text
                    disableTranslation
                    style={{
                      color: colors.onSurfaceVariant,
                      fontSize: scale(10),
                    }}
                  >
                    {i18n.t(
                      translateKey(en.equb.payouts.position),
                      "equb.payouts.position",
                    )}
                    {settlement.positions.length === 1 ? "" : "s"}{" "}
                    {settlement.positions.join(", ")} ·{" "}
                    {formatMoney(settlement.amount, settlement.currency)}
                  </Text>
                  {settlement.status === "DUE" && canManage ? (
                    <Button
                      title={i18n.t(translateKey(en.equb.payouts.recordReturn))}
                      onPress={() => openReturnForm(settlement)}
                      mode={buttonMode.OUTLINE}
                      tranparent
                      textColor={colors.primary}
                      style={{ marginBottom: 0 }}
                      contentStyle={{ height: 40 }}
                    />
                  ) : (
                    <Text
                      disableTranslation
                      style={{
                        color: colors.onSurfaceVariant,
                        fontSize: scale(10),
                      }}
                    >
                      {settlement.status === "PAID"
                        ? i18n.t(translateKey(en.edir.contributions.paid3))
                        : i18n.t(translateKey(en.equb.payouts.toReturn))}
                    </Text>
                  )}
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}
      </View>
      <SearchableFilterListScreen<PayoutListItem>
        items={items}
        totalCount={items.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(nextPageSize) => {
          setPageSize(nextPageSize);
          setPage(1);
        }}
        loading={query.isLoading}
        error={
          query.error
            ? i18n.t(translateKey(en.equb.payouts.failedToLoadPayouts))
            : undefined
        }
        onRetry={() => void query.refetch()}
        onSearch={() => setPage(1)}
        clientSidePagination
        title={i18n.t(
          translateKey(en.equb.payouts.payouts, "equb.payouts.payouts"),
        )}
        itemLabel={i18n.t(translateKey(en.equb.payouts.payouts))}
        searchPlaceholder={i18n.t(
          translateKey(en.equb.payouts.searchWinnerRoundOrPosition),
        )}
        searchAccessibilityLabel={i18n.t(
          translateKey(en.equb.payouts.searchPayoutRecords),
        )}
        clearSearchAccessibilityLabel={i18n.t(
          translateKey(en.equb.payouts.clearPayoutSearch),
        )}
        filterLabel={i18n.t(translateKey(en.equb.payouts.payoutFilters))}
        filterSheetTitle={i18n.t(
          translateKey(en.equb.payouts.chooseStatusAndMethodFilters),
        )}
        singleSelectFilterGroups={singleSelectFilterGroups}
        searchTextForItem={(item) => item.searchText}
        matchesSingleSelectFilterGroups={(item, selected) => {
          const status = selected.status ?? "ALL";
          const method = selected.method ?? "ALL";
          return (
            (status === "ALL" || status === item.status) &&
            (method === "ALL" || method === item.row.decision)
          );
        }}
        renderItem={(item) => (
          <PayoutCard
            row={item.row}
            onPress={() =>
              router.push(
                `/equb/payout/${encodeURIComponent(item.row.payoutId)}` as Href,
              )
            }
          />
        )}
        emptyTitle={i18n.t(translateKey(en.equb.payouts.noWinnerPayoutsYet))}
        emptyMessage={i18n.t(
          translateKey(en.equb.payouts.drawAWinnerToOpenAPayout),
        )}
        noResultsMessage={i18n.t(
          translateKey(en.equb.payouts.noPayoutsMatchTheCurrentSearchOrFilter),
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  settlement: {
    width: 260,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
});
