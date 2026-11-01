import { Plus } from "lucide-react-native";
import { FAB as MainFAB, useTheme } from "react-native-paper";

export const FAB = ({ onPress }: { onPress: () => void }) => {
  const { colors } = useTheme();

  return (
    <MainFAB
      icon={() => <Plus color={colors.onPrimary} />}
      onPress={() => onPress()}
      style={{
        position: "absolute",
        right: 16,
        bottom: 16,
        backgroundColor: colors.primary,
        borderRadius: 50,
      }}
    />
  );
};
