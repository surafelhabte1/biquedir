import { View } from "react-native";
import { ActivityIndicator } from "react-native-paper";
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
  return (
    <View className={`flex items-center justify-center h-full ${className}`}>
      {showLoadingSpin && <ActivityIndicator size={spinnerSize} />}
      <Text className="mt-2 text-gray-600" variant="bodyLarge">
        {loadingText}
      </Text>
    </View>
  );
};
