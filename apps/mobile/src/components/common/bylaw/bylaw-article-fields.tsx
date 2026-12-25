import {
  BoxInput,
  FormField,
  SectionLabel,
} from "@/src/components/equb/setup/setup-ui";
import { Text } from "@/src/components/ui/text";
import { CircleMinus, Plus, Trash2 } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  newDraftPoint,
  newDraftSub,
  renumberPoints,
  renumberSubs,
  type DraftArticle,
  type DraftSub,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

function NumberPill({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: colors.primaryContainer }]}>
      <Text
        disableTranslation
        style={[styles.pillText, { color: colors.primary }]}
      >
        {label}
      </Text>
    </View>
  );
}

function RemoveIcon({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={styles.removeIcon}
    >
      <CircleMinus size={20} color={colors.error} />
    </Pressable>
  );
}

function OutlineAction({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.outlineAction,
        { borderColor: colors.outline, backgroundColor: colors.surface },
      ]}
    >
      <Plus size={15} color={colors.onSurface} />
      <Text
        disableTranslation
        style={[styles.outlineActionText, { color: colors.onSurface }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Dashed full-width "+ Add article" button. */
export function AddArticleButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.addArticle,
        { borderColor: colors.outline, backgroundColor: colors.surface },
      ]}
    >
      <Plus size={17} color={colors.primary} />
      <Text
        disableTranslation
        style={[styles.addArticleText, { color: colors.primary }]}
      >
        {tr(en.bylaws.addArticle)}
      </Text>
    </Pressable>
  );
}

function SubArticleEditor({
  sub,
  onChange,
  onRemove,
}: {
  sub: DraftSub;
  onChange: (sub: DraftSub) => void;
  onRemove: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.sub}>
      <View style={styles.subRow}>
        <View
          style={[styles.subNumber, { backgroundColor: colors.background }]}
        >
          <Text
            disableTranslation
            style={[styles.subNumberText, { color: colors.onSurfaceVariant }]}
          >
            {sub.number}
          </Text>
        </View>
        <View style={styles.grow}>
          <BoxInput
            multiline
            value={sub.text}
            placeholder={tr(en.bylaws.subArticlePlaceholder)}
            onChangeText={(text) => onChange({ ...sub, text })}
          />
        </View>
        <RemoveIcon
          label={`${tr(en.bylaws.removeSubArticle)} ${sub.number}`}
          onPress={onRemove}
        />
      </View>

      {sub.points.map((point) => (
        <View key={point.id} style={[styles.subRow, styles.pointRow]}>
          <Text
            disableTranslation
            style={[styles.pointLetter, { color: colors.onSurfaceVariant }]}
          >
            {point.letter}.
          </Text>
          <View style={styles.grow}>
            <BoxInput
              value={point.text}
              placeholder={tr(en.bylaws.pointText)}
              onChangeText={(text) =>
                onChange({
                  ...sub,
                  points: sub.points.map((item) =>
                    item.id === point.id ? { ...item, text } : item,
                  ),
                })
              }
            />
          </View>
          <RemoveIcon
            label={`${tr(en.bylaws.removePoint)} ${point.letter}`}
            onPress={() =>
              onChange({
                ...sub,
                points: renumberPoints(
                  sub.points.filter((item) => item.id !== point.id),
                ),
              })
            }
          />
        </View>
      ))}
    </View>
  );
}

/**
 * One article card: number pill, optional Remove link, title input and its
 * sub-articles with lettered points. "Add point" adds to the last sub-article.
 */
export function ArticleEditor({
  article,
  onChange,
  onRemove,
  titleError,
}: {
  article: DraftArticle;
  onChange: (article: DraftArticle) => void;
  onRemove?: () => void;
  titleError?: string;
}) {
  const { colors } = useTheme();
  const subs = article.subs;
  const lastSub = subs[subs.length - 1];
  const setSubs = (next: DraftSub[]) => onChange({ ...article, subs: next });

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.cardHead}>
        <NumberPill
          label={tr(en.bylaws.articleN, { number: article.number })}
        />
        {onRemove ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={onRemove}
            style={styles.removeLink}
          >
            <Trash2 size={15} color={colors.error} />
            <Text
              disableTranslation
              style={[styles.removeLinkText, { color: colors.error }]}
            >
              {tr(en.bylaws.removeArticleShort)}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <FormField label={tr(en.bylaws.articleTitle)} error={titleError}>
        <BoxInput
          value={article.title}
          maxLength={300}
          error={Boolean(titleError)}
          placeholder={tr(en.bylaws.articleTitlePlaceholder)}
          onChangeText={(title) => onChange({ ...article, title })}
        />
      </FormField>

      <View style={styles.subsSection}>
        <SectionLabel>{tr(en.bylaws.subArticles)}</SectionLabel>
        {subs.map((sub) => (
          <SubArticleEditor
            key={sub.id}
            sub={sub}
            onChange={(next) =>
              setSubs(subs.map((item) => (item.id === sub.id ? next : item)))
            }
            onRemove={() =>
              setSubs(
                renumberSubs(
                  article.number,
                  subs.filter((item) => item.id !== sub.id),
                ),
              )
            }
          />
        ))}
      </View>

      <View style={styles.actions}>
        {lastSub ? (
          <OutlineAction
            label={tr(en.bylaws.addPoint)}
            onPress={() =>
              setSubs(
                subs.map((item) =>
                  item.id === lastSub.id
                    ? {
                        ...item,
                        points: [
                          ...item.points,
                          newDraftPoint(item.points.length),
                        ],
                      }
                    : item,
                ),
              )
            }
          />
        ) : null}
        <OutlineAction
          label={tr(en.bylaws.addSubArticleN, {
            number: `${article.number}.${subs.length + 1}`,
          })}
          onPress={() =>
            setSubs([...subs, newDraftSub(article.number, subs.length)])
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pill: {
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pillText: { fontSize: scale(10), fontFamily: "PlusJakartaSansBold" },
  removeLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  removeLinkText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  subsSection: { gap: 6 },
  sub: { gap: 6 },
  subRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  subNumber: {
    alignSelf: "flex-start",
    marginTop: 10,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  subNumberText: { fontSize: scale(9.5), fontFamily: "PlusJakartaSansBold" },
  pointRow: { paddingLeft: scale(30) },
  pointLetter: {
    minWidth: scale(14),
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansMedium",
  },
  grow: { flex: 1, minWidth: 0 },
  removeIcon: { padding: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  outlineAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 10,
    height: 30,
  },
  outlineActionText: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
  },
  addArticle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    height: 42,
  },
  addArticleText: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
});
