import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useMemo, useState } from "react";
import { View } from "react-native";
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
  disabled?: boolean;
};

function localDate(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function localTime(value?: string) {
  if (!value) return "09:00";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "09:00";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function localDateTime(date: string, time: string) {
  if (!date || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return "";
  const value = new Date(`${date}T${time}:00`);
  return Number.isNaN(value.getTime()) ? "" : value.toISOString();
}

function dateTimeIsAfter(date: string, time: string, timestamp: number) {
  const value = localDateTime(date, time);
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
  disabled = false,
}: DateTimeFieldProps) {
  const [time, setTime] = useState(() => localTime(value));
  const [date, setDate] = useState(() => localDate(value));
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
    !dateTimeIsAfter(date, time, currentServerTime);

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
    if (localDate(nextMinute.toISOString()) !== dateValue) return "23:59";
    return `${String(nextMinute.getHours()).padStart(2, "0")}:${String(
      nextMinute.getMinutes(),
    ).padStart(2, "0")}`;
  }

  function updateTime(nextTime: string) {
    setTime(nextTime);
    onChangeText?.(localDateTime(date, nextTime));
  }

  function updateDate(nextDate: string) {
    const nextTime = dateTimeIsAfter(
      nextDate,
      time,
      currentServerTime,
    )
      ? time
      : suggestedTime(nextDate);
    setDate(nextDate);
    setTime(nextTime);
    onChangeText?.(localDateTime(nextDate, nextTime));
  }

  return (
    <View style={{ gap: 8 }}>
      <DateField
        label={label}
        value={date}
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
