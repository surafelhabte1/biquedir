import { Text } from "@/src/components/ui/text";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export function EdirDefaultPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const { colors } = useTheme();

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        <Text
          disableTranslation
          style={[styles.description, { color: colors.onSurfaceVariant }]}
        >
          {description}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    padding: 16,
  },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  title: {
    fontSize: scale(18),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  description: {
    fontSize: scale(13),
    lineHeight: scale(20),
  },
});
