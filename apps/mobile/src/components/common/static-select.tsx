import { Select } from "@/src/components/ui/select";
import { Text } from "@/src/components/ui/text";
import { MenuItemtype, MenuSearchConfig } from "@/src/components/common/menu";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export type StaticSelectOption = { value: string; label: string };

type StaticSelectProps = {
  options: StaticSelectOption[];
  label: string;
  placeholder: string;
  headerTitle?: string;
  value?: string;
  onChangeText?: (value: string) => void;
  errorMessage?: string;
  menuSearch?: MenuSearchConfig;
  disabled?: boolean;
  hint?: string;
};

// Controlled single-select over a fixed list of options (e.g. an enum),
// wired into FormWrapper's Controller value/onChangeText contract - see
// EntitySelect for the same wiring against an API-fetched option list.
export const StaticSelect = ({
  options,
  label,
  placeholder,
  headerTitle,
  value,
  onChangeText,
  errorMessage,
  menuSearch,
  disabled,
  hint,
}: StaticSelectProps) => {
  const { colors } = useTheme();
  const selected = options.find((option) => option.value === value);

  const menuItems: MenuItemtype[] = options.map((option) => ({
    title: option.label,
    value: option.value,
    onPress: () => onChangeText?.(option.value),
  }));

  return (
    <View>
      <Select
        label={label}
        value={selected?.label}
        placeholder={placeholder}
        data={menuItems}
        headerTitle={headerTitle ?? label}
        errorMessage={errorMessage}
        menuSearch={menuSearch}
        disabled={disabled}
      />
      {hint ? (
        <Text
          style={{
            color: colors.onSurfaceVariant,
            fontSize: scale(11),
            marginTop: -8,
          }}
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
};
