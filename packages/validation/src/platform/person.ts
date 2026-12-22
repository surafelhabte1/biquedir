import { z } from "zod";
import { EthiopianPhoneSchema } from "../shared/workspace.ts";

const text = (max: number) => z.string().trim().min(1).max(max).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
/** Human names accept Unicode letters (including Ethiopic), combining marks,
 * spaces, and common name separators. Numbers and unrelated symbols are rejected. */
export const PersonNameSchema = z.string().trim().min(1).max(200).regex(
  /^[\p{L}\p{M}]+(?:(?:\p{Zs}+|[-'’ʼ.])[\p{L}\p{M}]+)*$/u,
  "Use letters with spaces, hyphens, apostrophes, or periods.",
);
// Exactly matches PostgreSQL btrim(value, ' '): no case folding/document rules.
const identifier = (max: number) => z.string().transform(value => value.replace(/^ +| +$/g, "")).pipe(
  z.string().min(1).max(max).refine(value => !/[\u0000-\u001f\u007f]/.test(value)),
);
/**
 * A national id, licence or passport identifies the human, not their membership
 * of one organization, so the kinds that count are settled here rather than
 * inside a product. EDIR constrained them and the platform accepted any string,
 * which meant the same field was validated two different ways.
 */
export const IdentifierTypeSchema = z.enum(["National ID", "Driver licence", "Passport"]);
export const SIMULATED_PHONE_OTP_CODE = "123456";

const pair = (value: { identityType?: string; identityValue?: string }) => (value.identityType === undefined) === (value.identityValue === undefined);

export const CreatePersonSchema = z.strictObject({
  givenName: PersonNameSchema, fatherName: PersonNameSchema.optional(), grandfatherName: PersonNameSchema.optional(),
  phone: EthiopianPhoneSchema.optional(),
  alternatePhone: EthiopianPhoneSchema.optional(), email: text(254).pipe(z.email()).optional(),
  identityType: IdentifierTypeSchema.optional(), identityValue: identifier(200).optional(),
}).refine(pair, { message: "Identifier type and value must be supplied together." });

export const PersonLookupSchema = z.strictObject({
  name: text(200).refine(value => value.length >= 2).optional(),
  phone: text(64).optional(), email: text(254).pipe(z.email()).optional(),
  identityType: IdentifierTypeSchema.optional(), identityValue: identifier(200).optional(),
  limit: z.number().int().min(1).max(20).default(20),
}).refine(pair, { message: "Identifier type and value must be supplied together." })
  .refine(value => [value.name, value.phone, value.email, value.identityType].some(field => field !== undefined), { message: "Lookup criteria are required." });
