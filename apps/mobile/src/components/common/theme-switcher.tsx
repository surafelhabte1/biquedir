import { Moon, Palette, Sun } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useRef } from "react";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useTranslation } from "react-i18next";
import { Text } from "@/src/components/ui/text";
import { defaultModalProps, useModalStore } from "@/src/store/modal.store";
import {
  useThemePreferenceStore,
  type ThemeMode,
} from "@/src/store/theme-preference.store";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";

const themeOptions: {
  mode: ThemeMode;
  label: string;
  key: string;
  icon: typeof Sun;
}[] = [
  {
    mode: "Light",
    label: en.more.theme.light,
    key: "more.theme.light",
    icon: Sun,
  },
  {
    mode: "Dark",
    label: en.more.theme.dark,
    key: "more.theme.dark",
    icon: Moon,
  },
];

const THEME_APPLY_INDICATOR_DURATION_MS = 900;

export function ThemeSwitcher() {
  const { colors, dark } = useTheme();
  const { t } = useTranslation();
  const setTheme = useThemePreferenceStore((state) => state.setTheme);
  const openModal = useModalStore((state) => state.openModal);
  const closeModal = useModalStore((state) => state.closeModal);
  const switchingTheme = useRef(false);
  const selectedTheme: ThemeMode = dark ? "Dark" : "Light";

  const changeTheme = async (mode: ThemeMode) => {
    if (mode === selectedTheme || switchingTheme.current) return;

    switchingTheme.current = true;
    openModal({
      ...defaultModalProps,
      showLoadingSpin: true,
      loadingText: translateKey(en.more.theme.applying, "more.theme.applying"),
      dismissable: false,
    });

    try {
      setTheme(mode);
      await new Promise<void>((resolve) =>
        setTimeout(resolve, THEME_APPLY_INDICATOR_DURATION_MS),
      );
    } finally {
      closeModal();
      switchingTheme.current = false;
    }
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      <View
        style={[styles.icon, { backgroundColor: colors.secondaryContainer }]}
      >
        <Palette size={20} color={colors.primary} />
      </View>
      <Text
        style={[styles.title, { color: colors.onSurface }]}
        numberOfLines={1}
      >
        {translateKey(en.more.theme.title, "more.theme.title")}
      </Text>
      <View style={styles.options}>
        {themeOptions.map(({ mode, label, key, icon: Icon }) => {
          const translatedLabel = translateKey(label, key);
          const selected = mode === selectedTheme;
          return (
            <TouchableOpacity
              key={mode}
              accessibilityRole="button"
              accessibilityLabel={t(translatedLabel)}
              accessibilityState={{ selected }}
              onPress={() => void changeTheme(mode)}
              style={[
                styles.option,
                {
                  backgroundColor: selected
                    ? colors.primaryContainer
                    : colors.surface,
                  borderColor: selected ? colors.primary : colors.outline,
                },
              ]}
            >
              <Icon
                size={scale(13)}
                color={
                  selected ? colors.onPrimaryContainer : colors.onSurfaceVariant
                }
              />
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  styles.optionLabel,
                  {
                    color: selected
                      ? colors.onPrimaryContainer
                      : colors.onSurfaceVariant,
                  },
                ]}
              >
                {translatedLabel}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 76,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  options: {
    flexDirection: "row",
    gap: 6,
  },
  option: {
    minWidth: 68,
    minHeight: 36,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  optionLabel: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
