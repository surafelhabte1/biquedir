import { Clock } from "lucide-react-native";
import { Text } from "@/src/components/ui/text";
import { useState } from "react";
import { View } from "react-native";
import { Button, IconButton, useTheme } from "react-native-paper";
import { TimePickerModal } from "react-native-paper-dates";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { scale } from "react-native-size-matters";

const pad = (value: number) => String(value).padStart(2, "0");

function parseTime(value?: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value ?? "");
  return match
    ? { hours: Number(match[1]), minutes: Number(match[2]) }
    : { hours: 9, minutes: 0 };
}

// "HH:mm" (24h) time picker wired to FormWrapper's value/onChangeText contract.
export function TimeField({
  label,
  value,
  onChangeText,
  error,
  errorMessage,
  compact = false,
}: {
  label: string;
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  /** Icon inside the field, no trailing icon button (for side-by-side rows). */
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const { hours, minutes } = parseTime(value);

  return (
    <View style={{ marginTop: compact ? 0 : 10 }}>
      <Text
        variant="labelLarge"
        style={{
          color: colors.onSurfaceVariant,
          fontFamily: "PlusJakartaSansMedium",
          fontSize: scale(12),
        }}
      >
        {label}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Button
          mode="outlined"
          onPress={() => setVisible(true)}
          icon={
            compact
              ? ({ size }) => (
                  <Clock size={size} color={colors.onSurfaceVariant} />
                )
              : undefined
          }
          style={{
            flex: 1,
            marginTop: 6,
            borderRadius: 12,
            borderWidth: error ? 1.5 : 1,
            borderColor: error ? colors.error : colors.outline,
          }}
          contentStyle={{ justifyContent: "flex-start", height: 48 }}
          labelStyle={{
            fontFamily: "PlusJakartaSans",
            fontSize: scale(14),
            ...(compact
              ? { marginLeft: 30, marginRight: 10 }
              : { marginHorizontal: 14 }),
            color: value ? colors.onSurface : colors.onSurfaceVariant,
          }}
        >
          {value ||
            i18n.t(
              translateKey(
                en.edir.timefieldtsx.chooseTime,
                "edir.timefieldtsx.chooseTime",
              ),
            )}
        </Button>
        {compact ? null : (
          <IconButton
            accessibilityLabel={i18n.t(translateKey(en.common.chooseLabel), {
              label: label.toLowerCase(),
            })}
            icon={({ size }) => <Clock size={size} color={colors.primary} />}
            onPress={() => setVisible(true)}
          />
        )}
      </View>
      <TimePickerModal
        locale="en"
        visible={visible}
        hours={hours}
        minutes={minutes}
        use24HourClock
        onDismiss={() => setVisible(false)}
        onConfirm={(time) => {
          setVisible(false);
          onChangeText?.(`${pad(time.hours)}:${pad(time.minutes)}`);
        }}
      />
      {error && errorMessage ? (
        <Text style={{ color: colors.error }}>{errorMessage}</Text>
      ) : null}
    </View>
  );
}
