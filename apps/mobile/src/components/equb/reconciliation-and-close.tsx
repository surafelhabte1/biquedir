import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useRouter } from "expo-router";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type {
  EqubCycleCloseout,
  EqubCycle,
  EqubCycleReconciliation,
} from "../../../../../packages/contracts/src/equb";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { formatMoney, SectionTitle, WorkspaceMessage } from "./workspace-shared";
import { workspacePath, type EqubAvailableActions } from "./workspace-data";

type ThemeColors = ReturnType<typeof useTheme>["colors"];

type ReconciliationData = {
  reconciliation: EqubCycleReconciliation;
  closeout: EqubCycleCloseout;
};

type WorkStep = "draw" | "payout" | "contributions" | "returns";
type EqubHomeTab = "collection" | "draw" | "payout";

const workStepActions: Record<
  WorkStep,
  { label: string; tab: EqubHomeTab }
> = {
  draw: { label: "Open draw", tab: "draw" },
  payout: { label: "Open payouts", tab: "payout" },
  contributions: { label: "Open collections", tab: "collection" },
  returns: { label: "Open payouts", tab: "payout" },
};

export function EqubReconciliationAndClose({
  tenantId,
  workspaceId,
  cycle,
  actions,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle | null;
  actions: EqubAvailableActions;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [pendingAction, setPendingAction] = useState("");
  const [actionError, setActionError] = useState("");
  const [membersExpanded, setMembersExpanded] = useState(false);

  const cycleId = cycle?.equbCycleId;
  const base = cycleId
    ? `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}`
    : "";
  const queryKey = ["equb-reconciliation", tenantId, workspaceId, cycleId];
  const query = useQuery({
    queryKey,
    enabled: Boolean(cycleId && actions.readCycles),
    retry: false,
    queryFn: async (): Promise<ReconciliationData> => {
      const [reconciliation, closeout] = await Promise.all([
        apiRequest<EqubCycleReconciliation>(`${base}/reconciliation`),
        apiRequest<EqubCycleCloseout>(`${base}/closeout`),
      ]);
      return { reconciliation, closeout };
    },
  });

  async function runAction(action: "reconcile" | "distribute") {
    if (!base || pendingAction) return;
    setPendingAction(action);
    setActionError("");
    try {
      await apiRequest(`${base}/${action}`, { method: "POST", data: {} });
      const refreshed = await query.refetch();
      if (refreshed.error) throw refreshed.error;
      Toast.show({
        type: "success",
        text1: action === "reconcile" ? "Money check recorded" : "Income payout recorded",
      });
    } catch (error) {
      setActionError(getErrorMessage(error, "We couldn't complete this step."));
    } finally {
      setPendingAction("");
    }
  }

  async function finishCycle() {
    if (!base || pendingAction) return;
    setPendingAction("finish");
    setActionError("");
    try {
      await apiRequest(`${base}/finish`, { method: "POST", data: {} });
      await queryClient.invalidateQueries({
        queryKey: ["equb-workspace", tenantId],
      });
      Toast.show({
        type: "success",
        text1: "EQUB finished",
        text2: "It is now part of your history.",
      });
      if (router.canGoBack()) router.back();
      else router.replace("/home");
    } catch (error) {
      setActionError(getErrorMessage(error, "We couldn't finish this EQUB."));
      await query.refetch();
    } finally {
      setPendingAction("");
    }
  }

  function confirmFinish(state: EqubCycleReconciliation) {
    const discrepancy = Math.abs(Number(state.discrepancyAmount));
    const hasDiscrepancy = !state.reconciled;
    openConfirmationModal({
      title: hasDiscrepancy ? "Close with a difference?" : "Finish this EQUB?",
      content: hasDiscrepancy
        ? `The money check shows a difference of ${money(discrepancy, state.currency)}. Close this EQUB with the difference recorded?`
        : "All round payouts and member obligations are settled. Finish this EQUB and move it to history?",
      okButtonText: "Finish EQUB",
      cancelButtonText: "Cancel",
      onOk: () => void finishCycle(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  if (!actions.readCycles) {
    return (
      <WorkspaceMessage
        title="Access restricted"
        description="You do not have permission to view cycle reconciliation."
      />
    );
  }
  if (!cycle || !cycleId) {
    return (
      <WorkspaceMessage
        title="No open EQUB cycle"
        description="There is no current cycle to reconcile or close."
      />
    );
  }
  if (query.isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
        <Text style={{ color: colors.onSurfaceVariant }}>
          Loading cycle totals...
        </Text>
      </View>
    );
  }
  if (query.error || !query.data) {
    return (
      <WorkspaceMessage
        title="Reconciliation unavailable"
        description={getErrorMessage(
          query.error,
          "We could not load cycle reconciliation. Check your connection and try again.",
        )}
        action={
          <Button
            title="Try again"
            onPress={() => void query.refetch()}
            loading={query.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
            style={styles.button}
          />
        }
      />
    );
  }

  const { reconciliation: state, closeout: progress } = query.data;
  const activeCycle = cycle.lifecycleStatus === "ACTIVE";
  const canManage = actions.activateCycles && activeCycle;
  const difference = Number(state.discrepancyAmount);
  const netIncome = Number(state.netIncome);
  const workStep =
    progress.nextStep === "draw" ||
    progress.nextStep === "payout" ||
    progress.nextStep === "contributions" ||
    progress.nextStep === "returns"
      ? progress.nextStep
      : undefined;
  const workAction = workStep ? workStepActions[workStep] : undefined;
  const canOpenWorkAction =
    workAction &&
    (workAction.tab === "collection" ? actions.readSavings : actions.readCycles);
  const reconciliationStatus = !state.canReconcile
    ? "Waiting"
    : state.reconciled
      ? "Done"
      : state.comparisonChecked
        ? "Difference recorded"
        : difference === 0
          ? "Ready"
          : "Review";
  const canDistribute =
    canManage &&
    state.reconciled &&
    netIncome > 0 &&
    !state.distributed;
  const canFinish = canManage && progress.canFinish;
  const nextStepDescription = closeoutStepDescription(
    progress,
    state.currency,
  );
  const moneyCheckDescription = !state.canReconcile
    ? "Finish round work first."
    : state.reconciled
      ? "Collected savings match the payments."
      : state.comparisonChecked
        ? "The difference is recorded. You may close after confirming."
        : difference === 0
          ? "Amounts match. Save the check."
          : difference > 0
            ? `${money(difference, state.currency)} is not matched. Review payouts.`
            : `Payments are ${money(Math.abs(difference), state.currency)} more than collections. Review payouts.`;
  const incomeDescription = state.distributed
    ? "Payout recorded."
    : netIncome > 0
      ? `${money(state.distributable, state.currency)} left to share.`
      : "No money left to share.";
  const finishDescription =
    state.comparisonChecked && !state.reconciled
      ? "A difference is recorded. You may close after confirming."
      : state.distributed
        ? incomeDescription
        : netIncome > 0
          ? incomeDescription
          : canFinish
            ? "Everything is ready."
            : "Complete the money check first.";

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        eyebrow="EQUB / CLOSEOUT"
        title={cycle.name ?? "Cycle reconciliation"}
        description="Review the cycle totals, record the money check, and finish the cycle."
      />

      {actionError ? (
        <View
          style={[
            styles.errorBanner,
            { backgroundColor: colors.errorContainer, borderColor: colors.error },
          ]}
        >
          <Text
            disableTranslation
            style={{ color: colors.onErrorContainer }}
          >
            {actionError}
          </Text>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
        <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
          Finish round work
        </Text>
        <StepRow
          index="1"
          title="Draw and pay every round"
          description={nextStepDescription}
          done={!workStep}
          status={workStep ? "Needs action" : "Done"}
          colors={colors}
        />
        {progress.steps.draw.remaining > 0 ? (
          <SummaryRow
            label="Rounds needing a winner"
            value={String(progress.steps.draw.remaining)}
            colors={colors}
          />
        ) : null}
        {progress.steps.payout.remaining > 0 ? (
          <SummaryRow
            label="Winner payments remaining"
            value={String(progress.steps.payout.remaining)}
            colors={colors}
          />
        ) : null}
        {Number(progress.steps.contributions.outstandingAmount) > 0 ? (
          <SummaryRow
            label="Still to collect"
            value={money(progress.steps.contributions.outstandingAmount, state.currency)}
            colors={colors}
          />
        ) : null}
        {Number(progress.steps.returns.amount) > 0 ? (
          <SummaryRow
            label="Savings still to return"
            value={money(progress.steps.returns.amount, state.currency)}
            colors={colors}
          />
        ) : null}
        {workStep && workAction && canOpenWorkAction ? (
          <Button
            title={workAction.label}
            onPress={() =>
              router.replace({
                pathname: "/home",
                params: { tab: workAction.tab },
              })
            }
            mode={buttonMode.OUTLINE}
            textColor={colors.primary}
            style={styles.button}
          />
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
        <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
          Check the money
        </Text>
        <StepRow
          index="2"
          title="Reconcile collected savings and payouts"
          description={moneyCheckDescription}
          done={state.reconciled}
          status={reconciliationStatus}
          colors={colors}
        />
        <MoneyRow
          label="Collected from members"
          value={money(state.totals.collectedContributions, state.currency)}
          colors={colors}
        />
        <MoneyRow
          label="Paid out"
          value={money(
            Number(state.totals.payoutsFulfilled) +
              Number(state.totals.returnedToLeavingMembers),
            state.currency,
          )}
          detail={`Winners ${money(state.totals.payoutsFulfilled, state.currency)} · Savings returned ${money(state.totals.returnedToLeavingMembers, state.currency)}`}
          colors={colors}
        />
        <MoneyRow
          label="Difference"
          value={money(Math.abs(difference), state.currency)}
          emphasis
          colors={colors}
        />
        {state.latest?.reconciledAt ? (
          <Text
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            Last checked {formatDate(state.latest.reconciledAt)}
          </Text>
        ) : null}
        {canManage && state.canReconcile && !state.comparisonChecked ? (
          <Button
            title={
              pendingAction === "reconcile"
                ? "Checking..."
                : difference === 0
                  ? "Check totals"
                  : "Record difference"
            }
            onPress={() => void runAction("reconcile")}
            loading={pendingAction === "reconcile"}
            disabled={Boolean(pendingAction)}
            mode={buttonMode.CONTAINED}
            style={styles.button}
          />
        ) : null}
        {actions.readCycles &&
        state.canReconcile &&
        !state.reconciled &&
        !state.comparisonChecked &&
        difference !== 0 ? (
          <Button
            title="Review payouts"
            onPress={() =>
              router.replace({
                pathname: "/home",
                params: { tab: "payout" },
              })
            }
            mode={buttonMode.OUTLINE}
            textColor={colors.primary}
            style={styles.button}
          />
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
        <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
          Finish EQUB
        </Text>
        <StepRow
          index="3"
          title="Distribute income and close"
          description={finishDescription}
          done={progress.canFinish}
          status={progress.canFinish ? "Ready" : "Waiting"}
          colors={colors}
        />
        <MoneyRow
          label="Total income"
          value={money(state.totals.income, state.currency)}
          colors={colors}
        />
        <MoneyRow
          label="Expenses"
          value={money(state.totals.expenses, state.currency)}
          colors={colors}
        />
        <MoneyRow
          label="Left to share"
          value={money(Math.max(netIncome, 0), state.currency)}
          emphasis
          colors={colors}
        />
        {state.distributed ? (
          <Text style={[styles.caption, { color: colors.onSurfaceVariant }]}>
            Payout recorded.
          </Text>
        ) : null}
        {canDistribute ? (
          <Button
            title={
              pendingAction === "distribute" ? "Saving..." : "Record payout"
            }
            onPress={() => void runAction("distribute")}
            loading={pendingAction === "distribute"}
            disabled={Boolean(pendingAction)}
            mode={buttonMode.OUTLINE}
            textColor={colors.primary}
            style={styles.button}
          />
        ) : null}
        {canFinish ? (
          <Button
            title="Finish EQUB"
            onPress={() => confirmFinish(state)}
            disabled={Boolean(pendingAction)}
            mode={buttonMode.CONTAINED}
            style={styles.button}
          />
        ) : null}
      </View>

      {state.members.length > 0 ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
          ]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ expanded: membersExpanded }}
            onPress={() => setMembersExpanded((expanded) => !expanded)}
            style={styles.memberHeader}
          >
            <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
              Member details ({state.members.length})
            </Text>
            <Text style={{ color: colors.primary }}>
              {membersExpanded ? "Hide" : "Show"}
            </Text>
          </TouchableOpacity>
          {membersExpanded
            ? state.members.map((member) => (
                <View
                  key={member.cycleParticipationId}
                  style={[
                    styles.member,
                    { borderTopColor: colors.outlineVariant },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[styles.memberName, { color: colors.onSurface }]}
                  >
                    {member.personName ??
                      `Member #${member.participationNo}`}
                  </Text>
                  <SummaryRow
                    label="Saved"
                    value={money(member.paidAmount, state.currency)}
                    colors={colors}
                  />
                  <SummaryRow
                    label="Received"
                    value={money(member.returnedAmount, state.currency)}
                    colors={colors}
                  />
                  <SummaryRow
                    label="Net income share"
                    value={money(member.distributionShare, state.currency)}
                    colors={colors}
                  />
                </View>
              ))
            : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

function StepRow({
  index,
  title,
  description,
  done,
  status,
  colors,
}: {
  index: string;
  title: string;
  description: string;
  done: boolean;
  status: "Done" | "Needs action" | "Waiting" | "Review" | "Ready" | "Difference recorded";
  colors: ThemeColors;
}) {
  const accent = done
    ? colors.primary
    : status === "Needs action" || status === "Review" || status === "Difference recorded"
      ? colors.error
      : status === "Ready"
        ? colors.primary
        : colors.onSurfaceVariant;
  return (
    <View style={styles.stepRow}>
      <View style={[styles.stepNumber, { backgroundColor: colors.primaryContainer }]}>
        <Text style={[styles.stepNumberText, { color: colors.primary }]}>
          {done ? "✓" : index}
        </Text>
      </View>
      <View style={styles.stepCopy}>
        <Text style={[styles.stepTitle, { color: colors.onSurface }]}>
          {title}
        </Text>
        <Text
          disableTranslation
          style={[styles.body, { color: accent }]}
        >
          {description}
        </Text>
      </View>
      <Text style={[styles.status, { color: accent }]}>
        {status}
      </Text>
    </View>
  );
}

function MoneyRow({
  label,
  value,
  detail,
  emphasis = false,
  colors,
}: {
  label: string;
  value: string;
  detail?: string;
  emphasis?: boolean;
  colors: ThemeColors;
}) {
  return (
    <View style={[styles.moneyCell, { backgroundColor: colors.surfaceVariant }]}>
      <Text style={[styles.moneyLabel, { color: colors.onSurfaceVariant }]}>
        {label}
      </Text>
      <Text
        disableTranslation
        style={[
          styles.moneyValue,
          { color: emphasis ? colors.primary : colors.onSurface },
        ]}
      >
        {value}
      </Text>
      {detail ? (
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

function SummaryRow({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: ThemeColors;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.body, { color: colors.onSurfaceVariant }]}>
        {label}
      </Text>
      <Text
        disableTranslation
        style={[styles.summaryValue, { color: colors.onSurface }]}
      >
        {value}
      </Text>
    </View>
  );
}

function closeoutStepDescription(
  progress: EqubCycleCloseout,
  currency: string,
) {
  switch (progress.nextStep) {
    case "draw":
      return `${progress.steps.draw.remaining} round${progress.steps.draw.remaining === 1 ? "" : "s"} need a winner.`;
    case "payout":
      return `${progress.steps.payout.remaining} winner payment${progress.steps.payout.remaining === 1 ? "" : "s"} left.`;
    case "contributions":
      return `${money(progress.steps.contributions.outstandingAmount, currency)} still to collect.`;
    case "returns":
      return `${money(progress.steps.returns.amount, currency)} still to return.`;
    default:
      return "All round payments and savings returns are done.";
  }
}

function money(value: string | number, currency: string) {
  return `${formatMoney(String(value))} ${currency}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  content: {
    padding: 16,
    paddingBottom: 28,
    gap: 12,
  },
  button: {
    marginBottom: 0,
  },
  card: {
    padding: 16,
    borderWidth: 1,
    borderRadius: 14,
    gap: 12,
  },
  cardTitle: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumberText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  stepCopy: {
    flex: 1,
    gap: 3,
  },
  stepTitle: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  body: {
    fontSize: scale(11),
    lineHeight: scale(17),
  },
  status: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
    flexShrink: 0,
    textAlign: "right",
  },
  moneyCell: {
    padding: 12,
    borderRadius: 10,
    gap: 4,
  },
  moneyLabel: {
    fontSize: scale(10),
  },
  moneyValue: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
    flexWrap: "wrap",
  },
  caption: {
    fontSize: scale(10),
    lineHeight: scale(15),
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  summaryValue: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "right",
  },
  errorBanner: {
    padding: 12,
    borderWidth: 1,
    borderRadius: 10,
  },
  memberHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  member: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 8,
  },
  memberName: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
