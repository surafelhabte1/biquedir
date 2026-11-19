import { Checkbox } from "react-native-paper";
import { TextStyle, View } from "react-native";
import { Text } from "@/src/components/ui/text";

export function CheckboxField({
  label,
  value,
  onChangeText,
  labelStyle,
}: {
  label: string;
  value?: boolean;
  onChangeText?: (value: boolean) => void;
  labelStyle?: TextStyle;
}) {
  const checked = value === true;
  const toggle = () => onChangeText?.(!checked);

  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Checkbox status={checked ? "checked" : "unchecked"} onPress={toggle} />
      <Text
        disableTranslation
        onPress={toggle}
        style={{ flex: 1, ...labelStyle }}
      >
        {label}
      </Text>
    </View>
  );
}
