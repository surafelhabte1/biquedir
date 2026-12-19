import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import {
  PasswordInput,
  PhoneNumberInput,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { LoginForm, LoginMethod, loginSchema } from "@/schema";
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
import { SegmentedButtons } from "@/src/components/common/segmented-buttons";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";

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
    setValue,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver,
    defaultValues: {
      identifier: "tenantadmin@gmail.com",
      password: "Abcd@1234",
      rememberMe: true,
    },
  });

  const handlelogin = async (values: LoginForm) => {
    let identifier = values.identifier.trim();
    if (loginMode === "phone") {
      const parsedPhone = EthiopianPhoneSchema.safeParse(identifier);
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
        console.log("Login successful, context:", context);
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
      eyebrow={translateKey(en.auth.login.eyebrow, "auth.login.eyebrow")}
      title={translateKey(en.auth.login.title, "auth.login.title")}
      description={translateKey(
        en.auth.login.description,
        "auth.login.description",
      )}
    >
      <View style={{ marginBottom: 16 }}>
        <SegmentedButtons<LoginMethod>
          value={loginMode}
          onValueChange={(method) => {
            setLoginMode(method);
            setValue("identifier", "", { shouldDirty: false });
            clearErrors("identifier");
          }}
          buttons={[
            {
              value: "email",
              label: t(translateKey(en.auth.login.email, "auth.login.email")),
            },
            {
              value: "phone",
              label: t(translateKey(en.auth.login.phone, "auth.login.phone")),
            },
          ]}
        />
      </View>
      <Controller
        control={control}
        name="identifier"
        render={({ field }) =>
          loginMode === "phone" ? (
            <PhoneNumberInput
              includeCountryCode
              value={field.value}
              onChangeText={(value) => {
                field.onChange(value);
                clearErrors("identifier");
              }}
              error={!!errors.identifier}
              errorMessage={errors.identifier?.message}
              label={t(translateKey(en.auth.login.phone, "auth.login.phone"))}
              mode={textInputMode.OUTLINE}
              outlineStyle={{
                borderRadius: 7,
                borderColor: colors.onSurfaceVariant,
              }}
              style={{ marginTop: 0, marginBottom: 10 }}
            />
          ) : (
            <TextInput
              value={field.value}
              onChangeText={(value) => {
                field.onChange(value);
                clearErrors("identifier");
              }}
              keyboardType="email-address"
              error={!!errors.identifier}
              errorMessage={errors.identifier?.message}
              label={t(translateKey(en.auth.login.email, "auth.login.email"))}
              mode={textInputMode.OUTLINE}
              outlineStyle={{
                borderRadius: 7,
                borderColor: colors.onSurfaceVariant,
              }}
              style={{ marginTop: 0, marginBottom: 10 }}
            />
          )
        }
      />
      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <PasswordInput
            secureTextEntry
            value={field.value}
            onChangeText={field.onChange}
            error={!!errors.password}
            errorMessage={errors?.password?.message}
            style={{ marginTop: 0, marginBottom: 0 }}
            label={translateKey(en.auth.login.password, "auth.login.password")}
            mode={textInputMode.OUTLINE}
            outlineStyle={{
              borderRadius: 7,
              borderColor: colors.onSurfaceVariant,
            }}
          />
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
            {translateKey(en.auth.login.setUpPassword)}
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
            handlelogin(values);
          },
          () => {},
        )}
        loading={loading}
        style={{
          marginTop: 20,
          marginBottom: 0,
          borderRadius: 7,
          backgroundColor: colors.primary,
        }}
        contentStyle={{ height: 48 }}
        labelStyle={{
          lineHeight: scale(21),
          fontSize: scale(15),
          fontFamily: "PlusJakartaSansSemiBold",
        }}
      />
      <View style={{ alignItems: "center", marginTop: 18 }}>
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
            {t(translateKey(en.auth.login.register, "auth.login.register"))}
          </Text>
        </TouchableOpacity>
      </View>
    </AuthScreen>
  );
}
