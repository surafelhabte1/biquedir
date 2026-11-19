import { router } from "expo-router";
import { Appbar, useTheme } from "react-native-paper";
import { ReactElement, ReactNode } from "react";
import { ViewStyle } from "react-native";
import { scale } from "react-native-size-matters";
import { ArrowLeft } from "lucide-react-native";

type HeaderProps = {
  title: string | ReactElement;
  headerShown?: boolean;
  onBackPress?: () => void;
  backIcon?: React.ComponentProps<typeof Appbar.Action>["icon"];
  headerRight?: ReactNode;
  showBackIcon?: boolean;
  color?: string;
  containerStyle?: ViewStyle;
  actions?: {
    icon: ReactElement;
    onPress: () => void;
    animated: boolean;
    disabled?: boolean;
    accessibilityLabel?: string;
  }[];
  animateBackIcon?: boolean;
};

export const Index = ({
  title,
  headerShown = true,
  onBackPress,
  showBackIcon = true,
  actions = [],
  headerRight,
  containerStyle,
  animateBackIcon = true,
}: HeaderProps) => {
  const { colors } = useTheme();
  if (!headerShown) return null;

  return (
    <Appbar.Header
      style={{
        backgroundColor: colors.primary,
        ...containerStyle,
      }}
      statusBarHeight={0}
    >
      {showBackIcon && (
        <Appbar.Action
          isLeading
          onPress={onBackPress ?? router.back}
          icon={() => <ArrowLeft size={24} color={colors.onPrimary} />}
          animated={animateBackIcon}
        />
      )}
      <Appbar.Content
        titleStyle={{
          fontSize: scale(14),
          fontFamily: "PlusJakartaSans",
          color: colors.onPrimary,
        }}
        title={title as string}
      />
      {actions.map(
        (
          item: {
            icon: ReactElement;
            onPress: () => void;
            animated: boolean;
            disabled?: boolean;
            accessibilityLabel?: string;
          },
          index,
        ) => {
          return (
            <Appbar.Action
              key={index}
              icon={() => item.icon}
              onPress={item.onPress}
              accessibilityLabel={item.accessibilityLabel}
              style={{
                borderRadius: 0,
              }}
              animated={item?.animated}
              disabled={item?.disabled}
            />
          );
        },
      )}
      {headerRight}
    </Appbar.Header>
  );
};
