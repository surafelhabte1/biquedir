import i18n from "@/i18n";
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  FileText,
  Sheet,
} from "lucide-react-native";
import { Banner, Pill, toneColors } from "@/src/components/ui/design-kit";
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
// Imported up front: a lazy import() of this module could fail with
// "Requiring unknown module" after Metro reloads.
import * as Print from "expo-print";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type {
  EqubCycleCloseout,
  EqubCycle,
  EqubCycleReconciliation,
  EqubSavingPayment,
} from "../../../../../packages/contracts/src/equb";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { formatMoney, WorkspaceMessage } from "./workspace-shared";
import { frequencyLabel } from "./setup/types";
import {
  SearchableFilterListScreen,
  type SearchableListItem,
} from "@/src/components/common/workspace-members";
import { workspacePath, type EqubAvailableActions } from "./workspace-data";
import en from "@/i18n/locales/en.json";
import { FinishOtpDialog, FinishSuccessDialog } from "./finish-otp-dialog";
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

type ReconciliationData = {
  reconciliation: EqubCycleReconciliation;
  closeout: EqubCycleCloseout;
};

type ReconciliationMemberListItem = SearchableListItem & {
  member: EqubCycleReconciliation["members"][number];
};

type EqubHomeTab = "collection" | "draw" | "payout";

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
  const theme = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const queryClient = useQueryClient();
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [pendingAction, setPendingAction] = useState("");
  const [finishOtpVisible, setFinishOtpVisible] = useState(false);
  const [finishSuccessVisible, setFinishSuccessVisible] = useState(false);
  const closeFinishSuccess = () => {
    setFinishSuccessVisible(false);
    void queryClient.invalidateQueries({
      queryKey: ["equb-workspace", tenantId],
    });
    if (router.canGoBack()) router.back();
    else router.replace("/home");
  };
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

  /** Finishes the cycle with the SMS code; throws so the code dialog shows the error. */
  async function finishCycle(code: string) {
    if (!base || pendingAction || exporting) return;
    setPendingAction("finish");
    setActionError("");
    try {
      await apiRequest(`${base}/finish`, {
        method: "POST",
        data: { code },
        suppressGlobalErrorToast: true,
      });
      setFinishOtpVisible(false);
      // Refreshing now could unmount this screen (the cycle leaves "current"),
      // so the workspace is refreshed when the success dialog is closed.
      setTimeout(() => setFinishSuccessVisible(true), 250);
    } catch (error) {
      void query.refetch();
      throw new Error(
        getErrorMessage(
          error,
          translateKey(
            en.equb.reconciliationandclosetsx.weCouldntFinishThisEqub,
          ),
        ),
      );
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
      // The close is confirmed with a six-digit SMS code.
      onOk: () => setFinishOtpVisible(true),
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
  const canDistribute =
    canManage && state.comparisonChecked && netIncome > 0 && !state.distributed;
  const canFinish = canManage && progress.canFinish;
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

  const collected = Number(state.totals.collectedContributions);
  const outstandingTotal = Number(
    progress.steps.contributions.outstandingAmount,
  );
  const expected = collected + outstandingTotal;
  const collectedRatio = expected > 0 ? Math.min(1, collected / expected) : 0;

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
          searchOnly
          renderItem={(item) => {
            const outstanding = Number(item.member.outstandingAmount) > 0;
            return (
              <View
                style={[
                  styles.memberRow,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.outlineVariant,
                  },
                ]}
              >
                <View
                  style={[
                    styles.memberAvatar,
                    { backgroundColor: colors.primaryContainer },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[styles.memberInitials, { color: colors.primary }]}
                  >
                    {initialsOf(item.member.personName || item.name || "")}
                  </Text>
                </View>
                <View style={styles.memberText}>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[styles.memberName, { color: colors.onSurface }]}
                  >
                    {item.member.personName?.trim()
                      ? tr(en.equb.reconciliationandclosetsx.memberTitle, {
                          number: item.member.participationNo,
                          name: item.member.personName.trim(),
                        })
                      : item.name}
                  </Text>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[
                      styles.memberSub,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {outstanding
                      ? tr(en.equb.reconciliationandclosetsx.outstandingValue, {
                          amount: formatMoney(item.member.outstandingAmount),
                        })
                      : tr(en.equb.reconciliationandclosetsx.savedReceived, {
                          saved: formatMoney(item.member.paidAmount),
                          received: formatMoney(item.member.returnedAmount),
                        })}
                  </Text>
                </View>
                <Pill
                  tone={outstanding ? "danger" : "success"}
                  label={tr(
                    outstanding
                      ? en.equb.reconciliationandclosetsx.outstanding
                      : en.equb.reconciliationandclosetsx.memberSettledShort,
                  )}
                />
              </View>
            );
          }}
        />
      );
    }

    const goTo = (tab: EqubHomeTab) =>
      router.replace({ pathname: "/home", params: { tab } });
    const success = toneColors(theme, "success").fg;
    const checklist: ChecklistItem[] = [
      {
        key: "draw",
        title: tr(en.equb.reconciliationandclosetsx.openDraw),
        description:
          progress.steps.draw.remaining > 0
            ? tr(en.equb.reconciliationandclosetsx.roundsNeedWinner, {
                count: progress.steps.draw.remaining,
              })
            : tr(en.equb.reconciliationandclosetsx.allRoundsDrawn),
        done: progress.steps.draw.remaining === 0,
        onPress: actions.readCycles ? () => goTo("draw") : undefined,
      },
      {
        key: "payout",
        title: tr(en.equb.reconciliationandclosetsx.openPayouts),
        description:
          progress.steps.payout.remaining > 0
            ? tr(en.equb.reconciliationandclosetsx.payoutsNotFinished, {
                count: progress.steps.payout.remaining,
              })
            : tr(en.equb.reconciliationandclosetsx.allPayoutsFinished),
        done: progress.steps.payout.remaining === 0,
        onPress: actions.readCycles ? () => goTo("payout") : undefined,
      },
      {
        key: "collections",
        title: tr(en.equb.reconciliationandclosetsx.openCollections),
        description:
          Number(progress.steps.contributions.outstandingAmount) > 0
            ? tr(en.equb.reconciliationandclosetsx.stillToCollectValue, {
                amount: money(
                  progress.steps.contributions.outstandingAmount,
                  state.currency,
                ),
              })
            : tr(en.equb.reconciliationandclosetsx.allRoundsCollected),
        done: Number(progress.steps.contributions.outstandingAmount) <= 0,
        onPress: actions.readSavings ? () => goTo("collection") : undefined,
      },
      ...(Number(progress.steps.returns.amount) > 0
        ? [
            {
              key: "returns",
              title: tr(en.equb.reconciliationandclosetsx.savingsReturns),
              description: tr(
                en.equb.reconciliationandclosetsx.stillToReturnValue,
                {
                  amount: money(progress.steps.returns.amount, state.currency),
                },
              ),
              done: false,
              onPress: actions.readCycles ? () => goTo("payout") : undefined,
            },
          ]
        : []),
      {
        key: "reconcile",
        title: tr(en.equb.reconciliationandclosetsx.moneyCheck),
        description: moneyCheckDescription,
        done: state.comparisonChecked,
        action:
          canManage && state.canReconcile && !state.comparisonChecked
            ? {
                label:
                  difference === 0
                    ? tr(en.equb.reconciliationandclosetsx.checkTotals)
                    : tr(en.equb.reconciliationandclosetsx.recordDifference),
                loading: pendingAction === "reconcile",
                onPress: () => void runAction("reconcile"),
              }
            : undefined,
        onPress:
          actions.readCycles &&
          state.canReconcile &&
          !state.reconciled &&
          !state.comparisonChecked &&
          difference !== 0
            ? () => goTo("payout")
            : undefined,
      },
      ...(netIncome > 0
        ? [
            {
              key: "distribute",
              title: tr(en.equb.reconciliationandclosetsx.shareIncome),
              description: incomeDescription,
              done: state.distributed,
              action: canDistribute
                ? {
                    label: tr(en.equb.reconciliationandclosetsx.recordPayout),
                    loading: pendingAction === "distribute",
                    onPress: () => void runAction("distribute"),
                  }
                : undefined,
            },
          ]
        : []),
    ];

    return (
      <View style={styles.screen}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.hero, { backgroundColor: colors.primary }]}>
            <View style={styles.heroBlob} />
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.heroEyebrow, { color: colors.onPrimary }]}
            >
              {[
                cycle.name,
                cycle.snapshot?.rules?.frequencyCode
                  ? i18n.t(frequencyLabel(cycle.snapshot.rules.frequencyCode))
                  : undefined,
                progress.roundsTotal
                  ? tr(en.equb.reconciliationandclosetsx.roundsCount, {
                      count: progress.roundsTotal,
                    })
                  : undefined,
              ]
                .filter(Boolean)
                .join(" · ")
                .toUpperCase()}
            </Text>
            <View style={styles.heroStats}>
              {(
                [
                  [en.equb.reconciliationandclosetsx.collected, collected],
                  [en.equb.reconciliationandclosetsx.expected, expected],
                  [
                    en.equb.reconciliationandclosetsx.outstanding,
                    outstandingTotal,
                  ],
                ] as const
              ).map(([label, value]) => (
                <View key={label} style={styles.heroStat}>
                  <Text
                    disableTranslation
                    style={[styles.heroStatLabel, { color: colors.onPrimary }]}
                  >
                    {tr(label)}
                  </Text>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[styles.heroStatValue, { color: colors.onPrimary }]}
                  >
                    {formatMoney(String(value))}
                  </Text>
                </View>
              ))}
            </View>
            <View style={styles.heroTrack}>
              <View
                style={[
                  styles.heroFill,
                  { width: `${Math.round(collectedRatio * 100)}%` },
                ]}
              />
            </View>
          </View>

          {actionError ? <Banner tone="danger" message={actionError} /> : null}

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
              style={[styles.cardTitle, { color: colors.onSurface }]}
            >
              {tr(en.equb.reconciliationandclosetsx.beforeYouFinish)}
            </Text>
            {checklist.map((item, index) => (
              <ChecklistRow
                key={item.key}
                item={item}
                last={index === checklist.length - 1}
                disabled={Boolean(pendingAction || exporting)}
              />
            ))}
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
            <Text
              disableTranslation
              style={[styles.cardTitle, { color: colors.onSurface }]}
            >
              {tr(en.equb.reconciliationandclosetsx.financialSummary)}
            </Text>
            <View>
              <AmountRow
                label={tr(en.equb.overviewtsx.paidOut)}
                value={money(
                  Number(state.totals.payoutsFulfilled) +
                    Number(state.totals.returnedToLeavingMembers),
                  state.currency,
                )}
              />
              <AmountRow
                label={tr(en.equb.reconciliationandclosetsx.income)}
                value={money(state.totals.income, state.currency)}
                color={success}
              />
              <AmountRow
                label={tr(en.common.expenses)}
                value={money(state.totals.expenses, state.currency)}
                color={colors.error}
              />
              <AmountRow
                label={tr(en.equb.reconciliationandclosetsx.netIncome)}
                value={money(netIncome, state.currency)}
                last={difference === 0}
              />
              {difference !== 0 ? (
                <AmountRow
                  label={tr(en.equb.difference)}
                  value={money(Math.abs(difference), state.currency)}
                  color={colors.error}
                  last
                />
              ) : null}
            </View>
            {state.latest?.reconciledAt ? (
              <Text
                disableTranslation
                style={[styles.caption, { color: colors.onSurfaceVariant }]}
              >
                {`${tr(en.equb.reconciliationandclosetsx.lastChecked)} ${formatDate(state.latest.reconciledAt)}`}
              </Text>
            ) : null}
          </View>

          {actions.readSavings ? (
            <View style={styles.exportActions}>
              {(
                [
                  ["pdf", FileText, en.equb.reconciliationandclosetsx.pdf],
                  ["xlsx", Sheet, en.equb.reconciliationandclosetsx.excel],
                ] as const
              ).map(([format, Icon, label]) => (
                <Pressable
                  key={format}
                  accessibilityRole="button"
                  disabled={Boolean(exporting || pendingAction)}
                  onPress={() => confirmExport(format)}
                  android_ripple={{ color: "rgba(0,0,0,0.06)" }}
                  style={[
                    styles.exportButton,
                    {
                      borderColor: colors.outlineVariant,
                      backgroundColor: colors.surface,
                      opacity: exporting && exporting !== format ? 0.6 : 1,
                    },
                  ]}
                >
                  {exporting === format ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Icon size={18} color={colors.primary} />
                  )}
                  <Text
                    disableTranslation
                    style={[styles.exportLabel, { color: colors.primary }]}
                  >
                    {tr(label)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text
              disableTranslation
              style={[styles.caption, { color: colors.onSurfaceVariant }]}
            >
              {tr(
                en.equb.reconciliationandclosetsx.paymentRecordAccessRequired,
              )}
            </Text>
          )}
        </ScrollView>
        {canManage ? (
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
              title={translateKey(en.equb.reconciliationandclosetsx.finishEqub)}
              onPress={() => confirmFinish(state)}
              disabled={!canFinish || Boolean(pendingAction || exporting)}
              mode={buttonMode.CONTAINED}
              style={styles.button}
            />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      {base ? (
        <FinishOtpDialog
          visible={finishOtpVisible}
          base={base}
          onCancel={() => setFinishOtpVisible(false)}
          onConfirm={finishCycle}
        />
      ) : null}
      <FinishSuccessDialog
        visible={finishSuccessVisible}
        onDone={closeFinishSuccess}
      />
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

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?"
  );
}

type ChecklistItem = {
  key: string;
  title: string;
  description: string;
  done: boolean;
  /** Opens the screen where the work is done. */
  onPress?: () => void;
  /** An inline action that completes the step here. */
  action?: { label: string; loading: boolean; onPress: () => void };
};

function ChecklistRow({
  item,
  last,
  disabled,
}: {
  item: ChecklistItem;
  last: boolean;
  disabled: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const tone = toneColors(theme, item.done ? "success" : "warning");
  const Icon = item.done ? CircleCheck : CircleAlert;
  return (
    <Pressable
      accessibilityRole={item.onPress ? "button" : undefined}
      disabled={!item.onPress}
      onPress={item.onPress}
      android_ripple={item.onPress ? { color: "rgba(0,0,0,0.05)" } : undefined}
      style={[
        styles.checkRow,
        !last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.outlineVariant,
        },
      ]}
    >
      <Icon size={20} color={colors.surface} fill={tone.fg} />
      <View style={styles.checkText}>
        <Text
          disableTranslation
          style={[styles.checkTitle, { color: colors.onSurface }]}
        >
          {item.title}
        </Text>
        <Text
          disableTranslation
          style={[styles.checkDescription, { color: colors.onSurfaceVariant }]}
        >
          {item.description}
        </Text>
      </View>
      {item.action ? (
        <Button
          title={item.action.label}
          onPress={item.action.onPress}
          loading={item.action.loading}
          disabled={disabled}
          mode={buttonMode.CONTAINED}
          style={styles.checkAction}
          contentStyle={styles.checkActionContent}
          labelStyle={styles.checkActionLabel}
        />
      ) : item.onPress ? (
        <ChevronRight size={18} color={colors.onSurfaceVariant} />
      ) : null}
    </Pressable>
  );
}

function AmountRow({
  label,
  value,
  color,
  last = false,
}: {
  label: string;
  value: string;
  color?: string;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.amountRow,
        !last && {
          borderBottomWidth: 1,
          borderStyle: "dashed",
          borderBottomColor: colors.outlineVariant,
        },
      ]}
    >
      <Text
        disableTranslation
        style={[styles.amountLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        style={[styles.amountValue, { color: color ?? colors.onSurface }]}
      >
        {value}
      </Text>
    </View>
  );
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
  content: { padding: 12, paddingBottom: 20, gap: 10 },
  button: { marginBottom: 0 },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  cardTitle: {
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansBold",
    marginBottom: 2,
  },
  hero: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
    overflow: "hidden",
  },
  heroBlob: {
    position: "absolute",
    right: -50,
    top: -60,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  heroEyebrow: {
    fontSize: scale(9.5),
    letterSpacing: 1,
    fontFamily: "PlusJakartaSansBold",
    opacity: 0.85,
  },
  heroStats: { flexDirection: "row", gap: 8 },
  heroStat: { flex: 1, minWidth: 0, gap: 1 },
  heroStatLabel: { fontSize: scale(10), opacity: 0.85 },
  heroStatValue: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  heroTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.22)",
    overflow: "hidden",
  },
  heroFill: { height: 5, borderRadius: 3, backgroundColor: "#7DD3FC" },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 9,
  },
  checkText: { flex: 1, minWidth: 0, gap: 1 },
  checkTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  checkDescription: { fontSize: scale(10.5), lineHeight: scale(15) },
  checkAction: { width: undefined, marginBottom: 0, borderRadius: 10 },
  checkActionContent: { height: 32, paddingHorizontal: 2 },
  checkActionLabel: {
    fontSize: scale(10.5),
    marginVertical: 0,
    marginHorizontal: 10,
  },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
  },
  amountLabel: { flexShrink: 1, fontSize: scale(11.5) },
  amountValue: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "right",
  },
  caption: { fontSize: scale(10), lineHeight: scale(15), paddingBottom: 8 },
  exportActions: { flexDirection: "row", gap: 10 },
  exportButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 42,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  exportLabel: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  footer: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  memberAvatar: {
    width: scale(34),
    height: scale(34),
    borderRadius: scale(17),
    alignItems: "center",
    justifyContent: "center",
  },
  memberInitials: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  memberText: { flex: 1, minWidth: 0, gap: 1 },
  memberName: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  memberSub: { fontSize: scale(10.5) },
});
