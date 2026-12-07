import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, TriangleAlert } from "lucide-react-native";
import { scale } from "react-native-size-matters";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { PasswordInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { SetNewPasswordForm, setNewPasswordSchema } from "@/schema";
import { resetPassword } from "@/lib/auth/auth-client";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { AuthScreen } from "@/src/components/auth/auth-screen";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export default function Index() {
  const { colors } = useTheme();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [loading, setLoading] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<SetNewPasswordForm>({
    resolver: zodResolver(setNewPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const handleResetPassword = async (values: SetNewPasswordForm) => {
    if (!token) return;

    setLoading(true);
    try {
      const { error } = await resetPassword({
        newPassword: values.password,
        token,
      });

      if (error) {
        Toast.show({
          type: "error",
          text1: translateKey(en.auth.resetPassword.error.title, "auth.resetPassword.error.title"),
          text2: getErrorMessage(
            error,
            translateKey(en.auth.resetPassword.error.description, "auth.resetPassword.error.description"),
          ),
        });
        return;
      }

      Toast.show({
        type: "success",
        text1: translateKey(en.auth.resetPassword.success.title, "auth.resetPassword.success.title"),
        text2: translateKey(en.auth.resetPassword.success.description, "auth.resetPassword.success.description"),
      });
      router.replace("/(auth)/login");
    } catch (e: unknown) {
      Toast.show({
        type: "error",
        text1: translateKey(en.auth.resetPassword.error.title, "auth.resetPassword.error.title"),
        text2: getErrorMessage(e, translateKey(en.auth.resetPassword.error.description, "auth.resetPassword.error.description")),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen
      eyebrow={translateKey(en.auth.resetPassword.eyebrow, "auth.resetPassword.eyebrow")}
      title={translateKey(en.auth.resetPassword.title, "auth.resetPassword.title")}
      description={translateKey(en.auth.resetPassword.description, "auth.resetPassword.description")}
    >
      {!token && (
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            backgroundColor: colors.errorContainer,
            borderRadius: 12,
            padding: 12,
            marginBottom: 16,
          }}
        >
          <TriangleAlert
            size={scale(16)}
            color={colors.onErrorContainer}
          />
          <Text
            style={{
              flex: 1,
              fontSize: scale(12),
              color: colors.onErrorContainer,
            }}
          >
            {translateKey(en.auth.resetPassword.invalidLink)}
          </Text>
        </View>
      )}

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
            style={{ marginTop: 0, marginBottom: 16 }}
            label={translateKey(en.auth.resetPassword.newPassword, "auth.resetPassword.newPassword")}
            mode={textInputMode.OUTLINE}
            outlineStyle={{
              borderRadius: 7,
              borderColor: colors.onSurfaceVariant,
            }}
          />
        )}
      />

      <Controller
        control={control}
        name="confirmPassword"
        render={({ field }) => (
          <PasswordInput
            secureTextEntry
            value={field.value}
            onChangeText={field.onChange}
            error={!!errors.confirmPassword}
            errorMessage={errors?.confirmPassword?.message}
            style={{ marginBottom: 0, marginTop: 0 }}
            label={translateKey(en.auth.resetPassword.confirmPassword, "auth.resetPassword.confirmPassword")}
            mode={textInputMode.OUTLINE}
            outlineStyle={{
              borderRadius: 7,
              borderColor: colors.onSurfaceVariant,
            }}
          />
        )}
      />

      <Button
        title={
          loading ? translateKey(en.auth.resetPassword.resetting) : translateKey(en.auth.resetPassword.reset)
        }
        onPress={handleSubmit(handleResetPassword)}
        loading={loading}
        disabled={!token}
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

      <View
        style={{
          flexDirection: "row",
          justifyContent: "center",
          alignItems: "center",
          gap: 6,
          marginTop: 20,
        }}
      >
        <ArrowLeft size={scale(14)} color={colors.onSurfaceVariant} />
        <TouchableOpacity onPress={() => router.replace("/(auth)/login")}>
          <Text
            style={{
              color: colors.onSurfaceVariant,
              fontFamily: "PlusJakartaSansSemiBold",
              fontSize: scale(13),
            }}
          >
            {translateKey(
              en.auth.resetPassword.backToSignIn,
              "auth.resetPassword.backToSignIn",
            )}
          </Text>
        </TouchableOpacity>
      </View>
    </AuthScreen>
  );
}
