// The raw Prisma client. Only files in src/db may import this (enforced by lint).
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function create(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  // Hosted databases sign with their own authority; give its certificate here.
  const ca = process.env.DATABASE_CA_CERT;
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      // Each serverless instance keeps few connections; the pooler shares them.
      max: Number(process.env.DATABASE_POOL_MAX) || 10,
      ...(ca ? { ssl: { ca } } : {}),
    }),
  });
}

export const prisma = globalForPrisma.prisma ?? create();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
