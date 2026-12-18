import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { Text } from "@/src/components/ui/text";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, Card, Divider, useTheme } from "react-native-paper";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { endOfficeHolder, type GovernanceData } from "../data";
import { useQueryClient } from "@tanstack/react-query";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { DecisionDetails } from "./decision-details";
import { decisionTypeLabel } from "../meeting/meeting-labels";

export type GovernanceSectionData =
  | { kind: "decisions"; data: GovernanceData["decisions"] }
  | { kind: "committees"; data: GovernanceData["committees"] }
  | { kind: "officeHolders"; data: GovernanceData["officeHolders"] };

function dateLabel(value: string | null) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function GovernanceSection({
  section,
  tenantId,
  workspaceId,
  canManage,
}: {
  section: GovernanceSectionData;
  tenantId: string;
  workspaceId: string;
  canManage: boolean;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [endingId, setEndingId] = useState<string | null>(null);

  async function endAppointment(assignmentId: string) {
    setEndingId(assignmentId);
    try {
      await endOfficeHolder(tenantId, workspaceId, assignmentId, {
        effectiveTo: today(),
      });
      await queryClient.invalidateQueries({
        queryKey: ["edir-governance", tenantId, workspaceId],
      });
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.governance.appointmentEnded),
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.governance.couldNotEndAppointment),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setEndingId(null);
    }
  }

  function confirmEnd(assignmentId: string, officeCode: string) {
    if (endingId) return;
    openConfirmationModal({
      title: translateKey(en.edir.governance.endAppointment),
      content: i18n.t(
        translateKey(en.edir.endTheValueAppointmentEffectiveToday),
        { value0: officeCode },
      ),
      okButtonText: translateKey(en.edir.governance.endAppointment2),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void endAppointment(assignmentId),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  const title =
    section.kind === "decisions"
      ? i18n.t(translateKey(en.edir.governance.meetingDecisions))
      : section.kind === "committees"
        ? i18n.t(translateKey(en.edir.governance.committeesTitle))
        : i18n.t(translateKey(en.edir.governance.officeHolders));

  return (
    <Card style={styles.card}>
      <Card.Title title={title} />
      <Card.Content style={styles.content}>
        {section.kind === "decisions" ? (
          section.data.length ? (
            section.data.map((decision) => (
              <View key={decision.decisionId} style={styles.item}>
                <Text disableTranslation variant="titleSmall">
                  {decisionTypeLabel(decision.decisionType)}
                </Text>
                <DecisionDetails text={decision.decisionText} />
                <Text
                  disableTranslation
                  variant="bodySmall"
                  style={{ color: colors.onSurfaceVariant }}
                >
                  {decision.meetingTitle ??
                    i18n.t(translateKey(en.edir.governance.generalDecision))}{" "}
                  {translateKey(en.edir.governance.effective)}{" "}
                  {dateLabel(decision.effectiveDate)}
                </Text>
                <Divider style={styles.divider} />
              </View>
            ))
          ) : (
            <Text disableTranslation>
              {translateKey(en.edir.governance.noDecisionsRecorded)}
            </Text>
          )
        ) : null}
        {section.kind === "committees" ? (
          section.data.length ? (
            section.data.map((committee) => (
              <View key={committee.committeeId} style={styles.item}>
                <Text disableTranslation variant="titleSmall">
                  {committee.name}
                </Text>
                <Text
                  disableTranslation
                  variant="bodySmall"
                  style={{ color: colors.onSurfaceVariant }}
                >
                  {committee.status} · {dateLabel(committee.effectiveFrom)} –{" "}
                  {dateLabel(committee.effectiveTo)}
                </Text>
                <Divider style={styles.divider} />
              </View>
            ))
          ) : (
            <Text disableTranslation>
              {translateKey(en.edir.governance.noCommitteesRecorded)}
            </Text>
          )
        ) : null}
        {section.kind === "officeHolders" ? (
          section.data.length ? (
            section.data.map((holder) => (
              <View key={holder.assignmentId} style={styles.item}>
                <Text disableTranslation variant="titleSmall">
                  {holder.officeCode}
                </Text>
                <Text disableTranslation>
                  {holder.memberName}
                  {holder.memberNumber ? ` · ${holder.memberNumber}` : ""}
                </Text>
                <Text
                  disableTranslation
                  variant="bodySmall"
                  style={{ color: colors.onSurfaceVariant }}
                >
                  {holder.committeeName ??
                    translateKey(en.edir.governance.noCommittee)}{" "}
                  · {dateLabel(holder.effectiveFrom)} –{" "}
                  {dateLabel(holder.effectiveTo)}
                </Text>
                {canManage && !holder.effectiveTo ? (
                  <Button
                    mode="outlined"
                    onPress={() =>
                      confirmEnd(holder.assignmentId, holder.officeCode)
                    }
                    disabled={Boolean(endingId)}
                    loading={endingId === holder.assignmentId}
                    style={styles.endButton}
                  >
                    {i18n.t(translateKey(en.edir.governance.endAppointment2))}
                  </Button>
                ) : null}
                <Divider style={styles.divider} />
              </View>
            ))
          ) : (
            <Text disableTranslation>
              {translateKey(en.edir.governance.noOfficeHoldersRecorded)}
            </Text>
          )
        ) : null}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 10 },
  content: { gap: 8 },
  item: { gap: 6 },
  divider: { marginTop: 6 },
  endButton: { alignSelf: "flex-start", marginTop: 4 },
});
