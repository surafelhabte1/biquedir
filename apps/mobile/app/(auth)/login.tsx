import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { PasswordInput, TextInput } from "@/src/components/ui/text-inputs";
import { LoginForm, loginSchema } from "@/schema";
import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import { Card, useTheme } from "react-native-paper";

import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import {
  defaultModalProps,
  useModalStore,
  ModalPropsType,
} from "@/src/store/modal.store";
import { UserDataType, useUserStore } from "@/src/store/auth.store";
import { Lock, Mail, Receipt } from "lucide-react-native";
import { scale } from "react-native-size-matters";
import { useUtilStore } from "@/src/store/util.store";
import { signIn } from "@/lib/auth/auth-client";
import Toast from "@/src/utils/toast";

// Crude check mirroring apps/web's login page: contains "@" and at least
// one "." after it -> treat as an email, otherwise treat it as a username.
const looksLikeEmail = (value: string) => /\S+@\S+\.\S+/.test(value);

export default function Index() {
  const [loading, setLoading] = useState(false);
  const { setUserData } = useUserStore((state) => state);
  const { setModalProps } = useModalStore((state) => state);
  const appName = useUtilStore.getState().data.appName;
  const appVersion = useUtilStore.getState().data.appVersion;

  const { colors } = useTheme();

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      emailOrUsername: "melaku2",
      password: "MelakuPass123!",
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
          text1: "Error",
          text2: ctx.error.message,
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
          router.push("/home");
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
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: 20,
          paddingVertical: 32,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="flex justify-center items-center">
          <View
            style={{
              backgroundColor: colors.primary,
              padding: 20,
              borderRadius: 20,
              width: scale(68),
              height: scale(68),
              shadowColor: colors.primary,
              shadowOpacity: 0.3,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 6 },
              elevation: 6,
            }}
            className="flex justify-center items-center"
          >
            <Receipt color={colors.onPrimary} size={scale(32)} />
          </View>
          <Text
            className="font-extrabold mt-4"
            variant="displaySmall"
            style={{
              color: colors.onSurface,
              fontFamily: "PlusJakartaSansBold",
              fontSize: scale(30),
            }}
          >
            BOS
          </Text>
          <Text
            className="mt-1"
            variant="titleLarge"
            style={{
              color: colors.onSurfaceVariant,
              fontSize: scale(14),
              fontFamily: "PlusJakartaSans",
            }}
          >
            {`${appName}`}
          </Text>
        </View>
        <Card
          className="w-full"
          mode="elevated"
          style={{
            backgroundColor: colors.surface,
            marginTop: 28,
            borderRadius: 24,
          }}
        >
          <Card.Content style={{ paddingVertical: 24 }}>
            <Text
              style={{
                fontFamily: "PlusJakartaSansBold",
                fontSize: scale(18),
                color: colors.onSurface,
                marginBottom: 4,
              }}
            >
              Welcome back
            </Text>
            <Text
              style={{
                fontSize: scale(13),
                color: colors.onSurfaceVariant,
                marginBottom: 20,
              }}
            >
              Sign in to continue to your account.
            </Text>

            <Controller
              control={control}
              name="emailOrUsername"
              render={({ field }) => (
                <TextInput
                  style={{ marginBottom: 0 }}
                  value={field.value}
                  onChangeText={field.onChange}
                  error={!!errors.emailOrUsername}
                  errorMessage={errors?.emailOrUsername?.message}
                  label="Email or Username"
                  left={() => <Mail color={colors.onSurfaceVariant} />}
                />
              )}
            />
            <Controller
              control={control}
              name="password"
              render={({ field }) => (
                <PasswordInput
                  secureTextEntry={true}
                  value={field.value}
                  onChangeText={field.onChange}
                  error={!!errors.password}
                  errorMessage={errors?.password?.message}
                  style={{ marginBottom: 0, marginTop: 16 }}
                  label="Password"
                  left={() => {
                    return <Lock color={colors.onSurfaceVariant} />;
                  }}
                />
              )}
            />

            <View className="flex-row justify-end items-center mt-1">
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
                  Forgot Password?
                </Text>
              </TouchableOpacity>
            </View>

            <Button
              className="mt-4"
              title={loading ? "Signing in..." : "Sign In"}
              onPress={handleSubmit(
                async (values) => {
                  handlelogin(values);
                },
                (errors) => {},
              )}
              loading={loading}
              labelStyle={{
                lineHeight: scale(21),
              }}
            />
          </Card.Content>
        </Card>
        <Text
          className="text-semibold mt-6"
          style={{
            color: colors.onSurfaceVariant,
            fontFamily: "PlusJakartaSans",
            fontSize: scale(12),
          }}
        >
          {`${appVersion}`}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
