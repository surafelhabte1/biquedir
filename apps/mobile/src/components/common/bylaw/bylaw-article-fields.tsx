import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { Plus, Trash2, X } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { Button, IconButton, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  amLetter,
  emptyDraftArticle,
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

// Custom FormWrapper field elements. FormWrapper's Controller hands every
// element `value`, `onChangeText`, `error` and `errorMessage`, so these
// nested editors plug in the same way a TextInput does.

function FieldError({ message }: { message?: string }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <Text disableTranslation style={[styles.error, { color: colors.error }]}>
      {message}
    </Text>
  );
}

function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Button
      mode="text"
      compact
      onPress={onPress}
      icon={({ size }) => <Plus size={size} color={colors.primary} />}
      textColor={colors.primary}
      style={styles.addButton}
    >
      {label}
    </Button>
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
    <View
      style={[
        styles.subCard,
        { borderColor: colors.outlineVariant, backgroundColor: colors.surface },
      ]}
    >
      <View style={styles.row}>
        <Text
          disableTranslation
          style={[styles.number, { color: colors.onSurfaceVariant }]}
        >
          {sub.number}.
        </Text>
        <View style={styles.grow}>
          <TextArea
            label={translateKey(en.bylaws.subArticleText)}
            mode={textInputMode.OUTLINE}
            numberOfLines={2}
            value={sub.text}
            onChangeText={(text: string) => onChange({ ...sub, text })}
          />
        </View>
        <IconButton
          accessibilityLabel={`${i18n.t(translateKey(en.bylaws.removeSubArticle))} ${sub.number}`}
          icon={({ size }) => <Trash2 size={size} color={colors.error} />}
          size={18}
          onPress={onRemove}
        />
      </View>

      {sub.points.map((point) => (
        <View key={point.id} style={[styles.row, styles.pointRow]}>
          <Text
            disableTranslation
            style={[styles.number, { color: colors.onSurfaceVariant }]}
          >
            {point.letter})
          </Text>
          <View style={styles.grow}>
            <TextInput
              label={translateKey(en.bylaws.pointText)}
              mode={textInputMode.OUTLINE}
              value={point.text}
              onChangeText={(text: string) =>
                onChange({
                  ...sub,
                  points: sub.points.map((item) =>
                    item.id === point.id ? { ...item, text } : item,
                  ),
                })
              }
            />
          </View>
          <IconButton
            accessibilityLabel={`${i18n.t(translateKey(en.bylaws.removePoint))} ${point.letter}`}
            icon={({ size }) => (
              <X size={size} color={colors.onSurfaceVariant} />
            )}
            size={18}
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

      <AddButton
        label={`${i18n.t(translateKey(en.bylaws.addPoint))} (${amLetter(sub.points.length)})`}
        onPress={() =>
          onChange({
            ...sub,
            points: [...sub.points, newDraftPoint(sub.points.length)],
          })
        }
      />
    </View>
  );
}

// Editable list of sub-articles (each with lettered points) for one article.
export function SubArticlesField({
  articleNumber,
  value = [],
  onChangeText,
  errorMessage,
}: {
  articleNumber: string;
  value?: DraftSub[];
  onChangeText?: (value: DraftSub[]) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const update = (next: DraftSub[]) => onChangeText?.(next);

  return (
    <View style={styles.section}>
      <Text
        disableTranslation
        style={[styles.sectionTitle, { color: colors.onSurface }]}
      >
        {`${i18n.t(translateKey(en.bylaws.subArticles))} (${value.length})`}
      </Text>
      {value.map((sub) => (
        <SubArticleEditor
          key={sub.id}
          sub={sub}
          onChange={(next) =>
            update(value.map((item) => (item.id === sub.id ? next : item)))
          }
          onRemove={() =>
            update(
              renumberSubs(
                articleNumber,
                value.filter((item) => item.id !== sub.id),
              ),
            )
          }
        />
      ))}
      <AddButton
        label={i18n.t(translateKey(en.bylaws.addSubArticleValueValue), {
          value0: articleNumber,
          value1: value.length + 1,
        })}
        onPress={() =>
          update([...value, newDraftSub(articleNumber, value.length)])
        }
      />
      <FieldError message={errorMessage} />
    </View>
  );
}

// Editable list of whole articles - used when publishing the first version.
export function ArticlesField({
  value = [],
  onChangeText,
  errorMessage,
}: {
  value?: DraftArticle[];
  onChangeText?: (value: DraftArticle[]) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const update = (next: DraftArticle[]) => onChangeText?.(next);

  return (
    <View style={styles.section}>
      {value.map((article) => (
        <View
          key={article.id}
          style={[
            styles.articleCard,
            {
              borderColor: colors.outline,
              backgroundColor: colors.background,
            },
          ]}
        >
          <View style={styles.articleHead}>
            <Text
              disableTranslation
              style={[styles.articleNumber, { color: colors.primary }]}
            >
              {translateKey(en.bylaws.article)} {article.number}
            </Text>
            {value.length > 1 ? (
              <Button
                mode="text"
                compact
                textColor={colors.error}
                onPress={() =>
                  update(
                    value
                      .filter((item) => item.id !== article.id)
                      .map((item, index) => {
                        const number = String(index + 1);
                        return {
                          ...item,
                          number,
                          subs: renumberSubs(number, item.subs),
                        };
                      }),
                  )
                }
              >
                {i18n.t(translateKey(en.common.remove))}
              </Button>
            ) : null}
          </View>
          <TextInput
            label={translateKey(en.bylaws.articleTitle)}
            mode={textInputMode.OUTLINE}
            value={article.title}
            onChangeText={(title: string) =>
              update(
                value.map((item) =>
                  item.id === article.id ? { ...item, title } : item,
                ),
              )
            }
          />
          <SubArticlesField
            articleNumber={article.number}
            value={article.subs}
            onChangeText={(subs) =>
              update(
                value.map((item) =>
                  item.id === article.id ? { ...item, subs } : item,
                ),
              )
            }
          />
        </View>
      ))}
      <AddButton
        label={i18n.t(translateKey(en.bylaws.addArticle))}
        onPress={() =>
          update([...value, emptyDraftArticle(String(value.length + 1))])
        }
      />
      <FieldError message={errorMessage} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  articleCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  articleHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  articleNumber: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  subCard: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 4,
    paddingLeft: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  pointRow: {
    paddingLeft: 16,
  },
  number: {
    minWidth: scale(28),
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  grow: {
    flex: 1,
  },
  addButton: {
    alignSelf: "flex-start",
  },
  error: {
    fontSize: scale(11),
  },
});
