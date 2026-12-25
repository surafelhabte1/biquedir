import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, type TenantTransaction } from "@biquedir/database";
import { SharedValidation } from "@biquedir/validation";
import { enrichAuditContext } from "../../bootstrap/audit-helpers.js";
import { randomUUID } from "node:crypto";

type Product = "EDIR" | "EQUB";

interface ArticleInput {
  articleNumber: string;
  title: string;
  body: unknown;
  sortOrder?: number;
}

const MAX_ARTICLES = 200;
const MAX_TITLE_LENGTH = 200;
const ARTICLE_NUMBER_RE = /^[\wሀ-፿.\-/]{1,32}$/;

function validateArticle(input: unknown, index: number): ArticleInput {
  const item = input as Record<string, unknown>;
  const articleNumber = String(item.articleNumber ?? "").trim();
  const title = String(item.title ?? "").trim();
  const body = item.body ?? {};
  const sortOrder = typeof item.sortOrder === "number" ? item.sortOrder : index;

  if (!ARTICLE_NUMBER_RE.test(articleNumber))
    throw new BadRequestException(`Article ${index + 1}: invalid article number.`);
  if (title.length < 1 || title.length > MAX_TITLE_LENGTH)
    throw new BadRequestException(`Article ${index + 1}: title is required (max ${MAX_TITLE_LENGTH} characters).`);

  return { articleNumber, title, body, sortOrder };
}

function articleDto(row: {
  bylawArticleId: string;
  articleNumber: string;
  title: string;
  body: Prisma.JsonValue;
  sortOrder: number;
}) {
  return {
    articleId: row.bylawArticleId,
    articleNumber: row.articleNumber,
    title: row.title,
    body: row.body,
    sortOrder: row.sortOrder,
  };
}

function versionDto(row: {
  bylawVersionId: string;
  versionNumber: number;
  status: string;
  effectiveFrom: Date | null;
  preamble: Prisma.JsonValue | null;
  createdAt: Date;
  articles?: Array<{
    bylawArticleId: string;
    articleNumber: string;
    title: string;
    body: Prisma.JsonValue;
    sortOrder: number;
  }>;
}) {
  return {
    versionId: row.bylawVersionId,
    versionNumber: row.versionNumber,
    status: row.status,
    effectiveFrom: row.effectiveFrom?.toISOString().slice(0, 10) ?? null,
    preamble: row.preamble ?? null,
    createdAt: row.createdAt.toISOString(),
    ...(row.articles ? { articles: row.articles.map(articleDto) } : {}),
  };
}

export class BylawService {

  async current(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
  ) {
    const doc = await tx.platformBylawDocument.findUnique({
      where: { tenantId_product_workspaceId: { tenantId, product, workspaceId } },
    });
    if (!doc || !doc.activeVersionId) return null;
    const version = await tx.platformBylawVersion.findUnique({
      where: { bylawVersionId: doc.activeVersionId },
      include: { articles: { orderBy: { sortOrder: "asc" } } },
    });
    if (!version) return null;
    return { documentId: doc.bylawDocumentId, title: doc.title, ...versionDto(version) };
  }

  async listVersions(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
  ) {
    const doc = await tx.platformBylawDocument.findUnique({
      where: { tenantId_product_workspaceId: { tenantId, product, workspaceId } },
    });
    if (!doc) return { documentId: null, versions: [] };
    const versions = await tx.platformBylawVersion.findMany({
      where: { bylawDocumentId: doc.bylawDocumentId },
      orderBy: { versionNumber: "desc" },
    });
    return {
      documentId: doc.bylawDocumentId,
      title: doc.title,
      versions: versions.map(versionDto),
    };
  }

  async getVersion(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
    versionId: string,
  ) {
    if (!SharedValidation.UuidSchema.safeParse(versionId).success) throw new BadRequestException();
    const doc = await tx.platformBylawDocument.findUnique({
      where: { tenantId_product_workspaceId: { tenantId, product, workspaceId } },
    });
    if (!doc) throw new NotFoundException();
    const version = await tx.platformBylawVersion.findFirst({
      where: { bylawVersionId: versionId, bylawDocumentId: doc.bylawDocumentId },
      include: { articles: { orderBy: { sortOrder: "asc" } } },
    });
    if (!version) throw new NotFoundException();
    return { documentId: doc.bylawDocumentId, title: doc.title, ...versionDto(version) };
  }

  async publish(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
    actor: string,
    body: unknown,
  ) {
    const input = body as Record<string, unknown>;
    const title = String(input.title ?? "").trim();
    if (title.length < 2 || title.length > MAX_TITLE_LENGTH)
      throw new BadRequestException("Title must be 2–200 characters.");

    const effectiveFrom = input.effectiveFrom ? String(input.effectiveFrom) : null;
    const preamble = input.preamble ?? null;

    const rawArticles = Array.isArray(input.articles) ? input.articles : [];
    if (rawArticles.length === 0)
      throw new BadRequestException("At least one article is required.");
    if (rawArticles.length > MAX_ARTICLES)
      throw new BadRequestException(`At most ${MAX_ARTICLES} articles.`);

    const articles = rawArticles.map(validateArticle);

    const existing = await tx.platformBylawDocument.findUnique({
      where: { tenantId_product_workspaceId: { tenantId, product, workspaceId } },
    });
    if (existing) throw new ConflictException("Bylaws already exist. Use edit or add article to create a new version.");

    const doc = await tx.platformBylawDocument.create({
      data: { tenantId, product, workspaceId, title, createdByUserId: actor },
    });

    const version = await tx.platformBylawVersion.create({
      data: {
        bylawDocumentId: doc.bylawDocumentId,
        tenantId,
        versionNumber: 1,
        status: "ACTIVE",
        effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : new Date(),
        preamble: preamble as Prisma.InputJsonValue ?? Prisma.DbNull,
        createdByUserId: actor,
      },
    });

    await tx.platformBylawArticle.createMany({
      data: articles.map((a, i) => ({
        bylawVersionId: version.bylawVersionId,
        tenantId,
        articleNumber: a.articleNumber,
        title: a.title,
        body: a.body as Prisma.InputJsonValue,
        sortOrder: a.sortOrder ?? i,
      })),
    });

    await tx.platformBylawDocument.update({
      where: { bylawDocumentId: doc.bylawDocumentId },
      data: { activeVersionId: version.bylawVersionId },
    });

    await this.audit(tx, tenantId, actor, product, workspaceId, doc.bylawDocumentId, "BYLAW_PUBLISHED", {
      title, versionNumber: 1, articleCount: articles.length,
    });

    return this.current(tx, tenantId, product, workspaceId);
  }

  async importRules(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
    actor: string,
    body: unknown,
  ) {
    return this.publish(tx, tenantId, product, workspaceId, actor, body);
  }

  async editArticle(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
    articleId: string,
    actor: string,
    body: unknown,
  ) {
    if (!SharedValidation.UuidSchema.safeParse(articleId).success) throw new BadRequestException();
    const { doc, active, articles } = await this.requireActive(tx, tenantId, product, workspaceId);

    const target = articles.find((a) => a.bylawArticleId === articleId);
    if (!target) throw new NotFoundException("Article not found.");

    const input = body as Record<string, unknown>;
    const updatedArticles = articles.map((a) => {
      if (a.bylawArticleId !== articleId) return a;
      return {
        ...a,
        articleNumber: input.articleNumber !== undefined ? String(input.articleNumber).trim() : a.articleNumber,
        title: input.title !== undefined ? String(input.title).trim() : a.title,
        body: input.body !== undefined ? input.body : a.body,
      };
    });

    return this.createNewVersion(tx, tenantId, product, workspaceId, doc, active, updatedArticles, active.preamble, actor, "BYLAW_ARTICLE_EDITED", {
      articleNumber: target.articleNumber, articleTitle: target.title,
      before: { articleNumber: target.articleNumber, title: target.title, body: target.body },
      after: {
        articleNumber: updatedArticles.find((article) => article.bylawArticleId === articleId)?.articleNumber ?? target.articleNumber,
        title: updatedArticles.find((article) => article.bylawArticleId === articleId)?.title ?? target.title,
        body: updatedArticles.find((article) => article.bylawArticleId === articleId)?.body ?? target.body,
      },
    });
  }

  async addArticle(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
    actor: string,
    body: unknown,
  ) {
    const { doc, active, articles } = await this.requireActive(tx, tenantId, product, workspaceId);
    if (articles.length >= MAX_ARTICLES) throw new ConflictException(`At most ${MAX_ARTICLES} articles.`);

    const validated = validateArticle(body, articles.length);
    const updatedArticles = [
      ...articles,
      { ...validated, bylawArticleId: "new" },
    ];

    return this.createNewVersion(tx, tenantId, product, workspaceId, doc, active, updatedArticles, active.preamble, actor, "BYLAW_ARTICLE_ADDED", {
      articleNumber: validated.articleNumber, articleTitle: validated.title,
      before: null,
      after: { articleNumber: validated.articleNumber, title: validated.title, body: validated.body },
    });
  }

  async removeArticle(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
    articleId: string,
    actor: string,
  ) {
    if (!SharedValidation.UuidSchema.safeParse(articleId).success) throw new BadRequestException();
    const { doc, active, articles } = await this.requireActive(tx, tenantId, product, workspaceId);

    const target = articles.find((a) => a.bylawArticleId === articleId);
    if (!target) throw new NotFoundException("Article not found.");

    const updatedArticles = articles.filter((a) => a.bylawArticleId !== articleId);
    if (updatedArticles.length === 0) throw new BadRequestException("Cannot remove the last article.");

    return this.createNewVersion(tx, tenantId, product, workspaceId, doc, active, updatedArticles, active.preamble, actor, "BYLAW_ARTICLE_REMOVED", {
      articleNumber: target.articleNumber, articleTitle: target.title,
    });
  }

  async updatePreamble(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
    actor: string,
    body: unknown,
  ) {
    const input = (body ?? {}) as Record<string, unknown>;
    const { doc, active, articles } = await this.requireActive(tx, tenantId, product, workspaceId);

    // Optional document title change. The title lives on the document (not a
    // version), so renaming alone does not create a new version.
    if (input.title !== undefined) {
      const title = String(input.title ?? "").trim();
      if (title.length < 2 || title.length > MAX_TITLE_LENGTH)
        throw new BadRequestException("Title must be 2–200 characters.");
      if (title !== doc.title) {
        await tx.platformBylawDocument.update({
          where: { bylawDocumentId: doc.bylawDocumentId },
          data: { title, updatedAt: new Date() },
        });
        await this.audit(tx, tenantId, actor, product, workspaceId, doc.bylawDocumentId, "BYLAW_TITLE_UPDATED", {
          fromTitle: doc.title, toTitle: title,
        });
      }
    }

    if (!("preamble" in input)) return this.current(tx, tenantId, product, workspaceId);

    const nextPreamble = input.preamble ?? null;
    if (JSON.stringify(nextPreamble) === JSON.stringify(active.preamble ?? null))
      return this.current(tx, tenantId, product, workspaceId);

    return this.createNewVersion(tx, tenantId, product, workspaceId, doc, active, articles, nextPreamble, actor, "BYLAW_PREAMBLE_UPDATED", {});
  }

  /** Removes the whole bylaw document with every version and article. */
  async deleteDocument(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
    actor: string,
  ) {
    const doc = await tx.platformBylawDocument.findUnique({
      where: { tenantId_product_workspaceId: { tenantId, product, workspaceId } },
    });
    if (!doc) throw new NotFoundException("No rules published yet.");

    const versions = await tx.platformBylawVersion.findMany({
      where: { bylawDocumentId: doc.bylawDocumentId },
      select: { bylawVersionId: true, versionNumber: true },
    });
    const versionIds = versions.map((version) => version.bylawVersionId);

    // Drop the active-version pointer first; nothing cascades on these FKs.
    await tx.platformBylawDocument.update({
      where: { bylawDocumentId: doc.bylawDocumentId },
      data: { activeVersionId: null },
    });
    await tx.platformBylawArticle.deleteMany({
      where: { tenantId, bylawVersionId: { in: versionIds } },
    });
    await tx.platformBylawVersion.deleteMany({
      where: { tenantId, bylawDocumentId: doc.bylawDocumentId },
    });
    await tx.platformBylawDocument.delete({
      where: { bylawDocumentId: doc.bylawDocumentId },
    });

    await this.audit(tx, tenantId, actor, product, workspaceId, doc.bylawDocumentId, "BYLAW_DOCUMENT_DELETED", {
      title: doc.title, versionCount: versions.length,
    });

    return { deleted: true };
  }

  async compare(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
    fromId: string,
    toId: string,
  ) {
    if (!SharedValidation.UuidSchema.safeParse(fromId).success || !SharedValidation.UuidSchema.safeParse(toId).success)
      throw new BadRequestException();

    const doc = await tx.platformBylawDocument.findUnique({
      where: { tenantId_product_workspaceId: { tenantId, product, workspaceId } },
    });
    if (!doc) throw new NotFoundException();

    const [fromV, toV] = await Promise.all([
      tx.platformBylawVersion.findFirst({
        where: { bylawVersionId: fromId, bylawDocumentId: doc.bylawDocumentId },
        include: { articles: { orderBy: { sortOrder: "asc" } } },
      }),
      tx.platformBylawVersion.findFirst({
        where: { bylawVersionId: toId, bylawDocumentId: doc.bylawDocumentId },
        include: { articles: { orderBy: { sortOrder: "asc" } } },
      }),
    ]);
    if (!fromV || !toV) throw new NotFoundException("Version not found.");

    const fromMap = new Map(fromV.articles.map((a) => [a.articleNumber, a]));
    const toMap = new Map(toV.articles.map((a) => [a.articleNumber, a]));
    const allNums = [...new Set([...fromMap.keys(), ...toMap.keys()])];

    const changes = allNums.map((num) => {
      const before = fromMap.get(num);
      const after = toMap.get(num);
      if (!before) return { articleNumber: num, change: "added" as const, title: after!.title };
      if (!after) return { articleNumber: num, change: "removed" as const, title: before.title };
      const modified = before.title !== after.title || JSON.stringify(before.body) !== JSON.stringify(after.body);
      return { articleNumber: num, change: modified ? "modified" as const : "unchanged" as const, title: after.title };
    });

    return { from: versionDto(fromV), to: versionDto(toV), changes };
  }

  async template() {
    return {
      format: "csv",
      headers: ["articleNumber", "title", "body"],
      example: [
        { articleNumber: "1", title: "ጠቅላላ ድንጋጌ / General Provisions", body: "1.1. ...\n1.2. ..." },
        { articleNumber: "2", title: "የክፍያ ሥርዓት / Payment Rules", body: "2.1. ...\n2.2. ..." },
      ],
    };
  }

  private async requireActive(tx: TenantTransaction, tenantId: string, product: Product, workspaceId: string) {
    const doc = await tx.platformBylawDocument.findUnique({
      where: { tenantId_product_workspaceId: { tenantId, product, workspaceId } },
    });
    if (!doc || !doc.activeVersionId) throw new NotFoundException("No rules published yet.");
    const active = await tx.platformBylawVersion.findUnique({
      where: { bylawVersionId: doc.activeVersionId },
      include: { articles: { orderBy: { sortOrder: "asc" } } },
    });
    if (!active) throw new NotFoundException();
    return { doc, active, articles: active.articles };
  }

  private async createNewVersion(
    tx: TenantTransaction,
    tenantId: string,
    product: Product,
    workspaceId: string,
    doc: { bylawDocumentId: string; activeVersionId: string | null },
    active: { bylawVersionId: string; versionNumber: number; preamble: Prisma.JsonValue | null },
    articles: Array<{ articleNumber: string; title: string; body: unknown; sortOrder?: number; bylawArticleId?: string }>,
    preamble: unknown,
    actor: string,
    action: string,
    auditDetails: Record<string, unknown>,
  ) {
    await tx.platformBylawVersion.update({
      where: { bylawVersionId: active.bylawVersionId },
      data: { status: "SUPERSEDED" },
    });

    const newVersion = await tx.platformBylawVersion.create({
      data: {
        bylawDocumentId: doc.bylawDocumentId,
        tenantId,
        versionNumber: active.versionNumber + 1,
        status: "ACTIVE",
        effectiveFrom: new Date(),
        preamble: preamble as Prisma.InputJsonValue ?? Prisma.DbNull,
        createdByUserId: actor,
      },
    });

    await tx.platformBylawArticle.createMany({
      data: articles.map((a, i) => ({
        bylawVersionId: newVersion.bylawVersionId,
        tenantId,
        articleNumber: a.articleNumber,
        title: a.title,
        body: a.body as Prisma.InputJsonValue,
        sortOrder: a.sortOrder ?? i,
      })),
    });

    await tx.platformBylawDocument.update({
      where: { bylawDocumentId: doc.bylawDocumentId },
      data: { activeVersionId: newVersion.bylawVersionId, updatedAt: new Date() },
    });

    await this.audit(tx, tenantId, actor, product, workspaceId, doc.bylawDocumentId, action, {
      ...auditDetails, fromVersion: active.versionNumber, toVersion: newVersion.versionNumber,
    });

    return this.current(tx, tenantId, product, workspaceId);
  }

  private async audit(
    tx: TenantTransaction,
    tenantId: string,
    actor: string,
    product: string,
    workspaceId: string,
    resourceId: string,
    action: string,
    details: Record<string, unknown> = {},
  ) {
    // EQUB bylaws are cycle-scoped, while the EQUB audit page is workspace-scoped.
    // Store the parent workspace ID in workspaceId so the event appears in that
    // audit page, and retain the cycle separately for locating the bylaw.
    const auditWorkspaceId = product === "EQUB"
      ? (await tx.equbCycle.findFirst({
          where: { tenantId, equbCycleId: workspaceId },
          select: { equbWorkspaceId: true },
        }))?.equbWorkspaceId
      : workspaceId;
    if (!auditWorkspaceId) throw new NotFoundException("EQUB cycle not found.");
    await tx.auditAuditEvent.create({
      data: {
        tenantId,
        actorUserId: actor,
        effectiveActorUserId: actor,
        domain: product,
        resourceType: "BYLAW_DOCUMENT",
        resourceId,
        action,
        correlationId: randomUUID(),
        contextJson: enrichAuditContext({
          workspaceId: auditWorkspaceId,
          ...(product === "EQUB" ? { cycleId: workspaceId } : {}),
          ...details,
        } as Prisma.InputJsonObject),
      },
    });
  }
}
