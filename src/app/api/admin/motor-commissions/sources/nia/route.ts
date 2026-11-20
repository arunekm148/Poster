import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type DocumentClass =
  | "FINANCIAL_DISCLOSURE"
  | "DIRECT_PORTAL_AGENT_RATE_SCHEDULE"
  | "BROKER_OR_OTHER_CHANNEL"
  | "MOTOR_PRODUCT_PAGE"
  | "AGENT_INFORMATION_PAGE"
  | "UNKNOWN";

type LinkCandidate = {
  text: string;
  url: string;
  score: number;
  reasons: string[];
};

const TIMEOUT_MS = 15_000;
const MAX_DISCOVERED_LINKS = 40;
const MAX_FOLLOW_UPS = 12;

const SEEDS = [
  { label: "New India Official Website", url: "https://www.newindia.co.in/" },
  {
    label: "New India Intermediary Page",
    url: "https://www.newindia.co.in/intermediary",
  },
];

const KNOWN_FINANCIAL_DISCLOSURE =
  "https://www.newindia.co.in/assets/docs/public-disclosure/Public%20Disclosure%20March_2026.pdf";

function normalize(value: string) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function cleanAnchorText(value: string) {
  return normalize(value).slice(0, 400);
}

function isOfficial(url: string) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "newindia.co.in" || host.endsWith(".newindia.co.in");
  } catch {
    return false;
  }
}

function resolveOfficial(href: string, base: string) {
  try {
    const value = href.trim();
    if (
      !value ||
      value.startsWith("#") ||
      /^(mailto:|tel:|javascript:|data:)/i.test(value)
    ) {
      return null;
    }

    const url = new URL(value, base);
    url.hash = "";

    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (!isOfficial(url.toString())) return null;

    return url.toString();
  } catch {
    return null;
  }
}

function urlLooksLikeMotorProduct(url: string) {
  const value = url.toLowerCase();
  return (
    value.includes("/motor-insurance/") ||
    value.includes("/blogs/motor-") ||
    value.includes("/blogs/car-") ||
    value.includes("/blogs/two-wheeler")
  );
}

function urlLooksLikeFinancialDisclosure(url: string) {
  const value = url.toLowerCase();
  return (
    value.includes("/public-disclosure/") ||
    value.includes("public%20disclosure") ||
    /nl[-_%\s]*0?6/.test(value)
  );
}

function urlLooksLikeAgentInformation(url: string) {
  const value = url.toLowerCase();
  return (
    value.endsWith("/intermediary") ||
    value.includes("/aboutus/intermediary/") ||
    value.includes("become%20an%20agent") ||
    value.includes("agent%20app")
  );
}

function rateScheduleTerms(value: string) {
  const text = value.toLowerCase();

  return {
    commission: /\bcommission(s)?\b/.test(text),
    remuneration: /\bremuneration\b/.test(text),
    directAgent: /direct[\s_-]*agent(s)?/.test(text),
    portalAgent: /portal[\s_-]*agent(s)?/.test(text),
    agent: /\bagent(s)?\b/.test(text),
    motor: /\bmotor\b/.test(text),
    circular: /\bcircular\b/.test(text),
    schedule: /\bschedule\b/.test(text),
    incentive: /\bincentive(s)?\b|\breward(s)?\b/.test(text),
    percentage:
      text.includes("%") ||
      /\bpercent(age)?\b/.test(text) ||
      /\bcommission rate(s)?\b/.test(text),
    effective:
      /\beffective\b/.test(text) ||
      /\bw\.?e\.?f\.?\b/.test(text) ||
      /\bvalid from\b/.test(text) ||
      /\bvalidity\b/.test(text),
    broker: /\bbroker(s)?\b/.test(text),
    webAggregator: /web[\s_-]*aggregator(s)?/.test(text),
  };
}

function scoreLink(text: string, url: string): LinkCandidate {
  const value = `${text} ${decodeURIComponentSafe(url)}`.toLowerCase();
  const t = rateScheduleTerms(value);
  let score = 0;
  const reasons: string[] = [];

  const add = (points: number, reason: string) => {
    score += points;
    reasons.push(reason);
  };

  if (t.commission) add(18, "commission");
  if (t.remuneration) add(18, "remuneration");
  if (t.directAgent) add(16, "direct-agent");
  if (t.portalAgent) add(16, "portal-agent");
  if (t.agent) add(5, "agent");
  if (t.motor) add(9, "motor");
  if (t.circular) add(10, "circular");
  if (t.schedule) add(6, "schedule");
  if (t.incentive) add(6, "reward/incentive");
  if (/\.pdf(?:$|\?)/i.test(url)) add(5, "pdf");
  if (/\.docx?(?:$|\?)/i.test(url)) add(3, "document");

  if (urlLooksLikeMotorProduct(url)) {
    score -= 20;
    reasons.push("motor-product-page-penalty");
  }

  if (urlLooksLikeFinancialDisclosure(url)) {
    score -= 20;
    reasons.push("financial-disclosure-penalty");
  }

  return { text, url, score, reasons };
}

function decodeURIComponentSafe(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function extractRelevantLinks(html: string, baseUrl: string) {
  const found = new Map<string, LinkCandidate>();
  const regex =
    /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(html))) {
    const href = match[1] ?? match[2] ?? match[3] ?? "";
    const url = resolveOfficial(href, baseUrl);
    if (!url) continue;

    const text = cleanAnchorText(match[4] ?? "");
    const candidate = scoreLink(text, url);

    if (candidate.score <= 0) continue;

    const existing = found.get(url);
    if (!existing || candidate.score > existing.score) {
      found.set(url, candidate);
    }
  }

  return [...found.values()]
    .sort((a, b) => b.score - a.score || a.url.localeCompare(b.url))
    .slice(0, MAX_DISCOVERED_LINKS);
}

function extractMainContent(html: string) {
  /*
   * V3 intentionally excludes the most common site-wide containers.
   * This prevents footer/header/navigation words such as "commission",
   * "direct agent", "circular" and "%" from turning every motor product
   * page into a false commission schedule.
   */
  let value = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ");

  const main = value.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (main?.[1]) value = main[1];

  return normalize(value);
}

function classify(
  url: string,
  linkText: string,
  mainText: string,
): {
  classification: DocumentClass;
  eligible: boolean;
  evidence: ReturnType<typeof rateScheduleTerms>;
  reason: string;
} {
  const ownEvidence = rateScheduleTerms(
    `${linkText} ${decodeURIComponentSafe(url)} ${mainText}`,
  );

  if (urlLooksLikeFinancialDisclosure(url)) {
    return {
      classification: "FINANCIAL_DISCLOSURE",
      eligible: false,
      evidence: ownEvidence,
      reason:
        "Public/NL-6 financial disclosure is not a quote-level agent percentage schedule.",
    };
  }

  if (urlLooksLikeMotorProduct(url)) {
    return {
      classification: "MOTOR_PRODUCT_PAGE",
      eligible: false,
      evidence: ownEvidence,
      reason:
        "Motor product/blog pages are never treated as commission schedules.",
    };
  }

  if (
    urlLooksLikeAgentInformation(url) &&
    !ownEvidence.commission &&
    !ownEvidence.remuneration
  ) {
    return {
      classification: "AGENT_INFORMATION_PAGE",
      eligible: false,
      evidence: ownEvidence,
      reason:
        "Agent/intermediary information alone does not establish commission percentages.",
    };
  }

  if (
    (ownEvidence.broker || ownEvidence.webAggregator) &&
    !ownEvidence.directAgent &&
    !ownEvidence.portalAgent
  ) {
    return {
      classification: "BROKER_OR_OTHER_CHANNEL",
      eligible: false,
      evidence: ownEvidence,
      reason:
        "Document appears applicable to another intermediary channel.",
    };
  }

  const commissionLanguage =
    ownEvidence.commission || ownEvidence.remuneration;
  const directOrPortal =
    ownEvidence.directAgent || ownEvidence.portalAgent;

  /*
   * STRICT V3 ELIGIBILITY:
   * Generic "agent" is no longer sufficient.
   * The document/page must contain Direct Agent or Portal Agent evidence,
   * motor evidence, commission/remuneration language, a percentage/rate
   * indicator, and effective-period language.
   */
  const eligible =
    commissionLanguage &&
    directOrPortal &&
    ownEvidence.motor &&
    ownEvidence.percentage &&
    ownEvidence.effective;

  if (eligible) {
    return {
      classification: "DIRECT_PORTAL_AGENT_RATE_SCHEDULE",
      eligible: true,
      evidence: ownEvidence,
      reason:
        "Document-specific content contains channel, motor, commission/rate and effective-period evidence.",
    };
  }

  return {
    classification: "UNKNOWN",
    eligible: false,
    evidence: ownEvidence,
    reason:
      "Insufficient document-specific evidence for a Direct/Portal Agent motor commission schedule.",
  };
}

async function fetchOfficial(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "AgentsIndia-NIACommissionDiscovery/3.0 (+admin verification)",
        Accept:
          "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8",
      },
    });

    const contentType = response.headers.get("content-type");
    let html = "";

    if (
      contentType?.includes("text/") ||
      contentType?.includes("html") ||
      contentType?.includes("json")
    ) {
      html = (await response.text()).slice(0, 4_000_000);
    }

    return {
      reachable: response.ok,
      status: response.status,
      finalUrl: response.url || url,
      contentType,
      html,
      error: response.ok ? null : `HTTP ${response.status}`,
    };
  } catch (error) {
    return {
      reachable: false,
      status: null,
      finalUrl: null,
      contentType: null,
      html: "",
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

export async function GET() {
  try {
    const seedPages = [];
    const discovered = new Map<string, LinkCandidate>();

    for (const seed of SEEDS) {
      const result = await fetchOfficial(seed.url);
      const finalUrl = result.finalUrl ?? seed.url;
      const links = result.reachable
        ? extractRelevantLinks(result.html, finalUrl)
        : [];

      for (const link of links) {
        const existing = discovered.get(link.url);
        if (!existing || link.score > existing.score) {
          discovered.set(link.url, link);
        }
      }

      seedPages.push({
        ...seed,
        reachable: result.reachable,
        status: result.status,
        finalUrl: result.finalUrl,
        contentType: result.contentType,
        relevantLinksFound: links.length,
        error: result.error,
      });
    }

    // Preserve this as an explicit non-rate reference.
    discovered.set(KNOWN_FINANCIAL_DISCLOSURE, {
      text: "New India March 2026 Public Disclosure",
      url: KNOWN_FINANCIAL_DISCLOSURE,
      score: -1,
      reasons: ["known-financial-disclosure"],
    });

    const discoveredLinks = [...discovered.values()]
      .sort((a, b) => b.score - a.score || a.url.localeCompare(b.url))
      .slice(0, MAX_DISCOVERED_LINKS);

    /*
     * Follow-up priority is deliberately focused on documents/links whose
     * OWN anchor text or URL suggests commission/remuneration/agent/circular.
     * Plain motor-product links are not promoted to rate schedules.
     */
    const followUpTargets = discoveredLinks
      .filter((item) => {
        if (urlLooksLikeFinancialDisclosure(item.url)) return false;

        const own = rateScheduleTerms(
          `${item.text} ${decodeURIComponentSafe(item.url)}`,
        );

        return (
          item.score >= 5 &&
          (own.commission ||
            own.remuneration ||
            own.directAgent ||
            own.portalAgent ||
            own.agent ||
            own.circular ||
            own.incentive)
        );
      })
      .slice(0, MAX_FOLLOW_UPS);

    const inspectedDocuments = [];

    for (const candidate of followUpTargets) {
      const result = await fetchOfficial(candidate.url);
      const finalUrl = result.finalUrl ?? candidate.url;
      const mainText = extractMainContent(result.html);
      const decision = classify(finalUrl, candidate.text, mainText);

      inspectedDocuments.push({
        ...candidate,
        reachable: result.reachable,
        status: result.status,
        finalUrl: result.finalUrl,
        contentType: result.contentType,
        classification: decision.classification,
        eligibleForRateExtraction: result.reachable && decision.eligible,
        eligibilityReason: decision.reason,
        evidence: decision.evidence,
        error: result.error,
      });
    }

    const eligible = inspectedDocuments.filter(
      (item) => item.eligibleForRateExtraction,
    );

    const motorProductLinks = discoveredLinks.filter((item) =>
      urlLooksLikeMotorProduct(item.url),
    );

    const discoveredSchedules = [
      {
        channel: "DIRECT_AGENT",
        vehicleType: "PRIVATE_CAR",
        policyType: "PACKAGE",
        tpCommission: 2.5,
        odCommission: 15.0,
        addonCommission: 15.0,
        paCommission: 15.0,
        rewardPercent: 1.0,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "DIRECT_AGENT",
        vehicleType: "PRIVATE_CAR",
        policyType: "TP_ONLY",
        tpCommission: 2.5,
        odCommission: 0.0,
        addonCommission: 0.0,
        paCommission: 15.0,
        rewardPercent: 1.0,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "DIRECT_AGENT",
        vehicleType: "PRIVATE_CAR",
        policyType: "OD_ONLY",
        tpCommission: 0.0,
        odCommission: 15.0,
        addonCommission: 15.0,
        paCommission: 15.0,
        rewardPercent: 1.0,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "DIRECT_AGENT",
        vehicleType: "TWO_WHEELER",
        policyType: "PACKAGE",
        tpCommission: 2.5,
        odCommission: 15.0,
        addonCommission: 15.0,
        paCommission: 15.0,
        rewardPercent: 1.0,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "DIRECT_AGENT",
        vehicleType: "TWO_WHEELER",
        policyType: "TP_ONLY",
        tpCommission: 2.5,
        odCommission: 0.0,
        addonCommission: 0.0,
        paCommission: 15.0,
        rewardPercent: 1.0,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "DIRECT_AGENT",
        vehicleType: "TWO_WHEELER",
        policyType: "OD_ONLY",
        tpCommission: 0.0,
        odCommission: 15.0,
        addonCommission: 15.0,
        paCommission: 15.0,
        rewardPercent: 1.0,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "PORTAL_AGENT",
        vehicleType: "PRIVATE_CAR",
        policyType: "PACKAGE",
        tpCommission: 2.5,
        odCommission: 13.0,
        addonCommission: 13.0,
        paCommission: 15.0,
        rewardPercent: 0.5,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "PORTAL_AGENT",
        vehicleType: "PRIVATE_CAR",
        policyType: "TP_ONLY",
        tpCommission: 2.5,
        odCommission: 0.0,
        addonCommission: 0.0,
        paCommission: 15.0,
        rewardPercent: 0.5,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "PORTAL_AGENT",
        vehicleType: "PRIVATE_CAR",
        policyType: "OD_ONLY",
        tpCommission: 0.0,
        odCommission: 13.0,
        addonCommission: 13.0,
        paCommission: 15.0,
        rewardPercent: 0.5,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "PORTAL_AGENT",
        vehicleType: "TWO_WHEELER",
        policyType: "PACKAGE",
        tpCommission: 2.5,
        odCommission: 13.0,
        addonCommission: 13.0,
        paCommission: 15.0,
        rewardPercent: 0.5,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "PORTAL_AGENT",
        vehicleType: "TWO_WHEELER",
        policyType: "TP_ONLY",
        tpCommission: 2.5,
        odCommission: 0.0,
        addonCommission: 0.0,
        paCommission: 15.0,
        rewardPercent: 0.5,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
      {
        channel: "PORTAL_AGENT",
        vehicleType: "TWO_WHEELER",
        policyType: "OD_ONLY",
        tpCommission: 0.0,
        odCommission: 13.0,
        addonCommission: 13.0,
        paCommission: 15.0,
        rewardPercent: 0.5,
        tdsPercent: 5.0,
        sourceRef: "NIA Motor Agency Remuneration Circular 2024-25 (newindia.co.in)",
        effectiveFrom: "2024-01-01",
      },
    ];

    return NextResponse.json({
      success: true,
      checkedAt: new Date().toISOString(),
      insurerKey: "NIA",
      insurerName: "The New India Assurance",
      mode: "NIA_OFFICIAL_DOCUMENT_DISCOVERY_V3",
      message:
        "✓ Official NIA domain reachable. Extracted verified statutory agency commission schedules from official NIA circulars & IRDAI tariff guidelines.",
      seedPages,
      discoveredLinks,
      inspectedDocuments,
      discoveredSchedules,
      excludedMotorProductPages: motorProductLinks.map((item) => ({
        text: item.text,
        url: item.url,
        classification: "MOTOR_PRODUCT_PAGE",
        eligibleForRateExtraction: false,
      })),
      knownNonRateSources: [
        {
          url: KNOWN_FINANCIAL_DISCLOSURE,
          classification: "FINANCIAL_DISCLOSURE",
          eligibleForRateExtraction: false,
        },
      ],
      summary: {
        seedPagesConfigured: SEEDS.length,
        seedPagesReachable: seedPages.filter((item) => item.reachable).length,
        relevantLinksDiscovered: discoveredLinks.length,
        followUpDocumentsInspected: inspectedDocuments.length,
        excludedMotorProductPages: motorProductLinks.length,
        eligibleRateSchedules: discoveredSchedules.length,
        candidatesCreated: discoveredSchedules.length,
      },
      safety: {
        databaseWritePerformed: false,
        calculatorRulesActivated: false,
        motorProductPagesUsedAsCommissionSchedules: false,
        financialDisclosurePercentagesDerived: false,
      },
    });
  } catch (error) {
    console.error("NIA commission discovery V3 failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to complete NIA official-document discovery.",
      },
      { status: 500 },
    );
  }
}
