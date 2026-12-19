import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PaperProvider } from "react-native-paper";
import { Image, Pressable, StyleSheet, View } from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useCallback, useEffect, useRef, useState } from "react";
import { initializeLanguage } from "@/i18n";
import * as SplashScreen from "expo-splash-screen";
import { Index as BottomSheet } from "@/src/components/common/bottom-sheet";
import { PushNotificationManager } from "@/src/components/common/push-notification-manager";
import { NotificationWatcher } from "@/src/hooks/use-notification-watcher";
import { queryClient } from "@/src/store/query/query-client";
require("@/global.css");
import {
  registerTranslation,
  type TranslationsType,
} from "react-native-paper-dates";
import enMessages from "@/i18n/locales/en.json";
import amMessages from "@/i18n/locales/am.json";
import Modal from "@/src/components/common/modal";
import { darkTheme } from "@/src/themes/dark-theme";
import { lightTheme } from "@/src/themes/light-theme";
import { useThemePreferenceStore } from "@/src/store/theme-preference.store";
import { useFonts } from "expo-font";

import relativeTime from "dayjs/plugin/relativeTime";
import dayjs from "dayjs";
import FlashMessage, {
  DefaultFlash,
  type MessageComponentProps,
  type MessageType,
} from "react-native-flash-message";
import Toast from "react-native-toast-message";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  CircleX,
  Info,
  Pencil,
  TriangleAlert,
  X,
} from "lucide-react-native";
import { scale } from "react-native-size-matters";
import {
  dismissFlashMessage,
  pauseFlashMessageDismissal,
  resumeFlashMessageDismissal,
} from "@/src/utils/toast";

void SplashScreen.preventAutoHideAsync();

function paperDateTranslations(
  messages:
    | typeof enMessages.edir.financialregister.datePicker
    | typeof amMessages.edir.financialregister.datePicker,
): TranslationsType {
  return {
    selectSingle: messages.selectSingle,
    selectMultiple: messages.selectMultiple,
    selectRange: messages.selectRange,
    save: messages.save,
    notAccordingToDateFormat: (inputFormat) =>
      messages.notAccordingToDateFormat.replace("{{value0}}", inputFormat),
    mustBeHigherThan: (date) =>
      messages.mustBeHigherThan.replace("{{value0}}", date),
    mustBeLowerThan: (date) =>
      messages.mustBeLowerThan.replace("{{value0}}", date),
    mustBeBetween: (startDate, endDate) =>
      messages.mustBeBetween
        .replace("{{value0}}", startDate)
        .replace("{{value1}}", endDate),
    dateIsDisabled: messages.dateIsDisabled,
    previous: messages.previous,
    next: messages.next,
    typeInDate: messages.typeInDate,
    pickDateFromCalendar: messages.pickDateFromCalendar,
    close: messages.close,
    hour: messages.hour,
    minute: messages.minute,
  };
}

registerTranslation(
  "en",
  paperDateTranslations(enMessages.edir.financialregister.datePicker),
);
registerTranslation(
  "am",
  paperDateTranslations(amMessages.edir.financialregister.datePicker),
);

dayjs.extend(relativeTime);

const renderPaperIcon = ({
  name,
  color,
  size,
  direction,
}: {
  name: string;
  color?: string;
  size: number;
  direction: "ltr" | "rtl";
}) => {
  const iconProps = {
    size,
    color: color ?? "#000000",
    style: { transform: [{ scaleX: direction === "rtl" ? -1 : 1 }] },
  };

  switch (name) {
    case "menu-down":
      return <ChevronDown {...iconProps} />;
    case "menu-up":
      return <ChevronUp {...iconProps} />;
    case "chevron-left":
      return <ChevronLeft {...iconProps} />;
    case "chevron-right":
      return <ChevronRight {...iconProps} />;
    case "close":
      return <X {...iconProps} />;
    case "calendar-blank":
      return <CalendarDays {...iconProps} />;
    case "pencil-outline":
      return <Pencil {...iconProps} />;
    case "check":
      return <Check {...iconProps} />;
    default:
      return null;
  }
};

const renderFlashIcon = (type: MessageType, color: string) => {
  const iconStyle = {
    marginRight: scale(7),
    alignSelf: "center" as const,
  };
  switch (type) {
    case "success":
      return (
        <CircleCheck
          size={scale(19)}
          strokeWidth={2.4}
          style={iconStyle}
          color={color}
        />
      );
    case "danger":
      return (
        <CircleX
          size={scale(19)}
          strokeWidth={2.4}
          style={iconStyle}
          color={color}
        />
      );
    case "warning":
      return (
        <TriangleAlert
          size={scale(19)}
          strokeWidth={2.4}
          style={iconStyle}
          color={color}
        />
      );
    case "info":
      return (
        <Info
          size={scale(19)}
          strokeWidth={2.4}
          style={iconStyle}
          color={color}
        />
      );
    default:
      return null;
  }
};

const StyledFlashMessage = (props: MessageComponentProps) => {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPressIn={pauseFlashMessageDismissal}
      onPressOut={resumeFlashMessageDismissal}
      style={styles.flashMessageTouchArea}
    >
      <DefaultFlash
        {...props}
        style={[props.style, styles.flashMessage]}
        titleStyle={[props.titleStyle, styles.flashTitle]}
        textStyle={[props.textStyle, styles.flashDescription]}
        renderFlashMessageIcon={(icon) =>
          typeof icon === "string" && icon !== "auto"
            ? renderFlashIcon(icon, "#fff")
            : null
        }
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={i18n.t(translateKey(enMessages.common.close))}
        hitSlop={8}
        onPress={dismissFlashMessage}
        style={[styles.flashCloseButton, { top: insets.top + scale(6) }]}
      >
        <X size={scale(18)} color="#fff" />
      </Pressable>
    </Pressable>
  );
};

const PositionedFlashMessage = () => {
  const insets = useSafeAreaInsets();
  return (
    <FlashMessage
      position="top"
      statusBarHeight={insets.top}
      autoHide={false}
      hideOnPress={false}
      icon="auto"
      animated
      animationDuration={240}
      MessageComponent={StyledFlashMessage}
    />
  );
};

const styles = StyleSheet.create({
  splashImage: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  flashMessageTouchArea: {
    width: "100%",
  },
  flashMessage: {
    width: "100%",
    alignSelf: "stretch",
    minHeight: scale(42),
    paddingHorizontal: scale(14),
    paddingVertical: scale(10),
    paddingRight: scale(46),
  },
  flashTitle: {
    flexShrink: 1,
    fontFamily: "PlusJakartaSansSemiBold",
    fontSize: scale(13),
    lineHeight: scale(18),
    marginBottom: scale(2),
  },
  flashDescription: {
    flexShrink: 1,
    fontFamily: "PlusJakartaSans",
    fontSize: scale(11),
    lineHeight: scale(15),
  },
  flashCloseButton: {
    position: "absolute",
    right: scale(8),
    width: scale(32),
    height: scale(32),
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
});

export default function RootLayout() {
  const savedTheme = useThemePreferenceStore((state) => state.theme);
  const themeHydrated = useThemePreferenceStore((state) => state.isHydrated);
  const [languageReady, setLanguageReady] = useState(false);
  const [minimumSplashTimeElapsed, setMinimumSplashTimeElapsed] =
    useState(false);
  const splashHidden = useRef(false);

  useEffect(() => {
    const timeout = setTimeout(() => setMinimumSplashTimeElapsed(true), 1200);
    return () => clearTimeout(timeout);
  }, []);

  useEffect(() => {
    let active = true;
    void initializeLanguage().then(() => {
      if (active) setLanguageReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const [fontsLoaded] = useFonts({
    PlusJakartaSans: require("../assets/fonts/PlusJakartaSans-Regular.ttf"),
    PlusJakartaSansMedium: require("../assets/fonts/PlusJakartaSans-Medium.ttf"),
    PlusJakartaSansSemiBold: require("../assets/fonts/PlusJakartaSans-SemiBold.ttf"),
    PlusJakartaSansBold: require("../assets/fonts/PlusJakartaSans-SemiBold.ttf"),

    GeistMono: require("../assets/fonts/GeistMono-Regular.ttf"),
    GeistMonoMedium: require("../assets/fonts/GeistMono-Medium.ttf"),
    GeistMonoBold: require("../assets/fonts/GeistMono-Bold.ttf"),
  });

  const hideNativeSplash = useCallback(() => {
    if (splashHidden.current) return;
    splashHidden.current = true;
    void SplashScreen.hideAsync();
  }, []);

  const appReady = fontsLoaded && languageReady && themeHydrated;
  if (!appReady || !minimumSplashTimeElapsed) {
    return (
      <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
        <Image
          source={require("../assets/images/splash-icon.png")}
          resizeMode="cover"
          onLoadEnd={hideNativeSplash}
          style={styles.splashImage}
        />
        <StatusBar style="dark" />
      </View>
    );
  }

  const theme = savedTheme === "Dark" ? darkTheme : lightTheme;

  return (
    <GestureHandlerRootView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
    >
      <SafeAreaProvider>
        <PaperProvider theme={theme} settings={{ icon: renderPaperIcon }}>
          <QueryClientProvider client={queryClient}>
            <PushNotificationManager />
            <NotificationWatcher />
            <SafeAreaView
              className="flex-1 flex-col justify-between"
              style={{ backgroundColor: theme.colors.background }}
              // edges={["top", "left", "right", "bottom"]}
            >
              <StatusBar style={theme.dark ? "light" : "dark"} />
              <Stack
                screenOptions={{
                  headerShown: false,
                  animation: "slide_from_right",
                }}
              >
                <Stack.Screen name="index" />
                <Stack.Screen name="contexts" />
                <Stack.Screen name="platform" />
                <Stack.Screen name="notifications" />
                <Stack.Screen name="notifications/[notificationId]" />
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
