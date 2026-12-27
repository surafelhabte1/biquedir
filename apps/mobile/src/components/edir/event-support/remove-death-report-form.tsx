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
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { scale } from "react-native-size-matters";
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
      <View style={formStyles.body}>
        {requiresNote ? (
          <TextArea
            label={translateKey(en.edir.eventsupport.cancellationNote)}
            minRows={4}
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
          <Text
            disableTranslation
            style={[formStyles.error, { color: colors.error }]}
          >
            {error}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={continueAction}
          disabled={submitting}
          style={[
            formStyles.action,
            { backgroundColor: colors.error, opacity: submitting ? 0.6 : 1 },
          ]}
        >
          {submitting ? (
            <ActivityIndicator size="small" color={colors.onError} />
          ) : null}
          <Text
            disableTranslation
            style={[formStyles.actionText, { color: colors.onError }]}
          >
            {translateKey(
              requiresNote
                ? en.edir.eventsupport.cancelReport
                : en.edir.eventsupport.deleteReport,
            )}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Modal: delete a report, or cancel it with a note when support was paid. */
export function RemoveDeathReportModal({
  requiresNote,
  onSubmit,
  onComplete,
}: {
  requiresNote: boolean;
  onSubmit: (note: string) => Promise<"DELETED" | "CANCELLED">;
  onComplete: (status: "DELETED" | "CANCELLED") => void;
}) {
  const { colors } = useTheme();
  const closeModal = useModalStore((state) => state.closeModal);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const trimmedNote = note.trim();
    if (requiresNote && !trimmedNote) {
      setError(translateKey(en.edir.eventsupport.cancellationNoteRequired));
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const status = await onSubmit(trimmedNote);
      closeModal();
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
      setError(
        getErrorMessage(
          submitError,
          translateKey(en.edir.eventsupport.couldNotRemoveOrCancelReport),
        ),
      );
    }
  };

  return (
    <View style={formStyles.modal}>
      <Text
        disableTranslation
        style={[formStyles.modalTitle, { color: colors.onSurface }]}
      >
        {translateKey(
          requiresNote
            ? en.edir.eventsupport.confirmCancelReportTitle
            : en.edir.eventsupport.confirmDeleteReportTitle,
        )}
      </Text>
      <Text
        disableTranslation
        style={[formStyles.modalHint, { color: colors.onSurfaceVariant }]}
      >
        {translateKey(
          requiresNote
            ? en.edir.eventsupport.confirmCancelReport
            : en.edir.eventsupport.confirmDeleteReport,
        )}
      </Text>
      {requiresNote ? (
        <TextArea
          label={translateKey(en.edir.eventsupport.cancellationNote)}
          minRows={3}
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
        <Text
          disableTranslation
          style={[formStyles.error, { color: colors.error }]}
        >
          {error}
        </Text>
      ) : null}
      <View style={formStyles.modalActions}>
        <Pressable
          accessibilityRole="button"
          onPress={closeModal}
          disabled={submitting}
          style={[
            formStyles.modalButton,
            { borderWidth: 1, borderColor: colors.outline },
          ]}
        >
          <Text
            disableTranslation
            style={[formStyles.modalButtonText, { color: colors.onSurface }]}
          >
            {translateKey(en.common.cancel)}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => void submit()}
          disabled={submitting}
          style={[formStyles.modalButton, { backgroundColor: colors.error }]}
        >
          {submitting ? (
            <ActivityIndicator size="small" color={colors.onError} />
          ) : (
            <Text
              disableTranslation
              style={[formStyles.modalButtonText, { color: colors.onError }]}
            >
              {translateKey(
                requiresNote
                  ? en.edir.eventsupport.cancelReport
                  : en.edir.eventsupport.deleteReport,
              )}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const formStyles = StyleSheet.create({
  body: { gap: 10, paddingBottom: 8 },
  error: { fontSize: scale(11) },
  action: {
    marginTop: 6,
    minHeight: 46,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  actionText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  modal: { width: "100%", gap: 12 },
  modalTitle: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  modalHint: { fontSize: scale(11.5), lineHeight: scale(17) },
  modalActions: { flexDirection: "row", gap: 8 },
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
