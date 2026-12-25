import { FinancialRegisterList } from "@/src/components/common/financial-register/financial-register-list";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Plus, TrendingDown, TrendingUp } from "lucide-react-native";
import { TabScreen, Tabs, TabsProvider } from "react-native-paper-tabs";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import i18n from "@/i18n";
import type {
  FinancialDirection,
  FinancialRegisterEntry,
} from "@/src/components/common/financial-register/types";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import type {
  EqubCycle,
  EqubExpensesResponse,
  EqubIncomeResponse,
} from "../../../../../../packages/contracts/src/equb";
import { workspacePath } from "../workspace-data";
import { EqubFinancialEntryForm } from "./financial-entry-form";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type RegisterResponse = EqubIncomeResponse | EqubExpensesResponse;

function registerEntries(
  direction: FinancialDirection,
  data: RegisterResponse | undefined,
): FinancialRegisterEntry[] {
  if (!data) return [];
  if (direction === "INCOME") {
    if (!("income" in data)) return [];
    return data.income.map((entry) => ({
      id: entry.cycleIncomeId,
      title: entry.incomeName || entry.category || "Income",
      category: entry.category || "OTHER",
      amount: entry.amount,
      currency: entry.currency,
      date: entry.receivedAt || entry.createdAt,
      details: [
        entry.source === "ROUND_SALE" ? "Round sale" : "Additional income",
        entry.roundNo ? `Round ${entry.roundNo}` : "",
        entry.recordedByName,
      ]
        .filter(Boolean)
        .join(" · "),
      searchText: entry.description ?? "",
    }));
  }
  if (!("expenses" in data)) return [];
  return data.expenses.map((entry) => ({
    id: entry.cycleExpenseId,
    title: entry.expenseName || entry.category,
    category: entry.category,
    amount: entry.amount,
    currency: entry.currency,
    date: entry.date,
    details: [
      `Round ${entry.roundNo}`,
      entry.recordedByName,
      entry.evidence ? `Evidence: ${entry.evidence}` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    status: entry.approvalStatus,
    searchText: entry.description,
  }));
}

function registerTotal(data: RegisterResponse | undefined) {
  return data?.summary.totalAmount ?? "0";
}

function registerCurrency(
  data: RegisterResponse | undefined,
  cycle: EqubCycle,
) {
  return data?.summary.currency || cycle.snapshot.rules.currency || "ETB";
}

function RegisterTab({
  tenantId,
  workspaceId,
  cycle,
  canRead,
  canRecord,
  direction,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle;
  canRead: boolean;
  canRecord: boolean;
  direction: FinancialDirection;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const queryClient = useQueryClient();
  const isIncome = direction === "INCOME";
  const base = `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}`;
  const { data, error, isLoading, isRefetching, refetch } =
    useQuery<RegisterResponse>({
      queryKey: [
        "equb-financial-register",
        tenantId,
        workspaceId,
        cycle.equbCycleId,
        direction,
      ],
      queryFn: () =>
        apiRequest<RegisterResponse>(
          `${base}/${isIncome ? "income" : "expenses?roundNo=all"}`,
        ),
      enabled: canRead,
      retry: false,
    });
  const entries = useMemo(
    () => registerEntries(direction, data),
    [data, direction],
  );
  const label = isIncome ? "income" : "expense";

  const openRecordForm = useCallback(() => {
    if (!canRecord) return;
    openBottomSheet({
      title: (
        <Text disableTranslation style={styles.sheetTitle}>
          {i18n.t(translateKey(en.edir.recordValue), { value0: label })}
        </Text>
      ),
      snapPoints: "auto",
      children: (
        <EqubFinancialEntryForm
          direction={direction}
          cycle={cycle}
          defaultRound={
            !isIncome && data && "currentRound" in data ? data.currentRound : 1
          }
          onSave={async (input) => {
            const endpoint = `${base}/${isIncome ? "income" : "expenses"}`;
            await apiRequest<EqubIncomeResponse | EqubExpensesResponse>(
              endpoint,
              { method: "POST", data: input },
            );
          }}
          onSaved={() =>
            queryClient.invalidateQueries({
              queryKey: [
                "equb-financial-register",
                tenantId,
                workspaceId,
                cycle.equbCycleId,
              ],
            })
          }
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 12 },
        body: { paddingHorizontal: 12 },
      },
    });
  }, [
    base,
    canRecord,
    cycle,
    data,
    direction,
    isIncome,
    label,
    openBottomSheet,
    queryClient,
    tenantId,
    workspaceId,
  ]);

  return (
    <View style={styles.tab}>
      <FinancialRegisterList
        tenantId={tenantId}
        direction={direction}
        entries={entries}
        total={registerTotal(data)}
        currency={registerCurrency(data, cycle)}
        totalCaption={cycle.name}
        loading={isLoading}
        refreshing={isRefetching && !isLoading}
        onRefresh={() => void refetch()}
        error={error ? "We couldn't load this register." : undefined}
        onRetry={() => void refetch()}
      />
      {canRecord ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <Button
            title={i18n.t(translateKey(en.edir.recordValue), { value0: label })}
            mode={buttonMode.CONTAINED}
            onPress={openRecordForm}
            icon={({ color }: { color: string }) => (
              <Plus size={18} color={color} />
            )}
            style={{ marginBottom: 0 }}
            contentStyle={styles.footerButton}
            labelStyle={styles.footerLabel}
          />
        </View>
      ) : null}
    </View>
  );
}

export function EqubFinancialRegisterScreen({
  tenantId,
  workspaceId,
  cycle,
  canRead,
  canManage,
  registerHeaderAction,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle;
  canRead: boolean;
  canManage: boolean;
  registerHeaderAction: (onPress?: () => void) => void;
}) {
  const { colors } = useTheme();
  const canRecord =
    canManage &&
    ["READY", "ACTIVE"].includes(cycle.lifecycleStatus.toUpperCase());

  // Recording now lives in each tab's pinned footer button.
  useEffect(() => {
    registerHeaderAction(undefined);
  }, [registerHeaderAction]);

  if (!canRead) {
    return (
      <View className="flex-1 items-center justify-center px-6">
        <Text disableTranslation>
          {translateKey(
            en.edir.financialregister
              .youDoNotHavePermissionToViewThisFinancialRegister,
          )}
        </Text>
      </View>
    );
  }

  const tabProps = { tenantId, workspaceId, cycle, canRead, canRecord };
  return (
    <View style={styles.screen}>
      <TabsProvider defaultIndex={0}>
        <Tabs
          uppercase={false}
          style={{
            backgroundColor: colors.surfaceVariant,
            borderRadius: 12,
            overflow: "hidden",
          }}
          tabHeaderStyle={{ marginHorizontal: 12, marginTop: 10 }}
          tabLabelStyle={{
            fontFamily: "PlusJakartaSansMedium",
            letterSpacing: 0,
          }}
          mode="fixed"
          iconPosition="leading"
        >
          <TabScreen
            label={i18n.t(translateKey(en.edir.financialregister.income))}
            icon={({ color }: { color: string }) => (
              <TrendingUp size={16} color={color} />
            )}
          >
            <RegisterTab {...tabProps} direction="INCOME" />
          </TabScreen>
          <TabScreen
            label={i18n.t(translateKey(en.edir.financialregister.expenses))}
            icon={({ color }: { color: string }) => (
              <TrendingDown size={16} color={color} />
            )}
          >
            <RegisterTab {...tabProps} direction="EXPENSE" />
          </TabScreen>
        </Tabs>
      </TabsProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tab: { flex: 1 },
  sheetTitle: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  footerButton: { height: 46 },
  footerLabel: { fontSize: scale(13) },
});
