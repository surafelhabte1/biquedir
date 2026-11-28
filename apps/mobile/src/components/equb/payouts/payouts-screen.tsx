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
    label: "Status",
    options: [
      { value: "AWAITING_SIGNATURES", label: "Awaiting signatures" },
      { value: "READY_TO_PAY", label: "Ready to pay" },
      { value: "PART_PAID", label: "Part paid" },
      { value: "FINISHED", label: "Finished" },
    ],
  },
  {
    id: "method",
    label: "Method",
    options: [
      { value: "DRAWN", label: "Drawn" },
      { value: "SOLD", label: "Sold" },
      { value: "TRANSFERRED", label: "Transferred" },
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
        title="Payout access unavailable"
        description="You do not have permission to view Equb payout records."
      />
    );
  }
  if (!cycle || !scope) {
    return (
      <WorkspaceMessage
        title="No current cycle"
        description="Payout records will appear here when an Equb cycle is available."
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
      title: <Text disableTranslation>Return savings</Text>,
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
        <SectionTitle eyebrow="EQUB / PAYOUTS" />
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
              Savings to return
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
                    Position{settlement.positions.length === 1 ? "" : "s"}{" "}
                    {settlement.positions.join(", ")} ·{" "}
                    {formatMoney(settlement.amount, settlement.currency)}
                  </Text>
                  {settlement.status === "DUE" && canManage ? (
                    <Button
                      title="Record return"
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
                      {settlement.status === "PAID" ? "Paid" : "To return"}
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
            ? "We could not load payout records. Check your connection and try again."
            : undefined
        }
        onRetry={() => void query.refetch()}
        onSearch={() => setPage(1)}
        clientSidePagination
        title="Payouts"
        itemLabel="payouts"
        searchPlaceholder="Search winner, round, or position"
        searchAccessibilityLabel="Search payout records"
        clearSearchAccessibilityLabel="Clear payout search"
        filterLabel="Payout filters"
        filterSheetTitle="Choose status and method filters"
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
        emptyTitle="No winner payouts yet"
        emptyMessage="Draw a winner to open a payout."
        noResultsMessage="No payouts match the current search or filter."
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
