import { CalendarDays } from "lucide-react-native";
import { Text } from "@/src/components/ui/text";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { Button, IconButton, useTheme } from "react-native-paper";
import { DatePickerModal } from "react-native-paper-dates";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { scale } from "react-native-size-matters";

function dateValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function DateField({
  label,
  value,
  displayValue,
  onChangeText,
  error,
  errorMessage,
  minDate,
  maxDate,
  disabled = false,
  compact = false,
}: {
  label: string;
  value?: string;
  displayValue?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  minDate?: string;
  maxDate?: string;
  disabled?: boolean;
  /** Icon inside the field, no trailing icon button (for side-by-side rows). */
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const { i18n: activeI18n } = useTranslation();
  const [visible, setVisible] = useState(false);

  return (
    <View>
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
          disabled={disabled}
          icon={
            compact
              ? ({ size }) => (
                  <CalendarDays size={size} color={colors.onSurfaceVariant} />
                )
              : undefined
          }
          style={{
            flex: 1,
            marginTop: 6,
            borderRadius: 12,
            borderWidth: error ? 1.5 : 1,
            borderColor: error ? colors.error : colors.outline,
            ...(compact ? { backgroundColor: colors.surface } : {}),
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
          {displayValue ||
            value ||
            i18n.t(
              translateKey(
                en.edir.datefieldtsx.chooseDate,
                "edir.datefieldtsx.chooseDate",
              ),
            )}
        </Button>
        {compact ? null : (
          <IconButton
            accessibilityLabel={i18n.t(translateKey(en.common.chooseLabel), {
              label: i18n.t(label).toLowerCase(),
            })}
            icon={({ size }) => (
              <CalendarDays size={size} color={colors.primary} />
            )}
            onPress={() => setVisible(true)}
            disabled={disabled}
          />
        )}
      </View>
      <DatePickerModal
        locale={activeI18n.resolvedLanguage?.startsWith("am") ? "am" : "en"}
        mode="single"
        visible={visible}
        date={value ? new Date(`${value}T12:00:00`) : undefined}
        validRange={
          minDate || maxDate
            ? {
                ...(minDate
                  ? { startDate: new Date(`${minDate}T12:00:00`) }
                  : {}),
                ...(maxDate
                  ? { endDate: new Date(`${maxDate}T12:00:00`) }
                  : {}),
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
