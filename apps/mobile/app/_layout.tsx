import "@/i18n";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PaperProvider } from "react-native-paper";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Index as BottomSheet } from "@/src/components/common/bottom-sheet";
import { queryClient } from "@/src/store/query/query-client";
require("@/global.css");
import { en, registerTranslation } from "react-native-paper-dates";
import Modal from "@/src/components/common/modal";
import { useColorScheme } from "react-native";
import { darkTheme } from "@/src/themes/dark-theme";
import { lightTheme } from "@/src/themes/light-theme";
import { useFonts } from "expo-font";

import relativeTime from "dayjs/plugin/relativeTime";
import dayjs from "dayjs";
import FlashMessage, { type MessageType } from "react-native-flash-message";
import Toast from "react-native-toast-message";
import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react-native";
import { scale } from "react-native-size-matters";
import { useUtilStore } from "@/src/store/util.store";

registerTranslation("en", en);

dayjs.extend(relativeTime);

// MD3's default Appbar.Header height (src/components/common/header.tsx uses
// statusBarHeight={0}, so the header itself adds no extra top padding for
// the status bar - that's already handled by the SafeAreaView around the
// Stack, hence insets.top below).
const APPBAR_HEIGHT = 64;

// Swaps FlashMessage's built-in base64 icons for this app's own
// lucide-react-native set - wired up via <FlashMessage icon="auto" .../>
// below, which resolves to the message's `type` ("success"/"danger"/"info"),
// same values src/utils/toast.ts already passes through.
const renderFlashIcon = (type: MessageType) => {
  switch (type) {
    case "success":
      return (
        <CircleCheck
          size={20}
          style={{
            marginRight: scale(5),
          }}
          color="#fff"
        />
      );
    case "danger":
      return (
        <CircleX
          size={20}
          style={{
            marginRight: scale(5),
          }}
          color="#fff"
        />
      );
    case "warning":
      return (
        <TriangleAlert
          size={20}
          style={{
            marginRight: scale(5),
          }}
          color="#fff"
        />
      );
    case "info":
      return (
        <Info
          size={20}
          style={{
            marginRight: scale(5),
          }}
          color="#fff"
        />
      );
    default:
      return null;
  }
};

// useSafeAreaInsets() needs an ancestor <SafeAreaProvider>, which RootLayout
// itself renders below - so this reads insets from inside that provider,
// not from RootLayout directly, to position FlashMessage just under the
// per-screen Appbar (src/components/common/header.tsx).
const PositionedFlashMessage = () => {
  const insets = useSafeAreaInsets();
  return (
    <FlashMessage
      position={{ top: insets.bottom + APPBAR_HEIGHT }}
      floating
      duration={2000}
      icon="auto"
      renderFlashMessageIcon={renderFlashIcon}
    />
  );
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const savedTheme = useUtilStore.getState().data.theme;

  const [fontsLoaded] = useFonts({
    PlusJakartaSans: require("../assets/fonts/PlusJakartaSans-Regular.ttf"),
    PlusJakartaSansMedium: require("../assets/fonts/PlusJakartaSans-Medium.ttf"),
    PlusJakartaSansSemiBold: require("../assets/fonts/PlusJakartaSans-SemiBold.ttf"),
    PlusJakartaSansBold: require("../assets/fonts/PlusJakartaSans-SemiBold.ttf"),

    GeistMono: require("../assets/fonts/GeistMono-Regular.ttf"),
    GeistMonoMedium: require("../assets/fonts/GeistMono-Medium.ttf"),
    GeistMonoBold: require("../assets/fonts/GeistMono-Bold.ttf"),
  });

  if (!fontsLoaded) {
    return null;
  }

  const theme =
    savedTheme === "Light"
      ? lightTheme
      : savedTheme === "Dark"
        ? darkTheme
        : colorScheme === "dark"
          ? darkTheme
          : lightTheme;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PaperProvider theme={theme}>
          <QueryClientProvider client={queryClient}>
            <SafeAreaView
              className="flex-1 flex-col justify-between"
              // edges={["top", "left", "right", "bottom"]}
            >
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="index" />
                <Stack.Screen name="contexts" />
                <Stack.Screen name="platform" />
                <Stack.Screen name="(auth)" />
              </Stack>
            </SafeAreaView>
            <Modal />
            <BottomSheet />
            <Toast position="bottom" />
            <PositionedFlashMessage />
          </QueryClientProvider>
        </PaperProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
