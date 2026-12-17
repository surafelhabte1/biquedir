import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { getErrorMessage } from "@/src/utils/error-message";
import type { DeathEvent } from "./events-support-model";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export type DeathReportDecision = "CONFIRM" | "REJECT";

export function ReviewDeathReportForm({
  event,
  decision,
  onSubmit,
}: {
  event: DeathEvent;
  decision: DeathReportDecision;
  onSubmit: (input: { decision: DeathReportDecision; reason?: string }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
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

  return (
    <View className="gap-3 px-1 pb-4">
      <Text
        disableTranslation
        className="text-sm"
        style={{ color: colors.onSurfaceVariant }}
      >
        {decision === "CONFIRM"
          ? translateKey(
              en.edir.eventsupport.confirmingWillMarkThePersonDeceased,
            )
          : translateKey(
              en.edir.eventsupport.explainWhyThisReportIsBeingRejected,
            )}
      </Text>
      <Text
        disableTranslation
        className="text-sm"
        style={{ color: colors.onSurface }}
      >
        {event.subjectName}
      </Text>
      {decision === "REJECT" ? (
        <TextArea
          label={translateKey(en.edir.eventsupport.rejectionReason)}
          mode={textInputMode.OUTLINE}
          value={reason}
          onChangeText={setReason}
          numberOfLines={4}
          maxLength={500}
        />
      ) : null}
      {error ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {error}
        </Text>
      ) : null}
      <View className="flex-row gap-2">
        <Button
          title={translateKey(en.common.cancel, "common.cancel")}
          mode={buttonMode.OUTLINE}
          onPress={closeBottomSheet}
          disabled={saving}
          className="mb-0 flex-1"
        />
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
        />
      </View>
    </View>
  );
}
