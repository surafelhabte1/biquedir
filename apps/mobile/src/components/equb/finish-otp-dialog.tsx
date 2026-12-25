import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Dialog,
  IconButton,
  Portal,
  useTheme,
} from "react-native-paper";
import { CircleCheck, ShieldCheck, X } from "lucide-react-native";
import { toneColors } from "@/src/components/ui/design-kit";
import { OtpInput } from "react-native-otp-entry";
import { scale } from "react-native-size-matters";
import { apiRequest } from "@/src/services/api";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useDialogPop } from "@/src/components/ui/use-dialog-pop";
import { getErrorMessage } from "@/src/utils/error-message";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

/** Fixed code the API accepts when SMS is not configured (development only). */
const DEMO_CODE = "123456";

type CodeSent = {
  demo: boolean;
  phoneHint: string;
  expiresInSeconds: number;
};

/**
 * Six-digit SMS confirmation before an EQUB is finished. Sends the code when
 * opened; `onConfirm` receives the code and should finish the cycle, throwing
 * on failure so the error shows here.
 */
export function FinishOtpDialog({
  visible,
  base,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  /** Cycle API path, e.g. …/workspaces/:id/cycles/:cycleId */
  base: string;
  onCancel: () => void;
  onConfirm: (code: string) => Promise<void>;
}) {
  const { colors } = useTheme();
  const pop = useDialogPop(visible);
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [inputVersion, setInputVersion] = useState(0);

  const sendCode = async () => {
    setSending(true);
    setFeedback("");
    try {
      const result = await apiRequest<CodeSent>(`${base}/finish/code`, {
        method: "POST",
        data: {},
        suppressGlobalErrorToast: true,
      });
      setSent(result);
      setExpiresAt(Date.now() + result.expiresInSeconds * 1000);
      setCode("");
      setInputVersion((value) => value + 1);
    } catch (error) {
      setFeedback(getErrorMessage(error, tr(en.equb.finishOtp.couldNotSend)));
    } finally {
      setSending(false);
    }
  };

  // A fresh code each time the dialog opens.
  useEffect(() => {
    if (!visible) {
      setSent(null);
      setExpiresAt(null);
      setCode("");
      setFeedback("");
      return;
    }
    void sendCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (expiresAt === null) return;
    const tick = () =>
      setRemaining(Math.max(0, Math.round((expiresAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  const confirm = async () => {
    if (code.length !== 6 || verifying) return;
    setVerifying(true);
    setFeedback("");
    try {
      await onConfirm(code);
    } catch (error) {
      setFeedback(getErrorMessage(error, tr(en.equb.finishOtp.incorrect)));
    } finally {
      setVerifying(false);
    }
  };

  const busy = sending || verifying;
  const canResend = !busy && (expiresAt === null || remaining <= 0);
  const timer = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(
    remaining % 60,
  ).padStart(2, "0")}`;

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={onCancel}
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
          onPress={onCancel}
          disabled={busy}
          accessibilityLabel={tr(en.common.cancel)}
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
            {tr(en.equb.finishOtp.title)}
          </Text>
          <Text
            disableTranslation
            style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
          >
            {sent
              ? tr(en.equb.finishOtp.sentTo, { digits: sent.phoneHint })
              : tr(en.equb.finishOtp.sending)}
          </Text>

          {sending && !sent ? (
            <ActivityIndicator color={colors.primary} style={styles.loader} />
          ) : sent ? (
            <OtpInput
              key={inputVersion}
              numberOfDigits={6}
              type="numeric"
              autoFocus
              disabled={verifying}
              onTextChange={setCode}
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

          {sent?.demo ? (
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
                {`${tr(en.common.simulatedOtpCode)} ${DEMO_CODE}`}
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
            {expiresAt !== null && remaining > 0 ? (
              <Text
                disableTranslation
                style={[styles.timer, { color: colors.onSurfaceVariant }]}
              >
                {`${tr(en.common.codeExpiresIn)} ${timer}`}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => void sendCode()}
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
                {tr(en.common.resendCode)}
              </Text>
            </Pressable>
          </View>

          <Button
            title={tr(en.equb.reconciliationandclosetsx.finishEqub)}
            onPress={() => void confirm()}
            loading={verifying}
            disabled={code.length !== 6 || busy}
            style={styles.button}
            contentStyle={styles.buttonContent}
            labelStyle={styles.buttonLabel}
          />
        </View>
      </Dialog>
    </Portal>
  );
}

/** Shown once the EQUB is finished; Done leaves the screen. */
export function FinishSuccessDialog({
  visible,
  onDone,
}: {
  visible: boolean;
  onDone: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const pop = useDialogPop(visible);
  const success = toneColors(theme, "success");
  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={onDone}
        dismissable={false}
        style={[styles.dialog, { backgroundColor: colors.surface }, pop]}
      >
        <View style={styles.body}>
          <View style={[styles.badge, { backgroundColor: success.bg }]}>
            <CircleCheck size={28} color={success.fg} />
          </View>
          <Text
            disableTranslation
            style={[styles.title, { color: colors.onSurface }]}
          >
            {tr(en.equb.reconciliationandclosetsx.equbFinished)}
          </Text>
          <Text
            disableTranslation
            style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.equb.reconciliationandclosetsx.itIsNowPartOfYourHistory)}
          </Text>
          <Button
            title={tr(en.common.done)}
            onPress={onDone}
            style={styles.button}
            contentStyle={styles.buttonContent}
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
  loader: { marginVertical: 16 },
  otpInput: { width: "100%", gap: 6, marginTop: 8 },
  otpCell: {
    flex: 1,
    width: undefined,
    height: scale(44),
    borderWidth: 1,
    borderRadius: 10,
  },
  devCode: { borderRadius: 99, paddingHorizontal: 12, paddingVertical: 4 },
  devCodeText: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansSemiBold" },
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
  button: { marginTop: 8, marginBottom: 0, alignSelf: "stretch" },
  buttonContent: { height: 44 },
  buttonLabel: { fontSize: scale(13) },
});
