import { fetch } from "expo/fetch";
import { router, useLocalSearchParams } from "expo-router";
import { OtpInput } from "react-native-otp-entry";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { API_ENDPOINT } from "@/constants/constants";
import Button, { buttonMode } from "@/src/components/ui/button";
import { AuthFieldLabel, AuthScreen } from "@/src/components/auth/auth-screen";
import {
  credentialOtpRequestSchema,
  credentialOtpVerifySchema,
  credentialSetupCompleteSchema,
} from "@/schema";
import { Text } from "@/src/components/ui/text";
import {
  PasswordInput,
  textInputMode,
  PhoneNumberInput,
} from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type CredentialSetupResponse = {
  message?: string | string[];
  token?: string;
  code?: string;
  accountExists?: boolean;
};

class CredentialSetupHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    readonly token: string | undefined,
    message: string,
  ) {
    super(message);
    this.name = "CredentialSetupHttpError";
  }
}

async function postCredentialSetup(
  path: string,
  body: Record<string, string>,
): Promise<CredentialSetupResponse> {
  const response = await fetch(`${API_ENDPOINT}/api/credential-setup/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = (await response.json()) as CredentialSetupResponse;

  if (!response.ok) {
    const message = Array.isArray(result.message)
      ? result.message[0]
      : result.message;

    throw new CredentialSetupHttpError(
      response.status,
      result.code,
      result.token,
      message ??
        i18n.t(
          translateKey(
            en.auth.forgotPassword.error.requestFailed,
            "auth.forgotPassword.error.requestFailed",
          ),
          {
            status: response.status,
          },
        ),
    );
  }

  return result;
}

type SetupStep = "phone" | "otp" | "password";

export default function ForgetPassword() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    phone?: string | string[];
    passwordSetupRequired?: string | string[];
  }>();
  const initialPhone = Array.isArray(params.phone)
    ? params.phone[0]
    : params.phone;
  const passwordSetupRequired = Array.isArray(params.passwordSetupRequired)
    ? params.passwordSetupRequired[0] === "true"
    : params.passwordSetupRequired === "true";
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [step, setStep] = useState<SetupStep>("phone");
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [existingAccountResetToken, setExistingAccountResetToken] = useState<
    string | null
  >(null);
  const [isResettingExistingPassword, setIsResettingExistingPassword] =
    useState(false);
  // The phone already has an account and the person chose to set a new password
  // before the code was sent: the verified code then leads straight to that step.
  const [resetConfirmed, setResetConfirmed] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const [codeError, setCodeError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmationError, setConfirmationError] = useState("");

  const showError = (error: unknown, fallback: string) => {
    Toast.show({
      type: "error",
      text1: translateKey(
        en.auth.forgotPassword.error.title,
        "auth.forgotPassword.error.title",
      ),
      text2: getErrorMessage(error, fallback),
    });
  };

  const goToNewPassword = (verifiedToken: string) => {
    setToken(verifiedToken);
    setExistingAccountResetToken(null);
    setIsResettingExistingPassword(true);
    setStep("password");
  };

  /**
   * Asked before any code is sent (no token yet: agreeing sends the code), or after
   * verifying when a password was set meanwhile (agreeing opens the password step).
   */
  const showExistingAccountConfirmation = (
    forPhone: string,
    verifiedToken?: string,
  ) => {
    openConfirmationModal({
      title: t(
        translateKey(
          en.auth.forgotPassword.existingAccountTitle,
          "auth.forgotPassword.existingAccountTitle",
        ),
      ),
      content: t(
        translateKey(
          en.auth.forgotPassword.existingAccountConfirmation,
          "auth.forgotPassword.existingAccountConfirmation",
        ),
      ),
      okButtonText: t(
        translateKey(
          en.auth.forgotPassword.setNewPassword,
          "auth.forgotPassword.setNewPassword",
        ),
      ),
      cancelButtonText: t(translateKey(en.common.cancel)),
      onOk: () => {
        setResetConfirmed(true);
        if (verifiedToken) goToNewPassword(verifiedToken);
        else void requestCode(forPhone);
      },
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const requestCode = async (forPhone: string) => {
    setPending(true);
    try {
      await postCredentialSetup("otp/request", { phone: forPhone });
      setPhone(forPhone);
      setStep("otp");
    } catch (error) {
      showError(error, translateKey(en.auth.forgotPassword.error.requestAgain));
    } finally {
      setPending(false);
    }
  };

  const sendOtp = async () => {
    const parsed = credentialOtpRequestSchema.safeParse({ phone });
    if (!parsed.success) {
      setPhoneError(translateKey(en.auth.forgotPassword.validation.phone));
      return;
    }

    setPhoneError("");
    setPending(true);
    try {
      // Checked before any SMS is sent, as on web.
      const check = await postCredentialSetup("account-check", {
        phone: parsed.data.phone,
      });
      setPending(false);
      if (check.accountExists) {
        showExistingAccountConfirmation(parsed.data.phone);
        return;
      }
      setResetConfirmed(false);
      await requestCode(parsed.data.phone);
    } catch (error) {
      showError(error, translateKey(en.auth.forgotPassword.error.requestAgain));
    } finally {
      setPending(false);
    }
  };

  const verifyOtp = async () => {
    if (existingAccountResetToken) {
      showExistingAccountConfirmation(phone, existingAccountResetToken);
      return;
    }

    const parsed = credentialOtpVerifySchema.safeParse({ phone, code });
    if (!parsed.success) {
      setCodeError(translateKey(en.auth.forgotPassword.validation.otp));
      return;
    }

    setCodeError("");
    setPending(true);
    try {
      const result = await postCredentialSetup("otp/verify", parsed.data);
      if (!result.token) {
        throw new Error(
          translateKey(
            en.auth.forgotPassword.validation.phoneVerification,
            "auth.forgotPassword.validation.phoneVerification",
          ),
        );
      }
      if (resetConfirmed) {
        goToNewPassword(result.token);
        return;
      }
      setToken(result.token);
      setStep("password");
    } catch (error) {
      if (
        error instanceof CredentialSetupHttpError &&
        error.status === 409 &&
        error.code === "ACCOUNT_ALREADY_EXISTS" &&
        error.token
      ) {
        if (resetConfirmed) {
          goToNewPassword(error.token);
        } else {
          setExistingAccountResetToken(error.token);
          showExistingAccountConfirmation(phone, error.token);
        }
      } else {
        showError(
          error,
          translateKey(en.auth.forgotPassword.error.verifyAgain),
        );
      }
    } finally {
      setPending(false);
    }
  };

  const savePassword = async () => {
    setPasswordError("");
    setConfirmationError("");
    if (password !== confirmation) {
      setConfirmationError(
        translateKey(en.auth.forgotPassword.validation.passwordMismatch),
      );
      return;
    }

    const parsed = credentialSetupCompleteSchema.safeParse({
      phone,
      token,
      password,
    });
    if (!parsed.success) {
      setPasswordError(
        parsed.error.issues[0]?.message ??
          translateKey(en.auth.forgotPassword.validation.password),
      );
      return;
    }

    setPending(true);
    try {
      await postCredentialSetup("password", parsed.data);
      Toast.show({
        type: "success",
        text1: translateKey(
          en.auth.forgotPassword.success.title,
          "auth.forgotPassword.success.title",
        ),
        text2: translateKey(
          en.auth.forgotPassword.success.description,
          "auth.forgotPassword.success.description",
        ),
      });
      router.replace("/(auth)/login");
    } catch (error) {
      showError(error, translateKey(en.auth.forgotPassword.error.saveAgain));
    } finally {
      setPending(false);
    }
  };

  const changePhone = () => {
    setStep("phone");
    setCode("");
    setToken("");
    setExistingAccountResetToken(null);
    setIsResettingExistingPassword(false);
    setResetConfirmed(false);
    setCodeError("");
    setPhoneError("");
  };

  return (
    <AuthScreen
      compact
      step={step === "phone" ? 1 : step === "otp" ? 2 : 3}
      totalSteps={3}
      title={translateKey(
        isResettingExistingPassword
          ? en.auth.resetPassword.title
          : en.auth.forgotPassword.title,
        isResettingExistingPassword
          ? "auth.resetPassword.title"
          : "auth.forgotPassword.title",
      )}
      description={
        step === "phone"
          ? passwordSetupRequired
            ? translateKey(
                en.auth.login.passwordSetupRequiredMessage,
                "auth.login.passwordSetupRequiredMessage",
              )
            : undefined
          : step === "otp"
            ? t(
                translateKey(
                  en.auth.forgotPassword.description.otp,
                  "auth.forgotPassword.description.otp",
                ),
                { phone },
              )
            : isResettingExistingPassword
              ? translateKey(
                  en.auth.forgotPassword.resetExistingDescription,
                  "auth.forgotPassword.resetExistingDescription",
                )
              : translateKey(
                  en.auth.forgotPassword.description.password,
                  "auth.forgotPassword.description.password",
                )
      }
      footer={
        <>
          {step === "phone" && (
            <>
              <Button
                title={
                  pending
                    ? translateKey(en.auth.forgotPassword.sendingOtp)
                    : translateKey(en.auth.forgotPassword.sendOtp)
                }
                onPress={() => void sendOtp()}
                loading={pending}
                disabled={pending}
                style={styles.primaryButton}
                contentStyle={styles.buttonContent}
                labelStyle={styles.buttonLabel}
              />
            </>
          )}
          {step === "otp" && (
            <>
              <Button
                title={
                  pending
                    ? translateKey(en.auth.forgotPassword.verifying)
                    : translateKey(en.auth.forgotPassword.verifyPhone)
                }
                onPress={() => void verifyOtp()}
                loading={pending}
                disabled={pending}
                style={styles.primaryButton}
                contentStyle={styles.buttonContent}
                labelStyle={styles.buttonLabel}
              />
              <Button
                title={translateKey(
                  en.auth.forgotPassword.changePhone,
                  "auth.forgotPassword.changePhone",
                )}
                onPress={changePhone}
                disabled={pending}
                mode={buttonMode.TEXT}
                tranparent
                style={styles.secondaryButton}
                contentStyle={styles.secondaryButtonContent}
                textColor={colors.primary}
                labelStyle={styles.secondaryButtonLabel}
              />
            </>
          )}
          {step === "password" && (
            <>
              <Button
                title={
                  pending
                    ? translateKey(en.auth.forgotPassword.savingPassword)
                    : isResettingExistingPassword
                      ? translateKey(en.auth.resetPassword.reset)
                      : translateKey(en.auth.forgotPassword.savePassword)
                }
                onPress={() => void savePassword()}
                loading={pending}
                disabled={pending}
                style={styles.primaryButton}
                contentStyle={styles.buttonContent}
                labelStyle={styles.buttonLabel}
              />
            </>
          )}
          {step !== "otp" && (
            <View style={styles.backLink}>
              <TouchableOpacity onPress={() => router.replace("/(auth)/login")}>
                <Text style={[styles.backLinkText, { color: colors.primary }]}>
                  {translateKey(
                    en.auth.forgotPassword.backToSignIn,
                    "auth.forgotPassword.backToSignIn",
                  )}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      }
    >
      {step === "phone" && (
        <>
          <PhoneNumberInput
            keyboardType="phone-pad"
            includeCountryCode
            value={phone}
            onChangeText={(value) => {
              setPhone(value);
              setPhoneError("");
            }}
            error={!!phoneError}
            errorMessage={phoneError}
            label={translateKey(
              en.auth.forgotPassword.phone,
              "auth.forgotPassword.phone",
            )}
            placeholder={translateKey(
              en.auth.forgotPassword.phonePlaceholder,
              "auth.forgotPassword.phonePlaceholder",
            )}
            mode={textInputMode.OUTLINE}
            style={{ marginTop: 0, marginBottom: 0 }}
            outlineStyle={{
              borderRadius: 14,
              borderColor: colors.outline,
            }}
          />
        </>
      )}

      {step === "otp" && (
        <>
          <Text style={[styles.otpLabel, { color: colors.onSurface }]}>
            {translateKey(
              en.auth.forgotPassword.otp,
              "auth.forgotPassword.otp",
            )}
          </Text>
          <OtpInput
            numberOfDigits={6}
            type="numeric"
            autoFocus
            onTextChange={(value) => {
              setCode(value.replace(/\D/g, "").slice(0, 6));
              setCodeError("");
            }}
            theme={{
              containerStyle: styles.otpInput,
              pinCodeContainerStyle: {
                ...styles.otpCell,
                backgroundColor: colors.surface,
                borderColor: codeError ? colors.error : colors.outline,
              },
              focusedPinCodeContainerStyle: { borderColor: colors.primary },
              pinCodeTextStyle: {
                color: colors.onSurface,
                fontSize: scale(20),
                fontFamily: "PlusJakartaSansBold",
              },
              focusStickStyle: { backgroundColor: colors.primary },
            }}
          />
          {codeError ? (
            <Text
              disableTranslation
              style={[styles.otpError, { color: colors.error }]}
            >
              {codeError}
            </Text>
          ) : null}
        </>
      )}

      {step === "password" && (
        <>
          <View>
            <AuthFieldLabel>
              {translateKey(
                isResettingExistingPassword
                  ? en.auth.resetPassword.newPassword
                  : en.auth.forgotPassword.createPassword,
                isResettingExistingPassword
                  ? "auth.resetPassword.newPassword"
                  : "auth.forgotPassword.createPassword",
              )}
            </AuthFieldLabel>
            <PasswordInput
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                setPasswordError("");
              }}
              error={!!passwordError}
              errorMessage={passwordError}
              placeholder={translateKey(
                isResettingExistingPassword
                  ? en.auth.resetPassword.newPassword
                  : en.auth.forgotPassword.createPassword,
                isResettingExistingPassword
                  ? "auth.resetPassword.newPassword"
                  : "auth.forgotPassword.createPassword",
              )}
              contentStyle={{ height: 56 }}
              maxLength={128}
              mode={textInputMode.OUTLINE}
              style={{ marginTop: 0, marginBottom: 0 }}
              outlineStyle={{
                borderRadius: 14,
                borderColor: colors.outline,
                height: 56,
              }}
            />
          </View>
          <View>
            <AuthFieldLabel>
              {translateKey(
                isResettingExistingPassword
                  ? en.auth.resetPassword.confirmPassword
                  : en.auth.forgotPassword.confirmPassword,
                isResettingExistingPassword
                  ? "auth.resetPassword.confirmPassword"
                  : "auth.forgotPassword.confirmPassword",
              )}
            </AuthFieldLabel>
            <PasswordInput
              value={confirmation}
              onChangeText={(value) => {
                setConfirmation(value);
                setConfirmationError("");
              }}
              error={!!confirmationError}
              errorMessage={confirmationError}
              placeholder={translateKey(
                isResettingExistingPassword
                  ? en.auth.resetPassword.confirmPassword
                  : en.auth.forgotPassword.confirmPassword,
                isResettingExistingPassword
                  ? "auth.resetPassword.confirmPassword"
                  : "auth.forgotPassword.confirmPassword",
              )}
              contentStyle={{ height: 56 }}
              maxLength={128}
              mode={textInputMode.OUTLINE}
              style={{ marginTop: 0, marginBottom: 0 }}
              outlineStyle={{
                borderRadius: 14,
                borderColor: colors.outline,
                height: 56,
              }}
            />
          </View>
        </>
      )}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  primaryButton: {
    marginTop: 0,
    marginBottom: 0,
    borderRadius: 14,
  },
  buttonContent: {
    height: 52,
  },
  buttonLabel: {
    lineHeight: scale(19),
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  secondaryButton: {
    marginTop: 8,
    marginBottom: 0,
  },
  secondaryButtonContent: {
    height: 40,
  },
  secondaryButtonLabel: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  backLink: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 14,
  },
  otpLabel: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
    marginBottom: 8,
  },
  otpInput: { width: "100%", gap: 8 },
  otpCell: {
    flex: 1,
    width: undefined,
    height: scale(52),
    borderWidth: 1,
    borderRadius: 14,
  },
  otpError: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansMedium",
    marginTop: 6,
    paddingHorizontal: 4,
  },
  backLinkText: {
    fontFamily: "PlusJakartaSansSemiBold",
    fontSize: scale(13),
  },
});
