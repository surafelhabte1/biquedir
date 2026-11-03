import { randomUUID } from "node:crypto";
import { BadRequestException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import { withTenantTransaction, Prisma, type TenantTransaction } from "@biquedir/database";
import { PlatformValidation, SharedValidation } from "@biquedir/validation";
import { EDIR_TENANT_SETTING_KEYS, EQUB_TENANT_SETTING_KEYS, TENANT_PROFILE_SETTING_KEYS, type TenantSettingKey, type TenantSettings } from "@biquedir/contracts/platform";
import { AuthenticationRequiredError, resolveAuthorizedRequest } from "../identity-access/authenticated-request.js";

type TenantProfile = { name: string; description: string | null; updatedAt: Date };
function isProfileSetting(key: TenantSettingKey): key is (typeof TENANT_PROFILE_SETTING_KEYS)[number] {
  return (TENANT_PROFILE_SETTING_KEYS as readonly string[]).includes(key);
}
function profileValue(tenant: TenantProfile, key: (typeof TENANT_PROFILE_SETTING_KEYS)[number]): string {
  switch (key) {
    case "name": return tenant.name;
    case "description": return tenant.description ?? "";
  }
}

export class TenantSettingsService {
  private async operation<T>(headers: Headers, tenantId: string, permissionCode: "TENANT_SETTINGS_READ" | "TENANT_SETTINGS_UPDATE", work: (tx: TenantTransaction, actorId: string, authorizedTenantId: string, product: "EDIR" | "EQUB", now: Date) => Promise<T>): Promise<T> {
    const now = new Date();
    const request = { permissionCode, domainScope: "SHARED" as const };
    try {
      const resolved = await resolveAuthorizedRequest(headers, tenantId, request, now);
      return await withTenantTransaction(resolved.tenant.tenantId, async tx => {
        const user = await tx.platformUserAccount.findUnique({ where: { userId: resolved.tenant.userId }, select: { accountStatus: true, authUserId: true } });
        const tenant = await tx.platformTenant.findFirst({ where: { tenantId: resolved.tenant.tenantId, lifecycleStatus: "ACTIVE" }, select: { tenantId: true, tenantType: true } });
        if (user?.accountStatus !== "ACTIVE" || user.authUserId !== resolved.authUserId || !tenant) throw new Permissions.AuthorizationDeniedError();
        if (tenant.tenantType !== "EDIR" && tenant.tenantType !== "EQUB") throw new Permissions.AuthorizationDeniedError();
        await Authorization.authorizeTenantOperation(resolved.tenant, request, now, tx);
        return work(tx, resolved.tenant.userId, tenant.tenantId, tenant.tenantType, now);
      });
    } catch (error) {
      if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
      if (error instanceof Permissions.AuthorizationDeniedError || error instanceof TenantContext.TenantContextResolutionError) throw new ForbiddenException();
      throw error;
    }
  }

  async read(headers: Headers, tenantId: string): Promise<TenantSettings> {
    return this.operation(headers, tenantId, "TENANT_SETTINGS_READ", async (tx, _actorId, authorizedTenantId, product) => {
      const tenant = await tx.platformTenant.findFirstOrThrow({ where: { tenantId: authorizedTenantId }, select: { name: true, description: true, updatedAt: true } });
      const stored = await tx.platformTenantSettings.findUnique({ where: { tenantId: authorizedTenantId }, select: { settings: true, updatedAt: true } });
      const productKeys: readonly TenantSettingKey[] = product === "EDIR" ? EDIR_TENANT_SETTING_KEYS : EQUB_TENANT_SETTING_KEYS;
      const settingKeys = [...TENANT_PROFILE_SETTING_KEYS, ...productKeys];
      const values = stored?.settings && typeof stored.settings === "object" && !Array.isArray(stored.settings)
        ? stored.settings as Record<string, unknown>
        : {};
      const latest = await Promise.all(settingKeys.map(async key => {
        const rows = await tx.$queryRaw<{ actor_user_id: string | null; occurred_at: Date }[]>`
          SELECT actor_user_id, occurred_at FROM audit.audit_event
          WHERE tenant_id=${authorizedTenantId}::uuid AND resource_type='TENANT_SETTING'
            AND resource_id=${authorizedTenantId}::uuid AND action='TENANT_SETTING_UPDATED'
            AND context_json->>'settingKey'=${key}
          ORDER BY occurred_at DESC, audit_event_id DESC LIMIT 1`;
        return [key, rows[0] ? { actor: rows[0].actor_user_id, at: rows[0].occurred_at } : undefined] as const;
      }));
      const latestByKey = new Map(latest);
      return {
        tenantId: authorizedTenantId,
        product,
        settings: settingKeys.map(key => ({ tenantId: authorizedTenantId, key, value: isProfileSetting(key) ? profileValue(tenant, key) : typeof values[key] === "string" ? values[key] as string : "", updatedBy: latestByKey.get(key)?.actor ?? null, updatedAt: (latestByKey.get(key)?.at ?? (isProfileSetting(key) ? tenant.updatedAt : stored?.updatedAt ?? tenant.updatedAt)).toISOString() })),
      };
    });
  }

  async update(headers: Headers, tenantId: string, input: unknown) {
    return this.operation(headers, tenantId, "TENANT_SETTINGS_UPDATE", async (tx, actorId, authorizedTenantId, product, now) => {
      if (!SharedValidation.UuidSchema.safeParse(tenantId).success) throw new BadRequestException();
      const parsed = PlatformValidation.TenantSettingUpdateSchema.safeParse(input);
      if (!parsed.success) throw new BadRequestException("Invalid tenant setting value.");
      const { key } = parsed.data;
      const profileKey = isProfileSetting(key);
      const productKeys: readonly string[] = product === "EDIR" ? EDIR_TENANT_SETTING_KEYS : EQUB_TENANT_SETTING_KEYS;
      if (!profileKey && !productKeys.includes(key)) throw new BadRequestException("This setting is not available for the tenant's product.");
      const value = parsed.data.value as string;
      if (!profileKey) {
        const stored = await tx.platformTenantSettings.findUnique({ where: { tenantId: authorizedTenantId }, select: { settings: true, updatedAt: true } });
        const currentValues = stored?.settings && typeof stored.settings === "object" && !Array.isArray(stored.settings)
          ? stored.settings as Record<string, unknown>
          : {};
        const previousValue = typeof currentValues[key] === "string" ? currentValues[key] as string : "";
        const normalizedValue = value.trim();
        if (previousValue === normalizedValue) {
          const prior = await tx.$queryRaw<{ actor_user_id: string | null; occurred_at: Date }[]>`
            SELECT actor_user_id, occurred_at FROM audit.audit_event
            WHERE tenant_id=${authorizedTenantId}::uuid AND resource_type='TENANT_SETTING'
              AND resource_id=${authorizedTenantId}::uuid AND action='TENANT_SETTING_UPDATED'
              AND context_json->>'settingKey'=${key}
            ORDER BY occurred_at DESC, audit_event_id DESC LIMIT 1`;
          return { tenantId: authorizedTenantId, key, value: previousValue, updatedBy: prior[0]?.actor_user_id ?? null, updatedAt: (prior[0]?.occurred_at ?? stored?.updatedAt ?? now).toISOString(), changed: false };
        }
        const updated = await tx.platformTenantSettings.upsert({
          where: { tenantId: authorizedTenantId },
          create: { tenantId: authorizedTenantId, settings: { [key]: normalizedValue }, updatedAt: now },
          update: { settings: { ...Object.fromEntries(Object.entries(currentValues).filter(([, currentValue]) => typeof currentValue === "string")), [key]: normalizedValue } as Prisma.InputJsonValue, updatedAt: now },
          select: { updatedAt: true },
        });
        await tx.auditAuditEvent.create({ data: { tenantId: authorizedTenantId, actorUserId: actorId, effectiveActorUserId: actorId, domain: "PLATFORM", resourceType: "TENANT_SETTING", resourceId: authorizedTenantId, action: "TENANT_SETTING_UPDATED", correlationId: randomUUID(), contextJson: { product, settingKey: key, previousValue, newValue: normalizedValue } } });
        return { tenantId: authorizedTenantId, key, value: normalizedValue, updatedBy: actorId, updatedAt: updated.updatedAt.toISOString(), changed: true };
      }
      const current = await tx.platformTenant.findFirstOrThrow({ where: { tenantId: authorizedTenantId }, select: { name: true, description: true, updatedAt: true } });
      const previousValue = profileValue(current, key);
      const normalizedValue = value.trim();
      if (previousValue === normalizedValue) {
        const prior = await tx.$queryRaw<{ actor_user_id: string | null; occurred_at: Date }[]>`
          SELECT actor_user_id, occurred_at FROM audit.audit_event
          WHERE tenant_id=${authorizedTenantId}::uuid AND resource_type='TENANT_SETTING'
            AND resource_id=${authorizedTenantId}::uuid AND action='TENANT_SETTING_UPDATED'
            AND context_json->>'settingKey'=${key}
          ORDER BY occurred_at DESC, audit_event_id DESC LIMIT 1`;
        return { tenantId: authorizedTenantId, key, value: previousValue, updatedBy: prior[0]?.actor_user_id ?? null, updatedAt: (prior[0]?.occurred_at ?? current.updatedAt).toISOString(), changed: false };
      }
      const updateData = key === "name"
        ? { name: normalizedValue, updatedAt: now }
        : { description: normalizedValue || null, updatedAt: now };
      const updated = await tx.platformTenant.update({ where: { tenantId: authorizedTenantId }, data: updateData, select: { name: true, description: true, updatedAt: true } });
      await tx.auditAuditEvent.create({ data: { tenantId: authorizedTenantId, actorUserId: actorId, effectiveActorUserId: actorId, domain: "PLATFORM", resourceType: "TENANT_SETTING", resourceId: authorizedTenantId, action: "TENANT_SETTING_UPDATED", correlationId: randomUUID(), contextJson: { settingKey: key, previousValue, newValue: normalizedValue } } });
      return { tenantId: authorizedTenantId, key, value: profileValue(updated, key), updatedBy: actorId, updatedAt: updated.updatedAt.toISOString(), changed: true };
    });
  }
}
