import { z } from "zod";
import { EthiopianPhoneSchema } from "../shared/workspace.ts";

const password = z.string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be no more than 128 characters.")
  .regex(/[A-Z]/, "Password must include an uppercase letter.")
  .regex(/[0-9]/, "Password must include a number.")
  .regex(/[^A-Za-z0-9\s]/, "Password must include a special character.");

export const CredentialOtpRequestSchema = z.strictObject({ phone: EthiopianPhoneSchema });
export const CredentialOtpVerifySchema = z.strictObject({
  phone: EthiopianPhoneSchema,
  code: z.string().regex(/^\d{6}$/),
});
export const CredentialSetupCompleteSchema = z.strictObject({
  phone: EthiopianPhoneSchema,
  token: z.uuid(),
  password,
});
