/**
 * BIQUEDIR shared validation boundary.
 *
 * This package owns reusable structural validation for untrusted input.
 *
 * It does not own:
 * - authentication or authorization
 * - tenant access decisions
 * - database integrity constraints
 * - domain workflow/business rules
 * - Prisma persistence models
 * - HTTP/Nest-specific request handling
 *
 * Domain schemas should be added only when an implemented feature
 * creates a concrete validation requirement.
 */

export * as PlatformValidation from "./platform/index.js";
export * as EdirValidation from "./edir/index.js";
export * as EqubValidation from "./equb/index.js";
export * as FinanceValidation from "./finance/index.js";
export * as SyncValidation from "./sync/index.js";
export * as SharedValidation from "./shared/index.js";
