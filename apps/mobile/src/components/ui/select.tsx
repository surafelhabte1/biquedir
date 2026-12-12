import { ScrollView, View, ViewStyle } from "react-native";
import { Index as Menu, MenuItemtype, MenuSearchConfig } from "../common/menu";
import { ErrorMessage, textInputMode } from "./text-inputs";
import { ChevronDown } from "lucide-react-native";
import {
  List,
  Text as PaperText,
  TextInput as PaperTextInput,
  useTheme,
} from "react-native-paper";
import { scale } from "react-native-size-matters";
import { StyleSheet } from "react-native";
import { ReactElement, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { translateText } from "@/i18n/translationUtil";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";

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
  inlineSearch?: boolean;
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
  inlineSearch = false,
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
  const [inlineQuery, setInlineQuery] = useState("");
  const inlineItems = useMemo(() => {
    const query = inlineQuery.trim().toLowerCase();
    if (!query) return data;
    if (menuSearch?.filterFn) {
      return data.filter((item) => menuSearch.filterFn?.(item, query));
    }

    const filterKey = menuSearch?.filterKey;
    const getValue =
      typeof filterKey === "function"
        ? filterKey
        : (item: MenuItemtype) => {
            const key = typeof filterKey === "string" ? filterKey : "title";
            return String(
              Object.entries(item).find(([itemKey]) => itemKey === key)?.[1] ??
                "",
            );
          };
    return data.filter((item) => getValue(item).toLowerCase().includes(query));
  }, [data, inlineQuery, menuSearch]);

  if (inlineSearch) {
    return (
      <View className="mb-3" style={StyleSheet.flatten(containerStyle)}>
        <View
          className="w-full"
          style={{
            ...(StyleSheet.flatten(style) || {}),
          }}
        >
          <View pointerEvents="none">
            <PaperTextInput
              mode={mode}
              label={showLabel ? translate(label) : undefined}
              placeholder={
                translate(loading?.value ? loading.placeholder : placeholder)
              }
              value={
                loading?.value
                  ? ""
                  : typeof value === "string"
                    ? translate(value)
                    : ""
              }
              editable={false}
              disabled={disabled}
              error={Boolean(errorMessage)}
              dense
              outlineColor={colors.outline}
              activeOutlineColor={colors.primary}
              style={{ marginTop: 10 }}
              right={
                <PaperTextInput.Icon
                  icon={() => (
                    <ChevronDown
                      size={scale(icon?.size ?? 18)}
                      color={icon?.color ?? colors.onSurfaceVariant}
                      strokeWidth={1.75}
                    />
                  )}
                />
              }
            />
          </View>
          <PaperTextInput
            mode={mode}
            placeholder={translate(menuSearch?.placeholder ?? "Search")}
            value={inlineQuery}
            onChangeText={setInlineQuery}
            dense
            disabled={disabled}
            outlineColor={colors.outline}
            activeOutlineColor={colors.primary}
            style={{ marginTop: 8 }}
          />
          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 150 }}
          >
            {inlineItems.length ? (
              inlineItems.map((item) => {
                const isSelected =
                  typeof value === "string" &&
                  translate(value) === translate(item.title);
                return (
                  <TouchableOpacity
                    key={String(item.value ?? item.title)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    disabled={disabled}
                    onPress={() => item.onPress(item)}
                  >
                    <List.Item
                      title={translate(item.title)}
                      style={
                        isSelected
                          ? { backgroundColor: colors.secondaryContainer }
                          : undefined
                      }
                    />
                  </TouchableOpacity>
                );
              })
            ) : (
              <PaperText style={{ padding: 12, color: colors.onSurfaceVariant }}>
                {translate(menuSearch?.emptyText ?? "No results found")}
              </PaperText>
            )}
          </ScrollView>
        </View>
        {errorMessage ? (
          <View>
            <ErrorMessage message={errorMessage} show={true} />
          </View>
        ) : null}
      </View>
    );
  }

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
