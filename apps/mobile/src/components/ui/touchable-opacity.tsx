import { ReactNode } from "react";
import {
  Platform,
  StyleProp,
  View,
  ViewStyle,
} from "react-native";
import {
  TouchableRipple,
  type TouchableRippleProps,
} from "react-native-paper";
import { useTranslation } from "react-i18next";
import { translateText } from "@/i18n/translationUtil";

export const Index = ({
  children,
  hitSlop,
  activeOpacity = 0.7,
  style,
  ...props
}: TouchableRippleProps & {
  activeOpacity?: number;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) => {
  const { t } = useTranslation();
  const { accessibilityLabel, accessibilityHint, ...restProps } = props;

  return (
    <TouchableRipple
      hitSlop={
        hitSlop ?? {
          top: 10,
          bottom: 10,
          left: 10,
          right: 10,
        }
      }
      {...restProps}
      style={(state) => [
        Platform.OS !== "android" && state.pressed
          ? { opacity: activeOpacity }
          : undefined,
      ]}
      accessibilityLabel={
        accessibilityLabel
          ? translateText(accessibilityLabel, t)
          : undefined
      }
      accessibilityHint={
        accessibilityHint
          ? translateText(accessibilityHint, t)
          : undefined
      }
    >
      <View style={style}>{children}</View>
    </TouchableRipple>
  );
};
