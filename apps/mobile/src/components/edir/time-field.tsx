import { Clock } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { Button, IconButton, Text, useTheme } from "react-native-paper";
import { TimePickerModal } from "react-native-paper-dates";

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
}: {
  label: string;
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const { hours, minutes } = parseTime(value);

  return (
    <View style={{ marginTop: 10 }}>
      <Text variant="labelLarge" style={{ color: colors.onSurfaceVariant }}>
        {label}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Button
          mode="outlined"
          onPress={() => setVisible(true)}
          style={{ flex: 1, marginTop: 8 }}
          contentStyle={{ justifyContent: "flex-start", height: 48 }}
        >
          {value || "Choose time"}
        </Button>
        <IconButton
          accessibilityLabel={`Choose ${label.toLowerCase()}`}
          icon={({ size, color }) => <Clock size={size} color={color} />}
          onPress={() => setVisible(true)}
        />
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
