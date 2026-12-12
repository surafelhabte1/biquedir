import React, { ReactElement, useCallback, useState } from "react";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { useTranslation } from "react-i18next";
import {
  KeyboardTypeOptions,
  ReturnKeyTypeOptions,
  StyleProp,
  StyleSheet,
  TextInputContentSizeChangeEvent,
  TextStyle,
  View,
  ViewStyle,
  FlexStyle,
} from "react-native";
import {
  HelperText,
  TextInput as MainTextInput,
  useTheme,
} from "react-native-paper";

import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import dayjs from "dayjs";
import { DatePickerModal } from "react-native-paper-dates";
import { scale } from "react-native-size-matters";
import { Text } from "./text";
import { CalendarDays, Eye, EyeOff } from "lucide-react-native";
import {
  resolveTranslationKey,
  translateKey,
  translateText,
} from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

export enum textInputMode {
  FLAT = "flat",
  OUTLINE = "outlined",
}

export interface TextInputPropsType extends FlexStyle {
  bottomSheetInput?: boolean;
  value?: string | any;
  onChangeText?: (value: any) => void;
  secureTextEntry?: boolean;
  style?: StyleProp<TextStyle>;
  contentStyle?: StyleProp<TextStyle>;
  outlineStyle?: StyleProp<ViewStyle>;
  left?: any;
  right?: any;
  keyboardType?: KeyboardTypeOptions;
  mode?: textInputMode;
  placeholder?: string;
  textColor?: string;
  error?: boolean;
  errorMessage?: string;
  autoFocus?: boolean;
  maxLength?: number;
  ref?: any;
  className?: string;
  disabled?: boolean;
  label?: string;
  multiline?: boolean;
  numberOfLines?: number;
  dense?: boolean;
  placeholderTextColor?: string;
  onContentSizeChange?: (event: TextInputContentSizeChangeEvent) => void;
  onSubmitEditing?: () => void;
  returnKeyType?: ReturnKeyTypeOptions;
  accessibilityLabel?: string;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  clearButtonMode?: "never" | "while-editing" | "unless-editing" | "always";
}

function TextInputProps(props: TextInputPropsType) {
  const {
    secureTextEntry,
    style,
    contentStyle,
    outlineStyle,
    left,
    right,
    keyboardType,
    mode = textInputMode.FLAT,
    placeholder,
    textColor,
    error = false,
    errorMessage,
    autoFocus,
    maxLength,
    ref,
    className,
    value,
    disabled = false,
    label,
    multiline = false,
    numberOfLines,
    dense = true,
    placeholderTextColor,
    onContentSizeChange,
    onSubmitEditing,
    returnKeyType,
    accessibilityLabel,
    autoCapitalize,
    clearButtonMode,
  } = props;

  const hasValue =
    value !== null && typeof value !== "undefined" && String(value).length > 0;

  const { colors } = useTheme();

  return {
    mode: mode as textInputMode,
    secureTextEntry,
    keyboardType,
    underlineColor: colors.outline,
    activeUnderlineColor: colors.primary,
    outlineColor: colors.outline,
    activeOutlineColor: colors.primary,

    underlineStyle: error ? { transform: [{ scaleY: 0.5 }] } : undefined,
    // Label / placeholder tone; the field border carries focus and errors.
    theme: { colors: { onSurfaceVariant: colors.onSurfaceVariant } },
    style: {
      fontSize: scale(13),
      width: "100%" as unknown as number,
      backgroundColor: "transparent",
      marginTop: 10,
      paddingHorizontal: 0,
      ...(StyleSheet.flatten(style) || {}),
    },
    contentStyle: {
      height: 45,
      paddingVertical: 0,
      fontSize: scale(13),
      fontFamily: "PlusJakartaSans",
      ...(StyleSheet.flatten(contentStyle) || {}),
    },
    outlineStyle:
      mode === "outlined"
        ? {
            borderRadius: 12,
            borderWidth: error ? 1.5 : 1,
            height: 50,
            width: "100%" as unknown as number,
            ...(StyleSheet.flatten(outlineStyle) || {}),
          }
        : undefined,
    // left: left ? <MainTextInput.Icon icon={left} size={scale(20)} /> : null,
    right: right ? <MainTextInput.Icon icon={right} size={scale(20)} /> : null,
    textColor: textColor ?? colors.onSurface,
    placeholder: placeholder,
    error,
    className: `rounded-xl mb-3 ${className}`,
    autoFocus,
    maxLength,
    ref,
    value,
    errorMessage,
    disabled: disabled,
    label,
    multiline,
    numberOfLines,
    dense,
    placeholderTextColor: placeholderTextColor || colors.onSurfaceVariant,
    onContentSizeChange,
    onSubmitEditing,
    returnKeyType,
    accessibilityLabel,
    autoCapitalize,
    clearButtonMode: clearButtonMode || "never",
  };
}

export const TextInput = (props: TextInputPropsType) => {
  const { t } = useTranslation();

  const result: TextInputPropsType = TextInputProps({
    ...props,
    value: props?.value,
  });

  // delete result.placeholder;

  return (
    <>
      <MainTextInput
        {...result}
        label={result.label ? translateText(result.label, t) : undefined}
        placeholder={
          result.placeholder ? translateText(result.placeholder, t) : undefined
        }
        accessibilityLabel={
          result.accessibilityLabel
            ? translateText(result.accessibilityLabel, t)
            : undefined
        }
        render={
          props.bottomSheetInput
            ? (inputProps) => <BottomSheetTextInput {...inputProps} />
            : undefined
        }
        onChangeText={(text: string) => {
          props?.onChangeText && props?.onChangeText(text);
        }}
      />
      {result?.errorMessage && (
        <ErrorMessage message={result.errorMessage} show={result.error} />
      )}
    </>
  );
};

export const PhoneNumberInput = ({
  includeCountryCode = false,
  ...props
}: TextInputPropsType & {
  iconSize?: number;
  includeCountryCode?: boolean;
}) => {
  const [inputValue, setInputValue] = useState(() =>
    localPhoneNumber(props?.value),
  );
  const { t } = useTranslation();

  const result: TextInputPropsType = TextInputProps({
    ...props,
    placeholder: resolveTranslationKey(en.common.enterPhoneNumber),

    keyboardType: "phone-pad",
    style: {
      marginBottom: 0,
      ...(StyleSheet.flatten(props.style) || {}),
    },
    value: inputValue,
  });

  return (
    <>
      <MainTextInput
        {...result}
        label={result.label ? translateText(result.label, t) : undefined}
        placeholder={
          result.placeholder ? translateText(result.placeholder, t) : undefined
        }
        left={<MainTextInput.Affix text="🇪🇹 +251" />}
        onChangeText={(text: string) => {
          const rawValue = localPhoneNumber(text);
          const formattedValue = rawValue.replace(
            /(\d{2})(\d{2})?(\d{2})?(\d{2})?/,
            (_, p1, p2, p3, p4) => [p1, p2, p3, p4].filter(Boolean).join(" "),
          );
          props?.onChangeText &&
            props.onChangeText(
              includeCountryCode && rawValue ? `+251${rawValue}` : rawValue,
            );
          setInputValue(formattedValue);
        }}
        maxLength={12}
      />

      {result?.errorMessage && (
        <ErrorMessage message={result.errorMessage} show={result.error} />
      )}
    </>
  );
};

function localPhoneNumber(value?: string) {
  let digits = value?.replace(/\D/g, "") ?? "";
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

export const PasswordInput = (
  props: TextInputPropsType & { iconSize?: number },
) => {
  const [inputValue, setInputValue] = useState(props?.value);
  const [visible, setVisible] = useState(false);

  const { t } = useTranslation();
  const { colors } = useTheme();

  const result: TextInputPropsType = TextInputProps({
    ...props,
    placeholder:
      props?.placeholder ?? resolveTranslationKey(en.common.password),
    right: () => (
      <TouchableOpacity
        onPress={() => {
          setVisible(!visible);
        }}
      >
        {visible ? (
          <EyeOff
            size={scale(props?.iconSize ?? 20)}
            color={colors.onSurfaceVariant}
          />
        ) : (
          <Eye
            size={scale(props?.iconSize ?? 20)}
            color={colors.onSurfaceVariant}
          />
        )}
      </TouchableOpacity>
    ),
    style: {
      marginBottom: 0,
      ...(StyleSheet.flatten(props.style) || {}),
    },
    value: inputValue,
    secureTextEntry: !visible,
  });

  return (
    <>
      <MainTextInput
        {...result}
        label={result.label ? translateText(result.label, t) : undefined}
        placeholder={
          result.placeholder ? translateText(result.placeholder, t) : undefined
        }
        onChangeText={(text: string) => {
          // const newValue = text.replace(/\D/g, "");
          setInputValue(text);
          props?.onChangeText && props?.onChangeText(text);
        }}
      />

      <ErrorMessage
        message={result?.errorMessage && result?.errorMessage}
        show={result?.error}
      />
    </>
  );
};

// Approximate per-line height at the input's font size, plus the fixed
// space react-native-paper's multiline layout reserves for the floated
// label and top/bottom padding (see calculateTextAreaPadding) - together
// these give a box tall enough for `numberOfLines` without the label
// overlapping the first line (see TextArea's `style.height` comment).
const TEXTAREA_LINE_HEIGHT = scale(20);
const TEXTAREA_LABEL_SPACE = scale(20);

export const TextArea = (props: TextInputPropsType) => {
  const { colors } = useTheme();
  const {
    maxLength,
    value,
    contentStyle,
    style,
    onContentSizeChange,
    ...rest
  } = props;

  const charCount = (value ?? "").length;
  const overLimit = !!maxLength && charCount >= maxLength;
  const numberOfLines = rest.numberOfLines ?? 1;
  const minHeight = numberOfLines * TEXTAREA_LINE_HEIGHT + TEXTAREA_LABEL_SPACE;

  // Grows (and shrinks back) with the actual number of lines typed, rather
  // than staying pinned to the `numberOfLines` estimate - contentSize.height
  // only covers the text itself, so the reserved label space is added back
  // on top of it.
  const [autoHeight, setAutoHeight] = useState(minHeight);

  return (
    <View>
      <TextInput
        {...rest}
        value={value}
        maxLength={maxLength}
        multiline
        numberOfLines={numberOfLines}
        outlineStyle={{
          height: autoHeight,
          ...(StyleSheet.flatten(props.outlineStyle) || {}),
        }}
        onContentSizeChange={(event) => {
          setAutoHeight(
            Math.max(
              minHeight,
              event.nativeEvent.contentSize.height + TEXTAREA_LABEL_SPACE,
            ),
          );
          onContentSizeChange?.(event);
        }}
        style={{
          height: autoHeight,
          ...(StyleSheet.flatten(style) || {}),
        }}
        contentStyle={{
          height: Math.max(
            TEXTAREA_LINE_HEIGHT,
            autoHeight - TEXTAREA_LABEL_SPACE,
          ),
          textAlignVertical: "top",
          ...(StyleSheet.flatten(contentStyle) || {}),
        }}
      />
      <Text
        style={{
          alignSelf: "flex-end",
          fontSize: scale(11),
          fontFamily: "PlusJakartaSans",
          color: overLimit ? colors.error : colors.onSurfaceVariant,
          marginTop: 10,
        }}
      >
        {maxLength
          ? i18n.t(translateKey(en.common.characterCountLimited_other), {
              count: charCount,
              maxLength,
            })
          : i18n.t(translateKey(en.common.characterCount_other), {
              count: charCount,
            })}
      </Text>
    </View>
  );
};

export const DatePicker = ({
  label,
  value,
  onConfirm,
  placeholder,
  containerStyle,
  labelStyle,
  error,
  errorMessage,
  validDateRange,
  allowEditing = true,
  inputEnabled,
  mode = "single",
  icon,
}: {
  label?: string;
  value?: Date;
  onConfirm: (value: any) => void;
  placeholder?: string;
  containerStyle?: string;
  labelStyle?: string;
  error?: boolean;
  errorMessage?: string;
  validDateRange?: {
    startDate: Date | undefined;
    endDate: Date | undefined;
  };
  allowEditing?: boolean;
  inputEnabled?: boolean;
  mode?: "range" | "single" | "multiple";
  icon: ReactElement;
}) => {
  const [open, setOpen] = useState(false);
  const date = value ? dayjs(value).format("DD/MM/YYYY") : undefined;
  const [range, setRange] = React.useState<{
    startDate?: Date;
    endDate?: Date;
  }>({
    startDate: undefined,
    endDate: undefined,
  });
  const { colors } = useTheme();

  return (
    <>
      {label && <Text className={`${labelStyle}`}>{label}</Text>}
      <TouchableOpacity
        onPress={() => {
          setOpen(true);
        }}
        style={{}}
      >
        {icon ?? <CalendarDays size={scale(20)} color={colors.primary} />}
      </TouchableOpacity>
      {errorMessage && (
        <ErrorMessage message={errorMessage && errorMessage} show={error} />
      )}
      <DatePickerModal
        locale="en"
        mode={mode}
        visible={open}
        onDismiss={() => setOpen(false)}
        startDate={range.startDate}
        endDate={range.endDate}
        date={value}
        onConfirm={({
          startDate,
          endDate,
        }: {
          startDate?: Date;
          endDate?: Date;
        }) => {
          setOpen(false);
          onConfirm({ startDate, endDate });
        }}
        validRange={validDateRange}
        allowEditing={allowEditing}
        inputEnabled={inputEnabled}
      />
    </>
  );
};

export const ErrorMessage = ({
  message,
  show,
}: {
  message?: string;
  show?: boolean;
}) => {
  const { t } = useTranslation();

  return (
    <HelperText
      type="error"
      visible={show}
      style={{
        marginTop: 0,
        marginBottom: 4,
        paddingHorizontal: 4,
        width: "100%",
        fontSize: scale(11),
        fontFamily: "PlusJakartaSansMedium",
      }}
    >
      {message && translateText(message, t)}
    </HelperText>
  );
};
