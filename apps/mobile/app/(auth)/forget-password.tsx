import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { ArrowLeft, CheckCircle2 } from "lucide-react-native";
import { scale } from "react-native-size-matters";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { textInputMode, TextInput } from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { forgetPasswordForm, forgetPasswordSchema } from "@/schema";
import { requestPasswordReset } from "@/lib/auth/auth-client";
import Toast from "@/src/utils/toast";
import { AuthScreen } from "@/src/components/auth/auth-screen";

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
    <AuthScreen
      eyebrow={sent ? "RESET LINK SENT" : "ACCOUNT RECOVERY"}
      title={sent ? "Check your email" : "Forgot your password?"}
      description={
        sent
          ? "If an account exists for that email, we’ve sent a link to reset your password."
          : "Enter your email address and we’ll send you a link to reset your password."
      }
    >
      {sent ? (
        <View
          style={{
            alignSelf: "flex-start",
            backgroundColor: colors.primaryContainer,
            borderRadius: 999,
            padding: 12,
            marginBottom: 18,
          }}
        >
          <CheckCircle2
            size={scale(24)}
            color={colors.onPrimaryContainer}
          />
        </View>
      ) : (
        <>
          <Controller
            control={control}
            name="email"
            render={({ field }) => (
              <TextInput
                keyboardType="email-address"
                style={{ marginTop: 0, marginBottom: 0 }}
                value={field.value}
                onChangeText={field.onChange}
                error={!!errors.email}
                errorMessage={errors?.email?.message}
                label="Email address"
                mode={textInputMode.OUTLINE}
                outlineStyle={{
                  borderRadius: 7,
                  borderColor: colors.onSurfaceVariant,
                }}
              />
            )}
          />
          <Button
            title={loading ? "Sending..." : "Send reset link"}
            onPress={handleSubmit(handleForgetPassword)}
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
        </>
      )}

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
        <TouchableOpacity onPress={() => router.back()}>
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
