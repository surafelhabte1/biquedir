import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import { Card, useTheme } from "react-native-paper";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Lock, TriangleAlert } from "lucide-react-native";
import { scale } from "react-native-size-matters";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { PasswordInput } from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { SetNewPasswordForm, setNewPasswordSchema } from "@/schema";
import { resetPassword } from "@/lib/auth/auth-client";
import Toast from "@/src/utils/toast";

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
          text2: error.message ?? "Could not reset password.",
        });
        return;
      }

      Toast.show({
        type: "success",
        text1: "Password reset",
        text2: "You can now sign in with your new password.",
      });
      router.replace("/(auth)/login");
    } catch (e: any) {
      Toast.show({
        type: "error",
        text1: "Error",
        text2: e?.message ?? "Could not reset password.",
      });
    } finally {
      setLoading(false);
    }
  };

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
        <Card
          className="w-full"
          mode="elevated"
          style={{
            backgroundColor: colors.surface,
            borderRadius: 24,
          }}
        >
          <Card.Content style={{ paddingVertical: 24 }}>
            <View
              style={{
                backgroundColor: colors.primaryContainer,
                borderRadius: 999,
                width: scale(56),
                height: scale(56),
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 16,
              }}
            >
              <Lock size={scale(26)} color={colors.onPrimaryContainer} />
            </View>
            <Text
              style={{
                fontFamily: "PlusJakartaSansBold",
                fontSize: scale(18),
                color: colors.onSurface,
                marginBottom: 16,
              }}
            >
              Set a new password
            </Text>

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
                  This reset link is invalid or has expired. Please request a
                  new one.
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
                  style={{ marginBottom: 0 }}
                  label="New Password"
                  left={() => <Lock color={colors.onSurfaceVariant} />}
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
                  style={{ marginBottom: 0, marginTop: 16 }}
                  label="Confirm Password"
                  left={() => <Lock color={colors.onSurfaceVariant} />}
                />
              )}
            />

            <Button
              className="mt-4"
              title={loading ? "Resetting..." : "Reset password"}
              onPress={handleSubmit(handleResetPassword)}
              loading={loading}
              disabled={!token}
              labelStyle={{ lineHeight: scale(21) }}
            />

            <View className="flex-row justify-center items-center gap-1 mt-4">
              <ArrowLeft size={scale(14)} color={colors.onSurfaceVariant} />
              <TouchableOpacity onPress={() => router.replace("/(auth)/login")}>
                <Text
                  style={{
                    color: colors.onSurfaceVariant,
                    fontFamily: "PlusJakartaSansSemiBold",
                    fontSize: scale(14),
                  }}
                >
                  Back to Sign In
                </Text>
              </TouchableOpacity>
            </View>
          </Card.Content>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
