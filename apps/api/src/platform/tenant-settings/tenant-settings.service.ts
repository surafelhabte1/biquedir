import { randomUUID } from "node:crypto";
import { BadRequestException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import { withTenantTransaction, type TenantTransaction } from "@biquedir/database";
import { PlatformValidation, SharedValidation } from "@biquedir/validation";
import type { TenantSettingKey, TenantSettings } from "@biquedir/contracts/platform";
import { AuthenticationRequiredError, resolveAuthorizedRequest } from "../identity-access/authenticated-request.js";

const settingKeys = ["name", "description", "contactInformation", "locale", "timezone"] as const satisfies readonly TenantSettingKey[];

export class TenantSettingsService {
  private async operation<T>(headers: Headers, tenantId: string, permissionCode: "TENANT_SETTINGS_READ" | "TENANT_SETTINGS_UPDATE", work: (tx: TenantTransaction, actorId: string, authorizedTenantId: string, now: Date) => Promise<T>): Promise<T> {
    const now = new Date();
    const request = { permissionCode, domainScope: "SHARED" as const };
    try {
      const resolved = await resolveAuthorizedRequest(headers, tenantId, request, now);
      return await withTenantTransaction(resolved.tenant.tenantId, async tx => {
        const user = await tx.platformUserAccount.findUnique({ where: { userId: resolved.tenant.userId }, select: { accountStatus: true, authUserId: true } });
        const tenant = await tx.platformTenant.findFirst({ where: { tenantId: resolved.tenant.tenantId, lifecycleStatus: "ACTIVE" }, select: { tenantId: true } });
        if (user?.accountStatus !== "ACTIVE" || user.authUserId !== resolved.authUserId || !tenant) throw new Permissions.AuthorizationDeniedError();
        await Authorization.authorizeTenantOperation(resolved.tenant, request, now, tx);
        return work(tx, resolved.tenant.userId, tenant.tenantId, now);
      });
    } catch (error) {
      if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
      if (error instanceof Permissions.AuthorizationDeniedError || error instanceof TenantContext.TenantContextResolutionError) throw new ForbiddenException();
      throw error;
    }
  }

  async read(headers: Headers, tenantId: string): Promise<TenantSettings> {
    return this.operation(headers, tenantId, "TENANT_SETTINGS_READ", async (tx, _actorId, authorizedTenantId) => {
      const tenant = await tx.platformTenant.findFirstOrThrow({ where: { tenantId: authorizedTenantId }, select: { name: true, description: true, contactInformation: true, locale: true, timezone: true, updatedAt: true } });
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
        settings: settingKeys.map(key => ({ tenantId: authorizedTenantId, key, value: tenant[key] ?? "", updatedBy: latestByKey.get(key)?.actor ?? null, updatedAt: (latestByKey.get(key)?.at ?? tenant.updatedAt).toISOString() })),
      };
    });
  }

  async update(headers: Headers, tenantId: string, input: unknown) {
    return this.operation(headers, tenantId, "TENANT_SETTINGS_UPDATE", async (tx, actorId, authorizedTenantId, now) => {
      if (!SharedValidation.UuidSchema.safeParse(tenantId).success) throw new BadRequestException();
      const parsed = PlatformValidation.TenantSettingUpdateSchema.safeParse(input);
      if (!parsed.success) throw new BadRequestException("Invalid tenant setting value.");
      const { key } = parsed.data;
      const value = parsed.data.value as string;
      const current = await tx.platformTenant.findFirstOrThrow({ where: { tenantId: authorizedTenantId }, select: { name: true, description: true, contactInformation: true, locale: true, timezone: true, updatedAt: true } });
      const previousValue = current[key] ?? "";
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
        : key === "description"
          ? { description: normalizedValue || null, updatedAt: now }
          : key === "contactInformation"
            ? { contactInformation: normalizedValue || null, updatedAt: now }
            : key === "locale"
              ? { locale: normalizedValue, updatedAt: now }
              : { timezone: normalizedValue, updatedAt: now };
      const updated = await tx.platformTenant.update({ where: { tenantId: authorizedTenantId }, data: updateData, select: { name: true, description: true, contactInformation: true, locale: true, timezone: true, updatedAt: true } });
      await tx.auditAuditEvent.create({ data: { tenantId: authorizedTenantId, actorUserId: actorId, effectiveActorUserId: actorId, domain: "PLATFORM", resourceType: "TENANT_SETTING", resourceId: authorizedTenantId, action: "TENANT_SETTING_UPDATED", correlationId: randomUUID(), contextJson: { settingKey: key, previousValue, newValue: normalizedValue } } });
      return { tenantId: authorizedTenantId, key, value: updated[key] ?? "", updatedBy: actorId, updatedAt: updated.updatedAt.toISOString(), changed: true };
    });
  }
}
