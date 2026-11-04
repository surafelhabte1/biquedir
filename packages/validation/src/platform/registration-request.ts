import { z } from "zod";
import { WorkspaceAdministratorSchema } from "../shared/workspace.js";

const name = z.string().trim().min(2).max(200).refine(value => !/[\u0000-\u001f\u007f]/.test(value));

export const RegistrationRequestSchema = z.strictObject({
  product: z.enum(["EDIR", "EQUB"]),
  name,
  description: z.string().trim().max(1000).refine(value => !/[\u0000-\u001f\u007f]/.test(value)).optional(),
  administrator: WorkspaceAdministratorSchema,
  password: z.string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be no more than 128 characters.")
    .regex(/[A-Z]/, "Password must include an uppercase letter.")
    .regex(/[0-9]/, "Password must include a number.")
    .regex(/[^A-Za-z0-9\s]/, "Password must include a special character."),
});

export type RegistrationRequest = z.infer<typeof RegistrationRequestSchema>;
