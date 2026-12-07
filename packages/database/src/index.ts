export {
  prisma,
  createDatabaseClient,
  disconnectDatabase,
  type DatabaseClient,
} from "./client/index.ts";

export {
  assertTenantId,
  setTenantContext,
  setAuthUserContext,
  setResolvedTenantContext,
} from "./tenant-context/index.ts";

export {
  withTenantTransaction,
  withAuthUserTransaction,
  withPlatformUserDiscoveryTransaction,
  withPlatformUserTransaction,
  type TenantTransaction,
} from "./transactions/index.ts";

export { setPlatformUserContext, setPlatformUserDiscoveryContext } from "./platform-user-context/index.ts";

export {
  Prisma,
} from "../generated/client/client.ts";
