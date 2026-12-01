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
import { useCurrentBylaw, useInvalidateBylaw, type BylawScope } from "./bylaw-data";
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
  title: z.string().trim().min(1, "Enter a document title."),
  effectiveFrom: z.string(),
  preamble: z.string(),
  articles: z
    .array(z.custom<DraftArticle>())
    .min(1, "Add at least one article.")
    .refine(
      (articles) => articles.every((article) => article.title.trim()),
      "Every article needs a title.",
    ),
});

const articleSchema = z.object({
  title: z.string().trim().min(1, "Article title is required."),
  subs: z.array(z.custom<DraftSub>()),
});

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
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
        label: "Document title",
        placeholder: isEdir ? "የመረዳጃ እድር መተዳደሪያ ደንብ" : "የእቁብ መተዳደሪያ ደንብ",
        mode: textInputMode.OUTLINE,
        maxLength: 300,
      },
    },
    {
      name: "effectiveFrom",
      element: DateField,
      props: { label: "Effective date" },
    },
    ...(isEdir
      ? [
          {
            name: "preamble" as const,
            element: TextArea,
            props: {
              label: "መግቢያ / Preamble",
              placeholder: "እኛ በ... ክፍለ ከተማ ነዋሪ የሆንን...",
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
      await apiRequest(bylawBasePath(scope.product, scope.tenantId, scope.workspaceId), {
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
      });
      Toast.show({ type: "success", text1: "Bylaws published." });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<CreateValues>
      headerTitle="Add bylaws"
      defaultValues={{
        title: "",
        effectiveFrom: todayDate(),
        preamble: "",
        articles: [emptyDraftArticle("1")],
      }}
      schema={createSchema}
      fields={fields}
      buttonTitle="Publish"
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
        label: "Article title",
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
            data: { title: values.title.trim(), body: draftSubsToBody(values.subs) },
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
        text1: isEdit ? "Article updated." : "Article added.",
        text2: "A new bylaw version was created.",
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
        text1: "Article removed.",
        text2: "A new bylaw version was created.",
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
      title: "Remove article?",
      content: `Remove አንቀጽ ${article.articleNumber}: ${article.title}? This creates a new version; the article stays visible in previous versions.`,
      okButtonText: "Remove",
      cancelButtonText: "Cancel",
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
      headerTitle={`${isEdit ? "Edit" : "Add"} አንቀጽ ${draft.number}`}
      defaultValues={{ title: draft.title, subs: draft.subs }}
      schema={articleSchema}
      fields={fields}
      buttonTitle={isEdit ? "Save" : "Add article"}
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      bottomElement={
        isEdit && canRemove ? (
          <Button
            title="Remove article"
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
      <Shell title="ByLaw">
        <WorkspaceMessage
          title="Not allowed"
          description="You do not have permission to manage this organization's bylaws."
        />
      </Shell>
    );
  }

  if (current.isLoading) {
    return (
      <Shell title="ByLaw">
        <WorkspaceLoading label="Loading bylaws..." />
      </Shell>
    );
  }

  const document = current.data ?? null;

  if (mode === "create") {
    if (document) {
      return (
        <Shell title="ByLaw">
          <WorkspaceMessage
            title="Bylaws already published"
            description="Add or edit individual articles from the bylaw document instead."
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
      <Shell title="ByLaw">
        <WorkspaceMessage
          title="Article unavailable"
          description="This bylaw article could not be found. It may have been changed in a newer version."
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
