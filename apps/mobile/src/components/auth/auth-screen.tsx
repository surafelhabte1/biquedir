import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/src/components/ui/text";
import { LanguageSwitcher } from "@/src/components/common/language-switcher";

type AuthScreenProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  compact?: boolean;
  variant?: "standard" | "login";
  /** Optional progress indicator for multi-step flows (1-based). */
  step?: number;
  totalSteps?: number;
  /** Actions pinned to the bottom of the screen, outside the scroll area. */
  footer?: ReactNode;
  children: ReactNode;
};

/** Field label shown above an auth input (same style as the login screen). */
export function AuthFieldLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      style={{
        color: colors.onSurface,
        fontSize: scale(14),
        fontFamily: "PlusJakartaSansSemiBold",
        marginBottom: 8,
      }}
    >
      {children}
    </Text>
  );
}

/**
 * Shared shell for the auth screens: a primary hero band with the brand,
 * title and description, and a white sheet that overlaps it and holds the form.
 */
export function AuthScreen({
  eyebrow,
  title,
  description,
  compact = false,
  variant = "standard",
  step,
  totalSteps,
  footer,
  children,
}: AuthScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const isLogin = variant === "login";
  const showSteps = !!step && !!totalSteps && totalSteps > 1;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.surface }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={{ position: "absolute", top: 12, right: 16, zIndex: 2 }}>
        <LanguageSwitcher />
      </View>
      <ScrollView
        style={{ backgroundColor: colors.primary }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View
          style={[
            styles.hero,
            {
              backgroundColor: colors.primary,
              paddingBottom: isLogin ? 64 : compact ? 52 : 58,
            },
          ]}
        >
          <View style={[styles.blob, { backgroundColor: colors.onPrimary }]} />
          <View style={styles.inner}>
            <View style={styles.brandRow}>
              <View
                style={[
                  styles.logoTile,
                  {
                    backgroundColor: colors.onPrimary,
                    width: scale(isLogin ? 46 : 38),
                    height: scale(isLogin ? 46 : 38),
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={{
                    color: colors.primary,
                    fontSize: scale(isLogin ? 23 : 19),
                    fontFamily: "PlusJakartaSansBold",
                  }}
                >
                  B
                </Text>
              </View>
              <Text
                disableTranslation
                style={[styles.wordmark, { color: colors.onPrimary }]}
              >
                BIQUEDIR
              </Text>
            </View>

            {eyebrow ? (
              <Text
                style={[
                  styles.eyebrow,
                  { color: colors.onPrimary, marginTop: isLogin ? 30 : 24 },
                ]}
              >
                {eyebrow}
              </Text>
            ) : null}
            <Text
              style={[
                styles.title,
                {
                  color: colors.onPrimary,
                  marginTop: eyebrow ? 6 : isLogin ? 30 : 24,
                  fontSize: scale(isLogin ? 26 : 22),
                  lineHeight: scale(isLogin ? 33 : 28),
                },
              ]}
            >
              {title}
            </Text>
            {description ? (
              <Text style={[styles.description, { color: colors.onPrimary }]}>
                {description}
              </Text>
            ) : null}
          </View>
        </View>

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingTop: compact ? 24 : 28,
            },
          ]}
        >
          <View style={styles.inner}>
            {showSteps ? (
              <View
                style={styles.steps}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 1, max: totalSteps, now: step }}
              >
                {Array.from({ length: totalSteps }).map((_, index) => (
                  <View
                    key={index}
                    style={[
                      styles.stepBar,
                      {
                        backgroundColor:
                          index < step ? colors.primary : colors.outlineVariant,
                      },
                    ]}
                  />
                ))}
              </View>
            ) : null}
            {children}
          </View>
        </View>
      </ScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
              paddingBottom: 18 + insets.bottom,
            },
          ]}
        >
          <View style={styles.inner}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingTop: 64,
    paddingHorizontal: 24,
    overflow: "hidden",
  },
  blob: {
    position: "absolute",
    right: -60,
    top: -40,
    width: 220,
    height: 220,
    borderRadius: 110,
    opacity: 0.08,
  },
  inner: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoTile: {
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  wordmark: {
    fontSize: scale(15),
    letterSpacing: 2,
    fontFamily: "PlusJakartaSansBold",
  },
  eyebrow: {
    fontSize: scale(10.5),
    letterSpacing: 1.6,
    textTransform: "uppercase",
    fontFamily: "PlusJakartaSansBold",
    opacity: 0.82,
  },
  title: {
    letterSpacing: -0.4,
    fontFamily: "PlusJakartaSansBold",
  },
  description: {
    fontSize: scale(13.5),
    lineHeight: scale(20),
    marginTop: 8,
    opacity: 0.86,
  },
  sheet: {
    flex: 1,
    marginTop: -32,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingBottom: 32,
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 18,
  },
  steps: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 20,
  },
  stepBar: {
    flex: 1,
    height: 5,
    borderRadius: 3,
  },
});
