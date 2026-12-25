import { Tabs, router, usePathname } from "expo-router";
import {
  Ellipsis,
  HandCoins,
  HeartHandshake,
  LayoutGridCircles,
  UsersRound,
  Wallet,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { useTenantStore } from "@/src/store/tenant.store";
import {
  RaisedTabButton,
  RaisedTabPlaceholder,
} from "@/src/components/equb/raised-tab-icon";

export default function EdirTabsLayout() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const isMember = useTenantStore(
    (state) => state.tenant?.audience === "MEMBER",
  );

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          animation: "fade",
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.onSurfaceVariant,
          tabBarStyle: {
            height: 80 + insets.bottom,
            paddingBottom: insets.bottom,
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
          name="contribution"
          options={{
            title: t(translateKey(en.tabs.contribution, "tabs.contribution")),
            tabBarIcon: () => <RaisedTabPlaceholder />,
          }}
        />
        <Tabs.Screen
          name="income-expense"
          options={{
            href: isMember ? null : undefined,
            title: t(translateKey(en.tabs.finance, "tabs.finance")),
            tabBarAccessibilityLabel: i18n.t(
              translateKey(en.edir.financialregister.incomeAndExpenses),
            ),
            tabBarIcon: ({ color, size }) => (
              <Wallet color={color} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="family"
          options={{
            href: isMember ? undefined : null,
            title: t(translateKey(en.edir.memberFamily.title)),
            tabBarIcon: ({ color, size }) => (
              <UsersRound color={color} size={size} />
            ),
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
      <RaisedTabButton
        icon={HandCoins}
        label={t(translateKey(en.tabs.contribution, "tabs.contribution"))}
        focused={pathname.endsWith("/contribution")}
        centerPercent={50}
        onPress={() => router.navigate("/edir/(tabs)/contribution")}
      />
    </View>
  );
}
