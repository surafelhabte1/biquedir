import { RadioButton, useTheme } from "react-native-paper";
import { View } from "react-native";
import { scale } from "react-native-size-matters";
import { Text } from "../ui/text";

type RadioItem<T extends string> = {
  value: T;
  label: string;
};

type RadioGroupProps<T extends string> = {
  items: RadioItem<T>[];
  value: T;
  label?: string;
  onChangeText: (value: T) => void;
  error?: boolean;
  errorMessage?: string;
};

export const RadioGroup = <T extends string>({
  items,
  value,
  onChangeText,
  label,
}: RadioGroupProps<T>) => {
  const { colors } = useTheme();

  return (
    <View>
      {label && (
        <Text
          className="font-semibold uppercase"
          style={{
            color: colors.inverseSurface,
            fontSize: scale(12),
            fontFamily: "PlusJakartaSans",
          }}
        >
          {label}
        </Text>
      )}
      <RadioButton.Group
        value={value}
        onValueChange={(newValue) => onChangeText(newValue as T)}
      >
        <View>
          {items.map((item) => (
            <RadioButton.Item
              key={item.value}
              label={item.label}
              value={item.value}
              position="leading"
              color={colors.primary}
              style={{ paddingHorizontal: 0, paddingVertical: 4 }}
              labelStyle={{ fontSize: scale(14), textAlign: "left" }}
            />
          ))}
        </View>
      </RadioButton.Group>
    </View>
  );
};
