import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n, {
  changeAppLanguage,
  supportedLanguages,
  type AppLanguage,
} from "@/i18n";
import Toast from "@/src/utils/toast";
import { Globe } from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useTranslation } from "react-i18next";
import { Text } from "@/src/components/ui/text";

const languageNames: Record<AppLanguage, string> = {
  en: "English",
  am: "አማርኛ",
};

export function LanguageSwitcher({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const activeLanguage = (i18n.resolvedLanguage ?? i18n.language).split(
    "-",
  )[0] as AppLanguage;

  const selectLanguage = async (language: AppLanguage) => {
    if (language === activeLanguage) {
      setVisible(false);
      return;
    }

    setSaving(true);
    try {
      await changeAppLanguage(language);
      setVisible(false);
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
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(translateKey(en.language.open))}
        onPress={() => setVisible(true)}
        style={[
          styles.trigger,
          {
            borderColor: colors.outline,
            backgroundColor: colors.surface,
          },
          style,
        ]}
      >
        <Globe size={scale(15)} color={colors.primary} />
        <Text style={[styles.triggerLabel, { color: colors.onSurface }]}>
          {activeLanguage === "am" ? "አማ" : "EN"}
        </Text>
      </Pressable>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(translateKey(en.language.close))}
            onPress={() => setVisible(false)}
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: colors.backdrop },
            ]}
          />
          <View
            accessibilityViewIsModal
            style={[
              styles.dialog,
              { backgroundColor: colors.surface, borderColor: colors.outline },
            ]}
          >
            <Text style={[styles.title, { color: colors.onSurface }]}>
              {translateKey(en.language.title)}
            </Text>
            {supportedLanguages.map((language) => {
              const selected = language === activeLanguage;
              return (
                <Pressable
                  key={language}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={saving}
                  onPress={() => void selectLanguage(language)}
                  style={[
                    styles.option,
                    {
                      backgroundColor: selected
                        ? colors.secondaryContainer
                        : colors.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.optionLabel,
                      {
                        color: selected
                          ? colors.onSecondaryContainer
                          : colors.onSurface,
                      },
                    ]}
                  >
                    {languageNames[language]}
                  </Text>
                  {saving && language !== activeLanguage ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : selected ? (
                    <Text style={{ color: colors.primary }}>✓</Text>
                  ) : null}
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => setVisible(false)}
              style={styles.cancel}
            >
              <Text style={[styles.cancelLabel, { color: colors.primary }]}>
                {translateKey(en.language.cancel, "language.cancel")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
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
  triggerLabel: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  modalRoot: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  dialog: {
    width: "100%",
    maxWidth: 360,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 18,
    gap: 8,
  },
  title: {
    fontSize: scale(17),
    fontFamily: "PlusJakartaSansSemiBold",
    marginBottom: 8,
  },
  option: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionLabel: {
    fontSize: scale(14),
  },
  cancel: {
    alignSelf: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 4,
  },
  cancelLabel: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
