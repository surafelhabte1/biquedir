import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { getErrorMessage } from "@/src/utils/error-message";
import Toast from "@/src/utils/toast";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import type { DeathEvent } from "./events-support-model";

export function RemoveDeathReportForm({
  event,
  requiresNote,
  onSubmit,
  onComplete,
}: {
  event: DeathEvent;
  requiresNote: boolean;
  onSubmit: (note: string) => Promise<"DELETED" | "CANCELLED">;
  onComplete: (status: "DELETED" | "CANCELLED") => void;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const continueAction = () => {
    const trimmedNote = note.trim();
    if (requiresNote && !trimmedNote) {
      setError(translateKey(en.edir.eventsupport.cancellationNoteRequired));
      return;
    }

    openConfirmationModal({
      title: translateKey(
        requiresNote
          ? en.edir.eventsupport.confirmCancelReportTitle
          : en.edir.eventsupport.confirmDeleteReportTitle,
      ),
      content: translateKey(
        requiresNote
          ? en.edir.eventsupport.confirmCancelReport
          : en.edir.eventsupport.confirmDeleteReport,
      ),
      okButtonText: translateKey(
        requiresNote
          ? en.edir.eventsupport.cancelReport
          : en.edir.eventsupport.deleteReport,
      ),
      cancelButtonText: translateKey(en.common.cancel),
      onOk: async () => {
        setSubmitting(true);
        try {
          const status = await onSubmit(trimmedNote);
          closeBottomSheet();
          Toast.show({
            type: "success",
            text1: translateKey(
              status === "DELETED"
                ? en.edir.eventsupport.reportDeleted
                : en.edir.eventsupport.reportCancelled,
            ),
          });
          onComplete(status);
        } catch (submitError) {
          setSubmitting(false);
          Toast.show({
            type: "error",
            text1: translateKey(
              en.edir.eventsupport.couldNotRemoveOrCancelReport,
            ),
            text2: getErrorMessage(
              submitError,
              translateKey(en.common.somethingWentWrong),
            ),
          });
        }
      },
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
    >
      <View className="gap-3 px-1 pb-4">
        <Text
          disableTranslation
          className="text-sm"
          style={{ color: colors.onSurfaceVariant, lineHeight: 25 }}
        >
          {translateKey(
            requiresNote
              ? en.edir.eventsupport.reportWithSupportMustBeCancelled
              : en.edir.eventsupport.reportWithoutSupportCanBeDeleted,
          )}
        </Text>
        <Text
          disableTranslation
          className="text-sm"
          style={{ color: colors.onSurface }}
        >
          {event.subjectName}
        </Text>
        {requiresNote ? (
          <TextArea
            label={translateKey(en.edir.eventsupport.cancellationNote)}
            mode={textInputMode.OUTLINE}
            value={note}
            onChangeText={(value) => {
              setNote(value);
              if (error) setError("");
            }}
            maxLength={500}
            disabled={submitting}
          />
        ) : null}
        {error ? (
          <Text disableTranslation style={{ color: colors.error }}>
            {error}
          </Text>
        ) : null}
        <View className="flex-row gap-2">
          <Button
            title={translateKey(en.common.cancel)}
            mode={buttonMode.OUTLINE}
            onPress={closeBottomSheet}
            disabled={submitting}
            className="mb-0 flex-1"
            textColor={colors.primary}
          />
          <Button
            title={translateKey(
              requiresNote
                ? en.edir.eventsupport.cancelReport
                : en.edir.eventsupport.deleteReport,
            )}
            onPress={continueAction}
            loading={submitting}
            disabled={submitting}
            className="mb-0 flex-1"
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
