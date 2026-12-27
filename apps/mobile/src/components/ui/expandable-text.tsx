import { useState } from "react";
import {
  Pressable,
  Text as RNText,
  View,
  type StyleProp,
  type TextStyle,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { Text } from "@/src/components/ui/text";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

/** Clamped text with a See more / See less toggle, shown only when it overflows. */
export function ExpandableText({
  text,
  style,
  lines = 2,
}: {
  text: string;
  style: StyleProp<TextStyle>;
  lines?: number;
}) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  return (
    <View>
      {/* Invisible full copy, measured to know whether the clamp hides text. */}
      <RNText
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[style, { position: "absolute", left: 0, right: 0, opacity: 0 }]}
        onTextLayout={(event) =>
          setOverflows(event.nativeEvent.lines.length > lines)
        }
      >
        {text}
      </RNText>
      <Text
        disableTranslation
        numberOfLines={expanded ? undefined : lines}
        style={style}
      >
        {text}
      </Text>
      {overflows ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => setExpanded((value) => !value)}
          style={{ alignSelf: "flex-start", marginTop: 2 }}
        >
          <Text
            disableTranslation
            style={{
              color: colors.primary,
              fontSize: scale(11),
              fontFamily: "PlusJakartaSansBold",
            }}
          >
            {i18n.t(
              translateKey(expanded ? en.common.seeLess : en.common.seeMore),
            )}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
