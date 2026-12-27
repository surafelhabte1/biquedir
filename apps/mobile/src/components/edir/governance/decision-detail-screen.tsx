import { Text } from "@/src/components/ui/text";
import { IconTile, Pill } from "@/src/components/ui/design-kit";
import { useModalStore } from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ChevronRight, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  deleteGovernanceDecision,
  loadGovernanceData,
  loadMeetingData,
} from "../data";
import {
  decisionTypeLabel,
  meetingStatusLabel,
} from "../meeting/meeting-labels";
import {
  decisionVisual,
  longDateTime,
  mediumDate,
  meetingStatusTone,
  Panel,
} from "../meeting/meeting-ui";
import { formatWeekdayDate } from "../contributions/types";
import { CollapsibleText } from "./decision-details";
import {
  CodeConfirmationModal,
  generateConfirmationCode,
} from "@/src/components/common/code-confirmation-modal";

function Row({
  label,
  value,
  sub,
  onPress,
  first,
}: {
  label: string;
  value: string;
  sub?: string;
  onPress?: () => void;
  first?: boolean;
}) {
  const { colors } = useTheme();
  const body = (
    <View
      style={[
        styles.row,
        !first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.outlineVariant,
        },
      ]}
    >
      <Text
        disableTranslation
        style={[styles.rowLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <View style={styles.rowRight}>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[
            styles.rowValue,
            { color: onPress ? colors.primary : colors.onSurface },
          ]}
        >
          {value}
        </Text>
        {sub ? (
          <Text
            disableTranslation
            style={[styles.rowSub, { color: colors.primary }]}
          >
            {sub}
          </Text>
        ) : null}
      </View>
      {onPress ? <ChevronRight size={16} color={colors.primary} /> : null}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="link" onPress={onPress}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

export function DecisionDetailScreen({
  tenantId,
  workspaceId,
  decisionId,
  canReadMeetings,
  canDelete,
}: {
  tenantId: string;
  workspaceId: string;
  decisionId: string;
  canReadMeetings: boolean;
  canDelete: boolean;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const openModal = useModalStore((state) => state.openModal);
  const query = useQuery({
    queryKey: ["edir-governance", tenantId, workspaceId],
    queryFn: () => loadGovernanceData(tenantId, workspaceId),
    retry: false,
  });
  const meetingsQuery = useQuery({
    queryKey: ["edir-meetings", tenantId, workspaceId],
    queryFn: () => loadMeetingData(tenantId, workspaceId),
    enabled: canReadMeetings,
    retry: false,
  });
  const decision = query.data?.decisions.find(
    (item) => item.decisionId === decisionId,
  );
  const meeting = decision?.meetingId
    ? meetingsQuery.data?.meetings.find(
        (item) => item.meetingId === decision.meetingId,
      )
    : undefined;

  if (query.isLoading) {
    return <ActivityIndicator style={{ marginTop: 40 }} />;
  }
  if (!decision) {
    return (
      <View style={styles.center}>
        <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
          {query.error instanceof Error
            ? query.error.message
            : i18n.t(translateKey(en.edir.meeting.decisionNotFound))}
        </Text>
      </View>
    );
  }

  // The server refuses removal once the meeting is closed.
  const deletable = canDelete && meeting?.status !== "CLOSED";
  const visual = decisionVisual(decision.decisionType);

  async function remove() {
    if (!decision) return;
    setDeleting(true);
    try {
      await deleteGovernanceDecision(
        tenantId,
        workspaceId,
        decision.decisionId,
      );
      await queryClient.invalidateQueries({
        queryKey: ["edir-governance", tenantId, workspaceId],
      });
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.governance.decisionRemoved)),
      });
      router.back();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: i18n.t(translateKey(en.edir.governance.couldNotRemoveDecision)),
        text2: getErrorMessage(
          error,
          i18n.t(translateKey(en.edir.governance.pleaseTryAgain)),
        ),
      });
    } finally {
      setDeleting(false);
    }
  }

  function confirmRemove() {
    if (deleting) return;
    const phrase = generateConfirmationCode();
    const closeModal = () => useModalStore.getState().closeModal();
    openModal({
      content: (
        <CodeConfirmationModal
          phrase={phrase}
          title={en.edir.meeting.confirmDeleteDecisionTitle}
          instructions={en.edir.meeting.enterDeleteDecisionCodeInstructions}
          confirmLabel={en.edir.meeting.deleteDecision}
          danger
          onCancel={closeModal}
          onConfirm={() => {
            closeModal();
            void remove();
          }}
        />
      ),
      showLoadingSpin: false,
      widthPercent: 90,
      dismissable: false,
      header: { show: false, showCloseIcon: false },
    });
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <Panel style={styles.hero}>
          <IconTile icon={visual.icon} tone={visual.tone} size={44} />
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text
              disableTranslation
              style={[styles.heroTitle, { color: colors.onSurface }]}
            >
              {decisionTypeLabel(decision.decisionType)}
            </Text>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.small, { color: colors.onSurfaceVariant }]}
            >
              {decision.meetingTitle ??
                i18n.t(translateKey(en.edir.governance.generalDecision))}
            </Text>
          </View>
          {meeting ? (
            <Pill
              label={meetingStatusLabel(meeting.status)}
              tone={meetingStatusTone(meeting.status)}
            />
          ) : null}
        </Panel>

        <Panel style={{ paddingVertical: 4 }}>
          <Row
            first
            label={i18n.t(translateKey(en.edir.governance.decisionType))}
            value={decisionTypeLabel(decision.decisionType)}
          />
          <Row
            label={i18n.t(translateKey(en.edir.meeting.meeting))}
            value={
              decision.meetingTitle ??
              i18n.t(translateKey(en.edir.governance.generalDecision))
            }
            onPress={
              decision.meetingId
                ? () =>
                    router.push({
                      pathname: "/edir/meeting/[meetingId]",
                      params: { meetingId: decision.meetingId! },
                    })
                : undefined
            }
          />
          {meeting?.scheduledAt ? (
            <Row
              label={i18n.t(translateKey(en.edir.meeting.meetingDate))}
              value={longDateTime(meeting.scheduledAt)}
            />
          ) : null}
          <Row
            label={i18n.t(translateKey(en.edir.meeting.effectiveDate))}
            value={
              decision.effectiveDate
                ? mediumDate(decision.effectiveDate)
                : i18n.t(translateKey(en.edir.meeting.noEffectiveDate))
            }
            sub={
              decision.effectiveDate
                ? formatWeekdayDate(decision.effectiveDate)
                : undefined
            }
          />
          <Row
            label={i18n.t(translateKey(en.edir.meeting.recordedOn))}
            value={mediumDate(decision.createdAt)}
          />
        </Panel>

        <Panel style={{ gap: 8 }}>
          <Text
            disableTranslation
            style={[styles.panelTitle, { color: colors.onSurface }]}
          >
            {i18n.t(translateKey(en.edir.governance.decisionDetails))}
          </Text>
          <CollapsibleText text={decision.decisionText} />
        </Panel>
      </ScrollView>

      {deletable ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            onPress={confirmRemove}
            disabled={deleting}
            style={[
              styles.deleteButton,
              { borderColor: colors.error, opacity: deleting ? 0.6 : 1 },
            ]}
          >
            {deleting ? (
              <ActivityIndicator size="small" color={colors.error} />
            ) : (
              <Trash2 size={18} color={colors.error} />
            )}
            <Text
              disableTranslation
              style={[styles.deleteText, { color: colors.error }]}
            >
              {i18n.t(translateKey(en.edir.meeting.deleteDecision))}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 24, gap: 10 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  hero: { flexDirection: "row", alignItems: "center", gap: 12 },
  heroTitle: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  small: { fontSize: scale(11) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
  },
  rowLabel: { fontSize: scale(11.5) },
  rowRight: { flex: 1, alignItems: "flex-end", gap: 2 },
  rowValue: {
    textAlign: "right",
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  rowSub: { fontSize: scale(10.5), textAlign: "right" },
  panelTitle: { fontSize: scale(13.5), fontFamily: "PlusJakartaSansBold" },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  deleteButton: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  deleteText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
});
