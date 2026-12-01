import { ReactNode } from "react";
import {
  TouchableOpacity as MainTouchableOpacity,
  TouchableOpacityProps,
} from "react-native";

export const Index = ({
  children,
  hitSlop,
  activeOpacity = 0.7,
  ...props
}: TouchableOpacityProps & {
  children?: ReactNode;
}) => {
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
      {...props}
    >
      {children}
    </MainTouchableOpacity>
  );
};
