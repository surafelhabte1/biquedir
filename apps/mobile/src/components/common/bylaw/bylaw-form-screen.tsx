import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Index as Header } from "@/src/components/common/header";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import {
  BoxDate,
  BoxInput,
  FormField,
} from "@/src/components/equb/setup/setup-ui";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useTenantStore } from "@/src/store/tenant.store";
import Toast from "@/src/utils/toast";
import { router } from "expo-router";
import { Trash2, X } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { AddArticleButton, ArticleEditor } from "./bylaw-article-fields";
import { DeleteBylawsDialog, randomPhrase } from "./delete-bylaws-dialog";
import {
  useCurrentBylaw,
  useInvalidateBylaw,
  type BylawScope,
} from "./bylaw-data";
import {
  articleToDraft,
  bylawBasePath,
  draftSubsToBody,
  emptyDraftArticle,
  renumberSubs,
  todayDate,
  parsePreamble,
  type BylawArticle,
  type BylawDocument,
  type DraftArticle,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

export type BylawFormMode = "create" | "add" | "edit" | "document";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

function Shell({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title={title} showBackIcon />
      {children}
    </View>
  );
}

/** Close (X) header, scrollable body and a pinned primary button. */
function FormLayout({
  title,
  buttonTitle,
  saving,
  onSubmit,
  footerExtra,
  children,
}: {
  title: string;
  buttonTitle: string;
  saving: boolean;
  onSubmit: () => void;
  footerExtra?: ReactNode;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={title}
        showBackIcon
        backIcon={() => <X size={22} color={colors.onPrimary} />}
      />
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <Button
            title={buttonTitle}
            onPress={onSubmit}
            loading={saving}
            disabled={saving}
            style={{ marginBottom: 0 }}
          />
          {footerExtra}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const renumberArticles = (articles: DraftArticle[]) =>
  articles.map((item, index) => {
    const number = String(index + 1);
    return { ...item, number, subs: renumberSubs(number, item.subs) };
  });

function CreateBylawForm({
  scope,
  onDone,
}: {
  scope: BylawScope;
  onDone: () => Promise<void>;
}) {
  const isEdir = scope.product === "edir";
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [title, setTitle] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(todayDate());
  const [preamble, setPreamble] = useState("");
  const [articles, setArticles] = useState<DraftArticle[]>([
    emptyDraftArticle("1"),
  ]);

  const titleError =
    submitted && !title.trim()
      ? translateKey(en.bylaws.enterADocumentTitle)
      : undefined;
  const articleTitleError = (article: DraftArticle) =>
    submitted && !article.title.trim()
      ? translateKey(en.bylaws.articleTitleIsRequired)
      : undefined;

  async function publish() {
    setSubmitted(true);
    if (!title.trim() || articles.some((article) => !article.title.trim())) {
      return;
    }
    setSaving(true);
    try {
      await apiRequest(
        bylawBasePath(scope.product, scope.tenantId, scope.workspaceId),
        {
          method: "POST",
          data: {
            title: title.trim(),
            effectiveFrom: effectiveFrom || undefined,
            preamble: preamble.trim()
              ? { plainText: preamble.trim() }
              : undefined,
            articles: articles.map((article) => ({
              articleNumber: article.number,
              title: article.title.trim(),
              body: draftSubsToBody(article.subs),
            })),
          },
        },
      );
      Toast.show({
        type: "success",
        text1: translateKey(en.bylaws.bylawsPublished),
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormLayout
      title={tr(en.bylaws.addBylaws)}
      buttonTitle={tr(en.bylaws.publish)}
      saving={saving}
      onSubmit={() => void publish()}
    >
      <FormField label={tr(en.bylaws.documentTitle)} error={titleError}>
        <BoxInput
          value={title}
          onChangeText={setTitle}
          maxLength={300}
          error={Boolean(titleError)}
          placeholder={
            isEdir ? tr(en.bylaws.bylawsOfEdir) : tr(en.bylaws.bylawsOfEqub)
          }
        />
      </FormField>
      <FormField label={tr(en.bylaws.effectiveDate)}>
        <BoxDate
          label={tr(en.bylaws.effectiveDate)}
          value={effectiveFrom}
          onChange={setEffectiveFrom}
        />
      </FormField>
      {isEdir ? (
        <FormField label={tr(en.bylaws.preamble)}>
          <BoxInput
            multiline
            value={preamble}
            onChangeText={setPreamble}
            placeholder={tr(en.bylaws.preamblePlaceholder)}
          />
        </FormField>
      ) : null}

      {articles.map((article) => (
        <ArticleEditor
          key={article.id}
          article={article}
          titleError={articleTitleError(article)}
          onChange={(next) =>
            setArticles((current) =>
              current.map((item) => (item.id === article.id ? next : item)),
            )
          }
          onRemove={
            articles.length > 1
              ? () =>
                  setArticles((current) =>
                    renumberArticles(
                      current.filter((item) => item.id !== article.id),
                    ),
                  )
              : undefined
          }
        />
      ))}
      <AddArticleButton
        onPress={() =>
          setArticles((current) => [
            ...current,
            emptyDraftArticle(String(current.length + 1)),
          ])
        }
      />
    </FormLayout>
  );
}

function DocumentForm({
  scope,
  document,
  onDone,
}: {
  scope: BylawScope;
  document: BylawDocument;
  onDone: () => Promise<void>;
}) {
  const isEdir = scope.product === "edir";
  const initialPreamble = parsePreamble(document.preamble);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [title, setTitle] = useState(document.title);
  const [preamble, setPreamble] = useState(initialPreamble);
  const [deleting, setDeleting] = useState(false);
  const [phrase, setPhrase] = useState<string | null>(null);
  const { colors } = useTheme();
  const isChairperson =
    useTenantStore((state) => state.tenant?.role)?.toUpperCase() ===
    "CHAIRPERSON";
  const titleError =
    submitted && title.trim().length < 2
      ? translateKey(en.bylaws.enterADocumentTitle)
      : undefined;

  async function deleteDocument() {
    setDeleting(true);
    try {
      await apiRequest(
        bylawBasePath(scope.product, scope.tenantId, scope.workspaceId),
        { method: "DELETE" },
      );
      setPhrase(null);
      Toast.show({
        type: "success",
        text1: translateKey(en.bylaws.bylawsDeleted),
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setDeleting(false);
    }
  }

  async function save() {
    setSubmitted(true);
    if (title.trim().length < 2) return;
    const preambleChanged =
      isEdir && preamble.trim() !== initialPreamble.trim();
    setSaving(true);
    try {
      await apiRequest(
        `${bylawBasePath(scope.product, scope.tenantId, scope.workspaceId)}/preamble`,
        {
          method: "PATCH",
          data: {
            title: title.trim(),
            ...(preambleChanged
              ? {
                  preamble: preamble.trim()
                    ? { plainText: preamble.trim() }
                    : null,
                }
              : {}),
          },
        },
      );
      Toast.show({
        type: "success",
        text1: translateKey(en.bylaws.documentUpdated),
        text2: preambleChanged
          ? translateKey(en.bylaws.aNewBylawVersionWasCreated)
          : undefined,
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormLayout
      title={tr(en.bylaws.editDocument)}
      buttonTitle={tr(en.common.save)}
      saving={saving || deleting}
      onSubmit={() => void save()}
      footerExtra={
        isChairperson ? (
          <Pressable
            accessibilityRole="button"
            disabled={saving || deleting}
            onPress={() => setPhrase(randomPhrase())}
            style={[
              styles.deleteButton,
              {
                borderColor: colors.error,
                opacity: saving || deleting ? 0.5 : 1,
              },
            ]}
          >
            <Trash2 size={15} color={colors.error} />
            <Text
              disableTranslation
              style={[styles.deleteText, { color: colors.error }]}
            >
              {tr(en.bylaws.deleteBylaws)}
            </Text>
          </Pressable>
        ) : undefined
      }
    >
      <FormField label={tr(en.bylaws.documentTitle)} error={titleError}>
        <BoxInput
          value={title}
          onChangeText={setTitle}
          maxLength={200}
          error={Boolean(titleError)}
        />
      </FormField>
      {isEdir ? (
        <FormField
          label={tr(en.bylaws.preamble)}
          hint={tr(en.bylaws.preambleChangeCreatesVersion)}
        >
          <BoxInput
            multiline
            value={preamble}
            onChangeText={setPreamble}
            placeholder={tr(en.bylaws.preamblePlaceholder)}
          />
        </FormField>
      ) : null}
      <DeleteBylawsDialog
        visible={phrase !== null}
        phrase={phrase ?? ""}
        loading={deleting}
        onCancel={() => setPhrase(null)}
        onConfirm={() => void deleteDocument()}
      />
    </FormLayout>
  );
}

function ArticleForm({
  scope,
  article,
  nextNumber,
  canRemove,
  onDone,
}: {
  scope: BylawScope;
  article?: BylawArticle;
  nextNumber: string;
  canRemove: boolean;
  onDone: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [draft, setDraft] = useState<DraftArticle>(() =>
    article ? articleToDraft(article) : emptyDraftArticle(nextNumber),
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const base = bylawBasePath(scope.product, scope.tenantId, scope.workspaceId);
  const isEdit = Boolean(article);
  const titleError =
    submitted && !draft.title.trim()
      ? translateKey(en.bylaws.articleTitleIsRequired)
      : undefined;

  async function save() {
    setSubmitted(true);
    if (!draft.title.trim()) return;
    setSaving(true);
    try {
      if (article) {
        await apiRequest(
          `${base}/articles/${encodeURIComponent(article.articleId)}`,
          {
            method: "PATCH",
            data: {
              title: draft.title.trim(),
              body: draftSubsToBody(draft.subs),
            },
          },
        );
      } else {
        await apiRequest(`${base}/articles`, {
          method: "POST",
          data: {
            articleNumber: draft.number,
            title: draft.title.trim(),
            body: draftSubsToBody(draft.subs),
          },
        });
      }
      Toast.show({
        type: "success",
        text1: isEdit
          ? translateKey(en.bylaws.articleUpdated)
          : translateKey(en.bylaws.articleAdded),
        text2: translateKey(en.bylaws.aNewBylawVersionWasCreated),
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!article) return;
    setSaving(true);
    try {
      await apiRequest(
        `${base}/articles/${encodeURIComponent(article.articleId)}`,
        { method: "DELETE" },
      );
      Toast.show({
        type: "success",
        text1: translateKey(en.bylaws.articleRemoved),
        text2: translateKey(en.bylaws.aNewBylawVersionWasCreated),
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  function confirmRemove() {
    if (!article) return;
    openConfirmationModal({
      title: translateKey(en.bylaws.removeArticleConfirm),
      content: `${translateKey(en.bylaws.removeArticle)} ${article.articleNumber}: ${article.title}? ${translateKey(en.bylaws.thiscreatesANewVersionTheArticleStaysVisibleInPreviousVersions)}`,
      okButtonText: translateKey(en.common.remove),
      cancelButtonText: translateKey(en.common.cancel),
      onOk: () => void remove(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  return (
    <FormLayout
      title={tr(isEdit ? en.bylaws.editArticleN : en.bylaws.addArticleN, {
        number: draft.number,
      })}
      buttonTitle={isEdit ? tr(en.common.save) : tr(en.bylaws.addArticle)}
      saving={saving}
      onSubmit={() => void save()}
    >
      <ArticleEditor
        article={draft}
        onChange={setDraft}
        titleError={titleError}
        onRemove={isEdit && canRemove && !saving ? confirmRemove : undefined}
      />
    </FormLayout>
  );
}

// Shared create / add / edit form for the Edir and Equb bylaw screens.
export function BylawFormScreen({
  scope,
  mode,
  articleId,
  canManage,
}: {
  scope: BylawScope;
  mode: BylawFormMode;
  articleId?: string;
  canManage: boolean;
}) {
  const current = useCurrentBylaw(scope, canManage);
  const invalidate = useInvalidateBylaw(scope);
  const done = async () => {
    await invalidate();
    router.back();
  };

  if (!canManage) {
    return (
      <Shell title={translateKey(en.common.bylaw)}>
        <WorkspaceMessage
          title={translateKey(en.common.notAllowed)}
          description={translateKey(
            en.bylaws.youDoNotHavePermissionToManageThisOrganizationsBylaws,
          )}
        />
      </Shell>
    );
  }

  if (current.isLoading) {
    return (
      <Shell title={translateKey(en.common.bylaw)}>
        <WorkspaceLoading label={translateKey(en.bylaws.loadingBylaws)} />
      </Shell>
    );
  }

  const document = current.data ?? null;

  if (mode === "create" || (mode === "add" && !document)) {
    if (document) {
      return (
        <Shell title={translateKey(en.common.bylaw)}>
          <WorkspaceMessage
            title={translateKey(en.bylaws.bylawsAlreadyPublished)}
            description={translateKey(
              en.bylaws.addOrEditIndividualArticlesFromTheBylawDocumentInstead,
            )}
          />
        </Shell>
      );
    }
    return <CreateBylawForm scope={scope} onDone={done} />;
  }

  if (mode === "document" && document) {
    return <DocumentForm scope={scope} document={document} onDone={done} />;
  }

  const articles = document?.articles ?? [];
  const article =
    mode === "edit"
      ? articles.find((item) => item.articleId === articleId)
      : undefined;

  if (!document || (mode === "edit" && !article)) {
    return (
      <Shell title={translateKey(en.common.bylaw)}>
        <WorkspaceMessage
          title={translateKey(en.bylaws.articleUnavailable)}
          description={translateKey(
            en.bylaws
              .thisBylawArticleCouldNotBeFoundItMayHaveBeenChangedInANewerVersion,
          )}
        />
      </Shell>
    );
  }

  return (
    <ArticleForm
      scope={scope}
      article={article}
      nextNumber={String(articles.length + 1)}
      canRemove={articles.length > 1}
      onDone={done}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    height: 42,
  },
  deleteText: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  content: { padding: 12, paddingBottom: 16, gap: 8 },
  footer: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    borderTopWidth: 1,
    gap: 8,
  },
});
