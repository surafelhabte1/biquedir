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

export default function EdirTabsLayout() {
  const { colors } = useTheme();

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
          title: "Overview",
          tabBarIcon: ({ color, size }) => (
            <LayoutGridCircles color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="contribution"
        options={{
          title: "Contribution",
          tabBarIcon: ({ color, size }) => (
            <HandCoins color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="events-support"
        options={{
          title: "Events",
          tabBarAccessibilityLabel: "Events and support",
          tabBarIcon: ({ color, size }) => (
            <HeartHandshake color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="income-expense"
        options={{
          title: "Finance",
          tabBarAccessibilityLabel: "Income and expense",
          tabBarIcon: ({ color, size }) => <Wallet color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarIcon: ({ color, size }) => (
            <Ellipsis color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
