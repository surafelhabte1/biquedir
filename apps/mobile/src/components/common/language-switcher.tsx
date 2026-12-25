import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n, {
  changeAppLanguage,
  supportedLanguages,
  type AppLanguage,
} from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  useThemePreferenceStore,
  type ThemeMode,
} from "@/src/store/theme-preference.store";
import Toast from "@/src/utils/toast";
import { Globe, Moon, Sun } from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useTranslation } from "react-i18next";

const tr = (key: string) => i18n.t(translateKey(key));

const LANGUAGES: Record<
  AppLanguage,
  { code: string; name: string; english?: string }
> = {
  en: { code: "EN", name: "English" },
  am: { code: "አማ", name: "አማርኛ", english: "Amharic" },
};

const activeLanguage = () =>
  (i18n.resolvedLanguage ?? i18n.language).split("-")[0] as AppLanguage;

function Radio({ selected }: { selected: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.radio,
        { borderColor: selected ? colors.primary : colors.outline },
      ]}
    >
      {selected ? (
        <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />
      ) : null}
    </View>
  );
}

/** Language list + theme segment; nothing changes until Apply. */
function LanguageSheet({
  showTheme,
  onClose,
}: {
  showTheme: boolean;
  onClose: () => void;
}) {
  const { colors, dark } = useTheme();
  const setTheme = useThemePreferenceStore((state) => state.setTheme);
  const currentLanguage = activeLanguage();
  const currentTheme: ThemeMode = dark ? "Dark" : "Light";
  const [language, setLanguage] = useState<AppLanguage>(currentLanguage);
  const [theme, setThemeChoice] = useState<ThemeMode>(currentTheme);
  const [saving, setSaving] = useState(false);

  const apply = async () => {
    setSaving(true);
    try {
      if (language !== currentLanguage) await changeAppLanguage(language);
      if (showTheme && theme !== currentTheme) setTheme(theme);
      onClose();
    } catch (error) {
      console.error("common.couldNotSaveTheSelectedLanguage", error);
      Toast.show({
        type: "error",
        text1: translateKey(en.language.error.title),
        text2: translateKey(
          en.language.error.description,
          "language.error.description",
        ),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.sheet}>
      <View
        style={[
          styles.list,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        {supportedLanguages.map((code, index) => {
          const item = LANGUAGES[code];
          const selected = code === language;
          return (
            <Pressable
              key={code}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              disabled={saving}
              onPress={() => setLanguage(code)}
              style={[
                styles.option,
                index > 0 && {
                  borderTopWidth: 1,
                  borderTopColor: colors.outlineVariant,
                },
              ]}
            >
              <View
                style={[
                  styles.code,
                  {
                    backgroundColor: selected
                      ? colors.primaryContainer
                      : colors.background,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.codeText, { color: colors.primary }]}
                >
                  {item.code}
                </Text>
              </View>
              <View style={styles.optionCopy}>
                <Text
                  disableTranslation
                  style={[styles.optionName, { color: colors.onSurface }]}
                >
                  {item.name}
                </Text>
                {item.english ? (
                  <Text
                    disableTranslation
                    style={[
                      styles.optionSub,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {item.english}
                  </Text>
                ) : null}
              </View>
              <Radio selected={selected} />
            </Pressable>
          );
        })}
      </View>

      {showTheme ? (
        <>
          <Text
            disableTranslation
            style={[styles.eyebrow, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.more.theme.title).toUpperCase()}
          </Text>
          <View
            style={[
              styles.segment,
              { backgroundColor: colors.secondaryContainer },
            ]}
          >
            {(
              [
                { mode: "Light", label: en.more.theme.light, icon: Sun },
                { mode: "Dark", label: en.more.theme.dark, icon: Moon },
              ] as const
            ).map(({ mode, label, icon: Icon }) => {
              const selected = theme === mode;
              const color = selected ? colors.primary : colors.onSurfaceVariant;
              return (
                <Pressable
                  key={mode}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={saving}
                  onPress={() => setThemeChoice(mode)}
                  style={[
                    styles.segmentItem,
                    selected && [
                      styles.segmentSelected,
                      { backgroundColor: colors.surface },
                    ],
                  ]}
                >
                  <Icon size={16} color={color} />
                  <Text
                    disableTranslation
                    style={[styles.segmentText, { color }]}
                  >
                    {tr(label)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={onClose}
          style={[
            styles.action,
            styles.cancel,
            { borderColor: colors.outline, backgroundColor: colors.surface },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.actionText, { color: colors.primary }]}
          >
            {tr(en.language.cancel)}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void apply()}
          style={[styles.action, { backgroundColor: colors.primary }]}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <Text
              disableTranslation
              style={[styles.actionText, { color: colors.onPrimary }]}
            >
              {tr(en.common.apply)}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

/** Opens the language + theme sheet; for rows that act as their own trigger. */
export function useLanguageSheet(showTheme = true) {
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  return () =>
    openBottomSheet({
      title: tr(en.language.title),
      snapPoints: "auto",
      containerStyle: {
        header: { paddingHorizontal: 16 },
        body: { paddingHorizontal: 16 },
      },
      children: (
        <LanguageSheet showTheme={showTheme} onClose={closeBottomSheet} />
      ),
    });
}

/** Name of the current app language, e.g. "English". */
export function useLanguageName() {
  useTranslation();
  return LANGUAGES[activeLanguage()]?.name ?? "English";
}

/** "English · Light" for the current language and theme. */
export function useLanguageThemeSummary() {
  const { dark } = useTheme();
  useTranslation();
  const language = LANGUAGES[activeLanguage()]?.name ?? "English";
  return `${language} · ${tr(dark ? en.more.theme.dark : en.more.theme.light)}`;
}

export function LanguageSwitcher({
  style,
  showTheme = true,
}: {
  style?: StyleProp<ViewStyle>;
  /** Include the Light / Dark theme choice in the sheet. */
  showTheme?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const open = useLanguageSheet(showTheme);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(translateKey(en.language.open))}
      onPress={open}
      style={[
        styles.trigger,
        { borderColor: colors.outline, backgroundColor: colors.surface },
        style,
      ]}
    >
      <Globe size={scale(15)} color={colors.primary} />
      <Text style={[styles.triggerLabel, { color: colors.onSurface }]}>
        {LANGUAGES[activeLanguage()]?.code ?? "EN"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: 36,
    minWidth: 58,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  triggerLabel: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  sheet: { gap: 10, paddingBottom: 20 },
  list: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  code: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  codeText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  optionCopy: { flex: 1, gap: 1 },
  optionName: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  optionSub: { fontSize: scale(11) },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  eyebrow: {
    fontSize: scale(10),
    letterSpacing: 1,
    fontFamily: "PlusJakartaSansBold",
    marginTop: 2,
  },
  segment: { flexDirection: "row", borderRadius: 14, padding: 4 },
  segmentItem: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  segmentSelected: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  actions: { flexDirection: "row", gap: 10, marginTop: 4 },
  action: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cancel: { borderWidth: 1 },
  actionText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
});
