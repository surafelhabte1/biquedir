import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import { Card, useTheme } from "react-native-paper";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react-native";
import { scale } from "react-native-size-matters";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextInput } from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { forgetPasswordForm, forgetPasswordSchema } from "@/schema";
import { requestPasswordReset } from "@/lib/auth/auth-client";
import Toast from "@/src/utils/toast";

// Deep link back into this app (registered as scheme "BOS" in app.json and
// whitelisted server-side in apps/api/lib/auth.ts's trustedOrigins) - the
// emailed reset link is exactly this URL with a "?token=..." appended by
// better-auth, and expo-router's own linking resolves it straight to
// app/(auth)/reset-password.tsx.
const RESET_PASSWORD_DEEP_LINK = "BOS://reset-password";

export default function Index() {
  const { colors } = useTheme();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<forgetPasswordForm>({
    resolver: zodResolver(forgetPasswordSchema),
    defaultValues: { email: "" },
  });

  const handleForgetPassword = async (values: forgetPasswordForm) => {
    setLoading(true);
    try {
      const { error } = await requestPasswordReset({
        email: values.email.trim(),
        redirectTo: RESET_PASSWORD_DEEP_LINK,
      });

      if (error) {
        Toast.show({
          type: "error",
          text1: "Error",
          text2: error.message ?? "Something went wrong.",
        });
        return;
      }

      // Always show the same success state whether or not the email
      // matches an account - avoids leaking which emails are registered.
      setSent(true);
    } catch (e: any) {
      Toast.show({
        type: "error",
        text1: "Error",
        text2: e?.message ?? "Something went wrong.",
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
            {sent ? (
              <View
                style={{ alignItems: "center", paddingVertical: 12, gap: 10 }}
              >
                <View
                  style={{
                    backgroundColor: colors.primaryContainer,
                    borderRadius: 999,
                    width: scale(64),
                    height: scale(64),
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 4,
                  }}
                >
                  <CheckCircle2
                    size={scale(32)}
                    color={colors.onPrimaryContainer}
                  />
                </View>
                <Text
                  style={{
                    fontFamily: "PlusJakartaSansBold",
                    fontSize: scale(18),
                    color: colors.onSurface,
                    textAlign: "center",
                  }}
                >
                  Check your email
                </Text>
                <Text
                  style={{
                    fontSize: scale(13),
                    color: colors.onSurfaceVariant,
                    textAlign: "center",
                  }}
                >
                  If an account exists for that email, we&apos;ve sent a link
                  to reset your password.
                </Text>
              </View>
            ) : (
              <>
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
                  <Mail size={scale(26)} color={colors.onPrimaryContainer} />
                </View>
                <Text
                  style={{
                    fontFamily: "PlusJakartaSansBold",
                    fontSize: scale(18),
                    color: colors.onSurface,
                    marginBottom: 4,
                  }}
                >
                  Forgot your password?
                </Text>
                <Text
                  style={{
                    fontSize: scale(13),
                    color: colors.onSurfaceVariant,
                    marginBottom: 20,
                  }}
                >
                  Enter your email and we&apos;ll send you a reset link.
                </Text>

                <Controller
                  control={control}
                  name="email"
                  render={({ field }) => (
                    <TextInput
                      keyboardType="email-address"
                      left={() => <Mail color={colors.onSurfaceVariant} />}
                      style={{ marginBottom: 0 }}
                      value={field.value}
                      onChangeText={field.onChange}
                      error={!!errors.email}
                      errorMessage={errors?.email?.message}
                      label="Email"
                    />
                  )}
                />

                <Button
                  className="mt-4"
                  title={loading ? "Sending..." : "Send reset link"}
                  onPress={handleSubmit(handleForgetPassword)}
                  loading={loading}
                  labelStyle={{ lineHeight: scale(21) }}
                />
              </>
            )}

            <View className="flex-row justify-center items-center gap-1 mt-4">
              <ArrowLeft size={scale(14)} color={colors.onSurfaceVariant} />
              <TouchableOpacity onPress={() => router.back()}>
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
