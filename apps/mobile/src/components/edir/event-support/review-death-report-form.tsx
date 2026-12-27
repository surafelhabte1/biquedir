import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import { Banner } from "@/src/components/ui/design-kit";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { Check, X } from "lucide-react-native";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useModalStore } from "@/src/store/modal.store";
import { getErrorMessage } from "@/src/utils/error-message";
import type { DeathEvent } from "./events-support-model";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export type DeathReportDecision = "CONFIRM" | "REJECT";

export function ReviewDeathReportForm({
  event,
  decision: initialDecision,
  onSubmit,
}: {
  event: DeathEvent;
  decision: DeathReportDecision;
  onSubmit: (input: {
    decision: DeathReportDecision;
    reason?: string;
  }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [decision, setDecision] = useState(initialDecision);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setError("");
    const trimmedReason = reason.trim();
    if (decision === "REJECT" && !trimmedReason) {
      setError(
        translateKey(en.edir.eventsupport.giveAReasonToRejectThisReport),
      );
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        decision,
        ...(decision === "REJECT" ? { reason: trimmedReason } : {}),
      });
      closeBottomSheet();
    } catch (submitError) {
      setError(
        getErrorMessage(
          submitError,
          translateKey(en.edir.eventsupport.couldNotReviewTheDeathReport),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const options: {
    value: DeathReportDecision;
    label: string;
    icon: typeof Check;
  }[] = [
    {
      value: "CONFIRM",
      label: translateKey(en.edir.eventsupport.detail.confirm),
      icon: Check,
    },
    {
      value: "REJECT",
      label: translateKey(en.edir.eventsupport.detail.reject),
      icon: X,
    },
  ];

  return (
    <View style={styles.body}>
      <View
        accessibilityRole="radiogroup"
        style={[styles.segment, { backgroundColor: colors.surfaceVariant }]}
      >
        {options.map((option) => {
          const selected = option.value === decision;
          const Icon = option.icon;
          const color = selected
            ? option.value === "REJECT"
              ? colors.error
              : colors.primary
            : colors.onSurfaceVariant;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: saving }}
              disabled={saving}
              onPress={() => {
                setDecision(option.value);
                setError("");
              }}
              style={[
                styles.segmentItem,
                selected ? { backgroundColor: colors.surface } : undefined,
              ]}
            >
              <Icon size={14} color={color} />
              <Text disableTranslation style={[styles.segmentText, { color }]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Banner
        tone={decision === "REJECT" ? "danger" : "primary"}
        message={
          decision === "CONFIRM"
            ? translateKey(
                en.edir.eventsupport.confirmingWillMarkThePersonDeceased,
              )
            : translateKey(
                en.edir.eventsupport.explainWhyThisReportIsBeingRejected,
              )
        }
      />
      <View
        style={[styles.summary, { backgroundColor: colors.surfaceVariant }]}
      >
        {[
          {
            label: translateKey(en.edir.eventsupport.detail.person),
            value: event.subjectName,
          },
          {
            label: translateKey(en.edir.eventsupport.detail.dateOfDeath),
            value: event.dateOfDeath
              ? new Date(`${event.dateOfDeath}T00:00:00`).toLocaleDateString()
              : translateKey(en.edir.eventsupport.notProvided),
          },
        ].map((row, index) => (
          <View
            key={row.label}
            style={[
              styles.summaryRow,
              index > 0
                ? {
                    borderTopWidth: 1,
                    borderStyle: "dashed",
                    borderTopColor: colors.outlineVariant,
                  }
                : undefined,
            ]}
          >
            <Text
              disableTranslation
              style={[styles.summaryLabel, { color: colors.onSurfaceVariant }]}
            >
              {row.label}
            </Text>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.summaryValue, { color: colors.onSurface }]}
            >
              {row.value}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.reasonField}>
        <Text
          disableTranslation
          style={[styles.reasonLabel, { color: colors.onSurface }]}
        >
          {translateKey(en.edir.eventsupport.rejectionReason)}
        </Text>
        <TextArea
          placeholder={translateKey(
            en.edir.eventsupport.detail.rejectionPlaceholder,
          )}
          mode={textInputMode.OUTLINE}
          value={reason}
          onChangeText={(value: string) => {
            setReason(value);
            if (error) setError("");
          }}
          numberOfLines={3}
          maxLength={500}
          disabled={saving}
        />
      </View>
      {error ? (
        <Text
          disableTranslation
          style={[styles.error, { color: colors.error }]}
        >
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button
          title={
            decision === "CONFIRM"
              ? translateKey(en.edir.eventsupport.confirmReport)
              : translateKey(en.edir.eventsupport.rejectReport)
          }
          onPress={() => void submit()}
          loading={saving}
          disabled={saving}
          className="mb-0 flex-1"
          contentStyle={{ height: 48 }}
          labelStyle={{ fontSize: scale(13) }}
        />
      </View>
    </View>
  );
}

/** Modal: reject a member's death report with a reason. */
export function RejectDeathReportModal({
  onSubmit,
}: {
  onSubmit: (input: { decision: "REJECT"; reason: string }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const closeModal = useModalStore((state) => state.closeModal);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setError(
        translateKey(en.edir.eventsupport.giveAReasonToRejectThisReport),
      );
      return;
    }
    setError("");
    setSaving(true);
    try {
      await onSubmit({ decision: "REJECT", reason: trimmedReason });
      closeModal();
    } catch (submitError) {
      setError(
        getErrorMessage(
          submitError,
          translateKey(en.edir.eventsupport.couldNotReviewTheDeathReport),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.modal}>
      <Text
        disableTranslation
        style={[styles.modalTitle, { color: colors.onSurface }]}
      >
        {translateKey(en.edir.eventsupport.rejectReport)}
      </Text>
      <Text
        disableTranslation
        style={[styles.modalHint, { color: colors.onSurfaceVariant }]}
      >
        {translateKey(en.edir.eventsupport.explainWhyThisReportIsBeingRejected)}
      </Text>
      <TextArea
        label={translateKey(en.edir.eventsupport.rejectionReason)}
        placeholder={translateKey(
          en.edir.eventsupport.detail.rejectionPlaceholder,
        )}
        mode={textInputMode.OUTLINE}
        value={reason}
        onChangeText={(value: string) => {
          setReason(value);
          if (error) setError("");
        }}
        numberOfLines={3}
        maxLength={500}
      />
      {error ? (
        <Text
          disableTranslation
          style={[styles.error, { color: colors.error }]}
        >
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          onPress={closeModal}
          disabled={saving}
          style={[
            styles.modalButton,
            { borderWidth: 1, borderColor: colors.outline },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.modalButtonText, { color: colors.onSurface }]}
          >
            {translateKey(en.common.cancel, "common.cancel")}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => void submit()}
          disabled={saving}
          style={[styles.modalButton, { backgroundColor: colors.error }]}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.onError} />
          ) : (
            <Text
              disableTranslation
              style={[styles.modalButtonText, { color: colors.onError }]}
            >
              {translateKey(en.edir.eventsupport.rejectReport)}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  reasonField: { gap: 6 },
  reasonLabel: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  segment: { flexDirection: "row", borderRadius: 14, padding: 4, gap: 4 },
  segmentItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 42,
    borderRadius: 11,
  },
  segmentText: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  summary: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4 },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 10,
  },
  summaryLabel: { fontSize: scale(12) },
  summaryValue: {
    flexShrink: 1,
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  error: { fontSize: scale(11) },
  actions: { flexDirection: "row", gap: 8 },
  modal: { width: "100%", gap: 12 },
  modalTitle: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  modalHint: { fontSize: scale(11.5), lineHeight: scale(17) },
  modalButton: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalButtonText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
