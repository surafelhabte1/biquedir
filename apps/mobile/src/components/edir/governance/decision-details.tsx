import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { EnrichedText } from "react-native-enriched-html";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export function DecisionDetails({
  text,
  fontSize = 16,
}: {
  text: string;
  fontSize?: number;
}) {
  const { colors } = useTheme();
  const htmlDocument = text.match(
    /^\s*<html(?:\s[^>]*)?>([\s\S]*)<\/html>\s*$/i,
  );
  const content = htmlDocument?.[1] ?? text;
  // Legacy decisions contain plain text. Escape it before HTML rendering so
  // literal angle brackets, ampersands and line breaks are preserved.
  const html =
    htmlDocument ||
    /^\s*<(?:p|div|h[1-6]|ul|ol|blockquote)(?:\s|>)/i.test(content)
      ? content
      : `<p>${content
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;")
          .replace(/\r\n?|\n/g, "<br>")}</p>`;

  return (
    <EnrichedText
      selectable
      style={{ color: colors.onSurface, fontSize: scale(fontSize) }}
      htmlStyle={{ a: { color: colors.primary } }}
    >
      {html}
    </EnrichedText>
  );
}

const COLLAPSED_HEIGHT = 110;

/** Rich text clipped to a few lines, with a Show more / Show less toggle. */
export function CollapsibleText({
  text,
  fontSize = 12.5,
}: {
  text: string;
  fontSize?: number;
}) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [height, setHeight] = useState(0);
  // Start over when the text itself changes.
  useEffect(() => setHeight(0), [text]);
  const overflows = height > COLLAPSED_HEIGHT + 4;
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          maxHeight: expanded || !overflows ? undefined : COLLAPSED_HEIGHT,
          overflow: "hidden",
        }}
      >
        <View
          onLayout={(event) => {
            // Only grow: clipping makes the text report a smaller height,
            // which would flip the clip off and on and make it shake.
            const next = Math.round(event.nativeEvent.layout.height);
            setHeight((current) => (next > current ? next : current));
          }}
        >
          <DecisionDetails text={text} fontSize={fontSize} />
        </View>
      </View>
      {overflows ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => setExpanded((value) => !value)}
          style={{ alignSelf: "flex-start" }}
        >
          <Text
            disableTranslation
            style={{
              fontSize: scale(12),
              fontFamily: "PlusJakartaSansBold",
              color: colors.primary,
            }}
          >
            {i18n.t(
              translateKey(expanded ? en.common.showLess : en.common.showMore),
            )}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
