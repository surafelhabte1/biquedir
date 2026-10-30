import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/client/client.ts";

export function createDatabaseClient(databaseUrl: string): PrismaClient {
  if (!databaseUrl) {
    throw new Error("A database connection URL is required.");
  }

  return new PrismaClient({
    adapter: new PrismaPg(databaseUrl),
  });
}

export const prisma = createDatabaseClient(process.env.DATABASE_URL ?? "");

export type DatabaseClient = typeof prisma;

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
