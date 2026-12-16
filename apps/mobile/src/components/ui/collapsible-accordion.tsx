import { Text } from "@/src/components/ui/text";
import { ChevronDown } from "lucide-react-native";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

type CollapsibleAccordionProps = {
  title: string;
  children: ReactNode;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  accessibilityLabel?: string;
  containerStyle?: StyleProp<ViewStyle>;
  headerStyle?: StyleProp<ViewStyle>;
  titleStyle?: StyleProp<TextStyle>;
  contentStyle?: StyleProp<ViewStyle>;
};

export function CollapsibleAccordion({
  title,
  children,
  defaultExpanded = false,
  expanded,
  onExpandedChange,
  accessibilityLabel,
  containerStyle,
  headerStyle,
  titleStyle,
  contentStyle,
}: CollapsibleAccordionProps) {
  const { colors } = useTheme();
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isExpanded = expanded ?? internalExpanded;

  const toggle = () => {
    const nextExpanded = !isExpanded;
    if (expanded === undefined) setInternalExpanded(nextExpanded);
    onExpandedChange?.(nextExpanded);
  };

  return (
    <View
      style={[
        styles.container,
        { borderTopColor: colors.outline },
        containerStyle,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isExpanded }}
        accessibilityLabel={
          accessibilityLabel ??
          `${isExpanded ? "Collapse" : "Expand"} ${title}`
        }
        onPress={toggle}
        style={[styles.header, headerStyle]}
      >
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurfaceVariant }, titleStyle]}
        >
          {title}
        </Text>
        <ChevronDown
          size={18}
          color={colors.onSurfaceVariant}
          style={{
            transform: [{ rotate: isExpanded ? "180deg" : "0deg" }],
          }}
        />
      </Pressable>
      {isExpanded ? <View style={contentStyle}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  header: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: {
    fontSize: scale(12),
  },
});
