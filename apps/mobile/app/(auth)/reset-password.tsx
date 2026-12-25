import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { router, useLocalSearchParams } from "expo-router";
import { scale } from "react-native-size-matters";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { PasswordInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { SetNewPasswordForm, setNewPasswordSchema } from "@/schema";
import { resetPassword } from "@/lib/auth/auth-client";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { AuthFieldLabel, AuthScreen } from "@/src/components/auth/auth-screen";
import { Banner } from "@/src/components/ui/design-kit";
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
          text1: translateKey(
            en.auth.resetPassword.error.title,
            "auth.resetPassword.error.title",
          ),
          text2: getErrorMessage(
            error,
            translateKey(
              en.auth.resetPassword.error.description,
              "auth.resetPassword.error.description",
            ),
          ),
        });
        return;
      }

      Toast.show({
        type: "success",
        text1: translateKey(
          en.auth.resetPassword.success.title,
          "auth.resetPassword.success.title",
        ),
        text2: translateKey(
          en.auth.resetPassword.success.description,
          "auth.resetPassword.success.description",
        ),
      });
      router.replace("/(auth)/login");
    } catch (e: unknown) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.auth.resetPassword.error.title,
          "auth.resetPassword.error.title",
        ),
        text2: getErrorMessage(
          e,
          translateKey(
            en.auth.resetPassword.error.description,
            "auth.resetPassword.error.description",
          ),
        ),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen
      eyebrow={translateKey(
        en.auth.resetPassword.eyebrow,
        "auth.resetPassword.eyebrow",
      )}
      title={translateKey(
        en.auth.resetPassword.title,
        "auth.resetPassword.title",
      )}
      description={translateKey(
        en.auth.resetPassword.description,
        "auth.resetPassword.description",
      )}
      footer={
        <>
          <Button
            title={
              loading
                ? translateKey(en.auth.resetPassword.resetting)
                : translateKey(en.auth.resetPassword.reset)
            }
            onPress={handleSubmit(handleResetPassword)}
            loading={loading}
            disabled={!token}
            style={{
              marginTop: 0,
              marginBottom: 0,
              borderRadius: 14,
              backgroundColor: colors.primary,
            }}
            contentStyle={{ height: 52 }}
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
              marginTop: 14,
            }}
          >
            <TouchableOpacity onPress={() => router.replace("/(auth)/login")}>
              <Text
                style={{
                  color: colors.primary,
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
        </>
      }
    >
      {!token && (
        <Banner
          tone="danger"
          style={{ marginBottom: 16 }}
          message={translateKey(en.auth.resetPassword.invalidLink)}
        />
      )}

      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <View>
            <AuthFieldLabel>
              {translateKey(
                en.auth.resetPassword.newPassword,
                "auth.resetPassword.newPassword",
              )}
            </AuthFieldLabel>
            <PasswordInput
              secureTextEntry
              value={field.value}
              onChangeText={field.onChange}
              error={!!errors.password}
              errorMessage={errors?.password?.message}
              style={{ marginTop: 0, marginBottom: 0 }}
              placeholder={translateKey(
                en.auth.resetPassword.newPassword,
                "auth.resetPassword.newPassword",
              )}
              contentStyle={{ height: 56 }}
              mode={textInputMode.OUTLINE}
              outlineStyle={{
                borderRadius: 14,
                borderColor: colors.outline,
                height: 56,
              }}
            />
          </View>
        )}
      />

      <Controller
        control={control}
        name="confirmPassword"
        render={({ field }) => (
          <View>
            <AuthFieldLabel>
              {translateKey(
                en.auth.resetPassword.confirmPassword,
                "auth.resetPassword.confirmPassword",
              )}
            </AuthFieldLabel>
            <PasswordInput
              secureTextEntry
              value={field.value}
              onChangeText={field.onChange}
              error={!!errors.confirmPassword}
              errorMessage={errors?.confirmPassword?.message}
              style={{ marginBottom: 0, marginTop: 0 }}
              placeholder={translateKey(
                en.auth.resetPassword.confirmPassword,
                "auth.resetPassword.confirmPassword",
              )}
              contentStyle={{ height: 56 }}
              mode={textInputMode.OUTLINE}
              outlineStyle={{
                borderRadius: 14,
                borderColor: colors.outline,
                height: 56,
              }}
            />
          </View>
        )}
      />
    </AuthScreen>
  );
}
