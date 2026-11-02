import { z } from "zod";

const cleanText = (max: number) => z.string().trim().min(1).max(max)
  .refine(value => !/[\u0000-\u001f\u007f]/.test(value));

export const TenantSettingKeySchema = z.enum(["name", "description", "contactInformation", "locale", "timezone"]);

export const TenantSettingUpdateSchema = z.strictObject({
  key: TenantSettingKeySchema,
  value: z.unknown(),
}).superRefine((setting, context) => {
  if (setting.key === "name") {
    const result = cleanText(200).safeParse(setting.value);
    if (!result.success) context.addIssue({ code: "custom", path: ["value"], message: "Tenant name must be a non-empty string of at most 200 characters." });
  } else if (setting.key === "description" || setting.key === "contactInformation") {
    const result = z.string().trim().max(setting.key === "description" ? 2000 : 500).refine(value => !/[\u0000-\u001f\u007f]/.test(value)).safeParse(setting.value);
    if (!result.success) context.addIssue({ code: "custom", path: ["value"], message: "Tenant profile value is too long or contains unsupported characters." });
  } else if (setting.key === "locale") {
    const result = z.string().trim().min(2).max(35).regex(/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/).safeParse(setting.value);
    if (!result.success) context.addIssue({ code: "custom", path: ["value"], message: "Locale must be a valid language tag." });
  } else if (setting.key === "timezone") {
    const result = z.string().trim().min(1).max(100).safeParse(setting.value);
    if (!result.success) {
      context.addIssue({ code: "custom", path: ["value"], message: "Timezone must be a valid IANA time zone." });
      return;
    }
    try { new Intl.DateTimeFormat("en", { timeZone: result.data }); }
    catch { context.addIssue({ code: "custom", path: ["value"], message: "Timezone must be a valid IANA time zone." }); }
  }
});
