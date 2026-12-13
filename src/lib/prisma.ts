import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

/* -------------------------------------------------------------------------- */
/* DATABASE CONNECTION                                                        */
/* -------------------------------------------------------------------------- */

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured.");
}

/* -------------------------------------------------------------------------- */
/* PRISMA SINGLETON & BOUNDED POSTGRES POOL                                   */
/* -------------------------------------------------------------------------- */

const globalForPrisma = globalThis as unknown as {
  __agentsIndiaPrisma?: PrismaClient;
};

function createPrismaClient() {
  const adapter = new PrismaPg({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });

  return new PrismaClient({
    adapter,
  });
}

const prisma = globalForPrisma.__agentsIndiaPrisma ?? createPrismaClient();

if (!globalForPrisma.__agentsIndiaPrisma) {
  globalForPrisma.__agentsIndiaPrisma = prisma;
}

/* -------------------------------------------------------------------------- */
/* EXPORT                                                                     */
/* -------------------------------------------------------------------------- */

export default prisma;