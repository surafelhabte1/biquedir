import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Pencil,
} from "lucide-react-native";
import { useState, type ReactNode } from "react";
import {
  Pressable,
  TextInput as RNTextInput,
  StyleSheet,
  View,
  type KeyboardTypeOptions,
} from "react-native";
import { Switch, useTheme } from "react-native-paper";
import { DatePickerModal, TimePickerModal } from "react-native-paper-dates";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { scale } from "react-native-size-matters";

const tr = (key: string) => i18n.t(translateKey(key));

/** Officer-role pill colours (violet), as in the approved design. */
export const ROLE_PILL = { bg: "#EDE9FE", fg: "#6D28D9" };

/** White card with a title, optional description and an outlined Edit button. */
export function SetupCard({
  title,
  description,
  onEdit,
  children,
}: {
  title: string;
  description?: string;
  onEdit?: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        ui.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={ui.cardHead}>
        <View style={ui.cardCopy}>
          <Text
            disableTranslation
            style={[ui.cardTitle, { color: colors.onSurface }]}
          >
            {title}
          </Text>
          {description ? (
            <Text
              disableTranslation
              style={[ui.cardDescription, { color: colors.onSurfaceVariant }]}
            >
              {description}
            </Text>
          ) : null}
        </View>
        {onEdit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${tr(en.common.edit)} ${title}`}
            onPress={onEdit}
            android_ripple={{ color: "rgba(0,0,0,0.06)", borderless: false }}
            style={[ui.editButton, { borderColor: colors.outlineVariant }]}
          >
            <Pencil size={14} color={colors.onSurface} />
            <Text
              disableTranslation
              style={[ui.editLabel, { color: colors.onSurface }]}
            >
              {tr(en.common.edit)}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Label left, bold value right, dashed divider below unless it is the last row. */
export function SetupRow({
  label,
  value,
  muted = false,
  divider = true,
}: {
  label: string;
  value: string;
  muted?: boolean;
  divider?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        ui.row,
        divider && {
          borderBottomWidth: 1,
          borderStyle: "dashed",
          borderBottomColor: colors.outlineVariant,
        },
      ]}
    >
      <Text
        disableTranslation
        style={[ui.rowLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        style={[
          ui.rowValue,
          { color: muted ? colors.onSurfaceVariant : colors.onSurface },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

export function RolePill({ label }: { label: string }) {
  return (
    <View style={[ui.rolePill, { backgroundColor: ROLE_PILL.bg }]}>
      <Text
        disableTranslation
        style={[ui.rolePillText, { color: ROLE_PILL.fg }]}
      >
        {label}
      </Text>
    </View>
  );
}

/** Small upper-case section heading used inside the setup forms. */
export function SectionLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      disableTranslation
      style={[ui.sectionLabel, { color: colors.onSurfaceVariant }]}
    >
      {children.toUpperCase()}
    </Text>
  );
}

export function SectionDivider() {
  const { colors } = useTheme();
  return (
    <View
      style={[ui.sectionDivider, { backgroundColor: colors.outlineVariant }]}
    />
  );
}

/** A label above its control, with an error or hint underneath. */
export function FormField({
  label,
  error,
  hint,
  style,
  children,
}: {
  label?: string;
  error?: string;
  hint?: string;
  style?: object;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={[ui.field, style]}>
      {label ? (
        <Text
          disableTranslation
          numberOfLines={1}
          style={[ui.fieldLabel, { color: colors.onSurface }]}
        >
          {label}
        </Text>
      ) : null}
      {children}
      {error ? (
        <Text
          disableTranslation
          style={[ui.fieldNote, { color: colors.error }]}
        >
          {i18n.t(error)}
        </Text>
      ) : hint ? (
        <Text
          disableTranslation
          style={[ui.fieldNote, { color: colors.onSurfaceVariant }]}
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function useBoxBorder(error?: boolean) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return {
    focusHandlers: {
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
    },
    border: {
      borderColor: error
        ? colors.error
        : focused
          ? colors.primary
          : colors.outline,
      borderWidth: focused || error ? 1.5 : 1,
    },
  };
}

/** Bordered text input with an optional suffix (e.g. ETB). */
export function BoxInput({
  value,
  onChangeText,
  placeholder,
  keyboardType,
  maxLength,
  suffix,
  error,
  editable = true,
  multiline = false,
  inSheet = false,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  suffix?: string;
  error?: boolean;
  editable?: boolean;
  multiline?: boolean;
  /** Inside a bottom sheet, so the sheet moves with the keyboard. */
  inSheet?: boolean;
}) {
  const { colors } = useTheme();
  const { focusHandlers, border } = useBoxBorder(error);
  const Input = inSheet ? BottomSheetTextInput : RNTextInput;
  return (
    <View
      style={[
        ui.box,
        multiline && ui.boxMultiline,
        border,
        { backgroundColor: colors.surface, opacity: editable ? 1 : 0.6 },
      ]}
    >
      <Input
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.onSurfaceVariant}
        keyboardType={keyboardType}
        maxLength={maxLength}
        editable={editable}
        {...focusHandlers}
        style={[
          ui.boxText,
          multiline && ui.boxTextMultiline,
          { color: colors.onSurface },
        ]}
      />
      {suffix ? (
        <Text
          disableTranslation
          style={[ui.suffix, { color: colors.onSurfaceVariant }]}
        >
          {suffix}
        </Text>
      ) : null}
    </View>
  );
}

/** Bordered select that opens a bottom-sheet list of options. */
export function BoxSelect({
  title,
  value,
  options,
  onChange,
  placeholder,
  error,
  disabled,
}: {
  title: string;
  value?: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const selected = options.find((option) => option.value === value);

  function open() {
    if (disabled) return;
    openBottomSheet({
      title,
      snapPoints: "auto",
      showCloseIcon: true,
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20, paddingBottom: 24 },
      },
      content: (
        <View>
          {options.map((option, index) => {
            const isSelected = option.value === value;
            return (
              <Pressable
                key={option.value || `option-${index}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                onPress={() => {
                  closeBottomSheet();
                  onChange(option.value);
                }}
                style={[
                  ui.option,
                  {
                    borderBottomColor: colors.outlineVariant,
                    borderBottomWidth:
                      index === options.length - 1
                        ? 0
                        : StyleSheet.hairlineWidth,
                    backgroundColor: isSelected
                      ? colors.primaryContainer
                      : "transparent",
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    ui.optionText,
                    {
                      color: isSelected ? colors.primary : colors.onSurface,
                      fontFamily: isSelected
                        ? "PlusJakartaSansBold"
                        : "PlusJakartaSansMedium",
                    },
                  ]}
                >
                  {i18n.t(option.label)}
                </Text>
                {isSelected ? (
                  <Check size={16} color={colors.primary} strokeWidth={2.5} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ),
    });
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={open}
      style={[
        ui.box,
        {
          backgroundColor: colors.surface,
          borderColor: error ? colors.error : colors.outline,
          borderWidth: error ? 1.5 : 1,
          opacity: disabled ? 0.6 : 1,
        },
      ]}
    >
      <Text
        disableTranslation
        numberOfLines={1}
        style={[
          ui.boxText,
          { color: selected ? colors.onSurface : colors.onSurfaceVariant },
        ]}
      >
        {selected ? i18n.t(selected.label) : (placeholder ?? "")}
      </Text>
      <ChevronDown size={16} color={colors.onSurface} />
    </Pressable>
  );
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Bordered "HH:mm" time box with a clock icon; opens the time picker. */
export function BoxTime({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  error?: boolean;
}) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const match = /^(\d{2}):(\d{2})$/.exec(value ?? "");
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => setVisible(true)}
        style={[
          ui.box,
          ui.timeBox,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.error : colors.outline,
            borderWidth: error ? 1.5 : 1,
          },
        ]}
      >
        <Clock size={17} color={colors.onSurfaceVariant} />
        <Text
          disableTranslation
          style={[
            ui.boxText,
            { color: value ? colors.onSurface : colors.onSurfaceVariant },
          ]}
        >
          {value || tr(en.edir.timefieldtsx.chooseTime)}
        </Text>
      </Pressable>
      <TimePickerModal
        locale="en"
        visible={visible}
        hours={match ? Number(match[1]) : 9}
        minutes={match ? Number(match[2]) : 0}
        use24HourClock
        onDismiss={() => setVisible(false)}
        onConfirm={(time) => {
          setVisible(false);
          onChange(`${pad(time.hours)}:${pad(time.minutes)}`);
        }}
      />
    </>
  );
}

const isoDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Bordered "YYYY-MM-DD" date box with a calendar icon; opens the date picker. */
export function BoxDate({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  error?: boolean;
}) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => setVisible(true)}
        style={[
          ui.box,
          ui.timeBox,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.error : colors.outline,
            borderWidth: error ? 1.5 : 1,
          },
        ]}
      >
        <CalendarDays size={17} color={colors.onSurfaceVariant} />
        <Text
          disableTranslation
          style={[
            ui.boxText,
            { color: value ? colors.onSurface : colors.onSurfaceVariant },
          ]}
        >
          {value || tr(en.edir.datefieldtsx.chooseDate)}
        </Text>
      </Pressable>
      <DatePickerModal
        locale="en"
        mode="single"
        visible={visible}
        date={value ? new Date(`${value}T12:00:00`) : undefined}
        onDismiss={() => setVisible(false)}
        onConfirm={({ date }) => {
          setVisible(false);
          if (date) onChange(isoDate(date));
        }}
      />
    </>
  );
}

/** Single-choice chips that wrap onto several lines. */
export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value?: T;
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={ui.chipGroup}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            style={[
              ui.chip,
              selected
                ? {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  }
                : {
                    backgroundColor: colors.surface,
                    borderColor: colors.outline,
                  },
            ]}
          >
            <Text
              disableTranslation
              style={[
                ui.chipText,
                { color: selected ? colors.onPrimary : colors.onSurface },
              ]}
            >
              {i18n.t(option.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A switch with its label, either on its own card or flat inside another card. */
export function SwitchRow({
  label,
  value,
  onChange,
  flat = false,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  flat?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        ui.switchRow,
        !flat && [
          ui.switchCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ],
      ]}
    >
      <Text
        disableTranslation
        style={[
          flat ? ui.switchLabelFlat : ui.switchLabel,
          { color: flat ? colors.onSurfaceVariant : colors.onSurface },
        ]}
      >
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        color={colors.primary}
      />
    </View>
  );
}

/** Full-width outlined "+ Add …" button. */
export function AddButton({
  label,
  onPress,
  disabled,
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      android_ripple={{ color: "rgba(0,0,0,0.06)" }}
      style={[
        ui.addButton,
        {
          borderColor: colors.outlineVariant,
          backgroundColor: colors.surface,
          opacity: disabled ? 0.6 : 1,
        },
      ]}
    >
      {icon}
      <Text disableTranslation style={[ui.addLabel, { color: colors.primary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export const ui = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 4,
  },
  cardCopy: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  cardDescription: { fontSize: scale(11), lineHeight: scale(16) },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 14,
    height: 34,
    overflow: "hidden",
  },
  editLabel: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 10,
  },
  rowLabel: { flexShrink: 1, fontSize: scale(12) },
  rowValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  rolePill: {
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  rolePillText: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  sectionLabel: {
    fontSize: scale(10.5),
    letterSpacing: 1,
    fontFamily: "PlusJakartaSansBold",
  },
  sectionDivider: { height: 1, marginVertical: 4 },
  field: { flex: 1, minWidth: 0, gap: 6 },
  fieldLabel: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  fieldNote: { fontSize: scale(10.5) },
  box: {
    minHeight: 46,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  boxText: {
    flex: 1,
    fontSize: scale(13),
    fontFamily: "PlusJakartaSans",
    paddingVertical: 0,
  },
  boxMultiline: {
    alignItems: "flex-start",
    minHeight: 70,
    paddingVertical: 10,
  },
  boxTextMultiline: { minHeight: 50 },
  chipGroup: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 12,
    height: 32,
    justifyContent: "center",
  },
  chipText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
  suffix: { fontSize: scale(11), fontFamily: "PlusJakartaSansMedium" },
  timeBox: { gap: 10 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  optionText: { fontSize: scale(13) },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  switchCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  switchLabel: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  switchLabelFlat: { fontSize: scale(11) },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 46,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  addLabel: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
});
