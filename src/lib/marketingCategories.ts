import prisma from "@/lib/prisma";

export const CORE_BUSINESS_TYPES = ["HEALTH", "MOTOR", "LIFE", "OTHER"] as const;
export type CoreBusinessType = (typeof CORE_BUSINESS_TYPES)[number];

export const BUILTIN_BUSINESS_OPTIONS = [
  { value: "HEALTH", label: "Health Insurance" },
  { value: "MOTOR", label: "Motor Insurance" },
  { value: "LIFE", label: "Life Insurance" },
  { value: "GENERAL", label: "General Insurance" },
  { value: "INVESTMENT", label: "Investment" },
  { value: "LOAN", label: "Loan" },
  { value: "OTHER", label: "Other" },
] as const;

let ensuredSchema = false;

export async function ensureMarketingCategorySchema(): Promise<void> {
  if (ensuredSchema) return;
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "Enquiry" ADD COLUMN IF NOT EXISTS "businessCategory" TEXT`
    );
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "MarketingCategory" (
        "id" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "MarketingCategory_pkey" PRIMARY KEY ("id")
      )
    `);
    await prisma.$executeRawUnsafe(
      `CREATE UNIQUE INDEX IF NOT EXISTS "MarketingCategory_userId_name_key" ON "MarketingCategory"("userId", "name")`
    );
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "MarketingCategory_userId_isActive_idx" ON "MarketingCategory"("userId", "isActive")`
    );
    ensuredSchema = true;
  } catch {
    // Best effort if database permissions disallow DDL.
  }
}

export function resolveEnquiryBusinessCategory(
  rawBusinessType: unknown,
  rawBusinessCategory?: unknown
): { businessType: CoreBusinessType; businessCategory: string | null } | null {
  const rawTypeText = String(rawBusinessType ?? "").trim();
  const explicitCategory = String(rawBusinessCategory ?? "").trim();

  if (!rawTypeText && !explicitCategory) {
    return null;
  }

  if (rawTypeText.startsWith("CUSTOM:")) {
    const customName = rawTypeText.slice("CUSTOM:".length).trim();
    if (!customName) return null;
    return {
      businessType: "OTHER",
      businessCategory: customName,
    };
  }

  const normalized = rawTypeText.toUpperCase();

  if (normalized === "HEALTH" || normalized === "HEALTH INSURANCE") {
    return {
      businessType: "HEALTH",
      businessCategory: explicitCategory || null,
    };
  }
  if (normalized === "MOTOR" || normalized === "MOTOR INSURANCE") {
    return {
      businessType: "MOTOR",
      businessCategory: explicitCategory || null,
    };
  }
  if (normalized === "LIFE" || normalized === "LIFE INSURANCE") {
    return {
      businessType: "LIFE",
      businessCategory: explicitCategory || null,
    };
  }
  if (normalized === "GENERAL" || normalized === "GENERAL INSURANCE") {
    return {
      businessType: "OTHER",
      businessCategory: explicitCategory || "General Insurance",
    };
  }
  if (normalized === "INVESTMENT") {
    return {
      businessType: "OTHER",
      businessCategory: explicitCategory || "Investment",
    };
  }
  if (normalized === "LOAN") {
    return {
      businessType: "OTHER",
      businessCategory: explicitCategory || "Loan",
    };
  }
  if (normalized === "OTHER") {
    return {
      businessType: "OTHER",
      businessCategory: explicitCategory || null,
    };
  }

  // Treat any non-enum marketing category string as OTHER + stored label.
  return {
    businessType: "OTHER",
    businessCategory: explicitCategory || rawTypeText,
  };
}
