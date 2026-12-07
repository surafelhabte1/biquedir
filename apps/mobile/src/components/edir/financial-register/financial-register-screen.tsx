import { FinancialDirectionToggle, FinancialRegisterList } from "@/src/components/common/financial-register/financial-register-list";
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
import { FinancialEntryForm } from "./financial-entry-form";
import i18n from "@/i18n";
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
    source: string;
    paymentMethod?: string | null;
  }[];
  total: string;
  currency: string;
};

function entryDetails(entry: RegisterData["entries"][number]) {
  return [
    entry.source === "MEMBER_PAYMENT"
      ? i18n.t(translateKey(en.edir.financialregister.memberPayment))
      : entry.source === "BENEFIT_SUPPORT"
        ? i18n.t(translateKey(en.audit.recordTypes.memberSupport))
        : i18n.t(translateKey(en.edir.financialregister.manualEntry)),
    entry.paymentMethod?.replaceAll("_", " ").toLocaleLowerCase(),
    entry.reference,
  ]
    .filter(Boolean)
    .join(" · ");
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
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const queryClient = useQueryClient();
  const [direction, setDirection] = useState<FinancialDirection>("INCOME");
  const queryKey = [
    "edir-financial-register",
    tenantId,
    workspaceId,
    direction,
  ] as const;
  const { data, error, isLoading, refetch } = useQuery({
    queryKey,
    queryFn: () =>
      apiRequest<RegisterData>(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/financial-register/${direction === "INCOME" ? "income" : "expenses"}`,
      ),
    enabled: canRead,
    retry: false,
  });
  const entries = useMemo<FinancialRegisterEntry[]>(
    () =>
      (data?.entries ?? []).map((entry) => ({
        id: entry.entryId,
        title: entry.description,
        category: entry.category,
        amount: entry.amount,
        currency: data?.currency ?? "ETB",
        date: entry.occurredAt,
        details: entryDetails(entry),
        searchText: entry.reference ?? "",
      })),
    [data],
  );

  const openRecordForm = useCallback(() => {
    if (!canManage) return;
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {translateKey(en.edir.financialregister.record, "edir.financialregister.record")} {direction === "INCOME" ? "income" : "expense"}
        </Text>
      ),
      snapPoints: ["85%"],
      children: (
        <FinancialEntryForm
          tenantId={tenantId}
          workspaceId={workspaceId}
          direction={direction}
          onCancel={closeBottomSheet}
          onSaved={() =>
            queryClient.invalidateQueries({ queryKey: ["edir-financial-register", tenantId, workspaceId] })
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
            en.edir.financialregister.youDoNotHavePermissionToViewThisFinancialRegister,
          )}
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1">
      <FinancialDirectionToggle
        value={direction}
        onChange={setDirection}
      />
      <FinancialRegisterList
        key={direction}
        direction={direction}
        entries={entries}
        total={data?.total ?? "0"}
        currency={data?.currency ?? "ETB"}
        loading={isLoading}
        error={error ? "We couldn't load this register." : undefined}
        onRetry={() => void refetch()}
      />
    </View>
  );
}
