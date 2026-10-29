import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/client/client.ts";

function requireDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required.");
  }

  return databaseUrl;
}

const adapter = new PrismaPg(requireDatabaseUrl());

export const prisma = new PrismaClient({
  adapter,
});

export type DatabaseClient = typeof prisma;

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
