import { FinancialRegisterList } from "@/src/components/common/financial-register/financial-register-list";
import type {
  FinancialDirection,
  FinancialRegisterEntry,
} from "@/src/components/common/financial-register/types";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import {
  TabScreen,
  Tabs,
  TabsProvider,
  useTabNavigation,
} from "react-native-paper-tabs";
import { useTranslation } from "react-i18next";
import { FinancialEntryForm } from "./financial-entry-form";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type RegisterData = {
  direction: FinancialDirection;
  entries: {
    entryId: string;
    category: string;
    description: string;
    amount: string;
    occurredAt: string;
    recordedAt?: string;
    reference: string | null;
    source: "MANUAL" | "MEMBER_PAYMENT" | "BENEFIT_SUPPORT";
    paymentMethod?: string | null;
    evidenceFileId?: string | null;
    evidenceFilename?: string | null;
    evidenceMediaType?: string | null;
  }[];
  total: string;
  currency: string;
};

function registerPath(
  tenantId: string,
  workspaceId: string,
  direction: FinancialDirection,
) {
  return `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/financial-register/${direction === "INCOME" ? "income" : "expenses"}`;
}

function mapEntries(data?: RegisterData): FinancialRegisterEntry[] {
  return (data?.entries ?? []).map((entry) => ({
    id: entry.entryId,
    title: entry.description,
    category: entry.category,
    amount: entry.amount,
    currency: data?.currency ?? "ETB",
    date: entry.occurredAt,
    source: entry.source,
    paymentMethod: entry.paymentMethod,
    reference: entry.reference,
    evidenceFileId: entry.evidenceFileId,
    evidenceFilename: entry.evidenceFilename,
    evidenceMediaType: entry.evidenceMediaType,
    searchText: entry.reference ?? "",
  }));
}

function FinancialRegisterTabs({
  direction,
  onChange,
  income,
  expenses,
}: {
  direction: FinancialDirection;
  onChange: (direction: FinancialDirection) => void;
  income: ReactNode;
  expenses: ReactNode;
}) {
  const defaultIndex = direction === "INCOME" ? 0 : 1;
  const handleChangeIndex = useCallback(
    (index: number) => onChange(index === 0 ? "INCOME" : "EXPENSE"),
    [onChange],
  );

  return (
    <TabsProvider defaultIndex={defaultIndex} onChangeIndex={handleChangeIndex}>
      <FinancialRegisterTabScreens
        direction={direction}
        income={income}
        expenses={expenses}
      />
    </TabsProvider>
  );
}

function FinancialRegisterTabScreens({
  direction,
  income,
  expenses,
}: {
  direction: FinancialDirection;
  income: ReactNode;
  expenses: ReactNode;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const navigateToTab = useTabNavigation();

  useEffect(() => {
    navigateToTab(direction === "INCOME" ? 0 : 1);
  }, [direction, navigateToTab]);

  return (
    <Tabs
      uppercase={false}
      style={{
        backgroundColor: colors.surfaceVariant,
        borderRadius: 12,
        overflow: "hidden",
      }}
      tabHeaderStyle={{ marginHorizontal: 16, marginTop: 16 }}
      tabLabelStyle={{
        fontFamily: "PlusJakartaSansMedium",
        letterSpacing: 0,
      }}
      mode="fixed"
    >
      <TabScreen label={t(translateKey(en.edir.financialregister.income))}>
        <View style={{ flex: 1 }}>{income}</View>
      </TabScreen>
      <TabScreen label={t(translateKey(en.edir.financialregister.expenses))}>
        <View style={{ flex: 1 }}>{expenses}</View>
      </TabScreen>
    </Tabs>
  );
}

export function EdirFinancialRegisterScreen({
  tenantId,
  workspaceId,
  canRead,
  canManage,
  registerHeaderAction,
}: {
  tenantId: string;
  workspaceId: string;
  canRead: boolean;
  canManage: boolean;
  registerHeaderAction: (onPress?: () => void) => void;
}) {
  const { t } = useTranslation();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const queryClient = useQueryClient();
  const [direction, setDirection] = useState<FinancialDirection>("INCOME");

  const incomeQuery = useQuery({
    queryKey: ["edir-financial-register", tenantId, workspaceId, "INCOME"],
    queryFn: () =>
      apiRequest<RegisterData>(registerPath(tenantId, workspaceId, "INCOME")),
    enabled: canRead && direction === "INCOME",
    retry: false,
  });
  const expensesQuery = useQuery({
    queryKey: ["edir-financial-register", tenantId, workspaceId, "EXPENSE"],
    queryFn: () =>
      apiRequest<RegisterData>(registerPath(tenantId, workspaceId, "EXPENSE")),
    enabled: canRead && direction === "EXPENSE",
    retry: false,
  });
  const incomeEntries = useMemo(
    () => mapEntries(incomeQuery.data),
    [incomeQuery.data],
  );
  const expenseEntries = useMemo(
    () => mapEntries(expensesQuery.data),
    [expensesQuery.data],
  );

  const openRecordForm = useCallback(() => {
    if (!canManage) return;
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {t(
            translateKey(
              direction === "INCOME"
                ? en.edir.financialregister.recordIncome
                : en.edir.financialregister.recordExpense,
            ),
          )}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: false,
      children: (
        <FinancialEntryForm
          tenantId={tenantId}
          workspaceId={workspaceId}
          direction={direction}
          onCancel={closeBottomSheet}
          onSaved={() =>
            queryClient.invalidateQueries({
              queryKey: ["edir-financial-register", tenantId, workspaceId],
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
    canManage,
    closeBottomSheet,
    direction,
    openBottomSheet,
    queryClient,
    t,
    tenantId,
    workspaceId,
  ]);

  useEffect(() => {
    registerHeaderAction(canManage ? openRecordForm : undefined);
    return () => registerHeaderAction(undefined);
  }, [canManage, openRecordForm, registerHeaderAction]);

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

  return (
    <View style={{ flex: 1 }}>
      <FinancialRegisterTabs
        direction={direction}
        onChange={setDirection}
        income={
          <FinancialRegisterList
            tenantId={tenantId}
            direction="INCOME"
            entries={incomeEntries}
            total={incomeQuery.data?.total ?? "0"}
            currency={incomeQuery.data?.currency ?? "ETB"}
            loading={incomeQuery.isLoading}
            refreshing={incomeQuery.isRefetching}
            onRefresh={() => void incomeQuery.refetch()}
            error={
              incomeQuery.error
                ? t(
                    translateKey(
                      en.edir.financialregister.weCouldntLoadThisRegister,
                    ),
                  )
                : undefined
            }
            onRetry={() => void incomeQuery.refetch()}
          />
        }
        expenses={
          <FinancialRegisterList
            tenantId={tenantId}
            direction="EXPENSE"
            entries={expenseEntries}
            total={expensesQuery.data?.total ?? "0"}
            currency={expensesQuery.data?.currency ?? "ETB"}
            loading={expensesQuery.isLoading}
            refreshing={expensesQuery.isRefetching}
            onRefresh={() => void expensesQuery.refetch()}
            error={
              expensesQuery.error
                ? t(
                    translateKey(
                      en.edir.financialregister.weCouldntLoadThisRegister,
                    ),
                  )
                : undefined
            }
            onRetry={() => void expensesQuery.refetch()}
          />
        }
      />
    </View>
  );
}
