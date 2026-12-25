import { router } from "expo-router";
import { Appbar, useTheme } from "react-native-paper";
import { ReactElement, ReactNode } from "react";
import { Pressable, StyleSheet, View, ViewStyle } from "react-native";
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
  /**
   * Workspace style: organization initials tile, name and role pill with
   * round action buttons, blending into a primary hero band below it.
   */
  workspace?: { name: string; role?: string };
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toLocaleUpperCase())
    .join("") || "B";

const roleText = (role: string) =>
  role
    .toLocaleLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1))
    .join(" ");

export const Index = ({
  title,
  headerShown = true,
  onBackPress,
  backIcon,
  showBackIcon = true,
  actions = [],
  headerRight,
  containerStyle,
  animateBackIcon = true,
  workspace,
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

  const workspaceBar = workspace ? (
    <View
      style={[
        headerStyles.workspaceBar,
        { backgroundColor: colors.primary },
        containerStyle,
      ]}
    >
      <View style={headerStyles.workspaceTile}>
        <Text
          disableTranslation
          style={[headerStyles.workspaceInitials, { color: colors.primary }]}
        >
          {initialsOf(workspace.name)}
        </Text>
      </View>
      <View style={headerStyles.workspaceText}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[headerStyles.workspaceName, { color: colors.onPrimary }]}
        >
          {workspace.name}
        </Text>
        {workspace.role ? (
          <View style={headerStyles.workspaceRole}>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[
                headerStyles.workspaceRoleText,
                { color: colors.onPrimary },
              ]}
            >
              {roleText(workspace.role)}
            </Text>
          </View>
        ) : null}
      </View>
      {actions.map((item, index) => (
        <Pressable
          key={index}
          accessibilityRole="button"
          accessibilityLabel={
            item.accessibilityLabel
              ? t(translateKey(item.accessibilityLabel))
              : undefined
          }
          onPress={item.onPress}
          disabled={item.disabled}
          hitSlop={4}
          style={({ pressed }) => [
            headerStyles.workspaceAction,
            (pressed || item.disabled) && { opacity: 0.6 },
          ]}
        >
          {item.icon}
        </Pressable>
      ))}
      {headerRight}
    </View>
  ) : null;

  return (
    <>
      {workspaceBar ?? (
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
                icon={
                  backIcon ??
                  (() => <ArrowLeft size={22} color={colors.onPrimary} />)
                }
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
        </>
      )}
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

const headerStyles = StyleSheet.create({
  workspaceBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  workspaceTile: {
    width: scale(34),
    height: scale(34),
    borderRadius: scale(17),
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  workspaceInitials: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  workspaceText: {
    flex: 1,
    gap: 4,
  },
  workspaceName: {
    fontSize: scale(16),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: -0.2,
  },
  workspaceRole: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  workspaceRoleText: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  workspaceAction: {
    width: scale(40),
    height: scale(40),
    borderRadius: scale(20),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
  },
});
