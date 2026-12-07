import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { Card, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { Text } from "@/src/components/ui/text";
import { LanguageSwitcher } from "@/src/components/common/language-switcher";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type AuthScreenProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
};

export function AuthScreen({
  eyebrow,
  title,
  description,
  children,
}: AuthScreenProps) {
  const { colors } = useTheme();

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={{ position: "absolute", top: 12, right: 16, zIndex: 1 }}>
        <LanguageSwitcher />
      </View>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: 20,
          paddingVertical: 36,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ width: "100%", maxWidth: 440, alignItems: "center" }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              marginBottom: 28,
            }}
          >
            <View
              style={{
                width: scale(38),
                height: scale(38),
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 10,
                backgroundColor: colors.primary,
              }}
            >
              <Text
                style={{
                  color: colors.onPrimary,
                  fontSize: scale(20),
                  fontFamily: "PlusJakartaSansBold",
                }}
              >
                B
              </Text>
            </View>
            <Text
              style={{
                color: colors.onSurface,
                fontSize: scale(18),
                letterSpacing: 2,
                fontFamily: "PlusJakartaSansBold",
              }}
            >
              BIQUEDIR
            </Text>
          </View>

          <Card
            mode="outlined"
            style={{
              width: "100%",
              borderRadius: 18,
              borderColor: colors.outline,
              backgroundColor: colors.surface,
            }}
          >
            <Card.Content style={{ padding: 24 }}>
              <Text
                style={{
                  color: colors.primary,
                  fontSize: scale(11),
                  letterSpacing: 2,
                  fontFamily: "PlusJakartaSansBold",
                  marginBottom: 12,
                }}
              >
                {eyebrow}
              </Text>
              <Text
                style={{
                  color: colors.onSurface,
                  fontSize: scale(25),
                  lineHeight: scale(32),
                  fontFamily: "PlusJakartaSansBold",
                  marginBottom: 8,
                }}
              >
                {title}
              </Text>
              <Text
                style={{
                  color: colors.onSurfaceVariant,
                  fontSize: scale(14),
                  lineHeight: scale(22),
                  marginBottom: 22,
                }}
              >
                {description}
              </Text>
              {children}
            </Card.Content>
          </Card>

          <Text
            style={{
              color: colors.onSurfaceVariant,
              fontSize: scale(12),
              textAlign: "center",
              marginTop: 22,
            }}
          >
            {translateKey(
              en.auth.footer,
              "auth.footer",
            )}
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
