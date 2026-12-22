import i18n from "@/i18n";
import { TabScreen, Tabs, TabsProvider } from "react-native-paper-tabs";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useRouter } from "expo-router";
import * as FileSystem from "expo-file-system/legacy";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme, type MD3Theme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type {
  EqubCycleCloseout,
  EqubCycle,
  EqubCycleReconciliation,
  EqubSavingPayment,
} from "../../../../../packages/contracts/src/equb";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  formatMoney,
  SectionTitle,
  WorkspaceMessage,
} from "./workspace-shared";
import {
  SearchableFilterListScreen,
  type SearchableListItem,
} from "@/src/components/common/workspace-members";
import { workspacePath, type EqubAvailableActions } from "./workspace-data";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  buildEqubReconciliationExcel,
  buildEqubReconciliationHtml,
  equbReportFilename,
} from "./reconciliation-report";

import {
  prepareReportDownload,
  saveReportDownload,
  openReportDownload,
} from "./report-download";

type ThemeColors = MD3Theme["colors"];

type ReconciliationData = {
  reconciliation: EqubCycleReconciliation;
  closeout: EqubCycleCloseout;
};

type ReconciliationMemberListItem = SearchableListItem & {
  member: EqubCycleReconciliation["members"][number];
};

type WorkStep = "draw" | "payout" | "contributions" | "returns";
type EqubHomeTab = "collection" | "draw" | "payout";

const workStepActions: Record<WorkStep, { label: string; tab: EqubHomeTab }> = {
  draw: {
    label: translateKey(en.equb.reconciliationandclosetsx.openDraw),
    tab: "draw",
  },
  payout: {
    label: translateKey(en.equb.reconciliationandclosetsx.openPayouts),
    tab: "payout",
  },
  contributions: {
    label: translateKey(en.equb.reconciliationandclosetsx.openCollections),
    tab: "collection",
  },
  returns: {
    label: translateKey(en.equb.reconciliationandclosetsx.openPayouts),
    tab: "payout",
  },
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
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);
  const exportInProgress = useRef(false);
  const [actionError, setActionError] = useState("");
  const [memberPage, setMemberPage] = useState(1);
  const [memberPageSize, setMemberPageSize] = useState(10);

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
    if (!base || pendingAction || exporting) return;
    setPendingAction(action);
    setActionError("");
    try {
      await apiRequest(`${base}/${action}`, { method: "POST", data: {} });
      const refreshed = await query.refetch();
      if (refreshed.error) throw refreshed.error;
      Toast.show({
        type: "success",
        text1:
          action === "reconcile"
            ? "Money check recorded"
            : "Income payout recorded",
      });
    } catch (error) {
      setActionError(
        getErrorMessage(
          error,
          translateKey(
            en.equb.reconciliationandclosetsx.weCouldntCompleteThisStep,
          ),
        ),
      );
    } finally {
      setPendingAction("");
    }
  }

  async function finishCycle() {
    if (!base || pendingAction || exporting) return;
    setPendingAction("finish");
    setActionError("");
    try {
      await apiRequest(`${base}/finish`, { method: "POST", data: {} });
      await queryClient.invalidateQueries({
        queryKey: ["equb-workspace", tenantId],
      });
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.reconciliationandclosetsx.equbFinished),
        text2: translateKey(
          en.equb.reconciliationandclosetsx.itIsNowPartOfYourHistory,
        ),
      });
      if (router.canGoBack()) router.back();
      else router.replace("/home");
    } catch (error) {
      setActionError(
        getErrorMessage(
          error,
          translateKey(
            en.equb.reconciliationandclosetsx.weCouldntFinishThisEqub,
          ),
        ),
      );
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
      okButtonText: translateKey(en.equb.reconciliationandclosetsx.finishEqub),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void finishCycle(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  function confirmExport(format: "pdf" | "xlsx") {
    if (!cycle || exporting || pendingAction || exportInProgress.current)
      return;
    const generatedAt = new Date().toISOString();
    const closed = ["COMPLETED", "CLOSED", "FINISHED", "ARCHIVED"].includes(
      cycle.lifecycleStatus,
    );
    const filename = equbReportFilename(
      cycle.name,
      generatedAt,
      format,
      closed ? "close-equb" : "reconciliation",
    );
    openConfirmationModal({
      title: i18n.t(
        translateKey(
          format === "pdf"
            ? en.equb.reconciliationandclosetsx.confirmPdfDownload
            : en.equb.reconciliationandclosetsx.confirmExcelDownload,
        ),
      ),
      content: `${filename}\n\n${
        Platform.OS === "ios"
          ? i18n.t(
              translateKey(
                en.equb.reconciliationandclosetsx.iosDownloadInstructions,
              ),
            )
          : Platform.OS === "web"
            ? format === "pdf"
              ? i18n.t(
                  translateKey(
                    en.equb.reconciliationandclosetsx
                      .webPdfDownloadInstructions,
                  ),
                )
              : i18n.t(
                  translateKey(
                    en.equb.reconciliationandclosetsx
                      .webExcelDownloadInstructions,
                  ),
                )
            : i18n.t(
                translateKey(
                  en.equb.reconciliationandclosetsx.androidDownloadInstructions,
                ),
              )
      }`,
      okButtonText: translateKey(
        format === "pdf"
          ? en.equb.reconciliationandclosetsx.exportPdf
          : en.equb.reconciliationandclosetsx.exportExcel,
      ),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void exportReport(format, filename, generatedAt),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  async function exportReport(
    format: "pdf" | "xlsx",
    filename: string,
    generatedAt: string,
  ) {
    if (
      !base ||
      !cycle ||
      !cycleId ||
      exportInProgress.current ||
      pendingAction
    )
      return;
    if (!actions.readSavings) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.equb.reconciliationandclosetsx.paymentRecordAccessRequired,
        ),
      });
      return;
    }
    exportInProgress.current = true;
    setExporting(format);
    let temporaryUri: string | undefined;
    let printWindow: Window | null = null;
    try {
      if (Platform.OS === "web" && format === "pdf") {
        printWindow = window.open("", "_blank");
        if (!printWindow)
          throw new Error(
            i18n.t(
              translateKey(
                en.equb.reconciliationandclosetsx.allowPopupsToSavePdf,
              ),
            ),
          );
      }
      const directory = await prepareReportDownload();
      if (Platform.OS !== "web" && !directory) {
        Toast.show({
          type: "info",
          text1: i18n.t(
            translateKey(en.equb.reconciliationandclosetsx.downloadCancelled),
          ),
          text2: i18n.t(
            translateKey(en.equb.reconciliationandclosetsx.noFileSaved),
          ),
        });
        return;
      }
      const [reconciliation, closeout, payments] = await Promise.all([
        apiRequest<EqubCycleReconciliation>(`${base}/reconciliation`),
        apiRequest<EqubCycleCloseout>(`${base}/closeout`),
        apiRequest<EqubSavingPayment[]>(`${base}/savings/history`),
      ]);
      const report = { cycle, reconciliation, closeout, payments, generatedAt };
      const mimeType =
        format === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      if (Platform.OS === "web" && format === "pdf") {
        if (!printWindow)
          throw new Error(
            i18n.t(
              translateKey(en.equb.reconciliationandclosetsx.pdfWindowClosed),
            ),
          );
        printWindow.document.open();
        printWindow.document.write(buildEqubReconciliationHtml(report));
        printWindow.document.close();
        printWindow.document.title = filename.replace(/\.pdf$/, "");
        printWindow.focus();
        printWindow.print();
        printWindow = null;
        // A browser print dialog does not report whether the user saved a file.
        Toast.show({
          type: "info",
          text1: i18n.t(
            translateKey(en.equb.reconciliationandclosetsx.finishPdfDownload),
          ),
        });
        return;
      }
      let fileData: Uint8Array | string;
      if (format === "xlsx") {
        const bytes = await buildEqubReconciliationExcel(
          report,
          i18n.t(
            translateKey(
              en.equb.reconciliationandclosetsx.reconciliationWorksheet,
            ),
          ),
        );
        if (Platform.OS === "web") {
          const url = URL.createObjectURL(
            new Blob([new Uint8Array(bytes)], { type: mimeType }),
          );
          const link = document.createElement("a");
          link.href = url;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 60000);
          Toast.show({
            type: "success",
            text1: i18n.t(
              translateKey(en.equb.reconciliationandclosetsx.downloadStarted),
            ),
            text2: i18n.t(
              translateKey(
                en.equb.reconciliationandclosetsx.openBrowserDownloads,
              ),
            ),
          });
          return;
        }
        fileData = bytes;
      } else {
        const Print = await import("expo-print");
        const printed = await Print.printToFileAsync({
          html: buildEqubReconciliationHtml(report),
          base64: true,
        });
        temporaryUri = printed.uri;
        if (!printed.base64)
          throw new Error(
            i18n.t(
              translateKey(en.equb.reconciliationandclosetsx.emptyGeneratedPdf),
            ),
          );
        fileData = printed.base64;
      }
      if (!directory)
        throw new Error(
          i18n.t(
            translateKey(
              en.equb.reconciliationandclosetsx.chooseDownloadFolder,
            ),
          ),
        );
      const savedFile = await saveReportDownload(
        fileData,
        filename,
        mimeType,
        directory,
      );
      Toast.show({
        type: "success",
        text1: i18n.t(
          translateKey(en.equb.reconciliationandclosetsx.reportDownloaded),
        ),
        text2: `${directory.name} / ${savedFile.name}`,
      });
      const opened = await openReportDownload(savedFile.uri, mimeType);
      if (!opened) {
        Toast.show({
          type: "success",
          text1: i18n.t(
            translateKey(
              en.equb.reconciliationandclosetsx.savedFileCouldNotOpen,
            ),
          ),
          text2: i18n.t(
            translateKey(
              en.equb.reconciliationandclosetsx.openSavedFileLocation,
            ),
            { folder: directory.name, filename: savedFile.name },
          ),
        });
      }
    } catch (error) {
      printWindow?.close();
      Toast.show({
        type: "error",
        text1: i18n.t(
          translateKey(
            en.equb.reconciliationandclosetsx.couldNotDownloadReport,
          ),
        ),
        text2: getErrorMessage(
          error,
          i18n.t(translateKey(en.equb.reconciliationandclosetsx.downloadRetry)),
        ),
      });
    } finally {
      if (temporaryUri)
        await FileSystem.deleteAsync(temporaryUri, { idempotent: true }).catch(
          () => {},
        );
      exportInProgress.current = false;
      setExporting(null);
    }
  }

  if (!actions.readCycles) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.historyscreentsx.accessRestricted)}
        description={translateKey(
          en.equb.reconciliationandclosetsx
            .youDoNotHavePermissionToViewCycleReconciliation,
        )}
      />
    );
  }
  if (!cycle || !cycleId) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.reconciliationandclosetsx.noOpenEqubCycle)}
        description={translateKey(
          en.equb.reconciliationandclosetsx
            .thereIsNoCurrentCycleToReconcileOrClose,
        )}
      />
    );
  }
  if (query.isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
        <Text style={{ color: colors.onSurfaceVariant }}>
          {translateKey(en.equb.reconciliationandclosetsx.loadingCycleTotals)}
        </Text>
      </View>
    );
  }
  if (query.error || !query.data) {
    return (
      <WorkspaceMessage
        title={translateKey(
          en.equb.reconciliationandclosetsx.reconciliationUnavailable,
        )}
        description={getErrorMessage(
          query.error,
          translateKey(
            en.equb.reconciliationandclosetsx
              .weCouldNotLoadCycleReconciliationCheckYourConnectionAndTryAgain,
          ),
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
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
    (workAction.tab === "collection"
      ? actions.readSavings
      : actions.readCycles);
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
    canManage && state.comparisonChecked && netIncome > 0 && !state.distributed;
  const canFinish = canManage && progress.canFinish;
  const nextStepDescription = closeoutStepDescription(progress, state.currency);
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

  const memberItems: ReconciliationMemberListItem[] = state.members.map(
    (member) => ({
      id: member.cycleParticipationId,
      name:
        member.personName?.trim() ||
        i18n.t(translateKey(en.equb.reconciliationandclosetsx.memberNumber), {
          number: member.participationNo,
        }),
      status: Number(member.outstandingAmount) > 0 ? "OUTSTANDING" : "SETTLED",
      searchText: [
        member.participationNo,
        member.paidAmount,
        member.returnedAmount,
        member.outstandingAmount,
        member.distributionShare,
      ].join(" "),
      member,
    }),
  );

  const renderTabContent = (tab: "overview" | "members") => {
    if (tab === "members") {
      return (
        <SearchableFilterListScreen<ReconciliationMemberListItem>
          items={memberItems}
          totalCount={memberItems.length}
          page={memberPage}
          pageSize={memberPageSize}
          onPageChange={setMemberPage}
          onPageSizeChange={(nextPageSize) => {
            setMemberPageSize(nextPageSize);
            setMemberPage(1);
          }}
          clientSidePagination
          title={translateKey(en.equb.reconciliationandclosetsx.membersTab)}
          filterLabel={translateKey(
            en.equb.reconciliationandclosetsx.memberContributionStatus,
          )}
          searchPlaceholder={translateKey(
            en.equb.members.searchNamePhoneOrPosition,
          )}
          searchAccessibilityLabel={translateKey(en.equb.searchEqubMembers)}
          pageSizeLabel={translateKey(en.members.membersPerPage)}
          clearSearchAccessibilityLabel={translateKey(
            en.members.clearMemberSearch,
          )}
          emptyTitle={translateKey(
            en.equb.reconciliationandclosetsx.noReconciliationMembers,
          )}
          noResultsMessage={translateKey(en.members.noMembersMatchTheseFilters)}
          onSearch={() => setMemberPage(1)}
          collapsible={true}
          renderItem={(item) => (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.memberName, { color: colors.onSurface }]}
              >
                {item.name}
              </Text>
              <SummaryRow
                label={translateKey(
                  en.equb.reconciliationandclosetsx.memberContributionStatus,
                )}
                value={i18n.t(
                  translateKey(
                    Number(item.member.outstandingAmount) > 0
                      ? en.equb.reconciliationandclosetsx.memberOutstanding
                      : en.equb.reconciliationandclosetsx.memberSettled,
                  ),
                )}
                colors={colors}
              />
              <SummaryRow
                label={translateKey(en.equb.saved, "equb.saved")}
                value={money(item.member.paidAmount, state.currency)}
                colors={colors}
              />
              <SummaryRow
                label={translateKey(en.equb.received, "equb.received")}
                value={money(item.member.returnedAmount, state.currency)}
                colors={colors}
              />
              <SummaryRow
                label={translateKey(
                  en.equb.reconciliationandclosetsx.memberOutstandingAmount,
                )}
                value={money(item.member.outstandingAmount, state.currency)}
                colors={colors}
              />
              <SummaryRow
                label={translateKey(
                  en.equb.reconciliationandclosetsx.netIncomeShare,
                )}
                value={money(item.member.distributionShare, state.currency)}
                colors={colors}
              />
            </View>
          )}
        />
      );
    }

    return (
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle
          description={translateKey(
            en.equb.reconciliationandclosetsx
              .reviewTheCycleTotalsRecordTheMoneyCheckAndFinishTheCycle,
          )}
        />

        {actionError ? (
          <View
            style={[
              styles.errorBanner,
              {
                backgroundColor: colors.errorContainer,
                borderColor: colors.error,
              },
            ]}
          >
            <Text disableTranslation style={{ color: colors.onErrorContainer }}>
              {actionError}
            </Text>
          </View>
        ) : null}

        <>
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
              {translateKey(en.equb.reconciliationandclosetsx.finishRoundWork)}
            </Text>
            <StepRow
              index="1"
              title={translateKey(
                en.equb.reconciliationandclosetsx.drawAndPayEveryRound,
              )}
              description={nextStepDescription}
              done={!workStep}
              status={workStep ? "Needs action" : "Done"}
              colors={colors}
            />
            {progress.steps.draw.remaining > 0 ? (
              <SummaryRow
                label={translateKey(
                  en.equb.reconciliationandclosetsx.roundsNeedingAWinner,
                )}
                value={String(progress.steps.draw.remaining)}
                colors={colors}
              />
            ) : null}
            {progress.steps.payout.remaining > 0 ? (
              <SummaryRow
                label={translateKey(
                  en.equb.reconciliationandclosetsx.winnerPaymentsRemaining,
                )}
                value={String(progress.steps.payout.remaining)}
                colors={colors}
              />
            ) : null}
            {Number(progress.steps.contributions.outstandingAmount) > 0 ? (
              <SummaryRow
                label={translateKey(
                  en.equb.reconciliationandclosetsx.stillToCollect,
                )}
                value={money(
                  progress.steps.contributions.outstandingAmount,
                  state.currency,
                )}
                colors={colors}
              />
            ) : null}
            {Number(progress.steps.returns.amount) > 0 ? (
              <SummaryRow
                label={translateKey(
                  en.equb.reconciliationandclosetsx.savingsStillToReturn,
                )}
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

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
              {translateKey(en.equb.reconciliationandclosetsx.checkTheMoney)}
            </Text>
            <StepRow
              index="2"
              title={translateKey(
                en.equb.reconciliationandclosetsx
                  .reconcileCollectedSavingsAndPayouts,
              )}
              description={moneyCheckDescription}
              done={state.comparisonChecked}
              status={reconciliationStatus}
              colors={colors}
            />
            <MoneyRow
              label={translateKey(
                en.equb.reconciliationandclosetsx.collectedFromMembers,
              )}
              value={money(state.totals.collectedContributions, state.currency)}
              colors={colors}
            />
            <MoneyRow
              label={translateKey(en.equb.overviewtsx.paidOut)}
              value={money(
                Number(state.totals.payoutsFulfilled) +
                  Number(state.totals.returnedToLeavingMembers),
                state.currency,
              )}
              detail={i18n.t(
                translateKey(en.equb.winnersValueSavingsReturnedValue),
                {
                  value0: money(state.totals.payoutsFulfilled, state.currency),
                  value1: money(
                    state.totals.returnedToLeavingMembers,
                    state.currency,
                  ),
                },
              )}
              colors={colors}
            />
            <MoneyRow
              label={translateKey(en.equb.difference, "equb.difference")}
              value={money(Math.abs(difference), state.currency)}
              emphasis
              colors={colors}
            />
            {state.latest?.reconciledAt ? (
              <Text
                style={[styles.caption, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.equb.reconciliationandclosetsx.lastChecked)}{" "}
                {formatDate(state.latest.reconciledAt)}
              </Text>
            ) : null}
            {canManage && state.canReconcile && !state.comparisonChecked ? (
              <Button
                title={
                  pendingAction === "reconcile"
                    ? "Checking..."
                    : difference === 0
                      ? translateKey(
                          en.equb.reconciliationandclosetsx.checkTotals,
                        )
                      : translateKey(
                          en.equb.reconciliationandclosetsx.recordDifference,
                        )
                }
                onPress={() => void runAction("reconcile")}
                loading={pendingAction === "reconcile"}
                disabled={Boolean(pendingAction || exporting)}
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
                title={translateKey(
                  en.equb.reconciliationandclosetsx.reviewPayouts,
                )}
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

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
              {translateKey(en.equb.reconciliationandclosetsx.finishEqub)}
            </Text>
            <StepRow
              index="3"
              title={translateKey(
                en.equb.reconciliationandclosetsx.distributeIncomeAndClose,
              )}
              description={finishDescription}
              done={progress.canFinish}
              status={progress.canFinish ? "Ready" : "Waiting"}
              colors={colors}
            />
            <MoneyRow
              label={translateKey(en.equb.overviewtsx.totalIncome)}
              value={money(state.totals.income, state.currency)}
              colors={colors}
            />
            <MoneyRow
              label={translateKey(en.common.expenses, "common.expenses")}
              value={money(state.totals.expenses, state.currency)}
              colors={colors}
            />
            <MoneyRow
              label={translateKey(
                en.equb.reconciliationandclosetsx.leftToShare,
              )}
              value={money(Math.max(netIncome, 0), state.currency)}
              emphasis
              colors={colors}
            />
            {state.distributed ? (
              <Text
                style={[styles.caption, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.equb.reconciliationandclosetsx.payoutRecorded)}
              </Text>
            ) : null}
            {canDistribute ? (
              <Button
                title={
                  pendingAction === "distribute" ? "Saving..." : "Record payout"
                }
                onPress={() => void runAction("distribute")}
                loading={pendingAction === "distribute"}
                disabled={Boolean(pendingAction || exporting)}
                mode={buttonMode.OUTLINE}
                textColor={colors.primary}
                style={styles.button}
              />
            ) : null}
            {canManage ? (
              <Button
                title={translateKey(
                  en.equb.reconciliationandclosetsx.finishEqub,
                )}
                onPress={() => confirmFinish(state)}
                disabled={!canFinish || Boolean(pendingAction || exporting)}
                mode={buttonMode.CONTAINED}
                style={styles.button}
              />
            ) : null}
          </View>
        </>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
            {translateKey(
              en.equb.reconciliationandclosetsx.exportDetailedReport,
            )}
          </Text>
          <Text style={[styles.caption, { color: colors.onSurfaceVariant }]}>
            {translateKey(
              en.equb.reconciliationandclosetsx
                .reportIncludesMembersArrearsCollectionsAndReconciliation,
            )}
          </Text>
          {actions.readSavings ? (
            <View style={styles.exportActions}>
              <Button
                title={translateKey(
                  exporting === "pdf"
                    ? en.equb.reconciliationandclosetsx.preparingPdf
                    : en.equb.reconciliationandclosetsx.exportPdf,
                )}
                onPress={() => confirmExport("pdf")}
                loading={exporting === "pdf"}
                disabled={Boolean(exporting || pendingAction)}
                mode={buttonMode.CONTAINED}
                labelStyle={{ fontSize: scale(13) }}
                style={{ ...styles.button, ...styles.exportButton }}
              />
              <Button
                title={translateKey(
                  exporting === "xlsx"
                    ? en.equb.reconciliationandclosetsx.preparingExcel
                    : en.equb.reconciliationandclosetsx.exportExcel,
                )}
                onPress={() => confirmExport("xlsx")}
                loading={exporting === "xlsx"}
                disabled={Boolean(exporting || pendingAction)}
                mode={buttonMode.OUTLINE}
                textColor={colors.primary}
                labelStyle={{ fontSize: scale(13) }}
                style={{ ...styles.button, ...styles.exportButton }}
              />
            </View>
          ) : (
            <Text style={[styles.caption, { color: colors.onSurfaceVariant }]}>
              {translateKey(
                en.equb.reconciliationandclosetsx.paymentRecordAccessRequired,
              )}
            </Text>
          )}
        </View>
      </ScrollView>
    );
  };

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
          tabHeaderStyle={{ marginHorizontal: 16, marginTop: 16 }}
          tabLabelStyle={{
            fontFamily: "PlusJakartaSansMedium",
            letterSpacing: 0,
          }}
          mode="fixed"
        >
          <TabScreen
            label={i18n.t(
              translateKey(en.equb.reconciliationandclosetsx.overviewTab),
            )}
          >
            {renderTabContent("overview")}
          </TabScreen>
          <TabScreen
            label={i18n.t(
              translateKey(en.equb.reconciliationandclosetsx.membersTab),
            )}
          >
            {renderTabContent("members")}
          </TabScreen>
        </Tabs>
      </TabsProvider>
    </View>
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
  status:
    | "Done"
    | "Needs action"
    | "Waiting"
    | "Review"
    | "Ready"
    | "Difference recorded";
  colors: ThemeColors;
}) {
  const accent = done
    ? colors.primary
    : status === "Needs action" ||
        status === "Review" ||
        status === "Difference recorded"
      ? colors.error
      : status === "Ready"
        ? colors.primary
        : colors.onSurfaceVariant;
  return (
    <View style={styles.stepRow}>
      <View
        style={[
          styles.stepNumber,
          { backgroundColor: colors.primaryContainer },
        ]}
      >
        <Text style={[styles.stepNumberText, { color: colors.primary }]}>
          {done ? "✓" : index}
        </Text>
      </View>
      <View style={styles.stepCopy}>
        <Text style={[styles.stepTitle, { color: colors.onSurface }]}>
          {title}
        </Text>
        <Text disableTranslation style={[styles.body, { color: accent }]}>
          {description}
        </Text>
      </View>
      <Text style={[styles.status, { color: accent }]}>{status}</Text>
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
    <View
      style={[styles.moneyCell, { backgroundColor: colors.surfaceVariant }]}
    >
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
  screen: { flex: 1 },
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
  exportActions: {
    flexDirection: "row",
    gap: 10,
  },
  exportButton: {
    flex: 1,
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
