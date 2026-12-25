import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Dialog,
  IconButton,
  Portal,
  useTheme,
} from "react-native-paper";
import { ShieldCheck, X } from "lucide-react-native";
import { useDialogPop } from "@/src/components/ui/use-dialog-pop";
import { OtpInput } from "react-native-otp-entry";
import { scale } from "react-native-size-matters";
import { apiRequest } from "@/src/services/api";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { SIMULATED_PHONE_OTP_CODE } from "../../../../../packages/validation/src/platform/person";

export { SIMULATED_PHONE_OTP_CODE };

export function localPhoneDigits(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

export function toPhoneE164(value: string) {
  return `+251${localPhoneDigits(value)}`;
}

export async function checkMemberPhoneAvailable({
  tenantId,
  product,
  workspaceId,
  scopeId,
  memberId,
  phone,
}: {
  tenantId: string;
  product: "EDIR" | "EQUB";
  workspaceId: string;
  scopeId: string;
  memberId: string;
  phone: string;
}) {
  const endpoint =
    product === "EQUB"
      ? `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(scopeId)}/participants/${encodeURIComponent(memberId)}/profile/phone-availability`
      : `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(memberId)}/phone-availability`;
  const result = await apiRequest<{ available: boolean }>(endpoint, {
    method: "POST",
    data: { phone },
  });
  if (!result.available) {
    Toast.show({
      type: "error",
      text1: translateKey(en.common.phoneAlreadyInUse),
    });
    return false;
  }
  return result.available;
}

export function usePhoneOtpVerification(
  phone: string,
  beforeSend?: () => Promise<boolean | void>,
) {
  const phoneRef = useRef(phone);
  phoneRef.current = phone;
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [otpValue, setOtpValue] = useState("");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [feedback, setFeedback] = useState<string>();
  const [inputVersion, setInputVersion] = useState(0);

  useEffect(() => {
    setVerifiedPhone(null);
    setVisible(false);
    setOtpValue("");
    setExpiresAt(null);
    setRemainingSeconds(0);
    setFeedback(undefined);
  }, [phone]);

  useEffect(() => {
    if (!visible || expiresAt === null) return;

    const updateRemainingTime = () => {
      const remaining = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setRemainingSeconds(remaining);
      if (remaining === 0) setFeedback(translateKey(en.common.otpExpired));
    };

    updateRemainingTime();
    const interval = setInterval(updateRemainingTime, 1000);
    return () => clearInterval(interval);
  }, [visible, expiresAt]);

  async function sendOtp() {
    if (!/^[79]\d{8}$/.test(phone)) {
      Toast.show({
        type: "error",
        text1: translateKey(en.common.invalidPhoneForVerification),
      });
      return;
    }

    const targetPhone = phone;
    setVisible(true);
    setSending(true);
    setFeedback(undefined);
    try {
      const available = beforeSend ? await beforeSend() : true;
      if (targetPhone !== phoneRef.current) return;
      if (available === false) {
        setVisible(false);
        return;
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 300));
      if (targetPhone !== phoneRef.current) return;
      setOtpValue("");
      setInputVersion((version) => version + 1);
      setExpiresAt(Date.now() + 60_000);
      setRemainingSeconds(60);
      Toast.show({
        type: "success",
        text1: translateKey(en.common.otpSent),
        text2: toPhoneE164(phone),
      });
    } catch (error) {
      if (targetPhone !== phoneRef.current) return;
      const message = getErrorMessage(
        error,
        translateKey(en.common.couldNotSendOtp),
      );
      setFeedback(message);
      Toast.show({
        type: "error",
        text1: translateKey(en.common.couldNotSendOtp),
        text2: message,
      });
    } finally {
      setSending(false);
    }
  }

  function open() {
    if (expiresAt !== null && Date.now() < expiresAt) {
      setVisible(true);
      return;
    }
    void sendOtp();
  }

  async function verify() {
    if (otpValue.length !== 6) return;
    setVerifying(true);
    setFeedback(undefined);
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 300));
      if (expiresAt === null || Date.now() >= expiresAt) {
        const message = translateKey(en.common.otpExpired);
        setFeedback(message);
        Toast.show({ type: "error", text1: message });
        return;
      }
      if (otpValue !== SIMULATED_PHONE_OTP_CODE) {
        const message = translateKey(en.common.invalidOtp);
        setFeedback(message);
        Toast.show({ type: "error", text1: message });
        return;
      }

      setVerifiedPhone(phone);
      setVisible(false);
      setExpiresAt(null);
      setFeedback(undefined);
      Toast.show({
        type: "success",
        text1: translateKey(en.common.phoneVerified),
      });
    } catch (error) {
      const message = getErrorMessage(
        error,
        translateKey(en.common.couldNotVerifyOtp),
      );
      setFeedback(message);
      Toast.show({
        type: "error",
        text1: translateKey(en.common.couldNotVerifyOtp),
        text2: message,
      });
    } finally {
      setVerifying(false);
    }
  }

  return {
    verified: verifiedPhone === phone,
    visible,
    otpValue,
    expiresAt,
    remainingSeconds,
    sending,
    verifying,
    feedback,
    inputVersion,
    setOtpValue,
    open,
    sendOtp,
    verify,
    dismiss: () => setVisible(false),
  };
}

export function PhoneOtpDialog({
  phone,
  verification,
}: {
  phone: string;
  verification: ReturnType<typeof usePhoneOtpVerification>;
}) {
  const { colors } = useTheme();
  const {
    visible,
    otpValue,
    expiresAt,
    remainingSeconds,
    sending,
    verifying,
    feedback,
    inputVersion,
    setOtpValue,
    verify,
    sendOtp,
    dismiss,
  } = verification;

  const pop = useDialogPop(visible);
  const busy = sending || verifying;
  const canResend = !busy && (expiresAt === null || remainingSeconds <= 0);
  const timer = `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(
    remainingSeconds % 60,
  ).padStart(2, "0")}`;

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={dismiss}
        dismissable={false}
        dismissableBackButton={!busy}
        style={[styles.dialog, { backgroundColor: colors.surface }, pop]}
      >
        <IconButton
          icon={({ size, color }) => <X size={size} color={color} />}
          size={16}
          mode="contained"
          containerColor={colors.secondaryContainer}
          iconColor={colors.onSurfaceVariant}
          onPress={dismiss}
          disabled={busy}
          accessibilityLabel={i18n.t(translateKey(en.common.cancel))}
          style={styles.close}
        />
        <View style={styles.body}>
          <View
            style={[styles.badge, { backgroundColor: colors.primaryContainer }]}
          >
            <ShieldCheck size={26} color={colors.primary} />
          </View>
          <Text
            disableTranslation
            style={[styles.title, { color: colors.onSurface }]}
          >
            {i18n.t(translateKey(en.common.verifyPhoneNumber))}
          </Text>
          <Text
            disableTranslation
            style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
          >
            {`${i18n.t(translateKey(en.common.enterTheCodeSentTo))} `}
            <Text
              disableTranslation
              style={[styles.phone, { color: colors.onSurface }]}
            >
              {toPhoneE164(phone)}
            </Text>
          </Text>

          {sending && expiresAt === null ? (
            <ActivityIndicator color={colors.primary} style={styles.loader} />
          ) : expiresAt !== null ? (
            <OtpInput
              key={inputVersion}
              numberOfDigits={6}
              type="numeric"
              autoFocus={false}
              disabled={verifying}
              onTextChange={setOtpValue}
              theme={{
                containerStyle: styles.otpInput,
                pinCodeContainerStyle: {
                  ...styles.otpCell,
                  backgroundColor: colors.surface,
                  borderColor: colors.outline,
                },
                focusedPinCodeContainerStyle: { borderColor: colors.primary },
                filledPinCodeContainerStyle: {
                  borderColor: colors.primary,
                  backgroundColor: colors.secondaryContainer,
                },
                pinCodeTextStyle: {
                  color: colors.onSurface,
                  fontSize: scale(17),
                  fontFamily: "PlusJakartaSansBold",
                },
                focusStickStyle: { backgroundColor: colors.primary },
              }}
            />
          ) : null}

          {expiresAt !== null ? (
            <View
              style={[
                styles.devCode,
                { backgroundColor: colors.secondaryContainer },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.devCodeText, { color: colors.primary }]}
              >
                {`${i18n.t(translateKey(en.common.simulatedOtpCode))} ${SIMULATED_PHONE_OTP_CODE}`}
              </Text>
            </View>
          ) : null}

          {feedback ? (
            <Text
              disableTranslation
              style={[styles.feedback, { color: colors.error }]}
            >
              {feedback}
            </Text>
          ) : null}

          <View style={styles.resendRow}>
            {expiresAt !== null && remainingSeconds > 0 ? (
              <Text
                disableTranslation
                style={[styles.timer, { color: colors.onSurfaceVariant }]}
              >
                {`${i18n.t(translateKey(en.common.codeExpiresIn))} ${timer}`}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => void sendOtp()}
              disabled={!canResend}
              hitSlop={8}
            >
              <Text
                disableTranslation
                style={[
                  styles.resend,
                  { color: canResend ? colors.primary : colors.outline },
                ]}
              >
                {i18n.t(translateKey(en.common.resendCode))}
              </Text>
            </Pressable>
          </View>

          <Button
            title={i18n.t(translateKey(en.common.verify))}
            onPress={() => void verify()}
            loading={verifying}
            disabled={otpValue.length !== 6 || busy}
            style={styles.verifyButton}
            contentStyle={styles.verifyButtonContent}
            labelStyle={styles.buttonLabel}
          />
        </View>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { borderRadius: 20 },
  close: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    margin: 0,
    marginTop: 0,
    zIndex: 1,
  },
  body: {
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 18,
    gap: 8,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  title: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  subtitle: {
    fontSize: scale(11.5),
    lineHeight: scale(17),
    textAlign: "center",
  },
  phone: { fontFamily: "PlusJakartaSansBold" },
  loader: { marginVertical: 16 },
  otpInput: { width: "100%", gap: 6, marginTop: 8 },
  otpCell: {
    flex: 1,
    width: undefined,
    height: scale(44),
    borderWidth: 1,
    borderRadius: 10,
  },
  devCode: {
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  devCodeText: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  feedback: { fontSize: scale(11), textAlign: "center" },
  resendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 2,
  },
  timer: { fontSize: scale(11) },
  resend: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  verifyButton: { marginTop: 8, marginBottom: 0, alignSelf: "stretch" },
  verifyButtonContent: { height: 44 },
  buttonLabel: { fontSize: scale(13) },
});
