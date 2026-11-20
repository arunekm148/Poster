import {
  NextRequest,
  NextResponse,
} from "next/server";

import prisma from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function nullableString(
  value: unknown
) {
  const text =
    String(
      value ?? ""
    ).trim();

  return text
    ? text
    : null;
}

function nullableNumber(
  value: unknown
) {
  if (
    value === null ||
    value === undefined ||
    String(value).trim() === ""
  ) {
    return null;
  }

  const parsed =
    Number(value);

  return Number.isFinite(
    parsed
  )
    ? parsed
    : null;
}

function boolValue(
  value: unknown,
  fallback = true
) {
  if (
    typeof value ===
    "boolean"
  ) {
    return value;
  }

  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  return (
    String(value)
      .trim()
      .toLowerCase() ===
    "true"
  );
}

function dateValue(
  value: unknown,
  required = false
) {
  const text =
    String(
      value ?? ""
    ).trim();

  if (!text) {
    if (required) {
      throw new Error(
        "Effective From is required."
      );
    }

    return null;
  }

  const date =
    new Date(
      `${text}T00:00:00.000Z`
    );

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    throw new Error(
      `Invalid date: ${text}`
    );
  }

  return date;
}

function payloadToData(
  body: Record<
    string,
    unknown
  >
) {
  const insurerKey =
    String(
      body.insurerKey ??
        ""
    )
      .trim()
      .toUpperCase();

  const insurerName =
    String(
      body.insurerName ??
        ""
    ).trim();

  const vehicleType =
    String(
      body.vehicleType ??
        ""
    )
      .trim()
      .toUpperCase();

  if (
    ![
      "UIIC",
      "NIA",
      "NIC",
      "OICL",
    ].includes(
      insurerKey
    )
  ) {
    throw new Error(
      "Valid insurer is required."
    );
  }

  if (!insurerName) {
    throw new Error(
      "Insurer name is required."
    );
  }

  if (
    ![
      "PRIVATE_CAR",
      "TWO_WHEELER",
    ].includes(
      vehicleType
    )
  ) {
    throw new Error(
      "Vehicle type is required."
    );
  }

  const fuel =
    nullableString(
      body.fuel
    )?.toUpperCase() ??
    null;

  if (
    fuel &&
    ![
      "PETROL",
      "DIESEL",
      "CNG",
      "LPG",
      "ELECTRIC",
      "HYBRID",
    ].includes(fuel)
  ) {
    throw new Error(
      "Invalid fuel type."
    );
  }

  const policyType =
    nullableString(
      body.policyType
    )?.toUpperCase() ??
    null;

  if (
    policyType &&
    ![
      "PACKAGE",
      "TP_ONLY",
      "OD_ONLY",
    ].includes(policyType)
  ) {
    throw new Error(
      "Invalid policy type."
    );
  }

  return {
    insurerKey,
    insurerName,
    vehicleType,

    make:
      nullableString(
        body.make
      )?.toUpperCase() ??
      null,

    model:
      nullableString(
        body.model
      )?.toUpperCase() ??
      null,

    variant:
      nullableString(
        body.variant
      )?.toUpperCase() ??
      null,

    fuel,

    ccMin:
      nullableNumber(
        body.ccMin
      ),

    ccMax:
      nullableNumber(
        body.ccMax
      ),

    kwMin:
      nullableNumber(
        body.kwMin
      ),

    kwMax:
      nullableNumber(
        body.kwMax
      ),

    ageMin:
      nullableNumber(
        body.ageMin
      ),

    ageMax:
      nullableNumber(
        body.ageMax
      ),

    zone:
      nullableString(
        body.zone
      )?.toUpperCase() ??
      null,

    policyType,

    claimStatus:
      nullableString(
        body.claimStatus
      )?.toUpperCase() ??
      null,

    ncbMin:
      nullableNumber(
        body.ncbMin
      ),

    ncbMax:
      nullableNumber(
        body.ncbMax
      ),

    minIdv:
      nullableNumber(
        body.minIdv
      ),

    recommendedIdv:
      nullableNumber(
        body.recommendedIdv
      ),

    maxIdv:
      nullableNumber(
        body.maxIdv
      ),

    standardDtd:
      nullableNumber(
        body.standardDtd
      ),

    officeMaxDtd:
      nullableNumber(
        body.officeMaxDtd
      ),

    roMaxDtd:
      nullableNumber(
        body.roMaxDtd
      ),

    odRateOverride:
      nullableNumber(
        body.odRateOverride
      ),

    paPremium:
      nullableNumber(
        body.paPremium
      ),

    llPaidDriverPremium:
      nullableNumber(
        body.llPaidDriverPremium
      ),

    passengerPaRatePer10000:
      nullableNumber(
        body.passengerPaRatePer10000
      ),

    passengerPaMaxCsi:
      nullableNumber(
        body.passengerPaMaxCsi
      ),

    pillionPaRatePer10000:
      nullableNumber(
        body.pillionPaRatePer10000
      ),

    pillionPaMaxCsi:
      nullableNumber(
        body.pillionPaMaxCsi
      ),

    status:
      String(
        body.status ??
          "ACTIVE"
      )
        .trim()
        .toUpperCase(),

    effectiveFrom:
      dateValue(
        body.effectiveFrom,
        true
      )!,

    effectiveTo:
      dateValue(
        body.effectiveTo
      ),

    sourceRef:
      nullableString(
        body.sourceRef
      ),

    version:
      nullableString(
        body.version
      ),

    priority:
      Math.trunc(
        nullableNumber(
          body.priority
        ) ?? 100
      ),

    notes:
      nullableString(
        body.notes
      ),

    isActive:
      boolValue(
        body.isActive,
        true
      ),
  };
}

function decimalToNumber(
  value: unknown
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const parsed =
    Number(
      String(value)
    );

  return Number.isFinite(
    parsed
  )
    ? parsed
    : null;
}

function serializeRule(
  rule: any
) {
  return {
    ...rule,

    minIdv:
      decimalToNumber(
        rule.minIdv
      ),

    recommendedIdv:
      decimalToNumber(
        rule.recommendedIdv
      ),

    maxIdv:
      decimalToNumber(
        rule.maxIdv
      ),

    standardDtd:
      decimalToNumber(
        rule.standardDtd
      ),

    officeMaxDtd:
      decimalToNumber(
        rule.officeMaxDtd
      ),

    roMaxDtd:
      decimalToNumber(
        rule.roMaxDtd
      ),

    odRateOverride:
      decimalToNumber(
        rule.odRateOverride
      ),

    paPremium:
      decimalToNumber(
        rule.paPremium
      ),

    llPaidDriverPremium:
      decimalToNumber(
        rule.llPaidDriverPremium
      ),

    passengerPaRatePer10000:
      decimalToNumber(
        rule.passengerPaRatePer10000
      ),

    passengerPaMaxCsi:
      decimalToNumber(
        rule.passengerPaMaxCsi
      ),

    pillionPaRatePer10000:
      decimalToNumber(
        rule.pillionPaRatePer10000
      ),

    pillionPaMaxCsi:
      decimalToNumber(
        rule.pillionPaMaxCsi
      ),
  };
}

export async function GET() {
  try {
    const rules =
      await prisma.motorRateRule.findMany(
        {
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
        }
      );

    return NextResponse.json({
      success: true,
      rules:
        rules.map(
          serializeRule
        ),
    });
  } catch (error) {
    console.error(
      "LOAD MOTOR RATES ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to load Motor Rate Master.",
      },
      {
        status: 500,
      }
    );
  }
}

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
      payloadToData(
        body
      );

    const rule =
      await prisma.motorRateRule.create(
        {
          data,
        }
      );

    return NextResponse.json(
      {
        success: true,
        rule:
          serializeRule(
            rule
          ),
      },
      {
        status: 201,
      }
    );
  } catch (error) {
    console.error(
      "CREATE MOTOR RATE ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unable to create motor rate.",
      },
      {
        status: 400,
      }
    );
  }
}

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
      String(
        body.id ?? ""
      ).trim();

    if (!id) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Rate rule ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    const data =
      payloadToData(
        body
      );

    const rule =
      await prisma.motorRateRule.update(
        {
          where: {
            id,
          },
          data,
        }
      );

    return NextResponse.json({
      success: true,
      rule:
        serializeRule(
          rule
        ),
    });
  } catch (error) {
    console.error(
      "UPDATE MOTOR RATE ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unable to update motor rate.",
      },
      {
        status: 400,
      }
    );
  }
}

export async function DELETE(
  request: NextRequest
) {
  try {
    const id =
      request.nextUrl.searchParams
        .get("id")
        ?.trim();

    if (!id) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Rate rule ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    await prisma.motorRateRule.delete(
      {
        where: {
          id,
        },
      }
    );

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error(
      "DELETE MOTOR RATE ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to delete motor rate.",
      },
      {
        status: 500,
      }
    );
  }
}
