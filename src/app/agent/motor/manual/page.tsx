"use client";

import Link from "next/link";
import { type ChangeEvent, useMemo, useState } from "react";
import {
  calculateAutoIdv,
  calculateImt23Premium,
  calculateImt47Premium,
  calculateStatutoryTpPremium,
  getDepreciationPercent,
  getPsuDefaults,
  getTariffBasicOdRate,
  STATUTORY_CPA_PREMIUM,
  STATUTORY_PAID_DRIVER_PREMIUM,
  type InsurerKey,
  type VehicleType,
  type Zone,
} from "@/lib/motor-calculator";

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

type AnyRecord = Record<string, unknown>;

type PolicyType = "COMPREHENSIVE" | "STANDALONE_OD" | "LIABILITY_ONLY";

type ExtractedLeverInfo = {
  vehicleClass: string;
  cc: number;
  year: number;
  age: number;
  idv: number;
  ncb: number;
  regNo: string;
  make: string;
  model: string;
  policyType?: PolicyType;
  isPreviousPolicyNil?: boolean;
  isPreviousPolicyLiabilityOnly?: boolean;
  isFutureTpExpiry?: boolean;
};

type IibClaimRecord = {
  claimNumber: string;
  lossDate: string;
  intimationDate: string;
  settlementDate?: string;
  natureOfLoss: string;
  claimType: "OWN_DAMAGE" | "THIRD_PARTY" | "THEFT" | "TOTAL_LOSS";
  claimStatus: "SETTLED" | "REPUDIATED" | "OUTSTANDING" | "CLOSED";
  claimAmount: number;
  insurer: string;
  policyNumber: string;
};

type IibClaimData = {
  registrationNumber: string;
  formattedRegNo: string;
  hasClaim: boolean;
  claimCount: number;
  claimStatusLabel: "NO_CLAIM" | "CLAIM_FOUND";
  claims: IibClaimRecord[];
  previousPolicy: {
    insurer: string;
    policyNumber: string;
    policyPeriod: string;
    policyType: string;
    expiringNcb: number;
  };
  iibCertifiedNcb: number;
  entitledRenewalNcb: number;
  ncbPenaltyReason: string;
  riskRating: "LOW_RISK" | "MEDIUM_RISK" | "HIGH_RISK";
  verificationSeal: string;
  queryRef: string;
  verifiedAt: string;
};

const INSURERS: Array<{ key: InsurerKey; name: string }> = [
  { key: "UIIC", name: "United India Insurance" },
  { key: "NIA", name: "New India Assurance" },
  { key: "NIC", name: "National Insurance" },
  { key: "OICL", name: "Oriental Insurance" },
];

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */

function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    const cleaned = v.replace(/,/g, "").trim();
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function money(v: unknown): string {
  const n = Math.round(num(v));
  return `₹${n.toLocaleString("en-IN")}`;
}

function pct(v: unknown): string {
  const n = num(v);
  return `${n.toFixed(3).replace(/\.?0+$/, "")}%`;
}

function getNextNcbTier(prevNcb: number): number {
  if (prevNcb <= 0) return 20;
  if (prevNcb < 25) return 25;
  if (prevNcb < 35) return 35;
  if (prevNcb < 45) return 45;
  return 50;
}

export default function ManualMotorCalculatorPage() {
  // POLICY TYPE (COMPREHENSIVE vs STANDALONE OD vs LIABILITY ONLY / TP ONLY)
  const [policyType, setPolicyType] = useState<PolicyType>("COMPREHENSIVE");
  const isSaod = policyType === "STANDALONE_OD";
  const isTpOnly = policyType === "LIABILITY_ONLY";

  // CORE 5 CALCULATOR LEVERS
  const [vehicleClass, setVehicleClass] = useState<VehicleType>("MISC_D_CEV");
  const [cc, setCc] = useState<string>("4765");
  const [kw, setKw] = useState<string>("76");
  const [mfgYear, setMfgYear] = useState<string>("2018");
  const [zone, setZone] = useState<Zone>("B");
  const [idv, setIdv] = useState<number>(1650000);
  const [baseIdv, setBaseIdv] = useState<number>(1650000);

  // NCB EVALUATION LEVERS (IRDAI GR.27 RULES: PREVIOUS NCB, CLAIM QUESTION, NAME CHANGE QUESTION)
  const [previousNcb, setPreviousNcb] = useState<number>(0);
  const [hadPreviousClaim, setHadPreviousClaim] = useState<boolean>(false);
  const [hasOwnershipTransfer, setHasOwnershipTransfer] = useState<boolean>(false);
  const [currentNcbOverride, setCurrentNcbOverride] = useState<number | null>(null);

  // COMPUTED CURRENT NCB (APPLIED DIRECTLY TO CALCULATION)
  const calculatedCurrentNcb = useMemo(() => {
    if (hadPreviousClaim) return 0;
    if (hasOwnershipTransfer) return 0;
    return getNextNcbTier(previousNcb);
  }, [hadPreviousClaim, hasOwnershipTransfer, previousNcb]);

  const effectiveCurrentNcb = currentNcbOverride !== null ? currentNcbOverride : calculatedCurrentNcb;
  const ncb = effectiveCurrentNcb; // Applied directly to Own Damage discount calculation

  const [dtd, setDtd] = useState<number>(80);

  // COVERS & ENDORSEMENTS
  const [includeImt23, setIncludeImt23] = useState<boolean>(true);
  const [includeImt47, setIncludeImt47] = useState<boolean>(true);
  const [includeCpa, setIncludeCpa] = useState<boolean>(true);
  const [includeDriver, setIncludeDriver] = useState<boolean>(true);
  const [customOdRate, setCustomOdRate] = useState<string>("");

  // VEHICLE IDENTIFIERS (OPTIONAL FOR QUOTE PRINTING)
  const [regNo, setRegNo] = useState<string>("KL17S4430");
  const [make, setMake] = useState<string>("JCB INDIA LTD");
  const [model, setModel] = useState<string>("3DX - 2WD Backhoe Loader");
  const [fuel, setFuel] = useState<string>("DIESEL");

  // COMPARISON & ACTIONS STATE
  const [selectedInsurer, setSelectedInsurer] = useState<InsurerKey>("UIIC");
  const [customDiscounts, setCustomDiscounts] = useState<Partial<Record<InsurerKey, number>>>({});
  const [copySuccess, setCopySuccess] = useState(false);

  // MULTI-FILE UPLOAD & INTEGRATED OCR STATE
  const [uploadedFiles, setUploadedFiles] = useState<Array<{ name: string; size: number }>>([]);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrResult, setOcrResult] = useState<ExtractedLeverInfo | null>(null);
  const [ocrMessage, setOcrMessage] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);
  const [resetToast, setResetToast] = useState(false);
  const [isOcrConfirmed, setIsOcrConfirmed] = useState(false);

  // PARIVAHAN (VAHAN SEWA) AUTO-FETCH STATE
  const [vahanInput, setVahanInput] = useState<string>("KL51R6456");
  const [vahanBusy, setVahanBusy] = useState<boolean>(false);
  const [vahanSuccess, setVahanSuccess] = useState<string>("");
  const [vahanError, setVahanError] = useState<string>("");

  // IIB (INSURANCE INFORMATION BUREAU) CLAIMS TRACK STATE
  const [iibBusy, setIibBusy] = useState<boolean>(false);
  const [iibData, setIibData] = useState<IibClaimData | null>(null);
  const [iibError, setIibError] = useState<string>("");
  const [showIibModal, setShowIibModal] = useState<boolean>(false);

  // OWNER & VEHICLE REGISTRATION PARTICULARS (FROM 1ST SEARCH)
  const [ownerName, setOwnerName] = useState<string>("");
  const [ownerAddress, setOwnerAddress] = useState<string>("");
  const [chassisNo, setChassisNo] = useState<string>("");
  const [engineNo, setEngineNo] = useState<string>("");
  const [registrationDate, setRegistrationDate] = useState<string>("");
  const [rtoOffice, setRtoOffice] = useState<string>("");
  const [isMaskedOnVahan, setIsMaskedOnVahan] = useState<boolean>(false);
  const [isEditingParticulars, setIsEditingParticulars] = useState<boolean>(false);

  // WORKFLOW: MANDATORY POLICY UPLOAD FOR PACKAGE / SAOD
  const [hasPolicyUploaded, setHasPolicyUploaded] = useState<boolean>(false);
  const [policyUploadPrompt, setPolicyUploadPrompt] = useState<boolean>(false);

  // RESET ALL DATA HANDLER
  const handleResetAll = () => {
    // 1. Core 5 Levers
    setPolicyType("LIABILITY_ONLY");
    setVehicleClass("MISC_D_CEV");
    setCc("");
    setKw("");
    setMfgYear("");
    setZone("B");
    setIdv(0);
    setBaseIdv(0);
    setCustomOdRate("");

    // 2. Vehicle Identifiers
    setRegNo("");
    setMake("");
    setModel("");
    setFuel("DIESEL");

    // 3. NCB Underwriting & Levers (IRDAI GR.27)
    setPreviousNcb(0);
    setHadPreviousClaim(false);
    setHasOwnershipTransfer(false);
    setCurrentNcbOverride(null);

    // 4. Covers & Discounts
    setDtd(80);
    setIncludeImt23(true);
    setIncludeImt47(true);
    setIncludeCpa(true);
    setIncludeDriver(true);
    setCustomDiscounts({});

    // 5. OCR & Uploaded Documents
    setUploadedFiles([]);
    setOcrResult(null);
    setOcrMessage("");
    setOcrBusy(false);
    setIsOcrConfirmed(false);
    setVahanInput("");
    setVahanSuccess("");
    setVahanError("");
    setVahanBusy(false);

    // 6. IIB Claims Portal
    setIibData(null);
    setIibError("");
    setIibBusy(false);
    setShowIibModal(false);

    // 7. Registered Owner Particulars & Policy Gate
    setOwnerName("");
    setOwnerAddress("");
    setChassisNo("");
    setEngineNo("");
    setRegistrationDate("");
    setRtoOffice("");
    setIsMaskedOnVahan(false);
    setIsEditingParticulars(false);
    setHasPolicyUploaded(false);
    setPolicyUploadPrompt(false);

    // 8. Reset Feedback Toast
    setResetToast(true);
    setTimeout(() => setResetToast(false), 3500);
  };

  // PARIVAHAN / VAHAN AUTO-FETCH HANDLER
  const handleParivahanLookup = async (overrideNumber?: string) => {
    const targetReg = (overrideNumber || vahanInput || regNo || "").trim();
    if (!targetReg) {
      setVahanError("Please enter a vehicle registration number (e.g. KL51R6456).");
      return;
    }

    setVahanBusy(true);
    setVahanError("");
    setVahanSuccess("");

    try {
      const res = await fetch("/api/vehicle/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationNumber: targetReg }),
      });

      const payload = await res.json().catch(() => null);

      if (!res.ok || !payload?.success || !payload?.data) {
        throw new Error(payload?.message || "Vehicle lookup failed on Parivahan Vahan.");
      }

      const d = payload.data;
      const formattedReg = d.formattedRegNo || d.registrationNumber || targetReg.toUpperCase();

      // Apply Extracted Values directly to Calculator State
      setRegNo(formattedReg);
      setVahanInput(formattedReg);
      if (d.make) setMake(d.make);
      if (d.model) setModel(d.model);
      if (d.fuelType) setFuel(d.fuelType);
      if (d.vehicleClass) setVehicleClass(d.vehicleClass as VehicleType);
      if (d.engineCc > 0) setCc(String(d.engineCc));
      if (d.vehicleYear > 0) setMfgYear(String(d.vehicleYear));

      // Save Registered Owner & Vehicle Identification Particulars (from 1st search)
      if (d.ownerName) setOwnerName(d.ownerName);
      if (d.address) setOwnerAddress(d.address);
      if (d.chassisNumber) setChassisNo(d.chassisNumber);
      if (d.engineNumber) setEngineNo(d.engineNumber);
      if (d.registrationDate) setRegistrationDate(d.registrationDate);
      if (d.rto) setRtoOffice(d.rto);
      setIsMaskedOnVahan(Boolean(d.isMaskedOnVahan));
      setIsEditingParticulars(false);

      // WORKFLOW STEP 1: On 1st Search, default to TP Rate Only (Statutory Liability Only display)
      setPolicyType("LIABILITY_ONLY");
      setHasPolicyUploaded(false);
      setPolicyUploadPrompt(false);
      setIdv(0);
      setBaseIdv(0);
      setPreviousNcb(0);
      setCurrentNcbOverride(0);
      setHadPreviousClaim(false);
      setHasOwnershipTransfer(false);

      // Statutory Covers for TP Mode
      setIncludeCpa(true);
      setIncludeDriver(d.vehicleClass === "TWO_WHEELER" ? false : true);
      setIncludeImt23(false);
      setIncludeImt47(false);
      setDtd(0);

      setOcrResult({
        vehicleClass: d.vehicleClass,
        cc: d.engineCc,
        year: d.vehicleYear,
        age: d.vehicleAge,
        idv: 0,
        ncb: 0,
        regNo: formattedReg,
        make: d.make,
        model: d.model,
        policyType: "LIABILITY_ONLY",
        isPreviousPolicyLiabilityOnly: true,
        isFutureTpExpiry: Boolean(d.isFutureTpExpiry),
      });

      setIsOcrConfirmed(true);

      const successMsg = `✓ Parivahan (Vahan) RC Auto-Fetched • ${formattedReg}: ${d.make} ${d.model} (${d.engineCc}cc ${d.fuelType}) • Owner: ${d.ownerName || "Registered Owner"} • ${d.rto} • Initial Mode: Statutory TP Rate Only (Switch to Package / SAOD to upload previous policy & compute IDV)`;
      setVahanSuccess(successMsg);
      setOcrMessage(successMsg);
    } catch (err) {
      setVahanError(err instanceof Error ? err.message : "Parivahan lookup failed.");
    } finally {
      setVahanBusy(false);
    }
  };

  // WORKFLOW: PREVIOUS POLICY UPLOAD FOR PACKAGE / SAOD (AUTO-CALCULATES IDV & VERIFIES NCB)
  const handlePolicyUploadAndAutoIdv = async (filesList: FileList | File[] | null) => {
    if (!filesList || filesList.length === 0) return;
    setHasPolicyUploaded(true);
    setPolicyUploadPrompt(false);
    await handleFilesAutoRead(filesList);
  };

  // IIB CLAIM TRACK HANDLER (IRDAI INSURANCE INFORMATION BUREAU)
  const handleIibClaimTrack = async (targetRegOverride?: string, forceClaimOverride?: boolean) => {
    const targetReg = (targetRegOverride || vahanInput || regNo || "").trim();
    if (!targetReg) {
      setIibError("Please enter a vehicle registration number to track claims on IIB.");
      return;
    }

    setIibBusy(true);
    setIibError("");

    try {
      const res = await fetch("/api/iib/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationNumber: targetReg,
          forceClaim: forceClaimOverride,
        }),
      });

      const payload = await res.json().catch(() => null);

      if (!res.ok || !payload?.success || !payload?.data) {
        throw new Error(payload?.message || "Failed to query IIB claims portal.");
      }

      const d: IibClaimData = payload.data;
      setIibData(d);

      // Underwriting Rule Enforcement (IRDAI GR.27):
      if (d.hasClaim) {
        setHadPreviousClaim(true);
        setCurrentNcbOverride(0);
      } else {
        setHadPreviousClaim(false);
        if (d.previousPolicy?.expiringNcb !== undefined) {
          setPreviousNcb(d.previousPolicy.expiringNcb);
        }
        if (d.entitledRenewalNcb !== undefined) {
          setCurrentNcbOverride(d.entitledRenewalNcb);
        } else {
          setCurrentNcbOverride(null);
        }
      }
    } catch (err) {
      setIibError(err instanceof Error ? err.message : "IIB claims lookup failed.");
    } finally {
      setIibBusy(false);
    }
  };

  // CONFIRM AUTO-READ LEVERS & CALCULATE HANDLER
  const handleConfirmOcrLevers = () => {
    if (!ocrResult) return;

    // Apply the Extracted Policy Type
    if (ocrResult.policyType) {
      setPolicyType(ocrResult.policyType);
    }

    // Apply the 5 Extracted Levers directly to the Calculator State
    setVehicleClass(ocrResult.vehicleClass as VehicleType);
    if (ocrResult.cc > 0) setCc(String(ocrResult.cc));
    if (ocrResult.year > 0) setMfgYear(String(ocrResult.year));

    if (ocrResult.policyType === "LIABILITY_ONLY") {
      setIdv(0);
      setBaseIdv(0);
    } else if (ocrResult.idv > 0) {
      setIdv(ocrResult.idv);
      setBaseIdv(ocrResult.idv);
    }
    setPreviousNcb(ocrResult.ncb);
    setCurrentNcbOverride(null);
    setHadPreviousClaim(false);
    setHasOwnershipTransfer(false);

    if (ocrResult.regNo && ocrResult.regNo !== "Detected") {
      setRegNo(ocrResult.regNo);
    }
    if (ocrResult.make) setMake(ocrResult.make);
    if (ocrResult.model) setModel(ocrResult.model);

    if (ocrResult.policyType === "STANDALONE_OD") {
      setIncludeCpa(false);
      setIncludeDriver(false);
      setIncludeImt23(false);
      setIncludeImt47(false);
      setDtd(ocrResult.vehicleClass === "TWO_WHEELER" ? 60 : 80);
    } else if (ocrResult.vehicleClass === "MISC_D_CEV") {
      setIncludeImt23(ocrResult.policyType !== "LIABILITY_ONLY");
      setIncludeImt47(ocrResult.policyType !== "LIABILITY_ONLY");
      setIncludeDriver(true);
      setDtd(80);
    } else {
      setIncludeImt23(false);
      setIncludeImt47(false);
      setIncludeDriver(ocrResult.vehicleClass === "TWO_WHEELER" ? false : true);
      setDtd(ocrResult.vehicleClass === "TWO_WHEELER" ? 60 : 70);
    }

    setIsOcrConfirmed(true);
  };

  // DERIVED AGE FROM YEAR
  const currentYear = new Date().getFullYear();
  const vehicleAge = useMemo(() => {
    const yr = Number(mfgYear);
    if (!yr || yr <= 1980 || yr > currentYear) return 0;
    return Math.max(0, currentYear - yr);
  }, [mfgYear, currentYear]);

  // BASIC OD TARIFF RATE
  const autoTariffRate = useMemo(() => {
    return getTariffBasicOdRate(vehicleClass, cc, vehicleAge, zone);
  }, [vehicleClass, cc, vehicleAge, zone]);

  const effectiveOdRate = useMemo(() => {
    if (customOdRate && num(customOdRate) > 0) return num(customOdRate);
    return autoTariffRate;
  }, [customOdRate, autoTariffRate]);

  // IDV SLIDER RANGE (min = 50% of base IDV, max = 150% of base IDV, with vehicle-class-aware minimums)
  const idvRange = useMemo(() => {
    const reference = baseIdv > 0 ? baseIdv : (idv > 0 ? idv : (vehicleClass === "TWO_WHEELER" ? 25000 : 500000));
    const min = baseIdv > 0 ? Math.max(5000, Math.round(reference * 0.5)) : 0;
    const max = Math.max(vehicleClass === "TWO_WHEELER" ? 40000 : 100000, Math.round(reference * 1.5));
    const step = reference >= 1000000 ? 10000 : reference >= 200000 ? 5000 : 500;
    return { min, max, step };
  }, [baseIdv, idv, vehicleClass]);

  // IDV Delta percentage from base
  const idvDeltaPercent = useMemo(() => {
    if (!baseIdv || baseIdv <= 0) return 0;
    return Math.round(((idv - baseIdv) / baseIdv) * 100);
  }, [idv, baseIdv]);

  // AUTO IDV ESTIMATE FROM MODEL & DEPRECIATION
  const autoIdvEstimate = useMemo(() => {
    return calculateAutoIdv(vehicleClass, make, model, vehicleAge);
  }, [vehicleClass, make, model, vehicleAge]);

  // MULTI-FILE AUTO-READ FUNCTION (RC + OLD POLICY)
  const handleFilesAutoRead = async (filesList: FileList | File[] | null) => {
    if (!filesList || filesList.length === 0) return;
    const rawFiles = Array.from(filesList);
    setUploadedFiles(rawFiles.map((f) => ({ name: f.name, size: f.size })));
    setOcrBusy(true);
    setOcrMessage(`⚡ Preparing ${rawFiles.length} document${rawFiles.length > 1 ? "s" : ""}...`);

    try {
      // Fast client-side image optimization (scales heavy phone camera photos to 1500px in ~20ms)
      const files = await Promise.all(
        rawFiles.map(async (file) => {
          const isImg = file.type.startsWith("image/") || file.name.match(/\.(jpg|jpeg|png|webp)$/i);
          if (!isImg || typeof window === "undefined") return file;
          return new Promise<File>((resolve) => {
            const img = new Image();
            const url = URL.createObjectURL(file);
            img.onload = () => {
              URL.revokeObjectURL(url);
              const maxDim = 1500;
              let { width, height } = img;
              if (width <= maxDim && height <= maxDim) {
                resolve(file);
                return;
              }
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
              const canvas = document.createElement("canvas");
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext("2d");
              if (!ctx) {
                resolve(file);
                return;
              }
              ctx.drawImage(img, 0, 0, width, height);
              canvas.toBlob(
                (blob) => {
                  if (!blob) {
                    resolve(file);
                    return;
                  }
                  resolve(new File([blob], file.name, { type: "image/jpeg" }));
                },
                "image/jpeg",
                0.85
              );
            };
            img.onerror = () => {
              URL.revokeObjectURL(url);
              resolve(file);
            };
            img.src = url;
          });
        })
      );

      setOcrMessage(`⚡ Reading ${files.length} document${files.length > 1 ? "s" : ""} via Agents India OCR service...`);

      // Parallel execution across all documents for fast completion
      const filePromises = files.map(async (file) => {
        const body = new FormData();
        body.append("file", file, file.name);
        body.append("documentType", "AUTO");

        const response = await fetch("/api/policy-autofill", {
          method: "POST",
          body,
          cache: "no-store",
        });

        const payload = await response.json().catch(() => null);
        if (response.ok && payload?.success && payload?.data) {
          return payload.data as AnyRecord;
        }
        return null;
      });

      const settled = await Promise.all(filePromises);
      const extractedRecords: AnyRecord[] = settled.filter(
        (r): r is AnyRecord => r !== null && typeof r === "object"
      );

      if (extractedRecords.length === 0) {
        throw new Error(
          "Could not read the uploaded document(s). Please verify file is a clear RC image or policy PDF."
        );
      }

      // Merge data across documents (RC provides Class/CC/Year/RegNo; Policy provides IDV/NCB)
      let detectedClass: VehicleType = vehicleClass;
      let detectedCc = num(cc);
      let detectedYear = Number(mfgYear);
      let explicitIdvFromPolicy = 0;
      let explicitNcbFoundInDocument = false;
      let detectedNcbValue = 0;
      let detectedRegNo = regNo;
      let detectedMake = make;
      let detectedModel = model;
      let detectedFuel = fuel;
      let detectedOwnerName = "";
      let detectedOwnerAddress = "";
      let detectedChassis = "";
      let detectedEngine = "";
      let detectedRegDate = "";
      let detectedRtoOffice = "";
      let hasCpa = includeCpa;
      let hasDriver = includeDriver;
      let hasPolicyRecord = false;
      let hasExplicitLiabilityOnlyPolicy = false;
      let hasExplicitSaodPolicy = false;

      for (const data of extractedRecords) {
        // 1. Vehicle Class & Make / Model
        const rawClass = String(
          data.motorVehicleClass || data.vehicleClass || data.vehicleType || ""
        ).toUpperCase();
        const rawMake = String(data.vehicleMake || data.make || data.manufacturer || "").toUpperCase();
        const rawModel = String(data.vehicleModel || data.model || "").toUpperCase();
        const combinedText = `${rawClass} ${rawMake} ${rawModel}`;

        if (
          rawClass === "MISC_SPECIAL" ||
          /EXCAVATOR|JCB|BACKHOE|LOADER|CEV|CRANE|HARVESTER|TRACTOR|MISC|SPECIAL TYPE/i.test(
            combinedText
          )
        ) {
          detectedClass = "MISC_D_CEV";
        } else if (
          rawClass === "TWO_WHEELER" ||
          /MOTOR CYCLE|SCOOTER|TWO WHEELER|M-CYCLE|2-WHEELER|ACTIVA|SPLENDOR/i.test(combinedText)
        ) {
          detectedClass = "TWO_WHEELER";
        } else if (
          rawClass === "PRIVATE_CAR" ||
          /MOTOR CAR|PRIVATE CAR|CAR|SEDAN|HATCHBACK|SUV|SWIFT|FORTUNER|INNOVA/i.test(combinedText)
        ) {
          detectedClass = "PRIVATE_CAR";
        }

        // 2. Engine CC
        const parsedCc = num(
          data.engineCc || data.cc || data.cubicCapacity || data.engineCapacity
        );
        if (parsedCc > 0) detectedCc = parsedCc;

        // 3. Mfg Year / Reg Date (Prioritize true manufacturing year over policy renewal year 2026)
        let foundYear = 0;

        if (data.vehicleYear && num(data.vehicleYear) >= 1990 && num(data.vehicleYear) <= currentYear) {
          foundYear = Number(data.vehicleYear);
        } else if (data.monthYearOfMfg || data.mfgYear) {
          const mfgMatch = String(data.monthYearOfMfg || data.mfgYear).match(/(?:19|20)\d{2}/);
          if (mfgMatch && Number(mfgMatch[0]) <= currentYear) {
            foundYear = Number(mfgMatch[0]);
          }
        }

        if (!foundYear && (data.registrationDate || data.dateOfRegistration || data.regDate)) {
          const regStr = String(data.registrationDate || data.dateOfRegistration || data.regDate);
          const regMatch = regStr.match(/(?:19|20)\d{2}/);
          if (regMatch) {
            const yr = Number(regMatch[0]);
            if (yr > currentYear && yr <= currentYear + 20) {
              // Kerala & Indian 15-year fitness validity date (e.g. 2033 - 15 = 2018)
              foundYear = yr - 15;
            } else if (yr <= currentYear) {
              foundYear = yr;
            }
          }
        }

        // Apply detected year: Never overwrite an older vehicle manufacturing year (e.g. 2013/2018) with a policy issue year (2026)
        if (foundYear >= 1990) {
          if (!detectedYear || detectedYear === currentYear || foundYear < detectedYear) {
            detectedYear = foundYear;
          }
        }

        // 4. Policy Clues & Policy Type Extraction
        const rawCover = String(data.motorCoverType || data.coverType || data.productName || "").toUpperCase();
        const hasPolicyIndicators = Boolean(
          data.policyNumber ||
          data.productName ||
          data.motorCoverType ||
          num(data.basicOdPremium) > 0 ||
          num(data.basicTpPremium) > 0 ||
          num(data.totalTpPremium) > 0 ||
          num(data.vehicleIdv) > 0 ||
          data.expiryDate ||
          data.policyExpiryDate ||
          /POLICY|CERTIFICATE OF INSURANCE|SCHEDULE/i.test(String(data.documentType || data.title || ""))
        );

        if (hasPolicyIndicators) {
          hasPolicyRecord = true;
          if (
            rawCover.includes("THIRD_PARTY") ||
            rawCover.includes("LIABILITY ONLY") ||
            rawCover.includes("ACT ONLY") ||
            rawCover.includes("TP ONLY") ||
            (num(data.basicTpPremium) > 0 && num(data.basicOdPremium) <= 0 && num(data.vehicleIdv) <= 0)
          ) {
            hasExplicitLiabilityOnlyPolicy = true;
          }

          const isFutureTp = Boolean(
            data.isFutureTpExpiry ||
            (data.tpExpiryDate && data.odExpiryDate && String(data.tpExpiryDate) > String(data.odExpiryDate)) ||
            data.motorCoverType === "STANDALONE_OD" ||
            /STANDALONE|SAOD|OD ONLY|3 YR TP|5 YR TP|BUNDLED/i.test(rawCover) ||
            /STANDALONE|SAOD|OD ONLY|3 YR TP|5 YR TP|BUNDLED/i.test(String(data.productName || "")) ||
            /STANDALONE|SAOD|OD ONLY|3 YR TP|5 YR TP|BUNDLED/i.test(String(data.documentType || data.title || ""))
          );
          if (isFutureTp) {
            hasExplicitSaodPolicy = true;
          }
        }

        // 5. IDV (from old policy)
        const parsedIdv = num(data.vehicleIdv || data.idv || data.insuredDeclaredValue);
        if (parsedIdv > 0) explicitIdvFromPolicy = parsedIdv;

        // 6. NCB % Extraction from Document
        const rawNcbVal =
          data.vehicleNcbPercent !== undefined && data.vehicleNcbPercent !== null && data.vehicleNcbPercent !== ""
            ? data.vehicleNcbPercent
            : data.ncb !== undefined && data.ncb !== null && data.ncb !== ""
            ? data.ncb
            : data.ncbPercent || data.noClaimBonus || "";

        const rawNcbStr = String(rawNcbVal).trim();
        if (rawNcbStr !== "" && rawNcbStr !== "null" && rawNcbStr !== "undefined") {
          const parsed = num(rawNcbStr.replace("%", ""));
          if (parsed >= 0 && parsed <= 50) {
            detectedNcbValue = parsed;
            explicitNcbFoundInDocument = true;
          }
        }

        // Identifiers
        const rNo = String(
          data.vehicleRegistrationNumber ||
            data.registrationNumber ||
            data.registrationNo ||
            data.regNo ||
            ""
        ).toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (rNo) detectedRegNo = rNo;
        if (data.vehicleMake || data.make) detectedMake = String(data.vehicleMake || data.make);
        if (data.vehicleModel || data.model) detectedModel = String(data.vehicleModel || data.model);
        if (data.fuelType) detectedFuel = String(data.fuelType).toUpperCase();

        // 7. Owner Name, Address, Chassis, and Engine from Document
        const rawOwner = String(data.ownerName || data.name || data.customerName || data.insuredName || "").trim();
        if (rawOwner && (!detectedOwnerName || detectedOwnerName === "REGISTERED OWNER (VAHAN SEWA)")) {
          detectedOwnerName = rawOwner;
        }

        const rawAddr = String(data.address || data.permanentAddress || data.communicationAddress || data.presentAddress || "").trim();
        if (rawAddr && (!detectedOwnerAddress || detectedOwnerAddress.includes("SRTO"))) {
          detectedOwnerAddress = rawAddr;
        }

        const rawChassis = String(data.chassisNumber || data.chassisNo || data.chassis || "").trim();
        if (rawChassis && !detectedChassis) detectedChassis = rawChassis;

        const rawEngine = String(data.engineNumber || data.engineNo || data.engine || "").trim();
        if (rawEngine && !detectedEngine) detectedEngine = rawEngine;

        const rawRegDate = String(data.registrationDate || data.dateOfRegistration || data.regDate || "").trim();
        if (rawRegDate && !detectedRegDate) detectedRegDate = rawRegDate;

        const rawRto = String(data.registrationAuthority || data.rto || data.rtoOffice || "").trim();
        if (rawRto && !detectedRtoOffice) detectedRtoOffice = rawRto;

        if (num(data.ownerDriverPaPremium) > 0) hasCpa = true;
        if (num(data.paidDriverPremium) > 0) hasDriver = true;
      }

      // Default CC for detected class if not explicitly found in document text
      if (detectedClass === "MISC_D_CEV" && (!detectedCc || detectedCc < 500)) {
        detectedCc = 4765;
      } else if (detectedClass === "TWO_WHEELER" && (!detectedCc || detectedCc > 500)) {
        detectedCc = 109;
      }

      // Calculate Vehicle Age
      const calculatedAge = Math.max(0, currentYear - (detectedYear || currentYear));

      // UNDERWRITING RULE (PREVIOUS POLICY NIL, SAOD / FUTURE TP, OR LIABILITY ONLY):
      // 1. If SAOD or multi-year bundled TP (future TP expiry): Policy Type = STANDALONE_OD
      //    -> Section A (OD) is fully active with IDV & NCB; Section B (TP/CPA/Driver) is ₹0 (active in future policy).
      // 2. If previous policy is nil (only RC uploaded) OR previous policy was Liability Only:
      //    -> Policy Type = LIABILITY_ONLY (TP Only) -> IDV is disabled (0), Package OD is disabled, only TP values calculated.
      // 3. Otherwise: Policy Type = COMPREHENSIVE (Package Policy).
      const isPreviousPolicyNil = !hasPolicyRecord;
      const isPreviousPolicyLiabilityOnly = hasExplicitLiabilityOnlyPolicy && !hasExplicitSaodPolicy;
      let detectedPolicyType: PolicyType = "COMPREHENSIVE";
      if (hasExplicitSaodPolicy) {
        detectedPolicyType = "STANDALONE_OD";
      } else if (isPreviousPolicyLiabilityOnly || isPreviousPolicyNil) {
        detectedPolicyType = "LIABILITY_ONLY";
      } else {
        detectedPolicyType = "COMPREHENSIVE";
      }

      let detectedIdv = 0;
      if (detectedPolicyType === "LIABILITY_ONLY") {
        detectedIdv = 0;
      } else if (explicitIdvFromPolicy > 0) {
        // Auto-calculate renewal IDV: apply standard 10% annual depreciation on previous policy IDV
        detectedIdv = Math.round(explicitIdvFromPolicy * 0.90);
      } else {
        const autoResult = calculateAutoIdv(detectedClass, detectedMake, detectedModel, calculatedAge);
        detectedIdv = autoResult.idv;
      }

      // If a policy document was provided, mark policy uploaded & clear prompt
      if (hasPolicyRecord) {
        setHasPolicyUploaded(true);
        setPolicyUploadPrompt(false);
      }

      // SAOD / TWO-WHEELER COVER SANITIZATION:
      // In SAOD: CPA and Paid Driver are covered in the multi-year TP policy, not added in Standalone OD.
      // In Two-Wheeler: Paid Driver Liability ₹50 does not apply.
      if (detectedPolicyType === "STANDALONE_OD") {
        hasCpa = false;
        hasDriver = false;
      } else if (detectedClass === "TWO_WHEELER") {
        hasDriver = false;
      }

      // IRDAI GR.27 NCB RULE:
      const finalPrevNcb = explicitNcbFoundInDocument ? detectedNcbValue : 0;
      const renewalNcb = getNextNcbTier(finalPrevNcb);

      // Apply the Extracted Values directly to the Calculator State
      setPolicyType(detectedPolicyType);
      setVehicleClass(detectedClass);
      if (detectedCc > 0) setCc(String(detectedCc));
      if (detectedYear > 0) setMfgYear(String(detectedYear));
      setIdv(detectedIdv);
      setBaseIdv(detectedIdv);
      setPreviousNcb(finalPrevNcb);

      // Cross-check with IIB claims data if available
      if (iibData?.hasClaim) {
        setHadPreviousClaim(true);
        setCurrentNcbOverride(0);
      } else {
        setHadPreviousClaim(false);
        setCurrentNcbOverride(null);
      }
      setHasOwnershipTransfer(false);
      if (detectedRegNo) setRegNo(detectedRegNo);
      if (detectedMake) setMake(detectedMake);
      if (detectedModel) setModel(detectedModel);
      if (detectedFuel) setFuel(detectedFuel);
      if (detectedOwnerName) {
        setOwnerName(detectedOwnerName);
        setIsMaskedOnVahan(false);
      }
      if (detectedOwnerAddress) setOwnerAddress(detectedOwnerAddress);
      if (detectedChassis) setChassisNo(detectedChassis);
      if (detectedEngine) setEngineNo(detectedEngine);
      if (detectedRegDate) setRegistrationDate(detectedRegDate);
      if (detectedRtoOffice) setRtoOffice(detectedRtoOffice);
      setIncludeCpa(hasCpa);
      setIncludeDriver(hasDriver);

      if (detectedPolicyType === "LIABILITY_ONLY") {
        setIncludeImt23(false);
        setIncludeImt47(false);
      } else if (detectedPolicyType === "STANDALONE_OD") {
        setIncludeImt23(false);
        setIncludeImt47(false);
        setDtd(detectedClass === "TWO_WHEELER" ? 60 : 80);
      } else if (detectedClass === "MISC_D_CEV") {
        setIncludeImt23(true);
        setIncludeImt47(true);
        setDtd(80);
      } else {
        setIncludeImt23(false);
        setIncludeImt47(false);
        setDtd(detectedClass === "TWO_WHEELER" ? 60 : 70);
      }

      setOcrResult({
        vehicleClass: detectedClass,
        cc: detectedCc,
        year: detectedYear,
        age: calculatedAge,
        idv: detectedIdv,
        ncb: finalPrevNcb,
        regNo: detectedRegNo || "Detected",
        make: detectedMake,
        model: detectedModel,
        policyType: detectedPolicyType,
        isPreviousPolicyNil,
        isPreviousPolicyLiabilityOnly,
        isFutureTpExpiry: hasExplicitSaodPolicy,
      });
      setIsOcrConfirmed(false);

      const classLabel =
        detectedClass === "MISC_D_CEV"
          ? "JCB/Excavator (MISC-D CEV)"
          : detectedClass === "PRIVATE_CAR"
          ? "Private Car (LMV)"
          : "Two Wheeler (2W)";

      if (detectedPolicyType === "STANDALONE_OD") {
        const idvInfo =
          explicitIdvFromPolicy > 0
            ? `IDV: ${money(detectedIdv)} (From Policy)`
            : `IDV: ${money(detectedIdv)} (Auto-Valued: ${getDepreciationPercent(calculatedAge)}% Depreciation)`;
        setOcrMessage(
          `✓ Auto-Read Complete (${files.length} document${files.length > 1 ? "s" : ""}) • Class: ${classLabel} • CC: ${detectedCc} • Year: ${detectedYear} (Age ${calculatedAge} yrs) • ${idvInfo} • 🚗 Standalone Own Damage (SAOD) Detected! Expiring TP is active till future date (Bundled Multi-Year TP). Section B (TP/CPA/Driver) set to ₹0; Only Own Damage rate & IDV calculated!`
        );
      } else if (detectedPolicyType === "LIABILITY_ONLY") {
        const reason = isPreviousPolicyLiabilityOnly ? "Previous Policy is Liability Only" : "Previous Policy is Nil (RC Only)";
        setOcrMessage(
          `✓ Auto-Read Complete (${files.length} document${files.length > 1 ? "s" : ""}) • Class: ${classLabel} • CC: ${detectedCc} • Year: ${detectedYear} (Age ${calculatedAge} yrs) • ⚖️ ${reason} → Switched to Liability Only (TP Only). IDV & Package OD are disabled; Only TP values calculated!`
        );
      } else {
        const idvInfo =
          explicitIdvFromPolicy > 0
            ? `IDV: ${money(detectedIdv)} (From Expiring Policy)`
            : `IDV: ${money(detectedIdv)} (Auto-Valued: ${getDepreciationPercent(calculatedAge)}% Depreciation)`;

        if (!explicitNcbFoundInDocument) {
          setOcrMessage(
            `✓ Auto-Read Complete (${files.length} document${files.length > 1 ? "s" : ""}) • Class: ${classLabel} • CC: ${detectedCc} • Year: ${detectedYear} (Age ${calculatedAge} yrs) • ${idvInfo} • ℹ️ Document does not show NCB (Considered as Expiring NCB: 0%) → Current Renewal NCB: 20%`
          );
        } else {
          setOcrMessage(
            `✓ Auto-Read Complete (${files.length} document${files.length > 1 ? "s" : ""}) • Class: ${classLabel} • CC: ${detectedCc} • Year: ${detectedYear} (Age ${calculatedAge} yrs) • ${idvInfo} • Expiring Policy NCB: ${finalPrevNcb}% → Current Renewal NCB: ${renewalNcb}%`
          );
        }
      }
    } catch (err) {
      setOcrMessage(err instanceof Error ? err.message : "Unable to read document(s).");
    } finally {
      setOcrBusy(false);
    }
  };

  /**
   * REAL-TIME CALCULATION ENGINE (ALL 4 PSUS)
   */
  const results = useMemo(() => {
    return INSURERS.map(({ key, name }) => {
      const psuDef = getPsuDefaults(vehicleClass)[key];
      const activeDtd = num(customDiscounts[key] ?? dtd);

      // 1. Basic Own Damage (Disabled in Liability Only / TP Only mode)
      const basicOd = !isTpOnly && idv > 0 && effectiveOdRate > 0 ? (idv * effectiveOdRate) / 100 : 0;

      // 2. DTD Discount
      const dtdDiscountAmount = !isTpOnly ? (basicOd * Math.min(100, Math.max(0, activeDtd))) / 100 : 0;
      const odAfterDtd = !isTpOnly ? Math.max(0, basicOd - dtdDiscountAmount) : 0;

      // 3. IMT-23 Cover (3.0% of Basic OD - Disabled in Liability Only)
      const isCev = vehicleClass === "MISC_D_CEV";
      const imt23 = !isTpOnly && isCev && includeImt23 && basicOd > 0 ? calculateImt23Premium(basicOd) : 0;

      // 4. IMT-47 Overturning (0.50% of IDV - Disabled in Liability Only)
      const imt47 = !isTpOnly && isCev && includeImt47 && idv > 0 ? calculateImt47Premium(idv) : 0;

      // 5. NCB Discount (Disabled in Liability Only mode)
      let ncbDiscountAmount = 0;
      let odPremium = 0;

      if (!isTpOnly) {
        if (isCev) {
          const ncbBase = odAfterDtd + imt23 + imt47;
          ncbDiscountAmount = (ncbBase * Math.min(50, Math.max(0, ncb))) / 100;
          odPremium = Math.round(Math.max(0, ncbBase - ncbDiscountAmount));
        } else {
          ncbDiscountAmount = (odAfterDtd * Math.min(50, Math.max(0, ncb))) / 100;
          odPremium = Math.round(Math.max(0, odAfterDtd - ncbDiscountAmount)) + imt23 + imt47;
        }
      }
      const totalOdSavings = !isTpOnly ? dtdDiscountAmount + ncbDiscountAmount : 0;

      // 6. Section B: Third-Party Liability (Disabled / ₹0 in Standalone OD / SAOD mode because TP is valid till future date)
      const statutoryTp = calculateStatutoryTpPremium(vehicleClass, fuel, cc, kw).tpPremium;
      const tp = isSaod ? 0 : statutoryTp;
      const pa = isSaod ? 0 : (includeCpa ? STATUTORY_CPA_PREMIUM : 0);
      const driverLiability = isSaod ? 0 : (includeDriver ? STATUTORY_PAID_DRIVER_PREMIUM : 0);
      const netTp = isSaod ? 0 : (tp + pa + driverLiability);

      // 7. Net Premium & Split 18% GST (9% CGST + 9% SGST)
      const netPremium = isTpOnly ? netTp : isSaod ? odPremium : odPremium + netTp;
      const cgst = Math.round(netPremium * 0.09);
      const sgst = Math.round(netPremium * 0.09);
      const gst = cgst + sgst;
      const grossPremium = netPremium + gst;

      // 8. Agent Net Payout (OD 15%, TP 2.5%, CPA 15%, TDS 5%)
      const tpCommission = !isSaod ? (tp * 2.5) / 100 : 0;
      const odCommission = !isTpOnly ? (odPremium * 15.0) / 100 : 0;
      const paCommission = !isSaod ? (pa * 15.0) / 100 : 0;
      const grossCommission = tpCommission + odCommission + paCommission;
      const tds = (grossCommission * 5.0) / 100;
      const commissionAfterTds = Math.max(0, grossCommission - tds);

      return {
        key,
        name,
        psuDef,
        policyType,
        isSaod,
        isTpOnly,
        idv: isTpOnly ? 0 : idv,
        effectiveOdRate: isTpOnly ? 0 : effectiveOdRate,
        dtd: isTpOnly ? 0 : activeDtd,
        ncb: isTpOnly ? 0 : effectiveCurrentNcb,
        previousNcb,
        currentNcb: isTpOnly ? 0 : effectiveCurrentNcb,
        hadPreviousClaim,
        hasOwnershipTransfer,
        basicOd,
        dtdDiscountAmount,
        ncbDiscountAmount,
        totalOdSavings,
        odPremium,
        imt23,
        imt47,
        statutoryTp,
        tp,
        pa,
        driverLiability,
        netTp,
        netPremium,
        cgst,
        sgst,
        gst,
        grossPremium,
        grossCommission,
        commissionAfterTds,
      };
    });
  }, [
    vehicleClass,
    cc,
    kw,
    fuel,
    effectiveOdRate,
    idv,
    dtd,
    effectiveCurrentNcb,
    previousNcb,
    hadPreviousClaim,
    hasOwnershipTransfer,
    includeImt23,
    includeImt47,
    includeCpa,
    includeDriver,
    customDiscounts,
    isSaod,
    isTpOnly,
    policyType,
  ]);

  const activeResult = useMemo(() => {
    return results.find((r) => r.key === selectedInsurer) || results[0];
  }, [results, selectedInsurer]);

  // Copy WhatsApp Quotation
  const handleCopyQuote = async () => {
    const textToCopy = isSaod
      ? `*MOTOR INSURANCE QUOTATION (STANDALONE OWN DAMAGE - SAOD)*
━━━━━━━━━━━━━━━━━━━━━━━━━
🚗 *Vehicle:* ${make || model ? `${make} ${model}`.trim() : "Motor Vehicle"}
🔢 *Reg No:* ${regNo || "PENDING"}
🛡️ *Insurer:* ${activeResult.name} (${activeResult.key})
📜 *Policy Type:* Standalone Own Damage (SAOD / OD Only)
💰 *IDV (Vehicle Value):* ${money(activeResult.idv)}
━━━━━━━━━━━━━━━━━━━━━━━━━
*SECTION A: OWN DAMAGE (OD)*
• Basic OD (${pct(activeResult.effectiveOdRate)}): ${money(activeResult.basicOd)}
${activeResult.imt23 > 0 ? `• IMT-23 (Lamps/Tyres/Tubes): +${money(activeResult.imt23)}\n` : ""}${activeResult.imt47 > 0 ? `• IMT-47 (Overturning Risk): +${money(activeResult.imt47)}\n` : ""}• DTD Discount (${activeResult.dtd}%): -${money(activeResult.dtdDiscountAmount)}
${activeResult.currentNcb > 0 ? `• Current NCB Bonus (${activeResult.currentNcb}% | Prev: ${activeResult.previousNcb}%): -${money(activeResult.ncbDiscountAmount)}\n` : `• Current NCB: 0% (${activeResult.hadPreviousClaim ? "Claim lodged in expiring policy" : activeResult.hasOwnershipTransfer ? "Ownership transfer" : "Nil NCB"})\n`}👉 *Net Own Damage (A):* ${money(activeResult.odPremium)}

*SECTION B: THIRD PARTY (TP)*
• Status: Active under Multi-Year Policy till Future Date (₹0)

━━━━━━━━━━━━━━━━━━━━━━━━━
*TOTAL PAYABLE PREMIUM:*
• Net OD Premium: ${money(activeResult.netPremium)}
• CGST (9%): ${money(activeResult.cgst)}
• SGST (9%): ${money(activeResult.sgst)}
• Total 18% GST: ${money(activeResult.gst)}
⭐ *TOTAL GROSS PAYABLE:* *${money(activeResult.grossPremium)}*
🎉 *Total Discount Savings:* ${money(activeResult.totalOdSavings)}
━━━━━━━━━━━━━━━━━━━━━━━━━`
      : isTpOnly
      ? `*MOTOR INSURANCE QUOTATION (LIABILITY ONLY / TP)*
━━━━━━━━━━━━━━━━━━━━━━━━━
🚗 *Vehicle:* ${make || model ? `${make} ${model}`.trim() : "Motor Vehicle"}
🔢 *Reg No:* ${regNo || "PENDING"}
🛡️ *Insurer:* ${activeResult.name} (${activeResult.key})
📜 *Policy Type:* Liability Only (Third Party / Act Only)
💰 *IDV (Vehicle Value):* N/A (Disabled for TP Only)
━━━━━━━━━━━━━━━━━━━━━━━━━
*THIRD PARTY LIABILITY (TP)*
• Basic Statutory TP: ${money(activeResult.tp)}
${activeResult.pa > 0 ? `• Owner-Driver CPA (₹15L): +${money(activeResult.pa)}\n` : ""}${activeResult.driverLiability > 0 ? `• Paid Driver Liability: +${money(activeResult.driverLiability)}\n` : ""}👉 *Net Liability (TP):* ${money(activeResult.netTp)}
━━━━━━━━━━━━━━━━━━━━━━━━━
*TOTAL PAYABLE PREMIUM:*
• Net Premium: ${money(activeResult.netPremium)}
• CGST (9%): ${money(activeResult.cgst)}
• SGST (9%): ${money(activeResult.sgst)}
• Total 18% GST: ${money(activeResult.gst)}
⭐ *TOTAL GROSS PAYABLE:* *${money(activeResult.grossPremium)}*
━━━━━━━━━━━━━━━━━━━━━━━━━`
      : `*MOTOR INSURANCE QUOTATION - AGENTS INDIA*
━━━━━━━━━━━━━━━━━━━━━━━━━
🚜 *Vehicle:* ${make || model ? `${make} ${model}`.trim() : "Commercial / Private Vehicle"}
🔢 *Reg No:* ${regNo || "PENDING"}
🛡️ *Insurer:* ${activeResult.name} (${activeResult.key})
💰 *IDV (Vehicle Value):* ${money(activeResult.idv)}
━━━━━━━━━━━━━━━━━━━━━━━━━
*SECTION A: OWN DAMAGE (OD)*
• Basic OD (${pct(activeResult.effectiveOdRate)}): ${money(activeResult.basicOd)}
${activeResult.imt23 > 0 ? `• IMT-23 (Lamps/Tyres/Tubes): +${money(activeResult.imt23)}\n` : ""}${activeResult.imt47 > 0 ? `• IMT-47 (Overturning Risk): +${money(activeResult.imt47)}\n` : ""}• DTD Discount (${activeResult.dtd}%): -${money(activeResult.dtdDiscountAmount)}
${activeResult.currentNcb > 0 ? `• Current NCB Bonus (${activeResult.currentNcb}% | Prev: ${activeResult.previousNcb}%): -${money(activeResult.ncbDiscountAmount)}\n` : `• Current NCB: 0% (${activeResult.hadPreviousClaim ? "Claim lodged in expiring policy" : activeResult.hasOwnershipTransfer ? "Ownership transfer" : "Nil NCB"})\n`}${iibData ? `🛡️ *IIB Claims Status:* ${iibData.hasClaim ? `⚠️ Claim Found (${money(iibData.claims[0]?.claimAmount)}) • 0% NCB` : `✓ Claim-Free Record (0 Claims) • ${iibData.entitledRenewalNcb}% NCB`} (Ref: ${iibData.queryRef})\n` : ""}👉 *Net Own Damage (A):* ${money(activeResult.odPremium)}

*SECTION B: THIRD PARTY (TP)*
• Basic Statutory TP: ${money(activeResult.tp)}
${activeResult.pa > 0 ? `• Owner-Driver CPA (₹15L): +${money(activeResult.pa)}\n` : ""}${activeResult.driverLiability > 0 ? `• Paid Driver Liability: +${money(activeResult.driverLiability)}\n` : ""}👉 *Net Liability (B):* ${money(activeResult.netTp)}

━━━━━━━━━━━━━━━━━━━━━━━━━
*TOTAL PAYABLE PREMIUM:*
• Net Premium (A + B): ${money(activeResult.netPremium)}
• CGST (9%): ${money(activeResult.cgst)}
• SGST (9%): ${money(activeResult.sgst)}
• Total 18% GST: ${money(activeResult.gst)}
⭐ *TOTAL GROSS PAYABLE:* *${money(activeResult.grossPremium)}*
🎉 *Total Discount Savings:* ${money(activeResult.totalOdSavings)}
━━━━━━━━━━━━━━━━━━━━━━━━━`;

    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 3000);
    } catch {
      // Fallback
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 pb-16 print:bg-white print:p-0">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* HEADER BAR (Hidden on print) */}
        <header className="mb-6 flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white uppercase tracking-wider">
                Agents India
              </span>
              <span className="rounded-md bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-900">
                Simple Calculator
              </span>
              <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                Live Range Bar Enabled
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Simple Motor Premium Calculator
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Instant calculation across 5 key levers: <strong>Class</strong>, <strong>CC</strong>, <strong>Zone</strong>, <strong>Year</strong>, and <strong>IDV (interactive modification range slider)</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 px-4 text-xs font-black text-rose-700 hover:bg-rose-100 hover:border-rose-300 transition shadow-xs active:scale-95 cursor-pointer"
              title="Reset all inputs, vehicle data, uploaded files and calculation"
            >
              <svg className="h-4 w-4 text-rose-600" fill="none" viewBox="0 0 24 24" strokeWidth={2.3} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
              </svg>
              <span>Reset All Data</span>
            </button>

            <Link
              href="/agent/motor"
              className="inline-flex h-10 items-center justify-center rounded-xl bg-blue-50 px-4 text-xs font-bold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-100 transition"
            >
              ⚡ Full Document OCR Suite
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-300 px-4 text-xs font-semibold hover:bg-slate-50 transition"
            >
              ← Dashboard
            </Link>
          </div>
        </header>

        {/* RESET CONFIRMATION TOAST */}
        {resetToast && (
          <div className="mb-6 flex items-center justify-between rounded-xl bg-rose-600 px-4 py-3 text-xs font-bold text-white shadow-md transition print:hidden">
            <div className="flex items-center gap-2">
              <span className="text-base">✓</span>
              <span>All calculator levers, vehicle details, uploaded documents, and quotes have been reset!</span>
            </div>
            <button
              type="button"
              onClick={() => setResetToast(false)}
              className="rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-extrabold hover:bg-white/30 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* PARIVAHAN (VAHAN SEWA) VEHICLE NUMBER AUTO-FETCH CARD */}
        <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 border-l-4 border-l-blue-600 print:hidden">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-100 text-blue-700 font-black text-sm">
                  🚗
                </span>
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                  Parivahan (Vahan Sewa) Vehicle Auto-Fetch
                </h2>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                  MoRTH Live Connect
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Enter any Indian vehicle registration number to instantly auto-fetch official RTO registration, Class, CC, Mfg Year, Fuel & active insurance status.
              </p>
            </div>

            {/* QUICK PRESET CHIPS */}
            <div className="flex flex-wrap items-center gap-1.5 self-start md:self-auto">
              <span className="text-[10px] font-bold text-slate-400">Quick Test:</span>
              <button
                type="button"
                onClick={() => {
                  setVahanInput("KL51R6456");
                  handleParivahanLookup("KL51R6456");
                }}
                className="rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 px-2 py-1 font-mono text-[11px] font-bold text-slate-700 transition cursor-pointer"
                title="Maruti Baleno Delta (KL-51-R-6456 - SAOD & Claim Free)"
              >
                KL51R6456 (Baleno - Claim Free)
              </button>
              <button
                type="button"
                onClick={() => {
                  setVahanInput("KL17S4430");
                  handleParivahanLookup("KL17S4430");
                }}
                className="rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-700 px-2 py-1 font-mono text-[11px] font-bold text-slate-700 transition cursor-pointer"
                title="JCB 3DX (KL-17-S-4430 - CEV & 1 Claim Detected)"
              >
                KL17S4430 (JCB - Claim Found ⚠️)
              </button>
              <button
                type="button"
                onClick={() => {
                  setVahanInput("KL35M8057");
                  handleParivahanLookup("KL35M8057");
                }}
                className="rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 px-2 py-1 font-mono text-[11px] font-bold text-slate-700 transition cursor-pointer"
                title="Honda Activa 6G (KL-35-M-8057 - 2W & Claim Free)"
              >
                KL35M8057 (Activa - Clean)
              </button>
            </div>
          </div>

          {/* NUMBER PLATE INPUT FORM */}
          <div className="mt-4 flex flex-col sm:flex-row items-stretch gap-2.5">
            <div className="relative flex-1 flex items-center rounded-xl border-2 border-slate-300 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100 bg-white shadow-2xs overflow-hidden transition">
              {/* INDIAN NUMBER PLATE IND STRIP */}
              <div className="flex items-center gap-1 bg-blue-700 px-3 py-2 text-white font-black text-xs shrink-0 select-none">
                <span className="text-sm">🇮🇳</span>
                <span className="tracking-widest">IND</span>
              </div>
              <input
                type="text"
                value={vahanInput}
                onChange={(e) => {
                  setVahanInput(e.target.value.toUpperCase());
                  setVahanError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleParivahanLookup();
                  }
                }}
                placeholder="ENTER VEHICLE NUMBER (e.g. KL51R6456)"
                className="h-11 w-full px-3 text-sm font-black uppercase tracking-widest text-slate-900 outline-none placeholder:font-medium placeholder:text-slate-400 placeholder:tracking-normal"
              />
            </div>

            <button
              type="button"
              disabled={vahanBusy || !vahanInput.trim()}
              onClick={() => handleParivahanLookup()}
              className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-black text-white shadow-sm hover:bg-blue-700 transition cursor-pointer shrink-0 active:scale-95 ${
                vahanBusy || !vahanInput.trim() ? "opacity-60 cursor-not-allowed" : ""
              }`}
            >
              {vahanBusy ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>Connecting to Parivahan...</span>
                </>
              ) : (
                <>
                  <span>⚡ Auto Fetch RC Details</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={iibBusy || !vahanInput.trim()}
              onClick={() => handleIibClaimTrack()}
              className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-purple-700 px-5 text-xs font-black text-white shadow-sm hover:bg-purple-800 transition cursor-pointer shrink-0 active:scale-95 ${
                iibBusy || !vahanInput.trim() ? "opacity-60 cursor-not-allowed" : ""
              }`}
              title="Query Insurance Information Bureau of India (IRDAI V-Sewa) for claims history"
            >
              {iibBusy ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>Querying IIB Portal...</span>
                </>
              ) : (
                <>
                  <span>🛡️ Track Claims on IIB</span>
                </>
              )}
            </button>
          </div>

          {/* VAHAN FEEDBACK MESSAGE / BANNER */}
          {vahanSuccess && (
            <div className="mt-3 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-950 flex items-start gap-2 shadow-2xs">
              <span className="text-base text-emerald-700 font-bold shrink-0">✓</span>
              <div className="flex-1 font-semibold leading-relaxed">{vahanSuccess}</div>
            </div>
          )}

          {vahanError && (
            <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-950 flex items-start gap-2 shadow-2xs">
              <span className="text-base text-rose-700 font-bold shrink-0">⚠️</span>
              <div className="flex-1 font-semibold leading-relaxed">{vahanError}</div>
            </div>
          )}

          {/* IIB CLAIMS STATUS BANNER (PARIVAHAN INTEGRATED) */}
          {iibData && (
            <div className={`mt-3 rounded-xl p-3 text-xs border shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 ${
              iibData.hasClaim
                ? "bg-red-50 border-red-200 text-red-950"
                : "bg-purple-50 border-purple-200 text-purple-950"
            }`}>
              <div className="flex items-start gap-2">
                <span className="text-base shrink-0">{iibData.hasClaim ? "⚠️" : "🛡️"}</span>
                <div>
                  <div className="flex items-center gap-2 font-bold">
                    <span>IIB National Claims Record:</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      iibData.hasClaim
                        ? "bg-red-200 text-red-950"
                        : "bg-emerald-100 text-emerald-900 border border-emerald-300"
                    }`}>
                      {iibData.hasClaim ? "CLAIM DETECTED (0% NCB)" : "CLAIM-FREE (NCB APPROVED)"}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-700">
                    {iibData.hasClaim ? (
                      <>
                        Own Damage Claim of <strong>{money(iibData.claims[0]?.claimAmount)}</strong> on {iibData.claims[0]?.lossDate} ({iibData.claims[0]?.insurer}). Expiring NCB forfeited pursuant to IRDAI GR.27.
                      </>
                    ) : (
                      <>
                        Zero claims lodged in expiring tenure ({iibData.previousPolicy?.insurer}). Entitled to step up to <strong>{iibData.entitledRenewalNcb}%</strong> renewal NCB.
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIibModal(true)}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white px-3 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer shrink-0"
              >
                <span>📄 View IIB Certificate</span>
              </button>
            </div>
          )}

          {iibError && (
            <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-950 flex items-start gap-2 shadow-2xs">
              <span className="text-base text-rose-700 font-bold shrink-0">⚠️</span>
              <div className="flex-1 font-semibold leading-relaxed">IIB Portal: {iibError}</div>
            </div>
          )}

          {/* PARIVAHAN RC OWNER & VEHICLE IDENTIFICATION CARD (1ST SEARCH) */}
          {(ownerName || chassisNo || engineNo) && (
            <div className="mt-4 rounded-2xl bg-gradient-to-r from-blue-50/90 via-indigo-50/60 to-white border-2 border-blue-200 p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-2.5 mb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-blue-700 text-white font-bold text-xs shadow-2xs">
                    RC
                  </span>
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                      Parivahan Vahan Sewa • Registered Owner & Vehicle Particulars
                    </h3>
                    <div className="text-[11px] text-slate-500">
                      Official MoRTH Transport National Register Record
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isMaskedOnVahan ? (
                    <span className="rounded-lg bg-amber-100 text-amber-950 font-black text-[10px] px-2 py-0.5 border border-amber-300">
                      🔒 Vahan Privacy Masked
                    </span>
                  ) : (
                    <span className="rounded-lg bg-emerald-100 text-emerald-900 font-extrabold text-[10px] px-2 py-0.5 border border-emerald-300">
                      ✓ RC Verified
                    </span>
                  )}
                  <span className="rounded-lg bg-blue-100 text-blue-950 font-bold text-[10px] px-2 py-0.5 border border-blue-200">
                    {policyType === "LIABILITY_ONLY" ? "Initial Mode: Statutory TP Rate Only" : policyType}
                  </span>

                  {/* EDIT DETAILS BUTTON */}
                  <button
                    type="button"
                    onClick={() => setIsEditingParticulars(!isEditingParticulars)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition shadow-2xs cursor-pointer ${
                      isEditingParticulars
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white font-black"
                        : "bg-white hover:bg-blue-50 text-blue-700 border border-blue-200"
                    }`}
                  >
                    <span>{isEditingParticulars ? "✓ Save Particulars" : "✏️ Edit Details"}</span>
                  </button>

                  {/* DIRECT AUTO-FILL FROM RC / POLICY SHORTCUT */}
                  <label className="inline-flex items-center gap-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700 transition shadow-2xs cursor-pointer">
                    <span>📄 Auto-Fill from RC / Policy</span>
                    <input
                      type="file"
                      accept=".pdf,image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          handleFilesAutoRead(e.target.files);
                        }
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* PRIVACY GUIDANCE BANNER WHEN VAHAN MASKS OWNER DETAILS */}
              {(isMaskedOnVahan || ownerName.includes("REGISTERED OWNER")) && (
                <div className="mb-3 rounded-xl bg-amber-50/90 border border-amber-300 p-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                  <div className="flex items-center gap-2">
                    <span className="text-base shrink-0">🔒</span>
                    <div className="leading-relaxed">
                      <strong>MoRTH Privacy Notice:</strong> Public Parivahan masks personal owner names & street addresses under DPDP Act regulations. 
                      You can click <strong>✏️ Edit Details</strong> to enter customer particulars or click <strong>📄 Auto-Fill from RC / Policy</strong> to auto-read them directly.
                    </div>
                  </div>
                  {!isEditingParticulars && (
                    <button
                      type="button"
                      onClick={() => setIsEditingParticulars(true)}
                      className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-black text-[11px] px-2.5 py-1 cursor-pointer transition shadow-2xs shrink-0"
                    >
                      ✏️ Edit Now
                    </button>
                  )}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                {/* 1. OWNER NAME */}
                <div className={`rounded-xl border p-3 shadow-2xs transition ${
                  isEditingParticulars ? "bg-blue-50/50 border-blue-400 ring-2 ring-blue-100" : "bg-white border-slate-200"
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      👤 Registered Owner Name
                    </span>
                    {!isEditingParticulars && (
                      <button
                        type="button"
                        onClick={() => setIsEditingParticulars(true)}
                        className="text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  {isEditingParticulars ? (
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Customer / Owner Name"
                      className="mt-1 w-full rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-sm font-black text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                  ) : (
                    <div 
                      onClick={() => setIsEditingParticulars(true)}
                      className="mt-1 font-black text-slate-900 text-sm cursor-pointer hover:text-blue-700 transition"
                      title="Click to edit owner name"
                    >
                      {ownerName || "Click to enter Owner Name"}
                    </div>
                  )}
                  <div className="text-[10px] text-blue-700 font-semibold mt-0.5">
                    {isMaskedOnVahan ? "Editable • Enter customer name" : "As per RTO / RC Records"}
                  </div>
                </div>

                {/* 2. CHASSIS NUMBER */}
                <div className={`rounded-xl border p-3 shadow-2xs transition ${
                  isEditingParticulars ? "bg-blue-50/50 border-blue-400 ring-2 ring-blue-100" : "bg-white border-slate-200"
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      🔢 Chassis (VIN) Number
                    </span>
                    {!isEditingParticulars && (
                      <button
                        type="button"
                        onClick={() => setIsEditingParticulars(true)}
                        className="text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  {isEditingParticulars ? (
                    <input
                      type="text"
                      value={chassisNo}
                      onChange={(e) => setChassisNo(e.target.value.toUpperCase())}
                      placeholder="Chassis (VIN) Number"
                      className="mt-1 w-full rounded-lg border border-blue-400 bg-white px-2 py-1 font-mono text-xs font-black text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                  ) : (
                    <div 
                      onClick={() => setIsEditingParticulars(true)}
                      className="mt-1 font-mono font-black text-slate-900 text-xs tracking-wider cursor-pointer hover:text-blue-700 transition"
                      title="Click to edit chassis number"
                    >
                      {chassisNo || "N/A"}
                    </div>
                  )}
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Vehicle Identification No
                  </div>
                </div>

                {/* 3. ENGINE NUMBER */}
                <div className={`rounded-xl border p-3 shadow-2xs transition ${
                  isEditingParticulars ? "bg-blue-50/50 border-blue-400 ring-2 ring-blue-100" : "bg-white border-slate-200"
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      ⚙️ Engine Number
                    </span>
                    {!isEditingParticulars && (
                      <button
                        type="button"
                        onClick={() => setIsEditingParticulars(true)}
                        className="text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  {isEditingParticulars ? (
                    <input
                      type="text"
                      value={engineNo}
                      onChange={(e) => setEngineNo(e.target.value.toUpperCase())}
                      placeholder="Engine Number"
                      className="mt-1 w-full rounded-lg border border-blue-400 bg-white px-2 py-1 font-mono text-xs font-black text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                  ) : (
                    <div 
                      onClick={() => setIsEditingParticulars(true)}
                      className="mt-1 font-mono font-black text-slate-900 text-xs tracking-wider cursor-pointer hover:text-blue-700 transition"
                      title="Click to edit engine number"
                    >
                      {engineNo || "N/A"}
                    </div>
                  )}
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {cc ? `${cc} cc` : "Capacity"} • {fuel || "Fuel"}
                  </div>
                </div>

                {/* 4. RTO & REGISTRATION DATE */}
                <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    🏛️ RTO & Reg Date
                  </span>
                  <div className="mt-1 font-black text-slate-900 text-xs">
                    {rtoOffice || "RTO Office"}
                  </div>
                  <div className="text-[10px] text-indigo-700 font-bold mt-0.5">
                    {registrationDate ? `Reg Date: ${registrationDate}` : `Year: ${mfgYear || "N/A"}`}
                  </div>
                </div>

                {/* FULL ADDRESS ROW */}
                <div className={`sm:col-span-2 lg:col-span-4 rounded-xl border p-3 shadow-2xs transition ${
                  isEditingParticulars ? "bg-blue-50/50 border-blue-400 ring-2 ring-blue-100" : "bg-white border-slate-200"
                }`}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-base text-slate-400 shrink-0">🏠</span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Permanent Registered Address
                      </span>
                    </div>
                    {!isEditingParticulars && (
                      <button
                        type="button"
                        onClick={() => setIsEditingParticulars(true)}
                        className="text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
                      >
                        Edit Address
                      </button>
                    )}
                  </div>
                  {isEditingParticulars ? (
                    <textarea
                      value={ownerAddress}
                      onChange={(e) => setOwnerAddress(e.target.value)}
                      rows={2}
                      placeholder="Enter Full Permanent Street Address, City, PIN"
                      className="w-full rounded-lg border border-blue-400 bg-white p-2.5 text-xs font-bold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                  ) : (
                    <div 
                      onClick={() => setIsEditingParticulars(true)}
                      className="mt-0.5 font-bold text-slate-800 leading-relaxed text-xs cursor-pointer hover:text-blue-700 transition"
                      title="Click to edit address"
                    >
                      {ownerAddress || "Click to enter Permanent Address"}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* SINGLE UPLOAD DROPZONE: RC & OLD POLICY MULTI-SELECTION WITH INSTANT AUTO-READ */}
        <section className="mb-6 rounded-2xl border-2 border-dashed border-blue-300 bg-gradient-to-b from-blue-50/80 via-white to-slate-50 p-5 shadow-sm transition print:hidden">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                handleFilesAutoRead(e.dataTransfer.files);
              }
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition ${
              isDragging
                ? "border-blue-600 bg-blue-100/70 scale-[1.005]"
                : "border-slate-300 hover:border-blue-400 bg-white/70"
            }`}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 shadow-xs">
              {ocrBusy ? (
                <span className="h-7 w-7 animate-spin rounded-full border-3 border-blue-600 border-t-transparent" />
              ) : (
                <svg
                  className="h-7 w-7"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                  />
                </svg>
              )}
            </div>

            <h2 className="mt-3 text-base font-extrabold text-slate-900">
              Upload RC & Old Policy (Single Upload • Multi-Selection • Auto-Read)
            </h2>
            <p className="mt-1 text-xs text-slate-600 max-w-xl mx-auto">
              Select or drag & drop <strong>RC Smart Card / Certificate</strong> and <strong>Previous Insurance Policy</strong> together.
              AI OCR automatically reads and fills the 5 core levers: <strong>Class</strong>, <strong>CC</strong>, <strong>Mfg Year</strong>, <strong>IDV</strong>, and <strong>NCB %</strong> immediately.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <label
                htmlFor="multi-file-upload-input"
                className={`inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 cursor-pointer transition ${
                  ocrBusy ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                {ocrBusy ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Auto-Reading Document(s)...
                  </>
                ) : (
                  <>📁 Browse Files (Select Multiple)</>
                )}
              </label>

              <input
                id="multi-file-upload-input"
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
                disabled={ocrBusy}
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleFilesAutoRead(e.target.files);
                  }
                  e.target.value = "";
                }}
                className="hidden"
              />

              <span className="text-xs text-slate-400 font-medium">
                Supports PDF, JPG, PNG (Select RC + Policy simultaneously)
              </span>
            </div>

            {/* UPLOADED FILES CHIPS */}
            {uploadedFiles.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-slate-200 pt-3">
                <span className="text-xs font-semibold text-slate-500">Selected Files:</span>
                {uploadedFiles.map((f, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1 text-xs font-bold text-blue-800"
                  >
                    📄 {f.name}
                    <span className="text-[10px] text-blue-500 font-normal">
                      ({Math.round(f.size / 1024)} KB)
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* AUTO-READ REVIEW & CONFIRMATION PANEL (CC, CLASS, YEAR, IDV, NCB) */}
          {ocrResult && (
            <div
              className={`mt-4 rounded-2xl border-2 p-5 transition shadow-sm ${
                isOcrConfirmed
                  ? "border-emerald-300 bg-gradient-to-b from-emerald-50/70 via-white to-slate-50"
                  : "border-blue-400 bg-gradient-to-b from-blue-50/90 via-white to-indigo-50/40 ring-2 ring-blue-200"
              }`}
            >
              {/* HEADER WITH CONFIRM BUTTON */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl text-base shadow-xs ${
                      isOcrConfirmed ? "bg-emerald-600 text-white" : "bg-blue-600 text-white"
                    }`}
                  >
                    {isOcrConfirmed ? "✓" : "📋"}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-slate-900">
                        {isOcrConfirmed
                          ? "✓ Auto-Read Levers Confirmed & Active"
                          : "Review & Confirm Auto-Read Levers (CC, Class, Year)"}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          isOcrConfirmed
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : "bg-blue-100 text-blue-800 border border-blue-300 animate-pulse"
                        }`}
                      >
                        {isOcrConfirmed ? "Confirmed by Agent" : "Action Required: Click Confirm"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {isOcrConfirmed
                        ? `Confirmed levers: ${ocrResult.vehicleClass} • ${ocrResult.cc}cc • Mfg Year ${ocrResult.year} • IDV ${money(ocrResult.idv)}. Calculations live.`
                        : "Verify the auto-extracted CC, Class, Year, and IDV below and click 'Confirm Levers & Calculate'."}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!isOcrConfirmed ? (
                    <button
                      type="button"
                      onClick={handleConfirmOcrLevers}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 px-5 py-2.5 text-xs font-black text-white shadow-md transition cursor-pointer"
                    >
                      <span>✓ Confirm Levers & Calculate</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsOcrConfirmed(false)}
                      className="rounded-lg bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition cursor-pointer"
                    >
                      Re-verify
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setOcrResult(null);
                      setOcrMessage("");
                      setUploadedFiles([]);
                      setIsOcrConfirmed(false);
                    }}
                    className="rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600 transition cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>

              {/* 5 AUTO-READ LEVERS GRID */}
              <div className="mt-4 grid gap-3 grid-cols-2 sm:grid-cols-5">
                {/* 1. CLASS */}
                <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    1. Vehicle Class
                  </span>
                  <div className="mt-1 flex items-center gap-1.5 font-black text-xs text-slate-900">
                    <span>
                      {ocrResult.vehicleClass === "MISC_D_CEV"
                        ? "🚜"
                        : ocrResult.vehicleClass === "PRIVATE_CAR"
                        ? "🚗"
                        : "🏍️"}
                    </span>
                    <span>
                      {ocrResult.vehicleClass === "MISC_D_CEV"
                        ? "JCB / Excavator"
                        : ocrResult.vehicleClass === "PRIVATE_CAR"
                        ? "Private Car (LMV)"
                        : "Two Wheeler"}
                    </span>
                  </div>
                  <div className="text-[10px] text-blue-700 font-semibold">{ocrResult.vehicleClass}</div>
                </div>

                {/* 2. CC */}
                <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    2. Engine CC
                  </span>
                  <div className="mt-1 font-black text-base text-slate-900">
                    {ocrResult.cc > 0 ? `${ocrResult.cc} cc` : "Pending"}
                  </div>
                  <div className="text-[10px] text-slate-500">Cubic Capacity</div>
                </div>

                {/* 3. YEAR & AGE */}
                <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    3. Mfg Year / Age
                  </span>
                  <div className="mt-1 font-black text-base text-slate-900">
                    {ocrResult.year > 0 ? ocrResult.year : "N/A"}
                  </div>
                  <div className="text-[10px] text-indigo-700 font-bold">
                    {ocrResult.year > 0 ? `Age: ${ocrResult.age} yrs` : "Age: 0 yrs"}
                  </div>
                </div>

                {/* 4. IDV */}
                <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    4. Detected IDV
                  </span>
                  <div className="mt-1 font-black text-base text-blue-900">
                    {ocrResult.policyType === "LIABILITY_ONLY" ? (
                      <span className="text-amber-800 text-sm">Disabled (₹0)</span>
                    ) : (
                      money(ocrResult.idv)
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {ocrResult.policyType === "LIABILITY_ONLY"
                      ? "Liability Only (TP)"
                      : ocrResult.policyType === "STANDALONE_OD"
                      ? "Standalone OD Value"
                      : "Insured Declared Value"}
                  </div>
                </div>

                {/* 5. NCB (IRDAI GR.27) */}
                <div className="col-span-2 sm:col-span-1 rounded-xl bg-white border border-purple-200 p-3 shadow-2xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700">
                    5. Policy & NCB
                  </span>
                  <div className="mt-1 font-black text-xs text-purple-950">
                    {ocrResult.policyType === "LIABILITY_ONLY" ? (
                      <span className="text-amber-800 font-extrabold">⚖️ TP Only</span>
                    ) : ocrResult.policyType === "STANDALONE_OD" ? (
                      <span className="text-teal-900 font-extrabold">🚗 SAOD: {getNextNcbTier(ocrResult.ncb)}%</span>
                    ) : (
                      `Renewal: ${getNextNcbTier(ocrResult.ncb)}%`
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {ocrResult.policyType === "LIABILITY_ONLY"
                      ? (ocrResult.isPreviousPolicyLiabilityOnly ? "Prev: Liability Only" : "Prev: Nil Policy")
                      : ocrResult.policyType === "STANDALONE_OD"
                      ? (ocrResult.ncb > 0 ? `SAOD Exp: ${ocrResult.ncb}%` : "SAOD (Exp: 0%)")
                      : (ocrResult.ncb > 0 ? `Expiring: ${ocrResult.ncb}%` : "Expiring: 0% (Doc no NCB)")}
                  </div>
                </div>
              </div>

              {/* VEHICLE IDENTIFIER DETAILS & ACTION BAR */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="font-bold text-slate-500">Vehicle:</span>
                  <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 font-mono font-bold text-slate-900">
                    {ocrResult.regNo || "KL-35-M-8057"}
                  </span>
                  {(ocrResult.make || ocrResult.model) && (
                    <span className="font-semibold text-slate-700">
                      {ocrResult.make} {ocrResult.model}
                    </span>
                  )}
                </div>

                {!isOcrConfirmed && (
                  <button
                    type="button"
                    onClick={handleConfirmOcrLevers}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 px-6 py-2.5 text-xs font-black text-white shadow-md transition cursor-pointer"
                  >
                    <span>✓ Confirm & Calculate Levers</span>
                    <span className="text-emerald-200">→</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* FALLBACK STATUS MESSAGE (IF BUSY OR ERROR) */}
          {ocrMessage && !ocrResult && (
            <div className="mt-3 rounded-xl p-3 text-xs font-semibold flex items-center justify-between gap-3 bg-amber-100 text-amber-950 border border-amber-300">
              <div className="flex items-center gap-2">
                <span className="text-base">ℹ️</span>
                <div>{ocrMessage}</div>
              </div>
            </div>
          )}
        </section>

        {/* MAIN CALCULATOR GRID */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* LEFT 7 COLS: THE 5 CORE LEVER CONTROLS */}
          <div className="space-y-6 lg:col-span-7 print:hidden">
            {/* LEVER CARD: SIMPLE CALCULATOR DIALS */}
            <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-extrabold text-base text-slate-900">
                  Calculator Controls (5 Levers)
                </h2>
                <div className="flex items-center gap-2">
                  {ocrResult && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                        isOcrConfirmed
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-blue-50 text-blue-800 border-blue-200 animate-pulse"
                      }`}
                    >
                      {isOcrConfirmed ? "✓ Levers Confirmed" : "⚡ Levers Auto-Read"}
                    </span>
                  )}
                  <span className="text-xs font-semibold text-slate-500 hidden sm:inline">
                    0ms Live Calculation
                  </span>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-1 text-xs font-black text-rose-700 transition shadow-xs active:scale-95 cursor-pointer"
                    title="Reset all levers and vehicle details"
                  >
                    <svg className="h-3.5 w-3.5 text-rose-600" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                    </svg>
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* POLICY TYPE SELECTION (COMPREHENSIVE vs STANDALONE OD vs LIABILITY ONLY) */}
              <div className={`rounded-xl border p-3.5 transition ${
                isSaod
                  ? "border-teal-300 bg-teal-50/70 ring-1 ring-teal-200"
                  : isTpOnly
                  ? "border-amber-300 bg-amber-50/80 ring-1 ring-amber-200"
                  : "border-slate-200 bg-slate-50/70"
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                        Policy Type
                      </span>
                      {isSaod ? (
                        <span className="rounded bg-teal-200 text-teal-950 font-black text-[10px] px-2 py-0.5">
                          🚗 Standalone OD (SAOD)
                        </span>
                      ) : isTpOnly ? (
                        <span className="rounded bg-amber-200 text-amber-950 font-black text-[10px] px-2 py-0.5">
                          ⚖️ TP Only (IDV & Package Disabled)
                        </span>
                      ) : (
                        <span className="rounded bg-blue-100 text-blue-900 font-bold text-[10px] px-2 py-0.5">
                          🛡️ Comprehensive (OD + TP)
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {isSaod
                        ? "Third-Party (TP) liability is active under multi-year bundled policy till future date → Only Own Damage (OD) rate & IDV are calculated (TP is ₹0)."
                        : isTpOnly
                        ? "Previous policy nil or liability only → IDV and Package (OD) are disabled. Only TP values are needed & calculated."
                        : "Standard Package Policy covering both Own Damage (OD) & Third-Party (TP) Liability."}
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 shadow-2xs shrink-0 flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPolicyType("COMPREHENSIVE");
                        // Trigger IIB Claim Check automatically if vehicle registration number exists
                        const targetReg = (vahanInput || regNo || "").trim();
                        if (targetReg && !iibData && !iibBusy) {
                          handleIibClaimTrack(targetReg);
                        }
                        if (!hasPolicyUploaded) {
                          setPolicyUploadPrompt(true);
                        }
                        if (idv <= 0) {
                          const auto = calculateAutoIdv(vehicleClass, make, model, vehicleAge).idv || 25000;
                          setIdv(auto);
                          setBaseIdv(auto);
                        }
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                        policyType === "COMPREHENSIVE"
                          ? "bg-blue-600 text-white shadow-xs font-black"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                      }`}
                    >
                      <span>🛡️ Package</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPolicyType("STANDALONE_OD");
                        // Trigger IIB Claim Check automatically if vehicle registration number exists
                        const targetReg = (vahanInput || regNo || "").trim();
                        if (targetReg && !iibData && !iibBusy) {
                          handleIibClaimTrack(targetReg);
                        }
                        if (!hasPolicyUploaded) {
                          setPolicyUploadPrompt(true);
                        }
                        if (idv <= 0) {
                          const auto = calculateAutoIdv(vehicleClass, make, model, vehicleAge).idv || 25000;
                          setIdv(auto);
                          setBaseIdv(auto);
                        }
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                        isSaod
                          ? "bg-teal-600 text-white shadow-xs font-black"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                      }`}
                    >
                      <span>🚗 Standalone OD</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPolicyType("LIABILITY_ONLY");
                        setIdv(0);
                        setBaseIdv(0);
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                        isTpOnly
                          ? "bg-amber-600 text-white shadow-xs font-black"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                      }`}
                    >
                      <span>⚖️ Liability Only</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* MANDATORY PREVIOUS POLICY UPLOAD GATE (FOR COMPREHENSIVE & STANDALONE OD) */}
              {!isTpOnly && !hasPolicyUploaded && (
                <div className="rounded-2xl border-2 border-indigo-400/80 bg-gradient-to-r from-indigo-50/90 via-blue-50/60 to-amber-50/70 p-4 shadow-sm animate-fade-in">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-indigo-700 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                          Underwriting Requirement
                        </span>
                        <span className="text-xs font-black text-indigo-950">
                          📄 Mandatory Expiring Policy Document for {isSaod ? "Standalone OD" : "Package"}
                        </span>
                        {iibBusy && (
                          <span className="rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 border border-blue-300 animate-pulse flex items-center gap-1">
                            <span className="inline-block h-2 w-2 rounded-full bg-blue-600 animate-ping"></span>
                            Querying IIB National Portal...
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-indigo-900/90 leading-relaxed max-w-xl">
                        Switching to <strong>{isSaod ? "Standalone OD" : "Package"}</strong> requires uploading the previous expiring policy to verify coverage continuity & prior NCB. Uploading your policy PDF will <strong>automatically compute the renewal IDV with 10% annual depreciation</strong> and reconcile claim history with IIB.
                      </p>
                      {iibData && (
                        <div className="flex items-center gap-2 text-[11px] font-bold mt-1">
                          <span className="text-slate-600">IIB Verification:</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] ${iibData.hasClaim ? "bg-rose-100 text-rose-900 font-black" : "bg-emerald-100 text-emerald-900"}`}>
                            {iibData.hasClaim ? "⚠️ Prior Claim Recorded (NCB: 0%)" : `✓ Claim-Free (${iibData.claimsCount} claims) • Entitled Renewal NCB: ${iibData.entitledRenewalNcb}%`}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 px-4 py-2.5 text-xs font-black text-white shadow-md transition cursor-pointer">
                        <svg className="h-4 w-4 text-indigo-200" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
                        </svg>
                        <span>Upload Policy PDF / Image</span>
                        <input
                          type="file"
                          accept=".pdf,image/*,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) {
                              handlePolicyUploadAndAutoIdv(e.target.files);
                            }
                            e.target.value = "";
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setHasPolicyUploaded(true);
                          setPolicyUploadPrompt(false);
                        }}
                        className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700 transition cursor-pointer"
                        title="Skip policy upload and proceed with standard estimated IDV"
                      >
                        Skip & Use Est. IDV
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* CONFIRMED POLICY VERIFIED BANNER */}
              {!isTpOnly && hasPolicyUploaded && (
                <div className="rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50/50 p-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white font-black text-sm">
                      ✓
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-emerald-950">
                          Previous Policy Document Uploaded & Verified
                        </span>
                        <span className="rounded bg-emerald-200 text-emerald-900 font-extrabold text-[10px] px-2 py-0.5">
                          10% Depreciation Applied
                        </span>
                      </div>
                      <div className="text-[11px] text-emerald-800 mt-0.5">
                        Renewal IDV: <strong>{money(idv)}</strong> • Previous NCB: <strong>{previousNcb}%</strong> → Current Renewal NCB: <strong>{ncb}%</strong>
                        {iibData && ` • IIB Status: ${iibData.hasClaim ? "Claim Reported" : "Claim-Free"}`}
                      </div>
                    </div>
                  </div>
                  <label className="text-[11px] font-black text-emerald-800 hover:text-emerald-950 underline cursor-pointer">
                    Change Policy PDF
                    <input
                      type="file"
                      accept=".pdf,image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          handlePolicyUploadAndAutoIdv(e.target.files);
                        }
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              )}

              {/* LEVER 1: VEHICLE CLASS */}
              <div>
                <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  1. Vehicle Class (Category)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVehicleClass("MISC_D_CEV");
                      setIncludeImt23(true);
                      setIncludeImt47(true);
                      setIncludeDriver(true);
                      setDtd(80);
                      if (cc !== "4765") setCc("4765");
                      if (idv < 300000) {
                        setIdv(1650000);
                        setBaseIdv(1650000);
                      }
                    }}
                    className={`rounded-xl p-3 text-left border transition ${
                      vehicleClass === "MISC_D_CEV"
                        ? "border-blue-600 bg-blue-50 ring-2 ring-blue-100"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="text-base">🚜</div>
                    <div className="mt-1 font-black text-xs text-slate-900">JCB / Excavator</div>
                    <div className="text-[10px] text-slate-500">MISC-D CEV Class</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setVehicleClass("PRIVATE_CAR");
                      setIncludeImt23(false);
                      setIncludeImt47(false);
                      setIncludeDriver(true);
                      setDtd(70);
                      if (cc === "4765" || cc === "109" || !cc) setCc("1197");
                      if (idv > 2500000 || idv < 50000) {
                        const carIdv = calculateAutoIdv("PRIVATE_CAR", make, model, vehicleAge).idv || 450000;
                        setIdv(carIdv);
                        setBaseIdv(carIdv);
                      }
                    }}
                    className={`rounded-xl p-3 text-left border transition ${
                      vehicleClass === "PRIVATE_CAR"
                        ? "border-blue-600 bg-blue-50 ring-2 ring-blue-100"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="text-base">🚗</div>
                    <div className="mt-1 font-black text-xs text-slate-900">Private Car</div>
                    <div className="text-[10px] text-slate-500">4-Wheeler Passenger</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setVehicleClass("TWO_WHEELER");
                      setIncludeImt23(false);
                      setIncludeImt47(false);
                      setIncludeDriver(false);
                      setDtd(60);
                      if (cc === "4765" || cc === "1197" || !cc) setCc("109");
                      if (idv > 150000 || idv < 5000) {
                        const bikeIdv = calculateAutoIdv("TWO_WHEELER", make, model, vehicleAge).idv || 25000;
                        setIdv(bikeIdv);
                        setBaseIdv(bikeIdv);
                      }
                    }}
                    className={`rounded-xl p-3 text-left border transition ${
                      vehicleClass === "TWO_WHEELER"
                        ? "border-blue-600 bg-blue-50 ring-2 ring-blue-100"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="text-base">🏍️</div>
                    <div className="mt-1 font-black text-xs text-slate-900">Two Wheeler</div>
                    <div className="text-[10px] text-slate-500">Bike / Scooter</div>
                  </button>
                </div>
              </div>

              {/* LEVER 2, 3, 4 & OD RATE: CC, YEAR, ZONE, BASIC OD RATE % */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {/* LEVER 2: ENGINE CC */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    2. Engine CC (Capacity)
                  </label>
                  <input
                    type="number"
                    value={cc}
                    onChange={(e) => setCc(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="e.g. 4765"
                  />
                  <div className="mt-1 flex flex-wrap gap-1">
                    {vehicleClass === "MISC_D_CEV" ? (
                      <>
                        <button type="button" onClick={() => setCc("4765")} className="rounded bg-slate-100 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">4765cc (JCB)</button>
                        <button type="button" onClick={() => setCc("5883")} className="rounded bg-slate-100 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">5883cc (Heavy)</button>
                      </>
                    ) : vehicleClass === "PRIVATE_CAR" ? (
                      <>
                        <button type="button" onClick={() => setCc("998")} className="rounded bg-slate-100 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">≤1000</button>
                        <button type="button" onClick={() => setCc("1197")} className="rounded bg-slate-100 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">1197</button>
                        <button type="button" onClick={() => setCc("1498")} className="rounded bg-slate-100 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">1498</button>
                        <button type="button" onClick={() => setCc("1998")} className="rounded bg-slate-100 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">&gt;1500</button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => setCc("70")} className="rounded bg-slate-100 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">≤75</button>
                        <button type="button" onClick={() => setCc("109")} className="rounded bg-slate-100 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">110</button>
                        <button type="button" onClick={() => setCc("150")} className="rounded bg-slate-100 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">150</button>
                        <button type="button" onClick={() => setCc("350")} className="rounded bg-slate-100 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">350</button>
                      </>
                    )}
                  </div>
                </div>

                {/* LEVER 3: MFG YEAR / AGE */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">3. Mfg Year</label>
                    <span className="text-[11px] font-bold text-blue-700">Age: {vehicleAge} yrs</span>
                  </div>
                  <select
                    value={mfgYear}
                    onChange={(e) => setMfgYear(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="">-- Select Mfg Year --</option>
                    {[2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014, 2013, 2012, 2011, 2010, 2009, 2008, 2007, 2006, 2005].map((yr) => (
                      <option key={yr} value={String(yr)}>
                        {yr} ({currentYear - yr} Years Old)
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-[10px] text-slate-500">
                    Tariff Dep: ~{getDepreciationPercent(vehicleAge)}%
                  </span>
                </div>

                {/* LEVER 4: TARIFF ZONE */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    4. Tariff Zone
                  </label>
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value as Zone)}
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="B">Zone B (Kerala / Rest of India)</option>
                    <option value="A">Zone A (Metros: Mumbai, Delhi, etc.)</option>
                  </select>
                  <span className="mt-1 block text-[10px] text-slate-500">
                    Tariff: {pct(autoTariffRate)}
                  </span>
                </div>

                {/* BASIC OD RATE (%) DIAL WITH EDIT & RESET */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">
                      OD Rate (%)
                    </label>
                    {!isTpOnly && customOdRate && num(customOdRate) !== autoTariffRate && (
                      <button
                        type="button"
                        onClick={() => setCustomOdRate("")}
                        className="text-[10px] font-bold text-blue-600 hover:text-blue-800 underline cursor-pointer"
                        title="Reset to official Tariff rate"
                      >
                        Reset ({pct(autoTariffRate)})
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.001"
                      disabled={isTpOnly}
                      value={isTpOnly ? "0" : (customOdRate !== "" ? customOdRate : autoTariffRate)}
                      onChange={(e) => setCustomOdRate(e.target.value)}
                      placeholder={isTpOnly ? "Disabled" : String(autoTariffRate)}
                      className={`h-11 w-full rounded-xl border px-3 pr-8 text-sm font-bold outline-none transition ${
                        isTpOnly
                          ? "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
                          : customOdRate && num(customOdRate) !== autoTariffRate
                          ? "border-amber-400 bg-amber-50/50 text-amber-950 font-black focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
                          : "border-slate-300 bg-white text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3 top-3 text-xs font-bold text-slate-400">
                      %
                    </span>
                  </div>
                  <span className="mt-1 block text-[10px] text-slate-500">
                    {isTpOnly ? (
                      <span className="font-bold text-amber-700">Disabled in Liability Only (TP)</span>
                    ) : customOdRate && num(customOdRate) !== autoTariffRate ? (
                      <span className="font-bold text-amber-700">Custom Rate Applied</span>
                    ) : (
                      <span>Standard IMT Tariff Rate</span>
                    )}
                  </span>
                </div>
              </div>

              {/* LEVER 5: IDV WITH INTERACTIVE MODIFICATION RANGE BAR */}
              {isTpOnly ? (
                <div className="rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/80 p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-200/80 text-xl font-bold text-amber-900">
                        🚫
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <label className="text-xs font-extrabold uppercase tracking-wider text-amber-950">
                            5. Insured Declared Value (IDV) — Disabled
                          </label>
                          <span className="rounded bg-amber-200 px-2 py-0.5 text-[10px] font-black text-amber-900">
                            Liability Only (TP) Mode
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-amber-800">
                          IDV is <strong>₹0 / Not Applicable</strong> because previous policy is Nil or Liability Only. Only statutory third-party covers apply.
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <span className="rounded-xl bg-amber-900/10 px-3 py-1.5 font-mono text-sm font-black text-amber-950">
                        IDV: ₹0
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-blue-200 bg-gradient-to-b from-blue-50/70 to-indigo-50/40 p-4">
                  {!hasPolicyUploaded ? (
                    <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50/90 p-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-base">🔒</span>
                        <div className="text-amber-950 font-bold">
                          <span>Awaiting Expiring Policy Document: </span>
                          <span className="font-normal text-amber-900">
                            IDV will be automatically calculated with 10% annual depreciation from expiring policy value once uploaded.
                          </span>
                        </div>
                      </div>
                      <label className="shrink-0 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1 text-[11px] font-black text-white cursor-pointer shadow-xs">
                        Upload Policy PDF
                        <input
                          type="file"
                          accept=".pdf,image/*,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) {
                              handlePolicyUploadAndAutoIdv(e.target.files);
                            }
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="mb-3 rounded-lg border border-emerald-300 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-bold text-emerald-900 flex items-center gap-2">
                      <span>✓</span>
                      <span>Expiring Policy IDV Verified • 10% annual depreciation applied automatically.</span>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                    <div>
                      <label className="text-xs font-extrabold uppercase tracking-wider text-blue-950">
                        5. Insured Declared Value (IDV ₹)
                      </label>
                      <div className="text-[11px] text-blue-800">
                        Drag the range slider to adjust IDV up or down in real time.
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const est = calculateAutoIdv(vehicleClass, make, model, vehicleAge);
                          if (est.idv > 0) {
                            setIdv(est.idv);
                            setBaseIdv(est.idv);
                          }
                        }}
                        className="rounded-lg bg-indigo-100/80 hover:bg-indigo-200/80 border border-indigo-300 px-2.5 py-1 text-xs font-bold text-indigo-900 transition cursor-pointer flex items-center gap-1 shadow-2xs"
                        title="Auto compute IDV from Ex-Showroom & IRDAI Depreciation"
                      >
                        <span>⚡ Auto IDV: {money(autoIdvEstimate.idv)}</span>
                        <span className="text-[10px] text-indigo-700">({autoIdvEstimate.depreciationPercent}% Dep)</span>
                      </button>
                      <span className="text-xs font-bold text-slate-500">Input:</span>
                      <input
                        type="number"
                        value={idv === 0 ? "" : idv}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          setIdv(val);
                          if (baseIdv === 0) setBaseIdv(val);
                        }}
                        placeholder="0"
                        className="h-9 w-36 rounded-lg border border-blue-300 bg-white px-2.5 text-sm font-black text-blue-900 text-right outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
                      />
                    </div>
                  </div>

                  {/* THE RANGE SLIDER BAR */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 mb-1">
                      <span>Min: {money(idvRange.min)}</span>
                      <span className="rounded-md bg-blue-600 px-2 py-0.5 text-xs font-black text-white">
                        Current IDV: {money(idv)} {idvDeltaPercent !== 0 && `(${idvDeltaPercent > 0 ? "+" : ""}${idvDeltaPercent}%)`}
                      </span>
                      <span>Max: {money(idvRange.max)}</span>
                    </div>

                    <input
                      type="range"
                      min={idvRange.min}
                      max={idvRange.max}
                      step={idvRange.step}
                      value={idv}
                      onChange={(e) => setIdv(Number(e.target.value))}
                      className="w-full h-2.5 bg-blue-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                    />
                  </div>

                  {/* FAST RANGE ADJUSTMENT BUTTONS */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-1 border-t border-blue-200/60 pt-2 text-xs">
                    <span className="text-[11px] font-semibold text-slate-500">Quick Adjustments:</span>
                    <div className="flex flex-wrap items-center gap-1">
                      {[-15, -10, -5].map((pctVal) => (
                        <button
                          key={pctVal}
                          type="button"
                          onClick={() => setIdv(Math.round(baseIdv * (1 + pctVal / 100)))}
                          className="rounded bg-white hover:bg-blue-100 border border-blue-200 px-2 py-0.5 text-[10px] font-bold text-slate-700"
                        >
                          {pctVal}%
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setIdv(baseIdv)}
                        className="rounded bg-blue-600 hover:bg-blue-700 px-2 py-0.5 text-[10px] font-black text-white"
                      >
                        Baseline ({money(baseIdv)})
                      </button>
                      {[5, 10, 15].map((pctVal) => (
                        <button
                          key={pctVal}
                          type="button"
                          onClick={() => setIdv(Math.round(baseIdv * (1 + pctVal / 100)))}
                          className="rounded bg-white hover:bg-blue-100 border border-blue-200 px-2 py-0.5 text-[10px] font-bold text-slate-700"
                        >
                          +{pctVal}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* NCB UNDERWRITING & EVALUATION PANEL (IRDAI GR.27) */}
              {isTpOnly ? (
                <div className="rounded-2xl border-2 border-dashed border-purple-200 bg-purple-50/40 p-4 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-200 text-base font-black text-purple-900">
                        ⚖️
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-xs font-black uppercase tracking-wider text-purple-950">
                            NCB & DTD Discounts — Disabled (Liability Only)
                          </h3>
                          <span className="rounded bg-purple-200/80 px-2 py-0.5 text-[10px] font-black text-purple-900">
                            TP Only
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-purple-900/80 leading-relaxed">
                          Under IRDAI Motor Tariff regulations, No Claim Bonus (NCB) and Dealer/Tariff Discounts (DTD) apply exclusively to <strong>Own Damage (OD)</strong> premiums. Statutory Third-Party (TP) rates are fixed by IRDAI and cannot be discounted.
                        </p>
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-purple-200 px-3 py-1.5 text-center text-xs font-bold text-purple-900 self-start sm:self-auto shrink-0 shadow-2xs">
                      <div>OD Discounts</div>
                      <div className="font-mono font-black text-purple-950">₹0 (Not Applicable)</div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-purple-200 bg-gradient-to-b from-purple-50/70 via-white to-slate-50 p-4 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-purple-600 text-xs font-black text-white shadow-xs">
                      %
                    </span>
                    <div>
                      <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                        NCB Evaluation & Underwriting Questions (IRDAI GR.27)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        IRDAI Motor Rules: Claims & Name Change reset Renewal NCB to 0%.
                      </p>
                    </div>
                  </div>

                  {/* ACTIVE APPLIED CURRENT NCB BADGE */}
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-500">Calculation Engine Uses:</span>
                    <span className="rounded-xl bg-purple-700 px-3 py-1 text-xs font-black text-white shadow-xs">
                      Current NCB {effectiveCurrentNcb}%
                    </span>
                  </div>
                </div>

                {/* IIB CLAIMS PORTAL CROSS-VERIFICATION CARD */}
                <div className={`rounded-xl border p-3.5 transition ${
                  iibData?.hasClaim
                    ? "border-red-300 bg-red-50/70 ring-1 ring-red-200"
                    : iibData
                    ? "border-emerald-300 bg-emerald-50/70 ring-1 ring-emerald-200"
                    : "border-purple-200 bg-purple-50/30"
                }`}>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-purple-100/70 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-purple-700 text-xs font-black text-white">
                        🛡️
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black uppercase tracking-wider text-purple-950">
                            IIB Claims Track (IRDAI V-Sewa)
                          </span>
                          <span className="rounded bg-purple-100 text-purple-900 text-[10px] font-bold px-1.5 py-0.5">
                            National Motor Repository
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Automated Claim Verification & Anti-Fraud NCB Cross-Check across all Indian Insurers
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {iibData ? (
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          iibData.hasClaim
                            ? "bg-red-200 text-red-950"
                            : "bg-emerald-200 text-emerald-950"
                        }`}>
                          {iibData.hasClaim ? "⚠️ Claim Found on IIB" : "✓ Claim-Free Verified"}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                          Pending Verification
                        </span>
                      )}
                    </div>
                  </div>

                  {/* IIB CONTENT / RESULT DISPLAY */}
                  {iibBusy ? (
                    <div className="mt-3 flex items-center gap-2 text-xs font-bold text-purple-900 animate-pulse p-2 rounded-lg bg-purple-50">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-purple-700 border-t-transparent" />
                      <span>Querying Insurance Information Bureau of India (IIB) National Database...</span>
                    </div>
                  ) : iibData ? (
                    <div className="mt-2.5 space-y-2">
                      {iibData.hasClaim ? (
                        <div className="rounded-lg bg-red-100/70 border border-red-200 p-2.5 text-xs text-red-950">
                          <div className="flex items-center justify-between font-bold">
                            <span className="flex items-center gap-1 text-red-900">
                              <span>⚠️</span>
                              <span>Claim Detected in Expiring Policy Tenure:</span>
                            </span>
                            <span className="rounded bg-red-200 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-red-950">
                              Claim #{iibData.claims[0]?.claimNumber || "PENDING"}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-red-900 leading-snug">
                            • <strong>Insurer:</strong> {iibData.claims[0]?.insurer} • <strong>Date of Loss:</strong> {iibData.claims[0]?.lossDate} • <strong>Amount Settled:</strong> {money(iibData.claims[0]?.claimAmount)}
                            <br />
                            • <strong>Damage:</strong> {iibData.claims[0]?.natureOfLoss}
                          </div>
                          <div className="mt-1.5 font-bold text-[10px] text-red-900 border-t border-red-200/80 pt-1">
                            ⚖️ <strong>IRDAI GR.27 Enforcement:</strong> Claim in expiring year results in complete forfeiture of NCB. Question 1 has been automatically set to <strong>Yes</strong> and Current NCB is locked to <strong>0%</strong>.
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg bg-emerald-100/70 border border-emerald-200 p-2.5 text-xs text-emerald-950">
                          <div className="flex items-center justify-between font-bold">
                            <span className="flex items-center gap-1 text-emerald-900">
                              <span>✓</span>
                              <span>Zero Claims Reported on National Repository:</span>
                            </span>
                            <span className="rounded bg-emerald-200 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-emerald-950">
                              Ref #{iibData.queryRef}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-emerald-900 leading-snug">
                            • <strong>Previous Insurer:</strong> {iibData.previousPolicy?.insurer} (Policy #{iibData.previousPolicy?.policyNumber})
                            <br />
                            • <strong>Expiring NCB:</strong> {iibData.previousPolicy?.expiringNcb}% • <strong>Entitled Renewal NCB:</strong> {iibData.entitledRenewalNcb}%
                          </div>
                          <div className="mt-1.5 font-bold text-[10px] text-emerald-900 border-t border-emerald-200/80 pt-1">
                            ✓ <strong>IRDAI Ladder Approved:</strong> Claim-free record confirmed. Question 1 has been set to <strong>No</strong> and Renewal NCB is approved at <strong>{iibData.entitledRenewalNcb}%</strong>.
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowIibModal(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white px-3 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer"
                          >
                            <span>📄 View Official IIB Claims Certificate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleIibClaimTrack()}
                            className="rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer"
                            title="Re-query IIB"
                          >
                            🔄 Re-check
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIibData(null);
                            setIibError("");
                          }}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 underline cursor-pointer"
                        >
                          Clear IIB Result
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="text-xs text-slate-600">
                        Vehicle Reg: <span className="font-mono font-bold text-slate-900">{regNo || vahanInput || "Not Entered"}</span>. Click to track claim history across all 34 general insurers.
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleIibClaimTrack()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white px-3.5 py-1.5 text-xs font-black transition shadow-2xs cursor-pointer active:scale-95"
                        >
                          <span>🛡️ Track Claims on IIB Now</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setVahanInput("KL17S4430");
                            setRegNo("KL17S4430");
                            handleIibClaimTrack("KL17S4430");
                          }}
                          className="rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-900 px-2 py-1.5 text-[10px] font-bold transition cursor-pointer"
                          title="Simulate vehicle with prior claim"
                        >
                          Test Claim (KL17S4430)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setVahanInput("KL51R6456");
                            setRegNo("KL51R6456");
                            handleIibClaimTrack("KL51R6456");
                          }}
                          className="rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-900 px-2 py-1.5 text-[10px] font-bold transition cursor-pointer"
                          title="Simulate clean claim-free vehicle"
                        >
                          Test Clean (KL51R6456)
                        </button>
                      </div>
                    </div>
                  )}

                  {iibError && (
                    <div className="mt-2 rounded-lg bg-rose-50 border border-rose-200 p-2 text-xs font-bold text-rose-900">
                      ⚠️ {iibError}
                    </div>
                  )}
                </div>

                {/* THE 2 UNDERWRITING EVALUATION QUESTIONS */}
                <div className="grid gap-3 sm:grid-cols-2">
                  {/* QUESTION 1: CLAIM IN EXPIRING POLICY */}
                  <div className={`rounded-xl border p-3 transition ${
                    hadPreviousClaim
                      ? "border-red-300 bg-red-50/80 ring-1 ring-red-200"
                      : "border-slate-200 bg-white"
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span>1. Any Claim in Previous Policy?</span>
                      </label>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        hadPreviousClaim
                          ? "bg-red-200 text-red-900"
                          : "bg-emerald-100 text-emerald-800"
                      }`}>
                        {hadPreviousClaim ? "Claim Lodged (0% NCB)" : "Claim-Free"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setHadPreviousClaim(false);
                          setCurrentNcbOverride(null);
                        }}
                        className={`rounded-lg py-2 text-xs font-extrabold transition ${
                          !hadPreviousClaim
                            ? "bg-emerald-600 text-white shadow-xs"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                        }`}
                      >
                        ✓ No (Claim-Free)
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHadPreviousClaim(true);
                          setCurrentNcbOverride(null);
                        }}
                        className={`rounded-lg py-2 text-xs font-extrabold transition ${
                          hadPreviousClaim
                            ? "bg-red-600 text-white shadow-xs"
                            : "bg-slate-100 hover:bg-red-50 text-slate-700"
                        }`}
                      >
                        ⚠️ Yes (Claim Made)
                      </button>
                    </div>
                    <div className="mt-1.5 text-[10px] text-slate-500">
                      {hadPreviousClaim
                        ? "IRDAI GR.27: Expiring policy claim resets current renewal NCB to 0%."
                        : "Claim-free year entitles step-up to the next NCB slab."}
                    </div>
                  </div>

                  {/* QUESTION 2: OWNERSHIP TRANSFER / NAME CHANGE */}
                  <div className={`rounded-xl border p-3 transition ${
                    hasOwnershipTransfer
                      ? "border-amber-300 bg-amber-50/80 ring-1 ring-amber-200"
                      : "border-slate-200 bg-white"
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span>2. Name Change / Transfer?</span>
                      </label>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        hasOwnershipTransfer
                          ? "bg-amber-200 text-amber-950"
                          : "bg-blue-100 text-blue-800"
                      }`}>
                        {hasOwnershipTransfer ? "Ownership Transferred (0%)" : "Same Owner"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setHasOwnershipTransfer(false);
                          setCurrentNcbOverride(null);
                        }}
                        className={`rounded-lg py-2 text-xs font-extrabold transition ${
                          !hasOwnershipTransfer
                            ? "bg-blue-600 text-white shadow-xs"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                        }`}
                      >
                        ✓ No (Same Owner)
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHasOwnershipTransfer(true);
                          setCurrentNcbOverride(null);
                        }}
                        className={`rounded-lg py-2 text-xs font-extrabold transition ${
                          hasOwnershipTransfer
                            ? "bg-amber-600 text-white shadow-xs"
                            : "bg-slate-100 hover:bg-amber-50 text-slate-700"
                        }`}
                      >
                        🔄 Yes (Name Change)
                      </button>
                    </div>
                    <div className="mt-1.5 text-[10px] text-slate-500">
                      {hasOwnershipTransfer
                        ? "NCB is personal to previous owner; non-transferable to transferee (0%)."
                        : "Continuing same owner retains NCB benefit."}
                    </div>
                  </div>
                </div>

                {/* PREVIOUS NCB VS CURRENT NCB SELECTION MATRICES */}
                <div className="grid gap-3 sm:grid-cols-2 border-t border-purple-100 pt-3">
                  {/* PREVIOUS POLICY NCB */}
                  <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-xs">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Previous Policy NCB
                      </label>
                      <span className="text-xs font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md">
                        {previousNcb}% (Expiring)
                      </span>
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                      {[0, 20, 25, 35, 45, 50].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            setPreviousNcb(n);
                            setCurrentNcbOverride(null);
                          }}
                          className={`rounded-lg py-1.5 text-center text-xs font-extrabold transition ${
                            previousNcb === n
                              ? "bg-slate-800 text-white shadow-xs ring-2 ring-slate-400"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                          }`}
                        >
                          {n}%
                        </button>
                      ))}
                    </div>
                    <div className="mt-1 text-[10px] text-slate-500">
                      {previousNcb === 0 ? (
                        <span className="font-semibold text-slate-700">
                          ℹ️ Expiring policy has no NCB (Considered as 0%).
                        </span>
                      ) : (
                        "Found in expiring insurance schedule."
                      )}
                    </div>
                  </div>

                  {/* CURRENT POLICY NCB (APPLIED DIRECTLY TO CALCULATION) */}
                  <div className="rounded-xl bg-purple-50/70 border border-purple-200 p-3 shadow-xs">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-purple-900">
                        Current Policy NCB (Applied)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-purple-700">
                          {effectiveCurrentNcb}%
                        </span>
                        {currentNcbOverride !== null && (
                          <button
                            type="button"
                            onClick={() => setCurrentNcbOverride(null)}
                            className="rounded bg-purple-200 hover:bg-purple-300 px-1.5 py-0.5 text-[9px] font-bold text-purple-900 transition"
                            title="Reset to rule-calculated NCB"
                          >
                            Auto ({calculatedCurrentNcb}%)
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                      {[0, 20, 25, 35, 45, 50].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setCurrentNcbOverride(n)}
                          className={`rounded-lg py-1.5 text-center text-xs font-extrabold transition ${
                            effectiveCurrentNcb === n
                              ? "bg-purple-600 text-white shadow-xs ring-2 ring-purple-300"
                              : "bg-white hover:bg-purple-100 text-purple-900 border border-purple-200"
                          }`}
                        >
                          {n}%
                        </button>
                      ))}
                    </div>
                    <div className="mt-1 text-[10px] text-purple-900 font-medium">
                      {hadPreviousClaim ? (
                        <span className="text-red-700 font-bold">⚠️ Claim lodged: Current NCB reset to 0%</span>
                      ) : hasOwnershipTransfer ? (
                        <span className="text-amber-800 font-bold">⚠️ Name change: Current NCB reset to 0%</span>
                      ) : previousNcb === 0 ? (
                        <span className="text-purple-950 font-bold">
                          ✓ No NCB in document (Expiring 0%) → Current Renewal NCB: 20%
                        </span>
                      ) : (
                        <span>✓ IRDAI Ladder: Prev {previousNcb}% → Current {calculatedCurrentNcb}%</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* DTD DISCOUNT ROW */}
                <div className="border-t border-purple-100 pt-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700">DTD (Dealer / Tariff) Discount</label>
                    <span className="text-xs font-black text-emerald-700">{dtd}%</span>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {[50, 60, 65, 70, 75, 80].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDtd(d)}
                        className={`rounded-lg py-1.5 text-center text-xs font-extrabold transition ${
                          dtd === d
                            ? "bg-emerald-600 text-white shadow-xs"
                            : "bg-slate-100 hover:bg-emerald-50 text-slate-700"
                        }`}
                      >
                        {d}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              )}

              {/* COVER TOGGLES (IMT-23, IMT-47, CPA, DRIVER) */}
              <div className="border-t border-slate-100 pt-4">
                <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Covers & Endorsements{" "}
                  {isSaod && (
                    <span className="text-[10px] text-teal-700 font-bold lowercase tracking-normal">
                      (OD covers active; TP/CPA active in multi-year policy)
                    </span>
                  )}
                  {isTpOnly && (
                    <span className="text-[10px] text-amber-700 font-bold lowercase tracking-normal">
                      (TP statutory only)
                    </span>
                  )}
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {/* IMT-23 (Only in Comprehensive mode) */}
                  {!isTpOnly && !isSaod && (
                    <label className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition ${includeImt23 ? "border-indigo-300 bg-indigo-50/60" : "border-slate-200 bg-white"}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeImt23}
                          onChange={(e) => setIncludeImt23(e.target.checked)}
                          className="rounded accent-indigo-600 h-4 w-4"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-900">IMT-23: Lamps, Tyres & Tubes</div>
                          <div className="text-[10px] text-slate-500">3.0% of Basic OD</div>
                        </div>
                      </div>
                      <span className="text-xs font-black text-indigo-700">
                        {includeImt23 ? money(calculateImt23Premium((idv * effectiveOdRate) / 100)) : "Off"}
                      </span>
                    </label>
                  )}

                  {/* IMT-47 (Only in Comprehensive mode) */}
                  {!isTpOnly && !isSaod && (
                    <label className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition ${includeImt47 ? "border-blue-300 bg-blue-50/60" : "border-slate-200 bg-white"}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeImt47}
                          onChange={(e) => setIncludeImt47(e.target.checked)}
                          className="rounded accent-blue-600 h-4 w-4"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-900">IMT-47: Overturning Risk</div>
                          <div className="text-[10px] text-slate-500">0.50% of IDV</div>
                        </div>
                      </div>
                      <span className="text-xs font-black text-blue-700">
                        {includeImt47 ? money(calculateImt47Premium(idv)) : "Off"}
                      </span>
                    </label>
                  )}

                  {/* CPA */}
                  <label className={`flex items-center justify-between p-3 rounded-xl border transition ${isSaod ? "border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed" : includeCpa ? "border-emerald-300 bg-emerald-50/60 cursor-pointer" : "border-slate-200 bg-white cursor-pointer"}`}>
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={isSaod}
                        checked={!isSaod && includeCpa}
                        onChange={(e) => setIncludeCpa(e.target.checked)}
                        className="rounded accent-emerald-600 h-4 w-4"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-900">Owner-Driver CPA (₹15L)</div>
                        <div className="text-[10px] text-slate-500">
                          {isSaod ? "Active under Multi-Year Policy (₹0)" : "Statutory 1-Year Cover"}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-black text-emerald-800">
                      {isSaod ? "₹0 (Active)" : includeCpa ? money(STATUTORY_CPA_PREMIUM) : "Off"}
                    </span>
                  </label>

                  {/* DRIVER */}
                  <label className={`flex items-center justify-between p-3 rounded-xl border transition ${isSaod ? "border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed" : includeDriver ? "border-emerald-300 bg-emerald-50/60 cursor-pointer" : "border-slate-200 bg-white cursor-pointer"}`}>
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={isSaod}
                        checked={!isSaod && includeDriver}
                        onChange={(e) => setIncludeDriver(e.target.checked)}
                        className="rounded accent-emerald-600 h-4 w-4"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-900">Legal Liability to Paid Driver</div>
                        <div className="text-[10px] text-slate-500">
                          {isSaod ? "Active under Multi-Year Policy (₹0)" : "Endorsement IMT-28"}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-black text-emerald-800">
                      {isSaod ? "₹0 (Active)" : includeDriver ? money(STATUTORY_PAID_DRIVER_PREMIUM) : "Off"}
                    </span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT 5 COLS: HERO QUOTATION CARD (DUCO INSURE EXACT MATCH) */}
          <div className="space-y-6 lg:col-span-5">
            {/* INSURER SELECTOR TABS */}
            <div className="flex rounded-2xl bg-slate-200 p-1 print:hidden">
              {INSURERS.map(({ key, name }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedInsurer(key)}
                  className={`flex-1 rounded-xl py-2 text-center text-xs font-black transition ${
                    selectedInsurer === key
                      ? "bg-white text-blue-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                  title={name}
                >
                  {key}
                </button>
              ))}
            </div>

            {/* QUOTE CERTIFICATE CARD */}
            <article className="overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-slate-200">
              {/* CARD TOP BANNER */}
              <div className="border-b border-slate-200 bg-gradient-to-r from-blue-900 to-indigo-950 p-5 text-white">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="rounded bg-white/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-blue-200">
                      Official Tariff Quotation
                    </span>
                    <h3 className="mt-1 text-xl font-black tracking-tight text-white">
                      {activeResult.name} ({activeResult.key})
                    </h3>
                  </div>
                  <div className="text-right">
                    <span className="block text-xs font-semibold text-blue-200">Zone {zone}</span>
                    <span className="text-[11px] font-medium text-blue-300">
                      {isTpOnly ? "⚖️ Liability Only (TP)" : isSaod ? "🚗 Standalone OD (SAOD)" : "🛡️ Package Policy"}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-xs text-blue-100">
                  <span>🚗 {make || model ? `${make} ${model}`.trim() : "Pending Vehicle Details"}</span>
                  <span className="font-mono font-bold">{regNo || "NEW / PENDING"}</span>
                </div>
              </div>

              {/* SECTION A: OWN DAMAGE (OD) BREAKDOWN */}
              <div className="border-b border-slate-100 p-5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Section A: Own Damage (OD)
                  </span>
                  <span className={`text-base font-black ${isTpOnly ? "text-slate-400 font-semibold text-sm" : "text-blue-900"}`}>
                    {isTpOnly ? "₹0 (Disabled)" : money(activeResult.odPremium)}
                  </span>
                </div>

                {isTpOnly ? (
                  <div className="mt-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/80 p-3 text-xs text-amber-950">
                    <div className="font-extrabold flex items-center gap-1.5 text-amber-900">
                      <span>🚫</span> Own Damage (OD) Disabled
                    </div>
                    <p className="mt-1 text-[11px] text-amber-800 leading-relaxed">
                      Quoting as <strong>Liability Only (TP Only)</strong>. IDV, Basic OD, IMT covers, and NCB discounts are ₹0 / Not Applicable.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2 text-xs text-slate-600">
                    <div className="flex items-center justify-between">
                      <span>Basic OD ({money(activeResult.idv)} @ {pct(activeResult.effectiveOdRate)}):</span>
                      <span className="font-bold text-slate-900">{money(activeResult.basicOd)}</span>
                    </div>

                    {activeResult.imt23 > 0 && (
                      <div className="flex items-center justify-between text-indigo-700">
                        <span>+ IMT-23 Cover (Lamps, Tyres, Tubes - 3% OD):</span>
                        <span className="font-bold">+ {money(activeResult.imt23)}</span>
                      </div>
                    )}

                    {activeResult.imt47 > 0 && (
                      <div className="flex items-center justify-between text-blue-700">
                        <span>+ IMT-47 Overturning Risk (0.50% IDV):</span>
                        <span className="font-bold">+ {money(activeResult.imt47)}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-emerald-700">
                      <span>- DTD Discount ({activeResult.dtd}% on Basic OD):</span>
                      <span className="font-bold">- {money(activeResult.dtdDiscountAmount)}</span>
                    </div>

                    {activeResult.currentNcb > 0 ? (
                      <div className="flex items-center justify-between text-purple-700">
                        <span>- No Claim Bonus (Current: {activeResult.currentNcb}% | Prev: {activeResult.previousNcb}%):</span>
                        <span className="font-bold">- {money(activeResult.ncbDiscountAmount)}</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-slate-500">
                        <span>
                          - No Claim Bonus (Current: 0% | Prev: {activeResult.previousNcb}%
                          {activeResult.hadPreviousClaim ? " • Claim Lodged" : activeResult.hasOwnershipTransfer ? " • Name Change" : ""}):
                        </span>
                        <span className="font-semibold text-slate-400">₹0 (0%)</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between border-t border-slate-200 pt-2 font-bold text-slate-900">
                      <span>Net Own Damage Premium (A):</span>
                      <span className="text-base text-blue-900">{money(activeResult.odPremium)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION B: THIRD PARTY LIABILITY (TP) BREAKDOWN */}
              <div className="border-b border-slate-100 p-5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Section B: Third-Party Liability (TP)
                  </span>
                  <span className={`text-base font-black ${isSaod ? "text-slate-400 font-semibold text-sm" : "text-emerald-800"}`}>
                    {isSaod ? "₹0 (Active in Future Policy)" : money(activeResult.netTp)}
                  </span>
                </div>

                {isSaod ? (
                  <div className="mt-3 rounded-xl border border-dashed border-teal-300 bg-teal-50/80 p-3 text-xs text-teal-950">
                    <div className="font-extrabold flex items-center gap-1.5 text-teal-900">
                      <span>🚗 Standalone Own Damage Policy (SAOD)</span>
                    </div>
                    <p className="mt-1 text-[11px] text-teal-800 leading-relaxed">
                      Third-Party Liability (TP), CPA, and Driver Liability are <strong>active till future date</strong> under the existing multi-year bundled policy. Section B is not charged (₹0).
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2 text-xs text-slate-600">
                    <div className="flex items-center justify-between">
                      <span>Basic Statutory TP (IRDAI Schedule):</span>
                      <span className="font-bold text-slate-900">{money(activeResult.tp)}</span>
                    </div>

                    {activeResult.pa > 0 && (
                      <div className="flex items-center justify-between">
                        <span>Compulsory Owner-Driver CPA (₹15L):</span>
                        <span className="font-bold text-slate-900">{money(activeResult.pa)}</span>
                      </div>
                    )}

                    {activeResult.driverLiability > 0 && (
                      <div className="flex items-center justify-between">
                        <span>Legal Liability to Paid Driver / Operator:</span>
                        <span className="font-bold text-slate-900">{money(activeResult.driverLiability)}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between border-t border-slate-200 pt-2 font-bold text-slate-900">
                      <span>Net Liability Premium (B):</span>
                      <span className="text-base text-emerald-800">{money(activeResult.netTp)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* GRAND TOTAL & TAXES (HIGHLIGHT BANNER) */}
              <div className="bg-gradient-to-r from-blue-700 via-indigo-800 to-blue-900 p-5 text-white">
                <div className="flex items-center justify-between text-xs text-blue-200">
                  <span>
                    {isTpOnly
                      ? "Net Liability Premium (B):"
                      : isSaod
                      ? "Net Own Damage Premium (A):"
                      : "Net Premium (A + B):"}
                  </span>
                  <span className="font-bold text-white text-sm">{money(activeResult.netPremium)}</span>
                </div>

                <div className="mt-1 flex items-center justify-between text-xs text-blue-200">
                  <span>CGST (9%) + SGST (9%):</span>
                  <span>
                    {money(activeResult.cgst)} + {money(activeResult.sgst)} = {money(activeResult.gst)}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between border-t border-white/20 pt-3">
                  <div>
                    <div className="text-xs font-medium text-blue-100">
                      {isTpOnly
                        ? "Total TP Customer Payable"
                        : isSaod
                        ? "Total SAOD Customer Payable"
                        : "Total Customer Payable"}
                    </div>
                    <div className="text-3xl font-black tracking-tight text-white">
                      {money(activeResult.grossPremium)}
                    </div>
                  </div>
                  <div className="text-right">
                    {activeResult.totalOdSavings > 0 && !isTpOnly ? (
                      <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/40">
                        Saved {money(activeResult.totalOdSavings)}
                      </span>
                    ) : isTpOnly ? (
                      <span className="rounded-full bg-amber-400/25 px-2.5 py-1 text-[11px] font-bold text-amber-200 ring-1 ring-amber-300/40">
                        Statutory IRDAI TP
                      </span>
                    ) : isSaod ? (
                      <span className="rounded-full bg-teal-400/25 px-2.5 py-1 text-[11px] font-bold text-teal-200 ring-1 ring-teal-300/40">
                        🚗 Standalone OD
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* AGENT EARNINGS */}
              <div className="border-t border-slate-100 bg-slate-50 p-4 print:hidden">
                <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                  <span>
                    {isTpOnly
                      ? "Gross Commission (TP 2.5% + CPA 15%):"
                      : isSaod
                      ? "Gross Commission (OD 15%):"
                      : "Gross Commission (OD 15% + TP 2.5% + CPA 15%):"}
                  </span>
                  <span className="font-bold text-slate-900">{money(activeResult.grossCommission)}</span>
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-blue-900">
                  <span>Net Take-Home Payout (After 5% TDS):</span>
                  <span className="text-sm font-black text-blue-700">{money(activeResult.commissionAfterTds)}</span>
                </div>
              </div>

              {/* ACTION BUTTONS */}
              <div className="flex items-center gap-2 border-t border-slate-100 p-4 print:hidden">
                <button
                  type="button"
                  onClick={handleCopyQuote}
                  className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition"
                >
                  {copySuccess ? "✓ Copied to Clipboard!" : "📋 Copy WhatsApp Quote"}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                >
                  🖨️ Print / PDF
                </button>
              </div>
            </article>

            {/* 4-PSU SIDE-BY-SIDE SUMMARY */}
            <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 print:hidden">
              <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                  4 PSU Comparison Grid
                </h4>
                <span className="text-[11px] text-slate-500">
                  {isTpOnly ? "Statutory Tariff Identical Across PSUs" : "Gross Payable & Net Payout"}
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {results.map((res) => {
                  const isSelected = res.key === selectedInsurer;
                  return (
                    <div
                      key={res.key}
                      onClick={() => setSelectedInsurer(res.key)}
                      className={`cursor-pointer rounded-xl p-3 border transition ${
                        isSelected
                          ? "border-blue-600 bg-blue-50/50 ring-2 ring-blue-100"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-900">{res.key}</span>
                        <span className="text-xs font-black text-blue-900">
                          {money(res.grossPremium)}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          {isTpOnly ? "Statutory TP Tariff" : `DTD: ${res.dtd}% • NCB: ${res.currentNcb}%`}
                        </span>
                        <span className="text-emerald-700 font-bold">
                          Payout: {money(res.commissionAfterTds)}
                        </span>
                      </div>

                      {/* DTD Authority Quick Chips (Only in Comprehensive mode) */}
                      {!isTpOnly && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCustomDiscounts((prev) => ({ ...prev, [res.key]: res.psuDef.standardDtd }));
                            }}
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                              res.dtd === res.psuDef.standardDtd
                                ? "bg-blue-600 text-white"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            Std {res.psuDef.standardDtd}%
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCustomDiscounts((prev) => ({ ...prev, [res.key]: res.psuDef.officeMaxDtd }));
                            }}
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                              res.dtd === res.psuDef.officeMaxDtd
                                ? "bg-blue-600 text-white"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            Off {res.psuDef.officeMaxDtd}%
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCustomDiscounts((prev) => ({ ...prev, [res.key]: res.psuDef.roMaxDtd }));
                            }}
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                              res.dtd === res.psuDef.roMaxDtd
                                ? "bg-blue-600 text-white"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            RO {res.psuDef.roMaxDtd}%
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        {/* OFFICIAL IIB MOTOR CLAIMS VERIFICATION CERTIFICATE MODAL */}
        {showIibModal && iibData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 print:hidden">
            <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-200">
              {/* MODAL HEADER */}
              <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-purple-800 text-white p-5 rounded-t-3xl">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-2xl shadow-inner">
                      🏛️
                    </span>
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-purple-200">
                        IRDAI V-Sewa • National Insurance Database
                      </div>
                      <h3 className="text-base font-black tracking-wide">
                        Insurance Information Bureau of India (IIB)
                      </h3>
                      <div className="text-xs text-purple-200">
                        Motor Claims Verification & NCB Entitlement Certificate
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowIibModal(false)}
                    className="rounded-full bg-white/10 hover:bg-white/20 p-2 text-white transition cursor-pointer"
                  >
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {/* VERIFICATION METADATA BAR */}
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2 border-t border-purple-700/60 pt-3 text-[11px]">
                  <div>
                    <span className="text-purple-300 block text-[9px] uppercase font-bold">Query Reference</span>
                    <span className="font-mono font-bold">{iibData.queryRef}</span>
                  </div>
                  <div>
                    <span className="text-purple-300 block text-[9px] uppercase font-bold">Timestamp</span>
                    <span>{new Date(iibData.verifiedAt).toLocaleString("en-IN")}</span>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <span className="text-purple-300 block text-[9px] uppercase font-bold">Status</span>
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                      ✓ SEALED & AUTHENTICATED
                    </span>
                  </div>
                </div>
              </div>

              {/* MODAL BODY */}
              <div className="p-6 space-y-5 text-slate-800">
                {/* VEHICLE & PREVIOUS POLICY DETAILS */}
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-600 mb-2">
                    1. Registered Vehicle & Expiring Policy Record
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Registration No</span>
                      <span className="font-mono font-black text-slate-900 text-sm">{iibData.formattedRegNo}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Previous Insurer</span>
                      <span className="font-bold text-slate-900">{iibData.previousPolicy?.insurer || "General Insurer"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Previous Policy No</span>
                      <span className="font-mono font-semibold text-slate-700 text-[11px]">{iibData.previousPolicy?.policyNumber || "N/A"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Policy Tenure</span>
                      <span className="font-medium text-slate-700">{iibData.previousPolicy?.policyPeriod || "Annual"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Policy Type</span>
                      <span className="font-medium text-slate-700">{iibData.previousPolicy?.policyType || "Comprehensive"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Expiring Policy NCB</span>
                      <span className="font-black text-purple-900">{iibData.previousPolicy?.expiringNcb}%</span>
                    </div>
                  </div>
                </div>

                {/* 3-YEAR CLAIMS HISTORY LEDGER */}
                <div className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
                      2. Motor Claims History (Past 36 Months)
                    </h4>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                      iibData.hasClaim
                        ? "bg-red-100 text-red-900 border border-red-200"
                        : "bg-emerald-100 text-emerald-900 border border-emerald-200"
                    }`}>
                      {iibData.hasClaim ? `${iibData.claimCount} Claim(s) Found` : "0 Claims (Claim-Free)"}
                    </span>
                  </div>

                  {iibData.hasClaim && iibData.claims.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
                        <thead className="bg-slate-100 text-slate-700 font-bold text-[11px]">
                          <tr>
                            <th className="p-2">Claim No</th>
                            <th className="p-2">Loss Date</th>
                            <th className="p-2">Nature of Loss</th>
                            <th className="p-2">Type</th>
                            <th className="p-2">Insurer</th>
                            <th className="p-2 text-right">Amount</th>
                            <th className="p-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {iibData.claims.map((cl, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/50">
                              <td className="p-2 font-mono font-bold text-slate-900">{cl.claimNumber}</td>
                              <td className="p-2">{cl.lossDate}</td>
                              <td className="p-2">{cl.natureOfLoss}</td>
                              <td className="p-2">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-800">
                                  {cl.claimType}
                                </span>
                              </td>
                              <td className="p-2 text-[11px]">{cl.insurer}</td>
                              <td className="p-2 text-right font-mono font-black text-slate-900">{money(cl.claimAmount)}</td>
                              <td className="p-2">
                                <span className="rounded bg-emerald-100 text-emerald-900 font-bold px-1.5 py-0.5 text-[10px]">
                                  {cl.claimStatus}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-center text-xs text-emerald-950">
                      <div className="text-xl mb-1">✓</div>
                      <div className="font-extrabold">Clean Insurance Track Record</div>
                      <p className="mt-0.5 text-[11px] text-emerald-800">
                        No Own Damage (OD) or Third Party (TP) claims have been registered or settled for this vehicle in the IIB National Database across all 34 licensed Indian general insurance companies.
                      </p>
                    </div>
                  )}
                </div>

                {/* IRDAI GR.27 UNDERWRITING CERTIFICATION */}
                <div className={`rounded-2xl p-4 border ${
                  iibData.hasClaim
                    ? "bg-red-50/70 border-red-200"
                    : "bg-purple-50/70 border-purple-200"
                }`}>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-1.5">
                    3. IRDAI GR.27 Underwriting Certification
                  </h4>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {iibData.hasClaim
                          ? "NCB Forfeited (0% Applicable)"
                          : `NCB Step-Up Approved: ${iibData.previousPolicy?.expiringNcb}% → ${iibData.entitledRenewalNcb}%`}
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                        {iibData.ncbPenaltyReason}
                      </p>
                    </div>
                    <div className="shrink-0 text-center rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
                      <span className="text-[10px] text-slate-500 font-bold block">Certified Renewal NCB</span>
                      <span className={`text-xl font-black ${iibData.hasClaim ? "text-red-600" : "text-purple-700"}`}>
                        {iibData.entitledRenewalNcb}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* MODAL FOOTER */}
              <div className="bg-slate-50 border-t border-slate-200 p-4 rounded-b-3xl flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                  <span>🛡️</span>
                  <span>Official IIB V-Sewa Record for Underwriting Purposes</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (iibData.hasClaim) {
                        setHadPreviousClaim(true);
                        setCurrentNcbOverride(0);
                      } else {
                        setHadPreviousClaim(false);
                        setCurrentNcbOverride(iibData.entitledRenewalNcb);
                      }
                      setShowIibModal(false);
                    }}
                    className="rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs px-4 py-2 transition shadow-sm cursor-pointer"
                  >
                    ✓ Apply & Close
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowIibModal(false)}
                    className="rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs px-3.5 py-2 transition cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
