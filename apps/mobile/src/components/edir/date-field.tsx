import { CalendarDays } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { Button, IconButton, Text, useTheme } from "react-native-paper";
import { DatePickerModal } from "react-native-paper-dates";

function dateValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function DateField({
  label,
  value,
  onChangeText,
  error,
  errorMessage,
  minDate,
}: {
  label: string;
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  minDate?: string;
}) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);

  return (
    <View>
      <Text
        variant="labelLarge"
        style={{ color: colors.onSurfaceVariant, fontFamily: "PlusJakartaSansMedium", fontSize: 12 }}
      >
        {label}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Button
          mode="outlined"
          onPress={() => setVisible(true)}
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
            fontSize: 14,
            marginHorizontal: 14,
            color: value ? colors.onSurface : colors.onSurfaceVariant,
          }}
        >
          {value || "Choose date"}
        </Button>
        <IconButton
          accessibilityLabel={`Choose ${label.toLowerCase()}`}
          icon={({ size }) => <CalendarDays size={size} color={colors.primary} />}
          onPress={() => setVisible(true)}
        />
      </View>
      <DatePickerModal
        locale="en"
        mode="single"
        visible={visible}
        date={value ? new Date(`${value}T12:00:00`) : undefined}
        validRange={
          minDate
            ? {
                startDate: new Date(`${minDate}T12:00:00`),
              }
            : undefined
        }
        onDismiss={() => setVisible(false)}
        onConfirm={({ date }) => {
          setVisible(false);
          if (date) onChangeText?.(dateValue(date));
        }}
      />
      {error && errorMessage ? (
        <Text style={{ color: colors.error }}>{errorMessage}</Text>
      ) : null}
    </View>
  );
}
