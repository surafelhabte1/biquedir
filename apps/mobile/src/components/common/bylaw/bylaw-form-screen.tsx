import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Index as Header } from "@/src/components/common/header";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { DateField } from "@/src/components/edir/date-field";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import Button, { buttonMode } from "@/src/components/ui/button";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { apiRequest } from "@/src/services/api";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { z } from "zod";
import { ArticlesField, SubArticlesField } from "./bylaw-article-fields";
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
  todayDate,
  type BylawArticle,
  type DraftArticle,
  type DraftSub,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

export type BylawFormMode = "create" | "add" | "edit";

type CreateValues = {
  title: string;
  effectiveFrom: string;
  preamble: string;
  articles: DraftArticle[];
};

type ArticleValues = {
  title: string;
  subs: DraftSub[];
};

const createSchema = z.object({
  title: z.string().trim().min(1, translateKey(en.bylaws.enterADocumentTitle)),
  effectiveFrom: z.string(),
  preamble: z.string(),
  articles: z
    .array(z.custom<DraftArticle>())
    .min(1, translateKey(en.bylaws.addAtLeastOneArticle))
    .refine(
      (articles) => articles.every((article) => article.title.trim()),
      translateKey(en.bylaws.everyArticleNeedsATitle),
    ),
});

const articleSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, translateKey(en.bylaws.articleTitleIsRequired)),
  subs: z.array(z.custom<DraftSub>()),
});

function Shell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title={title} showBackIcon />
      {children}
    </View>
  );
}

function CreateBylawForm({
  scope,
  onDone,
}: {
  scope: BylawScope;
  onDone: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const isEdir = scope.product === "edir";

  const fields: FieldConfig<CreateValues>[] = [
    {
      name: "title",
      element: TextInput,
      props: {
        label: translateKey(en.bylaws.documentTitle),
        placeholder: isEdir
          ? translateKey(en.bylaws.bylawsOfEdir)
          : translateKey(en.bylaws.bylawsOfEqub),
        mode: textInputMode.OUTLINE,
        maxLength: 300,
      },
    },
    {
      name: "effectiveFrom",
      element: DateField,
      props: { label: translateKey(en.bylaws.effectiveDate) },
    },
    ...(isEdir
      ? [
          {
            name: "preamble" as const,
            element: TextArea,
            props: {
              label: translateKey(en.bylaws.preamble),
              placeholder: translateKey(en.bylaws.preamblePlaceholder),
              mode: textInputMode.OUTLINE,
              numberOfLines: 3,
            },
          },
        ]
      : []),
    { name: "articles", element: ArticlesField },
  ];

  async function publish(values: CreateValues) {
    setSaving(true);
    try {
      await apiRequest(
        bylawBasePath(scope.product, scope.tenantId, scope.workspaceId),
        {
          method: "POST",
          data: {
            title: values.title.trim(),
            effectiveFrom: values.effectiveFrom || undefined,
            preamble: values.preamble.trim()
              ? { plainText: values.preamble.trim() }
              : undefined,
            articles: values.articles.map((article) => ({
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
    <FormWrapper<CreateValues>
      headerTitle={i18n.t(translateKey(en.bylaws.addBylaws))}
      defaultValues={{
        title: "",
        effectiveFrom: todayDate(),
        preamble: "",
        articles: [emptyDraftArticle("1")],
      }}
      schema={createSchema}
      fields={fields}
      buttonTitle={i18n.t(translateKey(en.bylaws.publish))}
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void publish(values)}
      onSuccess={() => {}}
      onError={() => {}}
    />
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
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const base = bylawBasePath(scope.product, scope.tenantId, scope.workspaceId);
  const draft = useMemo(
    () => (article ? articleToDraft(article) : emptyDraftArticle(nextNumber)),
    [article, nextNumber],
  );
  const isEdit = Boolean(article);

  const fields: FieldConfig<ArticleValues>[] = [
    {
      name: "title",
      element: TextInput,
      props: {
        label: i18n.t(translateKey(en.bylaws.articleTitle)),
        mode: textInputMode.OUTLINE,
        maxLength: 300,
      },
    },
    {
      name: "subs",
      element: SubArticlesField,
      props: { articleNumber: draft.number },
    },
  ];

  async function save(values: ArticleValues) {
    setSaving(true);
    try {
      if (article) {
        await apiRequest(
          `${base}/articles/${encodeURIComponent(article.articleId)}`,
          {
            method: "PATCH",
            data: {
              title: values.title.trim(),
              body: draftSubsToBody(values.subs),
            },
          },
        );
      } else {
        await apiRequest(`${base}/articles`, {
          method: "POST",
          data: {
            articleNumber: draft.number,
            title: values.title.trim(),
            body: draftSubsToBody(values.subs),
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
    <FormWrapper<ArticleValues>
      headerTitle={`${isEdit ? i18n.t(translateKey(en.common.edit)) : i18n.t(translateKey(en.common.add))} ${i18n.t(translateKey(en.bylaws.article))} ${draft.number}`}
      defaultValues={{ title: draft.title, subs: draft.subs }}
      schema={articleSchema}
      fields={fields}
      buttonTitle={
        isEdit
          ? i18n.t(translateKey(en.common.save))
          : i18n.t(translateKey(en.bylaws.addArticle))
      }
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      bottomElement={
        isEdit && canRemove ? (
          <Button
            title={i18n.t(translateKey(en.bylaws.removeArticle))}
            onPress={confirmRemove}
            mode={buttonMode.OUTLINE}
            tranparent
            disabled={saving}
            textColor={colors.error}
            style={{ borderColor: colors.error }}
          />
        ) : undefined
      }
    />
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

  if (mode === "create") {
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
