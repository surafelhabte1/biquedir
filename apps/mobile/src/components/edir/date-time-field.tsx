import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useEffect, useMemo, useState } from "react";
import { Pressable, TextInput as RNTextInput, View } from "react-native";
import { CalendarDays } from "lucide-react-native";
import { DatePickerModal } from "react-native-paper-dates";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import {
  formatWeekdayDate,
  formatWeekdayDateTime,
} from "@/src/components/edir/contributions/types";
import { DateField } from "./date-field";
import { scale } from "react-native-size-matters";

type DateTimeFieldProps = {
  label: string;
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  minDate?: string;
  serverNow?: string;
  serverNowReceivedAt?: number;
  timeZone?: string;
  disabled?: boolean;
  /** One box: calendar icon, date and an inline HH:MM time, with a helper line. */
  compact?: boolean;
  helper?: string;
};

function localDate(value?: string, timeZone?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function localTime(value?: string, timeZone?: string) {
  if (!value) return "09:00";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "09:00";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("hour")}:${part("minute")}`;
}

function localDateTime(date: string, time: string, timeZone?: string) {
  if (!date || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return "";
  const value = new Date(
    timeZone === "Africa/Addis_Ababa"
      ? `${date}T${time}:00+03:00`
      : `${date}T${time}:00`,
  );
  return Number.isNaN(value.getTime()) ? "" : value.toISOString();
}

function dateTimeIsAfter(
  date: string,
  time: string,
  timestamp: number,
  timeZone?: string,
) {
  const value = localDateTime(date, time, timeZone);
  return Boolean(value && Date.parse(value) > timestamp);
}

function formatGregorianDate(value: string, language: string) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  const locale = language.startsWith("am")
    ? "am-ET-u-ca-gregory"
    : "en-US-u-ca-gregory";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function DateTimeField({
  label,
  value,
  onChangeText,
  error,
  errorMessage,
  minDate,
  serverNow,
  serverNowReceivedAt,
  timeZone,
  disabled = false,
  compact = false,
  helper,
}: DateTimeFieldProps) {
  const { i18n } = useTranslation();
  const { colors } = useTheme();
  const [time, setTime] = useState(() => localTime(value, timeZone));
  const [date, setDate] = useState(() => localDate(value, timeZone));
  const [pickerVisible, setPickerVisible] = useState(false);
  useEffect(() => {
    const nextDate = localDate(value, timeZone);
    if (!nextDate) return;
    setDate(nextDate);
    setTime(localTime(value, timeZone));
  }, [timeZone, value]);
  const serverNowTimestamp = useMemo(
    () => (serverNow ? Date.parse(serverNow) : Number.NaN),
    [serverNow],
  );
  const currentServerTime = Number.isFinite(serverNowTimestamp)
    ? serverNowTimestamp + (Date.now() - (serverNowReceivedAt ?? Date.now()))
    : Date.now();
  const isSameServerDate = Boolean(minDate && date === minDate);
  const timeIsInPast =
    isSameServerDate &&
    Number.isFinite(currentServerTime) &&
    !dateTimeIsAfter(date, time, currentServerTime, timeZone);

  function suggestedTime(dateValue: string) {
    if (dateValue !== minDate || !Number.isFinite(currentServerTime)) {
      return "09:00";
    }

    const nextMinute = new Date(
      (Math.floor(currentServerTime / 60_000) + 1) * 60_000,
    );
    if (localDate(nextMinute.toISOString(), timeZone) !== dateValue) {
      return "23:59";
    }
    return localTime(nextMinute.toISOString(), timeZone);
  }

  function updateTime(nextTime: string) {
    setTime(nextTime);
    onChangeText?.(localDateTime(date, nextTime, timeZone));
  }

  function updateDate(nextDate: string) {
    const nextTime =
      !minDate || dateTimeIsAfter(nextDate, time, currentServerTime, timeZone)
        ? time
        : suggestedTime(nextDate);
    setDate(nextDate);
    setTime(nextTime);
    onChangeText?.(localDateTime(nextDate, nextTime, timeZone));
  }

  if (compact) {
    const language = i18n.resolvedLanguage ?? i18n.language;
    const invalid = Boolean(error) || timeIsInPast;
    const message = errorMessage
      ? i18n.t(errorMessage)
      : timeIsInPast
        ? i18n.t(
            translateKey(
              en.edir.datetimefieldtsx.chooseAFutureTimeOrSelectALaterDate,
            ),
          )
        : helper
          ? i18n.t(helper)
          : undefined;
    const [year, month, day] = date.split("-").map(Number);
    const weekdayDate = date
      ? new Intl.DateTimeFormat(
          language.startsWith("am") ? "am-ET-u-ca-gregory" : "en-US",
          { weekday: "short", month: "short", day: "numeric", year: "numeric" },
        ).format(new Date(year, month - 1, day, 12))
      : "";
    return (
      <View style={{ gap: 6 }}>
        <Text
          disableTranslation
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansSemiBold",
            fontSize: scale(11.5),
          }}
        >
          {i18n.t(label)}
        </Text>
        <View
          style={{
            minHeight: 44,
            borderWidth: invalid ? 1.5 : 1,
            borderColor: invalid ? colors.error : colors.outlineVariant,
            borderRadius: 14,
            backgroundColor: colors.surface,
            paddingHorizontal: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={i18n.t(label)}
            disabled={disabled}
            onPress={() => setPickerVisible(true)}
            style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
          >
            <CalendarDays size={18} color={colors.primary} />
            <Text
              disableTranslation
              style={{
                fontSize: scale(12.5),
                color: date ? colors.onSurface : colors.onSurfaceVariant,
              }}
            >
              {weekdayDate ||
                i18n.t(translateKey(en.edir.datefieldtsx.chooseDate))}
            </Text>
          </Pressable>
          <View
            style={{
              width: 1,
              alignSelf: "stretch",
              marginVertical: 10,
              backgroundColor: colors.outlineVariant,
            }}
          />
          <RNTextInput
            value={time}
            onChangeText={updateTime}
            editable={!disabled && Boolean(date)}
            keyboardType="numbers-and-punctuation"
            placeholder="09:00"
            placeholderTextColor={colors.onSurfaceVariant}
            maxLength={5}
            accessibilityLabel={i18n.t(
              translateKey(en.edir.datetimefieldtsx.time24HourHhMm),
            )}
            style={{
              flex: 1,
              paddingVertical: 0,
              fontSize: scale(12.5),
              color: timeIsInPast ? colors.error : colors.onSurface,
            }}
          />
        </View>
        {date ? (
          <Text
            disableTranslation
            style={{
              fontSize: scale(11),
              fontWeight: "600",
              color: colors.primary,
            }}
          >
            {/* Date only while the time is incomplete. */}={" "}
            {localDateTime(date, time, timeZone)
              ? formatWeekdayDateTime(localDateTime(date, time, timeZone))
              : formatWeekdayDate(`${date}T12:00:00`)}
          </Text>
        ) : null}
        {message ? (
          <Text
            disableTranslation
            style={{
              fontSize: scale(11),
              color: invalid ? colors.error : colors.onSurfaceVariant,
            }}
          >
            {message}
          </Text>
        ) : null}
        <DatePickerModal
          locale={language.startsWith("am") ? "am" : "en"}
          mode="single"
          visible={pickerVisible}
          date={date ? new Date(`${date}T12:00:00`) : undefined}
          validRange={
            minDate ? { startDate: new Date(`${minDate}T12:00:00`) } : undefined
          }
          onDismiss={() => setPickerVisible(false)}
          onConfirm={({ date: picked }) => {
            setPickerVisible(false);
            if (!picked) return;
            updateDate(
              `${picked.getFullYear()}-${String(picked.getMonth() + 1).padStart(2, "0")}-${String(picked.getDate()).padStart(2, "0")}`,
            );
          }}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: 8 }}>
      <View>
        <DateField
          label={label}
          value={date}
          displayValue={
            date
              ? formatGregorianDate(
                  date,
                  i18n.resolvedLanguage ?? i18n.language,
                )
              : undefined
          }
          onChangeText={updateDate}
          minDate={minDate}
          disabled={disabled}
        />
        {date ? (
          <Text
            disableTranslation
            variant="bodySmall"
            style={{
              color: error || timeIsInPast ? colors.error : colors.error,
              fontSize: scale(12),
              fontWeight: "600",
              marginTop: 4,
            }}
          >
            = {formatWeekdayDateTime(localDateTime(date, time, timeZone))}
          </Text>
        ) : null}
      </View>
      <TextInput
        label={translateKey(en.edir.datetimefieldtsx.time24HourHhMm)}
        value={time}
        onChangeText={updateTime}
        mode={textInputMode.OUTLINE}
        keyboardType="numbers-and-punctuation"
        placeholder="09:00"
        error={error || timeIsInPast}
        errorMessage={
          errorMessage ??
          (timeIsInPast
            ? translateKey(
                en.edir.datetimefieldtsx.chooseAFutureTimeOrSelectALaterDate,
              )
            : undefined)
        }
        maxLength={5}
        disabled={disabled}
      />
      {error && !errorMessage ? (
        <Text variant="bodyMedium">
          {translateKey(en.edir.datetimefieldtsx.chooseAValidDateAndTime)}
        </Text>
      ) : null}
    </View>
  );
}
