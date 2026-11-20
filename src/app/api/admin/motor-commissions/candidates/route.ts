import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const INSURERS = {
  UIIC: "United India Insurance",
  NIA: "The New India Assurance",
  NIC: "National Insurance",
  OICL: "Oriental Insurance",
} as const;

const CHANNELS = ["DIRECT_AGENT", "PORTAL_AGENT"] as const;
const VEHICLES = ["PRIVATE_CAR", "TWO_WHEELER"] as const;
const POLICIES = ["PACKAGE", "SAOD", "TP_ONLY", "NEW_VEHICLE"] as const;

type InsurerKey = keyof typeof INSURERS;
type CandidateInput = {
  insurerKey?: string;
  channel?: string;
  vehicleType?: string;
  policyType?: string;
  fuel?: string | null;
  state?: string | null;
  ccMin?: number | string | null;
  ccMax?: number | string | null;
  kwMin?: number | string | null;
  kwMax?: number | string | null;
  ageMin?: number | string | null;
  ageMax?: number | string | null;
  tpCommission?: number | string | null;
  odCommission?: number | string | null;
  addonCommission?: number | string | null;
  paCommission?: number | string | null;
  netPremiumCommission?: number | string | null;
  rewardPercent?: number | string | null;
  tdsPercent?: number | string | null;
  policyYear?: number | string | null;
  firstYearTpOnly?: boolean;
  effectiveFrom?: string;
  effectiveTo?: string | null;
  sourceRef?: string;
  version?: string | null;
  notes?: string | null;
  priority?: number | string | null;
};

function optionalNumber(value: unknown): number | null {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function requiredDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function optionalDate(value: unknown): Date | null | "INVALID" {
  if (value === "" || value === null || value === undefined) return null;
  if (typeof value !== "string") return "INVALID";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "INVALID" : parsed;
}

function percentValid(value: number | null) {
  return value === null || (Number.isFinite(value) && value >= 0 && value <= 100);
}

function rangeValid(min: number | null, max: number | null) {
  if (min !== null && (!Number.isFinite(min) || min < 0)) return false;
  if (max !== null && (!Number.isFinite(max) || max < 0)) return false;
  return min === null || max === null || min <= max;
}

function cleanOptionalText(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function validateCandidate(input: CandidateInput) {
  const errors: string[] = [];

  const insurerKey = String(input.insurerKey ?? "").toUpperCase() as InsurerKey;
  const channel = String(input.channel ?? "").toUpperCase();
  const vehicleType = String(input.vehicleType ?? "").toUpperCase();
  const policyType = String(input.policyType ?? "").toUpperCase();

  if (!Object.prototype.hasOwnProperty.call(INSURERS, insurerKey)) {
    errors.push("Invalid insurerKey.");
  }
  if (!CHANNELS.includes(channel as (typeof CHANNELS)[number])) {
    errors.push("channel must be DIRECT_AGENT or PORTAL_AGENT.");
  }
  if (!VEHICLES.includes(vehicleType as (typeof VEHICLES)[number])) {
    errors.push("vehicleType must be PRIVATE_CAR or TWO_WHEELER.");
  }
  if (!POLICIES.includes(policyType as (typeof POLICIES)[number])) {
    errors.push("Invalid policyType.");
  }

  const sourceRef = cleanOptionalText(input.sourceRef);
  if (!sourceRef) errors.push("sourceRef is required.");

  const effectiveFrom = requiredDate(input.effectiveFrom);
  if (!effectiveFrom) errors.push("A valid effectiveFrom date is required.");

  const effectiveTo = optionalDate(input.effectiveTo);
  if (effectiveTo === "INVALID") errors.push("effectiveTo is invalid.");
  if (
    effectiveFrom &&
    effectiveTo instanceof Date &&
    effectiveTo < effectiveFrom
  ) {
    errors.push("effectiveTo cannot be before effectiveFrom.");
  }

  const ccMin = optionalNumber(input.ccMin);
  const ccMax = optionalNumber(input.ccMax);
  const kwMin = optionalNumber(input.kwMin);
  const kwMax = optionalNumber(input.kwMax);
  const ageMin = optionalNumber(input.ageMin);
  const ageMax = optionalNumber(input.ageMax);

  if (!rangeValid(ccMin, ccMax)) errors.push("Invalid CC range.");
  if (!rangeValid(kwMin, kwMax)) errors.push("Invalid kW range.");
  if (!rangeValid(ageMin, ageMax)) errors.push("Invalid age range.");

  const tpCommission = optionalNumber(input.tpCommission);
  const odCommission = optionalNumber(input.odCommission);
  const addonCommission = optionalNumber(input.addonCommission);
  const paCommission = optionalNumber(input.paCommission);
  const netPremiumCommission = optionalNumber(input.netPremiumCommission);
  const rewardPercent = optionalNumber(input.rewardPercent);
  const tdsPercent = optionalNumber(input.tdsPercent);

  const percentages = [
    ["tpCommission", tpCommission],
    ["odCommission", odCommission],
    ["addonCommission", addonCommission],
    ["paCommission", paCommission],
    ["netPremiumCommission", netPremiumCommission],
    ["rewardPercent", rewardPercent],
    ["tdsPercent", tdsPercent],
  ] as const;

  for (const [name, value] of percentages) {
    if (!percentValid(value)) errors.push(`${name} must be between 0 and 100.`);
  }

  const hasCommission = percentages
    .filter(([name]) => name !== "tdsPercent")
    .some(([, value]) => value !== null);

  if (!hasCommission) {
    errors.push("At least one commission/reward percentage is required.");
  }

  const policyYear = optionalNumber(input.policyYear);
  if (
    policyYear !== null &&
    (!Number.isInteger(policyYear) || policyYear < 1)
  ) {
    errors.push("policyYear must be a positive whole number.");
  }

  const priority = optionalNumber(input.priority);
  if (
    priority !== null &&
    (!Number.isInteger(priority) || priority < 0)
  ) {
    errors.push("priority must be a non-negative whole number.");
  }

  return {
    errors,
    data: {
      insurerKey,
      insurerName: INSURERS[insurerKey],
      channel,
      vehicleType,
      policyType,
      fuel: cleanOptionalText(input.fuel)?.toUpperCase() ?? null,
      state: cleanOptionalText(input.state)?.toUpperCase() ?? null,
      ccMin,
      ccMax,
      kwMin,
      kwMax,
      ageMin,
      ageMax,
      tpCommission,
      odCommission,
      addonCommission,
      paCommission,
      netPremiumCommission,
      rewardPercent,
      policyYear,
      firstYearTpOnly: Boolean(input.firstYearTpOnly),
      tdsPercent,
      effectiveFrom,
      effectiveTo: effectiveTo instanceof Date ? effectiveTo : null,
      sourceRef,
      version: cleanOptionalText(input.version),
      notes: cleanOptionalText(input.notes),
      priority: priority ?? 100,
    },
  };
}

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const insurerKey = url.searchParams.get("insurerKey")?.toUpperCase();
    const channel = url.searchParams.get("channel")?.toUpperCase();
    const vehicleType = url.searchParams.get("vehicleType")?.toUpperCase();
    const policyType = url.searchParams.get("policyType")?.toUpperCase();

    const rules = await prisma.motorCommissionRule.findMany({
      where: {
        status: "PENDING_REVIEW",
        isActive: false,
        ...(insurerKey ? { insurerKey } : {}),
        ...(channel ? { channel } : {}),
        ...(vehicleType ? { vehicleType } : {}),
        ...(policyType ? { policyType } : {}),
      },
      orderBy: [
        { priority: "desc" },
        { effectiveFrom: "desc" },
        { createdAt: "desc" },
      ],
    });

    return NextResponse.json({
      success: true,
      count: rules.length,
      candidates: rules,
    });
  } catch (error) {
    console.error("Commission candidate GET failed:", error);
    return NextResponse.json(
      { success: false, message: "Unable to load commission candidates." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as
      | CandidateInput
      | { candidates?: CandidateInput[] };

    const inputs = Array.isArray((body as { candidates?: CandidateInput[] }).candidates)
      ? (body as { candidates: CandidateInput[] }).candidates
      : [body as CandidateInput];

    if (inputs.length === 0 || inputs.length > 200) {
      return NextResponse.json(
        {
          success: false,
          message: "Submit between 1 and 200 candidates per request.",
        },
        { status: 400 },
      );
    }

    const checked = inputs.map(validateCandidate);
    const validationErrors = checked
      .map((item, index) => ({ index, errors: item.errors }))
      .filter((item) => item.errors.length > 0);

    if (validationErrors.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Candidate validation failed.",
          validationErrors,
        },
        { status: 400 },
      );
    }

    const created = [];

    for (const item of checked) {
      const data = item.data;

      // Prevent the same extracted source rule from being staged repeatedly.
      const duplicate = await prisma.motorCommissionRule.findFirst({
        where: {
          insurerKey: data.insurerKey,
          channel: data.channel,
          vehicleType: data.vehicleType,
          policyType: data.policyType,
          fuel: data.fuel,
          state: data.state,
          ccMin: data.ccMin,
          ccMax: data.ccMax,
          kwMin: data.kwMin,
          kwMax: data.kwMax,
          ageMin: data.ageMin,
          ageMax: data.ageMax,
          policyYear: data.policyYear,
          sourceRef: data.sourceRef,
          version: data.version,
          effectiveFrom: data.effectiveFrom!,
          status: "PENDING_REVIEW",
          isActive: false,
        },
      });

      if (duplicate) {
        created.push({
          created: false,
          reason: "DUPLICATE_PENDING_CANDIDATE",
          rule: duplicate,
        });
        continue;
      }

      const rule = await prisma.motorCommissionRule.create({
        data: {
          ...data,
          insurerName: data.insurerName!,
          effectiveFrom: data.effectiveFrom!,
          sourceRef: data.sourceRef!,
          status: "PENDING_REVIEW",
          isActive: false,
        },
      });

      created.push({
        created: true,
        reason: "STAGED_FOR_REVIEW",
        rule,
      });
    }

    return NextResponse.json(
      {
        success: true,
        message:
          "Candidates were staged safely. They are not active and cannot be used by the calculator until an admin verifies and publishes them.",
        count: created.length,
        createdCount: created.filter((item) => item.created).length,
        candidates: created,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Commission candidate POST failed:", error);
    return NextResponse.json(
      { success: false, message: "Unable to stage commission candidates." },
      { status: 500 },
    );
  }
}
