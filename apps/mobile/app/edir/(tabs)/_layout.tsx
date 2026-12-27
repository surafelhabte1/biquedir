import { Tabs, router, usePathname } from "expo-router";
import {
  Ellipsis,
  HandCoins,
  HeartHandshake,
  LayoutGridCircles,
  UsersRound,
  Wallet,
} from "lucide-react-native";
import { View } from "react-native";
import { BottomNavigation, useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { useTenantStore } from "@/src/store/tenant.store";
import {
  NotchedTabBarBackground,
  RaisedTabButton,
  RaisedTabPlaceholder,
} from "@/src/components/equb/raised-tab-icon";

export default function EdirTabsLayout() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const pathname = usePathname();
  const isMember = useTenantStore(
    (state) => state.tenant?.audience === "MEMBER",
  );

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{ headerShown: false, animation: "fade" }}
        // Paper's bar, styled like the Equb bottom bar, over the notched background.
        tabBar={({
          state,
          descriptors,
          emitter,
          navigateToTab,
          insets: barInsets,
        }) => {
          const hidden = isMember ? "income-expense" : "family";
          const routes = state.routes.filter((route) => route.name !== hidden);
          const focusedKey = state.routes[state.index]?.key;
          const index = Math.max(
            0,
            routes.findIndex((route) => route.key === focusedKey),
          );
          const contributionFocused = routes[index]?.name === "contribution";
          return (
            <View>
              <NotchedTabBarBackground />
              <BottomNavigation.Bar
                navigationState={{ index, routes }}
                safeAreaInsets={barInsets}
                onTabPress={({ route, preventDefault }) => {
                  const event = emitter.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (event.defaultPrevented) {
                    preventDefault();
                    return;
                  }
                  if (route.key !== focusedKey) navigateToTab(route.key);
                }}
                renderIcon={({ route, focused }) =>
                  descriptors[route.key]?.options.tabBarIcon?.({
                    focused,
                    color: colors.primary,
                    size: 24,
                  }) ?? null
                }
                getLabelText={({ route }) => {
                  const title = descriptors[route.key]?.options.title;
                  return typeof title === "string" ? title : route.name;
                }}
                getAccessibilityLabel={({ route }) =>
                  descriptors[route.key]?.options.tabBarAccessibilityLabel
                }
                activeColor={colors.primary}
                inactiveColor={colors.onSurfaceVariant}
                style={{ backgroundColor: "transparent" }}
                activeIndicatorStyle={{
                  // The raised button shows its own selection; no pill behind it.
                  backgroundColor: contributionFocused
                    ? "transparent"
                    : colors.primaryContainer,
                }}
                labeled
                shifting={false}
              />
            </View>
          );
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
