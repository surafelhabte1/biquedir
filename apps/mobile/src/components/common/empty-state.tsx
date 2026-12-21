import { View } from "react-native";
import { Text } from "../ui/text";
import { ReactElement } from "react";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import { Package } from "lucide-react-native";

export const EmptyState = ({
  message,
  icon,
}: {
  message: string | ReactElement;
  icon?: ReactElement;
}) => {
  const { colors } = useTheme();
  return (
    <View className="flex-col justify-center items-center gap-2">
      <Package
        size={scale(30)}
        stroke={colors.onSurfaceVariant}
        strokeWidth={1}
        opacity={0.6}
      />
      <Text
        className="text-center"
        style={{
          fontFamily: "PlusJakartaSans",
          fontSize: scale(14),
          color: colors.onSurfaceVariant,
        }}
      >
        {message}
      </Text>
    </View>
  );
};
