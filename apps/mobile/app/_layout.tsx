import "@/i18n";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PaperProvider, useTheme, type MD3Theme } from "react-native-paper";
import { StyleSheet } from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useEffect, useState } from "react";
import { initializeLanguage } from "@/i18n";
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
import {
  darkTheme,
  statusColors as darkStatusColors,
} from "@/src/themes/dark-theme";
import {
  lightTheme,
  statusColors as lightStatusColors,
} from "@/src/themes/light-theme";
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

// MD3's default Appbar.Header height (src/components/common/header.tsx uses
// statusBarHeight={0}, so the header itself adds no extra top padding for
// the status bar - that's already handled by the SafeAreaView around the
// Stack, hence insets.top below).
const APPBAR_HEIGHT = 64;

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

// Swaps FlashMessage's built-in base64 icons for this app's own
// lucide-react-native set - wired up via <FlashMessage icon="auto" .../>
// below, which resolves to the message's `type` ("success"/"danger"/"info"),
// same values src/utils/toast.ts already passes through.
function flashColors(type: string | undefined, theme: MD3Theme) {
  const statusColors = theme.dark ? darkStatusColors : lightStatusColors;
  switch (type) {
    case "success":
      return {
        backgroundColor: statusColors.success.bgColor,
        textColor: statusColors.success.textColor,
      };
    case "danger":
      return {
        backgroundColor: statusColors.danger.bgColor,
        textColor: statusColors.danger.textColor,
      };
    case "warning":
      return {
        backgroundColor: statusColors.warning.bgColor,
        textColor: statusColors.warning.textColor,
      };
    case "info":
      return {
        backgroundColor: theme.colors.primaryContainer,
        textColor: theme.colors.onPrimaryContainer,
      };
    default:
      return {
        backgroundColor: theme.colors.inverseSurface,
        textColor: theme.colors.inverseOnSurface,
      };
  }
}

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
  const theme = useTheme();
  const { backgroundColor, textColor } = flashColors(props.message.type, theme);
  return (
    <DefaultFlash
      {...props}
      style={[
        props.style,
        {
          backgroundColor,
          borderColor: theme.colors.outlineVariant,
          borderRadius: scale(14),
          borderWidth: StyleSheet.hairlineWidth,
          elevation: 4,
          alignSelf: "center",
          marginLeft: 0,
          marginRight: 0,
          marginTop: scale(8),
          maxWidth: 560,
          minHeight: scale(42),
          paddingHorizontal: scale(14),
          paddingVertical: scale(10),
          width: "92%",
          shadowColor: theme.colors.shadow,
          shadowOffset: { width: 0, height: scale(4) },
          shadowOpacity: theme.dark ? 0.3 : 0.14,
          shadowRadius: scale(12),
        },
      ]}
      titleStyle={[
        props.titleStyle,
        {
          color: textColor,
          flexShrink: 1,
          fontFamily: "PlusJakartaSansSemiBold",
          fontSize: scale(13),
          lineHeight: scale(18),
          marginBottom: scale(2),
        },
      ]}
      textStyle={[
        props.textStyle,
        {
          color: textColor,
          flexShrink: 1,
          fontFamily: "PlusJakartaSans",
          fontSize: scale(11),
          lineHeight: scale(15),
        },
      ]}
      renderFlashMessageIcon={(icon) => {
        if (typeof icon !== "string" || icon === "auto") return null;
        return renderFlashIcon(icon, flashColors(icon, theme).textColor);
      }}
    />
  );
};

// useSafeAreaInsets() needs an ancestor <SafeAreaProvider>, which RootLayout
// itself renders below - so this reads insets from inside that provider,
// not from RootLayout directly, to position FlashMessage just under the
// per-screen Appbar (src/components/common/header.tsx).
const PositionedFlashMessage = () => {
  const insets = useSafeAreaInsets();
  return (
    <FlashMessage
      position={{ top: insets.top + APPBAR_HEIGHT }}
      floating
      duration={2000}
      icon="auto"
      animated
      animationDuration={240}
      MessageComponent={StyledFlashMessage}
    />
  );
};

export default function RootLayout() {
  const savedTheme = useThemePreferenceStore((state) => state.theme);
  const themeHydrated = useThemePreferenceStore((state) => state.isHydrated);
  const [languageReady, setLanguageReady] = useState(false);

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

  if (!fontsLoaded || !languageReady || !themeHydrated) {
    return null;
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
              <StatusBar
                style={theme.dark ? "light" : "dark"}
              />
              <Stack screenOptions={{ headerShown: false, animation: "none" }}>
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
