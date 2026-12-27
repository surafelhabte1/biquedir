import {
  BarChart3,
  Check,
  Lock,
  TrendingDown,
  TrendingUp,
} from "lucide-react-native";
import Button from "@/src/components/ui/button";
import { WorkspaceLoading } from "@/src/components/common/workspace-components";
import { IconTile, Pill } from "@/src/components/ui/design-kit";
import { useSubscriptionChairperson } from "@/src/components/subscription/subscription-route-access";
import { FinancialRegisterList } from "@/src/components/common/financial-register/financial-register-list";
import type {
  FinancialDirection,
  FinancialRegisterEntry,
} from "@/src/components/common/financial-register/types";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  defaultModalProps,
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import i18n from "@/i18n";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { router } from "expo-router";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export type RegisterData = {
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

export function mapEntries(data?: RegisterData): FinancialRegisterEntry[] {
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

// Pill segmented control with lucide icons (paper-tabs only renders
// MaterialCommunityIcons by name). Both lists stay mounted.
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
  const { colors, dark } = useTheme();
  const { t } = useTranslation();
  const tabs: {
    value: FinancialDirection;
    label: string;
    Icon: typeof TrendingUp;
  }[] = [
    {
      value: "INCOME",
      label: t(translateKey(en.edir.financialregister.income)),
      Icon: TrendingUp,
    },
    {
      value: "EXPENSE",
      label: t(translateKey(en.edir.financialregister.expenses)),
      Icon: TrendingDown,
    },
  ];

  return (
    <View style={styles.screen}>
      <View
        accessibilityRole="tablist"
        style={[
          styles.segment,
          { backgroundColor: dark ? colors.surfaceVariant : "#E3ECF2" },
        ]}
      >
        {tabs.map(({ value, label, Icon }) => {
          const selected = value === direction;
          const color = selected ? colors.primary : colors.onSurfaceVariant;
          return (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => onChange(value)}
              style={[
                styles.segmentItem,
                selected && [
                  styles.segmentItemSelected,
                  { backgroundColor: colors.surface },
                ],
              ]}
            >
              <Icon size={scale(15)} color={color} />
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  styles.segmentText,
                  {
                    color,
                    fontFamily: selected
                      ? "PlusJakartaSansBold"
                      : "PlusJakartaSansSemiBold",
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={direction === "INCOME" ? styles.screen : styles.hidden}>
        {income}
      </View>
      <View style={direction === "EXPENSE" ? styles.screen : styles.hidden}>
        {expenses}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: "none" },
  segment: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 13,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  segmentItemSelected: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: { fontSize: scale(12.5) },
  locked: { flex: 1, padding: 16, paddingTop: 20, gap: 14 },
  lockedCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    alignItems: "center",
    gap: 10,
  },
  lockedIconWrap: { marginBottom: 4 },
  lockedBadge: {
    position: "absolute",
    right: -4,
    bottom: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  lockedTitle: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  lockedBody: {
    fontSize: scale(11.5),
    lineHeight: scale(17),
    textAlign: "center",
  },
  lockedFeatures: {
    alignSelf: "stretch",
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
    paddingTop: 12,
    gap: 8,
  },
  lockedFeature: { flexDirection: "row", alignItems: "center", gap: 8 },
  lockedFeatureText: { flex: 1, fontSize: scale(11.5) },
  lockedButton: { marginBottom: 0 },
  lockedButtonContent: { height: 36 },
  lockedButtonLabel: { fontSize: scale(12) },
});

/** The API answers 409 when the plan does not include the register. */
function isPlanRestricted(error: unknown) {
  const response = (
    error as {
      response?: { status?: number; data?: { message?: unknown } };
    } | null
  )?.response;
  return (
    response?.status === 409 &&
    typeof response.data?.message === "string" &&
    response.data.message.includes("not included in this")
  );
}

function PlanLockedState({
  tenantId,
  workspaceId,
}: {
  tenantId: string;
  workspaceId: string;
}) {
  const { colors } = useTheme();
  const { isChairperson } = useSubscriptionChairperson(
    tenantId,
    "EDIR",
    workspaceId,
  );
  const features = [
    en.edir.financialregister.planFeatureRecord,
    en.edir.financialregister.planFeatureReview,
    en.edir.financialregister.planFeatureEvidence,
  ];
  return (
    <View style={styles.locked}>
      <View
        style={[
          styles.lockedCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        <View style={styles.lockedIconWrap}>
          <IconTile icon={BarChart3} tone="primary" size={56} />
          <View
            style={[
              styles.lockedBadge,
              { backgroundColor: colors.primary, borderColor: colors.surface },
            ]}
          >
            <Lock size={11} color={colors.onPrimary} />
          </View>
        </View>
        <View>
          <Pill
            tone="warning"
            label={i18n.t(
              translateKey(en.edir.financialregister.notInYourPlan),
            )}
          />
        </View>
        <Text
          disableTranslation
          style={[styles.lockedTitle, { color: colors.onSurface }]}
        >
          {i18n.t(translateKey(en.edir.financialregister.planLockedTitle))}
        </Text>
        <Text
          disableTranslation
          style={[styles.lockedBody, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(
            translateKey(
              isChairperson
                ? en.edir.financialregister.planLockedBodyChair
                : en.edir.financialregister.planLockedBody,
            ),
          )}
        </Text>
        <View
          style={[
            styles.lockedFeatures,
            { borderTopColor: colors.outlineVariant },
          ]}
        >
          {features.map((feature) => (
            <View key={feature} style={styles.lockedFeature}>
              <Check size={14} color={colors.primary} />
              <Text
                disableTranslation
                style={[styles.lockedFeatureText, { color: colors.onSurface }]}
              >
                {i18n.t(translateKey(feature))}
              </Text>
            </View>
          ))}
        </View>
      </View>
      {isChairperson ? (
        <Button
          title={i18n.t(translateKey(en.edir.financialregister.viewPlans))}
          onPress={() =>
            router.push({
              pathname: "/subscription",
              params: { workspaceId },
            })
          }
          style={styles.lockedButton}
          contentStyle={styles.lockedButtonContent}
          labelStyle={styles.lockedButtonLabel}
        />
      ) : null}
    </View>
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
  const [direction, setDirection] = useState<FinancialDirection>("INCOME");
  const queryClient = useQueryClient();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);

  const incomeQuery = useQuery({
    queryKey: ["edir-financial-register", tenantId, workspaceId, "INCOME"],
    queryFn: () =>
      apiRequest<RegisterData>(registerPath(tenantId, workspaceId, "INCOME"), {
        suppressGlobalErrorToast: true,
      }),
    enabled: canRead && direction === "INCOME",
    retry: false,
  });
  const expensesQuery = useQuery({
    queryKey: ["edir-financial-register", tenantId, workspaceId, "EXPENSE"],
    queryFn: () =>
      apiRequest<RegisterData>(registerPath(tenantId, workspaceId, "EXPENSE"), {
        suppressGlobalErrorToast: true,
      }),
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
    router.push({
      pathname: "/edir/record-financial-entry",
      params: { direction },
    });
  }, [canManage, direction]);

  const openEditForm = useCallback(
    (entry: FinancialRegisterEntry) => {
      closeBottomSheet();
      router.push({
        pathname: "/edir/record-financial-entry",
        params: { direction, entryId: entry.id },
      });
    },
    [closeBottomSheet, direction],
  );

  const deleteEntry = useCallback(
    async (entry: FinancialRegisterEntry) => {
      try {
        await apiRequest(
          `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/financial-register/${encodeURIComponent(entry.id)}`,
          { method: "DELETE" },
        );
      } catch (deleteError) {
        Toast.show({
          type: "error",
          text1: i18n.t(
            translateKey(en.edir.financialregister.couldNotDeleteEntry),
          ),
          text2: getErrorMessage(deleteError, ""),
        });
        return;
      }
      closeBottomSheet();
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.financialregister.entryDeleted)),
      });
      await queryClient.invalidateQueries({
        queryKey: ["edir-financial-register", tenantId, workspaceId],
      });
    },
    [closeBottomSheet, queryClient, tenantId, workspaceId],
  );

  const confirmDelete = useCallback(
    (entry: FinancialRegisterEntry) => {
      openConfirmationModal({
        title: translateKey(en.edir.financialregister.confirmDeleteEntryTitle),
        content: i18n.t(
          translateKey(en.edir.financialregister.confirmDeleteEntryMessage),
          { value0: entry.title },
        ),
        okButtonText: translateKey(en.edir.financialregister.deleteEntry),
        cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
        onOk: () => void deleteEntry(entry),
        onCancel: () => {},
      });
      openModal({
        ...defaultModalProps,
        content: <ConfirmationModal />,
        showLoadingSpin: false,
        widthPercent: 90,
        header: { show: false, showCloseIcon: false },
      });
    },
    [deleteEntry, openConfirmationModal, openModal],
  );

  const planLocked =
    isPlanRestricted(incomeQuery.error) ||
    isPlanRestricted(expensesQuery.error);

  // The first load also tells us whether the plan includes the register.
  const checkingPlan =
    !incomeQuery.data &&
    !incomeQuery.error &&
    !expensesQuery.data &&
    !expensesQuery.error &&
    (incomeQuery.isFetching || expensesQuery.isFetching);

  useEffect(() => {
    registerHeaderAction(
      canManage && !planLocked && !checkingPlan ? openRecordForm : undefined,
    );
    return () => registerHeaderAction(undefined);
  }, [
    canManage,
    planLocked,
    checkingPlan,
    openRecordForm,
    registerHeaderAction,
  ]);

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

  if (checkingPlan) {
    return (
      <WorkspaceLoading
        label={i18n.t(translateKey(en.edir.financialregister.loadingRegister))}
      />
    );
  }

  if (planLocked) {
    return <PlanLockedState tenantId={tenantId} workspaceId={workspaceId} />;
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
            onEditEntry={canManage ? openEditForm : undefined}
            onDeleteEntry={canManage ? confirmDelete : undefined}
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
            onEditEntry={canManage ? openEditForm : undefined}
            onDeleteEntry={canManage ? confirmDelete : undefined}
          />
        }
      />
    </View>
  );
}
