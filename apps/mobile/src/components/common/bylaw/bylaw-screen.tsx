import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import { Pill, type Tone } from "@/src/components/ui/design-kit";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  BookOpen,
  Check,
  ChevronDown,
  Pencil,
  ScrollText,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  useBylawVersionComparison,
  useBylawVersions,
  useCurrentBylaw,
  type BylawScope,
} from "./bylaw-data";
import type { BylawFormMode } from "./bylaw-form-screen";
import {
  bylawFormRoute,
  formatBylawDate,
  parseArticleBody,
  parsePreamble,
  type BylawArticle,
  type BylawChangeKind,
  type BylawDocument,
  type BylawVersionItem,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

function openForm(scope: BylawScope, mode: BylawFormMode, articleId?: string) {
  router.push({
    pathname: bylawFormRoute(scope.product),
    params: articleId ? { mode, articleId } : { mode },
  } as Href);
}

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

const CHANGE_TAG: Record<
  "removed" | "modified" | "new",
  { tone: Tone; label: string }
> = {
  removed: { tone: "danger", label: en.common.removed },
  modified: { tone: "warning", label: en.common.amended },
  new: { tone: "success", label: en.common.new },
};

function ArticleCard({
  article,
  change,
  onEdit,
}: {
  article: Pick<BylawArticle, "articleNumber" | "title" | "body">;
  change?: BylawChangeKind | "new" | null;
  onEdit?: () => void;
}) {
  const { colors } = useTheme();
  const subs = parseArticleBody(article.body);
  const removed = change === "removed";
  const tag =
    change === "removed" || change === "modified" || change === "new"
      ? CHANGE_TAG[change]
      : null;

  return (
    <View
      style={[
        styles.card,
        removed
          ? {
              backgroundColor: colors.background,
              borderColor: colors.outline,
              borderStyle: "dashed",
            }
          : {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
      ]}
    >
      <View style={styles.articleHead}>
        <View
          style={[
            styles.artPill,
            {
              backgroundColor: removed
                ? colors.surfaceVariant
                : colors.primaryContainer,
            },
          ]}
        >
          <Text
            disableTranslation
            style={[
              styles.artPillText,
              { color: removed ? colors.onSurfaceVariant : colors.primary },
            ]}
          >
            {tr(en.bylaws.artShort, { number: article.articleNumber })}
          </Text>
        </View>
        <Text
          disableTranslation
          style={[
            styles.articleTitle,
            { color: removed ? colors.onSurfaceVariant : colors.onSurface },
            removed && styles.strike,
          ]}
        >
          {article.title}
        </Text>
        {tag ? <Pill label={tr(tag.label)} tone={tag.tone} /> : null}
        <View style={styles.grow} />
        {onEdit ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={onEdit}
            style={styles.editLink}
          >
            <Pencil size={14} color={colors.primary} />
            <Text
              disableTranslation
              style={[styles.editText, { color: colors.primary }]}
            >
              {tr(en.common.edit)}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {removed ? (
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {tr(en.bylaws.removedInNextVersion)}
        </Text>
      ) : null}

      {subs.length === 0 && change !== "new" && !removed ? (
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          {tr(en.bylaws.noSubArticles)}
        </Text>
      ) : null}

      {subs.map((sub) => (
        <View key={sub.number} style={[styles.sub, removed && styles.faded]}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurface }]}
          >
            <Text disableTranslation style={styles.bold}>
              {sub.number}{" "}
            </Text>
            {sub.text}
          </Text>
          {sub.points.map((point) => (
            <Text
              key={point.letter}
              disableTranslation
              style={[
                styles.body,
                styles.point,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {point.letter}. {point.text}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function versionTitle(version: BylawVersionItem | BylawDocument) {
  return tr(en.bylaws.versionN, { number: version.versionNumber });
}

function VersionSheet({
  versions,
  currentVersionId,
  selectedVersionId,
  onSelect,
}: {
  versions: BylawVersionItem[];
  currentVersionId: string;
  selectedVersionId: string;
  onSelect: (versionId: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.sheet}>
      {versions.map((version, index) => {
        const selected = version.versionId === selectedVersionId;
        const to =
          index === 0
            ? tr(en.bylaws.present)
            : formatBylawDate(versions[index - 1]?.effectiveFrom ?? null);
        return (
          <Pressable
            key={version.versionId}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onSelect(version.versionId)}
            style={[
              styles.sheetRow,
              {
                borderColor: selected ? colors.primary : colors.outlineVariant,
                backgroundColor: selected
                  ? colors.secondaryContainer
                  : colors.surface,
              },
            ]}
          >
            <View style={styles.grow}>
              <View style={styles.sheetTitleRow}>
                <Text
                  disableTranslation
                  style={[styles.sheetTitle, { color: colors.onSurface }]}
                >
                  {versionTitle(version)}
                </Text>
                {version.versionId === currentVersionId ? (
                  <Pill label={tr(en.bylaws.currentVersion)} tone="success" />
                ) : null}
              </View>
              <Text
                disableTranslation
                style={[styles.caption, { color: colors.onSurfaceVariant }]}
              >
                {tr(en.bylaws.versionRange, {
                  from: formatBylawDate(version.effectiveFrom),
                  to,
                })}
              </Text>
            </View>
            {selected ? <Check size={18} color={colors.primary} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function VersionSelector({
  version,
  canChoose,
  onPress,
}: {
  version: BylawVersionItem | BylawDocument;
  canChoose: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={canChoose ? "button" : undefined}
      accessibilityLabel={tr(en.bylaws.chooseVersion)}
      disabled={!canChoose}
      onPress={onPress}
      style={[
        styles.versionBox,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      <ScrollText size={18} color={colors.primary} />
      <Text
        disableTranslation
        style={[styles.versionTitle, { color: colors.onSurface }]}
      >
        {versionTitle(version)}
      </Text>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.versionMeta, { color: colors.onSurfaceVariant }]}
      >
        {tr(en.bylaws.effectiveShort, {
          date: formatBylawDate(version.effectiveFrom),
        })}
      </Text>
      {canChoose ? (
        <ChevronDown size={18} color={colors.onSurfaceVariant} />
      ) : null}
    </Pressable>
  );
}

// Shared bylaw document screen for the Edir and Equb workspaces.
export function BylawScreen({
  scope,
  canRead,
  canManage,
}: {
  scope: BylawScope;
  canRead: boolean;
  canManage: boolean;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const current = useCurrentBylaw(scope, canRead);
  const document = current.data ?? null;
  const versionsQuery = useBylawVersions(scope, canRead && Boolean(document));
  const versions = useMemo(
    () => versionsQuery.data ?? [],
    [versionsQuery.data],
  );
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    null,
  );

  // Viewing an older version only when one other than the current is chosen.
  const pastVersionId =
    document && selectedVersionId && selectedVersionId !== document.versionId
      ? selectedVersionId
      : null;
  const pastIndex = pastVersionId
    ? versions.findIndex((version) => version.versionId === pastVersionId)
    : -1;
  const nextVersionId =
    pastIndex > 0 ? (versions[pastIndex - 1]?.versionId ?? null) : null;
  const comparison = useBylawVersionComparison(
    scope,
    pastVersionId,
    nextVersionId,
  );

  const viewingCurrent = !pastVersionId;
  const display = viewingCurrent
    ? document
    : (comparison.data?.version ?? null);
  const changes = viewingCurrent ? [] : (comparison.data?.changes ?? []);
  const nextArticles = viewingCurrent
    ? []
    : (comparison.data?.nextArticles ?? []);
  const changeFor = (articleNumber: string) =>
    changes.find((change) => change.articleNumber === articleNumber)?.change ??
    null;
  const addedInNext = changes.filter((change) => change.change === "added");
  const editable = viewingCurrent && canManage;

  const refreshing =
    (current.isRefetching || versionsQuery.isRefetching) && !current.isLoading;
  const refresh = () => {
    void current.refetch();
    if (document) void versionsQuery.refetch();
  };

  if (!canRead) {
    return (
      <WorkspaceMessage
        title={translateKey(en.bylaws.bylawsUnavailable)}
        description={translateKey(
          en.bylaws.youDoNotHavePermissionToViewThisOrganizationsBylaws,
        )}
      />
    );
  }

  if (current.isLoading) {
    return <WorkspaceLoading label={translateKey(en.bylaws.loadingBylaws)} />;
  }

  if (current.error) {
    return (
      <WorkspaceMessage
        title={translateKey(en.bylaws.bylawsUnavailable)}
        description={translateKey(
          en.bylaws.weCouldNotLoadTheBylawsCheckYourConnectionAndTryAgain,
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void current.refetch()}
            loading={current.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  if (!document) {
    return (
      <ScrollView
        contentContainerStyle={styles.emptyContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        <View style={styles.empty}>
          <BookOpen size={scale(34)} color={colors.onSurfaceVariant} />
          <Text
            disableTranslation
            style={[styles.documentTitle, { color: colors.onSurface }]}
          >
            {translateKey(en.bylaws.noBylawsPublished)}
          </Text>
          <Text
            disableTranslation
            style={[
              styles.body,
              styles.centered,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {canManage
              ? translateKey(
                  en.bylaws
                    .publishYourOrganizationsRulesSoMembersCanReadThemHere,
                )
              : translateKey(
                  en.bylaws
                    .yourOrganizationsBylawsWillAppearHereOnceTheyArePublished,
                )}
          </Text>
          {canManage ? (
            <Button
              title={translateKey(en.bylaws.addBylaws)}
              onPress={() => openForm(scope, "create")}
              style={styles.emptyButton}
            />
          ) : null}
        </View>
      </ScrollView>
    );
  }

  const preamble = parsePreamble(display?.preamble);
  const shownVersion =
    versions.find(
      (version) =>
        version.versionId === (selectedVersionId ?? document.versionId),
    ) ?? document;
  const chooseVersion = () =>
    openBottomSheet({
      title: tr(en.bylaws.chooseVersion),
      snapPoints: "auto",
      containerStyle: { header: { paddingHorizontal: 16 } },
      children: (
        <VersionSheet
          versions={versions}
          currentVersionId={document.versionId}
          selectedVersionId={selectedVersionId ?? document.versionId}
          onSelect={(versionId) => {
            setSelectedVersionId(
              versionId === document.versionId ? null : versionId,
            );
            closeBottomSheet();
          }}
        />
      ),
    });

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <VersionSelector
        version={shownVersion}
        canChoose={versions.length > 1}
        onPress={chooseVersion}
      />

      {!viewingCurrent && comparison.isLoading ? (
        <WorkspaceLoading label={translateKey(en.bylaws.loadingVersion)} />
      ) : !viewingCurrent && comparison.error ? (
        <WorkspaceMessage
          title={translateKey(en.bylaws.versionUnavailable)}
          description={translateKey(en.bylaws.weCouldNotLoadThisVersion)}
          action={
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => void comparison.refetch()}
              loading={comparison.isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          }
        />
      ) : (
        <>
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <View style={styles.documentHead}>
              <Text
                disableTranslation
                style={[styles.eyebrow, { color: colors.onSurfaceVariant }]}
              >
                {tr(en.bylaws.document).toUpperCase()}
              </Text>
              {editable ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr(en.bylaws.editDocument)}
                  hitSlop={8}
                  onPress={() => openForm(scope, "document")}
                  style={styles.editLink}
                >
                  <Pencil size={14} color={colors.primary} />
                  <Text
                    disableTranslation
                    style={[styles.editText, { color: colors.primary }]}
                  >
                    {tr(en.common.edit)}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <Text
              disableTranslation
              style={[styles.documentTitle, { color: colors.onSurface }]}
            >
              {display?.title ?? document.title}
            </Text>
            {preamble ? (
              <Text
                disableTranslation
                style={[styles.preamble, { color: colors.onSurfaceVariant }]}
              >
                {preamble}
              </Text>
            ) : null}
          </View>

          {(display?.articles ?? []).map((article) => (
            <ArticleCard
              key={article.articleId}
              article={article}
              change={changeFor(article.articleNumber)}
              onEdit={
                editable
                  ? () => openForm(scope, "edit", article.articleId)
                  : undefined
              }
            />
          ))}

          {addedInNext.map((change) => {
            const full = nextArticles.find(
              (article) => article.articleNumber === change.articleNumber,
            );
            return (
              <ArticleCard
                key={`new-${change.articleNumber}`}
                article={{
                  articleNumber: change.articleNumber,
                  title: change.title,
                  body: full?.body ?? {},
                }}
                change="new"
              />
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 12,
    paddingBottom: 24,
    gap: 8,
  },
  emptyContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },
  empty: {
    alignItems: "center",
    gap: 10,
  },
  emptyButton: {
    marginTop: 8,
    marginBottom: 0,
  },
  versionBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 42,
  },
  versionTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  versionMeta: { flex: 1, fontSize: scale(10.5) },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 6,
  },
  documentHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  eyebrow: {
    fontSize: scale(9.5),
    letterSpacing: 1,
    fontFamily: "PlusJakartaSansBold",
  },
  documentTitle: {
    fontSize: scale(13),
    lineHeight: scale(18),
    fontFamily: "PlusJakartaSansBold",
  },
  preamble: {
    fontSize: scale(11),
    lineHeight: scale(17),
  },
  articleHead: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  artPill: {
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  artPillText: { fontSize: scale(10), fontFamily: "PlusJakartaSansBold" },
  articleTitle: {
    flexShrink: 1,
    fontSize: scale(12.5),
    lineHeight: scale(18),
    fontFamily: "PlusJakartaSansBold",
  },
  grow: { flex: 1 },
  editLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  editText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  strike: {
    textDecorationLine: "line-through",
  },
  faded: { opacity: 0.6 },
  sub: {
    gap: 2,
  },
  point: {
    paddingLeft: 14,
  },
  body: {
    fontSize: scale(11.5),
    lineHeight: scale(18),
  },
  caption: { fontSize: scale(10.5) },
  bold: {
    fontFamily: "PlusJakartaSansBold",
  },
  centered: {
    textAlign: "center",
  },
  sheet: { gap: 8, paddingHorizontal: 16, paddingBottom: 24 },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  sheetTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sheetTitle: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
});
