import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { PasswordInput, TextInput } from "@/src/components/ui/text-inputs";
import { LoginForm, loginSchema } from "@/schema";
import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { View } from "react-native";
import { useTheme } from "react-native-paper";

import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import {
  defaultModalProps,
  useModalStore,
  ModalPropsType,
} from "@/src/store/modal.store";
import { UserDataType, useUserStore } from "@/src/store/auth.store";
import { scale } from "react-native-size-matters";
import { signIn } from "@/lib/auth/auth-client";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { AuthScreen } from "@/src/components/auth/auth-screen";
import { textInputMode } from "@/src/components/ui/text-inputs";
import { useTranslation } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

// Crude check mirroring apps/web's login page: contains "@" and at least
// one "." after it -> treat as an email, otherwise treat it as a username.
const looksLikeEmail = (value: string) => /\S+@\S+\.\S+/.test(value);

export default function Index() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const { setUserData } = useUserStore((state) => state);
  const { setModalProps } = useModalStore((state) => state);

  const { colors } = useTheme();

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      emailOrUsername: "tenantadmin@gmail.com",
      password: "Abcd@1234",
      rememberMe: true,
    },
  });

  const handlelogin = async (values: any) => {
    const identifier = values.emailOrUsername.trim();
    const callbacks = {
      onRequest: () => {
        setLoading(true);
      },
      onError: (ctx: any) => {
        Toast.show({
          type: "error",
          text1: translateKey(en.auth.login.error.title, "auth.login.error.title"),
          text2: getErrorMessage(ctx.error, translateKey(en.auth.login.error.tryAgain, "auth.login.error.tryAgain")),
        });
        setLoading(false);
      },
      onSuccess: async (context: any) => {
        setUserData((prev: UserDataType) => ({
          ...prev,
          name: context?.data?.user?.name,
          image: context?.data?.user?.image,
          phone: context?.data?.user?.phone,
          email: context?.data?.user?.email,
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

    if (looksLikeEmail(identifier)) {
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
      description={translateKey(en.auth.login.description, "auth.login.description")}
    >
      <Controller
        control={control}
        name="emailOrUsername"
        render={({ field }) => (
          <TextInput
            value={field.value}
            onChangeText={field.onChange}
            error={!!errors.emailOrUsername}
            errorMessage={errors?.emailOrUsername?.message}
            label={translateKey(en.auth.login.emailOrUsername, "auth.login.emailOrUsername")}
            mode={textInputMode.OUTLINE}
            outlineStyle={{
              borderRadius: 7,
              borderColor: colors.onSurfaceVariant,
            }}
            style={{ marginTop: 0, marginBottom: 16 }}
          />
        )}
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
        title={loading ? translateKey(en.auth.login.signingIn) : translateKey(en.auth.login.signIn)}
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
    </AuthScreen>
  );
}
