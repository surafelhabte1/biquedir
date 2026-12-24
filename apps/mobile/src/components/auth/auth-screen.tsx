import type { ReactNode } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { Card, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { Text } from "@/src/components/ui/text";
import { LanguageSwitcher } from "@/src/components/common/language-switcher";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type AuthScreenProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  compact?: boolean;
  variant?: "standard" | "login";
  children: ReactNode;
};

export function AuthScreen({
  eyebrow,
  title,
  description,
  compact = false,
  variant = "standard",
  children,
}: AuthScreenProps) {
  const { colors } = useTheme();

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={{ position: "absolute", top: 12, right: 16, zIndex: 1 }}>
        <LanguageSwitcher />
      </View>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: compact ? 22 : 20,
          paddingVertical: compact ? 20 : 36,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ width: "100%", maxWidth: 440, alignItems: "center" }}>
          {variant === "login" ? (
            <View
              style={{
                width: "100%",
                alignItems: "center",
                marginBottom: 30,
              }}
            >
              <View
                style={{
                  width: scale(82),
                  height: scale(82),
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: scale(20),
                  backgroundColor: colors.surfaceVariant,
                  marginBottom: 22,
                }}
              >
                <Image
                  source={require("../../../assets/images/icon.png")}
                  resizeMode="contain"
                  style={{ width: scale(74), height: scale(74) }}
                />
              </View>
              <Text
                style={{
                  color: colors.onSurface,
                  fontSize: scale(27),
                  lineHeight: scale(34),
                  textAlign: "center",
                  fontFamily: "PlusJakartaSansBold",
                }}
              >
                {title}
              </Text>
              {description ? (
                <Text
                  style={{
                    color: colors.onSurfaceVariant,
                    fontSize: scale(14),
                    lineHeight: scale(21),
                    textAlign: "center",
                    marginTop: 8,
                  }}
                >
                  {description}
                </Text>
              ) : null}
            </View>
          ) : (
            <>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: compact ? 8 : 10,
                  marginBottom: compact ? 16 : 28,
                }}
              >
                <View
                  style={{
                    width: scale(compact ? 34 : 38),
                    height: scale(compact ? 34 : 38),
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 10,
                    backgroundColor: colors.primary,
                  }}
                >
                  <Text
                    style={{
                      color: colors.onPrimary,
                      fontSize: scale(compact ? 18 : 20),
                      fontFamily: "PlusJakartaSansBold",
                    }}
                  >
                    B
                  </Text>
                </View>
                <Text
                  style={{
                    color: colors.onSurface,
                    fontSize: scale(compact ? 16 : 18),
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
                <Card.Content style={{ padding: compact ? 18 : 24 }}>
                  {eyebrow ? (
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
                  ) : null}
                  <Text
                    style={{
                      color: colors.onSurface,
                      fontSize: scale(compact ? 16 : 16),
                      lineHeight: scale(compact ? 20 : 20),
                      fontFamily: "PlusJakartaSansBold",
                      marginBottom: compact ? 12 : 12,
                      // textAlign: "center",
                      fontWeight: "light",
                    }}
                  >
                    {title}
                  </Text>
                  {description ? (
                    <Text
                      style={{
                        color: colors.onSurfaceVariant,
                        fontSize: scale(compact ? 12 : 14),
                        lineHeight: scale(compact ? 18 : 22),
                        marginBottom: compact ? 10 : 22,
                      }}
                    >
                      {description}
                    </Text>
                  ) : null}
                  {children}
                </Card.Content>
              </Card>
            </>
          )}
          {variant === "login" ? (
            <View style={{ width: "100%" }}>{children}</View>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
