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
          text1: "Error",
          text2: getErrorMessage(error, "Could not reset password."),
        });
        return;
      }

      Toast.show({
        type: "success",
        text1: "Password reset",
        text2: "You can now sign in with your new password.",
      });
      router.replace("/(auth)/login");
    } catch (e: unknown) {
      Toast.show({
        type: "error",
        text1: "Error",
        text2: getErrorMessage(e, "Could not reset password."),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen
      eyebrow="ACCOUNT RECOVERY"
      title="Set a new password"
      description="Choose a new password for your BIQUEDIR account."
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
            This reset link is invalid or has expired. Please request a new
            one.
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
            label="New password"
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
            label="Confirm password"
            mode={textInputMode.OUTLINE}
            outlineStyle={{
              borderRadius: 7,
              borderColor: colors.onSurfaceVariant,
            }}
          />
        )}
      />

      <Button
        title={loading ? "Resetting..." : "Reset password"}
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
            Back to sign in
          </Text>
        </TouchableOpacity>
      </View>
    </AuthScreen>
  );
}
