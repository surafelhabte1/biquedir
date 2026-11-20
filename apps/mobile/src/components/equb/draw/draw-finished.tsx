import { Text } from "@/src/components/ui/text";
import { Check } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export function DrawFinished() {
  const { colors } = useTheme();
  return (
    <View style={styles.box}>
      <View style={[styles.badge, { backgroundColor: colors.primaryContainer }]}>
        <Check size={22} color={colors.primary} />
      </View>
      <Text disableTranslation style={[styles.title, { color: colors.onSurface }]}>
        Draw finished
      </Text>
      <Text disableTranslation style={[styles.body, { color: colors.onSurfaceVariant }]}>
        All positions have been drawn.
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
  },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  body: { fontSize: scale(12) },
});
