import { View, ViewStyle } from "react-native";
import { Index as Menu, MenuItemtype, MenuSearchConfig } from "../common/menu";
import { Text } from "./text";
import { ErrorMessage } from "./text-inputs";
import { ChevronDown } from "lucide-react-native";
import { List, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { StyleSheet } from "react-native";
import { ReactElement } from "react";

type SelectProps = {
  label?: string;
  value?: string | ReactElement;
  placeholder?: string;
  data: MenuItemtype[];
  headerTitle?: string;
  errorMessage?: string;
  disabled?: boolean;
  showLabel?: boolean;
  menuSearch?: MenuSearchConfig;
  menuShowCloseIcon?: boolean;
  loading?: {
    value?: boolean;
    placeholder?: string;
  };
  labelStyle?: string;
  style?: ViewStyle;
  containerStyle?: ViewStyle;
  icon?: {
    color?: string;
    size?: number;
    elt?: ReactElement;
  };
};

export const Select = ({
  label,
  value,
  placeholder,
  data,
  headerTitle,
  errorMessage,
  disabled,
  showLabel = true,
  menuSearch,
  menuShowCloseIcon = true,
  loading = {
    value: false,
    placeholder: undefined,
  },
  labelStyle,
  style,
  containerStyle,
  icon,
}: SelectProps) => {
  const { colors } = useTheme();
  return (
    <View className="mb-3">
      {showLabel && (
        <Text
          className={`font-semibold capitalize ${labelStyle}`}
          style={{
            color: colors.inverseSurface,
            fontSize: scale(12),
            fontFamily: "PlusJakartaSans",
          }}
        >
          {label}
        </Text>
      )}
      <View
        className="flex-row items-center justify-center"
        style={{
          width: "100%" as unknown as number,
          borderBottomColor: useTheme().colors.outline,
          ...(StyleSheet.flatten(style) || {}),
        }}
      >
        <View
          className="flex-1"
          style={{
            borderColor: colors.inverseSurface,
            borderBottomWidth: 0.5,
            ...(StyleSheet.flatten(containerStyle) || {}),
          }}
        >
          <Menu
            items={data}
            headerTitle={headerTitle ?? ""}
            disabled={disabled}
            search={menuSearch}
            showCloseIcon={menuShowCloseIcon}
            style={{ width: "100%" }}
            icon={
              <View pointerEvents="none">
                <List.Item
                  title={
                    loading?.value ? loading?.placeholder : value || placeholder
                  }
                  right={() => (
                    <View className="justify-center">
                      {icon?.elt ?? (
                        <ChevronDown
                          size={icon?.size ?? 20}
                          color={icon?.color ?? colors.inverseSurface}
                          strokeWidth={1}
                        />
                      )}
                    </View>
                  )}
                  style={{
                    paddingVertical: 8,
                    paddingHorizontal: 4,
                  }}
                  contentStyle={{
                    paddingLeft: 0,
                  }}
                />
              </View>
            }
          />
        </View>
      </View>
      {errorMessage ? (
        <View className="mt-3">
          <ErrorMessage message={errorMessage} show={true} />
        </View>
      ) : null}
    </View>
  );
};
