import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useQuery } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { Check, SlidersHorizontal } from "lucide-react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type {
  EqubCycle,
  EqubParticipationExitSettlement,
  PayoutRow,
} from "../../../../../../packages/contracts/src/equb";
import { formatMoney, WorkspaceMessage } from "../workspace-shared";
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
import { Chips, Pill, SearchField } from "@/src/components/ui/design-kit";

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
  const theme = useTheme();
  const { colors } = theme;
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [methodFilter, setMethodFilter] = useState("ALL");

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

  const q = search.trim().toLowerCase();
  const visible = items.filter(
    (item) =>
      (statusFilter === "ALL" || item.status === statusFilter) &&
      (methodFilter === "ALL" || item.row.decision === methodFilter) &&
      (!q || item.searchText.toLowerCase().includes(q)),
  );
  const dueCount = settlements.filter((s) => s.status === "DUE").length;
  const statusOptions = [
    { value: "ALL", label: i18n.t(translateKey(en.common.all)) },
    ...singleSelectFilterGroups[0]!.options,
  ];
  const methodOptions = [
    { value: "ALL", label: i18n.t(translateKey(en.common.all)) },
    ...singleSelectFilterGroups[1]!.options,
  ];

  function openMethodFilter() {
    openBottomSheet({
      title: i18n.t(
        translateKey(en.equb.payouts.method, "equb.payouts.method"),
      ),
      snapPoints: "auto",
      showCloseIcon: true,
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20, paddingBottom: 24 },
      },
      content: (
        <View>
          {methodOptions.map((option) => {
            const selected = option.value === methodFilter;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  setMethodFilter(option.value);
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

  const savingsCard = settlements.length ? (
    <View
      style={[
        styles.savings,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.savingsHead}>
        <Text
          disableTranslation
          style={[styles.savingsTitle, { color: colors.onSurface }]}
        >
          {i18n.t(translateKey(en.equb.payouts.savingsToReturn))}
        </Text>
        {dueCount ? (
          <View
            style={[
              styles.countBadge,
              { backgroundColor: colors.errorContainer },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.countText, { color: colors.error }]}
            >
              {dueCount}
            </Text>
          </View>
        ) : null}
      </View>
      {settlements.map((settlement) => {
        const amount = formatMoney(settlement.amount, settlement.currency);
        return (
          <View key={settlement.exitSettlementId} style={styles.savingsRow}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.avatarText, { color: colors.primary }]}
              >
                {initials(settlement.memberName)}
              </Text>
            </View>
            <View style={styles.savingsText}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.savingsName, { color: colors.onSurface }]}
              >
                {`${settlement.memberName} · ${settlement.positions
                  .map((position) => `#${position}`)
                  .join(", ")}`}
              </Text>
              <Text
                disableTranslation
                numberOfLines={2}
                style={[styles.savingsMeta, { color: colors.onSurfaceVariant }]}
              >
                {settlement.status === "DUE"
                  ? `${i18n.t(translateKey(en.equb.payouts.leftTheCycle))} · ${i18n.t(
                      translateKey(en.equb.payouts.toReturnAmount),
                      { amount, currency: settlement.currency },
                    )}`
                  : i18n.t(translateKey(en.equb.payouts.returnedAmount), {
                      amount,
                      currency: settlement.currency,
                    })}
              </Text>
            </View>
            {settlement.status === "DUE" && canManage ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => openReturnForm(settlement)}
                android_ripple={{ color: "rgba(8, 126, 164, 0.12)" }}
                style={[styles.returnButton, { borderColor: colors.outline }]}
              >
                <Text
                  disableTranslation
                  style={[styles.returnText, { color: colors.onSurface }]}
                >
                  {i18n.t(translateKey(en.equb.payouts.recordReturn))}
                </Text>
              </Pressable>
            ) : (
              <Pill
                tone={settlement.status === "PAID" ? "success" : "warning"}
                label={
                  settlement.status === "PAID"
                    ? i18n.t(translateKey(en.edir.contributions.paid3))
                    : i18n.t(translateKey(en.equb.payouts.toReturn))
                }
              />
            )}
          </View>
        );
      })}
    </View>
  ) : null;

  return (
    <View style={styles.screen}>
      <View style={styles.toolbar}>
        <View style={styles.searchRow}>
          <SearchField
            value={search}
            onChangeText={setSearch}
            placeholder={i18n.t(
              translateKey(en.equb.payouts.searchWinnerRoundOrPosition),
            )}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={i18n.t(
              translateKey(en.equb.payouts.payoutFilters),
            )}
            onPress={openMethodFilter}
            android_ripple={{ color: "rgba(8, 126, 164, 0.12)" }}
            style={[
              styles.filterButton,
              {
                backgroundColor: colors.surface,
                borderColor:
                  methodFilter === "ALL" ? colors.outline : colors.primary,
              },
            ]}
          >
            <SlidersHorizontal size={18} color={colors.onSurface} />
            {methodFilter !== "ALL" ? (
              <View
                style={[styles.filterDot, { backgroundColor: colors.primary }]}
              />
            ) : null}
          </Pressable>
        </View>
        <Chips
          options={statusOptions}
          value={statusFilter}
          onChange={setStatusFilter}
        />
      </View>

      {query.isLoading ? (
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      ) : query.error ? (
        <View style={styles.message}>
          <Text
            disableTranslation
            style={[styles.messageText, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(translateKey(en.equb.payouts.failedToLoadPayouts))}
          </Text>
          <Button
            title={i18n.t(translateKey(en.common.tryAgain, "common.tryAgain"))}
            onPress={() => void query.refetch()}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
            style={{ marginBottom: 0 }}
          />
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <PayoutCard
              row={item.row}
              onPress={() =>
                router.push(
                  `/equb/payout/${encodeURIComponent(item.row.payoutId)}` as Href,
                )
              }
            />
          )}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.message}>
              <Text
                disableTranslation
                style={[styles.messageTitle, { color: colors.onSurface }]}
              >
                {items.length
                  ? i18n.t(
                      translateKey(
                        en.equb.payouts.noPayoutsMatchTheCurrentSearchOrFilter,
                      ),
                    )
                  : i18n.t(translateKey(en.equb.payouts.noWinnerPayoutsYet))}
              </Text>
              {items.length ? null : (
                <Text
                  disableTranslation
                  style={[
                    styles.messageText,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {i18n.t(
                    translateKey(en.equb.payouts.drawAWinnerToOpenAPayout),
                  )}
                </Text>
              )}
            </View>
          }
          ListFooterComponent={savingsCard ?? undefined}
        />
      )}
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
  screen: { flex: 1 },
  toolbar: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 8,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  filterButton: {
    width: 46,
    height: 46,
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
  list: {
    paddingHorizontal: 12,
    paddingBottom: 20,
    gap: 6,
  },
  loading: { marginTop: 32 },
  message: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 32,
    paddingHorizontal: 24,
  },
  messageTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  messageText: { fontSize: scale(11.5), textAlign: "center" },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  optionText: { fontSize: scale(13) },
  savings: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  savingsHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  savingsTitle: {
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansBold",
  },
  countBadge: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  savingsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  savingsText: { flex: 1, minWidth: 0, gap: 1 },
  savingsName: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  savingsMeta: { fontSize: scale(10.5) },
  returnButton: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    overflow: "hidden",
  },
  returnText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
});
