import { useTranslation } from "react-i18next";
import { translateText } from "@/i18n/translationUtil";
import { StyleProp, StyleSheet, TextStyle, ViewStyle } from "react-native";
import { Button as MainButton, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export enum buttonMode {
  CONTAINED = "contained",
  OUTLINE = "outlined",
  ELEVATED = "elevated",
  TEXT = "text",
  CONTAINED_TONAL = "contained-tonal",
}

const Button = ({
  title,
  onPress,
  style,
  contentStyle,
  textColor,
  loading,
  disabled,
  labelStyle,
  className,
  mode = buttonMode.CONTAINED,
  icon,
  iconPosition = "trailing",
  tranparent = false,
}: {
  title: string | React.ReactNode;
  onPress: () => void;
  style?: ViewStyle;
  contentStyle?: StyleProp<ViewStyle>;
  textColor?: string;
  loading?: boolean;
  disabled?: boolean;
  labelStyle?: TextStyle;
  className?: string;
  mode?: buttonMode;
  icon?: any;
  tranparent?: boolean;
  iconPosition?: "leading" | "trailing";
}) => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <MainButton
      mode={mode}
      style={{
        marginBottom: 30,
        borderRadius: 12,
        ...(mode === buttonMode.OUTLINE
          ? {
              borderColor: disabled ? colors.outline : colors.primary,
              borderWidth: 1.2,
            }
          : {}),
        ...style,
      }}
      className={`${tranparent ? "!bg-transparent" : `!bg-[${colors.primary}]`} w-full ${className}`}
      contentStyle={{
        height: 50,
        flexDirection: iconPosition === "trailing" ? "row-reverse" : "row",
        ...(StyleSheet.flatten(contentStyle) || {}),
      }}
      textColor={textColor ?? colors.onPrimary}
      onPress={onPress}
      loading={loading}
      disabled={disabled}
      labelStyle={{
        fontSize: scale(15),
        fontFamily: "PlusJakartaSansSemiBold",
        letterSpacing: 0.2,
        ...labelStyle,
      }}
      icon={icon}
    >
      {typeof title === "string" ? translateText(title, t) : title}
    </MainButton>
  );
};

export default Button;
