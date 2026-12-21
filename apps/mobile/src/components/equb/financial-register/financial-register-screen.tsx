import { FinancialRegisterList } from "@/src/components/common/financial-register/financial-register-list";
import { SegmentedButtons } from "@/src/components/common/segmented-buttons";
import i18n from "@/i18n";
import type {
  FinancialDirection,
  FinancialRegisterEntry,
} from "@/src/components/common/financial-register/types";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { View } from "react-native";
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

function registerCurrency(data: RegisterResponse | undefined, cycle: EqubCycle) {
  return data?.summary.currency || cycle.snapshot.rules.currency || "ETB";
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
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const queryClient = useQueryClient();
  const [direction, setDirection] = useState<FinancialDirection>("INCOME");
  const queryKey = [
    "equb-financial-register",
    tenantId,
    workspaceId,
    cycle.equbCycleId,
    direction,
  ] as const;
  const base = `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}`;
  const { data, error, isLoading, refetch } = useQuery<RegisterResponse>({
    queryKey,
    queryFn: () =>
      apiRequest<RegisterResponse>(
        `${base}/${direction === "INCOME" ? "income" : "expenses?roundNo=all"}`,
      ),
    enabled: canRead,
    retry: false,
  });
  const entries = useMemo(
    () => registerEntries(direction, data),
    [data, direction],
  );
  const canRecord = canManage && ["READY", "ACTIVE"].includes(cycle.lifecycleStatus.toUpperCase());

  const openRecordForm = useCallback(() => {
    if (!canRecord) return;
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {translateKey(en.common.record, "common.record")} {direction === "INCOME" ? "income" : "expense"}
        </Text>
      ),
      snapPoints: ["85%"],
      children: (
        <EqubFinancialEntryForm
          direction={direction}
          cycle={cycle}
          defaultRound={
            direction === "EXPENSE" && data && "currentRound" in data
              ? data.currentRound
              : 1
          }
          onCancel={closeBottomSheet}
          onSave={async (input) => {
            const endpoint = `${base}/${direction === "INCOME" ? "income" : "expenses"}`;
            await apiRequest<
              EqubIncomeResponse | EqubExpensesResponse
            >(endpoint, { method: "POST", data: input });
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
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
    });
  }, [
    base,
    canRecord,
    closeBottomSheet,
    cycle,
    data,
    direction,
    openBottomSheet,
    queryClient,
    tenantId,
    workspaceId,
  ]);

  useEffect(() => {
    registerHeaderAction(canRecord ? openRecordForm : undefined);
    return () => registerHeaderAction(undefined);
  }, [canRecord, openRecordForm, registerHeaderAction]);

  if (!canRead) {
    return (
      <View className="flex-1 items-center justify-center px-6">
        <Text disableTranslation>
          {translateKey(
            en.edir.financialregister.youDoNotHavePermissionToViewThisFinancialRegister,
          )}
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1">
      <SegmentedButtons<FinancialDirection>
        buttons={[
          {
            value: "INCOME",
            label: i18n.t(translateKey(en.edir.financialregister.income)),
          },
          {
            value: "EXPENSE",
            label: i18n.t(translateKey(en.edir.financialregister.expenses)),
          },
        ]}
        value={direction}
        onValueChange={setDirection}
        containerStyle={{ marginHorizontal: 16, marginTop: 16 }}
      />
      <FinancialRegisterList
        key={direction}
        tenantId={tenantId}
        direction={direction}
        entries={entries}
        total={registerTotal(data)}
        currency={registerCurrency(data, cycle)}
        loading={isLoading}
        error={error ? "We couldn't load this register." : undefined}
        onRetry={() => void refetch()}
      />
    </View>
  );
}
