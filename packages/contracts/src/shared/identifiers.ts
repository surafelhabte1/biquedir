/**
 * Transport-level identifier aliases.
 *
 * These aliases communicate semantic intent at application boundaries.
 * They do not replace runtime validation and they do not expose
 * database/Prisma model types.
 */
export type TenantId = string;
export type UserAccountId = string;
export type PersonId = string;
export type TenantAccessId = string;

/**
 * Generic opaque identifier for resources whose domain-specific
 * identifier alias has not yet been introduced.
 */
export type ResourceId = string;