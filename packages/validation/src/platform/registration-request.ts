import { z } from "zod";
import { WorkspaceAdministratorSchema } from "../shared/workspace.ts";

const name = z.string().trim().min(2).max(200).refine(value => !/[\u0000-\u001f\u007f]/.test(value));

export const RegistrationRequestSchema = z.strictObject({
  product: z.enum(["EDIR", "EQUB"]),
  name,
  description: z.string().trim().max(1000).refine(value => !/[\u0000-\u001f\u007f]/.test(value)).optional(),
  administrator: WorkspaceAdministratorSchema,
});

export type RegistrationRequest = z.infer<typeof RegistrationRequestSchema>;
