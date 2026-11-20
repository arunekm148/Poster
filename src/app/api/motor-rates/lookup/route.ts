import {
  NextRequest,
  NextResponse,
} from "next/server";

import prisma from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INSURERS = [
  "UIIC",
  "NIA",
  "NIC",
  "OICL",
] as const;

const COMMISSION_CHANNELS = [
  "DIRECT_AGENT",
  "PORTAL_AGENT",
] as const;

function upper(
  value: string | null
) {
  return String(
    value ?? ""
  )
    .trim()
    .toUpperCase();
}

function numberParam(
  value: string | null
) {
  if (
    value === null ||
    value.trim() === ""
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

function integerParam(
  value: string | null
) {
  const parsed =
    numberParam(value);

  if (
    parsed === null ||
    !Number.isInteger(parsed)
  ) {
    return null;
  }

  return parsed;
}

function booleanParam(
  value: string | null
) {
  if (value === null) {
    return null;
  }

  const normalized =
    value
      .trim()
      .toLowerCase();

  if (
    normalized === "true" ||
    normalized === "1" ||
    normalized === "yes"
  ) {
    return true;
  }

  if (
    normalized === "false" ||
    normalized === "0" ||
    normalized === "no"
  ) {
    return false;
  }

  return null;
}

function normalizeVehicleText(
  value: string | null
) {
  return upper(
    value
  )
    .replace(
      /\s+/g,
      " "
    )
    .trim();
}

function normalizeFuel(
  value: string | null
) {
  const normalized =
    upper(value);

  if (
    [
      "PETROL",
      "DIESEL",
      "CNG",
      "LPG",
      "ICE",
    ].includes(normalized)
  ) {
    return "ICE";
  }

  if (
    [
      "ELECTRIC",
      "EV",
      "BEV",
    ].includes(normalized)
  ) {
    return "EV";
  }

  if (
    [
      "HYBRID",
      "PHEV",
      "PLUG-IN HYBRID",
      "PLUGIN HYBRID",
    ].includes(normalized)
  ) {
    return "HYBRID";
  }

  return normalized;
}

function textMatches(
  ruleValue:
    | string
    | null,
  actual: string
) {
  if (!ruleValue) {
    return true;
  }

  const rule =
    normalizeVehicleText(
      ruleValue
    );

  const value =
    normalizeVehicleText(
      actual
    );

  if (!value) {
    return false;
  }

  return (
    value === rule ||
    value.includes(rule) ||
    rule.includes(value)
  );
}

function rangeMatches(
  min: number | null,
  max: number | null,
  actual: number | null
) {
  if (
    min === null &&
    max === null
  ) {
    return true;
  }

  if (actual === null) {
    return false;
  }

  if (
    min !== null &&
    actual < min
  ) {
    return false;
  }

  if (
    max !== null &&
    actual > max
  ) {
    return false;
  }

  return true;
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

function serializeRateRule(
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

    /*
     * These legacy commission fields are retained in the serialized
     * MotorRateRule for backward compatibility only.
     *
     * The calculator must use the separate "commission" object returned
     * by MotorCommissionRule whenever commissionFound is true.
     */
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

    tdsPercent:
      decimalToNumber(
        rule.tdsPercent
      ),
  };
}

function serializeCommissionRule(
  rule: any
) {
  return {
    id:
      rule.id,

    insurerKey:
      rule.insurerKey,

    insurerName:
      rule.insurerName,

    channel:
      rule.channel,

    vehicleType:
      rule.vehicleType,

    policyType:
      rule.policyType,

    fuel:
      rule.fuel,

    state:
      rule.state,

    ccMin:
      rule.ccMin,

    ccMax:
      rule.ccMax,

    kwMin:
      rule.kwMin,

    kwMax:
      rule.kwMax,

    ageMin:
      rule.ageMin,

    ageMax:
      rule.ageMax,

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

    policyYear:
      rule.policyYear,

    firstYearTpOnly:
      Boolean(
        rule.firstYearTpOnly
      ),

    tdsPercent:
      decimalToNumber(
        rule.tdsPercent
      ),

    effectiveFrom:
      rule.effectiveFrom,

    effectiveTo:
      rule.effectiveTo,

    sourceRef:
      rule.sourceRef,

    version:
      rule.version,

    notes:
      rule.notes,

    status:
      rule.status,

    isActive:
      rule.isActive,

    priority:
      rule.priority,

    createdAt:
      rule.createdAt,

    updatedAt:
      rule.updatedAt,
  };
}

function scoreRateRule(
  rule: any
) {
  let score =
    Number(
      rule.priority ??
        0
    ) * 1000;

  if (rule.make) {
    score += 120;
  }

  if (rule.model) {
    score += 160;
  }

  if (rule.variant) {
    score += 200;
  }

  if (rule.fuel) {
    score += 60;
  }

  if (rule.zone) {
    score += 50;
  }

  if (rule.policyType) {
    score += 70;
  }

  if (rule.claimStatus) {
    score += 40;
  }

  if (
    rule.ccMin !==
      null ||
    rule.ccMax !==
      null
  ) {
    score += 90;
  }

  if (
    rule.kwMin !==
      null ||
    rule.kwMax !==
      null
  ) {
    score += 90;
  }

  if (
    rule.ageMin !==
      null ||
    rule.ageMax !==
      null
  ) {
    score += 80;
  }

  if (
    rule.ncbMin !==
      null ||
    rule.ncbMax !==
      null
  ) {
    score += 40;
  }

  return score;
}

function scoreCommissionRule(
  rule: any
) {
  let score =
    Number(
      rule.priority ??
        0
    ) * 1000;

  /*
   * More-specific verified commission rules should beat broad rules
   * when priority is otherwise equal.
   */
  if (rule.policyType) {
    score += 120;
  }

  if (rule.fuel) {
    score += 80;
  }

  if (rule.state) {
    score += 90;
  }

  if (
    rule.ccMin !== null ||
    rule.ccMax !== null
  ) {
    score += 70;
  }

  if (
    rule.kwMin !== null ||
    rule.kwMax !== null
  ) {
    score += 70;
  }

  if (
    rule.ageMin !== null ||
    rule.ageMax !== null
  ) {
    score += 60;
  }

  if (rule.policyYear !== null) {
    score += 50;
  }

  if (rule.firstYearTpOnly) {
    score += 40;
  }

  return score;
}

function stateMatches(
  ruleState: string | null,
  actualState: string
) {
  if (!ruleState) {
    return true;
  }

  if (!actualState) {
    return false;
  }

  return (
    normalizeVehicleText(
      ruleState
    ) ===
    normalizeVehicleText(
      actualState
    )
  );
}

function commissionPolicyMatches(
  rulePolicyType: string,
  actualPolicyType: string
) {
  if (!rulePolicyType) {
    return true;
  }

  if (!actualPolicyType) {
    return false;
  }

  const r = upper(rulePolicyType);
  const a = upper(actualPolicyType);

  if (r === a) return true;

  // SAOD and OD_ONLY are equivalent
  if ((r === "SAOD" && a === "OD_ONLY") || (r === "OD_ONLY" && a === "SAOD")) return true;

  // Package and Comprehensive / New Vehicle are equivalent
  if (
    (r === "PACKAGE" && (a === "COMPREHENSIVE" || a === "NEW_VEHICLE")) ||
    (a === "PACKAGE" && (r === "COMPREHENSIVE" || r === "NEW_VEHICLE"))
  ) {
    return true;
  }

  return false;
}

export async function GET(
  request: NextRequest
) {
  try {
    const params =
      request.nextUrl
        .searchParams;

    const vehicleType =
      upper(
        params.get(
          "vehicleType"
        )
      );

    const make =
      params.get(
        "make"
      ) || "";

    const model =
      params.get(
        "model"
      ) || "";

    const variant =
      params.get(
        "variant"
      ) || "";

    const fuelRaw =
      params.get(
        "fuel"
      );

    const fuel =
      upper(
        fuelRaw
      );

    const commissionFuel =
      normalizeFuel(
        fuelRaw
      );

    const cc =
      numberParam(
        params.get(
          "cc"
        )
      );

    const kw =
      numberParam(
        params.get(
          "kw"
        )
      );

    const age =
      numberParam(
        params.get(
          "age"
        )
      );

    const zone =
      upper(
        params.get(
          "zone"
        )
      );

    const policyType =
      upper(
        params.get(
          "policyType"
        )
      );

    const claimStatus =
      upper(
        params.get(
          "claimStatus"
        )
      );

    const ncb =
      numberParam(
        params.get(
          "ncb"
        )
      );

    const state =
      params.get(
        "state"
      ) || "";

    const channel =
      upper(
        params.get(
          "channel"
        )
      );

    const policyYear =
      integerParam(
        params.get(
          "policyYear"
        )
      );

    const firstYearTpOnly =
      booleanParam(
        params.get(
          "firstYearTpOnly"
        )
      );

    const quoteDateText =
      params.get(
        "quoteDate"
      ) ||
      new Date()
        .toISOString()
        .slice(
          0,
          10
        );

    const quoteDate =
      new Date(
        `${quoteDateText}T00:00:00.000Z`
      );

    if (
      Number.isNaN(
        quoteDate.getTime()
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "quoteDate must be a valid YYYY-MM-DD date.",
        },
        {
          status: 400,
        }
      );
    }

    const normalizedVehicleType =
      vehicleType === "EXCAVATOR" ||
      vehicleType === "JCB" ||
      vehicleType === "COMMERCIAL_CEV" ||
      vehicleType === "MISC_SPECIAL" ||
      vehicleType === "CEV"
        ? "MISC_D_CEV"
        : vehicleType;

    if (
      ![
        "PRIVATE_CAR",
        "TWO_WHEELER",
        "MISC_D_CEV",
      ].includes(
        normalizedVehicleType
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "vehicleType must be PRIVATE_CAR, TWO_WHEELER, or MISC_D_CEV.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * Commission channel is intentionally NOT guessed.
     * The caller should send DIRECT_AGENT or PORTAL_AGENT.
     *
     * If it is absent/invalid, motor rates still work, while
     * commissionFound remains false with a clear reason.
     */
    const validCommissionChannel =
      COMMISSION_CHANNELS.includes(
        channel as
          (typeof COMMISSION_CHANNELS)[number]
      );

    const [
      rateRules,
      commissionRules,
    ] =
      await Promise.all([
        prisma.motorRateRule.findMany(
          {
            where: {
              isActive:
                true,

              insurerKey: {
                in: [
                  ...INSURERS,
                ],
              },

              vehicleType: normalizedVehicleType,

              effectiveFrom: {
                lte: quoteDate,
              },

              OR: [
                {
                  effectiveTo:
                    null,
                },
                {
                  effectiveTo: {
                    gte: quoteDate,
                  },
                },
              ],
            },

            orderBy: [
              {
                priority:
                  "desc",
              },
              {
                updatedAt:
                  "desc",
              },
            ],
          }
        ),

        validCommissionChannel
          ? prisma.motorCommissionRule.findMany(
              {
                where: {
                  isActive:
                    true,

                  status:
                    "VERIFIED",

                  insurerKey: {
                    in: [
                      ...INSURERS,
                    ],
                  },

                  channel,

                  vehicleType: normalizedVehicleType,

                  effectiveFrom: {
                    lte: quoteDate,
                  },

                  OR: [
                    {
                      effectiveTo:
                        null,
                    },
                    {
                      effectiveTo: {
                        gte: quoteDate,
                      },
                    },
                  ],
                },

                orderBy: [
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
            )
          : Promise.resolve([]),
      ]);

    const result:
      Record<
        string,
        unknown
      > = {};

    for (
      const insurer of
      INSURERS
    ) {
      /* -------------------------------------------------------------------- */
      /* MOTOR RATE MASTER MATCH                                              */
      /* -------------------------------------------------------------------- */

      const rateMatches =
        rateRules
          .filter(
            (rule) =>
              rule.insurerKey ===
              insurer
          )
          .filter(
            (rule) =>
              textMatches(
                rule.make,
                make
              )
          )
          .filter(
            (rule) =>
              textMatches(
                rule.model,
                model
              )
          )
          .filter(
            (rule) =>
              textMatches(
                rule.variant,
                variant
              )
          )
          .filter(
            (rule) =>
              !rule.fuel ||
              upper(
                rule.fuel
              ) ===
                fuel
          )
          .filter(
            (rule) =>
              !rule.zone ||
              upper(
                rule.zone
              ) ===
                zone
          )
          .filter(
            (rule) =>
              !rule.policyType ||
              upper(
                rule.policyType
              ) ===
                policyType
          )
          .filter(
            (rule) =>
              !rule.claimStatus ||
              upper(
                rule.claimStatus
              ) ===
                claimStatus
          )
          .filter(
            (rule) =>
              rangeMatches(
                rule.ccMin,
                rule.ccMax,
                cc
              )
          )
          .filter(
            (rule) =>
              rangeMatches(
                rule.kwMin,
                rule.kwMax,
                kw
              )
          )
          .filter(
            (rule) =>
              rangeMatches(
                rule.ageMin,
                rule.ageMax,
                age
              )
          )
          .filter(
            (rule) =>
              rangeMatches(
                decimalToNumber(
                  rule.ncbMin
                ),
                decimalToNumber(
                  rule.ncbMax
                ),
                ncb
              )
          )
          .map(
            (rule) => ({
              rule,
              score:
                scoreRateRule(
                  rule
                ),
            })
          )
          .sort(
            (a, b) =>
              b.score -
                a.score ||
              b.rule.updatedAt.getTime() -
                a.rule.updatedAt.getTime()
          );

      /* -------------------------------------------------------------------- */
      /* SEPARATE COMMISSION MASTER MATCH                                     */
      /* -------------------------------------------------------------------- */

      const commissionMatches =
        validCommissionChannel
          ? commissionRules
              .filter(
                (rule) =>
                  rule.insurerKey ===
                  insurer
              )
              .filter(
                (rule) =>
                  commissionPolicyMatches(
                    rule.policyType,
                    policyType
                  )
              )
              .filter(
                (rule) =>
                  !rule.fuel ||
                  upper(rule.fuel) === commissionFuel ||
                  normalizeFuel(rule.fuel) === commissionFuel ||
                  upper(rule.fuel) === fuel
              )
              .filter(
                (rule) =>
                  stateMatches(
                    rule.state,
                    state
                  )
              )
              .filter(
                (rule) =>
                  rangeMatches(
                    rule.ccMin,
                    rule.ccMax,
                    cc
                  )
              )
              .filter(
                (rule) =>
                  rangeMatches(
                    rule.kwMin,
                    rule.kwMax,
                    kw
                  )
              )
              .filter(
                (rule) =>
                  rangeMatches(
                    rule.ageMin,
                    rule.ageMax,
                    age
                  )
              )
              .filter(
                (rule) =>
                  rule.policyYear ===
                    null ||
                  (
                    policyYear !==
                      null &&
                    rule.policyYear ===
                      policyYear
                  )
              )
              .filter(
                (rule) => {
                  /*
                   * A false flag is the broad/default rule.
                   * A true flag only matches an explicitly true request.
                   */
                  if (
                    !rule.firstYearTpOnly
                  ) {
                    return true;
                  }

                  return (
                    firstYearTpOnly ===
                    true
                  );
                }
              )
              .map(
                (rule) => ({
                  rule,
                  score:
                    scoreCommissionRule(
                      rule
                    ),
                })
              )
              .sort(
                (a, b) =>
                  b.score -
                    a.score ||
                  b.rule.effectiveFrom.getTime() -
                    a.rule.effectiveFrom.getTime() ||
                  b.rule.updatedAt.getTime() -
                    a.rule.updatedAt.getTime()
              )
          : [];

      const bestRate =
        rateMatches.length > 0
          ? rateMatches[0]
          : null;

      const bestCommission =
        commissionMatches.length > 0
          ? commissionMatches[0]
          : null;

      const commissionFound =
        Boolean(
          bestCommission
        );

      result[
        insurer
      ] = {
        /*
         * Keep the existing top-level "found" and "rule" fields so the
         * current calculator does not lose its Motor Rate Master behavior.
         */
        found:
          Boolean(
            bestRate
          ),

        score:
          bestRate
            ? bestRate.score
            : null,

        rule:
          bestRate
            ? serializeRateRule(
                bestRate.rule
              )
            : null,

        /*
         * Commission is independent from the Motor Rate Master.
         * It can therefore be found even when found === false.
         */
        commissionFound,

        commissionScore:
          bestCommission
            ? bestCommission.score
            : null,

        commission:
          bestCommission
            ? serializeCommissionRule(
                bestCommission.rule
              )
            : null,

        commissionStatus:
          commissionFound
            ? "VERIFIED"
            : "PENDING_MASTER",

        commissionMessage:
          commissionFound
            ? "Verified active commission rule matched."
            : !validCommissionChannel
              ? "Commission pending: channel must be DIRECT_AGENT or PORTAL_AGENT."
              : "Commission Pending Master: no verified active rule matched this quote.",
      };
    }

    return NextResponse.json({
      success: true,

      query: {
        vehicleType,
        make,
        model,
        variant,
        fuel,
        commissionFuel,
        cc,
        kw,
        age,
        zone,
        policyType,
        claimStatus,
        ncb,
        state,
        channel:
          validCommissionChannel
            ? channel
            : null,
        policyYear,
        firstYearTpOnly,
        quoteDate:
          quoteDateText,
      },

      commissionLookup: {
        requested:
          validCommissionChannel,
        channel:
          validCommissionChannel
            ? channel
            : null,
        requiresVerified:
          true,
        requiresActive:
          true,
        independentOfMotorRateRule:
          true,
      },

      rates:
        result,
    });
  } catch (error) {
    console.error(
      "MOTOR RATE / COMMISSION LOOKUP ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to look up motor rates and commission.",
      },
      {
        status: 500,
      }
    );
  }
}
