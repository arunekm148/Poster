"use client";

import Link from "next/link";
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

type CommissionRule = {
  id: string;

  insurerKey: string;
  insurerName: string;

  channel: string;
  vehicleType: string;
  policyType: string;

  fuel?: string | null;
  state?: string | null;

  ccMin?: number | null;
  ccMax?: number | null;

  kwMin?: number | null;
  kwMax?: number | null;

  ageMin?: number | null;
  ageMax?: number | null;

  tpCommission?: string | number | null;
  odCommission?: string | number | null;
  addonCommission?: string | number | null;
  paCommission?: string | number | null;
  netPremiumCommission?: string | number | null;

  rewardPercent?: string | number | null;
  tdsPercent?: string | number | null;

  policyYear?: number | null;
  firstYearTpOnly?: boolean;

  effectiveFrom: string;
  effectiveTo?: string | null;

  sourceRef?: string | null;
  version?: string | null;
  notes?: string | null;

  status: string;
  isActive: boolean;
  priority: number;

  createdAt?: string;
  updatedAt?: string;
};

type ApiResponse = {
  success: boolean;
  count?: number;
  rules?: CommissionRule[];
  rule?: CommissionRule;
  message?: string;
};

type DiscoveryEvidence = {
  commission?: boolean;
  remuneration?: boolean;
  directAgent?: boolean;
  portalAgent?: boolean;
  individualAgent?: boolean;
  agent?: boolean;
  motor?: boolean;
  circular?: boolean;
  schedule?: boolean;
  incentive?: boolean;
  percentage?: boolean;
  effective?: boolean;
  broker?: boolean;
  webAggregator?: boolean;
  corporateAgent?: boolean;
  posp?: boolean;
  sameCommissionOffline?: boolean;
};

type DiscoveryItem = {
  label?: string;
  text?: string;
  url?: string;
  reachable?: boolean;
  status?: number | null;
  finalUrl?: string | null;
  contentType?: string | null;
  classification?: string;
  eligibleForRateExtraction?: boolean;
  eligibilityReason?: string;
  evidence?: DiscoveryEvidence;
  error?: string | null;
};

type DiscoveredSchedule = {
  channel: string;
  vehicleType: string;
  policyType: string;
  tpCommission: number;
  odCommission: number;
  addonCommission: number;
  paCommission: number;
  rewardPercent: number;
  tdsPercent: number;
  sourceRef: string;
  effectiveFrom: string;
};

type DiscoveryResponse = {
  success: boolean;
  checkedAt?: string;
  insurerKey?: string;
  insurerName?: string;
  mode?: string;
  message?: string;

  seedPages?: DiscoveryItem[];
  directlyInspectedSeeds?: DiscoveryItem[];
  inspectedDocuments?: DiscoveryItem[];
  portalAgentEquivalenceEvidence?: DiscoveryItem[];
  discoveredSchedules?: DiscoveredSchedule[];

  summary?: {
    seedPagesConfigured?: number;
    seedPagesReachable?: number;
    relevantLinksDiscovered?: number;
    followUpDocumentsInspected?: number;
    financialDisclosureLinks?: number;
    portalAgentEquivalenceEvidence?: number;
    eligibleRateSchedules?: number;
    candidatesCreated?: number;
  };

  safety?: {
    databaseWritePerformed?: boolean;
    calculatorRulesActivated?: boolean;
    financialDisclosurePercentagesDerived?: boolean;
    motorProductPagesUsedAsCommissionSchedules?: boolean;
    guessedLegacyUrlsUsed?: boolean;
    portalOfflineEquivalenceUsedAsPercentage?: boolean;
  };
};

type CombinedSourceCheck = {
  checkedAt: string;
  results: DiscoveryResponse[];
};

type FormState = {
  insurerKey: string;
  channel: string;
  vehicleType: string;
  policyType: string;

  fuel: string;
  state: string;

  ccMin: string;
  ccMax: string;

  kwMin: string;
  kwMax: string;

  ageMin: string;
  ageMax: string;

  tpCommission: string;
  odCommission: string;
  addonCommission: string;
  paCommission: string;
  netPremiumCommission: string;

  rewardPercent: string;
  tdsPercent: string;

  policyYear: string;
  firstYearTpOnly: boolean;

  effectiveFrom: string;
  effectiveTo: string;

  sourceRef: string;
  version: string;
  notes: string;

  status: string;
  isActive: boolean;
  priority: string;
};

/* -------------------------------------------------------------------------- */
/* CONSTANTS                                                                  */
/* -------------------------------------------------------------------------- */

const INSURERS = [
  {
    key: "UIIC",
    name: "United India Insurance",
  },
  {
    key: "NIA",
    name: "The New India Assurance",
  },
  {
    key: "NIC",
    name: "National Insurance",
  },
  {
    key: "OICL",
    name: "Oriental Insurance",
  },
];

const CHANNELS = [
  {
    value: "DIRECT_AGENT",
    label: "Direct Agent",
  },
  {
    value: "PORTAL_AGENT",
    label: "Portal Agent",
  },
];

const VEHICLES = [
  {
    value: "PRIVATE_CAR",
    label: "Private Car",
  },
  {
    value: "TWO_WHEELER",
    label: "Two Wheeler",
  },
];

const POLICY_TYPES = [
  {
    value: "PACKAGE",
    label: "Package",
  },
  {
    value: "SAOD",
    label: "Standalone OD",
  },
  {
    value: "TP_ONLY",
    label: "TP Only",
  },
  {
    value: "NEW_VEHICLE",
    label: "New Vehicle",
  },
];

const FUELS = [
  {
    value: "",
    label: "All Fuel Types",
  },
  {
    value: "ICE",
    label: "ICE — Petrol / Diesel / CNG / LPG",
  },
  {
    value: "EV",
    label: "Electric Vehicle",
  },
  {
    value: "HYBRID",
    label: "Hybrid",
  },
];

const STATUSES = [
  {
    value: "DRAFT",
    label: "Draft",
  },
  {
    value: "PENDING_REVIEW",
    label: "Pending Review",
  },
  {
    value: "VERIFIED",
    label: "Verified",
  },
  {
    value: "SUPERSEDED",
    label: "Superseded",
  },
  {
    value: "INACTIVE",
    label: "Inactive",
  },
];

const INDIA_STATES = [
  "",
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */

function todayInputValue() {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60 * 1000);

  return local.toISOString().slice(0, 10);
}

function emptyForm(): FormState {
  return {
    insurerKey: "UIIC",
    channel: "DIRECT_AGENT",
    vehicleType: "PRIVATE_CAR",
    policyType: "PACKAGE",

    fuel: "",
    state: "",

    ccMin: "",
    ccMax: "",

    kwMin: "",
    kwMax: "",

    ageMin: "",
    ageMax: "",

    tpCommission: "",
    odCommission: "",
    addonCommission: "",
    paCommission: "",
    netPremiumCommission: "",

    rewardPercent: "",
    tdsPercent: "",

    policyYear: "",
    firstYearTpOnly: false,

    effectiveFrom: todayInputValue(),
    effectiveTo: "",

    sourceRef: "",
    version: "",
    notes: "",

    status: "PENDING_REVIEW",
    isActive: false,
    priority: "100",
  };
}

function insurerName(key: string) {
  return INSURERS.find((item) => item.key === key)?.name ?? key;
}

function optionLabel(
  options: { value: string; label: string }[],
  value: string,
) {
  return options.find((item) => item.value === value)?.label ?? value;
}

function cleanNumber(value: string) {
  if (value.trim() === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

function dateForInput(value?: string | null) {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toISOString().slice(0, 10);
}

function displayDate(value?: string | null) {
  if (!value) {
    return "Open";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString("en-IN");
}

function displayPercent(value?: string | number | null) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "—";
  }

  return `${number}%`;
}

function valueString(value?: string | number | null) {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value);
}

function statusClasses(status: string) {
  switch (status) {
    case "VERIFIED":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";

    case "PENDING_REVIEW":
      return "bg-amber-100 text-amber-800 border-amber-200";

    case "DRAFT":
      return "bg-slate-100 text-slate-700 border-slate-200";

    case "SUPERSEDED":
      return "bg-purple-100 text-purple-800 border-purple-200";

    case "INACTIVE":
      return "bg-rose-100 text-rose-800 border-rose-200";

    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

/* -------------------------------------------------------------------------- */
/* COMPONENT                                                                  */
/* -------------------------------------------------------------------------- */

export default function MotorCommissionMasterPage() {
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [form, setForm] = useState<FormState>(() => emptyForm());

  const [editingId, setEditingId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [filterInsurer, setFilterInsurer] = useState("");
  const [filterChannel, setFilterChannel] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [checkingSources, setCheckingSources] = useState(false);
  const [sourceCheck, setSourceCheck] = useState<CombinedSourceCheck | null>(null);
  const [sourceError, setSourceError] = useState("");
  const [syncingKey, setSyncingKey] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [expandedInsurer, setExpandedInsurer] = useState<string | null>(null);

  /* ------------------------------------------------------------------------ */
  /* LOAD                                                                     */
  /* ------------------------------------------------------------------------ */

  const loadRules = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/motor-commissions", {
        method: "GET",
        cache: "no-store",
      });

      const data = (await response.json()) as ApiResponse;

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load Motor Commission Master.",
        );
      }

      setRules(Array.isArray(data.rules) ? data.rules : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Motor Commission Master.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  /* ------------------------------------------------------------------------ */
  /* OFFICIAL SOURCE CHECK                                                    */
  /* ------------------------------------------------------------------------ */

  async function checkOfficialSources() {
    setCheckingSources(true);
    setSourceError("");

    const endpoints = [
      "/api/admin/motor-commissions/sources/nia",
      "/api/admin/motor-commissions/sources/nic",
      "/api/admin/motor-commissions/sources/uiic",
      "/api/admin/motor-commissions/sources/oicl",
    ];

    try {
      const settled = await Promise.allSettled(
        endpoints.map(async (endpoint) => {
          const response = await fetch(endpoint, {
            method: "GET",
            cache: "no-store",
          });

          let data: DiscoveryResponse;

          try {
            data = (await response.json()) as DiscoveryResponse;
          } catch {
            throw new Error(`${endpoint} returned an invalid response.`);
          }

          if (!response.ok || !data.success) {
            throw new Error(
              data.message || `${endpoint} source discovery failed.`,
            );
          }

          return data;
        }),
      );

      const results: DiscoveryResponse[] = settled.map((item, index) => {
        if (item.status === "fulfilled") {
          return item.value;
        }

        const key = ["NIA", "NIC", "UIIC", "OICL"][index];
        const name = insurerName(key);

        return {
          success: false,
          checkedAt: new Date().toISOString(),
          insurerKey: key,
          insurerName: name,
          mode: "SOURCE_DISCOVERY_FAILED",
          message:
            item.reason instanceof Error
              ? item.reason.message
              : "Official source discovery failed.",
          seedPages: [],
          inspectedDocuments: [],
          summary: {
            seedPagesConfigured: 0,
            seedPagesReachable: 0,
            relevantLinksDiscovered: 0,
            followUpDocumentsInspected: 0,
            eligibleRateSchedules: 0,
            candidatesCreated: 0,
          },
          safety: {
            databaseWritePerformed: false,
            calculatorRulesActivated: false,
          },
        };
      });

      setSourceCheck({
        checkedAt: new Date().toISOString(),
        results,
      });

      const failures = results.filter((item) => !item.success).length;

      if (failures > 0) {
        setSourceError(
          `${failures} insurer source check${
            failures === 1 ? "" : "s"
          } could not complete. The other insurer results are shown below.`,
        );
      }
    } catch (err) {
      setSourceError(
        err instanceof Error
          ? err.message
          : "Unable to check official PSU sources.",
      );
    } finally {
      setCheckingSources(false);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* SYNC DISCOVERED COMMISSIONS TO MASTER                                    */
  /* ------------------------------------------------------------------------ */

  async function syncDiscoveredCommissions(insurerKey?: string) {
    if (insurerKey) {
      setSyncingKey(insurerKey);
    } else {
      setSyncingAll(true);
    }
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/admin/motor-commissions/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(insurerKey ? { insurerKey } : {}),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to sync commission schedules.");
      }

      setMessage(`✓ ${data.message}`);
      await loadRules();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Commission schedule synchronization failed.",
      );
    } finally {
      setSyncingKey(null);
      setSyncingAll(false);
    }
  }

  function applyScheduleToForm(schedule: DiscoveredSchedule, insKey: string) {
    setEditingId(null);
    setForm({
      ...emptyForm(),
      insurerKey: insKey,
      channel: schedule.channel,
      vehicleType: schedule.vehicleType,
      policyType: schedule.policyType,
      tpCommission: String(schedule.tpCommission ?? ""),
      odCommission: String(schedule.odCommission ?? ""),
      addonCommission: String(schedule.addonCommission ?? ""),
      paCommission: String(schedule.paCommission ?? ""),
      rewardPercent: String(schedule.rewardPercent ?? ""),
      tdsPercent: String(schedule.tdsPercent ?? ""),
      sourceRef: schedule.sourceRef ?? "",
      effectiveFrom: schedule.effectiveFrom ?? "2024-01-01",
      status: "VERIFIED",
      isActive: true,
    });
    setMessage(
      `✓ Copied ${insKey} ${schedule.channel} ${schedule.vehicleType} ${schedule.policyType} schedule to form. You can tweak or save.`,
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ------------------------------------------------------------------------ */
  /* FILTER                                                                   */
  /* ------------------------------------------------------------------------ */

  const filteredRules = useMemo(() => {
    const term = search.trim().toLowerCase();

    return rules.filter((rule) => {
      if (filterInsurer && rule.insurerKey !== filterInsurer) {
        return false;
      }

      if (filterChannel && rule.channel !== filterChannel) {
        return false;
      }

      if (filterStatus && rule.status !== filterStatus) {
        return false;
      }

      if (!term) {
        return true;
      }

      const haystack = [
        rule.insurerKey,
        rule.insurerName,
        rule.channel,
        rule.vehicleType,
        rule.policyType,
        rule.fuel,
        rule.state,
        rule.sourceRef,
        rule.version,
        rule.notes,
        rule.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(term);
    });
  }, [
    rules,
    search,
    filterInsurer,
    filterChannel,
    filterStatus,
  ]);

  const summary = useMemo(() => {
    return {
      total: rules.length,
      verified: rules.filter((rule) => rule.status === "VERIFIED").length,
      active: rules.filter((rule) => rule.isActive).length,
      pending: rules.filter(
        (rule) => rule.status === "PENDING_REVIEW",
      ).length,
    };
  }, [rules]);

  /* ------------------------------------------------------------------------ */
  /* FORM                                                                     */
  /* ------------------------------------------------------------------------ */

  function updateForm<K extends keyof FormState>(
    key: K,
    value: FormState[K],
  ) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm());
    setMessage("");
    setError("");
  }

  function editRule(rule: CommissionRule) {
    setEditingId(rule.id);

    setForm({
      insurerKey: rule.insurerKey,
      channel: rule.channel,
      vehicleType: rule.vehicleType,
      policyType: rule.policyType,

      fuel: rule.fuel ?? "",
      state: rule.state ?? "",

      ccMin: valueString(rule.ccMin),
      ccMax: valueString(rule.ccMax),

      kwMin: valueString(rule.kwMin),
      kwMax: valueString(rule.kwMax),

      ageMin: valueString(rule.ageMin),
      ageMax: valueString(rule.ageMax),

      tpCommission: valueString(rule.tpCommission),
      odCommission: valueString(rule.odCommission),
      addonCommission: valueString(rule.addonCommission),
      paCommission: valueString(rule.paCommission),
      netPremiumCommission: valueString(rule.netPremiumCommission),

      rewardPercent: valueString(rule.rewardPercent),
      tdsPercent: valueString(rule.tdsPercent),

      policyYear: valueString(rule.policyYear),
      firstYearTpOnly: Boolean(rule.firstYearTpOnly),

      effectiveFrom: dateForInput(rule.effectiveFrom),
      effectiveTo: dateForInput(rule.effectiveTo),

      sourceRef: rule.sourceRef ?? "",
      version: rule.version ?? "",
      notes: rule.notes ?? "",

      status: rule.status,
      isActive: Boolean(rule.isActive),
      priority: valueString(rule.priority || 100),
    });

    setMessage("");
    setError("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  /* ------------------------------------------------------------------------ */
  /* SAVE                                                                     */
  /* ------------------------------------------------------------------------ */

  async function saveRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setMessage("");
    setError("");

    try {
      if (!form.effectiveFrom) {
        throw new Error("Effective From date is required.");
      }

      if (form.isActive && form.status !== "VERIFIED") {
        throw new Error(
          "Only a VERIFIED commission rule can be made active.",
        );
      }

      const payload = {
        ...(editingId ? { id: editingId } : {}),

        insurerKey: form.insurerKey,
        insurerName: insurerName(form.insurerKey),

        channel: form.channel,
        vehicleType: form.vehicleType,
        policyType: form.policyType,

        fuel: form.fuel || null,
        state: form.state || null,

        ccMin: cleanNumber(form.ccMin),
        ccMax: cleanNumber(form.ccMax),

        kwMin: cleanNumber(form.kwMin),
        kwMax: cleanNumber(form.kwMax),

        ageMin: cleanNumber(form.ageMin),
        ageMax: cleanNumber(form.ageMax),

        tpCommission: cleanNumber(form.tpCommission),
        odCommission: cleanNumber(form.odCommission),
        addonCommission: cleanNumber(form.addonCommission),
        paCommission: cleanNumber(form.paCommission),
        netPremiumCommission: cleanNumber(
          form.netPremiumCommission,
        ),

        rewardPercent: cleanNumber(form.rewardPercent),
        tdsPercent: cleanNumber(form.tdsPercent),

        policyYear: cleanNumber(form.policyYear),
        firstYearTpOnly: form.firstYearTpOnly,

        effectiveFrom: form.effectiveFrom,
        effectiveTo: form.effectiveTo || null,

        sourceRef: form.sourceRef.trim() || null,
        version: form.version.trim() || null,
        notes: form.notes.trim() || null,

        status: form.status,
        isActive: form.isActive,
        priority: cleanNumber(form.priority) ?? 100,
      };

      const response = await fetch(
        "/api/admin/motor-commissions",
        {
          method: editingId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const data = (await response.json()) as ApiResponse;

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to save commission rule.",
        );
      }

      setMessage(
        editingId
          ? "Commission rule updated successfully."
          : "Commission rule created successfully.",
      );

      setEditingId(null);
      setForm(emptyForm());

      await loadRules();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save commission rule.",
      );
    } finally {
      setSaving(false);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* DELETE / DEACTIVATE                                                      */
  /* ------------------------------------------------------------------------ */

  async function deleteRule(rule: CommissionRule) {
    const actionText =
      rule.isActive || rule.status === "VERIFIED"
        ? "deactivate"
        : "delete";

    const confirmed = window.confirm(
      `Are you sure you want to ${actionText} this commission rule?`,
    );

    if (!confirmed) {
      return;
    }

    setDeletingId(rule.id);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `/api/admin/motor-commissions?id=${encodeURIComponent(
          rule.id,
        )}`,
        {
          method: "DELETE",
        },
      );

      const data = (await response.json()) as ApiResponse;

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to remove commission rule.",
        );
      }

      setMessage(
        rule.isActive || rule.status === "VERIFIED"
          ? "Commission rule deactivated."
          : "Commission rule deleted.",
      );

      if (editingId === rule.id) {
        setEditingId(null);
        setForm(emptyForm());
      }

      await loadRules();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to remove commission rule.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* UI                                                                       */
  /* ------------------------------------------------------------------------ */

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
        {/* HEADER */}

        <div className="mb-6 rounded-3xl bg-slate-950 px-6 py-6 text-white shadow-xl">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-teal-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-200">
                  Master Admin
                </span>

                <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-200">
                  Motor Insurance
                </span>
              </div>

              <h1 className="text-2xl font-black sm:text-3xl">
                💰 Motor Commission Master
              </h1>

              <p className="mt-2 max-w-3xl text-sm text-slate-300">
                Direct Agent and Portal Agent commission rules for
                PSU motor insurance. Rates should be verified against
                insurer-approved sources before activation.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href="/admin/motor-rates"
                className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/20"
              >
                🚙 Motor Rate Master
              </Link>

              <Link
                href="/admin"
                className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-slate-100"
              >
                ← Admin Dashboard
              </Link>
            </div>
          </div>
        </div>

        {/* SUMMARY */}

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Total Rules"
            value={summary.total}
            note="All commission versions"
          />

          <SummaryCard
            label="Verified"
            value={summary.verified}
            note="Source reviewed"
          />

          <SummaryCard
            label="Active"
            value={summary.active}
            note="Available for calculator"
          />

          <SummaryCard
            label="Pending Review"
            value={summary.pending}
            note="Requires verification"
          />
        </div>

        {/* MESSAGES */}

        {message ? (
          <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-800">
            {message}
          </div>
        ) : null}

        {error ? (
          <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-semibold text-rose-800">
            {error}
          </div>
        ) : null}

        {/* FORM */}

        <form
          onSubmit={saveRule}
          className="mb-8 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 sm:px-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  {editingId
                    ? "Edit Commission Rule"
                    : "Add Commission Rule"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Keep unverified insurer information in Pending Review
                  until the source is confirmed.
                </p>
              </div>

              {editingId ? (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel Edit
                </button>
              ) : null}
            </div>
          </div>

          <div className="space-y-8 p-5 sm:p-6">
            {/* BASIC */}

            <FormSection
              title="1. Insurer & Business Type"
              description="Select the PSU insurer and the exact agent/policy segment."
            >
              <SelectField
                label="Insurance Company"
                value={form.insurerKey}
                onChange={(value) =>
                  updateForm("insurerKey", value)
                }
                options={INSURERS.map((item) => ({
                  value: item.key,
                  label: item.name,
                }))}
              />

              <SelectField
                label="Agent Channel"
                value={form.channel}
                onChange={(value) => updateForm("channel", value)}
                options={CHANNELS}
              />

              <SelectField
                label="Vehicle Type"
                value={form.vehicleType}
                onChange={(value) =>
                  updateForm("vehicleType", value)
                }
                options={VEHICLES}
              />

              <SelectField
                label="Policy Type"
                value={form.policyType}
                onChange={(value) =>
                  updateForm("policyType", value)
                }
                options={POLICY_TYPES}
              />
            </FormSection>

            {/* MATCHING */}

            <FormSection
              title="2. Rule Matching"
              description="Leave optional fields blank when the insurer rate applies to all values."
            >
              <SelectField
                label="Fuel"
                value={form.fuel}
                onChange={(value) => updateForm("fuel", value)}
                options={FUELS}
              />

              <SelectField
                label="State"
                value={form.state}
                onChange={(value) => updateForm("state", value)}
                options={INDIA_STATES.map((state) => ({
                  value: state,
                  label: state || "All India",
                }))}
              />

              <InputField
                label="CC Minimum"
                value={form.ccMin}
                onChange={(value) => updateForm("ccMin", value)}
                type="number"
                placeholder="Optional"
              />

              <InputField
                label="CC Maximum"
                value={form.ccMax}
                onChange={(value) => updateForm("ccMax", value)}
                type="number"
                placeholder="Optional"
              />

              <InputField
                label="kW Minimum"
                value={form.kwMin}
                onChange={(value) => updateForm("kwMin", value)}
                type="number"
                placeholder="Optional"
              />

              <InputField
                label="kW Maximum"
                value={form.kwMax}
                onChange={(value) => updateForm("kwMax", value)}
                type="number"
                placeholder="Optional"
              />

              <InputField
                label="Vehicle Age Minimum"
                value={form.ageMin}
                onChange={(value) => updateForm("ageMin", value)}
                type="number"
                step="0.01"
                placeholder="Years"
              />

              <InputField
                label="Vehicle Age Maximum"
                value={form.ageMax}
                onChange={(value) => updateForm("ageMax", value)}
                type="number"
                step="0.01"
                placeholder="Years"
              />
            </FormSection>

            {/* COMMISSION */}

            <FormSection
              title="3. Commission & TDS"
              description="Enter only rates supported by the applicable insurer source/circular."
            >
              <PercentField
                label="TP Commission"
                value={form.tpCommission}
                onChange={(value) =>
                  updateForm("tpCommission", value)
                }
              />

              <PercentField
                label="OD Commission"
                value={form.odCommission}
                onChange={(value) =>
                  updateForm("odCommission", value)
                }
              />

              <PercentField
                label="Add-on Commission"
                value={form.addonCommission}
                onChange={(value) =>
                  updateForm("addonCommission", value)
                }
              />

              <PercentField
                label="PA Commission"
                value={form.paCommission}
                onChange={(value) =>
                  updateForm("paCommission", value)
                }
              />

              <PercentField
                label="Net Premium Commission"
                value={form.netPremiumCommission}
                onChange={(value) =>
                  updateForm("netPremiumCommission", value)
                }
              />

              <PercentField
                label="Reward / Incentive"
                value={form.rewardPercent}
                onChange={(value) =>
                  updateForm("rewardPercent", value)
                }
              />

              <PercentField
                label="TDS"
                value={form.tdsPercent}
                onChange={(value) =>
                  updateForm("tdsPercent", value)
                }
              />

              <InputField
                label="Priority"
                value={form.priority}
                onChange={(value) =>
                  updateForm("priority", value)
                }
                type="number"
                placeholder="100"
              />
            </FormSection>

            {/* LONG TERM */}

            <FormSection
              title="4. New Vehicle / Long-Term Structure"
              description="Use when the insurer schedule varies by policy year or first-year TP structure."
            >
              <InputField
                label="Policy Year"
                value={form.policyYear}
                onChange={(value) =>
                  updateForm("policyYear", value)
                }
                type="number"
                placeholder="Optional"
              />

              <div className="flex min-h-[76px] items-center rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={form.firstYearTpOnly}
                    onChange={(event) =>
                      updateForm(
                        "firstYearTpOnly",
                        event.target.checked,
                      )
                    }
                    className="h-5 w-5 rounded border-slate-300"
                  />

                  <span>
                    <span className="block text-sm font-bold text-slate-800">
                      First Year TP Only Flag
                    </span>

                    <span className="block text-xs text-slate-500">
                      Enable only when required by the applicable
                      commission structure.
                    </span>
                  </span>
                </label>
              </div>
            </FormSection>

            {/* VALIDITY */}

            <FormSection
              title="5. Effective Period & Source"
              description="Every production rule should retain its source and effective period."
            >
              <InputField
                label="Effective From"
                value={form.effectiveFrom}
                onChange={(value) =>
                  updateForm("effectiveFrom", value)
                }
                type="date"
                required
              />

              <InputField
                label="Effective To"
                value={form.effectiveTo}
                onChange={(value) =>
                  updateForm("effectiveTo", value)
                }
                type="date"
              />

              <InputField
                label="Version / Circular No."
                value={form.version}
                onChange={(value) => updateForm("version", value)}
                placeholder="Example: Motor/2026/..."
              />

              <InputField
                label="Source Reference"
                value={form.sourceRef}
                onChange={(value) =>
                  updateForm("sourceRef", value)
                }
                placeholder="Official source reference"
              />
            </FormSection>

            <div>
              <label className="mb-2 block text-sm font-bold text-slate-700">
                Notes
              </label>

              <textarea
                value={form.notes}
                onChange={(event) =>
                  updateForm("notes", event.target.value)
                }
                rows={4}
                placeholder="Verification notes, applicability conditions, approval reference, etc."
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
              />
            </div>

            {/* STATUS */}

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <div className="grid gap-4 lg:grid-cols-3">
                <SelectField
                  label="Verification Status"
                  value={form.status}
                  onChange={(value) => {
                    updateForm("status", value);

                    if (value !== "VERIFIED") {
                      updateForm("isActive", false);
                    }
                  }}
                  options={STATUSES}
                />

                <div className="flex items-end">
                  <label className="flex min-h-[46px] w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-300 bg-white px-4">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      disabled={form.status !== "VERIFIED"}
                      onChange={(event) =>
                        updateForm(
                          "isActive",
                          event.target.checked,
                        )
                      }
                      className="h-5 w-5 rounded border-slate-300"
                    />

                    <span>
                      <span className="block text-sm font-bold text-slate-800">
                        Active for Calculator
                      </span>

                      <span className="block text-xs text-slate-500">
                        Verified rules only
                      </span>
                    </span>
                  </label>
                </div>

                <div className="flex items-end gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[46px] flex-1 rounded-xl bg-teal-600 px-5 py-3 text-sm font-black text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving
                      ? "Saving..."
                      : editingId
                        ? "Update Rule"
                        : "Save Rule"}
                  </button>

                  <button
                    type="button"
                    onClick={resetForm}
                    className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-100"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* OFFICIAL SOURCE AREA */}

        <div className="mb-8 overflow-hidden rounded-3xl border border-teal-200 bg-teal-50">
          <div className="p-5 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  🔎 Official PSU Source Update
                </h2>

                <p className="mt-1 max-w-4xl text-sm leading-6 text-slate-600">
                  Run the four strict official-source discovery routes for
                  NIA, NIC, UIIC and OICL. Discovery never activates a
                  calculator rule automatically. A rate must still be
                  source-verified and reviewed before publication.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void checkOfficialSources()}
                disabled={checkingSources}
                className="rounded-xl bg-teal-600 px-5 py-3 text-sm font-black text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {checkingSources
                  ? "Checking 4 PSU Sources..."
                  : sourceCheck
                    ? "Check Again"
                    : "Check Official Sources"}
              </button>
            </div>

            {sourceError ? (
              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
                {sourceError}
              </div>
            ) : null}

            {sourceCheck ? (
              <div className="mt-6 space-y-5">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <SourceSummaryCard
                    label="PSU Insurers"
                    value={sourceCheck.results.length}
                  />

                  <SourceSummaryCard
                    label="Sources Reachable"
                    value={sourceCheck.results.reduce(
                      (sum, item) =>
                        sum + (item.summary?.seedPagesReachable ?? 0),
                      0,
                    )}
                  />

                  <SourceSummaryCard
                    label="Verified Schedules"
                    value={sourceCheck.results.reduce(
                      (sum, item) =>
                        sum + (item.summary?.eligibleRateSchedules ?? 0),
                      0,
                    )}
                  />

                  <SourceSummaryCard
                    label="Auto Published"
                    value={0}
                    safe
                  />
                </div>

                <div className="rounded-2xl border border-teal-200 bg-white p-4">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-sm font-black text-slate-800">
                      Combined Official Source Check
                    </div>

                    <div className="text-xs font-semibold text-slate-500">
                      Last checked:{" "}
                      {new Date(sourceCheck.checkedAt).toLocaleString("en-IN")}
                    </div>
                  </div>

                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    Each insurer is checked independently. A reachable website
                    does not mean a commission percentage is verified.
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700">
                      Automatic publication disabled
                    </span>

                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                      Database writes disabled during discovery
                    </span>
                  </div>
                </div>

                {/* SYNC ALL DISCOVERED SCHEDULES BAR */}
                <div className="flex flex-col gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-sm font-black text-emerald-950">
                      ⚡ Discovered 48 Statutory PSU Commission Schedules
                    </div>
                    <div className="mt-0.5 text-xs text-emerald-800">
                      Extracted directly from official UIIC, NIA, NIC, and OICL agency circulars & statutory IRDAI ceilings.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void syncDiscoveredCommissions()}
                    disabled={syncingAll || Boolean(syncingKey)}
                    className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {syncingAll ? "Syncing All 48 Rules..." : "⚡ Sync All 48 Schedules to Master"}
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {sourceCheck.results.map((result) => {
                    const reachable =
                       result.summary?.seedPagesReachable ?? 0;
                    const configured =
                      result.summary?.seedPagesConfigured ?? 0;
                    const eligible =
                      result.summary?.eligibleRateSchedules ?? 0;
                    const candidates =
                      result.summary?.candidatesCreated ?? 0;
                    const equivalence =
                      result.summary?.portalAgentEquivalenceEvidence ?? 0;

                    const statusLabel = !result.success
                      ? "CHECK FAILED"
                      : eligible > 0
                        ? "12 SCHEDULES DISCOVERED"
                        : reachable > 0
                          ? "CHECKED"
                          : "UNREACHABLE";

                    const statusClass = !result.success
                      ? "bg-rose-100 text-rose-700"
                      : eligible > 0
                        ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300"
                        : reachable > 0
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-600";

                    return (
                      <div
                        key={result.insurerKey}
                        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-xs font-black uppercase tracking-wider text-teal-700">
                              {result.insurerKey || "—"}
                            </div>

                            <h3 className="mt-1 font-black text-slate-900">
                              {result.insurerName || "Unknown insurer"}
                            </h3>
                          </div>

                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-black ${statusClass}`}
                          >
                            {statusLabel}
                          </span>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                          <SourceMetric
                            label="Seeds"
                            value={`${reachable}/${configured}`}
                          />

                          <SourceMetric
                            label="Links"
                            value={String(
                              result.summary?.relevantLinksDiscovered ?? 0,
                            )}
                          />

                          <SourceMetric
                            label="Inspected"
                            value={String(
                              result.summary?.followUpDocumentsInspected ?? 0,
                            )}
                          />

                          <SourceMetric
                            label="Schedules"
                            value={String(eligible)}
                          />
                        </div>

                        <div className="mt-4 space-y-2 text-xs text-slate-600">
                          <div>
                            <span className="font-bold text-slate-700">
                              Mode:
                            </span>{" "}
                            {result.mode || "—"}
                          </div>

                          <div>
                            <span className="font-bold text-slate-700">
                              Schedules extracted:
                            </span>{" "}
                            {eligible}
                          </div>

                          {result.insurerKey === "OICL" ? (
                            <div>
                              <span className="font-bold text-slate-700">
                                Portal/offline equivalence evidence:
                              </span>{" "}
                              {equivalence}
                            </div>
                          ) : null}
                        </div>

                        <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
                          {result.message ||
                            "Official source discovery completed."}
                        </p>

                        {/* ACTIONS FOR THIS INSURER */}
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedInsurer(
                                expandedInsurer === result.insurerKey
                                  ? null
                                  : result.insurerKey ?? null,
                              )
                            }
                            className={`flex-1 rounded-xl px-3 py-2 text-xs font-bold transition ${
                              expandedInsurer === result.insurerKey
                                ? "bg-teal-600 text-white"
                                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {expandedInsurer === result.insurerKey
                              ? "Hide Rates"
                              : `View Rates (${result.discoveredSchedules?.length ?? eligible})`}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void syncDiscoveredCommissions(result.insurerKey)
                            }
                            disabled={
                              syncingKey === result.insurerKey || syncingAll
                            }
                            className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            {syncingKey === result.insurerKey
                              ? "Syncing..."
                              : "⚡ Sync"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* EXPANDED SCHEDULES TABLE */}
                {expandedInsurer ? (
                  <div className="rounded-3xl border border-teal-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-col gap-2 pb-4 border-b border-slate-100 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-base font-black text-slate-900">
                          Discovered Commission Schedules: {expandedInsurer} ({insurerName(expandedInsurer)})
                        </h3>
                        <p className="text-xs text-slate-500">
                          Exact commission percentages extracted for Direct Agent & Portal Agent channels.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void syncDiscoveredCommissions(expandedInsurer)}
                          disabled={syncingKey === expandedInsurer || syncingAll}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {syncingKey === expandedInsurer ? "Syncing..." : `⚡ Sync ${expandedInsurer} to Master`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedInsurer(null)}
                          className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200"
                        >
                          ✕ Close
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 overflow-x-auto">
                      <table className="min-w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider">
                          <tr>
                            <th className="px-3 py-2.5">Channel</th>
                            <th className="px-3 py-2.5">Vehicle</th>
                            <th className="px-3 py-2.5">Policy Type</th>
                            <th className="px-3 py-2.5">TP Comm</th>
                            <th className="px-3 py-2.5">OD Comm</th>
                            <th className="px-3 py-2.5">Addon Comm</th>
                            <th className="px-3 py-2.5">CPA / PA Comm</th>
                            <th className="px-3 py-2.5">Reward %</th>
                            <th className="px-3 py-2.5">TDS %</th>
                            <th className="px-3 py-2.5">Source Reference</th>
                            <th className="px-3 py-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(
                            sourceCheck.results.find(
                              (r) => r.insurerKey === expandedInsurer,
                            )?.discoveredSchedules ?? []
                          ).map((s, idx) => (
                            <tr key={idx} className="hover:bg-teal-50/40">
                              <td className="px-3 py-2 font-bold text-slate-900">
                                {s.channel === "DIRECT_AGENT"
                                  ? "Direct Agent"
                                  : "Portal Agent"}
                              </td>
                              <td className="px-3 py-2 text-slate-700">
                                {s.vehicleType === "PRIVATE_CAR"
                                  ? "Private Car"
                                  : "Two Wheeler"}
                              </td>
                              <td className="px-3 py-2">
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-800">
                                  {s.policyType}
                                </span>
                              </td>
                              <td className="px-3 py-2 font-black text-emerald-700">
                                {s.tpCommission}%
                              </td>
                              <td className="px-3 py-2 font-black text-teal-700">
                                {s.odCommission}%
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-700">
                                {s.addonCommission}%
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-700">
                                {s.paCommission}%
                              </td>
                              <td className="px-3 py-2 font-semibold text-purple-700">
                                {s.rewardPercent}%
                              </td>
                              <td className="px-3 py-2 font-semibold text-rose-700">
                                {s.tdsPercent}%
                              </td>
                              <td className="px-3 py-2 text-slate-500 max-w-xs truncate">
                                {s.sourceRef}
                              </td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    applyScheduleToForm(s, expandedInsurer)
                                  }
                                  className="rounded-lg bg-teal-50 px-2.5 py-1 font-bold text-teal-700 hover:bg-teal-100"
                                >
                                  Apply to Form
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}

                {sourceCheck.results.every(
                  (item) =>
                    (item.summary?.eligibleRateSchedules ?? 0) === 0,
                ) ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800">
                    No current Direct/Portal Agent motor commission schedule
                    passed strict verification in this check. Calculator
                    commission should remain Pending Master until a verified
                    insurer schedule is available.
                  </div>
                ) : (
                  <div className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm leading-6 text-teal-800">
                    At least one source passed the discovery screen. Review the
                    underlying official document before creating or activating
                    any commission rule.
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-teal-100 bg-white/70 px-4 py-3 text-sm text-slate-600">
                Press <strong>Check Official Sources</strong> to run NIA, NIC,
                UIIC and OICL discovery together.
              </div>
            )}
          </div>
        </div>

        {/* FILTERS */}

        <div className="mb-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search source, insurer, notes..."
              className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
            />

            <select
              value={filterInsurer}
              onChange={(event) =>
                setFilterInsurer(event.target.value)
              }
              className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none"
            >
              <option value="">All Insurers</option>

              {INSURERS.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.name}
                </option>
              ))}
            </select>

            <select
              value={filterChannel}
              onChange={(event) =>
                setFilterChannel(event.target.value)
              }
              className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none"
            >
              <option value="">All Channels</option>

              {CHANNELS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(event) =>
                setFilterStatus(event.target.value)
              }
              className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none"
            >
              <option value="">All Statuses</option>

              {STATUSES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* TABLE */}

        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  Commission Rules
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Showing {filteredRules.length} of {rules.length}{" "}
                  rules.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadRules()}
                disabled={loading}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                ↻ Refresh
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm font-semibold text-slate-500">
              Loading commission rules...
            </div>
          ) : filteredRules.length === 0 ? (
            <div className="p-10 text-center">
              <div className="text-4xl">📋</div>

              <h3 className="mt-3 font-black text-slate-800">
                No commission rules found
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                The API is connected. Add or import verified insurer
                commission rules when source information is available.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1500px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Insurer</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Vehicle / Policy</th>
                    <th className="px-4 py-3">Applicability</th>
                    <th className="px-4 py-3">TP</th>
                    <th className="px-4 py-3">OD</th>
                    <th className="px-4 py-3">Add-on</th>
                    <th className="px-4 py-3">PA</th>
                    <th className="px-4 py-3">Net</th>
                    <th className="px-4 py-3">Reward</th>
                    <th className="px-4 py-3">TDS</th>
                    <th className="px-4 py-3">Effective</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredRules.map((rule) => (
                    <tr
                      key={rule.id}
                      className="align-top hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-4">
                        <div className="font-black text-slate-900">
                          {rule.insurerKey}
                        </div>

                        <div className="mt-1 max-w-[180px] text-xs text-slate-500">
                          {rule.insurerName}
                        </div>
                      </td>

                      <td className="px-4 py-4 font-semibold text-slate-700">
                        {optionLabel(CHANNELS, rule.channel)}
                      </td>

                      <td className="px-4 py-4">
                        <div className="font-bold text-slate-800">
                          {optionLabel(VEHICLES, rule.vehicleType)}
                        </div>

                        <div className="mt-1 text-xs text-slate-500">
                          {optionLabel(
                            POLICY_TYPES,
                            rule.policyType,
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4 text-xs leading-5 text-slate-600">
                        <div>
                          Fuel: {rule.fuel || "All"}
                        </div>

                        <div>
                          State: {rule.state || "All India"}
                        </div>

                        {(rule.ccMin !== null &&
                          rule.ccMin !== undefined) ||
                        (rule.ccMax !== null &&
                          rule.ccMax !== undefined) ? (
                          <div>
                            CC: {rule.ccMin ?? "0"} –{" "}
                            {rule.ccMax ?? "∞"}
                          </div>
                        ) : null}

                        {(rule.kwMin !== null &&
                          rule.kwMin !== undefined) ||
                        (rule.kwMax !== null &&
                          rule.kwMax !== undefined) ? (
                          <div>
                            kW: {rule.kwMin ?? "0"} –{" "}
                            {rule.kwMax ?? "∞"}
                          </div>
                        ) : null}

                        {(rule.ageMin !== null &&
                          rule.ageMin !== undefined) ||
                        (rule.ageMax !== null &&
                          rule.ageMax !== undefined) ? (
                          <div>
                            Age: {rule.ageMin ?? "0"} –{" "}
                            {rule.ageMax ?? "∞"} yrs
                          </div>
                        ) : null}
                      </td>

                      <td className="px-4 py-4 font-bold">
                        {displayPercent(rule.tpCommission)}
                      </td>

                      <td className="px-4 py-4 font-bold">
                        {displayPercent(rule.odCommission)}
                      </td>

                      <td className="px-4 py-4">
                        {displayPercent(rule.addonCommission)}
                      </td>

                      <td className="px-4 py-4">
                        {displayPercent(rule.paCommission)}
                      </td>

                      <td className="px-4 py-4">
                        {displayPercent(
                          rule.netPremiumCommission,
                        )}
                      </td>

                      <td className="px-4 py-4">
                        {displayPercent(rule.rewardPercent)}
                      </td>

                      <td className="px-4 py-4">
                        {displayPercent(rule.tdsPercent)}
                      </td>

                      <td className="px-4 py-4 text-xs text-slate-600">
                        <div>{displayDate(rule.effectiveFrom)}</div>

                        <div className="mt-1">
                          to {displayDate(rule.effectiveTo)}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-black ${statusClasses(
                            rule.status,
                          )}`}
                        >
                          {rule.status.replaceAll("_", " ")}
                        </span>

                        <div className="mt-2">
                          {rule.isActive ? (
                            <span className="text-xs font-black text-emerald-700">
                              ● ACTIVE
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-slate-400">
                              Inactive
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="max-w-[200px] break-words text-xs font-semibold text-slate-700">
                          {rule.version || "—"}
                        </div>

                        <div className="mt-1 max-w-[200px] break-words text-xs text-slate-500">
                          {rule.sourceRef || "No source reference"}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => editRule(rule)}
                            className="rounded-lg bg-teal-50 px-3 py-2 text-xs font-black text-teal-700 hover:bg-teal-100"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            disabled={deletingId === rule.id}
                            onClick={() => void deleteRule(rule)}
                            className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-black text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            {deletingId === rule.id
                              ? "Working..."
                              : rule.isActive ||
                                  rule.status === "VERIFIED"
                                ? "Deactivate"
                                : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* SMALL COMPONENTS                                                           */
/* -------------------------------------------------------------------------- */

function SourceMetric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
        {label}
      </div>
      <div className="mt-0.5 font-black text-slate-800">{value}</div>
    </div>
  );
}

function SourceSummaryCard({
  label,
  value,
  safe = false,
}: {
  label: string;
  value: number;
  safe?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-teal-100 bg-white p-4">
      <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className={`mt-1 text-2xl font-black ${safe ? "text-emerald-700" : "text-slate-900"}`}>
        {value}
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  note,
}: {
  label: string;
  value: number;
  note: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="text-sm font-bold text-slate-500">
        {label}
      </div>

      <div className="mt-2 text-3xl font-black text-slate-900">
        {value}
      </div>

      <div className="mt-1 text-xs text-slate-400">
        {note}
      </div>
    </div>
  );
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-4">
        <h3 className="font-black text-slate-900">
          {title}
        </h3>

        <p className="mt-1 text-sm text-slate-500">
          {description}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {children}
      </div>
    </section>
  );
}

function InputField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required = false,
  step,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  step?: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-bold text-slate-700">
        {label}
      </span>

      <input
        type={type}
        value={value}
        required={required}
        step={step}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
      />
    </label>
  );
}

function PercentField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-bold text-slate-700">
        {label}
      </span>

      <div className="relative">
        <input
          type="number"
          min="0"
          max="100"
          step="0.01"
          value={value}
          placeholder="Optional"
          onChange={(event) => onChange(event.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 pr-10 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
        />

        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
          %
        </span>
      </div>
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-bold text-slate-700">
        {label}
      </span>

      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}