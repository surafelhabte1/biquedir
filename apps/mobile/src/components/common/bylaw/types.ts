// Shared ByLaw (rules document) types and helpers for the Edir and Equb
// workspaces. Mirrors apps/web/src/features/bylaws/bylaw-page.tsx - both
// products are served by the same platform BylawController under
// /api/<product>/tenants/:tenantId/workspaces/:workspaceId/rules.

export type BylawProduct = "edir" | "equb";

export type BylawPoint = { letter: string; text: string };
export type BylawSubArticle = {
  number: string;
  text: string;
  points: BylawPoint[];
};
export type BylawArticleBody = { subArticles: BylawSubArticle[] };

export type BylawArticle = {
  articleId: string;
  articleNumber: string;
  title: string;
  body: BylawArticleBody | { plainText: string } | Record<string, unknown>;
  sortOrder: number;
};

export type BylawVersion = {
  versionId: string;
  versionNumber: number;
  status: string;
  effectiveFrom: string | null;
  preamble: { plainText?: string } | null;
  createdAt: string;
  articles?: BylawArticle[];
};

export type BylawDocument = { documentId: string; title: string } & BylawVersion;
export type BylawVersionItem = Omit<BylawVersion, "articles">;
export type BylawChangeKind = "added" | "removed" | "modified" | "unchanged";
export type BylawChange = {
  articleNumber: string;
  change: BylawChangeKind;
  title: string;
};

// Editable draft shapes - ids are local only, used as React keys.
export type DraftPoint = { id: string; letter: string; text: string };
export type DraftSub = {
  id: string;
  number: string;
  text: string;
  points: DraftPoint[];
};
export type DraftArticle = {
  id: string;
  number: string;
  title: string;
  subs: DraftSub[];
};

const AMHARIC = [
  "ሀ", "ለ", "ሐ", "መ", "ሠ", "ረ", "ሰ", "ሸ", "ቀ", "በ", "ተ", "ቸ", "ነ", "ኘ",
  "አ", "ከ", "ወ", "ዘ", "የ", "ደ", "ጀ", "ገ", "ጠ", "ጨ", "ጰ", "ፀ", "ፈ", "ፐ",
];

export const amLetter = (index: number) => AMHARIC[index] ?? String(index + 1);

let idCounter = 0;
export const draftId = () =>
  `draft-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

export function todayDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function formatBylawDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-ET", { dateStyle: "medium" }).format(date);
}

export function bylawBasePath(
  product: BylawProduct,
  tenantId: string,
  workspaceId: string,
) {
  return `/api/${product}/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/rules`;
}

export const bylawQueryKey = (
  product: BylawProduct,
  tenantId: string,
  workspaceId: string,
) => ["bylaw", product, tenantId, workspaceId] as const;

export const bylawFormRoute = (product: BylawProduct) =>
  product === "edir" ? "/edir/bylaw-form" : "/equb/bylaw-form";

export function parseArticleBody(body: unknown): BylawSubArticle[] {
  if (!body || typeof body !== "object") return [];
  const obj = body as Record<string, unknown>;
  if (Array.isArray(obj.subArticles)) {
    return (obj.subArticles as BylawSubArticle[]).map((sub) => ({
      number: sub.number,
      text: sub.text,
      points: Array.isArray(sub.points) ? sub.points : [],
    }));
  }
  if (typeof obj.plainText === "string") {
    return obj.plainText
      .split("\n")
      .filter(Boolean)
      .map((line, index) => ({
        number: String(index + 1),
        text: line,
        points: [],
      }));
  }
  return [];
}

export function parsePreamble(preamble: unknown): string {
  if (!preamble || typeof preamble !== "object") return "";
  const text = (preamble as Record<string, unknown>).plainText;
  return typeof text === "string" ? text : "";
}

export function emptyDraftArticle(number: string): DraftArticle {
  return { id: draftId(), number, title: "", subs: [] };
}

export function newDraftSub(articleNumber: string, index: number): DraftSub {
  return {
    id: draftId(),
    number: `${articleNumber}.${index + 1}`,
    text: "",
    points: [],
  };
}

export function newDraftPoint(index: number): DraftPoint {
  return { id: draftId(), letter: amLetter(index), text: "" };
}

export function renumberSubs(articleNumber: string, subs: DraftSub[]) {
  return subs.map((sub, index) => ({
    ...sub,
    number: `${articleNumber}.${index + 1}`,
  }));
}

export function renumberPoints(points: DraftPoint[]) {
  return points.map((point, index) => ({
    ...point,
    letter: amLetter(index),
  }));
}

export function articleToDraft(article: BylawArticle): DraftArticle {
  return {
    id: draftId(),
    number: article.articleNumber,
    title: article.title,
    subs: parseArticleBody(article.body).map((sub, index) => ({
      id: draftId(),
      number: sub.number || `${article.articleNumber}.${index + 1}`,
      text: sub.text,
      points: sub.points.map((point, pointIndex) => ({
        id: draftId(),
        letter: point.letter || amLetter(pointIndex),
        text: point.text,
      })),
    })),
  };
}

export function draftSubsToBody(subs: DraftSub[]): BylawArticleBody {
  return {
    subArticles: subs.map((sub) => ({
      number: sub.number,
      text: sub.text.trim(),
      points: sub.points.map((point) => ({
        letter: point.letter,
        text: point.text.trim(),
      })),
    })),
  };
}
