import { Wifi, WifiOff } from "lucide-react-native";
import { View } from "react-native";
import { Text } from "../ui/text";
import { scale, verticalScale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
export const OfflineMessage = ({
  message,
  hasInternet,
}: {
  message: string;
  hasInternet: boolean;
}) => {
  const { colors } = useTheme();
  const accent = hasInternet ? colors.primary : colors.error;
  const description = hasInternet
    ? translateKey(en.common.youreConnectedAgain)
    : translateKey(
        en.common.checkYourWiFiOrMobileDataWellReconnectAutomatically,
      );

  return (
    <View
      className="items-center justify-center"
      style={{
        paddingHorizontal: scale(10),
        paddingVertical: verticalScale(10),
        gap: verticalScale(12),
      }}
    >
      <View
        className="items-center justify-center"
        style={{
          width: scale(60),
          height: scale(60),
          borderRadius: scale(44),
          backgroundColor: accent + "14",
        }}
      >
        <View
          className="items-center justify-center"
          style={{
            width: scale(64),
            height: scale(64),
            borderRadius: scale(32),
            backgroundColor: accent + "26",
          }}
        >
          {hasInternet ? (
            <Wifi size={scale(30)} color={accent} />
          ) : (
            <WifiOff size={scale(30)} color={accent} />
          )}
        </View>
      </View>

      <Text
        className="text-center"
        style={{
          color: colors.onSurface,
          fontFamily: "PlusJakartaSans",
          fontSize: scale(18),
          fontWeight: "700",
        }}
      >
        {message}
      </Text>

      <Text
        className="text-center"
        style={{
          color: colors.onSurfaceVariant,
          fontFamily: "PlusJakartaSans",
          fontSize: scale(13),
          lineHeight: scale(19),
        }}
      >
        {description}
      </Text>
    </View>
  );
};
