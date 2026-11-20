import {
  NextRequest,
  NextResponse,
} from "next/server";

import prisma from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* -------------------------------------------------------------------------- */
/* CONSTANTS                                                                  */
/* -------------------------------------------------------------------------- */

const VALID_INSURERS = [
  "UIIC",
  "NIA",
  "NIC",
  "OICL",
] as const;

const VALID_CHANNELS = [
  "DIRECT_AGENT",
  "PORTAL_AGENT",
] as const;

const VALID_VEHICLES = [
  "PRIVATE_CAR",
  "TWO_WHEELER",
] as const;

const VALID_POLICIES = [
  "PACKAGE",
  "SAOD",
  "TP_ONLY",
  "NEW_VEHICLE",
] as const;

const VALID_STATUSES = [
  "DRAFT",
  "PENDING_REVIEW",
  "VERIFIED",
  "SUPERSEDED",
  "INACTIVE",
] as const;

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */

function text(value: unknown) {
  return String(value ?? "").trim();
}

function upper(value: unknown) {
  return text(value).toUpperCase();
}

function optionalText(value: unknown) {
  const valueText = text(value);
  return valueText || null;
}

function optionalUpper(value: unknown) {
  const valueText = upper(value);
  return valueText || null;
}

function optionalNumber(value: unknown) {
  if (
    value === null ||
    value === undefined ||
    text(value) === ""
  ) {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    throw new Error(
      `Invalid number: ${text(value)}`
    );
  }

  return parsed;
}

function optionalInteger(value: unknown) {
  const parsed = optionalNumber(value);

  if (parsed === null) {
    return null;
  }

  if (!Number.isInteger(parsed)) {
    throw new Error(
      `Invalid whole number: ${text(value)}`
    );
  }

  return parsed;
}

function optionalBoolean(
  value: unknown,
  defaultValue = false
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return defaultValue;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = upper(value);

  if (
    normalized === "TRUE" ||
    normalized === "1" ||
    normalized === "YES"
  ) {
    return true;
  }

  if (
    normalized === "FALSE" ||
    normalized === "0" ||
    normalized === "NO"
  ) {
    return false;
  }

  return defaultValue;
}

function parseDate(
  value: unknown,
  required = false
) {
  const valueText = text(value);

  if (!valueText) {
    if (required) {
      throw new Error(
        "Effective From is required."
      );
    }

    return null;
  }

  /*
   * HTML date inputs normally send YYYY-MM-DD.
   * ISO date/time values are also accepted.
   */
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(
    valueText
  )
    ? new Date(
        `${valueText}T00:00:00.000Z`
      )
    : new Date(valueText);

  if (Number.isNaN(parsed.getTime())) {
    throw new Error(
      `Invalid date: ${valueText}`
    );
  }

  return parsed;
}

function decimalToNumber(value: unknown) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const parsed = Number(String(value));

  return Number.isFinite(parsed)
    ? parsed
    : null;
}

function validatePercentage(
  name: string,
  value: number | null
) {
  if (value === null) {
    return;
  }

  if (value < 0 || value > 100) {
    throw new Error(
      `${name} must be between 0 and 100.`
    );
  }
}

function validateRange(
  name: string,
  min: number | null,
  max: number | null
) {
  if (
    min !== null &&
    min < 0
  ) {
    throw new Error(
      `${name} minimum cannot be negative.`
    );
  }

  if (
    max !== null &&
    max < 0
  ) {
    throw new Error(
      `${name} maximum cannot be negative.`
    );
  }

  if (
    min !== null &&
    max !== null &&
    min > max
  ) {
    throw new Error(
      `${name} minimum cannot be greater than maximum.`
    );
  }
}

/* -------------------------------------------------------------------------- */
/* SERIALIZER                                                                 */
/* -------------------------------------------------------------------------- */

function serialize(rule: any) {
  return {
    ...rule,

    tpCommission:
      decimalToNumber(
        rule.tpCommission
      ),

    odCommission:
      decimalToNumber(
        rule.odCommission
      ),

    addonCommission:
      decimalToNumber(
        rule.addonCommission
      ),

    paCommission:
      decimalToNumber(
        rule.paCommission
      ),

    netPremiumCommission:
      decimalToNumber(
        rule.netPremiumCommission
      ),

    rewardPercent:
      decimalToNumber(
        rule.rewardPercent
      ),

    tdsPercent:
      decimalToNumber(
        rule.tdsPercent
      ),
  };
}

/* -------------------------------------------------------------------------- */
/* BUILD + VALIDATE DATA                                                      */
/* -------------------------------------------------------------------------- */

function buildData(
  body: Record<string, unknown>
) {
  const insurerKey =
    upper(body.insurerKey);

  const insurerName =
    text(body.insurerName);

  const channel =
    upper(
      body.channel ||
        "DIRECT_AGENT"
    );

  const vehicleType =
    upper(body.vehicleType);

  const policyType =
    upper(body.policyType);

  const fuel =
    optionalUpper(body.fuel);

  const state =
    optionalUpper(body.state);

  const status =
    upper(
      body.status ||
        "PENDING_REVIEW"
    );

  if (
    !VALID_INSURERS.includes(
      insurerKey as
        (typeof VALID_INSURERS)[number]
    )
  ) {
    throw new Error(
      "Invalid insurer."
    );
  }

  if (!insurerName) {
    throw new Error(
      "Insurer name is required."
    );
  }

  if (
    !VALID_CHANNELS.includes(
      channel as
        (typeof VALID_CHANNELS)[number]
    )
  ) {
    throw new Error(
      "Agent type must be Direct Agent or Portal Agent."
    );
  }

  if (
    !VALID_VEHICLES.includes(
      vehicleType as
        (typeof VALID_VEHICLES)[number]
    )
  ) {
    throw new Error(
      "Invalid vehicle type."
    );
  }

  if (
    !VALID_POLICIES.includes(
      policyType as
        (typeof VALID_POLICIES)[number]
    )
  ) {
    throw new Error(
      "Invalid policy type."
    );
  }

  if (
    !VALID_STATUSES.includes(
      status as
        (typeof VALID_STATUSES)[number]
    )
  ) {
    throw new Error(
      "Invalid commission rule status."
    );
  }

  const ccMin =
    optionalNumber(body.ccMin);

  const ccMax =
    optionalNumber(body.ccMax);

  const kwMin =
    optionalNumber(body.kwMin);

  const kwMax =
    optionalNumber(body.kwMax);

  const ageMin =
    optionalNumber(body.ageMin);

  const ageMax =
    optionalNumber(body.ageMax);

  validateRange(
    "CC",
    ccMin,
    ccMax
  );

  validateRange(
    "kW",
    kwMin,
    kwMax
  );

  validateRange(
    "Vehicle age",
    ageMin,
    ageMax
  );

  const tpCommission =
    optionalNumber(
      body.tpCommission
    );

  const odCommission =
    optionalNumber(
      body.odCommission
    );

  const addonCommission =
    optionalNumber(
      body.addonCommission
    );

  const paCommission =
    optionalNumber(
      body.paCommission
    );

  const netPremiumCommission =
    optionalNumber(
      body.netPremiumCommission
    );

  const rewardPercent =
    optionalNumber(
      body.rewardPercent
    );

  const tdsPercent =
    optionalNumber(
      body.tdsPercent
    );

  validatePercentage(
    "TP commission",
    tpCommission
  );

  validatePercentage(
    "OD commission",
    odCommission
  );

  validatePercentage(
    "Add-on commission",
    addonCommission
  );

  validatePercentage(
    "PA commission",
    paCommission
  );

  validatePercentage(
    "Net premium commission",
    netPremiumCommission
  );

  validatePercentage(
    "Reward percentage",
    rewardPercent
  );

  validatePercentage(
    "TDS percentage",
    tdsPercent
  );

  const policyYear =
    optionalInteger(
      body.policyYear
    );

  if (
    policyYear !== null &&
    policyYear < 1
  ) {
    throw new Error(
      "Policy year must be 1 or greater."
    );
  }

  const firstYearTpOnly =
    optionalBoolean(
      body.firstYearTpOnly,
      false
    );

  const effectiveFrom =
    parseDate(
      body.effectiveFrom,
      true
    )!;

  const effectiveTo =
    parseDate(
      body.effectiveTo
    );

  if (
    effectiveTo &&
    effectiveTo <
      effectiveFrom
  ) {
    throw new Error(
      "Effective To cannot be before Effective From."
    );
  }

  const priority =
    optionalInteger(
      body.priority
    ) ?? 100;

  if (priority < 0) {
    throw new Error(
      "Priority cannot be negative."
    );
  }

  /*
   * Safety:
   *
   * A rate should only participate in live
   * calculator lookup after it is VERIFIED.
   */
  let isActive =
    optionalBoolean(
      body.isActive,
      false
    );

  if (status !== "VERIFIED") {
    isActive = false;
  }

  return {
    insurerKey,
    insurerName,

    channel,

    vehicleType,
    policyType,

    fuel,
    state,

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
    firstYearTpOnly,

    tdsPercent,

    effectiveFrom,
    effectiveTo,

    sourceRef:
      optionalText(
        body.sourceRef
      ),

    version:
      optionalText(
        body.version
      ),

    notes:
      optionalText(
        body.notes
      ),

    status,
    isActive,
    priority,
  };
}

/* -------------------------------------------------------------------------- */
/* GET                                                                        */
/* -------------------------------------------------------------------------- */

export async function GET(
  request: NextRequest
) {
  try {
    const params =
      request.nextUrl.searchParams;

    const insurerKey =
      upper(
        params.get(
          "insurerKey"
        )
      );

    const channel =
      upper(
        params.get(
          "channel"
        )
      );

    const vehicleType =
      upper(
        params.get(
          "vehicleType"
        )
      );

    const policyType =
      upper(
        params.get(
          "policyType"
        )
      );

    const state =
      upper(
        params.get(
          "state"
        )
      );

    const fuel =
      upper(
        params.get(
          "fuel"
        )
      );

    const status =
      upper(
        params.get(
          "status"
        )
      );

    const activeParam =
      params.get(
        "isActive"
      );

    const where: any = {};

    if (insurerKey) {
      where.insurerKey =
        insurerKey;
    }

    if (channel) {
      where.channel =
        channel;
    }

    if (vehicleType) {
      where.vehicleType =
        vehicleType;
    }

    if (policyType) {
      where.policyType =
        policyType;
    }

    if (state) {
      where.state =
        state;
    }

    if (fuel) {
      where.fuel =
        fuel;
    }

    if (status) {
      where.status =
        status;
    }

    if (
      activeParam === "true"
    ) {
      where.isActive = true;
    }

    if (
      activeParam === "false"
    ) {
      where.isActive = false;
    }

    const rules =
      await prisma
        .motorCommissionRule
        .findMany({
          where,

          orderBy: [
            {
              isActive:
                "desc",
            },
            {
              priority:
                "desc",
            },
            {
              effectiveFrom:
                "desc",
            },
            {
              updatedAt:
                "desc",
            },
          ],
        });

    return NextResponse.json({
      success: true,
      count: rules.length,
      rules:
        rules.map(
          serialize
        ),
    });
  } catch (error) {
    console.error(
      "MOTOR COMMISSION GET ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to load Motor Commission Master.",
      },
      {
        status: 500,
      }
    );
  }
}

/* -------------------------------------------------------------------------- */
/* POST                                                                       */
/* -------------------------------------------------------------------------- */

export async function POST(
  request: NextRequest
) {
  try {
    const body =
      (await request.json()) as Record<
        string,
        unknown
      >;

    const data =
      buildData(body);

    const created =
      await prisma
        .motorCommissionRule
        .create({
          data,
        });

    return NextResponse.json(
      {
        success: true,

        message:
          data.status ===
          "VERIFIED"
            ? "Verified commission rule created."
            : "Commission rule saved for review.",

        rule:
          serialize(
            created
          ),
      },
      {
        status: 201,
      }
    );
  } catch (error) {
    console.error(
      "MOTOR COMMISSION CREATE ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        message:
          error instanceof Error
            ? error.message
            : "Unable to create commission rule.",
      },
      {
        status: 400,
      }
    );
  }
}

/* -------------------------------------------------------------------------- */
/* PATCH                                                                      */
/* -------------------------------------------------------------------------- */

export async function PATCH(
  request: NextRequest
) {
  try {
    const body =
      (await request.json()) as Record<
        string,
        unknown
      >;

    const id =
      text(body.id);

    if (!id) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Commission rule ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    const existing =
      await prisma
        .motorCommissionRule
        .findUnique({
          where: {
            id,
          },
        });

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Commission rule not found.",
        },
        {
          status: 404,
        }
      );
    }

    const data =
      buildData(body);

    const updated =
      await prisma
        .motorCommissionRule
        .update({
          where: {
            id,
          },

          data,
        });

    return NextResponse.json({
      success: true,

      message:
        data.status ===
        "VERIFIED"
          ? "Verified commission rule updated."
          : "Commission rule updated.",

      rule:
        serialize(
          updated
        ),
    });
  } catch (error) {
    console.error(
      "MOTOR COMMISSION UPDATE ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        message:
          error instanceof Error
            ? error.message
            : "Unable to update commission rule.",
      },
      {
        status: 400,
      }
    );
  }
}

/* -------------------------------------------------------------------------- */
/* DELETE                                                                     */
/* -------------------------------------------------------------------------- */

export async function DELETE(
  request: NextRequest
) {
  try {
    const id =
      text(
        request.nextUrl
          .searchParams
          .get("id")
      );

    if (!id) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Commission rule ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    const existing =
      await prisma
        .motorCommissionRule
        .findUnique({
          where: {
            id,
          },
        });

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Commission rule not found.",
        },
        {
          status: 404,
        }
      );
    }

    /*
     * Keep verified/history records instead
     * of physically deleting them.
     */
    if (
      existing.status ===
        "VERIFIED" ||
      existing.isActive
    ) {
      const updated =
        await prisma
          .motorCommissionRule
          .update({
            where: {
              id,
            },

            data: {
              status:
                "INACTIVE",
              isActive:
                false,
            },
          });

      return NextResponse.json({
        success: true,
        message:
          "Commission rule deactivated. Historical record preserved.",
        rule:
          serialize(
            updated
          ),
      });
    }

    await prisma
      .motorCommissionRule
      .delete({
        where: {
          id,
        },
      });

    return NextResponse.json({
      success: true,
      message:
        "Draft commission rule deleted.",
    });
  } catch (error) {
    console.error(
      "MOTOR COMMISSION DELETE ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to remove commission rule.",
      },
      {
        status: 500,
      }
    );
  }
}