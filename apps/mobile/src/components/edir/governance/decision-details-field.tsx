import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { useRef, useState, type RefObject } from "react";
import { StyleSheet, View } from "react-native";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Underline,
} from "lucide-react-native";
import {
  EnrichedTextInput,
  type EnrichedTextInputInstance,
  type OnChangeStateEvent,
} from "react-native-enriched-html";
import { HelperText, IconButton, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

const formats = [
  { state: "bold", method: "toggleBold", Icon: Bold, label: "bold" },
  { state: "italic", method: "toggleItalic", Icon: Italic, label: "italic" },
  {
    state: "underline",
    method: "toggleUnderline",
    Icon: Underline,
    label: "underline",
  },
  {
    state: "unorderedList",
    method: "toggleUnorderedList",
    Icon: List,
    label: "bulletList",
  },
  {
    state: "orderedList",
    method: "toggleOrderedList",
    Icon: ListOrdered,
    label: "numberedList",
  },
] as const;

export function DecisionDetailsField({
  editorRef,
  value = "",
  onChangeText,
  label,
  errorMessage,
  disabled = false,
  maxLength = 10000,
  placeholder: placeholderKey,
}: {
  editorRef: RefObject<EnrichedTextInputInstance | null>;
  value?: string;
  onChangeText?: (value: string) => void;
  label: string;
  errorMessage?: string;
  disabled?: boolean;
  maxLength?: number;
  placeholder?: string;
}) {
  const { colors } = useTheme();
  const [formatting, setFormatting] = useState<OnChangeStateEvent | null>(null);
  const [focused, setFocused] = useState(false);
  const initialValue = useRef(value).current;
  const [characterCount, setCharacterCount] = useState(initialValue.length);
  const placeholder = i18n.t(placeholderKey ?? label);

  return (
    <View style={styles.field}>
      <Text disableTranslation variant="bodyMedium">
        {label}
      </Text>
      <View
        style={[
          styles.container,
          {
            borderColor: errorMessage
              ? colors.error
              : focused
                ? colors.primary
                : colors.outline,
            backgroundColor: colors.surface,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <View
          style={[styles.toolbar, { borderBottomColor: colors.outlineVariant }]}
        >
          {formats.map((format) => (
            <IconButton
              key={format.state}
              icon={({ size }) => {
                const Icon = format.Icon;
                return (
                  <Icon
                    size={size}
                    color={
                      formatting?.[format.state].isActive
                        ? colors.onPrimary
                        : colors.onSurfaceVariant
                    }
                  />
                );
              }}
              size={20}
              style={styles.formatButton}
              accessibilityLabel={translateKey(
                en.edir.governance.richText[format.label],
              )}
              accessibilityState={{
                selected: formatting?.[format.state].isActive ?? false,
              }}
              selected={formatting?.[format.state].isActive ?? false}
              mode={
                formatting?.[format.state].isActive ? "contained" : undefined
              }
              disabled={disabled || formatting?.[format.state].isBlocking}
              onPress={() => editorRef.current?.[format.method]()}
            />
          ))}
        </View>
        <EnrichedTextInput
          ref={editorRef}
          accessibilityLabel={i18n.t(label)}
          editable={!disabled}
          defaultValue={initialValue}
          placeholder={placeholder}
          placeholderTextColor={colors.onSurfaceVariant}
          selectionColor={colors.primary}
          cursorColor={colors.primary}
          style={{ ...styles.input, color: colors.onSurface }}
          onChangeText={(event) => {
            const text = event.nativeEvent.value;
            setCharacterCount(text.length);
            onChangeText?.(text);
          }}
          onChangeState={(event) => setFormatting(event.nativeEvent)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </View>
      {errorMessage ? (
        <HelperText type="error">{i18n.t(errorMessage)}</HelperText>
      ) : null}
      <Text
        disableTranslation
        variant="bodySmall"
        style={{ color: colors.onSurfaceVariant }}
      >
        {characterCount} / {maxLength}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6, marginBottom: 16 },
  container: { borderWidth: 1, borderRadius: 8, overflow: "hidden" },
  toolbar: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderBottomWidth: StyleSheet.hairlineWidth,
    padding: 4,
  },
  formatButton: { margin: 0 },
  input: { minHeight: 160, maxHeight: 280, padding: 12, fontSize: scale(16) },
});
