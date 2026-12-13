import prisma from "@/lib/prisma";

let ensuredCanViewAllSubAgentsColumn = false;

/**
 * Ensures the `Staff.canViewAllSubAgents` column exists before querying or
 * updating it, so deployments without a manual `prisma db push` stay safe.
 */
export async function ensureStaffCanViewAllSubAgentsColumn(): Promise<void> {
  if (ensuredCanViewAllSubAgentsColumn) return;
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "Staff" ADD COLUMN IF NOT EXISTS "canViewAllSubAgents" BOOLEAN NOT NULL DEFAULT false`
    );
    ensuredCanViewAllSubAgentsColumn = true;
  } catch {
    // Best-effort; ignore if database user does not allow DDL.
  }
}
