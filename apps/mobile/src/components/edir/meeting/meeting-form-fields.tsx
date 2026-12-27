import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { IconTile } from "@/src/components/ui/design-kit";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  ChevronRight,
  MessageSquareText,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from "react-native";
import { Switch, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { openMemberSelectionSheet } from "../contributions/penalty-member-selection-screen";
import { meetingTypeLabel } from "./meeting-labels";

type FieldProps<T> = {
  value?: T;
  onChangeText?: (value: T) => void;
  error?: boolean;
  errorMessage?: string;
  disabled?: boolean;
};

function FieldLabel({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <Text disableTranslation style={[f.label, { color: colors.onSurface }]}>
      {i18n.t(label)}
    </Text>
  );
}

function FieldError({ message }: { message?: string }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <Text disableTranslation style={[f.helper, { color: colors.error }]}>
      {i18n.t(message)}
    </Text>
  );
}

/** Label above a plain rounded input, with an optional leading icon. */
export function BoxTextField({
  label,
  icon: Icon,
  placeholder,
  maxLength,
  value = "",
  onChangeText,
  errorMessage,
  disabled,
}: FieldProps<string> & {
  label: string;
  icon?: LucideIcon;
  placeholder?: string;
  maxLength?: number;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={f.field}>
      <FieldLabel label={label} />
      <View
        style={[
          f.box,
          {
            backgroundColor: colors.surface,
            borderColor: errorMessage
              ? colors.error
              : focused
                ? colors.primary
                : colors.outlineVariant,
            borderWidth: errorMessage || focused ? 1.5 : 1,
          },
        ]}
      >
        {Icon ? <Icon size={18} color={colors.onSurfaceVariant} /> : null}
        <RNTextInput
          value={value}
          onChangeText={onChangeText}
          editable={!disabled}
          maxLength={maxLength}
          placeholder={placeholder ? i18n.t(placeholder) : undefined}
          placeholderTextColor={colors.onSurfaceVariant}
          accessibilityLabel={i18n.t(label)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[f.input, { color: colors.onSurface }]}
        />
      </View>
      <FieldError message={errorMessage} />
    </View>
  );
}

const meetingTypes = ["GENERAL_ASSEMBLY", "COMMITTEE", "SPECIAL", "OTHER"];

export function MeetingTypeField(
  props: FieldProps<string> & { label: string },
) {
  return (
    <PillSelectField
      {...props}
      options={meetingTypes.map((type) => ({
        value: type,
        label: meetingTypeLabel(type),
      }))}
    />
  );
}

/** Label above one horizontally scrollable row of single-select pills. */
export function PillSelectField({
  label,
  options,
  value,
  onChangeText,
  errorMessage,
  small = false,
}: FieldProps<string> & {
  label: string;
  options: { value: string; label: string }[];
  /** Smaller pills and text. */
  small?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={f.field}>
      <FieldLabel label={label} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={f.pills}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChangeText?.(option.value)}
              style={[
                f.pill,
                small && f.pillSmall,
                selected
                  ? {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                    }
                  : {
                      backgroundColor: colors.surface,
                      borderColor: colors.outlineVariant,
                    },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  f.pillText,
                  small && f.pillTextSmall,
                  { color: selected ? colors.onPrimary : colors.onSurface },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <FieldError message={errorMessage} />
    </View>
  );
}

type SelectableMember = {
  membershipId: string;
  memberNumber: string;
  memberName: string;
};

export function InvitedMembersField({
  label,
  members,
  value = [],
  onChangeText,
  errorMessage,
}: FieldProps<string[]> & { label: string; members: SelectableMember[] }) {
  const { colors } = useTheme();
  const close = () => useBottomSheetStore.getState().closeBottomSheet();
  const allSelected = members.length > 0 && value.length === members.length;
  const title = allSelected
    ? i18n.t(translateKey(en.edir.meeting.allActiveMembers), {
        count: members.length,
      })
    : value.length
      ? i18n.t(translateKey(en.edir.meeting.membersSelectedCount), {
          count: value.length,
        })
      : i18n.t(translateKey(en.edir.contributions.selectMembers));
  return (
    <View style={f.field}>
      <FieldLabel label={label} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={() =>
          openMemberSelectionSheet({
            members,
            selectedMembershipIds: value,
            onConfirm: (ids) => {
              onChangeText?.(ids);
              close();
            },
            onCancel: close,
          })
        }
        style={[
          f.card,
          {
            backgroundColor: colors.surface,
            borderColor: errorMessage ? colors.error : colors.outlineVariant,
          },
        ]}
      >
        <IconTile icon={Users} tone="primary" size={34} />
        <View style={f.cardCopy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[f.cardTitle, { color: colors.onSurface }]}
          >
            {title}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[f.cardSubtitle, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(
              translateKey(
                value.length
                  ? en.edir.contributions.reviewAndEditSelectedMembers
                  : en.edir.meeting.chooseWhoToInvite,
              ),
            )}
          </Text>
        </View>
        <ChevronRight size={20} color={colors.onSurfaceVariant} />
      </Pressable>
      <FieldError message={errorMessage} />
    </View>
  );
}

export function NotifyMembersField({
  value = false,
  onChangeText,
}: FieldProps<boolean>) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => onChangeText?.(!value)}
      style={[
        f.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <MessageSquareText size={22} color={colors.primary} />
      <View style={f.cardCopy}>
        <Text
          disableTranslation
          style={[f.cardTitle, { color: colors.onSurface }]}
        >
          {i18n.t(translateKey(en.edir.meeting.queueSmsNotifications))}
        </Text>
        <Text
          disableTranslation
          style={[f.cardSubtitle, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(translateKey(en.edir.meeting.forMembersWithPhone))}
        </Text>
      </View>
      <Switch value={value} onValueChange={(next) => onChangeText?.(next)} />
    </Pressable>
  );
}

const f = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
  helper: { fontSize: scale(10) },
  box: {
    minHeight: 44,
    borderRadius: 14,
    paddingHorizontal: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: { flex: 1, paddingVertical: 0, fontSize: scale(12.5) },
  pills: { flexDirection: "row", gap: 8 },
  pillSmall: { minHeight: 32, paddingHorizontal: 12 },
  pillTextSmall: { fontSize: scale(11) },
  pill: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    justifyContent: "center",
  },
  pillText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 16,
    padding: 11,
  },
  cardCopy: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  cardSubtitle: { fontSize: scale(10.5) },
});
