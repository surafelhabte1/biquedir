import { randomUUID } from "node:crypto";
import { BadRequestException, Body, Controller, Delete, Get, Header, NotFoundException, Param, Patch, Post, Req } from "@nestjs/common";
import { Prisma, prisma, withPlatformUserTransaction } from "@biquedir/database";
import type { IncomingHttpHeaders } from "node:http";
import { requirePlatformAdmin } from "../platform-admin.js";
import { isValidTemplateText, NOTIFICATION_TEMPLATE_DEFAULTS, readTemplateContent, upgradeLegacyTemplate, type TemplateText } from "./notification-template.catalog.js";

type Request = { headers: IncomingHttpHeaders };
const CHANNEL_FIELDS = ["smsBody", "inAppTitle", "inAppBody"] as const;

function snapshot(row: {
  templateId: string; templateCode: string; name: string; category: string; channels: Prisma.JsonValue; variables: Prisma.JsonValue;
  exampleValues: Prisma.JsonValue; translations: Prisma.JsonValue; isSystem: boolean; isActive: boolean;
  updatedAt: Date;
}) {
  return {
    templateId: row.templateId, templateCode: row.templateCode, name: row.name, category: row.category,
    channels: row.channels, variables: row.variables, exampleValues: row.exampleValues,
    content: readTemplateContent(row.translations), isSystem: row.isSystem, isActive: row.isActive, updatedAt: row.updatedAt.toISOString(),
  };
}

function parseContent(value: unknown, variables: string[]): TemplateText {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new BadRequestException("Provide SMS and in-app template text.");
  const raw = value as Record<string, unknown>;
  const result = {} as TemplateText;
  for (const field of CHANNEL_FIELDS) {
    const text = raw[field];
    const maxLength = field === "inAppTitle" ? 140 : 1000;
    if (typeof text !== "string" || text.length > maxLength) throw new BadRequestException(`Template text must be plain text of at most ${maxLength} characters.`);
    if (!text.trim()) throw new BadRequestException("Provide all SMS and in-app template text.");
    if (!isValidTemplateText(text, variables)) {
      throw new BadRequestException("Use plain text and supported {{variable}} placeholders only.");
    }
    result[field] = text.trim();
  }
  return result;
}

@Controller("api/platform/notification-templates")
export class PlatformNotificationTemplatesController {
  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: Request) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    const rows = await withPlatformUserTransaction(actorUserId, async (tx) => {
      await tx.platformNotificationTemplate.createMany({
        data: NOTIFICATION_TEMPLATE_DEFAULTS.map((item) => ({
          templateCode: item.templateCode, name: item.name, category: item.category,
          channels: item.channels as Prisma.InputJsonValue,
          variables: item.variables as Prisma.InputJsonValue,
          exampleValues: item.exampleValues as Prisma.InputJsonValue,
          translations: item.translations.en as Prisma.InputJsonValue,
        })),
        skipDuplicates: true,
      });
      // Convert legacy {en, am} JSON to one language-neutral text object.
      // Prefer existing English text, fall back to Amharic, then fill any blank
      // field from the seed/default so every row has both channels populated.
      const defaultsByCode = new Map(NOTIFICATION_TEMPLATE_DEFAULTS.map((item) => [item.templateCode, item]));
      const activeRows = await tx.platformNotificationTemplate.findMany({ where: { isActive: true } });
      for (const existing of activeRows) {
        const defaults = defaultsByCode.get(existing.templateCode);
        const fallback: TemplateText = defaults?.translations.en ?? {
          smsBody: `${existing.name}: view details in BIQUEDIR.`,
          inAppTitle: existing.name,
          inAppBody: `There is an update about ${existing.name}.`,
        };
        const storedVariables = Array.isArray(existing.variables) ? existing.variables.filter((item): item is string => typeof item === "string") : [];
        const upgraded = upgradeLegacyTemplate(existing.templateCode, readTemplateContent(existing.translations, fallback), storedVariables);
        const content = upgraded.content;
        const channels = Array.isArray(existing.channels) ? existing.channels.filter((channel): channel is string => typeof channel === "string") : [];
        if (!channels.includes("SMS")) channels.push("SMS");
        if (!channels.includes("IN_APP")) channels.push("IN_APP");
        const previousContent = readTemplateContent(existing.translations);
        const allowedVariables = upgraded.variables;
        const variablesChanged = allowedVariables.length !== storedVariables.length;
        for (const field of CHANNEL_FIELDS) {
          if (!isValidTemplateText(content[field], allowedVariables)) content[field] = fallback[field];
        }
        const contentChanged = CHANNEL_FIELDS.some((field) => previousContent[field] !== content[field]);
        const channelsChanged = channels.length !== (Array.isArray(existing.channels) ? existing.channels.length : 0);
        if (contentChanged || channelsChanged || variablesChanged) {
          const updated = await tx.platformNotificationTemplate.update({
            where: { templateId: existing.templateId },
            data: {
              ...(channelsChanged ? { channels: channels as Prisma.InputJsonValue } : {}),
              ...(variablesChanged ? { variables: allowedVariables as Prisma.InputJsonValue } : {}),
              ...(contentChanged ? { translations: content as Prisma.InputJsonValue } : {}),
            },
          });
          if (contentChanged) await tx.auditAuditEvent.create({ data: {
            actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
            resourceType: "PLATFORM_NOTIFICATION_TEMPLATE", resourceId: updated.templateId,
            action: "PLATFORM_NOTIFICATION_TEMPLATE_REPAIRED", correlationId: randomUUID(),
            contextJson: { templateCode: updated.templateCode, name: updated.name, reason: "UNSUPPORTED_TEMPLATE_MARKUP" },
          } });
        }
      }
      return tx.platformNotificationTemplate.findMany({ where: { isActive: true }, orderBy: [{ category: "asc" }, { name: "asc" }] });
    });
    return rows.map(snapshot);
  }

  @Post()
  @Header("Cache-Control", "no-store")
  async create(@Req() request: Request, @Body() body: unknown) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new BadRequestException("Invalid notification template.");
    const input = body as Record<string, unknown>;
    const templateCode = typeof input.templateCode === "string" ? input.templateCode.trim().toUpperCase() : "";
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const category = typeof input.category === "string" ? input.category.trim().toUpperCase() : "";
    if (!/^(EDIR|EQUB)_[A-Z0-9_]{2,94}$/.test(templateCode)) throw new BadRequestException("Use an EDIR_ or EQUB_ application event code.");
    if (name.length < 2 || name.length > 140) throw new BadRequestException("Template name must be between 2 and 140 characters.");
    if (category !== "EDIR" && category !== "EQUB") throw new BadRequestException("Choose EDIR or EQUB.");
    if (!templateCode.startsWith(`${category}_`)) throw new BadRequestException("The event code must match its EDIR or EQUB category.");
    const variables = Array.isArray(input.variables) && input.variables.every((item) => typeof item === "string" && /^[A-Za-z][A-Za-z0-9_]*$/.test(item))
      ? [...new Set(input.variables as string[])] : null;
    if (!variables || variables.length > 30) throw new BadRequestException("Provide valid template variable names.");
    const rawExamples = input.exampleValues;
    if (!rawExamples || typeof rawExamples !== "object" || Array.isArray(rawExamples)) throw new BadRequestException("Provide an example value for each variable.");
    const exampleValues = rawExamples as Record<string, unknown>;
    if (variables.some((key) => typeof exampleValues[key] !== "string" || !String(exampleValues[key]).trim())) throw new BadRequestException("Provide an example value for each variable.");
    const content = parseContent(input.content, variables);
    return withPlatformUserTransaction(actorUserId, async (tx) => {
      const data = {
        templateCode, name, category,
        channels: ["SMS", "IN_APP"],
        variables: variables as Prisma.InputJsonValue,
        exampleValues: exampleValues as Prisma.InputJsonValue,
        translations: content as Prisma.InputJsonValue,
        updatedByUserId: actorUserId,
        isActive: true,
        updatedAt: new Date(),
      };
      const inactive = await tx.platformNotificationTemplate.findUnique({ where: { templateCode } });
      if (inactive) {
        if (inactive.isActive || inactive.isSystem || NOTIFICATION_TEMPLATE_DEFAULTS.some((item) => item.templateCode === templateCode)) {
          throw new BadRequestException("A template already uses this event code.");
        }
        const row = await tx.platformNotificationTemplate.update({ where: { templateId: inactive.templateId }, data });
        await tx.auditAuditEvent.create({ data: {
          actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: "PLATFORM_NOTIFICATION_TEMPLATE", resourceId: row.templateId,
          action: "PLATFORM_NOTIFICATION_TEMPLATE_RESTORED", correlationId: randomUUID(),
          contextJson: { templateCode: row.templateCode, name: row.name, restored: true },
        } });
        return snapshot(row);
      }
      const row = await tx.platformNotificationTemplate.create({ data: { ...data, isSystem: false } });
      await tx.auditAuditEvent.create({ data: {
        actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
        resourceType: "PLATFORM_NOTIFICATION_TEMPLATE", resourceId: row.templateId,
        action: "PLATFORM_NOTIFICATION_TEMPLATE_CREATED", correlationId: randomUUID(),
        contextJson: { templateCode: row.templateCode, name: row.name, category: row.category, channels: row.channels, variables: row.variables, content },
      } });
      return snapshot(row);
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new BadRequestException("A template already uses this event code.");
      throw error;
    });
  }

  @Delete(":templateCode")
  @Header("Cache-Control", "no-store")
  async remove(@Req() request: Request, @Param("templateCode") templateCode: string) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    const existing = await prisma.platformNotificationTemplate.findUnique({ where: { templateCode } });
    if (!existing) throw new NotFoundException("Notification template not found.");
    await withPlatformUserTransaction(actorUserId, async (tx) => {
      const updated = await tx.platformNotificationTemplate.update({
        where: { templateId: existing.templateId },
        data: { isActive: false, updatedAt: new Date() },
      });
      await tx.auditAuditEvent.create({ data: {
        actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
        resourceType: "PLATFORM_NOTIFICATION_TEMPLATE", resourceId: updated.templateId,
        action: "PLATFORM_NOTIFICATION_TEMPLATE_DEACTIVATED", correlationId: randomUUID(),
        contextJson: { templateCode: updated.templateCode, name: updated.name, deactivated: true },
      } });
    });
    return { deleted: true, templateCode };
  }

  @Patch(":templateCode")
  @Header("Cache-Control", "no-store")
  async update(@Req() request: Request, @Param("templateCode") templateCode: string, @Body() body: unknown) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    const existing = await prisma.platformNotificationTemplate.findUnique({ where: { templateCode } });
    if (!existing) throw new NotFoundException("Notification template not found.");
    const variables = Array.isArray(existing.variables) ? existing.variables.filter((item): item is string => typeof item === "string") : [];
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new BadRequestException("Invalid template update.");
    const input = body as Record<string, unknown>;
    const content = parseContent(input.content, variables);
    return withPlatformUserTransaction(actorUserId, async (tx) => {
      // This is a global platform catalog row, so record a tenantless platform
      // audit event in the same transaction.
      const updated = await tx.platformNotificationTemplate.update({
        where: { templateId: existing.templateId },
        data: { translations: content as Prisma.InputJsonValue, updatedByUserId: actorUserId, updatedAt: new Date() },
      });
      const previousContent = readTemplateContent(existing.translations);
      await tx.auditAuditEvent.create({ data: {
        actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
        resourceType: "PLATFORM_NOTIFICATION_TEMPLATE", resourceId: updated.templateId,
        action: "PLATFORM_NOTIFICATION_TEMPLATE_UPDATED", correlationId: randomUUID(),
        contextJson: { templateCode: updated.templateCode, name: updated.name, before: previousContent, after: content },
      } });
      return snapshot(updated);
    });
  }
}
