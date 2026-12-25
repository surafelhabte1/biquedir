import { ReactNode } from "react";
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { TouchableRipple, type TouchableRippleProps } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { translateText } from "@/i18n/translationUtil";

// A soft neutral ripple instead of the theme's tinted one.
const RIPPLE_COLOR = "rgba(0, 0, 0, 0.06)";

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
  // The ripple is clipped to the child's corners, so it never spills past it.
  const flat = StyleSheet.flatten(style) ?? {};
  const clip = {
    overflow: "hidden",
    borderRadius: flat.borderRadius,
    borderTopLeftRadius: flat.borderTopLeftRadius,
    borderTopRightRadius: flat.borderTopRightRadius,
    borderBottomLeftRadius: flat.borderBottomLeftRadius,
    borderBottomRightRadius: flat.borderBottomRightRadius,
  } as ViewStyle;

  return (
    <TouchableRipple
      // The touch area matches the child; pass hitSlop to enlarge it.
      hitSlop={hitSlop}
      borderless={false}
      rippleColor={RIPPLE_COLOR}
      underlayColor={RIPPLE_COLOR}
      {...restProps}
      style={(state) => [
        clip,
        Platform.OS !== "android" && state.pressed
          ? { opacity: activeOpacity }
          : undefined,
      ]}
      accessibilityLabel={
        accessibilityLabel ? translateText(accessibilityLabel, t) : undefined
      }
      accessibilityHint={
        accessibilityHint ? translateText(accessibilityHint, t) : undefined
      }
    >
      <View style={style}>{children}</View>
    </TouchableRipple>
  );
};
