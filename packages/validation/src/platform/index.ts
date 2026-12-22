/**
 * platform validation schemas.
 *
 * Add schemas here only when an implemented requirement creates
 * a concrete shared validation need.
 */

export { CreatePersonSchema, PersonLookupSchema, IdentifierTypeSchema, SIMULATED_PHONE_OTP_CODE } from "./person.js";
export { TenantSettingKeySchema, TenantSettingUpdateSchema } from "./tenant-settings.js";
export { RegistrationRequestSchema } from "./registration-request.js";
export type { RegistrationRequest } from "./registration-request.js";
export { CredentialOtpRequestSchema, CredentialOtpVerifySchema, CredentialSetupCompleteSchema } from "./credential-setup.js";
export { SubscriptionPlanSchema, SubscriptionPlanStatusSchema, SubscriptionPlanAssignmentSchema, SubscriptionPlanRequestSchema, SubscriptionAddonPricingSchema, EdirSubscriptionFeaturesSchema, EDIR_SUBSCRIPTION_FEATURE_CATALOG } from "./subscription-plan.js";
export type { EdirSubscriptionFeatures } from "./subscription-plan.js";
