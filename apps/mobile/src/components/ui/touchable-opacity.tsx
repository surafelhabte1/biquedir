import { ReactNode } from "react";
import {
  TouchableOpacity as MainTouchableOpacity,
  TouchableOpacityProps,
} from "react-native";
import { useTranslation } from "react-i18next";
import { translateText } from "@/i18n/translationUtil";

export const Index = ({
  children,
  hitSlop,
  activeOpacity = 0.7,
  ...props
}: TouchableOpacityProps & {
  children?: ReactNode;
}) => {
  const { t } = useTranslation();
  const { accessibilityLabel, accessibilityHint, ...restProps } = props;

  return (
    // A gentler press fade than React Native's default 0.2.
    <MainTouchableOpacity
      activeOpacity={activeOpacity}
      hitSlop={
        hitSlop ?? {
          top: 10,
          bottom: 10,
          left: 10,
          right: 10,
        }
      }
      {...restProps}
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
      {children}
    </MainTouchableOpacity>
  );
};
