import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { EdirValidation, SharedValidation } from "@biquedir/validation";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { edirOperation, ownedWorkspace, audit } from "../workspace/edir-operation.js";

function result(row: {
  settingId: string; edirWorkspaceId: string; sequenceNo: string; name: string; description: string | null; value: string;
  revision: number; createdAt: Date; updatedAt: Date;
}) {
  const { edirWorkspaceId, ...fields } = row;
  return { ...fields, workspaceId: edirWorkspaceId, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}

function auditSnapshot(row: { sequenceNo: string; name: string; description: string | null; value: string; revision: number }): Prisma.InputJsonObject {
  return { "Rule number": row.sequenceNo, Name: row.name, Description: row.description, "Rule or setting details": row.value, Version: row.revision };
}

async function saveVersion(tx: Prisma.TransactionClient, row: {
  tenantId: string; edirWorkspaceId: string; settingId: string; revision: number;
  sequenceNo: string; name: string; description: string | null; value: string;
  updatedByUserId: string; updatedAt: Date;
}) {
  await tx.edirCustomSettingVersion.create({ data: {
    tenantId: row.tenantId,
    edirWorkspaceId: row.edirWorkspaceId,
    settingId: row.settingId,
    versionNo: row.revision,
    sequenceNo: row.sequenceNo,
    name: row.name,
    description: row.description,
    value: row.value,
    changedByUserId: row.updatedByUserId,
    createdAt: row.updatedAt,
  } });
}

export class EdirCustomSettingsService {
  list(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(headers, tenant, "EDIR_BYLAW_READ", workspace, async (tx, _actor, tenantId) => {
      await ownedWorkspace(tx, tenantId, workspace);
      const rows = await tx.edirCustomSetting.findMany({
        where: { tenantId, edirWorkspaceId: workspace },
        orderBy: { sequenceNo: "asc" },
      });
      return rows.map(result);
    });
  }

  create(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_RULES_CONFIGURE", workspace, async (tx, actor, tenantId, now) => {
      const parsed = EdirValidation.CustomSetting.safeParse(body);
      if (!parsed.success) throw new BadRequestException("Enter a rule number using Latin or Amharic letters, numbers, and optional hyphens (up to 32 characters), a name (2–160 characters), and a value (up to 5,000 characters). Description is optional.");
      await ownedWorkspace(tx, tenantId, workspace);
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const row = await tx.edirCustomSetting.create({ data: {
          tenantId, edirWorkspaceId: workspace, ...parsed.data,
          description: parsed.data.description || null,
          revision: 1, createdByUserId: actor, updatedByUserId: actor, createdAt: now, updatedAt: now,
        } });
      await saveVersion(tx, row);
      await audit(tx, tenantId, actor, "EDIR_CUSTOM_SETTING", row.settingId, "EDIR_SETTING_CREATED", { After: auditSnapshot(row) });
      return result(row);
    });
  }

  import(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_RULES_CONFIGURE", workspace, async (tx, actor, tenantId, now) => {
      const parsed = EdirValidation.CustomSettingImport.safeParse(body);
      if (!parsed.success) throw new BadRequestException("The uploaded rules are invalid. Download the template and check every row.");
      await ownedWorkspace(tx, tenantId, workspace);
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const settingIds = parsed.data.rules.map(() => randomUUID());
      await tx.edirCustomSetting.createMany({ data: parsed.data.rules.map((rule, index) => ({
          settingId: settingIds[index], tenantId, edirWorkspaceId: workspace, sequenceNo: rule.sequenceNo,
          name: rule.name, description: rule.description || null, value: rule.value, revision: 1,
          createdByUserId: actor, updatedByUserId: actor, createdAt: now, updatedAt: now,
        })) });
      const created = await tx.edirCustomSetting.findMany({
        where: { tenantId, edirWorkspaceId: workspace, settingId: { in: settingIds } },
        orderBy: { sequenceNo: "asc" },
      });
      await tx.edirCustomSettingVersion.createMany({ data: created.map((row) => ({
        tenantId, edirWorkspaceId: workspace, settingId: row.settingId,
        versionNo: row.revision, sequenceNo: row.sequenceNo, name: row.name,
        description: row.description, value: row.value, changedByUserId: actor, createdAt: row.updatedAt,
      })) });
      for (const row of created) await audit(tx, tenantId, actor, "EDIR_CUSTOM_SETTING", row.settingId, "EDIR_SETTING_CREATED", { After: auditSnapshot(row) });
      return { created: created.length, rules: created.map(result) };
    });
  }

  update(headers: Headers, tenant: string, workspace: string, settingId: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_RULES_CONFIGURE", workspace, async (tx, actor, tenantId, now) => {
      if (!SharedValidation.UuidSchema.safeParse(settingId).success) throw new BadRequestException();
      const parsed = EdirValidation.CustomSettingUpdate.safeParse(body);
      if (!parsed.success) throw new BadRequestException("The setting fields or revision are invalid. Refresh and try again.");
      await ownedWorkspace(tx, tenantId, workspace);
      const { revision, ...data } = parsed.data;
      const before = await tx.edirCustomSetting.findFirst({ where: { tenantId, edirWorkspaceId: workspace, settingId }, select: { sequenceNo: true, name: true, description: true, value: true, revision: true } });
      if (!before) throw new NotFoundException();
      const changed = await tx.edirCustomSetting.updateMany({
          where: { tenantId, edirWorkspaceId: workspace, settingId, revision },
          data: { ...data, description: data.description || null, revision: { increment: 1 }, updatedByUserId: actor, updatedAt: now },
        });
      if (!changed.count) {
        const exists = await tx.edirCustomSetting.count({ where: { tenantId, edirWorkspaceId: workspace, settingId } });
        if (!exists) throw new NotFoundException();
        throw new ConflictException("This rule or setting was changed elsewhere. Refresh before saving.");
      }
      const row = await tx.edirCustomSetting.findFirstOrThrow({ where: { tenantId, edirWorkspaceId: workspace, settingId } });
      await saveVersion(tx, row);
      await audit(tx, tenantId, actor, "EDIR_CUSTOM_SETTING", row.settingId, "EDIR_SETTING_UPDATED", { Before: auditSnapshot(before), After: auditSnapshot(row) });
      return result(row);
    });
  }

  history(headers: Headers, tenant: string, workspace: string, settingId: string) {
    return edirOperation(headers, tenant, "EDIR_BYLAW_READ", workspace, async (tx, _actor, tenantId) => {
      if (!SharedValidation.UuidSchema.safeParse(settingId).success) throw new BadRequestException();
      await ownedWorkspace(tx, tenantId, workspace);
      const setting = await tx.edirCustomSetting.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, settingId },
        select: { settingId: true },
      });
      if (!setting) throw new NotFoundException();
      const versions = await tx.edirCustomSettingVersion.findMany({
        where: { tenantId, edirWorkspaceId: workspace, settingId },
        orderBy: { versionNo: "desc" },
      });
      return versions.map((version) => ({
        versionNo: version.versionNo,
        sequenceNo: version.sequenceNo,
        name: version.name,
        description: version.description,
        value: version.value,
        createdAt: version.createdAt.toISOString(),
      }));
    });
  }

  delete(headers: Headers, tenant: string, workspace: string, settingId: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_RULES_CONFIGURE", workspace, async (tx, actor, tenantId) => {
      if (!SharedValidation.UuidSchema.safeParse(settingId).success) throw new BadRequestException();
      const revision = typeof body === "object" && body !== null && "revision" in body ? (body as { revision: unknown }).revision : undefined;
      if (!Number.isSafeInteger(revision) || Number(revision) < 1) throw new BadRequestException("A current setting revision is required.");
      const before = await tx.edirCustomSetting.findFirst({ where: { tenantId, edirWorkspaceId: workspace, settingId, revision: Number(revision) } });
      if (!before) {
        const exists = await tx.edirCustomSetting.count({ where: { tenantId, edirWorkspaceId: workspace, settingId } });
        if (!exists) throw new NotFoundException();
        throw new ConflictException("This rule or setting changed elsewhere. Refresh before deleting.");
      }
      const deleted = await tx.edirCustomSetting.deleteMany({ where: { tenantId, edirWorkspaceId: workspace, settingId, revision: Number(revision) } });
      if (!deleted.count) {
        const exists = await tx.edirCustomSetting.count({ where: { tenantId, edirWorkspaceId: workspace, settingId } });
        if (!exists) throw new NotFoundException();
        throw new ConflictException("This rule or setting changed elsewhere. Refresh before deleting.");
      }
      await audit(tx, tenantId, actor, "EDIR_CUSTOM_SETTING", settingId, "EDIR_SETTING_DELETED", { Before: auditSnapshot(before) });
      return { settingId, deleted: true };
    });
  }
}
