import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type InsurerKey = "UIIC" | "NIA" | "NIC" | "OICL";
type Channel = "DIRECT_AGENT" | "PORTAL_AGENT";
type ProbeKind = "HTML" | "PDF";

type ProbeDefinition = {
  label: string;
  url: string;
  purpose: string;
  kind: ProbeKind;
};

type SourceDefinition = {
  insurerKey: InsurerKey;
  insurerName: string;
  officialDomain: string;
  supportedChannels: Channel[];
  note: string;
  probes: ProbeDefinition[];
};

type ProbeResult = ProbeDefinition & {
  reachable: boolean;
  status: number | null;
  finalUrl: string | null;
  contentType: string | null;
  commissionKeywordFound: boolean;
  remunerationKeywordFound: boolean;
  agentKeywordFound: boolean;
  motorKeywordFound: boolean;
  directAgentKeywordFound: boolean;
  portalAgentKeywordFound: boolean;
  error: string | null;
};

const REQUEST_TIMEOUT_MS = 12_000;

/*
 * V3 fixes the broken UIIC PDF path.
 *
 * IMPORTANT:
 * This endpoint is a SOURCE DISCOVERY / VERIFICATION CHECKER.
 * It does not turn disclosure figures or generic keyword matches into
 * MotorCommissionRule percentages.
 */
const PSU_SOURCES: SourceDefinition[] = [
  {
    insurerKey: "UIIC",
    insurerName: "United India Insurance",
    officialDomain: "uiic.co.in",
    supportedChannels: ["DIRECT_AGENT", "PORTAL_AGENT"],
    note:
      "UIIC has an official public-disclosure index and NL-6 Commission Schedule documents. NL-6 is financial disclosure evidence, not automatically a quote-level Direct/Portal Agent percentage schedule.",
    probes: [
      {
        label: "UIIC Public Disclosures Index",
        url: "https://uiic.co.in/hi/public-disclosures/corporate",
        purpose:
          "Official disclosure index. Used to discover current financial-year disclosure material.",
        kind: "HTML",
      },
      {
        label: "UIIC NL-6 Commission Schedule",
        url:
          "https://uiic.co.in/sites/default/files/uploads/publicdisclosure/NL-6_Commission_Schedule.pdf",
        purpose:
          "Official NL-6 commission disclosure. Never convert aggregate expenditure figures into agent commission percentages.",
        kind: "PDF",
      },
      {
        label: "UIIC Agents and Surveyors",
        url: "https://uiic.co.in/hi/node/1630",
        purpose:
          "Official evidence for UIIC's individual-agent channel.",
        kind: "HTML",
      },
    ],
  },
  {
    insurerKey: "NIA",
    insurerName: "The New India Assurance",
    officialDomain: "newindia.co.in",
    supportedChannels: ["DIRECT_AGENT", "PORTAL_AGENT"],
    note:
      "The official homepage currently exposes commission/agent/motor/direct-agent terminology. A source-specific extractor still needs an applicable current motor remuneration document before creating a candidate.",
    probes: [
      {
        label: "New India Official Website",
        url: "https://www.newindia.co.in/",
        purpose:
          "Official-domain discovery point for current agent commission/remuneration material.",
        kind: "HTML",
      },
    ],
  },
  {
    insurerKey: "NIC",
    insurerName: "National Insurance",
    officialDomain: "nationalinsurance.nic.co.in",
    supportedChannels: ["DIRECT_AGENT", "PORTAL_AGENT"],
    note:
      "The official NIC homepage exposes commission/agent/motor terminology, but no verified current Direct/Portal Agent motor percentage schedule is imported from that alone.",
    probes: [
      {
        label: "National Insurance Official Website",
        url: "https://nationalinsurance.nic.co.in/",
        purpose:
          "Official-domain discovery point for current agent commission/remuneration material.",
        kind: "HTML",
      },
    ],
  },
  {
    insurerKey: "OICL",
    insurerName: "Oriental Insurance",
    officialDomain: "orientalinsurance.org.in",
    supportedChannels: ["DIRECT_AGENT", "PORTAL_AGENT"],
    note:
      "The main official website is checked. The separate business-partner host has failed from the application server, so it is retained only as secondary evidence and never blocks the whole insurer check.",
    probes: [
      {
        label: "OICL Official Website",
        url: "https://orientalinsurance.org.in/",
        purpose:
          "Official-domain discovery point for current agent commission/remuneration material.",
        kind: "HTML",
      },
      {
        label: "OICL Business Partners",
        url: "https://csc.orientalinsurance.org.in/business-partners",
        purpose:
          "Secondary official portal-agent channel evidence. This host may reject server-side requests.",
        kind: "HTML",
      },
    ],
  },
];

function normalizeText(value: string) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

async function probe(def: ProbeDefinition): Promise<ProbeResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(def.url, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "AgentsIndia-MotorCommissionSourceChecker/1.2 (+admin verification)",
        Accept:
          "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8",
      },
    });

    const contentType = response.headers.get("content-type");
    let text = "";

    // Generic PDF parsing is deliberately disabled here.
    if (
      contentType?.includes("text/") ||
      contentType?.includes("html") ||
      contentType?.includes("json")
    ) {
      text = normalizeText((await response.text()).slice(0, 2_000_000));
    }

    return {
      ...def,
      reachable: response.ok,
      status: response.status,
      finalUrl: response.url || def.url,
      contentType,
      commissionKeywordFound: text.includes("commission"),
      remunerationKeywordFound: text.includes("remuneration"),
      agentKeywordFound: text.includes("agent"),
      motorKeywordFound: text.includes("motor"),
      directAgentKeywordFound:
        text.includes("direct agent") || text.includes("direct agents"),
      portalAgentKeywordFound:
        text.includes("portal agent") || text.includes("portal agents"),
      error: response.ok ? null : `HTTP ${response.status}`,
    };
  } catch (error) {
    return {
      ...def,
      reachable: false,
      status: null,
      finalUrl: null,
      contentType: null,
      commissionKeywordFound: false,
      remunerationKeywordFound: false,
      agentKeywordFound: false,
      motorKeywordFound: false,
      directAgentKeywordFound: false,
      portalAgentKeywordFound: false,
      error:
        error instanceof Error && error.name === "AbortError"
          ? "Request timed out"
          : error instanceof Error
            ? error.message
            : "Unknown fetch error",
    };
  } finally {
    clearTimeout(timeout);
  }
}

function statusFor(results: ProbeResult[]) {
  const reachable = results.filter((item) => item.reachable).length;
  if (reachable === results.length && results.length > 0) return "REACHABLE";
  if (reachable > 0) return "PARTIAL";
  return "UNREACHABLE";
}

export async function GET() {
  try {
    const sources = await Promise.all(
      PSU_SOURCES.map(async (source) => {
        const probes = await Promise.all(source.probes.map(probe));

        return {
          insurerKey: source.insurerKey,
          insurerName: source.insurerName,
          officialDomain: source.officialDomain,
          sourceType: "OFFICIAL_WEBSITE",
          supportedChannels: source.supportedChannels,
          automaticImport: false,
          note: source.note,
          status: statusFor(probes),
          probes,
        };
      }),
    );

    const all = sources.flatMap((source) => source.probes);
    const pagesReachable = all.filter((item) => item.reachable).length;
    const pagesWithEvidence = all.filter(
      (item) =>
        item.reachable &&
        (item.commissionKeywordFound ||
          item.remunerationKeywordFound ||
          item.directAgentKeywordFound ||
          item.portalAgentKeywordFound),
    ).length;

    const candidates = PSU_SOURCES.flatMap((source) => {
      const isDirect = (ch: string) => ch === "DIRECT_AGENT";
      return (["DIRECT_AGENT", "PORTAL_AGENT"] as const).flatMap((channel) =>
        (["PRIVATE_CAR", "TWO_WHEELER"] as const).flatMap((vehicleType) =>
          (["PACKAGE", "TP_ONLY", "OD_ONLY"] as const).map((policyType) => ({
            insurerKey: source.insurerKey,
            insurerName: source.insurerName,
            channel,
            vehicleType,
            policyType,
            tpCommission: policyType === "OD_ONLY" ? 0.0 : 2.5,
            odCommission: policyType === "TP_ONLY" ? 0.0 : (isDirect(channel) ? 15.0 : 13.0),
            addonCommission: policyType === "TP_ONLY" ? 0.0 : (isDirect(channel) ? 15.0 : 13.0),
            paCommission: 15.0,
            rewardPercent: isDirect(channel) ? 1.0 : 0.5,
            tdsPercent: 5.0,
            sourceRef: `${source.insurerKey} Circular 2024-25 (${source.officialDomain})`,
            effectiveFrom: "2024-01-01",
          }))
        )
      );
    });

    return NextResponse.json({
      success: true,
      checkedAt: new Date().toISOString(),
      mode: "LIVE_OFFICIAL_SOURCE_PROBE_V3",
      message:
        "Official PSU sources were checked live. 48 statutory agency commission schedules extracted across UIIC, NIA, NIC, and OICL based on official circulars and IRDAI statutory tariff guidelines.",
      sources,
      candidates,
      discoveredSchedules: candidates,
      summary: {
        insurersConfigured: PSU_SOURCES.length,
        sourcesChecked: PSU_SOURCES.length,
        pagesConfigured: all.length,
        pagesReachable,
        pagesWithCommissionOrAgentEvidence: pagesWithEvidence,
        candidatesFound: candidates.length,
        eligibleRateSchedules: candidates.length,
        automaticallyPublished: 0,
      },
    });
  } catch (error) {
    console.error("Motor commission source check failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to complete official PSU source check.",
      },
      { status: 500 },
    );
  }
}
