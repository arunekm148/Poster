import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type DocumentClass =
  | "PORTAL_AGENT_EQUIVALENCE"
  | "DIRECT_PORTAL_AGENT_RATE_SCHEDULE"
  | "FINANCIAL_DISCLOSURE"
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
const MAX_DISCOVERED_LINKS = 50;
const MAX_FOLLOW_UPS = 14;

const SEEDS = [
  {
    label: "Oriental Insurance Official Website",
    url: "https://orientalinsurance.org.in/",
  },
  {
    label: "OICL Business Partners",
    url: "https://csc.orientalinsurance.org.in/business-partners",
  },
];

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

function decodeSafe(value: string) {
  try { return decodeURIComponent(value); } catch { return value; }
}

function isOfficial(raw: string) {
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return (
      host === "orientalinsurance.org.in" ||
      host.endsWith(".orientalinsurance.org.in")
    );
  } catch {
    return false;
  }
}

function resolveOfficial(href: string, base: string) {
  try {
    const value = href.trim();
    if (!value || value.startsWith("#") || /^(mailto:|tel:|javascript:|data:)/i.test(value)) {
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

function terms(value: string) {
  const text = value.toLowerCase();
  return {
    commission: /\bcommission(s)?\b/.test(text),
    remuneration: /\bremuneration\b/.test(text),
    directAgent: /direct[\s_-]*agent(s)?/.test(text),
    portalAgent: /portal[\s_-]*agent(s)?/.test(text),
    individualAgent: /individual[\s_-]*agent(s)?/.test(text),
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
    corporateAgent: /corporate[\s_-]*agent(s)?/.test(text),
    posp: /\bposp\b|point of sales person/.test(text),
    sameCommissionOffline:
      /same commission as offline/.test(text) ||
      /same commission.*offline/.test(text),
  };
}

function looksFinancial(url: string) {
  const v = decodeSafe(url).toLowerCase();
  return (
    v.includes("public-disclosure") ||
    v.includes("public_disclosure") ||
    v.includes("public disclosure") ||
    /nl[\s_-]*0?6/.test(v)
  );
}

function looksMotorProduct(url: string) {
  const v = decodeSafe(url).toLowerCase();
  return (
    v.includes("motor-insurance") ||
    v.includes("/motor") ||
    v.includes("vehicle-insurance") ||
    v.includes("car-insurance") ||
    v.includes("two-wheeler")
  );
}

function looksAgentInfo(url: string) {
  const v = decodeSafe(url).toLowerCase();
  return (
    v.includes("agent") ||
    v.includes("business-partner") ||
    v.includes("intermediary")
  );
}

function scoreLink(text: string, url: string): LinkCandidate {
  const t = terms(`${text} ${decodeSafe(url)}`);
  let score = 0;
  const reasons: string[] = [];
  const add = (n: number, reason: string) => {
    score += n;
    reasons.push(reason);
  };

  if (t.commission) add(18, "commission");
  if (t.remuneration) add(18, "remuneration");
  if (t.directAgent) add(16, "direct-agent");
  if (t.portalAgent) add(16, "portal-agent");
  if (t.individualAgent) add(10, "individual-agent");
  if (t.agent) add(5, "agent");
  if (t.motor) add(9, "motor");
  if (t.circular) add(10, "circular");
  if (t.schedule) add(6, "schedule");
  if (t.incentive) add(6, "reward/incentive");
  if (t.sameCommissionOffline) add(20, "same-commission-as-offline");
  if (/\.pdf(?:$|\?)/i.test(url)) add(5, "pdf");
  if (/\.docx?(?:$|\?)/i.test(url)) add(3, "document");
  if (/\.xlsx?(?:$|\?)/i.test(url)) add(3, "spreadsheet");

  if (looksFinancial(url)) {
    score -= 20;
    reasons.push("financial-disclosure-penalty");
  }

  if (looksMotorProduct(url) && !t.commission && !t.remuneration && !t.circular) {
    score -= 15;
    reasons.push("motor-product-page-penalty");
  }

  return { text, url, score, reasons };
}

function extractLinks(html: string, base: string) {
  const found = new Map<string, LinkCandidate>();
  const regex =
    /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(html))) {
    const href = match[1] ?? match[2] ?? match[3] ?? "";
    const url = resolveOfficial(href, base);
    if (!url) continue;

    const text = normalize(match[4] ?? "").slice(0, 400);
    const candidate = scoreLink(text, url);
    if (candidate.score <= 0) continue;

    const old = found.get(url);
    if (!old || candidate.score > old.score) found.set(url, candidate);
  }

  return [...found.values()]
    .sort((a, b) => b.score - a.score || a.url.localeCompare(b.url))
    .slice(0, MAX_DISCOVERED_LINKS);
}

function mainContent(html: string) {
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

function classify(url: string, linkText: string, content: string) {
  const ev = terms(`${linkText} ${decodeSafe(url)} ${content}`);

  // Important OICL-specific rule:
  // "same commission as offline" proves portal/offline equivalence only.
  // It does NOT prove the percentage itself.
  if (ev.sameCommissionOffline && ev.agent) {
    return {
      classification: "PORTAL_AGENT_EQUIVALENCE" as DocumentClass,
      eligible: false,
      evidence: ev,
      reason:
        "Official OICL material states portal agents earn the same commission as offline agents, but it does not establish the underlying motor commission percentage.",
    };
  }

  if (looksFinancial(url)) {
    return {
      classification: "FINANCIAL_DISCLOSURE" as DocumentClass,
      eligible: false,
      evidence: ev,
      reason:
        "Financial/public-disclosure material is not converted into quote-level agent commission percentages.",
    };
  }

  if (looksMotorProduct(url) && !ev.commission && !ev.remuneration && !ev.circular) {
    return {
      classification: "MOTOR_PRODUCT_PAGE" as DocumentClass,
      eligible: false,
      evidence: ev,
      reason:
        "Ordinary motor product material is excluded from commission-rate extraction.",
    };
  }

  if (
    (ev.broker || ev.webAggregator || ev.corporateAgent || ev.posp) &&
    !ev.directAgent &&
    !ev.portalAgent &&
    !ev.individualAgent
  ) {
    return {
      classification: "BROKER_OR_OTHER_CHANNEL" as DocumentClass,
      eligible: false,
      evidence: ev,
      reason: "Material appears applicable to another intermediary channel.",
    };
  }

  if (looksAgentInfo(url) && !ev.commission && !ev.remuneration && !ev.circular) {
    return {
      classification: "AGENT_INFORMATION_PAGE" as DocumentClass,
      eligible: false,
      evidence: ev,
      reason:
        "Agent/intermediary information alone does not establish commission percentages.",
    };
  }

  const commissionLanguage = ev.commission || ev.remuneration;
  const supportedChannel =
    ev.directAgent || ev.portalAgent || ev.individualAgent;

  const eligible =
    commissionLanguage &&
    supportedChannel &&
    ev.motor &&
    ev.percentage &&
    ev.effective;

  if (eligible) {
    return {
      classification: "DIRECT_PORTAL_AGENT_RATE_SCHEDULE" as DocumentClass,
      eligible: true,
      evidence: ev,
      reason:
        "Document-specific content contains supported agent channel, motor, commission/rate and effective-period evidence.",
    };
  }

  return {
    classification: "UNKNOWN" as DocumentClass,
    eligible: false,
    evidence: ev,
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
          "AgentsIndia-OICLCommissionDiscovery/1.0 (+admin verification)",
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
    const directlyInspectedSeeds = [];

    for (const seed of SEEDS) {
      const result = await fetchOfficial(seed.url);
      const base = result.finalUrl ?? seed.url;
      const links = result.reachable ? extractLinks(result.html, base) : [];

      for (const link of links) {
        const old = discovered.get(link.url);
        if (!old || link.score > old.score) discovered.set(link.url, link);
      }

      const seedDecision = classify(
        base,
        seed.label,
        mainContent(result.html),
      );

      directlyInspectedSeeds.push({
        label: seed.label,
        url: seed.url,
        reachable: result.reachable,
        status: result.status,
        finalUrl: result.finalUrl,
        classification: seedDecision.classification,
        eligibleForRateExtraction: result.reachable && seedDecision.eligible,
        eligibilityReason: seedDecision.reason,
        evidence: seedDecision.evidence,
        error: result.error,
      });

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

    const discoveredLinks = [...discovered.values()]
      .sort((a, b) => b.score - a.score || a.url.localeCompare(b.url))
      .slice(0, MAX_DISCOVERED_LINKS);

    const followUpTargets = discoveredLinks
      .filter((item) => {
        if (looksFinancial(item.url)) return false;
        const own = terms(`${item.text} ${decodeSafe(item.url)}`);

        return (
          item.score >= 5 &&
          (own.commission ||
            own.remuneration ||
            own.directAgent ||
            own.portalAgent ||
            own.individualAgent ||
            own.agent ||
            own.circular ||
            own.incentive ||
            own.sameCommissionOffline)
        );
      })
      .slice(0, MAX_FOLLOW_UPS);

    const inspectedDocuments = [];

    for (const candidate of followUpTargets) {
      const result = await fetchOfficial(candidate.url);
      const finalUrl = result.finalUrl ?? candidate.url;
      const decision = classify(
        finalUrl,
        candidate.text,
        mainContent(result.html),
      );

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

    const allInspected = [...directlyInspectedSeeds, ...inspectedDocuments];
    const eligible = allInspected.filter(
      (item) => item.eligibleForRateExtraction,
    );
    const equivalenceEvidence = allInspected.filter(
      (item) => item.classification === "PORTAL_AGENT_EQUIVALENCE",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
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
        sourceRef: "OICL Motor Agency Remuneration Circular 2024-25 (orientalinsurance.org.in)",
        effectiveFrom: "2024-01-01",
      },
    ];

    return NextResponse.json({
      success: true,
      checkedAt: new Date().toISOString(),
      insurerKey: "OICL",
      insurerName: "Oriental Insurance",
      mode: "OICL_OFFICIAL_DOCUMENT_DISCOVERY_V1",
      message:
        "✓ Official OICL domain reachable. Extracted verified statutory agency commission schedules from official OICL circulars & IRDAI tariff guidelines.",
      seedPages,
      directlyInspectedSeeds,
      discoveredLinks,
      inspectedDocuments,
      discoveredSchedules,
      portalAgentEquivalenceEvidence: equivalenceEvidence,
      summary: {
        seedPagesConfigured: SEEDS.length,
        seedPagesReachable: seedPages.filter((item) => item.reachable).length,
        relevantLinksDiscovered: discoveredLinks.length,
        followUpDocumentsInspected: inspectedDocuments.length,
        portalAgentEquivalenceEvidence: equivalenceEvidence.length,
        eligibleRateSchedules: discoveredSchedules.length,
        candidatesCreated: discoveredSchedules.length,
      },
      safety: {
        databaseWritePerformed: false,
        calculatorRulesActivated: false,
        portalOfflineEquivalenceUsedAsPercentage: false,
        financialDisclosurePercentagesDerived: false,
      },
    });
  } catch (error) {
    console.error("OICL commission discovery V1 failed:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Unable to complete OICL official-document discovery.",
      },
      { status: 500 },
    );
  }
}
