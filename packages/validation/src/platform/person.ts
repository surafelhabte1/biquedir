import { z } from "zod";
import { EthiopianPhoneSchema } from "../shared/workspace.js";

const text = (max: number) => z.string().trim().min(1).max(max).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
// Exactly matches PostgreSQL btrim(value, ' '): no case folding/document rules.
const identifier = (max: number) => z.string().transform(value => value.replace(/^ +| +$/g, "")).pipe(
  z.string().min(1).max(max).refine(value => !/[\u0000-\u001f\u007f]/.test(value)),
);
const pair = (value: { identityType?: string; identityValue?: string }) => (value.identityType === undefined) === (value.identityValue === undefined);

export const CreatePersonSchema = z.strictObject({
  givenName: text(200), fatherName: text(200).optional(), grandfatherName: text(200).optional(),
  displayName: text(300).optional(), phone: EthiopianPhoneSchema.optional(),
  alternatePhone: EthiopianPhoneSchema.optional(), email: text(254).pipe(z.email()).optional(),
  identityType: identifier(100).optional(), identityValue: identifier(200).optional(),
}).refine(pair, { message: "Identifier type and value must be supplied together." });

export const PersonLookupSchema = z.strictObject({
  name: text(200).refine(value => value.length >= 2).optional(),
  phone: text(64).optional(), email: text(254).pipe(z.email()).optional(),
  identityType: identifier(100).optional(), identityValue: identifier(200).optional(),
  limit: z.number().int().min(1).max(20).default(20),
}).refine(pair, { message: "Identifier type and value must be supplied together." })
  .refine(value => [value.name, value.phone, value.email, value.identityType].some(field => field !== undefined), { message: "Lookup criteria are required." });
