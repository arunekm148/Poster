"use client";

import Link from "next/link";
import { ChangeEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  calculateStatutoryTpPremium,
  calculateAutoIdv,
  getTariffBasicOdRate,
  calculateNcbPercent,
  calculateImt23Premium,
  calculateImt47Premium,
  calculatePsuQuote,
  PSU_DEFAULTS,
  PSU_CEV_DEFAULTS,
  getPsuDefaults,
  STATUTORY_CPA_PREMIUM,
  STATUTORY_PAID_DRIVER_PREMIUM,
  VehicleType,
  InsurerKey,
  Zone,
} from "@/lib/motor-calculator";

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

type Mode = "OLD_POLICY" | "TP_ONLY" | "NEW_VEHICLE";
type Channel = "DIRECT_AGENT" | "PORTAL_AGENT";

type AnyRecord = Record<string, unknown>;

type CommissionRule = {
  id?: string;
  insurerKey?: string;
  insurerName?: string;
  channel?: string;
  vehicleType?: string;
  policyType?: string;
  fuel?: string | null;
  state?: string | null;
  ccMin?: number | null;
  ccMax?: number | null;
  kwMin?: number | null;
  kwMax?: number | null;
  ageMin?: number | null;
  ageMax?: number | null;
  tpCommission?: number | null;
  odCommission?: number | null;
  addonCommission?: number | null;
  paCommission?: number | null;
  netPremiumCommission?: number | null;
  rewardPercent?: number | null;
  policyYear?: number | null;
  firstYearTpOnly?: boolean;
  tdsPercent?: number | null;
  sourceRef?: string | null;
  version?: string | null;
  notes?: string | null;
  status?: string;
};

type RateRule = AnyRecord & {
  minIdv?: number | null;
  recommendedIdv?: number | null;
  maxIdv?: number | null;
  standardDtd?: number | null;
  officeMaxDtd?: number | null;
  roMaxDtd?: number | null;
  odRateOverride?: number | null;
  paPremium?: number | null;
  llPaidDriverPremium?: number | null;
  passengerPaRatePer10000?: number | null;
  passengerPaMaxCsi?: number | null;
  pillionPaRatePer10000?: number | null;
  pillionPaMaxCsi?: number | null;
};

type InsurerLookup = {
  found: boolean;
  score: number | null;
  rule: RateRule | null;
  commissionFound: boolean;
  commissionScore: number | null;
  commission: CommissionRule | null;
  commissionStatus: string;
  commissionMessage: string;
};

type LookupResponse = {
  success: boolean;
  message?: string;
  query?: AnyRecord;
  commissionLookup?: AnyRecord;
  rates?: Partial<Record<InsurerKey, InsurerLookup>>;
};

type FormState = {
  vehicleType: VehicleType;
  registrationNumber: string;
  make: string;
  model: string;
  variant: string;
  fuel: string;
  cc: string;
  kw: string;
  registrationDate: string;
  age: string;
  state: string;
  zone: string;
  policyType: string;
  claimStatus: string;
  ncb: string;
  policyYear: string;
  firstYearTpOnly: boolean;
  channel: Channel;
  idv: string;
  odDiscount: string;
  includeImt23: boolean;
  includeImt47: boolean;
  addonPremium: string;
  tpPremium: string;
  paPremium: string;
  liabilityPremium: string;
};

interface AutoCalcInfo {
  autoIdv: number;
  exShowroom: number;
  depreciationPercent: number;
  tpPremium: number;
  tpSlab: string;
  tpDesc: string;
  autoNcb: number;
  tariffOdRate: number;
  imt23Premium: number;
  imt47Premium: number;
}

const INSURERS: Array<{ key: InsurerKey; name: string }> = [
  { key: "UIIC", name: "United India Insurance" },
  { key: "NIA", name: "New India Assurance" },
  { key: "NIC", name: "National Insurance" },
  { key: "OICL", name: "Oriental Insurance" },
];

const INITIAL_FORM: FormState = {
  vehicleType: "PRIVATE_CAR",
  registrationNumber: "",
  make: "",
  model: "",
  variant: "",
  fuel: "",
  cc: "",
  kw: "",
  registrationDate: "",
  age: "",
  state: "Kerala",
  zone: "B",
  policyType: "PACKAGE",
  claimStatus: "NO_CLAIM",
  ncb: "",
  policyYear: "",
  firstYearTpOnly: false,
  channel: "DIRECT_AGENT",
  idv: "",
  odDiscount: "",
  includeImt23: true,
  includeImt47: true,
  addonPremium: "0",
  tpPremium: "0",
  paPremium: "0",
  liabilityPremium: "0",
};

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */

function text(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatInr(val: number): string {
  const rounded = Math.round(val);
  const isNegative = rounded < 0;
  const abs = Math.abs(rounded).toString();
  if (abs.length <= 3) {
    return (isNegative ? "-" : "") + abs;
  }
  const lastThree = abs.slice(-3);
  const remaining = abs.slice(0, -3);
  const formattedRemaining = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return (isNegative ? "-" : "") + formattedRemaining + "," + lastThree;
}

function money(v: unknown): string {
  const n = num(v);
  return `₹${formatInr(n)}`;
}

function pct(v: unknown): string {
  return `${num(v).toFixed(2).replace(/\.00$/, "")}%`;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function calculateVehicleAge(registrationDate: string): string {
  if (!registrationDate) return "";
  const d = new Date(registrationDate);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  let years = now.getFullYear() - d.getFullYear();
  const beforeAnniversary =
    now.getMonth() < d.getMonth() ||
    (now.getMonth() === d.getMonth() && now.getDate() < d.getDate());
  if (beforeAnniversary) years -= 1;
  return String(Math.max(0, years));
}

function normalizeFuel(v: string): string {
  const x = v.toUpperCase();
  if (x.includes("DIESEL")) return "DIESEL";
  if (x.includes("PETROL")) return "PETROL";
  if (x.includes("CNG")) return "CNG";
  if (x.includes("LPG")) return "LPG";
  if (x.includes("ELECTRIC") || x === "EV" || x.includes("BEV")) return "ELECTRIC";
  if (x.includes("HYBRID") || x.includes("PHEV")) return "HYBRID";
  return x;
}

function normalizeDate(v: string): string {
  if (!v) return "";
  const direct = new Date(v);
  if (!Number.isNaN(direct.getTime())) return direct.toISOString().slice(0, 10);

  const m = v.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  if (!m) return "";
  const [, dd, mm, yyyy] = m;
  return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}

function firstNumber(rule: RateRule | null, keys: string[]): number {
  if (!rule) return 0;
  for (const key of keys) {
    const value = rule[key];
    if (value !== null && value !== undefined && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return 0;
}

/* -------------------------------------------------------------------------- */
/* MAIN MOTOR CALCULATOR COMPONENT                                            */
/* -------------------------------------------------------------------------- */

export default function MotorCalculatorPage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const [mode, setMode] = useState<Mode>("OLD_POLICY");
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [ocrBusy, setOcrBusy] = useState<string | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [lookup, setLookup] = useState<LookupResponse | null>(null);
  const [ocrData, setOcrData] = useState<AnyRecord | null>(null);
  const [rcFiles, setRcFiles] = useState<File[]>([]);
  const [policyFiles, setPolicyFiles] = useState<File[]>([]);
  const [autoCalc, setAutoCalc] = useState<AutoCalcInfo | null>(null);
  const [customDiscounts, setCustomDiscounts] = useState<Partial<Record<InsurerKey, number>>>({});

  const setField = useCallback(
    <K extends keyof FormState>(key: K, value: FormState[K]) => {
      setForm((old) => ({ ...old, [key]: value }));
    },
    []
  );

  // Reactive Statutory TP & vehicle tariff calculation whenever specs change
  useEffect(() => {
    if (!form.vehicleType) return;
    const tpResult = calculateStatutoryTpPremium(
      form.vehicleType,
      form.fuel,
      form.cc,
      form.kw
    );
    const idvResult = calculateAutoIdv(
      form.vehicleType,
      form.make,
      form.model,
      form.age
    );
    const tariffOd = getTariffBasicOdRate(
      form.vehicleType,
      form.cc,
      form.age,
      (form.zone as Zone) || "B"
    );
    const autoNcb = calculateNcbPercent(form.age, form.claimStatus);
    const currentIdv = num(form.idv) || idvResult.idv;
    const imt47Premium =
      form.vehicleType === "MISC_D_CEV" && form.includeImt47 && currentIdv > 0
        ? calculateImt47Premium(currentIdv)
        : 0;

    if (tpResult.tpPremium > 0) {
      setAutoCalc((prev) => ({
        autoIdv: prev?.autoIdv || idvResult.idv,
        exShowroom: prev?.exShowroom || idvResult.exShowroom,
        depreciationPercent: prev?.depreciationPercent || idvResult.depreciationPercent,
        autoNcb: prev?.autoNcb ?? autoNcb,
        tariffOdRate: prev?.tariffOdRate || tariffOd,
        tpPremium: tpResult.tpPremium,
        tpSlab: tpResult.slab,
        tpDesc: tpResult.description,
        imt23Premium: prev?.imt23Premium || 0,
        imt47Premium,
      }));

      // In TP_ONLY mode, or if tpPremium was 0 or empty, always populate with statutory tariff
      setForm((prev) => {
        if (
          (prev.policyType === "TP_ONLY" || !prev.tpPremium || prev.tpPremium === "0") &&
          prev.tpPremium !== String(tpResult.tpPremium)
        ) {
          return { ...prev, tpPremium: String(tpResult.tpPremium) };
        }
        return prev;
      });
    }
  }, [form.vehicleType, form.fuel, form.cc, form.kw, form.policyType, form.make, form.model, form.age, form.claimStatus, form.includeImt47, form.idv]);

  const selectMode = (next: Mode) => {
    setMode(next);
    setMessage("");

    const isTpOnly = next === "TP_ONLY";
    const isNew = next === "NEW_VEHICLE";

    const effectiveVehicleType = form.vehicleType || "PRIVATE_CAR";
    const effectiveCc =
      num(form.cc) > 0
        ? form.cc
        : effectiveVehicleType === "TWO_WHEELER"
        ? "125"
        : effectiveVehicleType === "MISC_D_CEV"
        ? "4400"
        : "1197";
    const effectiveFuel =
      form.fuel || (effectiveVehicleType === "MISC_D_CEV" ? "DIESEL" : "PETROL");

    const tpCalc = calculateStatutoryTpPremium(effectiveVehicleType, effectiveFuel, effectiveCc, form.kw);
    const resolvedTp =
      tpCalc.tpPremium > 0
        ? String(tpCalc.tpPremium)
        : num(form.tpPremium) > 0
        ? form.tpPremium
        : effectiveVehicleType === "TWO_WHEELER"
        ? "714"
        : effectiveVehicleType === "MISC_D_CEV"
        ? "7800"
        : "3416";

    const nextForm: FormState = {
      ...form,
      vehicleType: effectiveVehicleType,
      fuel: effectiveFuel,
      cc: effectiveCc,
      policyType: isTpOnly ? "TP_ONLY" : "PACKAGE",
      firstYearTpOnly: false,
      age: isNew ? "0" : form.age,
      ncb: isNew ? "0" : (isTpOnly ? "0" : (form.ncb === "0" && autoCalc?.autoNcb ? String(autoCalc.autoNcb) : form.ncb)),
      claimStatus: isNew ? "NO_CLAIM" : form.claimStatus,
      tpPremium: resolvedTp,
      idv: isTpOnly ? "0" : (form.idv === "0" && autoCalc?.autoIdv ? String(autoCalc.autoIdv) : form.idv),
      odDiscount: isTpOnly ? "0" : form.odDiscount,
      includeImt47: effectiveVehicleType === "MISC_D_CEV" ? true : form.includeImt47,
      paPremium: form.paPremium === "0" || !form.paPremium ? String(STATUTORY_CPA_PREMIUM) : form.paPremium,
      liabilityPremium: form.liabilityPremium === "0" || !form.liabilityPremium ? String(STATUTORY_PAID_DRIVER_PREMIUM) : form.liabilityPremium,
    };

    setForm(nextForm);

    if (tpCalc.tpPremium > 0) {
      setAutoCalc((prev) => ({
        autoIdv: prev?.autoIdv || 0,
        exShowroom: prev?.exShowroom || 0,
        depreciationPercent: prev?.depreciationPercent || 0,
        autoNcb: prev?.autoNcb ?? 0,
        tariffOdRate: prev?.tariffOdRate || 0,
        tpPremium: tpCalc.tpPremium,
        tpSlab: tpCalc.slab,
        tpDesc: tpCalc.description,
        imt23Premium: prev?.imt23Premium || 0,
        imt47Premium: effectiveVehicleType === "MISC_D_CEV" ? calculateImt47Premium(num(nextForm.idv)) : 0,
      }));
    }

    if (nextForm.vehicleType && (nextForm.cc || nextForm.kw) && nextForm.fuel) {
      fetchRates(nextForm);
    }
  };

  const handlePolicyTypeChange = (nextPolicyType: string) => {
    if (nextPolicyType === "TP_ONLY") {
      selectMode("TP_ONLY");
    } else {
      if (mode === "TP_ONLY") {
        setMode("OLD_POLICY");
      }
      const restoredIdv = form.idv === "0" && autoCalc?.autoIdv ? String(autoCalc.autoIdv) : form.idv;
      const restoredNcb = form.ncb === "0" && autoCalc?.autoNcb ? String(autoCalc.autoNcb) : form.ncb;
      const nextForm: FormState = {
        ...form,
        policyType: nextPolicyType,
        idv: restoredIdv,
        ncb: restoredNcb,
      };
      setForm(nextForm);
      if (nextForm.vehicleType && (nextForm.cc || nextForm.kw) && nextForm.fuel) {
        fetchRates(nextForm);
      }
    }
  };

  const directValue = (data: AnyRecord, keys: string[]): string => {
    for (const key of keys) {
      const value = data[key];
      if (value !== null && value !== undefined && String(value).trim()) {
        return String(value).trim();
      }
    }
    return "";
  };

  const mergeDocumentPages = (items: AnyRecord[]): AnyRecord => {
    const merged: AnyRecord = {};
    for (const item of items) {
      for (const [key, value] of Object.entries(item)) {
        if (value === null || value === undefined || value === "") continue;
        if (merged[key] === null || merged[key] === undefined || merged[key] === "") {
          merged[key] = value;
        }
      }
    }
    return merged;
  };

  const plausibleMake = (value: string): string => {
    const v = value.trim();
    if (!v) return "";
    const compact = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (/^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}$/.test(compact)) return "";
    if (["AUTHORITY", "REGISTERINGAUTHORITY", "REGISTRATIONAUTHORITY"].includes(compact)) return "";
    return v;
  };

  const plausibleVariant = (value: string): string => {
    const v = value.trim();
    if (!v) return "";
    const upper = v.toUpperCase();
    if (["AUTHORITY", "RTO", "INSURED", "OWNER", "VEHICLE"].includes(upper)) return "";
    return v;
  };

  const addDocuments = (event: ChangeEvent<HTMLInputElement>, kind: "RC" | "OLD_POLICY") => {
    const incomingFiles = Array.from(event.target.files || []);
    event.target.value = "";
    if (!incomingFiles.length) return;
    const update = (old: File[]) => {
      const combined = [...old];
      for (const file of incomingFiles) {
        if (!combined.some((x) => x.name === file.name && x.size === file.size && x.lastModified === file.lastModified)) combined.push(file);
      }
      return combined;
    };
    if (kind === "RC") setRcFiles(update); else setPolicyFiles(update);
    setLookup(null);
    setMessage("");
  };

  const removeDocument = (kind: "RC" | "OLD_POLICY", index: number) => {
    if (kind === "RC") setRcFiles((old) => old.filter((_, i) => i !== index));
    else setPolicyFiles((old) => old.filter((_, i) => i !== index));
  };

  const readSingleFile = async (file: File, documentType: "RC" | "OLD_POLICY"): Promise<AnyRecord> => {
    const body = new FormData();
    body.append("file", file, file.name);
    body.append("documentType", documentType);
    const response = await fetch("/api/policy-autofill", { method: "POST", body, cache: "no-store" });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.success) throw new Error(payload?.message || `Unable to read ${file.name}.`);
    return (payload.data || {}) as AnyRecord;
  };

  /**
   * Fetch PSU Rates and Commission Rules
   * Supports an optional formState parameter for immediate reactive lookup
   */
  const fetchRates = async (targetForm?: FormState) => {
    const currentForm = targetForm || form;
    setMessage("");

    if (!currentForm.vehicleType) {
      setMessage("Please select vehicle type.");
      return;
    }

    if (!currentForm.age && mode !== "NEW_VEHICLE" && currentForm.policyType !== "TP_ONLY") {
      setMessage("Please enter vehicle age or registration date.");
      return;
    }

    if (!currentForm.fuel) {
      setMessage("Fuel could not be confirmed. Please select or verify fuel before fetching rates.");
      return;
    }

    if (currentForm.fuel !== "ELECTRIC" && !currentForm.cc) {
      setMessage("Engine CC could not be confirmed. Please verify and enter CC before fetching rates.");
      return;
    }

    if (currentForm.fuel === "ELECTRIC" && !currentForm.kw) {
      setMessage("Motor kW could not be confirmed. Please verify and enter kW before fetching rates.");
      return;
    }

    setLookupBusy(true);

    try {
      const q = new URLSearchParams();
      q.set("vehicleType", currentForm.vehicleType);
      q.set("make", currentForm.make);
      q.set("model", currentForm.model);
      q.set("variant", currentForm.variant);
      q.set("fuel", currentForm.fuel);
      if (currentForm.cc) q.set("cc", currentForm.cc);
      if (currentForm.kw) q.set("kw", currentForm.kw);
      q.set("age", mode === "NEW_VEHICLE" ? "0" : currentForm.age);
      q.set("zone", currentForm.zone || "B");
      q.set("policyType", currentForm.policyType);
      q.set("claimStatus", currentForm.claimStatus);
      if (currentForm.ncb !== "") q.set("ncb", currentForm.ncb);
      q.set("state", currentForm.state || "Kerala");
      q.set("channel", currentForm.channel);
      if (currentForm.policyYear) q.set("policyYear", currentForm.policyYear);
      q.set("firstYearTpOnly", String(currentForm.firstYearTpOnly));
      q.set("quoteDate", today());

      const response = await fetch(`/api/motor-rates/lookup?${q.toString()}`, {
        method: "GET",
        cache: "no-store",
      });

      const payload = (await response.json().catch(() => null)) as LookupResponse | null;

      if (!response.ok || !payload?.success) {
        throw new Error(payload?.message || "Unable to fetch motor rates.");
      }

      setLookup(payload);

      // If database rule specifies recommended IDV and user hasn't overridden it, apply it
      const firstRecommended = INSURERS.map(
        ({ key }) => payload.rates?.[key]?.rule?.recommendedIdv
      ).find((v) => v !== null && v !== undefined && Number(v) > 0);

      if (firstRecommended && (!currentForm.idv || currentForm.idv === "0")) {
        setField("idv", String(firstRecommended));
      }

      setMessage("✓ Rate Master & Verified Commission Master lookup completed successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to fetch motor rates.");
    } finally {
      setLookupBusy(false);
    }
  };

  /**
   * Main Document Extraction & Premium/Discount Auto-Calculator Module
   */
  const readSelectedDocuments = async () => {
    const jobs = [
      ...rcFiles.map((file) => ({ file, type: "RC" as const })),
      ...(mode === "OLD_POLICY" ? policyFiles.map((file) => ({ file, type: "OLD_POLICY" as const })) : []),
    ];

    if (!jobs.length) {
      setMessage("Please add at least one RC or policy document.");
      return;
    }

    setOcrBusy("MULTI");
    setMessage("");
    setLookup(null);

    const successful: Array<{ fileName: string; documentType: "RC" | "OLD_POLICY"; data: AnyRecord }> = [];
    const failed: string[] = [];

    try {
      for (const job of jobs) {
        try {
          const data = await readSingleFile(job.file, job.type);
          successful.push({ fileName: job.file.name, documentType: job.type, data });
        } catch (error) {
          failed.push(`${job.file.name}: ${error instanceof Error ? error.message : "Unable to read."}`);
        }
      }

      if (!successful.length) {
        setMessage(`No document could be read. ${failed.join(" | ")}`);
        return;
      }

      const rcData = mergeDocumentPages(
        successful.filter((item) => item.documentType === "RC").map((item) => item.data)
      );
      const policyData = mergeDocumentPages(
        successful.filter((item) => item.documentType === "OLD_POLICY").map((item) => item.data)
      );

      // 1. EXTRACT VEHICLE FACTS FROM RC (AUTHORITATIVE)
      const regNo = directValue(rcData, ["vehicleRegistrationNumber", "registrationNumber", "registrationNo", "regNo"]);
      const make = plausibleMake(directValue(rcData, ["vehicleMake", "make", "manufacturer"]));
      const model = directValue(rcData, ["vehicleModel", "model"]);
      const variant = plausibleVariant(directValue(rcData, ["vehicleVariant", "variant"]));
      const fuelRaw = directValue(rcData, ["fuelType", "fuel"]);
      const cc = directValue(rcData, ["engineCc", "cc", "cubicCapacity", "engineCapacity"]);
      const kw = directValue(rcData, ["motorKw", "kw", "kilowatt", "powerKw"]);
      const regDate = normalizeDate(directValue(rcData, ["registrationDate", "regDate", "dateOfRegistration"]));
      const vehicleClass = directValue(rcData, ["motorVehicleClass", "vehicleType"]);

      // 2. EXTRACT PREVIOUS POLICY DETAILS (FALLBACK & POLICY SPECIFIC)
      const policyRegNo = directValue(policyData, ["vehicleRegistrationNumber", "registrationNumber", "registrationNo", "regNo"]);
      const policyMake = plausibleMake(directValue(policyData, ["vehicleMake", "make", "manufacturer"]));
      const policyModel = directValue(policyData, ["vehicleModel", "model"]);
      const policyVariant = plausibleVariant(directValue(policyData, ["vehicleVariant", "variant"]));
      const policyFuelRaw = directValue(policyData, ["fuelType", "fuel"]);
      const policyCcRaw = directValue(policyData, ["engineCc", "cc", "cubicCapacity", "engineCapacity"]);
      const policyKwRaw = directValue(policyData, ["motorKw", "kw", "kilowatt", "powerKw"]);
      const policyNcbRaw = directValue(policyData, ["vehicleNcbPercent", "ncb", "ncbPercent", "noClaimBonus"]);
      const policyCover = directValue(policyData, ["motorCoverType", "coverType", "policyCover"]);
      const policyIdv = directValue(policyData, ["vehicleIdv", "idv", "insuredDeclaredValue"]);
      const policyTotalTp = directValue(policyData, ["totalTpPremium", "basicTpPremium"]);
      const policyPa = directValue(policyData, ["ownerDriverPaPremium"]);
      const policyLiability = directValue(policyData, ["paidDriverPremium"]);

      // Unified vehicle fields
      const isCev =
        /EXCAVATOR|JCB|BACKHOE|LOADER|CEV|CONSTRUCTION|MISC|SPECIAL TYPE|KOMATSU|HITACHI|CATERPILLAR|SANY|KOBELCO|EARTHMOVING/i.test(
          `${vehicleClass} ${make} ${model} ${variant} ${policyMake} ${policyModel}`
        );

      const finalVehicleType: VehicleType =
        vehicleClass === "TWO_WHEELER"
          ? "TWO_WHEELER"
          : isCev
          ? "MISC_D_CEV"
          : form.vehicleType;
      const finalRegistration = regNo || policyRegNo || form.registrationNumber;
      const finalMake = make || policyMake || form.make;
      const finalModel = model || policyModel || form.model;
      const finalVariant = variant || policyVariant || form.variant;
      const finalFuel = fuelRaw ? normalizeFuel(fuelRaw) : policyFuelRaw ? normalizeFuel(policyFuelRaw) : form.fuel;
      const finalCc = cc || policyCcRaw || form.cc;
      const finalKw = kw || policyKwRaw || form.kw;
      const finalRegDate = regDate || form.registrationDate;
      const finalAge = finalRegDate ? calculateVehicleAge(finalRegDate) : form.age;

      // 3. STATUTORY IRDAI THIRD PARTY (TP) AUTO-CALCULATION
      const statutoryTpResult = calculateStatutoryTpPremium(
        finalVehicleType,
        finalFuel,
        finalCc,
        finalKw
      );

      const safePolicyTp = num(policyTotalTp) >= 50 ? String(num(policyTotalTp)) : "";
      const finalTpPremium =
        mode === "TP_ONLY"
          ? (statutoryTpResult.tpPremium > 0 ? String(statutoryTpResult.tpPremium) : (safePolicyTp || form.tpPremium))
          : (safePolicyTp || (statutoryTpResult.tpPremium > 0 ? String(statutoryTpResult.tpPremium) : form.tpPremium));

      // 4. INTELLIGENT IDV AUTO-CALCULATION & DEPRECIATION
      const policyIdvNum = num(policyIdv);
      const safePolicyIdv =
        policyIdvNum >= 5000 && !(policyIdvNum >= 1900 && policyIdvNum <= 2100)
          ? String(policyIdvNum)
          : "";

      const autoIdvEstimate = calculateAutoIdv(
        finalVehicleType,
        finalMake,
        finalModel,
        finalAge
      );

      const finalIdv = safePolicyIdv || (autoIdvEstimate.idv > 0 ? String(autoIdvEstimate.idv) : form.idv);

      // 5. NO CLAIM BONUS (NCB) AUTO-CALCULATION
      const autoNcbValue = calculateNcbPercent(finalAge, form.claimStatus);
      const finalNcb = policyNcbRaw
        ? String(num(policyNcbRaw.replace("%", "")))
        : form.ncb !== ""
          ? form.ncb
          : String(autoNcbValue);

      // 6. COMPULSORY PA & LIABILITY TARIFFS
      const safePa = num(policyPa) >= 100 ? String(num(policyPa)) : String(STATUTORY_CPA_PREMIUM);
      const safeLiability = policyLiability ? String(num(policyLiability)) : String(STATUTORY_PAID_DRIVER_PREMIUM);

      // 7. IMT TARIFF OD RATE
      const tariffOdRate = getTariffBasicOdRate(
        finalVehicleType,
        finalCc,
        finalAge,
        (form.zone as Zone) || "B"
      );

      const basicOdEstimated =
        autoIdvEstimate.idv > 0 && tariffOdRate > 0
          ? (autoIdvEstimate.idv * tariffOdRate) / 100
          : 0;

      const imt23Calculated =
        finalVehicleType === "MISC_D_CEV" && basicOdEstimated > 0
          ? calculateImt23Premium(basicOdEstimated)
          : 0;

      const imt47Calculated =
        finalVehicleType === "MISC_D_CEV" && autoIdvEstimate.idv > 0
          ? calculateImt47Premium(autoIdvEstimate.idv)
          : 0;

      // Store Auto-Calculation Breakdown Summary
      setAutoCalc({
        autoIdv: autoIdvEstimate.idv,
        exShowroom: autoIdvEstimate.exShowroom,
        depreciationPercent: autoIdvEstimate.depreciationPercent,
        tpPremium: statutoryTpResult.tpPremium,
        tpSlab: statutoryTpResult.slab,
        tpDesc: statutoryTpResult.description,
        autoNcb: autoNcbValue,
        tariffOdRate,
        imt23Premium: imt23Calculated,
        imt47Premium: imt47Calculated,
      });

      // Assemble Next Form State
      const isTpMode =
        mode === "TP_ONLY" ||
        policyCover.toUpperCase().includes("THIRD") ||
        policyCover.toUpperCase().includes("TP_ONLY");

      const nextForm: FormState = {
        ...form,
        vehicleType: finalVehicleType,
        includeImt23: finalVehicleType === "MISC_D_CEV" ? true : form.includeImt23,
        includeImt47: finalVehicleType === "MISC_D_CEV" ? true : form.includeImt47,
        registrationNumber: finalRegistration,
        make: finalMake,
        model: finalModel,
        variant: finalVariant,
        fuel: finalFuel,
        cc: finalCc,
        kw: finalKw,
        registrationDate: finalRegDate,
        age: finalAge,
        policyType:
          isTpMode
            ? "TP_ONLY"
            : policyCover.toUpperCase().includes("STANDALONE") || policyCover.toUpperCase().includes("OD_ONLY")
              ? "OD_ONLY"
              : form.policyType,
        ncb: isTpMode ? "0" : finalNcb,
        idv: isTpMode ? "0" : finalIdv,
        odDiscount: isTpMode ? "0" : form.odDiscount,
        tpPremium: finalTpPremium,
        paPremium: safePa,
        liabilityPremium: safeLiability,
      };

      setForm(nextForm);
      setOcrData({ documents: successful, mergedRc: rcData, mergedPolicy: policyData });

      // 8. AUTOMATICALLY TRIGGER RATE & COMMISSION LOOKUP IMMEDIATELY
      await fetchRates(nextForm);

      const okMsg = `✓ Read ${successful.length} document${successful.length === 1 ? "" : "s"}. Premium, statutory TP & DTD discounts auto-calculated.`;
      setMessage(failed.length ? `${okMsg} (${failed.join(" | ")})` : okMsg);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error processing documents.");
    } finally {
      setOcrBusy(null);
    }
  };

  /**
   * Calculated Results for all 4 PSU Insurers
   */
  const results = useMemo(() => {
    return INSURERS.map(({ key, name }) => {
      const item = lookup?.rates?.[key];
      const rule = item?.rule ?? null;
      const commission = item?.commission ?? null;
      const psuDef = getPsuDefaults(form.vehicleType)[key];

      // IDV: Selected form IDV -> Rule recommended IDV -> Auto-calculated IDV estimate
      const idv = num(form.idv || rule?.recommendedIdv || (autoCalc?.autoIdv ?? 0));

      // OD Rate: Rule override -> IMT Tariff rate
      const tariffOdRate = getTariffBasicOdRate(
        form.vehicleType,
        form.cc,
        form.age,
        (form.zone as Zone) || "B"
      );
      const odRate =
        firstNumber(rule, ["odRateOverride", "odRate", "basicOdRate", "ownDamageRate"]) ||
        tariffOdRate;

      // DTD Discount: Individual insurer custom -> Form global override -> Rule standard -> PSU default
      const dtd = num(
        customDiscounts[key] ??
          (form.odDiscount ? form.odDiscount : (rule?.standardDtd ?? psuDef.standardDtd))
      );

      // NCB %
      const ncb = num(form.ncb);

      // 1. Basic Own Damage
      const basicOd = idv > 0 && odRate > 0 ? (idv * odRate) / 100 : 0;

      // 2. DTD Discount Amount
      const dtdDiscountAmount = (basicOd * Math.min(100, Math.max(0, dtd))) / 100;
      const odAfterDtd = Math.max(0, basicOd - dtdDiscountAmount);

      // 3. IMT-23 (Lamps, Tyres, Tubes - 3% of Basic OD)
      const isCev = form.vehicleType === "MISC_D_CEV";
      const imt23 =
        form.policyType === "TP_ONLY"
          ? 0
          : isCev && form.includeImt23 && basicOd > 0
          ? calculateImt23Premium(basicOd)
          : 0;

      // 4. IMT-47 Overturning Risk Cover (Excavator / JCB / Mobile Plant - 0.50% of IDV)
      const imt47 =
        form.policyType === "TP_ONLY"
          ? 0
          : isCev && form.includeImt47 && idv > 0
          ? calculateImt47Premium(idv)
          : 0;

      // 5. NCB Discount Amount & Net OD (A)
      // In India Motor Tariff for Class D / MISC-D Commercial Vehicles (e.g. DUCO INSURE quote):
      // NCB is computed on (OD after DTD + IMT 23 + Overturning cover)
      let ncbDiscountAmount = 0;
      let odPremium = 0;

      if (form.policyType === "TP_ONLY") {
        ncbDiscountAmount = 0;
        odPremium = 0;
      } else if (isCev) {
        const ncbBase = odAfterDtd + imt23 + imt47;
        ncbDiscountAmount = (ncbBase * Math.min(50, Math.max(0, ncb))) / 100;
        odPremium = Math.round(Math.max(0, ncbBase - ncbDiscountAmount));
      } else {
        ncbDiscountAmount = (odAfterDtd * Math.min(50, Math.max(0, ncb))) / 100;
        odPremium = Math.round(Math.max(0, odAfterDtd - ncbDiscountAmount)) + imt23 + imt47;
      }
      const totalOdSavings = dtdDiscountAmount + ncbDiscountAmount;

      // 6. Other Covers (Liability / TP)
      const addon = form.policyType === "TP_ONLY" ? 0 : num(form.addonPremium);
      const tp =
        num(form.tpPremium) ||
        (autoCalc?.tpPremium ?? 0) ||
        calculateStatutoryTpPremium(form.vehicleType, form.fuel, form.cc, form.kw).tpPremium;
      const pa =
        num(form.paPremium) ||
        firstNumber(rule, ["paPremium"]) ||
        STATUTORY_CPA_PREMIUM;
      const liability =
        num(form.liabilityPremium) ||
        firstNumber(rule, ["llPaidDriverPremium"]) ||
        STATUTORY_PAID_DRIVER_PREMIUM;
      const netTp = tp + pa + liability;

      // 7. Total Net Premium & Split GST (9% CGST + 9% SGST)
      const netPremium = odPremium + addon + netTp;
      const cgst = Math.round(netPremium * 0.09);
      const sgst = Math.round(netPremium * 0.09);
      const gst = cgst + sgst;
      const grossPremium = netPremium + gst;

      // 8. Agent Commission
      const tpCommRate = num(commission?.tpCommission) || 2.5;
      const odCommRate = num(commission?.odCommission) || 15.0;
      const addonCommRate = num(commission?.addonCommission) || 15.0;
      const paCommRate = num(commission?.paCommission) || 15.0;
      const netCommRate = num(commission?.netPremiumCommission) || 0;
      const rewardRate = num(commission?.rewardPercent) || (form.channel === "DIRECT_AGENT" ? 1.0 : 0.5);
      const tdsRate = num(commission?.tdsPercent) || 5.0;

      const tpCommission = (tp * tpCommRate) / 100;
      const odCommission = (odPremium * odCommRate) / 100;
      const addonCommission = (addon * addonCommRate) / 100;
      const paCommission = (pa * paCommRate) / 100;
      const netPremiumCommission = (netPremium * netCommRate) / 100;
      const reward = (netPremium * rewardRate) / 100;

      const grossCommission =
        tpCommission +
        odCommission +
        addonCommission +
        paCommission +
        netPremiumCommission +
        reward;

      const tds = (grossCommission * tdsRate) / 100;
      const commissionAfterTds = Math.max(0, grossCommission - tds);

      return {
        key,
        name,
        psuDef,
        item,
        rule,
        commission,
        idv,
        odRate,
        dtd,
        ncb,
        basicOd,
        dtdDiscountAmount,
        ncbDiscountAmount,
        totalOdSavings,
        odPremium,
        imt23,
        imt47,
        tp,
        pa,
        liability,
        netTp,
        addon,
        netPremium,
        cgst,
        sgst,
        gst,
        grossPremium,
        tpCommRate,
        odCommRate,
        addonCommRate,
        paCommRate,
        netCommRate,
        rewardRate,
        tdsRate,
        tpCommissionAmount: tpCommission,
        odCommissionAmount: odCommission,
        addonCommissionAmount: addonCommission,
        paCommissionAmount: paCommission,
        netPremiumCommissionAmount: netPremiumCommission,
        rewardAmount: reward,
        grossCommission,
        tds,
        commissionAfterTds,
      };
    });
  }, [lookup, form, autoCalc, customDiscounts]);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 pb-16" suppressHydrationWarning>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* HEADER */}
        <div className="mb-6 flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-2 py-0.5 text-xs font-bold text-white uppercase tracking-wider">
                Agents India
              </span>
              <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                Auto-Calculator Enabled
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">Motor Premium & Discount Auto-Calculator</h1>
            <p className="mt-1 text-sm text-slate-500">
              Instant statutory IRDAI Third-Party (TP) rate, IMT tariff OD, automatic IDV depreciation, and PSU DTD discount comparison upon RC upload.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/agent/motor/manual"
              className="inline-flex h-10 items-center justify-center rounded-xl bg-blue-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-blue-700 transition"
            >
              📝 Switch to Manual Calculator (No OCR)
            </Link>
            <Link
              href="/agent/dashboard"
              className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-50 transition"
            >
              ← Dashboard
            </Link>
          </div>
        </div>

        {/* QUOTATION MODE SWITCHER */}
        <section className="mb-6 grid gap-3 md:grid-cols-3">
          <ModeButton
            active={mode === "OLD_POLICY"}
            title="Old Policy Available"
            subtitle="Read RC + previous policy. Full auto-fill & renewal comparison."
            onClick={() => selectMode("OLD_POLICY")}
          />
          <ModeButton
            active={mode === "TP_ONLY"}
            title="No Old Policy — TP Only"
            subtitle="Instant statutory IRDAI TP tariff quoting from RC."
            onClick={() => selectMode("TP_ONLY")}
          />
          <ModeButton
            active={mode === "NEW_VEHICLE"}
            title="New Vehicle"
            subtitle="Brand new registration / zero-depreciation first-year quotation."
            onClick={() => selectMode("NEW_VEHICLE")}
          />
        </section>

        {/* 1. DOCUMENT UPLOAD SECTION */}
        <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="mb-4">
            <h2 className="text-lg font-bold">1. Upload Vehicle Registration Certificate (RC)</h2>
            <p className="text-sm text-slate-500">
              Upload your RC (photo or PDF). The auto-calculator will immediately extract vehicle facts, determine statutory TP tariff, estimate IDV with IRDAI depreciation, and compute PSU discount rates.
            </p>
          </div>
          <div className={`grid gap-4 ${mode === "OLD_POLICY" ? "lg:grid-cols-2" : ""}`}>
            <MultiDocumentBox
              title="RC Documents"
              buttonLabel="+ Add RC Document(s)"
              files={rcFiles}
              disabled={Boolean(ocrBusy)}
              onAdd={(e) => addDocuments(e, "RC")}
              onRemove={(i) => removeDocument("RC", i)}
            />
            {mode === "OLD_POLICY" && (
              <MultiDocumentBox
                title="Previous Policy Documents (Optional)"
                buttonLabel="+ Add Policy Document(s)"
                files={policyFiles}
                disabled={Boolean(ocrBusy)}
                onAdd={(e) => addDocuments(e, "OLD_POLICY")}
                onRemove={(i) => removeDocument("OLD_POLICY", i)}
              />
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={readSelectedDocuments}
              disabled={Boolean(ocrBusy) || (rcFiles.length === 0 && (mode !== "OLD_POLICY" || policyFiles.length === 0))}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-blue-500/20 hover:from-blue-700 hover:to-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 transition"
            >
              {ocrBusy === "MULTI" ? (
                <>
                  <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Reading RC & Auto-Calculating...
                </>
              ) : (
                <>⚡ Read RC & Auto-Calculate Premium</>
              )}
            </button>
            {(rcFiles.length > 0 || policyFiles.length > 0) && (
              <span className="text-sm text-slate-500">
                {rcFiles.length} RC file{rcFiles.length === 1 ? "" : "s"}
                {mode === "OLD_POLICY" ? ` • ${policyFiles.length} policy file${policyFiles.length === 1 ? "" : "s"}` : ""}
              </span>
            )}
          </div>
        </section>

        {/* AUTO-CALCULATION HIGHLIGHT BANNER */}
        {autoCalc && (
          <section className="mb-6 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50/70 to-indigo-50/60 p-5 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1 text-xs font-bold text-white">
                  ⚡ Auto-Calculated from RC
                </span>
                <h3 className="mt-2 text-base font-bold text-slate-900">
                  {form.make} {form.model} {form.variant} {form.registrationNumber ? `(${form.registrationNumber})` : ""}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {form.fuel} • {form.cc ? `${form.cc} CC` : `${form.kw} kW`} • Age: {form.age || "0"} Year{Number(form.age) === 1 ? "" : "s"}
                </p>
              </div>

              <div className={`grid grid-cols-2 gap-3 ${form.vehicleType === "MISC_D_CEV" ? "sm:grid-cols-6" : "sm:grid-cols-4"}`}>
                <div className="rounded-xl bg-white p-3 shadow-xs ring-1 ring-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500">Statutory IRDAI TP</div>
                  <div className="text-sm font-bold text-emerald-700">{money(autoCalc.tpPremium)}</div>
                  <div className="text-[10px] text-slate-400">{autoCalc.tpSlab}</div>
                </div>

                <div className="rounded-xl bg-white p-3 shadow-xs ring-1 ring-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500">Estimated IDV</div>
                  <div className="text-sm font-bold text-blue-700">{money(autoCalc.autoIdv)}</div>
                  <div className="text-[10px] text-slate-400">{autoCalc.depreciationPercent}% Depreciation</div>
                </div>

                <div className="rounded-xl bg-white p-3 shadow-xs ring-1 ring-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500">IMT OD Tariff</div>
                  <div className="text-sm font-bold text-slate-800">{pct(autoCalc.tariffOdRate)}</div>
                  <div className="text-[10px] text-slate-400">Zone {form.zone || "B"}</div>
                </div>

                <div className="rounded-xl bg-white p-3 shadow-xs ring-1 ring-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500">Auto NCB</div>
                  <div className="text-sm font-bold text-purple-700">{pct(autoCalc.autoNcb)}</div>
                  <div className="text-[10px] text-slate-400">Claim-Free Bonus</div>
                </div>

                {form.vehicleType === "MISC_D_CEV" && (
                  <>
                    <div className="rounded-xl bg-white p-3 shadow-xs ring-1 ring-slate-200">
                      <div className="text-[11px] font-semibold text-slate-500">IMT-23 Cover</div>
                      <div className="text-sm font-bold text-indigo-700">
                        {form.includeImt23 ? money(autoCalc.imt23Premium) : "Excluded"}
                      </div>
                      <div className="text-[10px] text-slate-400">3.0% of Basic OD</div>
                    </div>

                    <div className="rounded-xl bg-white p-3 shadow-xs ring-1 ring-slate-200">
                      <div className="text-[11px] font-semibold text-slate-500">IMT-47 Overturn</div>
                      <div className="text-sm font-bold text-blue-700">
                        {form.includeImt47 ? money(autoCalc.imt47Premium) : "Excluded"}
                      </div>
                      <div className="text-[10px] text-slate-400">0.50% of IDV</div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 2. VEHICLE & POLICY DETAILS */}
        <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">2. Vehicle & Policy Details</h2>
            <span className="text-xs text-slate-500">All fields auto-filled from RC • Editable if required</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <SelectField
              label="Vehicle Type"
              value={form.vehicleType}
              onChange={(v) => {
                const val = v as VehicleType;
                setField("vehicleType", val);
                if (val === "MISC_D_CEV") {
                  setField("includeImt47", true);
                  setField("includeImt23", true);
                  if (!form.fuel) setField("fuel", "DIESEL");
                  if (!form.tpPremium || form.tpPremium === "0" || form.tpPremium === "714" || form.tpPremium === "3416" || form.tpPremium === "7800") {
                    setField("tpPremium", "7267");
                  }
                  if (!form.liabilityPremium || form.liabilityPremium === "0") {
                    setField("liabilityPremium", "50");
                  }
                  if (!form.paPremium || form.paPremium === "0") {
                    setField("paPremium", "275");
                  }
                }
              }}
              options={[
                ["PRIVATE_CAR", "Private Car"],
                ["TWO_WHEELER", "Two Wheeler"],
                ["MISC_D_CEV", "Excavator / JCB / CEV (MISC-D)"],
              ]}
            />
            <InputField
              label="Registration Number"
              value={form.registrationNumber}
              onChange={(v) => setField("registrationNumber", v.toUpperCase())}
              placeholder="KL07CB1234"
            />
            <InputField label="Make" value={form.make} onChange={(v) => setField("make", v)} />
            <InputField label="Model" value={form.model} onChange={(v) => setField("model", v)} />
            <InputField label="Variant" value={form.variant} onChange={(v) => setField("variant", v)} />

            <SelectField
              label="Fuel"
              value={form.fuel}
              onChange={(v) => setField("fuel", v)}
              options={[
                ["", "Select / confirm fuel"],
                ["PETROL", "Petrol"],
                ["DIESEL", "Diesel"],
                ["CNG", "CNG"],
                ["LPG", "LPG"],
                ["ELECTRIC", "Electric"],
                ["HYBRID", "Hybrid"],
              ]}
            />

            <InputField label="CC" type="number" value={form.cc} onChange={(v) => setField("cc", v)} />
            <InputField label="kW (EV/Hybrid)" type="number" value={form.kw} onChange={(v) => setField("kw", v)} />

            <InputField
              label="Registration Date"
              type="date"
              value={form.registrationDate}
              onChange={(v) => {
                setField("registrationDate", v);
                const newAge = calculateVehicleAge(v);
                setField("age", newAge);
                if (form.claimStatus !== "CLAIM") {
                  setField("ncb", String(calculateNcbPercent(newAge)));
                }
              }}
            />
            <InputField label="Vehicle Age" type="number" value={form.age} onChange={(v) => setField("age", v)} />
            <InputField label="State" value={form.state} onChange={(v) => setField("state", v)} />
            <InputField label="Zone" value={form.zone} onChange={(v) => setField("zone", v.toUpperCase())} placeholder="A / B" />

            <SelectField
              label="Policy Type"
              value={form.policyType}
              onChange={handlePolicyTypeChange}
              options={[
                ["PACKAGE", "Package (Comprehensive)"],
                ["TP_ONLY", "Third Party Only"],
                ["OD_ONLY", "Standalone OD"],
              ]}
            />

            <SelectField
              label="Claim Status"
              value={form.claimStatus}
              onChange={(v) => {
                setField("claimStatus", v);
                if (v === "CLAIM") {
                  setField("ncb", "0");
                } else if (v === "NO_CLAIM" && form.age) {
                  setField("ncb", String(calculateNcbPercent(form.age)));
                }
              }}
              options={[
                ["NO_CLAIM", "No Claim (Eligible for NCB)"],
                ["CLAIM", "Claim Lodged (0% NCB)"],
              ]}
            />

            <InputField
              label="NCB % (No Claim Bonus)"
              type="number"
              value={form.policyType === "TP_ONLY" ? "0" : form.ncb}
              disabled={form.policyType === "TP_ONLY"}
              placeholder={form.policyType === "TP_ONLY" ? "0 (N/A for TP)" : "20, 25, 35, 45, 50"}
              onChange={(v) => setField("ncb", v)}
            />

            <SelectField
              label="Commission Channel"
              value={form.channel}
              onChange={(v) => setField("channel", v as Channel)}
              options={[
                ["DIRECT_AGENT", "Direct Agent"],
                ["PORTAL_AGENT", "Portal Agent"],
              ]}
            />
          </div>
        </section>

        {/* 3. PREMIUM & DISCOUNT INPUTS */}
        <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">3. Premium & Discount Parameters</h2>
            <span className="text-xs text-slate-500">Auto-calculated • Tweak to recalculate live across all PSUs</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div>
              <InputField
                label="IDV ₹ (Vehicle Value)"
                type="number"
                value={form.policyType === "TP_ONLY" ? "0" : form.idv}
                disabled={form.policyType === "TP_ONLY"}
                placeholder={form.policyType === "TP_ONLY" ? "N/A for TP-Only" : "Enter IDV"}
                onChange={(v) => setField("idv", v)}
              />
              {form.policyType !== "TP_ONLY" && num(form.idv) > 0 && (
                <div className="mt-1.5">
                  <input
                    type="range"
                    min={Math.max(10000, Math.round((num(autoCalc?.autoIdv) || num(form.idv)) * 0.5))}
                    max={Math.round((num(autoCalc?.autoIdv) || num(form.idv)) * 1.5)}
                    step={num(form.idv) >= 1000000 ? 10000 : 5000}
                    value={num(form.idv)}
                    onChange={(e) => setField("idv", e.target.value)}
                    className="w-full h-1.5 bg-blue-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                  <div className="flex items-center justify-between text-[10px] text-slate-500 font-semibold mt-0.5">
                    <button
                      type="button"
                      onClick={() => setField("idv", String(Math.round(num(form.idv) * 0.9)))}
                      className="hover:text-blue-600 font-bold"
                    >
                      -10%
                    </button>
                    <span>IDV Range Slider</span>
                    <button
                      type="button"
                      onClick={() => setField("idv", String(Math.round(num(form.idv) * 1.1)))}
                      className="hover:text-blue-600 font-bold"
                    >
                      +10%
                    </button>
                  </div>
                </div>
              )}
            </div>
            <InputField
              label="Global DTD Discount %"
              type="number"
              value={form.policyType === "TP_ONLY" ? "0" : form.odDiscount}
              disabled={form.policyType === "TP_ONLY"}
              placeholder={form.policyType === "TP_ONLY" ? "N/A for TP-Only" : "Leave blank for PSU defaults"}
              onChange={(v) => setField("odDiscount", v)}
            />
            <div>
              <InputField
                label="Statutory TP ₹"
                type="number"
                value={form.tpPremium}
                onChange={(v) => setField("tpPremium", v)}
              />
              <div className="mt-1 flex flex-wrap items-center gap-1">
                {form.vehicleType === "MISC_D_CEV" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setField("tpPremium", "7267");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800 hover:bg-blue-200 transition"
                    >
                      Base TP (₹7,267)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setField("tpPremium", "7267");
                        setField("liabilityPremium", "50");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-blue-100 text-slate-700 transition"
                    >
                      TP + Driver (₹7,317)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setField("tpPremium", "7267");
                        setField("paPremium", "275");
                        setField("liabilityPremium", "50");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition"
                    >
                      Comp. TP + CPA + Driver (₹7,592)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setField("tpPremium", "7267");
                        setField("liabilityPremium", "100");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-blue-100 text-slate-700 transition"
                    >
                      TP + Driver + Cleaner (₹7,367)
                    </button>
                  </>
                ) : form.vehicleType === "TWO_WHEELER" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setField("cc", "70");
                        setField("tpPremium", "538");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-emerald-100 text-slate-700 transition"
                    >
                      ≤75cc (₹538)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setField("cc", "125");
                        setField("tpPremium", "714");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition"
                    >
                      75-150cc (₹714)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setField("cc", "250");
                        setField("tpPremium", "1366");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-emerald-100 text-slate-700 transition"
                    >
                      150-350cc (₹1,366)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setField("cc", "500");
                        setField("tpPremium", "2804");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-emerald-100 text-slate-700 transition"
                    >
                      &gt;350cc (₹2,804)
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setField("cc", "800");
                        setField("tpPremium", "2094");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-emerald-100 text-slate-700 transition"
                    >
                      ≤1000cc (₹2,094)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setField("cc", "1197");
                        setField("tpPremium", "3416");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition"
                    >
                      1001-1500cc (₹3,416)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setField("cc", "2000");
                        setField("tpPremium", "7890");
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-emerald-100 text-slate-700 transition"
                    >
                      &gt;1500cc (₹7,890)
                    </button>
                  </>
                )}
              </div>
              {autoCalc?.tpSlab && (
                <span className="mt-1 block text-[11px] font-semibold text-emerald-700">
                  IRDAI: {autoCalc.tpSlab} ({money(autoCalc.tpPremium)})
                </span>
              )}
            </div>
            <InputField
              label="Owner PA ₹ (CPA)"
              type="number"
              value={form.paPremium}
              onChange={(v) => setField("paPremium", v)}
            />
            <InputField
              label="Paid Driver LL ₹"
              type="number"
              value={form.liabilityPremium}
              onChange={(v) => setField("liabilityPremium", v)}
            />
            <InputField
              label="Add-on Premium ₹"
              type="number"
              value={form.policyType === "TP_ONLY" ? "0" : form.addonPremium}
              disabled={form.policyType === "TP_ONLY"}
              placeholder={form.policyType === "TP_ONLY" ? "N/A for TP-Only" : "0"}
              onChange={(v) => setField("addonPremium", v)}
            />
          </div>

          {form.vehicleType === "MISC_D_CEV" && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {/* IMT-23 */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.includeImt23}
                      onChange={(e) => setField("includeImt23", e.target.checked)}
                      className="h-4 w-4 rounded accent-indigo-600"
                    />
                    <div>
                      <span className="text-sm font-bold text-indigo-950">
                        IMT-23: Lamps, Tyres & Tubes Cover
                      </span>
                      <span className="ml-2 rounded bg-indigo-200 px-1.5 py-0.5 text-[10px] font-black text-indigo-900">
                        3.0% of Basic OD
                      </span>
                    </div>
                  </label>
                  <div className="text-right">
                    <div className="text-sm font-extrabold text-indigo-800">
                      {form.includeImt23
                        ? money(
                            calculateImt23Premium(
                              ((num(form.idv) || (autoCalc?.autoIdv ?? 0)) *
                                (autoCalc?.tariffOdRate ?? 1.268)) /
                                100
                            )
                          )
                        : "Cover Excluded"}
                    </div>
                    <div className="text-[10px] text-indigo-600 font-semibold">
                      {form.includeImt23 ? "Tariff: 3.0% of OD" : "Optional"}
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-xs text-indigo-800/80">
                  Endorsement IMT-23 covers lamps, tyres, tubes, headlights, bonnet, and paint work for commercial equipment & excavators.
                </p>
              </div>

              {/* IMT-47 */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.includeImt47}
                      onChange={(e) => setField("includeImt47", e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <div>
                      <span className="text-sm font-bold text-blue-950">
                        IMT-47: Overturning Risk Cover
                      </span>
                      <span className="ml-2 rounded bg-blue-200 px-1.5 py-0.5 text-[10px] font-black text-blue-900">
                        0.50% of IDV
                      </span>
                    </div>
                  </label>
                  <div className="text-right">
                    <div className="text-sm font-extrabold text-blue-800">
                      {form.includeImt47
                        ? money(calculateImt47Premium(num(form.idv) || (autoCalc?.autoIdv ?? 0)))
                        : "Cover Excluded"}
                    </div>
                    <div className="text-[10px] text-blue-600 font-semibold">
                      {form.includeImt47 ? "Tariff: ₹5 per ₹1,000 IDV" : "Optional"}
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-xs text-blue-800/80">
                  Endorsement IMT-47 protects against accidental overturning of mobile cranes, excavators, and mechanical loaders during operation.
                </p>
              </div>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => fetchRates()}
              disabled={lookupBusy}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 transition"
            >
              {lookupBusy ? "Fetching Master..." : "🔄 Re-fetch Master Rates & Commissions"}
            </button>

            <button
              type="button"
              onClick={() => {
                setForm(INITIAL_FORM);
                setMode("OLD_POLICY");
                setLookup(null);
                setOcrData(null);
                setRcFiles([]);
                setPolicyFiles([]);
                setAutoCalc(null);
                setCustomDiscounts({});
                setMessage("");
              }}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold hover:bg-slate-50 transition"
            >
              Clear All
            </button>
          </div>

          {message && (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
              {message}
            </div>
          )}
        </section>

        {/* 4. PSU COMPARISON CARDS */}
        {(lookup || autoCalc) && (
          <section>
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold">
                {form.policyType === "TP_ONLY" ? "4. Statutory TP Quotation & PSU Comparison" : "4. PSU Comparison & Authority Grid"}
              </h2>
              <p className="text-sm text-slate-500">
                {form.policyType === "TP_ONLY"
                  ? "IRDAI statutory Third-Party rates with CPA, legal liability, and agent net commission across all 4 PSUs."
                  : "Customer payable premium and agent net commission calculated in real-time. Click DTD chips to adjust approval grids."}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Real-time IRDAI 18% GST included
            </div>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            {results.map((result) => {
              const activeDtd = result.dtd;
              const isTpOnly = form.policyType === "TP_ONLY";

              return (
                <article
                  key={result.key}
                  className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:shadow-md"
                >
                  {/* CARD HEADER */}
                  <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/60 p-5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-blue-700">
                          {result.key}
                        </span>
                        <span className="text-xs text-slate-400">•</span>
                        <span className="text-xs text-slate-500">Public Sector Insurer</span>
                      </div>
                      <h3 className="mt-0.5 text-lg font-bold text-slate-900">{result.name}</h3>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <StatusBadge
                        ok={Boolean(result.item?.found || (isTpOnly ? result.tp > 0 : result.odRate > 0))}
                        okText="Tariff Matched"
                        badText="Tariff Pending"
                      />
                      <StatusBadge
                        ok={Boolean(result.item?.commissionFound)}
                        okText="Commission Verified"
                        badText="Commission Baseline"
                      />
                    </div>
                  </div>

                  {isTpOnly ? (
                    <>
                      {/* STATUTORY TP BANNER */}
                      <div className="border-b border-emerald-100 bg-emerald-50/60 px-5 py-3">
                        <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
                          <span className="flex items-center gap-1.5">
                            <span className="inline-block h-2 w-2 rounded-full bg-emerald-600" />
                            Statutory IRDAI Third-Party Cover (Motor Vehicles Act)
                          </span>
                          <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                            Fixed Tariff Schedule
                          </span>
                        </div>
                      </div>

                      {/* TP PREMIUM BREAKDOWN GRID */}
                      <div className="grid gap-3 p-5 sm:grid-cols-2">
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 sm:col-span-2">
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                                Statutory IRDAI TP Premium
                              </span>
                              <div className="mt-0.5 text-xs text-emerald-700">
                                {form.vehicleType === "TWO_WHEELER" ? "Two Wheeler" : form.vehicleType === "MISC_D_CEV" ? "Excavator / JCB (CEV)" : "Private Car"} • {form.cc ? `${form.cc} CC` : `${form.kw} kW`} ({autoCalc?.tpSlab || "Statutory Slab"})
                              </div>
                            </div>
                            <div className="text-2xl font-black text-emerald-900">
                              {money(result.tp)}
                            </div>
                          </div>
                        </div>

                        <Info label="Compulsory Owner PA (CPA - ₹15L)" value={money(result.pa)} />
                        <Info label="Legal Liability to Paid Driver" value={money(result.liability)} />

                        <Info label="Customer Net Premium" value={money(result.netPremium)} />
                        <Info label="IRDAI GST (18%)" value={money(result.gst)} />

                        <div className="rounded-xl bg-gradient-to-r from-blue-700 to-indigo-700 p-4 text-white shadow-sm sm:col-span-2">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-xs font-medium text-blue-100">Total Customer Payable</div>
                              <div className="mt-0.5 text-2xl font-black tracking-tight">
                                {money(result.grossPremium)}
                              </div>
                            </div>
                            <div className="text-right text-[11px] text-blue-100">
                              <div>Statutory TP: {money(result.tp)}</div>
                              <div>CPA + Driver: {money(result.pa + result.liability)}</div>
                              <div>18% GST: {money(result.gst)}</div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* AGENT COMMISSION SECTION */}
                      <div className="border-t border-slate-100 bg-slate-50 p-5">
                        <div className="mb-3 flex items-center justify-between">
                          <h4 className="font-bold text-sm text-slate-800">Agent Commission & Payout</h4>
                          <span className="text-xs font-semibold text-emerald-700">
                            {result.item?.commissionFound ? "✓ Verified Commission Master" : "IRDAI Statutory Ceiling"}
                          </span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                          <Info
                            label="TP Commission (2.5% max)"
                            value={`${pct(result.tpCommRate)} (${money(result.tpCommissionAmount)})`}
                          />
                          <Info
                            label="CPA 15% Comm"
                            value={`${pct(result.paCommRate)} (${money(result.paCommissionAmount)})`}
                          />
                          <Info
                            label={`Reward (${pct(result.rewardRate)})`}
                            value={money(result.rewardAmount)}
                          />
                          <Info label="Gross Commission" value={money(result.grossCommission)} />
                          <Info label="TDS (5% Sec 194D)" value={`- ${money(result.tds)}`} />
                          <div className="rounded-xl bg-blue-50 p-3 flex flex-col justify-center">
                            <span className="text-[11px] font-semibold text-blue-900">Net Take-Home:</span>
                            <span className="text-base font-extrabold text-blue-700">{money(result.commissionAfterTds)}</span>
                          </div>
                        </div>

                        <p className="mt-3 text-[11px] text-slate-500">
                          Channel: {result.commission?.channel || form.channel}
                          {result.commission?.sourceRef ? ` • Ref: ${result.commission.sourceRef}` : " • Standard IRDAI baseline"}
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* DTD DISCOUNT AUTHORITY GRID SELECTOR */}
                      <div className="border-b border-slate-100 bg-blue-50/40 px-5 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-700">
                            DTD Discount Grid:
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setCustomDiscounts((prev) => ({ ...prev, [result.key]: result.psuDef.standardDtd }))}
                              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                                activeDtd === result.psuDef.standardDtd
                                  ? "bg-blue-600 text-white shadow-xs"
                                  : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              Standard {result.psuDef.standardDtd}%
                            </button>
                            <button
                              type="button"
                              onClick={() => setCustomDiscounts((prev) => ({ ...prev, [result.key]: result.psuDef.officeMaxDtd }))}
                              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                                activeDtd === result.psuDef.officeMaxDtd
                                  ? "bg-blue-600 text-white shadow-xs"
                                  : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              Office Max {result.psuDef.officeMaxDtd}%
                            </button>
                            <button
                              type="button"
                              onClick={() => setCustomDiscounts((prev) => ({ ...prev, [result.key]: result.psuDef.roMaxDtd }))}
                              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                                activeDtd === result.psuDef.roMaxDtd
                                  ? "bg-blue-600 text-white shadow-xs"
                                  : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              RO Max {result.psuDef.roMaxDtd}%
                            </button>
                            {![result.psuDef.standardDtd, result.psuDef.officeMaxDtd, result.psuDef.roMaxDtd].includes(activeDtd) && (
                              <span className="rounded-lg bg-blue-100 px-2 py-1 text-xs font-bold text-blue-800">
                                Custom {activeDtd}%
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* PREMIUM BREAKDOWN GRID */}
                      <div className="grid gap-3 p-5">
                        {/* SECTION A: OWN DAMAGE */}
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                              Section A: Own Damage (OD)
                            </span>
                            <span className="text-sm font-extrabold text-blue-900">
                              {money(result.odPremium)}
                            </span>
                          </div>
                          <div className="mt-2 space-y-1.5 text-xs text-slate-600">
                            <div className="flex items-center justify-between">
                              <span>Selected IDV ({result.idv ? money(result.idv) : "—"} @ {pct(result.odRate)}):</span>
                              <span className="font-semibold text-slate-900">{money(result.basicOd)}</span>
                            </div>
                            {result.imt23 > 0 && (
                              <div className="flex items-center justify-between text-indigo-700">
                                <span>+ IMT-23 Cover (Lamps, Tyres, Tubes - 3% OD):</span>
                                <span className="font-semibold">+ {money(result.imt23)}</span>
                              </div>
                            )}
                            {result.imt47 > 0 && (
                              <div className="flex items-center justify-between text-blue-700">
                                <span>+ IMT-47 Overturning Cover (0.50% IDV):</span>
                                <span className="font-semibold">+ {money(result.imt47)}</span>
                              </div>
                            )}
                            <div className="flex items-center justify-between text-emerald-700">
                              <span>- DTD Discount ({result.dtd}% on Basic OD):</span>
                              <span className="font-semibold">- {money(result.dtdDiscountAmount)}</span>
                            </div>
                            {result.ncb > 0 && (
                              <div className="flex items-center justify-between text-purple-700">
                                <span>- No Claim Bonus ({result.ncb}%):</span>
                                <span className="font-semibold">- {money(result.ncbDiscountAmount)}</span>
                              </div>
                            )}
                            <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900">
                              <span>Net Own Damage Premium (A):</span>
                              <span className="text-blue-900">{money(result.odPremium)}</span>
                            </div>
                          </div>
                        </div>

                        {/* SECTION B: LIABILITY */}
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                              Section B: Third-Party Liability (TP)
                            </span>
                            <span className="text-sm font-extrabold text-emerald-800">
                              {money(result.netTp)}
                            </span>
                          </div>
                          <div className="mt-2 space-y-1.5 text-xs text-slate-600">
                            <div className="flex items-center justify-between">
                              <span>Statutory Basic TP:</span>
                              <span className="font-semibold text-slate-900">{money(result.tp)}</span>
                            </div>
                            {result.pa > 0 && (
                              <div className="flex items-center justify-between">
                                <span>Owner-Driver CPA (₹15 Lakh Cover):</span>
                                <span className="font-semibold text-slate-900">{money(result.pa)}</span>
                              </div>
                            )}
                            {result.liability > 0 && (
                              <div className="flex items-center justify-between">
                                <span>Legal Liability to Paid Driver:</span>
                                <span className="font-semibold text-slate-900">{money(result.liability)}</span>
                              </div>
                            )}
                            <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900">
                              <span>Net TP Premium (B):</span>
                              <span className="text-emerald-800">{money(result.netTp)}</span>
                            </div>
                          </div>
                        </div>

                        {/* TOTAL & TAX BREAKDOWN */}
                        <div className="rounded-xl bg-gradient-to-r from-blue-700 to-indigo-800 p-4 text-white shadow-sm">
                          <div className="flex items-center justify-between text-xs text-blue-100">
                            <span>Net Premium (A + B):</span>
                            <span className="font-bold text-white">{money(result.netPremium)}</span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-xs text-blue-200">
                            <span>CGST (9%) + SGST (9%):</span>
                            <span>{money(result.cgst)} + {money(result.sgst)} = {money(result.gst)}</span>
                          </div>
                          <div className="mt-2.5 flex items-baseline justify-between border-t border-white/20 pt-2.5">
                            <div>
                              <div className="text-xs font-medium text-blue-100">Total Customer Payable</div>
                              <div className="text-2xl font-black tracking-tight">
                                {result.grossPremium ? money(result.grossPremium) : "—"}
                              </div>
                            </div>
                            <div className="text-right text-xs font-semibold text-emerald-300">
                              Saved {money(result.totalOdSavings)} through DTD & NCB
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* AGENT COMMISSION SECTION */}
                      <div className="border-t border-slate-100 bg-slate-50 p-5">
                        <div className="mb-3 flex items-center justify-between">
                          <h4 className="font-bold text-sm text-slate-800">Agent Commission & Payout</h4>
                          <span className="text-xs font-semibold text-emerald-700">
                            {result.item?.commissionFound ? "✓ Verified Commission Master" : "IRDAI Statutory Ceiling"}
                          </span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                          <Info
                            label="OD Commission"
                            value={`${pct(result.odCommRate)} (${money(result.odCommissionAmount)})`}
                          />
                          <Info
                            label="TP Commission (2.5% max)"
                            value={`${pct(result.tpCommRate)} (${money(result.tpCommissionAmount)})`}
                          />
                          <Info
                            label="CPA 15% Comm"
                            value={`${pct(result.paCommRate)} (${money(result.paCommissionAmount)})`}
                          />
                          <Info
                            label={`Reward (${pct(result.rewardRate)})`}
                            value={money(result.rewardAmount)}
                          />
                          <Info label="Gross Commission" value={money(result.grossCommission)} />
                          <Info label="TDS (5% Sec 194D)" value={`- ${money(result.tds)}`} />
                          <div className="sm:col-span-3 rounded-xl bg-gradient-to-r from-blue-50 to-indigo-50 p-3.5 flex items-center justify-between ring-1 ring-blue-200">
                            <div>
                              <div className="text-xs font-bold text-blue-950">Net Agent Take-Home Payout:</div>
                              <div className="text-[11px] text-blue-700">After 5% statutory TDS deduction</div>
                            </div>
                            <span className="text-xl font-black text-blue-700">{money(result.commissionAfterTds)}</span>
                          </div>
                        </div>

                        <p className="mt-3 text-[11px] text-slate-500">
                          Channel: {result.commission?.channel || form.channel}
                          {result.commission?.sourceRef ? ` • Ref: ${result.commission.sourceRef}` : " • Standard IRDAI baseline"}
                        </p>
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        </section>
        )}

        {/* OCR RAW RESULT DEBUG ACCORDION */}
        {ocrData && (
          <details className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <summary className="cursor-pointer font-semibold text-sm text-slate-600">
              View Raw Extracted OCR JSON Data
            </summary>
            <pre className="mt-4 max-h-96 overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">
              {JSON.stringify(ocrData, null, 2)}
            </pre>
          </details>
        )}
      </div>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* UI HELPER COMPONENTS                                                       */
/* -------------------------------------------------------------------------- */

function ModeButton({
  active,
  title,
  subtitle,
  onClick,
}: {
  active: boolean;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border p-5 text-left transition ${
        active
          ? "border-blue-600 bg-blue-50 ring-2 ring-blue-100"
          : "border-slate-200 bg-white hover:border-slate-300"
      }`}
    >
      <div className="font-bold text-slate-900">{title}</div>
      <div className="mt-1 text-xs text-slate-500">{subtitle}</div>
    </button>
  );
}

function MultiDocumentBox({
  title,
  buttonLabel,
  files,
  disabled,
  onAdd,
  onRemove,
}: {
  title: string;
  buttonLabel: string;
  files: File[];
  disabled: boolean;
  onAdd: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm">{title}</h3>
          <p className="text-xs text-slate-500">
            Upload clear photo, scan, or digital PDF of Registration Certificate (RC).
          </p>
        </div>
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold ring-1 ring-slate-200">
          {files.length}
        </span>
      </div>
      <label
        className={`relative flex min-h-16 items-center justify-center rounded-xl border border-dashed px-4 text-center text-sm font-bold transition ${
          disabled
            ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
            : "cursor-pointer border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100"
        }`}
      >
        {buttonLabel}
        <input
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          disabled={disabled}
          onChange={onAdd}
        />
      </label>
      {files.length > 0 ? (
        <div className="mt-3 space-y-2">
          {files.map((file, index) => (
            <div
              key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
              className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-slate-200"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{file.name}</div>
                <div className="text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</div>
              </div>
              <button
                type="button"
                onClick={() => onRemove(index)}
                disabled={disabled}
                className="shrink-0 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50 transition"
              >
                Remove
              </button>
            </div>
          ))}
          <label
            className={`relative inline-flex items-center rounded-lg px-3 py-2 text-xs font-bold transition ${
              disabled
                ? "cursor-not-allowed bg-slate-100 text-slate-400"
                : "cursor-pointer bg-white text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50"
            }`}
          >
            + Add More Pages
            <input
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              disabled={disabled}
              onChange={onAdd}
            />
          </label>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-500">No document selected yet.</p>
      )}
    </div>
  );
}

function InputField({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
      <input
        type={type}
        value={value ?? ""}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        suppressHydrationWarning
        className={`h-11 w-full rounded-xl border px-3 text-sm outline-none transition ${
          disabled
            ? "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
            : "border-slate-300 bg-white text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        }`}
      />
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
  options: Array<[string, string]>;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        suppressHydrationWarning
        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      >
        {options.map(([v, name]) => (
          <option key={v || "__empty"} value={v}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function StatusBadge({
  ok,
  okText,
  badText,
}: {
  ok: boolean;
  okText: string;
  badText: string;
}) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
        ok ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
      }`}
    >
      {ok ? okText : badText}
    </span>
  );
}

function Info({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className={strong ? "rounded-xl bg-blue-50 p-3" : ""}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-0.5 ${strong ? "text-lg font-extrabold text-blue-700" : "font-semibold"}`}>
        {value}
      </div>
    </div>
  );
}
