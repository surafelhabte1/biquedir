import { Text } from "@/src/components/ui/text";
import { View } from "react-native";
import { useTheme } from "react-native-paper";

export function More() {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <Text
        disableTranslation
        style={{
          color: colors.onSurface,
          fontSize: 18,
          fontFamily: "PlusJakartaSansSemiBold",
        }}
      >
        More
      </Text>
    </View>
  );
}
