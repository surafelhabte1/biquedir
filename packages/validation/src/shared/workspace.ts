import { z } from "zod";

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !/[\u0000-\u001f\u007f]/.test(value));
const name = z
  .string()
  .trim()
  .min(2)
  .max(200)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value));

/**
 * One account per human is keyed on the phone number, so the number has to reach
 * storage in one shape. Validating without normalizing let 0911..., 911... and
 * +251911... all through as written, and the uniqueness rule cannot see those as
 * the same person.
 */
export const EthiopianPhoneSchema = z
  .string()
  .trim()
  .regex(
    /^(?:0?(?:9|7)\d{8}|(?:\+?251)[79]\d{8})$/,
    "Use 9 or 7 followed by 8 digits, or +2519 or +2517 followed by 8 digits.",
  )
  .transform((value) => {
    const digits = value.replace(/\D/g, "");
    const local = digits.startsWith("251") ? digits.slice(3)
      : digits.startsWith("0") ? digits.slice(1)
      : digits;
    return `+251${local}`;
  });

export const WorkspaceAdministratorSchema = z.strictObject({
  name,
  phone: EthiopianPhoneSchema,
});

export type WorkspaceAdministrator = z.infer<
  typeof WorkspaceAdministratorSchema
>;
