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

export const EthiopianPhoneSchema = z
  .string()
  .trim()
  .regex(
    /^(?:(?:09|07)\d{8}|\+251[79]\d{8})$/,
    "Use 09 or 07 followed by 8 digits, or +2519 or +2517 followed by 8 digits.",
  );

export const WorkspaceAdministratorSchema = z.strictObject({
  name,
  phone: EthiopianPhoneSchema,
});

export type WorkspaceAdministrator = z.infer<
  typeof WorkspaceAdministratorSchema
>;
