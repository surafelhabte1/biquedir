import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import {
  PasswordInput,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import {
  LoginForm,
  LoginMethod,
  loginSchema,
  normalizeLoginPhoneIdentifier,
} from "@/schema";
import { EthiopianPhoneSchema } from "../../../../packages/validation/src/shared/workspace";
import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { View } from "react-native";
import { useTheme } from "react-native-paper";

import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import {
  defaultModalProps,
  useConfirmationModalStore,
  useModalStore,
  ModalPropsType,
} from "@/src/store/modal.store";
import { UserDataType, useUserStore } from "@/src/store/auth.store";
import { scale } from "react-native-size-matters";
import { signIn } from "@/lib/auth/auth-client";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { AuthScreen } from "@/src/components/auth/auth-screen";
import { useTranslation } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { LockKeyhole, Mail } from "lucide-react-native";

export default function Index() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [loginMode, setLoginMode] = useState<LoginMethod>("email");
  const { setUserData } = useUserStore((state) => state);
  const { openModal, setModalProps } = useModalStore((state) => state);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );

  const { colors } = useTheme();
  const resolver = useMemo(
    () => zodResolver(loginSchema(loginMode)),
    [loginMode],
  );

  const {
    control,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver,
    defaultValues: {
      identifier: "",
      password: "",
      rememberMe: true,
    },
  });

  const handlelogin = async (values: LoginForm) => {
    let identifier = values.identifier.trim();
    if (loginMode === "phone") {
      const parsedPhone = EthiopianPhoneSchema.safeParse(
        normalizeLoginPhoneIdentifier(identifier),
      );
      if (!parsedPhone.success) {
        setError("identifier", {
          type: "validate",
          message: translateKey(en.auth.login.invalidPhone),
        });
        return;
      }
      identifier = parsedPhone.data;
    }

    const callbacks = {
      onRequest: () => {
        setLoading(true);
      },
      onError: (ctx: any) => {
        if (
          loginMode === "phone" &&
          ctx.error?.code === "PASSWORD_SETUP_REQUIRED"
        ) {
          openConfirmationModal({
            title: translateKey(
              en.auth.login.passwordSetupRequiredTitle,
              "auth.login.passwordSetupRequiredTitle",
            ),
            content: translateKey(
              en.auth.login.passwordSetupRequiredMessage,
              "auth.login.passwordSetupRequiredMessage",
            ),
            okButtonText: translateKey(en.auth.login.setup, "auth.login.setup"),
            cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
            onOk: () =>
              router.replace({
                pathname: "/(auth)/forget-password",
                params: {
                  phone: identifier,
                  passwordSetupRequired: "true",
                },
              }),
            onCancel: () => {},
          });
          openModal({
            content: <ConfirmationModal />,
            showLoadingSpin: false,
            widthPercent: 90,
          });
          setLoading(false);
          return;
        }

        Toast.show({
          type: "error",
          text1: translateKey(
            en.auth.login.error.title,
            "auth.login.error.title",
          ),
          text2: getErrorMessage(
            ctx.error,
            translateKey(
              en.auth.login.error.tryAgain,
              "auth.login.error.tryAgain",
            ),
          ),
        });
        setLoading(false);
      },
      onSuccess: async (context: any) => {
        const accountEmail = context?.data?.user?.email;
        setUserData((prev: UserDataType) => ({
          ...prev,
          name: context?.data?.user?.name,
          image: context?.data?.user?.image,
          phone:
            context?.data?.user?.phone ?? context?.data?.user?.displayUsername,
          email:
            typeof accountEmail === "string" &&
            !accountEmail.endsWith("@phone.biquedir.invalid")
              ? accountEmail
              : undefined,
          role: context?.data?.user?.role,
          id: context?.data?.user?.id,
          token: context?.data?.token,
        }));

        setTimeout(() => {
          setLoading(false);
          setModalProps((prev: ModalPropsType) => ({
            ...defaultModalProps,
            show: false,
          }));
          router.replace("/contexts");
        }, 100);
      },
    };

    if (loginMode === "email") {
      await signIn.email(
        {
          email: identifier,
          password: values.password,
          rememberMe: values.rememberMe,
        },
        callbacks,
      );
    } else {
      await signIn.username(
        {
          username: identifier,
          password: values.password,
          rememberMe: values.rememberMe,
        },
        callbacks,
      );
    }
  };

  useEffect(() => {
    return () => {
      setModalProps((prev: ModalPropsType) => ({
        ...defaultModalProps,
        show: false,
      }));
    };
  }, [setModalProps]);

  return (
    <AuthScreen
      variant="login"
      title={translateKey(en.auth.login.eyebrow, "auth.login.eyebrow")}
      description={translateKey(
        en.auth.login.accountSubtitle,
        "auth.login.accountSubtitle",
      )}
      compact
    >
      <Controller
        control={control}
        name="identifier"
        render={({ field }) => (
          <View style={{ marginBottom: 18 }}>
            <Text
              style={{
                color: colors.onSurface,
                fontSize: scale(14),
                fontFamily: "PlusJakartaSansSemiBold",
                marginBottom: 8,
              }}
            >
              {t(
                translateKey(
                  en.auth.login.emailOrPhoneLabel,
                  "auth.login.emailOrPhoneLabel",
                ),
              )}
            </Text>
            <View style={{ position: "relative" }}>
              <View
                pointerEvents="none"
                style={{ position: "absolute", left: 14, top: 17, zIndex: 1 }}
              >
                <Mail size={scale(19)} color={colors.onSurfaceVariant} />
              </View>
              <TextInput
                value={field.value}
                onChangeText={(value) => {
                  field.onChange(value);
                  const trimmedValue = value.trim();
                  const nextMethod: LoginMethod =
                    trimmedValue.includes("@") ||
                    !/^[+0-9]/.test(trimmedValue)
                      ? "email"
                      : "phone";
                  if (nextMethod !== loginMode) setLoginMode(nextMethod);
                  clearErrors("identifier");
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder={translateKey(
                  en.auth.login.emailOrPhonePlaceholder,
                  "auth.login.emailOrPhonePlaceholder",
                )}
                accessibilityLabel={translateKey(
                  en.auth.login.emailOrPhoneLabel,
                  "auth.login.emailOrPhoneLabel",
                )}
                error={!!errors.identifier}
                errorMessage={errors.identifier?.message}
                mode={textInputMode.OUTLINE}
                contentStyle={{ paddingLeft: 40 }}
                outlineStyle={{
                  borderRadius: 14,
                  borderColor: colors.outline,
                  height: 56,
                }}
                style={{ marginTop: 0, marginBottom: 0 }}
              />
            </View>
          </View>
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <View>
            <Text
              style={{
                color: colors.onSurface,
                fontSize: scale(14),
                fontFamily: "PlusJakartaSansSemiBold",
                marginBottom: 8,
              }}
            >
              {t(translateKey(en.auth.login.password, "auth.login.password"))}
            </Text>
            <View style={{ position: "relative" }}>
              <View
                pointerEvents="none"
                style={{ position: "absolute", left: 14, top: 17, zIndex: 1 }}
              >
                <LockKeyhole
                  size={scale(19)}
                  color={colors.onSurfaceVariant}
                />
              </View>
              <PasswordInput
                secureTextEntry
                value={field.value}
                onChangeText={field.onChange}
                error={!!errors.password}
                errorMessage={errors?.password?.message}
                placeholder={translateKey(
                  en.auth.login.passwordPlaceholder,
                  "auth.login.passwordPlaceholder",
                )}
                contentStyle={{ paddingLeft: 40 }}
                style={{ marginTop: 0, marginBottom: 0 }}
                mode={textInputMode.OUTLINE}
                outlineStyle={{
                  borderRadius: 14,
                  borderColor: colors.outline,
                  height: 56,
                }}
              />
            </View>
          </View>
        )}
      />

      <View style={{ alignItems: "flex-end", marginTop: 8 }}>
        <TouchableOpacity
          onPress={() => {
            router.push("/(auth)/forget-password");
          }}
        >
          <Text
            style={{
              color: colors.primary,
              fontFamily: "PlusJakartaSansSemiBold",
              fontSize: scale(13),
            }}
          >
            {translateKey(
              en.auth.login.setUpPassword,
              "auth.login.setUpPassword",
            )}
          </Text>
        </TouchableOpacity>
      </View>

      <Button
        title={
          loading
            ? translateKey(en.auth.login.signingIn)
            : translateKey(en.auth.login.signIn)
        }
        onPress={handleSubmit(
          async (values) => {
            await handlelogin(values);
          },
          () => {},
        )}
        loading={loading}
        style={{
          marginTop: 22,
          marginBottom: 0,
          borderRadius: 14,
          backgroundColor: colors.primary,
        }}
        contentStyle={{ height: 52 }}
        labelStyle={{
          lineHeight: scale(19),
          fontSize: scale(14),
          fontFamily: "PlusJakartaSansSemiBold",
        }}
      />
      <View
        style={{
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          marginTop: 22,
        }}
      >
        <Text
          style={{
            color: colors.onSurfaceVariant,
            fontSize: scale(13),
          }}
        >
          {t(
            translateKey(
              en.auth.login.signUpPrompt,
              "auth.login.signUpPrompt",
            ),
          )}{" "}
        </Text>
        <TouchableOpacity
          onPress={() => router.push("/(auth)/register")}
          accessibilityRole="link"
        >
          <Text
            style={{
              color: colors.primary,
              fontFamily: "PlusJakartaSansSemiBold",
              fontSize: scale(13),
            }}
          >
            {t(translateKey(en.auth.login.signUp, "auth.login.signUp"))}
          </Text>
        </TouchableOpacity>
      </View>
    </AuthScreen>
  );
}
