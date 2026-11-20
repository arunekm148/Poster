"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type RateRule = {
  id: string;
  insurerKey: string;
  insurerName: string;
  vehicleType: string;
  make: string | null;
  model: string | null;
  variant: string | null;
  fuel: string | null;
  ccMin: number | null;
  ccMax: number | null;
  kwMin: number | null;
  kwMax: number | null;
  ageMin: number | null;
  ageMax: number | null;
  zone: string | null;
  policyType: string | null;
  claimStatus: string | null;
  ncbMin: number | null;
  ncbMax: number | null;
  minIdv: number | null;
  recommendedIdv: number | null;
  maxIdv: number | null;
  standardDtd: number | null;
  officeMaxDtd: number | null;
  roMaxDtd: number | null;
  odRateOverride: number | null;
  paPremium: number | null;
  llPaidDriverPremium: number | null;
  passengerPaRatePer10000: number | null;
  passengerPaMaxCsi: number | null;
  pillionPaRatePer10000: number | null;
  pillionPaMaxCsi: number | null;
  status: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  sourceRef: string | null;
  version: string | null;
  priority: number;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type FormState = {
  id?: string;
  insurerKey: string;
  insurerName: string;
  vehicleType: string;
  make: string;
  model: string;
  variant: string;
  fuel: string;
  ccMin: string;
  ccMax: string;
  kwMin: string;
  kwMax: string;
  ageMin: string;
  ageMax: string;
  zone: string;
  policyType: string;
  claimStatus: string;
  ncbMin: string;
  ncbMax: string;
  minIdv: string;
  recommendedIdv: string;
  maxIdv: string;
  standardDtd: string;
  officeMaxDtd: string;
  roMaxDtd: string;
  odRateOverride: string;
  paPremium: string;
  llPaidDriverPremium: string;
  passengerPaRatePer10000: string;
  passengerPaMaxCsi: string;
  pillionPaRatePer10000: string;
  pillionPaMaxCsi: string;
  status: string;
  effectiveFrom: string;
  effectiveTo: string;
  sourceRef: string;
  version: string;
  priority: string;
  notes: string;
  isActive: boolean;
};

const INSURERS = [
  ["UIIC", "United India Insurance"],
  ["NIA", "The New India Assurance"],
  ["NIC", "National Insurance"],
  ["OICL", "The Oriental Insurance"],
] as const;

const inputClass =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function todayForInput() {
  return new Date().toISOString().slice(0, 10);
}

function emptyForm(): FormState {
  return {
    insurerKey: "UIIC",
    insurerName: "United India Insurance",
    vehicleType: "PRIVATE_CAR",
    make: "",
    model: "",
    variant: "",
    fuel: "",
    ccMin: "",
    ccMax: "",
    kwMin: "",
    kwMax: "",
    ageMin: "",
    ageMax: "",
    zone: "",
    policyType: "PACKAGE",
    claimStatus: "",
    ncbMin: "",
    ncbMax: "",
    minIdv: "",
    recommendedIdv: "",
    maxIdv: "",
    standardDtd: "",
    officeMaxDtd: "",
    roMaxDtd: "",
    odRateOverride: "",
    paPremium: "",
    llPaidDriverPremium: "",
    passengerPaRatePer10000: "",
    passengerPaMaxCsi: "",
    pillionPaRatePer10000: "",
    pillionPaMaxCsi: "",
    status: "ACTIVE",
    effectiveFrom: todayForInput(),
    effectiveTo: "",
    sourceRef: "",
    version: "1",
    priority: "100",
    notes: "",
    isActive: true,
  };
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-bold text-slate-600">
        {label}
      </span>
      {children}
    </label>
  );
}

function money(value: number | null) {
  if (value === null) return "—";

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

export default function MotorRateMasterPage() {
  const [rules, setRules] = useState<RateRule[]>([]);
  const [form, setForm] = useState<FormState>(() => emptyForm());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [filterInsurer, setFilterInsurer] = useState("ALL");
  const [filterVehicle, setFilterVehicle] = useState("ALL");
  const [search, setSearch] = useState("");

  const loadRules = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/admin/motor-rates", {
        cache: "no-store",
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.success === false) {
        throw new Error(
          data.message || "Unable to load Motor Rate Master."
        );
      }

      setRules(
        Array.isArray(data.rules)
          ? data.rules
          : []
      );
    } catch (err) {
      console.error("LOAD MOTOR RATES ERROR:", err);

      setRules([]);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Motor Rate Master."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  function updateForm<K extends keyof FormState>(
    key: K,
    value: FormState[K]
  ) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function chooseInsurer(insurerKey: string) {
    const found = INSURERS.find(
      ([key]) => key === insurerKey
    );

    setForm((current) => ({
      ...current,
      insurerKey,
      insurerName:
        found?.[1] ||
        current.insurerName,
    }));
  }

  function editRule(rule: RateRule) {
    const asText = (value: unknown) =>
      value === null ||
      value === undefined
        ? ""
        : String(value);

    setForm({
      id: rule.id,
      insurerKey: rule.insurerKey,
      insurerName: rule.insurerName,
      vehicleType: rule.vehicleType,
      make: rule.make || "",
      model: rule.model || "",
      variant: rule.variant || "",
      fuel: rule.fuel || "",
      ccMin: asText(rule.ccMin),
      ccMax: asText(rule.ccMax),
      kwMin: asText(rule.kwMin),
      kwMax: asText(rule.kwMax),
      ageMin: asText(rule.ageMin),
      ageMax: asText(rule.ageMax),
      zone: rule.zone || "",
      policyType: rule.policyType || "",
      claimStatus: rule.claimStatus || "",
      ncbMin: asText(rule.ncbMin),
      ncbMax: asText(rule.ncbMax),
      minIdv: asText(rule.minIdv),
      recommendedIdv: asText(rule.recommendedIdv),
      maxIdv: asText(rule.maxIdv),
      standardDtd: asText(rule.standardDtd),
      officeMaxDtd: asText(rule.officeMaxDtd),
      roMaxDtd: asText(rule.roMaxDtd),
      odRateOverride: asText(rule.odRateOverride),
      paPremium: asText(rule.paPremium),
      llPaidDriverPremium:
        asText(rule.llPaidDriverPremium),
      passengerPaRatePer10000:
        asText(
          rule.passengerPaRatePer10000
        ),
      passengerPaMaxCsi:
        asText(rule.passengerPaMaxCsi),
      pillionPaRatePer10000:
        asText(
          rule.pillionPaRatePer10000
        ),
      pillionPaMaxCsi:
        asText(rule.pillionPaMaxCsi),
      status: rule.status,
      effectiveFrom:
        rule.effectiveFrom.slice(0, 10),
      effectiveTo:
        rule.effectiveTo
          ? rule.effectiveTo.slice(0, 10)
          : "",
      sourceRef: rule.sourceRef || "",
      version: rule.version || "",
      priority: String(
        rule.priority ?? 100
      ),
      notes: rule.notes || "",
      isActive: rule.isActive,
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  async function saveRule() {
    try {
      setSaving(true);
      setMessage("");
      setError("");

      const response = await fetch(
        "/api/admin/motor-rates",
        {
          method: form.id
            ? "PATCH"
            : "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify(form),
        }
      );

      const data = await response
        .json()
        .catch(() => ({}));

      if (
        !response.ok ||
        data.success === false
      ) {
        throw new Error(
          data.message ||
            "Unable to save motor rate rule."
        );
      }

      setMessage(
        form.id
          ? "Motor rate rule updated."
          : "Motor rate rule published."
      );

      setForm(emptyForm());

      await loadRules();
    } catch (err) {
      console.error(
        "SAVE MOTOR RATE ERROR:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Unable to save motor rate."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteRule(
    id: string
  ) {
    const confirmed =
      window.confirm(
        "Delete this Motor Rate Master rule?"
      );

    if (!confirmed) {
      return;
    }

    try {
      setMessage("");
      setError("");

      const response = await fetch(
        `/api/admin/motor-rates?id=${encodeURIComponent(
          id
        )}`,
        {
          method: "DELETE",
        }
      );

      const data = await response
        .json()
        .catch(() => ({}));

      if (
        !response.ok ||
        data.success === false
      ) {
        throw new Error(
          data.message ||
            "Unable to delete motor rate."
        );
      }

      if (form.id === id) {
        setForm(emptyForm());
      }

      setMessage(
        "Motor rate rule deleted."
      );

      await loadRules();
    } catch (err) {
      console.error(
        "DELETE MOTOR RATE ERROR:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete motor rate."
      );
    }
  }

  const filteredRules =
    useMemo(() => {
      const query = search
        .trim()
        .toLowerCase();

      return rules.filter(
        (rule) => {
          if (
            filterInsurer !==
              "ALL" &&
            rule.insurerKey !==
              filterInsurer
          ) {
            return false;
          }

          if (
            filterVehicle !==
              "ALL" &&
            rule.vehicleType !==
              filterVehicle
          ) {
            return false;
          }

          if (!query) {
            return true;
          }

          return [
            rule.insurerName,
            rule.make,
            rule.model,
            rule.variant,
            rule.sourceRef,
            rule.version,
          ]
            .filter(Boolean)
            .some((value) =>
              String(value)
                .toLowerCase()
                .includes(query)
            );
        }
      );
    }, [
      rules,
      filterInsurer,
      filterVehicle,
      search,
    ]);

  return (
    <main className="min-h-screen bg-slate-100 pb-12">

      <header className="bg-gradient-to-r from-slate-950 via-blue-950 to-emerald-800 text-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">

            <div className="flex items-center gap-3">

              <Link
                href="/admin"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 font-black transition hover:bg-white/20"
              >
                ←
              </Link>

              <div>
                <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-300">
                  Master Admin
                </p>

                <h1 className="text-2xl font-black">
                  🚗 Motor Rate Master
                </h1>

                <p className="mt-1 text-sm text-blue-100">
                  IDV • OD / DTD • PA • Liability • Effective versions
                </p>
              </div>

            </div>

            <Link
              href="/agent/motor"
              className="rounded-xl bg-white px-4 py-2 text-sm font-black text-blue-950"
            >
              Calculator Preview →
            </Link>

          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6">

        {message && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
            ✓ {message}
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800">
            ⚠️ {error}
          </div>
        )}

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">

          <div className="flex flex-wrap items-start justify-between gap-3">

            <div>
              <p className="text-xs font-black uppercase tracking-wider text-emerald-700">
                {form.id
                  ? "Edit Rule"
                  : "New Rule"}
              </p>

              <h2 className="mt-1 text-xl font-black text-slate-950">
                Insurer Rate Definition
              </h2>

              <p className="mt-1 text-xs font-semibold text-slate-500">
                Leave a matching field blank when the rule applies to all values for that field.
              </p>
            </div>

            {form.id && (
              <button
                type="button"
                onClick={() =>
                  setForm(emptyForm())
                }
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-black text-slate-700"
              >
                + New Rule
              </button>
            )}

          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

            <Field label="Insurer">
              <select
                value={
                  form.insurerKey
                }
                onChange={(event) =>
                  chooseInsurer(
                    event.target.value
                  )
                }
                className={
                  inputClass
                }
              >
                {INSURERS.map(
                  ([
                    key,
                    name,
                  ]) => (
                    <option
                      key={key}
                      value={key}
                    >
                      {name}
                    </option>
                  )
                )}
              </select>
            </Field>

            <Field label="Vehicle Type">
              <select
                value={
                  form.vehicleType
                }
                onChange={(event) =>
                  updateForm(
                    "vehicleType",
                    event.target.value
                  )
                }
                className={
                  inputClass
                }
              >
                <option value="PRIVATE_CAR">
                  Private Car
                </option>

                <option value="TWO_WHEELER">
                  Two Wheeler
                </option>
              </select>
            </Field>

            <Field label="Fuel">
              <select
                value={form.fuel}
                onChange={(event) =>
                  updateForm(
                    "fuel",
                    event.target.value
                  )
                }
                className={
                  inputClass
                }
              >
                <option value="">
                  All Fuel
                </option>

                <option value="PETROL">
                  Petrol
                </option>

                <option value="DIESEL">
                  Diesel
                </option>

                <option value="CNG">
                  CNG
                </option>

                <option value="LPG">
                  LPG
                </option>

                <option value="ELECTRIC">
                  Electric
                </option>

                <option value="HYBRID">
                  Hybrid
                </option>
              </select>
            </Field>

            <Field label="Policy Type">
              <select
                value={
                  form.policyType
                }
                onChange={(event) =>
                  updateForm(
                    "policyType",
                    event.target.value
                  )
                }
                className={
                  inputClass
                }
              >
                <option value="">
                  All
                </option>

                <option value="PACKAGE">
                  Comprehensive / Package
                </option>

                <option value="TP_ONLY">
                  TP Only
                </option>

                <option value="OD_ONLY">
                  Standalone OD
                </option>
              </select>
            </Field>

            <Field label="Make">
              <input
                value={form.make}
                onChange={(event) =>
                  updateForm(
                    "make",
                    event.target.value
                  )
                }
                className={
                  inputClass
                }
                placeholder="e.g. NISSAN"
              />
            </Field>

            <Field label="Model">
              <input
                value={form.model}
                onChange={(event) =>
                  updateForm(
                    "model",
                    event.target.value
                  )
                }
                className={
                  inputClass
                }
                placeholder="e.g. MICRA ACTIVE"
              />
            </Field>

            <Field label="Variant">
              <input
                value={
                  form.variant
                }
                onChange={(event) =>
                  updateForm(
                    "variant",
                    event.target.value
                  )
                }
                className={
                  inputClass
                }
                placeholder="e.g. XL"
              />
            </Field>

            <Field label="Zone">
              <select
                value={form.zone}
                onChange={(event) =>
                  updateForm(
                    "zone",
                    event.target.value
                  )
                }
                className={
                  inputClass
                }
              >
                <option value="">
                  All Zones
                </option>

                <option value="A">
                  Zone A
                </option>

                <option value="B">
                  Zone B
                </option>
              </select>
            </Field>

          </div>

          <details
            className="mt-4 rounded-2xl border border-slate-200"
            open
          >
            <summary className="cursor-pointer px-4 py-3 text-sm font-black text-slate-700">
              Vehicle Matching
            </summary>

            <div className="grid gap-3 border-t border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-6">

              <Field label="CC Min">
                <input
                  type="number"
                  value={form.ccMin}
                  onChange={(e) =>
                    updateForm(
                      "ccMin",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="CC Max">
                <input
                  type="number"
                  value={form.ccMax}
                  onChange={(e) =>
                    updateForm(
                      "ccMax",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="kW Min">
                <input
                  type="number"
                  value={form.kwMin}
                  onChange={(e) =>
                    updateForm(
                      "kwMin",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="kW Max">
                <input
                  type="number"
                  value={form.kwMax}
                  onChange={(e) =>
                    updateForm(
                      "kwMax",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Age Min">
                <input
                  type="number"
                  value={
                    form.ageMin
                  }
                  onChange={(e) =>
                    updateForm(
                      "ageMin",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Age Max">
                <input
                  type="number"
                  value={
                    form.ageMax
                  }
                  onChange={(e) =>
                    updateForm(
                      "ageMax",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Claim Status">
                <select
                  value={
                    form.claimStatus
                  }
                  onChange={(e) =>
                    updateForm(
                      "claimStatus",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                >
                  <option value="">
                    All
                  </option>

                  <option value="NO_CLAIM">
                    No Claim
                  </option>

                  <option value="CLAIM_TAKEN">
                    Claim Taken
                  </option>
                </select>
              </Field>

              <Field label="NCB Min %">
                <input
                  type="number"
                  value={
                    form.ncbMin
                  }
                  onChange={(e) =>
                    updateForm(
                      "ncbMin",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="NCB Max %">
                <input
                  type="number"
                  value={
                    form.ncbMax
                  }
                  onChange={(e) =>
                    updateForm(
                      "ncbMax",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

            </div>
          </details>

          <details
            className="mt-3 rounded-2xl border border-emerald-200"
            open
          >
            <summary className="cursor-pointer px-4 py-3 text-sm font-black text-emerald-800">
              IDV & OD / Discount
            </summary>

            <div className="grid gap-3 border-t border-emerald-100 p-4 sm:grid-cols-2 lg:grid-cols-4">

              <Field label="Minimum IDV">
                <input
                  type="number"
                  value={
                    form.minIdv
                  }
                  onChange={(e) =>
                    updateForm(
                      "minIdv",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Recommended IDV">
                <input
                  type="number"
                  value={
                    form.recommendedIdv
                  }
                  onChange={(e) =>
                    updateForm(
                      "recommendedIdv",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Maximum IDV">
                <input
                  type="number"
                  value={
                    form.maxIdv
                  }
                  onChange={(e) =>
                    updateForm(
                      "maxIdv",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="OD Rate Override %">
                <input
                  type="number"
                  step="0.001"
                  value={
                    form.odRateOverride
                  }
                  onChange={(e) =>
                    updateForm(
                      "odRateOverride",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Standard DTD %">
                <input
                  type="number"
                  step="0.01"
                  value={
                    form.standardDtd
                  }
                  onChange={(e) =>
                    updateForm(
                      "standardDtd",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Office Max DTD %">
                <input
                  type="number"
                  step="0.01"
                  value={
                    form.officeMaxDtd
                  }
                  onChange={(e) =>
                    updateForm(
                      "officeMaxDtd",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="RO Max DTD %">
                <input
                  type="number"
                  step="0.01"
                  value={
                    form.roMaxDtd
                  }
                  onChange={(e) =>
                    updateForm(
                      "roMaxDtd",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

            </div>
          </details>

          <details className="mt-3 rounded-2xl border border-cyan-200">

            <summary className="cursor-pointer px-4 py-3 text-sm font-black text-cyan-800">
              PA / Liability / Passenger Cover
            </summary>

            <div className="grid gap-3 border-t border-cyan-100 p-4 sm:grid-cols-2 lg:grid-cols-4">

              <Field label="Owner-Driver PA Premium">
                <input
                  type="number"
                  value={
                    form.paPremium
                  }
                  onChange={(e) =>
                    updateForm(
                      "paPremium",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="LL Paid Driver Premium">
                <input
                  type="number"
                  value={
                    form.llPaidDriverPremium
                  }
                  onChange={(e) =>
                    updateForm(
                      "llPaidDriverPremium",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Private Car Passenger PA / ₹10,000 CSI">
                <input
                  type="number"
                  step="0.01"
                  value={
                    form.passengerPaRatePer10000
                  }
                  onChange={(e) =>
                    updateForm(
                      "passengerPaRatePer10000",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Private Car Passenger Max CSI">
                <input
                  type="number"
                  value={
                    form.passengerPaMaxCsi
                  }
                  onChange={(e) =>
                    updateForm(
                      "passengerPaMaxCsi",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Two Wheeler Pillion PA / ₹10,000 CSI">
                <input
                  type="number"
                  step="0.01"
                  value={
                    form.pillionPaRatePer10000
                  }
                  onChange={(e) =>
                    updateForm(
                      "pillionPaRatePer10000",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Two Wheeler Pillion Max CSI">
                <input
                  type="number"
                  value={
                    form.pillionPaMaxCsi
                  }
                  onChange={(e) =>
                    updateForm(
                      "pillionPaMaxCsi",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

            </div>
          </details>

          <details className="mt-3 rounded-2xl border border-slate-200">

            <summary className="cursor-pointer px-4 py-3 text-sm font-black text-slate-700">
              Version / Source / Publication
            </summary>

            <div className="grid gap-3 border-t border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4">

              <Field label="Status">
                <select
                  value={
                    form.status
                  }
                  onChange={(e) =>
                    updateForm(
                      "status",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                >
                  <option value="ACTIVE">
                    Active
                  </option>

                  <option value="REFER">
                    Refer
                  </option>

                  <option value="DECLINED">
                    Declined
                  </option>

                  <option value="DRAFT">
                    Draft
                  </option>
                </select>
              </Field>

              <Field label="Effective From">
                <input
                  type="date"
                  value={
                    form.effectiveFrom
                  }
                  onChange={(e) =>
                    updateForm(
                      "effectiveFrom",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Effective To">
                <input
                  type="date"
                  value={
                    form.effectiveTo
                  }
                  onChange={(e) =>
                    updateForm(
                      "effectiveTo",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Priority">
                <input
                  type="number"
                  value={
                    form.priority
                  }
                  onChange={(e) =>
                    updateForm(
                      "priority",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                />
              </Field>

              <Field label="Version">
                <input
                  value={
                    form.version
                  }
                  onChange={(e) =>
                    updateForm(
                      "version",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                  placeholder="e.g. FY26-Q2"
                />
              </Field>

              <Field label="Source / Circular">
                <input
                  value={
                    form.sourceRef
                  }
                  onChange={(e) =>
                    updateForm(
                      "sourceRef",
                      e.target.value
                    )
                  }
                  className={
                    inputClass
                  }
                  placeholder="Circular / rate sheet reference"
                />
              </Field>

              <Field label="Active">
                <select
                  value={
                    form.isActive
                      ? "YES"
                      : "NO"
                  }
                  onChange={(e) =>
                    updateForm(
                      "isActive",
                      e.target.value ===
                        "YES"
                    )
                  }
                  className={
                    inputClass
                  }
                >
                  <option value="YES">
                    Yes
                  </option>

                  <option value="NO">
                    No
                  </option>
                </select>
              </Field>

              <div className="sm:col-span-2 lg:col-span-4">
                <Field label="Notes">
                  <textarea
                    value={
                      form.notes
                    }
                    onChange={(e) =>
                      updateForm(
                        "notes",
                        e.target.value
                      )
                    }
                    rows={3}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </Field>
              </div>

            </div>
          </details>

          <div className="mt-5 flex flex-wrap justify-end gap-2">

            <button
              type="button"
              onClick={() =>
                setForm(emptyForm())
              }
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-black text-slate-700"
            >
              Reset
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void saveRule()
              }
              className="rounded-xl bg-emerald-700 px-6 py-3 text-sm font-black text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : form.id
                  ? "Update Rate Rule"
                  : "Publish Rate Rule"}
            </button>

          </div>

        </div>

        <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">

          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">

            <div>
              <p className="text-xs font-black uppercase tracking-wider text-blue-700">
                Published Rules
              </p>

              <h2 className="mt-1 text-xl font-black text-slate-950">
                Motor Rate Library
              </h2>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">

              <select
                value={
                  filterInsurer
                }
                onChange={(e) =>
                  setFilterInsurer(
                    e.target.value
                  )
                }
                className={
                  inputClass
                }
              >
                <option value="ALL">
                  All Insurers
                </option>

                {INSURERS.map(
                  ([
                    key,
                    name,
                  ]) => (
                    <option
                      key={key}
                      value={key}
                    >
                      {name}
                    </option>
                  )
                )}
              </select>

              <select
                value={
                  filterVehicle
                }
                onChange={(e) =>
                  setFilterVehicle(
                    e.target.value
                  )
                }
                className={
                  inputClass
                }
              >
                <option value="ALL">
                  All Vehicles
                </option>

                <option value="PRIVATE_CAR">
                  Private Car
                </option>

                <option value="TWO_WHEELER">
                  Two Wheeler
                </option>
              </select>

              <input
                value={search}
                onChange={(e) =>
                  setSearch(
                    e.target.value
                  )
                }
                className={
                  inputClass
                }
                placeholder="Search make / model / version"
              />

            </div>

          </div>

          {loading ? (
            <div className="mt-5 rounded-xl bg-slate-50 p-6 text-center font-bold text-slate-500">
              Loading rates...
            </div>
          ) : filteredRules.length ===
            0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm font-semibold text-slate-500">
              No motor rate rules found.
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">

              <table className="min-w-full text-left text-xs">

                <thead>
                  <tr className="border-b bg-slate-50 text-slate-500">
                    <th className="px-3 py-3">
                      Insurer
                    </th>

                    <th className="px-3 py-3">
                      Vehicle
                    </th>

                    <th className="px-3 py-3">
                      Make / Model
                    </th>

                    <th className="px-3 py-3">
                      IDV
                    </th>

                    <th className="px-3 py-3">
                      DTD
                    </th>

                    <th className="px-3 py-3">
                      Effective
                    </th>

                    <th className="px-3 py-3">
                      Status
                    </th>

                    <th className="px-3 py-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>

                  {filteredRules.map(
                    (rule) => (
                      <tr
                        key={rule.id}
                        className="border-b border-slate-100 align-top"
                      >

                        <td className="px-3 py-3 font-black text-slate-900">
                          {
                            rule.insurerKey
                          }
                        </td>

                        <td className="px-3 py-3">

                          {rule.vehicleType ===
                          "PRIVATE_CAR"
                            ? "Private Car"
                            : "Two Wheeler"}

                          <div className="text-[10px] text-slate-400">
                            {rule.fuel ||
                              "All fuel"}{" "}
                            • Zone{" "}
                            {rule.zone ||
                              "All"}
                          </div>

                        </td>

                        <td className="px-3 py-3">

                          <div className="font-bold text-slate-800">
                            {[
                              rule.make,
                              rule.model,
                              rule.variant,
                            ]
                              .filter(
                                Boolean
                              )
                              .join(" / ") ||
                              "All models"}
                          </div>

                          <div className="text-[10px] text-slate-400">
                            Priority{" "}
                            {
                              rule.priority
                            }
                          </div>

                        </td>

                        <td className="px-3 py-3">

                          <div className="font-black text-emerald-700">
                            {money(
                              rule.recommendedIdv
                            )}
                          </div>

                          <div className="text-[10px] text-slate-400">
                            {money(
                              rule.minIdv
                            )}{" "}
                            –{" "}
                            {money(
                              rule.maxIdv
                            )}
                          </div>

                        </td>

                        <td className="px-3 py-3">

                          <div className="font-black text-blue-700">
                            {rule.standardDtd ??
                              "—"}
                            %
                          </div>

                          <div className="text-[10px] text-slate-400">
                            Office{" "}
                            {rule.officeMaxDtd ??
                              "—"}
                            % • RO{" "}
                            {rule.roMaxDtd ??
                              "—"}
                            %
                          </div>

                        </td>

                        <td className="px-3 py-3">

                          {
                            rule.effectiveFrom.slice(
                              0,
                              10
                            )
                          }

                          <div className="text-[10px] text-slate-400">
                            to{" "}
                            {rule.effectiveTo
                              ? rule.effectiveTo.slice(
                                  0,
                                  10
                                )
                              : "open"}
                          </div>

                        </td>

                        <td className="px-3 py-3">

                          <span
                            className={`rounded-full px-2 py-1 text-[10px] font-black ${
                              rule.status ===
                              "ACTIVE"
                                ? "bg-emerald-100 text-emerald-700"
                                : rule.status ===
                                    "REFER"
                                  ? "bg-amber-100 text-amber-700"
                                  : rule.status ===
                                      "DECLINED"
                                    ? "bg-red-100 text-red-700"
                                    : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {
                              rule.status
                            }
                          </span>

                        </td>

                        <td className="px-3 py-3 text-right">

                          <div className="flex justify-end gap-2">

                            <button
                              type="button"
                              onClick={() =>
                                editRule(
                                  rule
                                )
                              }
                              className="rounded-lg bg-blue-50 px-3 py-2 font-black text-blue-700"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                void deleteRule(
                                  rule.id
                                )
                              }
                              className="rounded-lg bg-red-50 px-3 py-2 font-black text-red-700"
                            >
                              Delete
                            </button>

                          </div>

                        </td>

                      </tr>
                    )
                  )}

                </tbody>

              </table>

            </div>
          )}

        </div>

      </section>

    </main>
  );
}
