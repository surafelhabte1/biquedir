import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Dialog,
  Portal,
  useTheme,
} from "react-native-paper";
import { OtpInput } from "react-native-otp-entry";
import { scale } from "react-native-size-matters";
import { apiRequest } from "@/src/services/api";
import Button, { buttonMode } from "@/src/components/ui/button";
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
      const remaining = Math.max(
        0,
        Math.ceil((expiresAt - Date.now()) / 1000),
      );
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

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={dismiss}
        dismissable={!sending && !verifying}
        style={[styles.dialog, { backgroundColor: colors.surface }]}
      >
        <Dialog.Title
          style={[styles.title, { color: colors.onSurface }]}
        >
          {i18n.t(translateKey(en.common.verifyPhoneNumber))}
        </Dialog.Title>
        <Dialog.Content style={styles.content}>
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(12) }}
          >
            {`${i18n.t(translateKey(en.common.enterTheCodeSentTo))} ${toPhoneE164(phone)}`}
          </Text>
          {sending ? (
            <ActivityIndicator color={colors.primary} />
          ) : expiresAt !== null ? (
            <OtpInput
              key={inputVersion}
              numberOfDigits={6}
              type="numeric"
              onTextChange={setOtpValue}
              theme={{
                containerStyle: styles.otpInput,
                pinCodeContainerStyle: {
                  ...styles.otpCell,
                  backgroundColor: colors.surface,
                  borderColor: colors.outline,
                },
                focusedPinCodeContainerStyle: { borderColor: colors.primary },
                pinCodeTextStyle: {
                  color: colors.onSurface,
                  fontSize: scale(18),
                },
                placeholderTextStyle: { color: colors.onSurfaceVariant },
              }}
            />
          ) : null}
          {expiresAt !== null ? (
            <Text
              disableTranslation
              style={{ color: colors.primary, fontSize: scale(12) }}
            >
              {`${i18n.t(translateKey(en.common.simulatedOtpCode))} ${SIMULATED_PHONE_OTP_CODE}`}
            </Text>
          ) : null}
          {expiresAt !== null ? (
            <Text
              disableTranslation
              style={{ color: colors.onSurfaceVariant, fontSize: scale(12) }}
            >
              {`${i18n.t(translateKey(en.common.codeExpiresIn))} ${String(
                Math.floor(remainingSeconds / 60),
              ).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`}
            </Text>
          ) : null}
          {feedback ? (
            <Text
              disableTranslation
              style={{ color: colors.error, fontSize: scale(12) }}
            >
              {feedback}
            </Text>
          ) : null}
          <Button
            title={i18n.t(translateKey(en.common.verify))}
            onPress={() => void verify()}
            loading={verifying}
            disabled={otpValue.length !== 6 || sending || verifying}
            style={styles.verifyButton}
            contentStyle={styles.verifyButtonContent}
            labelStyle={styles.buttonLabel}
          />
          <View style={styles.secondaryActions}>
            <Button
              title={i18n.t(translateKey(en.common.resendCode))}
              onPress={() => void sendOtp()}
              mode={buttonMode.TEXT}
              tranparent
              loading={sending}
              disabled={
                sending ||
                verifying ||
                (expiresAt !== null && remainingSeconds > 0)
              }
              style={styles.secondaryButton}
              contentStyle={styles.secondaryButtonContent}
              labelStyle={styles.buttonLabel}
              textColor={colors.primary}
            />
            <Button
              title={i18n.t(translateKey(en.common.cancel))}
              onPress={dismiss}
              mode={buttonMode.TEXT}
              tranparent
              disabled={sending || verifying}
              style={styles.secondaryButton}
              contentStyle={styles.secondaryButtonContent}
              labelStyle={styles.buttonLabel}
              textColor={colors.onSurfaceVariant}
            />
          </View>
        </Dialog.Content>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { borderRadius: 18 },
  title: {
    paddingTop: 16,
    paddingHorizontal: 20,
    paddingBottom: 0,
    marginBottom: 0,
    fontSize: scale(17),
    lineHeight: scale(23),
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 16,
    gap: 8,
  },
  otpInput: { width: "100%", gap: 4 },
  otpCell: {
    width: scale(36),
    height: scale(40),
    borderWidth: 1,
    borderRadius: 8,
  },
  verifyButton: { marginTop: 0 },
  verifyButtonContent: { height: 40 },
  secondaryButtonContent: { height: 36 },
  buttonLabel: { fontSize: scale(12) },
  secondaryActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  secondaryButton: { flex: 1 },
});
