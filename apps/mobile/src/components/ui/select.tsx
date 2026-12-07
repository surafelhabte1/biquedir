import { View, ViewStyle } from "react-native";
import { Index as Menu, MenuItemtype, MenuSearchConfig } from "../common/menu";
import { ErrorMessage, textInputMode } from "./text-inputs";
import { ChevronDown } from "lucide-react-native";
import {
  List,
  TextInput as PaperTextInput,
  useTheme,
} from "react-native-paper";
import { scale } from "react-native-size-matters";
import { StyleSheet } from "react-native";
import { ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { translateText } from "@/i18n/translationUtil";

type SelectProps = {
  label?: string;
  value?: string | ReactElement;
  placeholder?: string;
  data: MenuItemtype[];
  headerTitle?: string;
  errorMessage?: string;
  disabled?: boolean;
  showLabel?: boolean;
  mode?: textInputMode;
  menuSearch?: MenuSearchConfig;
  menuShowCloseIcon?: boolean;
  loading?: {
    value?: boolean;
    placeholder?: string;
  };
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
  mode = textInputMode.OUTLINE,
  menuSearch,
  menuShowCloseIcon = true,
  loading = {
    value: false,
    placeholder: undefined,
  },
  style,
  containerStyle,
  icon,
}: SelectProps) => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const translate = (text?: string) =>
    text ? translateText(text, t) : text;
  const isElementValue =
    typeof value !== "undefined" && typeof value !== "string";

  return (
    <View className="mb-3" style={StyleSheet.flatten(containerStyle)}>
      <View
        className="w-full"
        style={{
          ...(StyleSheet.flatten(style) || {}),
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
              {isElementValue ? (
                <List.Item
                  title={typeof value === "string" ? translate(value) : value}
                  right={() =>
                    icon?.elt ?? (
                      <ChevronDown
                        size={scale(icon?.size ?? 20)}
                        color={icon?.color ?? colors.onSurfaceVariant}
                        strokeWidth={1}
                      />
                    )
                  }
                />
              ) : (
                <PaperTextInput
                  mode={mode}
                  label={showLabel ? translate(label) : undefined}
                  placeholder={
                    translate(loading?.value ? loading.placeholder : placeholder)
                  }
                  value={loading?.value ? "" : (translate(value) ?? "")}
                  editable={false}
                  disabled={disabled}
                  error={Boolean(errorMessage)}
                  dense
                  underlineColor={colors.outline}
                  outlineColor={colors.outline}
                  activeOutlineColor={colors.primary}
                  theme={{
                    colors: { onSurfaceVariant: colors.onSurfaceVariant },
                  }}
                  style={{
                    fontSize: scale(13),
                    width: "100%",
                    backgroundColor: "transparent",
                    marginTop: 10,
                    paddingHorizontal: 0,
                  }}
                  contentStyle={{
                    height: 45,
                    paddingVertical: 0,
                    fontSize: scale(13),
                    fontFamily: "PlusJakartaSans",
                  }}
                  outlineStyle={
                    mode === textInputMode.OUTLINE
                      ? {
                          borderRadius: 12,
                          borderWidth: errorMessage ? 1.5 : 1,
                          height: 50,
                        }
                      : undefined
                  }
                  textColor={colors.onSurface}
                  right={
                    <PaperTextInput.Icon
                      icon={() =>
                        icon?.elt ?? (
                          <ChevronDown
                            size={scale(icon?.size ?? 18)}
                            color={icon?.color ?? colors.onSurfaceVariant}
                            strokeWidth={1.75}
                          />
                        )
                      }
                    />
                  }
                />
              )}
            </View>
          }
        />
      </View>
      {errorMessage ? (
        <View>
          <ErrorMessage message={errorMessage} show={true} />
        </View>
      ) : null}
    </View>
  );
};
