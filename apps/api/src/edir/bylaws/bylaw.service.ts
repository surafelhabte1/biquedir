import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, type TenantTransaction } from "@biquedir/database";
import { EdirValidation, SharedValidation } from "@biquedir/validation";
import type { EdirContracts } from "@biquedir/contracts";
import { addisCalendarDate } from "../../bootstrap/time.js";
import {
  edirOperation,
  ownedWorkspace,
  audit,
} from "../workspace/edir-operation.js";

type Row = Prisma.EdirBylawVersionGetPayload<{}>;
const date = (v: Date | null) => v?.toISOString().slice(0, 10) ?? null;
function summary(row: Row): EdirContracts.BylawSummary {
  return {
    bylawVersionId: row.bylawVersionId,
    workspaceId: row.edirWorkspaceId,
    version: row.versionNo,
    revision: row.revision,
    title: row.title,
    status: row.status as EdirContracts.BylawSummary["status"],
    adoptionDate: date(row.adoptionDate),
    effectiveFrom: date(row.effectiveFrom),
    effectiveTo: date(row.effectiveTo),
    createdByUserId: row.createdByUserId,
    adoptedByUserId: row.adoptedByUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
async function lockWorkspace(
  tx: TenantTransaction,
  tenant: string,
  workspace: string,
) {
  await ownedWorkspace(tx, tenant, workspace);
  await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenant}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
  const ws = await ownedWorkspace(tx, tenant, workspace);
  if (ws.status !== "ACTIVE" && ws.status !== "SETUP")
    throw new ConflictException("Workspace is not open for bylaw management.");
}
async function ownedVersion(
  tx: TenantTransaction,
  tenant: string,
  workspace: string,
  id: string,
) {
  if (!SharedValidation.UuidSchema.safeParse(id).success)
    throw new BadRequestException();
  const row = await tx.edirBylawVersion.findFirst({
    where: { tenantId: tenant, edirWorkspaceId: workspace, bylawVersionId: id },
  });
  if (!row) throw new NotFoundException();
  return row;
}
async function record(
  tx: TenantTransaction,
  row: Row,
  actor: string,
  action: string,
) {
  await tx.edirBylawHistory.create({
    data: {
      tenantId: row.tenantId,
      edirWorkspaceId: row.edirWorkspaceId,
      bylawVersionId: row.bylawVersionId,
      revision: row.revision,
      actorUserId: actor,
      action,
    },
  });
  await audit(
    tx,
    row.tenantId,
    actor,
    "EDIR_BYLAW_VERSION",
    row.bylawVersionId,
    `EDIR_BYLAW_${action}`,
  );
}
export class EdirBylawService {
  list(headers: Headers, tenant: string, workspace: string, query: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_BYLAW_READ",
      workspace,
      async (tx, _actor, tenantId) => {
        await ownedWorkspace(tx, tenantId, workspace);
        const parsed = EdirValidation.BylawList.safeParse(query);
        if (!parsed.success) throw new BadRequestException();
        const { limit, before } = parsed.data;
        const rows = await tx.edirBylawVersion.findMany({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            ...(before ? { versionNo: { lt: before } } : {}),
          },
          orderBy: { versionNo: "desc" },
          take: limit + 1,
        });
        const current = await tx.edirBylawVersion.findFirst({
          where: { tenantId, edirWorkspaceId: workspace, status: "EFFECTIVE" },
        });
        return {
          versions: rows.slice(0, limit).map(summary),
          current: current ? summary(current) : null,
          hasMore: rows.length > limit,
          nextCursor:
            rows.length > limit ? String(rows[limit - 1]!.versionNo) : null,
        } satisfies EdirContracts.BylawPage;
      },
    );
  }
  retrieve(headers: Headers, tenant: string, workspace: string, id: string) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_BYLAW_READ",
      workspace,
      async (tx, _actor, tenantId) => {
        await ownedWorkspace(tx, tenantId, workspace);
        const row = await ownedVersion(tx, tenantId, workspace, id);
        const history = await tx.edirBylawHistory.findMany({
          where: { tenantId, edirWorkspaceId: workspace, bylawVersionId: id },
          orderBy: [{ recordedAt: "desc" }, { bylawHistoryId: "desc" }],
          take: 101,
        });
        return {
          ...summary(row),
          body: row.body,
          history: history.slice(0, 100).map((h) => ({
            action: h.action,
            revision: h.revision,
            actorUserId: h.actorUserId,
            recordedAt: h.recordedAt.toISOString(),
          })),
          historyHasMore: history.length > 100,
        } satisfies EdirContracts.BylawDetail;
      },
    );
  }
  create(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_BYLAW_MANAGE",
      workspace,
      async (tx, actor, tenantId) => {
        const parsed = EdirValidation.BylawContent.safeParse(body);
        if (!parsed.success) throw new BadRequestException();
        await lockWorkspace(tx, tenantId, workspace);
        if (
          await tx.edirBylawVersion.count({
            where: { tenantId, edirWorkspaceId: workspace, status: "DRAFT" },
          })
        )
          throw new ConflictException("An editable draft already exists.");
        const last = await tx.edirBylawVersion.findFirst({
          where: { tenantId, edirWorkspaceId: workspace },
          orderBy: { versionNo: "desc" },
        });
        if (last?.versionNo === 2147483647) throw new ConflictException();
        const row = await tx.edirBylawVersion.create({
          data: {
            tenantId,
            edirWorkspaceId: workspace,
            versionNo: (last?.versionNo ?? 0) + 1,
            ...parsed.data,
            createdByUserId: actor,
          },
        });
        await record(tx, row, actor, "DRAFT_CREATED");
        return summary(row);
      },
    );
  }
  updateDraft(
    headers: Headers,
    tenant: string,
    workspace: string,
    id: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_BYLAW_MANAGE",
      workspace,
      async (tx, actor, tenantId, now) => {
        const parsed = EdirValidation.BylawDraftUpdate.safeParse(body);
        if (!parsed.success) throw new BadRequestException();
        await lockWorkspace(tx, tenantId, workspace);
        const old = await ownedVersion(tx, tenantId, workspace, id);
        if (
          old.status !== "DRAFT" ||
          old.revision !== parsed.data.revision ||
          old.revision >= 2147483646
        )
          throw new ConflictException(
            "Draft has changed or is already adopted.",
          );
        const row = await tx.edirBylawVersion.update({
          where: { bylawVersionId: id },
          data: {
            title: parsed.data.title,
            body: parsed.data.body,
            revision: old.revision + 1,
            updatedAt: now,
          },
        });
        await record(tx, row, actor, "DRAFT_UPDATED");
        return summary(row);
      },
    );
  }
  adopt(
    headers: Headers,
    tenant: string,
    workspace: string,
    id: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_BYLAW_MANAGE",
      workspace,
      async (tx, actor, tenantId, now) => {
        const parsed = EdirValidation.BylawAdopt.safeParse(body);
        if (!parsed.success) throw new BadRequestException();
        await lockWorkspace(tx, tenantId, workspace);
        const old = await ownedVersion(tx, tenantId, workspace, id);
        if (old.status !== "DRAFT" || old.revision !== parsed.data.revision)
          throw new ConflictException(
            "Draft has changed or is already adopted.",
          );
        const { adoptionDate, effectiveFrom } = parsed.data,
          today = addisCalendarDate(now);
        if (adoptionDate > effectiveFrom || effectiveFrom > today)
          throw new BadRequestException(
            "Adoption must precede effectiveness; future scheduling is not supported.",
          );
        const current = await tx.edirBylawVersion.findFirst({
          where: { tenantId, edirWorkspaceId: workspace, status: "EFFECTIVE" },
        });
        if (
          current &&
          (effectiveFrom < today ||
            effectiveFrom <= date(current.effectiveFrom)!)
        )
          throw new ConflictException(
            "Amendments must take effect today and after the current version.",
          );
        const from = new Date(`${effectiveFrom}T00:00:00.000Z`);
        if (current) {
          const previous = await tx.edirBylawVersion.update({
            where: { bylawVersionId: current.bylawVersionId },
            data: { status: "SUPERSEDED", effectiveTo: from, updatedAt: now },
          });
          await record(tx, previous, actor, "SUPERSEDED");
        }
        const row = await tx.edirBylawVersion.update({
          where: { bylawVersionId: id },
          data: {
            status: "EFFECTIVE",
            adoptionDate: new Date(`${adoptionDate}T00:00:00.000Z`),
            effectiveFrom: from,
            adoptedByUserId: actor,
            updatedAt: now,
          },
        });
        await record(tx, row, actor, "ADOPTED");
        return summary(row);
      },
    );
  }
}
