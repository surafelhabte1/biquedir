import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { Check } from "lucide-react-native";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { toneColors } from "@/src/components/ui/design-kit";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export function DrawFinished({
  style,
  title = translateKey(en.equb.draw.drawFinished),
  body = translateKey(en.equb.draw.allPositionsHaveBeenDrawn),
}: {
  style?: StyleProp<ViewStyle>;
  title?: string;
  body?: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const success = toneColors(theme, "success");
  return (
    <View
      style={[
        styles.box,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
        style,
      ]}
    >
      <View style={[styles.badge, { backgroundColor: success.bg }]}>
        <Check size={26} color={success.fg} />
      </View>
      <Text
        disableTranslation
        style={[styles.title, { color: colors.onSurface }]}
      >
        {i18n.t(title)}
      </Text>
      <Text
        disableTranslation
        style={[styles.body, { color: colors.onSurfaceVariant }]}
      >
        {i18n.t(body)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 28,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 18,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    marginBottom: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  body: { fontSize: scale(12) },
});
