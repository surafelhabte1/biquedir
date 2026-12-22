import { z } from "zod";

/**
 * Structurally validates a UUID identifier.
 *
 * This schema deliberately validates only UUID structure.
 * It does not prove:
 * - that the referenced entity exists;
 * - that the entity belongs to a tenant;
 * - that the caller may access the entity;
 * - that the identifier is valid for a particular business operation.
 *
 * Those responsibilities belong to the applicable application,
 * authorization, and persistence boundaries.
 */
export const UuidSchema = z.uuid();

export type Uuid = z.infer<typeof UuidSchema>;

export {
  EthiopianPhoneSchema,
  WorkspaceAdministratorSchema,
  WorkspaceNameSchema,
  WorkspaceNameUpdateSchema,
} from "./workspace.js";
export type { WorkspaceAdministrator } from "./workspace.js";
