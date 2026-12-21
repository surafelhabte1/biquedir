import { EnrichedText } from "react-native-enriched-html";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export function DecisionDetails({ text }: { text: string }) {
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
      style={{ color: colors.onSurface, fontSize: scale(16) }}
      htmlStyle={{ a: { color: colors.primary } }}
    >
      {html}
    </EnrichedText>
  );
}
