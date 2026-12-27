import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import Button, { buttonMode } from "@/src/components/ui/button";
import { X } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { IconButton, useTheme } from "react-native-paper";
import { OtpInput } from "react-native-otp-entry";
import { scale } from "react-native-size-matters";

/** Random six-digit code for CodeConfirmationModal. */
export function generateConfirmationCode() {
  return String(100000 + Math.floor(Math.random() * 900000));
}

/**
 * Modal content that asks the user to retype a six-digit code before a
 * destructive or final action (closing a meeting, deleting a decision).
 * Open it with useModalStore().openModal({ content, dismissable: false }).
 */
export function CodeConfirmationModal({
  phrase,
  onConfirm,
  onCancel,
  title,
  instructions,
  confirmLabel = en.common.confirm,
  danger = false,
}: {
  phrase: string;
  onConfirm: () => void;
  /** The round close icon at the top right. */
  onCancel: () => void;
  /** en.json values (translation keys are derived from them). */
  title: string;
  instructions: string;
  confirmLabel?: string;
  danger?: boolean;
}) {
  const [value, setValue] = useState("");
  const { colors } = useTheme();
  const matches = value === phrase;
  const accent = danger ? colors.error : colors.primary;

  return (
    <View style={styles.body}>
      <IconButton
        icon={({ size, color }) => <X size={size} color={color} />}
        size={16}
        mode="contained"
        containerColor={colors.secondaryContainer}
        iconColor={colors.onSurfaceVariant}
        onPress={onCancel}
        accessibilityLabel={i18n.t(translateKey(en.common.close))}
        style={styles.close}
      />
      <Text
        disableTranslation
        style={[styles.title, { color: colors.onSurface }]}
      >
        {i18n.t(translateKey(title))}
      </Text>
      <Text
        disableTranslation
        style={[styles.instructions, { color: colors.onSurfaceVariant }]}
      >
        {i18n.t(translateKey(instructions))}
      </Text>
      <Text disableTranslation style={[styles.phrase, { color: accent }]}>
        {phrase}
      </Text>
      <OtpInput
        numberOfDigits={6}
        type="numeric"
        autoFocus
        onTextChange={setValue}
        theme={{
          containerStyle: styles.otp,
          pinCodeContainerStyle: {
            ...styles.otpCell,
            backgroundColor: colors.surface,
            borderColor: colors.outline,
          },
          focusedPinCodeContainerStyle: { borderColor: accent },
          filledPinCodeContainerStyle: {
            borderColor: value.length === 6 && !matches ? colors.error : accent,
            backgroundColor: colors.secondaryContainer,
          },
          pinCodeTextStyle: {
            color: colors.onSurface,
            fontSize: scale(16),
            fontFamily: "PlusJakartaSansBold",
          },
          focusStickStyle: { backgroundColor: accent },
        }}
      />
      {value.length === 6 && !matches ? (
        <Text
          disableTranslation
          style={[styles.mismatch, { color: colors.error }]}
        >
          {i18n.t(translateKey(en.common.codeDoesNotMatch))}
        </Text>
      ) : null}
      <Button
        mode={buttonMode.CONTAINED}
        disabled={!matches}
        onPress={onConfirm}
        title={translateKey(confirmLabel)}
        style={{
          marginBottom: 0,
          marginTop: 4,
          alignSelf: "stretch",
          ...(danger && matches ? { backgroundColor: colors.error } : {}),
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", gap: 10, paddingTop: 8 },
  close: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 32,
    height: 32,
    borderRadius: 16,
    margin: 0,
    zIndex: 1,
  },
  title: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
    paddingHorizontal: 28,
  },
  instructions: {
    fontSize: scale(12),
    textAlign: "center",
    lineHeight: scale(17),
  },
  phrase: {
    fontSize: scale(22),
    letterSpacing: 6,
    fontFamily: "PlusJakartaSansBold",
    marginVertical: 2,
  },
  otp: { width: "100%", gap: 6 },
  otpCell: {
    flex: 1,
    width: undefined,
    height: scale(44),
    borderWidth: 1,
    borderRadius: 10,
  },
  mismatch: { fontSize: scale(11) },
});
