import React, {
  ReactElement,
  type ReactNode,
  useCallback,
  useState,
} from "react";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { useTranslation } from "react-i18next";
import {
  KeyboardTypeOptions,
  Pressable,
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

const TEXT_INPUT_CONTENT_HEIGHT = 45;
const TEXT_INPUT_OUTLINE_HEIGHT = 50;
const PHONE_PREFIX_LEFT = 14;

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
  rightOnPress?: () => void;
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
    rightOnPress,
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
      height: TEXT_INPUT_CONTENT_HEIGHT,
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
            height: TEXT_INPUT_OUTLINE_HEIGHT,
            width: "100%" as unknown as number,
            ...(StyleSheet.flatten(outlineStyle) || {}),
          }
        : undefined,
    // left: left ? <MainTextInput.Icon icon={left} size={scale(20)} /> : null,
    right: right ? (
      <MainTextInput.Icon
        icon={right}
        size={scale(20)}
        onPress={rightOnPress}
      />
    ) : null,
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
  rightActionLabel,
  rightOnPress,
  rightBadge,
  ...props
}: TextInputPropsType & {
  iconSize?: number;
  includeCountryCode?: boolean;
  rightActionLabel?: string;
  /** Non-interactive badge on the right edge, e.g. a "Verified" pill. */
  rightBadge?: ReactNode;
}) => {
  const [inputValue, setInputValue] = useState(() =>
    localPhoneNumber(props?.value),
  );
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [prefixWidth, setPrefixWidth] = useState(84);

  const result: TextInputPropsType = TextInputProps({
    ...props,
    right: rightActionLabel ? undefined : props.right,
    rightOnPress: rightActionLabel ? undefined : rightOnPress,
    placeholder: resolveTranslationKey(en.common.enterPhoneNumber),
    keyboardType: "phone-pad",
    style: {
      marginBottom: 0,
      ...(StyleSheet.flatten(props.style) || {}),
    },
    contentStyle:
      rightActionLabel || rightBadge
        ? {
            ...(StyleSheet.flatten(props.contentStyle) || {}),
            paddingRight: rightBadge && !rightActionLabel ? 110 : 82,
          }
        : props.contentStyle,
    value: inputValue,
  });

  // Paper hides text affixes while the field is empty and unfocused, so the
  // country code is drawn as an overlay and the label sits above the field.
  const {
    marginTop: wrapperMarginTop,
    marginBottom: wrapperMarginBottom,
    ...inputStyle
  } = (StyleSheet.flatten(result.style) || {}) as TextStyle;
  const isOutlined = result.mode === textInputMode.OUTLINE;
  const fieldHeight = isOutlined
    ? Number(StyleSheet.flatten(result.outlineStyle)?.height) ||
      TEXT_INPUT_OUTLINE_HEIGHT
    : TEXT_INPUT_CONTENT_HEIGHT;
  const translatedLabel = result.label
    ? translateText(result.label, t)
    : undefined;

  return (
    <View
      style={{ marginTop: wrapperMarginTop, marginBottom: wrapperMarginBottom }}
    >
      {translatedLabel ? (
        <Text
          disableTranslation
          style={{
            color: colors.onSurface,
            fontSize: scale(13),
            fontFamily: "PlusJakartaSansSemiBold",
            marginBottom: 2,
          }}
        >
          {translatedLabel}
        </Text>
      ) : null}
      <View style={phoneInputActionStyles.container}>
        <View
          pointerEvents="none"
          onLayout={(event) => setPrefixWidth(event.nativeEvent.layout.width)}
          style={[
            phoneInputActionStyles.prefix,
            { top: 0, height: fieldHeight },
          ]}
        >
          <Text
            disableTranslation
            style={{
              color: props.disabled
                ? colors.onSurfaceDisabled
                : colors.onSurfaceVariant,
              fontSize: scale(13),
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            🇪🇹 +251
          </Text>
          <View
            style={[
              phoneInputActionStyles.prefixDivider,
              { backgroundColor: colors.outlineVariant },
            ]}
          />
        </View>
        <MainTextInput
          {...result}
          label={undefined}
          style={{ ...inputStyle, marginTop: 0, marginBottom: 0 }}
          contentStyle={{
            ...(StyleSheet.flatten(result.contentStyle) || {}),
            height: fieldHeight,
            paddingLeft: PHONE_PREFIX_LEFT + prefixWidth + 10,
          }}
          placeholder={
            result.placeholder
              ? translateText(result.placeholder, t)
              : undefined
          }
          accessibilityLabel={translatedLabel ?? result.accessibilityLabel}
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
        {rightActionLabel ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={rightActionLabel}
            hitSlop={8}
            onPress={rightOnPress}
            style={phoneInputActionStyles.action}
          >
            <Text
              disableTranslation
              style={{
                color: colors.primary,
                fontSize: scale(11),
                fontFamily: "PlusJakartaSansSemiBold",
              }}
            >
              {rightActionLabel}
            </Text>
          </Pressable>
        ) : rightBadge ? (
          <View pointerEvents="none" style={phoneInputActionStyles.action}>
            {rightBadge}
          </View>
        ) : null}
      </View>

      {result?.errorMessage && (
        <ErrorMessage message={result.errorMessage} show={result.error} />
      )}
    </View>
  );
};

const phoneInputActionStyles = StyleSheet.create({
  container: {
    position: "relative",
  },
  prefix: {
    position: "absolute",
    left: PHONE_PREFIX_LEFT,
    zIndex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  prefixDivider: {
    width: 1,
    height: 22,
  },
  action: {
    position: "absolute",
    right: 8,
    top: 0,
    height: 50,
    justifyContent: "center",
    paddingHorizontal: 4,
    zIndex: 1,
  },
});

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

const TEXTAREA_BORDER_SPACE =
  TEXT_INPUT_OUTLINE_HEIGHT - TEXT_INPUT_CONTENT_HEIGHT;

const TEXTAREA_LINE_HEIGHT = 20;

export const TextArea = (
  props: TextInputPropsType & {
    /** Minimum visible rows before the field grows with its content. */
    minRows?: number;
  },
) => {
  const { colors } = useTheme();
  const {
    maxLength,
    value,
    contentStyle,
    style,
    onContentSizeChange,
    minRows,
    ...rest
  } = props;
  const minContentHeight = Math.max(
    TEXT_INPUT_CONTENT_HEIGHT,
    minRows ? minRows * TEXTAREA_LINE_HEIGHT + 10 : 0,
  );

  const charCount = (value ?? "").length;
  const overLimit = !!maxLength && charCount >= maxLength;
  const [measuredHeight, setContentHeight] = useState(0);
  const contentHeight = Math.max(
    measuredHeight,
    minRows ? minContentHeight : 0,
  );
  const inputHeight =
    contentHeight > TEXT_INPUT_CONTENT_HEIGHT ? contentHeight : undefined;
  const outlineHeight = Math.max(
    TEXT_INPUT_OUTLINE_HEIGHT,
    contentHeight + TEXTAREA_BORDER_SPACE,
  );

  return (
    <View>
      <TextInput
        {...rest}
        value={value}
        maxLength={maxLength}
        multiline
        // Let content-size measurement control height instead of reserving rows.
        // numberOfLines={undefined}
        outlineStyle={{
          ...(StyleSheet.flatten(props.outlineStyle) || {}),
          height: outlineHeight,
        }}
        onContentSizeChange={(event) => {
          setContentHeight(event.nativeEvent.contentSize.height);
          onContentSizeChange?.(event);
        }}
        style={{
          ...(StyleSheet.flatten(style) || {}),
          ...(inputHeight ? { height: inputHeight } : {}),
        }}
        contentStyle={{
          ...(StyleSheet.flatten(contentStyle) || {}),
          paddingTop: 10,
          paddingBottom: 0,
          height: Math.max(TEXT_INPUT_CONTENT_HEIGHT, contentHeight),
          textAlignVertical: "top",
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
        marginTop: 2,
        marginBottom: 2,
        paddingVertical: 0,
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
