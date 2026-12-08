import { router } from "expo-router";
import { Appbar, useTheme } from "react-native-paper";
import { ReactElement, ReactNode } from "react";
import { View, ViewStyle } from "react-native";
import { scale } from "react-native-size-matters";
import { ArrowLeft } from "lucide-react-native";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { useTenantStore } from "@/src/store/tenant.store";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { useTranslation } from "react-i18next";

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
  const { t } = useTranslation();
  const resolvedTitle =
    typeof title === "string" ? t(translateKey(title)) : title;
  const historicalCycle = useTenantStore((state) => state.historicalCycle);
  const clearHistoricalCycle = useTenantStore(
    (state) => state.clearHistoricalCycle,
  );
  if (!headerShown) return null;

  return (
    <>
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
            icon={() => <ArrowLeft size={22} color={colors.onPrimary} />}
            accessibilityLabel={t(translateKey(en.common.goBack))}
            rippleColor="rgba(255, 255, 255, 0.2)"
            animated={animateBackIcon}
          />
        )}
        <Appbar.Content
          titleStyle={{
            fontSize: scale(15),
            fontFamily: "PlusJakartaSansSemiBold",
            letterSpacing: 0.2,
            color: colors.onPrimary,
          }}
          style={{ marginLeft: showBackIcon ? 0 : 8 }}
          title={resolvedTitle as string}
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
                accessibilityLabel={
                  item.accessibilityLabel
                    ? t(translateKey(item.accessibilityLabel))
                    : undefined
                }
                style={{ borderRadius: 999 }}
                rippleColor="rgba(255, 255, 255, 0.2)"
                animated={item?.animated}
                disabled={item?.disabled}
              />
            );
          },
        )}
        {headerRight}
      </Appbar.Header>
      {historicalCycle ? (
        <View
          style={{
            backgroundColor: colors.secondaryContainer,
            paddingHorizontal: 16,
            paddingVertical: 8,
            gap: 4,
          }}
        >
          <Text
            style={{
              color: colors.onSecondaryContainer,
              fontSize: scale(11),
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            {translateKey(en.common.viewingHistoricalData)}{" "}
            {historicalCycle.cycleName}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => {
              clearHistoricalCycle();
              router.replace("/home");
            }}
            style={{ alignSelf: "flex-start" }}
          >
            <Text
              style={{
                color: colors.primary,
                fontSize: scale(10),
                fontFamily: "PlusJakartaSansSemiBold",
                textDecorationLine: "underline",
              }}
            >
              {translateKey(en.common.switchBackToCurrentCycle)}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </>
  );
};
