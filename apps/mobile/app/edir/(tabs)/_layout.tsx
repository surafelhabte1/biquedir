import { Tabs } from "expo-router";
import {
  Ellipsis,
  HandCoins,
  HeartHandshake,
  LayoutGridCircles,
  Wallet,
} from "lucide-react-native";
import { StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

export default function EdirTabsLayout() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: "none",
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.outline,
          borderTopWidth: StyleSheet.hairlineWidth,
          elevation: 8,
          shadowColor: colors.shadow,
          shadowOpacity: 0.06,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: -2 },
        },
        tabBarItemStyle: { paddingTop: 4 },
        tabBarLabelStyle: {
          fontFamily: "PlusJakartaSansSemiBold",
          fontSize: 11,
          letterSpacing: 0.1,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t(translateKey(en.tabs.overview)),
          tabBarIcon: ({ color, size }) => (
            <LayoutGridCircles color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="contribution"
        options={{
          title: t(translateKey(en.tabs.contribution, "tabs.contribution")),
          tabBarIcon: ({ color, size }) => (
            <HandCoins color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="events-support"
        options={{
          title: t(translateKey(en.tabs.events, "tabs.events")),
          tabBarAccessibilityLabel: t(
            translateKey(en.tabs.eventsAndSupport, "tabs.eventsAndSupport"),
          ),
          tabBarIcon: ({ color, size }) => (
            <HeartHandshake color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="income-expense"
        options={{
          title: t(translateKey(en.tabs.finance, "tabs.finance")),
          tabBarAccessibilityLabel: i18n.t(
            translateKey(en.edir.financialregister.incomeAndExpenses),
          ),
          tabBarIcon: ({ color, size }) => <Wallet color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: t(translateKey(en.tabs.more, "tabs.more")),
          tabBarIcon: ({ color, size }) => (
            <Ellipsis color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
