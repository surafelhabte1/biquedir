import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { formatDate } from "@/src/components/edir/contributions/types";
import { DateField } from "./date-field";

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
}: DateTimeFieldProps) {
  const [time, setTime] = useState(() => localTime(value, timeZone));
  const [date, setDate] = useState(() => localDate(value, timeZone));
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
    if (
      dateValue !== minDate ||
      !Number.isFinite(currentServerTime)
    ) {
      return "09:00";
    }

    const nextMinute = new Date(
      Math.ceil(currentServerTime / 60_000) * 60_000,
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
      !minDate ||
      dateTimeIsAfter(nextDate, time, currentServerTime, timeZone)
        ? time
        : suggestedTime(nextDate);
    setDate(nextDate);
    setTime(nextTime);
    onChangeText?.(localDateTime(nextDate, nextTime, timeZone));
  }

  return (
    <View style={{ gap: 8 }}>
      <DateField
        label={label}
        value={date}
        displayValue={date ? formatDate(date) : undefined}
        onChangeText={updateDate}
        minDate={minDate}
        disabled={disabled}
      />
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
            ? translateKey(en.edir.datetimefieldtsx.chooseAFutureTimeOrSelectALaterDate)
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
