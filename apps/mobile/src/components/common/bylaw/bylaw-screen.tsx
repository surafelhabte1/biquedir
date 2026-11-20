import { StaticSelect } from "@/src/components/common/static-select";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import { BookOpen, Pencil, Plus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Button as PaperButton, useTheme } from "react-native-paper";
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
  type BylawVersionItem,
} from "./types";

function openForm(scope: BylawScope, mode: BylawFormMode, articleId?: string) {
  router.push({
    pathname: bylawFormRoute(scope.product),
    params: articleId ? { mode, articleId } : { mode },
  } as Href);
}

function ChangeTag({ kind }: { kind: BylawChangeKind | "new" }) {
  const { colors } = useTheme();
  const tone =
    kind === "removed"
      ? { bg: colors.errorContainer, fg: colors.onErrorContainer, label: "Removed" }
      : kind === "modified"
        ? { bg: colors.tertiaryContainer, fg: colors.onTertiaryContainer, label: "Amended" }
        : { bg: colors.secondaryContainer, fg: colors.onSecondaryContainer, label: "New" };
  return (
    <View style={[styles.tag, { backgroundColor: tone.bg }]}>
      <Text disableTranslation style={[styles.tagText, { color: tone.fg }]}>
        {tone.label}
      </Text>
    </View>
  );
}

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
  const borderColor =
    change === "removed"
      ? colors.error
      : change === "modified"
        ? colors.tertiary
        : change === "new"
          ? colors.primary
          : colors.outline;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor,
          opacity: removed ? 0.7 : 1,
          borderStyle: change === "new" ? "dashed" : "solid",
        },
      ]}
    >
      <View style={styles.articleHead}>
        <Text
          disableTranslation
          style={[
            styles.articleTitle,
            { color: colors.onSurface },
            removed && styles.strike,
          ]}
        >
          <Text
            disableTranslation
            style={[styles.articleTitle, { color: colors.primary }]}
          >
            አንቀጽ {article.articleNumber}፡{" "}
          </Text>
          {article.title}
        </Text>
        {change && change !== "unchanged" && change !== "added" ? (
          <ChangeTag kind={change} />
        ) : null}
        {onEdit ? (
          <PaperButton
            mode="text"
            compact
            onPress={onEdit}
            textColor={colors.primary}
            icon={({ size }) => <Pencil size={size} color={colors.primary} />}
          >
            Edit
          </PaperButton>
        ) : null}
      </View>

      {subs.length === 0 && change !== "new" ? (
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          No sub-articles.
        </Text>
      ) : null}

      {subs.map((sub) => (
        <View key={sub.number} style={styles.sub}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurface }]}
          >
            <Text disableTranslation style={styles.bold}>
              {sub.number}.{" "}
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
              <Text disableTranslation style={styles.bold}>
                {point.letter}){" "}
              </Text>
              {point.text}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function versionLabel(
  versions: BylawVersionItem[],
  version: BylawVersionItem,
  index: number,
  currentVersionId: string,
) {
  const from = formatBylawDate(version.effectiveFrom);
  const to =
    index === 0
      ? "present"
      : formatBylawDate(versions[index - 1]?.effectiveFrom ?? null);
  const tag = version.versionId === currentVersionId ? " (Current)" : "";
  return `Version ${version.versionNumber}${tag} — ${from} – ${to}`;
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
  const current = useCurrentBylaw(scope, canRead);
  const document = current.data ?? null;
  const versionsQuery = useBylawVersions(scope, canRead && Boolean(document));
  const versions = useMemo(() => versionsQuery.data ?? [], [versionsQuery.data]);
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
  const display = viewingCurrent ? document : (comparison.data?.version ?? null);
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
        title="Bylaws unavailable"
        description="You do not have permission to view this organization's bylaws."
      />
    );
  }

  if (current.isLoading) {
    return <WorkspaceLoading label="Loading bylaws..." />;
  }

  if (current.error) {
    return (
      <WorkspaceMessage
        title="Bylaws unavailable"
        description="We could not load the bylaws. Check your connection and try again."
        action={
          <Button
            title="Try again"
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
            No bylaws published
          </Text>
          <Text
            disableTranslation
            style={[styles.body, styles.centered, { color: colors.onSurfaceVariant }]}
          >
            {canManage
              ? "Publish your organization's rules so members can read them here."
              : "Your organization's bylaws will appear here once they are published."}
          </Text>
          {canManage ? (
            <Button
              title="Add bylaws"
              onPress={() => openForm(scope, "create")}
              style={styles.emptyButton}
            />
          ) : null}
        </View>
      </ScrollView>
    );
  }

  const versionOptions = versions.map((version, index) => ({
    value: version.versionId,
    label: versionLabel(versions, version, index, document.versionId),
  }));
  const preamble = parsePreamble(display?.preamble);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.documentTitle, { color: colors.onSurface }]}
        >
          {display?.title ?? document.title}
        </Text>
        {versions.length > 1 ? (
          <StaticSelect
            label="Version"
            placeholder="Select a version"
            options={versionOptions}
            value={selectedVersionId ?? document.versionId}
            onChangeText={(versionId) =>
              setSelectedVersionId(
                versionId === document.versionId ? null : versionId,
              )
            }
          />
        ) : (
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            Version {document.versionNumber} — Effective{" "}
            {formatBylawDate(document.effectiveFrom)}
          </Text>
        )}
        {editable ? (
          <PaperButton
            mode="contained-tonal"
            onPress={() => openForm(scope, "add")}
            icon={({ size, color }) => <Plus size={size} color={color} />}
            style={styles.addArticle}
          >
            Add article
          </PaperButton>
        ) : null}
      </View>

      {!viewingCurrent && comparison.isLoading ? (
        <WorkspaceLoading label="Loading version..." />
      ) : !viewingCurrent && comparison.error ? (
        <WorkspaceMessage
          title="Version unavailable"
          description="We could not load this version."
          action={
            <Button
              title="Try again"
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
          {preamble ? (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.secondaryContainer,
                  borderColor: colors.secondaryContainer,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.articleTitle, { color: colors.onSurface }]}
              >
                መግቢያ / Preamble
              </Text>
              <Text
                disableTranslation
                style={[styles.body, { color: colors.onSurface }]}
              >
                {preamble}
              </Text>
            </View>
          ) : null}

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
    padding: 16,
    paddingBottom: 32,
    gap: 12,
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
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  documentTitle: {
    fontSize: scale(16),
    lineHeight: scale(24),
    fontFamily: "PlusJakartaSansBold",
  },
  articleHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  articleTitle: {
    flex: 1,
    fontSize: scale(13),
    lineHeight: scale(20),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  strike: {
    textDecorationLine: "line-through",
  },
  sub: {
    gap: 4,
  },
  point: {
    paddingLeft: 18,
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(20),
  },
  bold: {
    fontFamily: "PlusJakartaSansSemiBold",
  },
  centered: {
    textAlign: "center",
  },
  tag: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  tagText: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  addArticle: {
    alignSelf: "flex-start",
  },
});
