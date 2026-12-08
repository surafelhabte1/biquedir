import { View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { Text } from "../ui/text";

export const Index = ({
  showLoadingSpin,
  loadingText,
  className,
  spinnerSize = "small",
}: {
  showLoadingSpin?: boolean;
  loadingText?: string;
  className?: string;
  spinnerSize?: "small" | "large";
}) => {
  const { colors } = useTheme();

  return (
    <View className={`flex items-center justify-center h-full ${className}`}>
      {showLoadingSpin && (
        <ActivityIndicator size={spinnerSize} color={colors.primary} />
      )}
      <Text
        className="mt-2"
        style={{ color: colors.onSurfaceVariant }}
        variant="bodyLarge"
      >
        {loadingText}
      </Text>
    </View>
  );
};
