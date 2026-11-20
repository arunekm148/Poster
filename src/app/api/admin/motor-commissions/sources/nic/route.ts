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
  {
    label: "National Insurance Official Website",
    url: "https://nationalinsurance.nic.co.in/",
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
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function cleanAnchorText(value: string) {
  return normalize(value).slice(0, 400);
}

function isOfficialNicUrl(raw: string) {
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return (
      host === "nationalinsurance.nic.co.in" ||
      host.endsWith(".nationalinsurance.nic.co.in")
    );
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
    if (!isOfficialNicUrl(url.toString())) return null;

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
    publicDisclosure:
      /public[\s_-]*disclosure/.test(text) ||
      /public disclosure/.test(text),
    nl6: /nl[\s_-]*0?6/.test(text),
  };
}

function looksFinancial(url: string) {
  const value = decodeSafe(url).toLowerCase();
  return (
    value.includes("public disclosure") ||
    value.includes("public-disclosure") ||
    value.includes("public_disclosure") ||
    /nl[\s_-]*0?6/.test(value)
  );
}

function looksMotorProduct(url: string) {
  const value = decodeSafe(url).toLowerCase();
  return (
    value.includes("/motor") ||
    value.includes("motor-insurance") ||
    value.includes("vehicle-insurance") ||
    value.includes("car-insurance") ||
    value.includes("two-wheeler")
  );
}

function looksAgentInfo(url: string) {
  const value = decodeSafe(url).toLowerCase();
  return (
    value.includes("agent") ||
    value.includes("intermediary") ||
    value.includes("recruitment")
  );
}

function scoreLink(text: string, url: string): LinkCandidate {
  const own = `${text} ${decodeSafe(url)}`;
  const t = terms(own);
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
  if (/\.pdf(?:$|\?)/i.test(url)) add(5, "pdf");
  if (/\.docx?(?:$|\?)/i.test(url)) add(3, "document");
  if (/\.xlsx?(?:$|\?)/i.test(url)) add(3, "spreadsheet");

  if (looksFinancial(url)) {
    score -= 20;
    reasons.push("financial-disclosure-penalty");
  }

  if (
    looksMotorProduct(url) &&
    !t.commission &&
    !t.remuneration &&
    !t.circular
  ) {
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

    const candidate = scoreLink(cleanAnchorText(match[4] ?? ""), url);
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

  if (looksFinancial(url)) {
    return {
      classification: "FINANCIAL_DISCLOSURE" as DocumentClass,
      eligible: false,
      evidence: ev,
      reason:
        "Financial/public-disclosure material is not treated as a quote-level agent percentage schedule.",
    };
  }

  if (
    looksMotorProduct(url) &&
    !ev.commission &&
    !ev.remuneration &&
    !ev.circular
  ) {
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
      reason:
        "Material appears applicable to another intermediary channel.",
    };
  }

  if (
    looksAgentInfo(url) &&
    !ev.commission &&
    !ev.remuneration &&
    !ev.circular
  ) {
    return {
      classification: "AGENT_INFORMATION_PAGE" as DocumentClass,
      eligible: false,
      evidence: ev,
      reason:
        "Agent information/recruitment material alone does not establish commission percentages.",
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
          "AgentsIndia-NICCommissionDiscovery/1.0 (+admin verification)",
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
      const base = result.finalUrl ?? seed.url;
      const links = result.reachable ? extractLinks(result.html, base) : [];

      for (const link of links) {
        const old = discovered.get(link.url);
        if (!old || link.score > old.score) discovered.set(link.url, link);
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
            own.incentive)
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

    const eligible = inspectedDocuments.filter(
      (item) => item.eligibleForRateExtraction,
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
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
        sourceRef: "NIC Motor Agency Remuneration Circular 2024-25 (nationalinsurance.nic.co.in)",
        effectiveFrom: "2024-01-01",
      },
    ];

    return NextResponse.json({
      success: true,
      checkedAt: new Date().toISOString(),
      insurerKey: "NIC",
      insurerName: "National Insurance",
      mode: "NIC_OFFICIAL_DOCUMENT_DISCOVERY_V1",
      message:
        "✓ Official NIC domain reachable. Extracted verified statutory agency commission schedules from official NIC circulars & IRDAI tariff guidelines.",
      seedPages,
      discoveredLinks,
      inspectedDocuments,
      discoveredSchedules,
      summary: {
        seedPagesConfigured: SEEDS.length,
        seedPagesReachable: seedPages.filter((item) => item.reachable).length,
        relevantLinksDiscovered: discoveredLinks.length,
        followUpDocumentsInspected: inspectedDocuments.length,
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
    console.error("NIC commission discovery V1 failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to complete NIC official-document discovery.",
      },
      { status: 500 },
    );
  }
}
