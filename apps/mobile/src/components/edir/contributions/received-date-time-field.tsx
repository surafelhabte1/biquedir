import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { DateField } from "../date-field";
import { TimeField } from "../time-field";

// Received-on date with the received-at time beside it. Bound to `paidDate`;
// the time is written to `paidTime` through the form ref.
export function ReceivedDateTimeField({
  value,
  onChangeText,
  error,
  errorMessage,
  timeValue,
  onTimeChange,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  timeValue: string;
  onTimeChange: (value: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.dateTime}>
      <View style={styles.dateTimeRow}>
        <View style={styles.dateTimeCell}>
          <DateField
            compact
            label={translateKey(en.edir.contributions.receivedOn)}
            value={value}
            onChangeText={onChangeText}
            error={error}
          />
        </View>
        <View style={styles.dateTimeCell}>
          <TimeField
            compact
            label={translateKey(en.edir.contributions.receivedAt)}
            value={timeValue}
            onChangeText={onTimeChange}
          />
        </View>
      </View>
      {error && errorMessage ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dateTime: { marginTop: 8, gap: 4 },
  dateTimeRow: { flexDirection: "row", gap: 8 },
  dateTimeCell: { flex: 1, minWidth: 0 },
});
