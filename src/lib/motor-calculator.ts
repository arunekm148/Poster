/**
 * MOTOR INSURANCE AUTO-CALCULATOR ENGINE
 *
 * Implements:
 * 1. Statutory IRDAI Third-Party (TP) Tariffs for Private Cars & Two Wheelers (ICE & EV).
 * 2. Compulsory Owner-Driver PA (CPA) and Legal Liability to Paid Driver statutory rates.
 * 3. India Motor Tariff (IMT) Basic Own Damage (OD) rates for Zone A & Zone B.
 * 4. IRDAI standard depreciation schedule and vehicle IDV estimation.
 * 5. PSU standard Day-to-Day (DTD) discount grids for UIIC, NIA, NIC, and OICL.
 * 6. IRDAI No Claim Bonus (NCB) discount calculation.
 * 7. End-to-end premium computation (Net OD, TP, PA, Net Premium, 18% GST, Gross Customer Payable).
 * 8. Agent commission calculation & TDS deduction.
 */

export type VehicleType = "PRIVATE_CAR" | "TWO_WHEELER" | "MISC_D_CEV";
export type InsurerKey = "UIIC" | "NIA" | "NIC" | "OICL";
export type Zone = "A" | "B";

export interface PsuDiscountLimits {
  standardDtd: number;
  officeMaxDtd: number;
  roMaxDtd: number;
  name: string;
}

export const PSU_DEFAULTS: Record<InsurerKey, PsuDiscountLimits> = {
  UIIC: {
    standardDtd: 70,
    officeMaxDtd: 75,
    roMaxDtd: 80,
    name: "United India Insurance",
  },
  NIA: {
    standardDtd: 75,
    officeMaxDtd: 80,
    roMaxDtd: 85,
    name: "New India Assurance",
  },
  NIC: {
    standardDtd: 65,
    officeMaxDtd: 70,
    roMaxDtd: 75,
    name: "National Insurance",
  },
  OICL: {
    standardDtd: 70,
    officeMaxDtd: 75,
    roMaxDtd: 80,
    name: "Oriental Insurance",
  },
};

/**
 * PSU DTD limits for Commercial Equipment Vehicles / MISC-D (Excavators, JCBs)
 */
export const PSU_CEV_DEFAULTS: Record<InsurerKey, PsuDiscountLimits> = {
  UIIC: {
    standardDtd: 65,
    officeMaxDtd: 75,
    roMaxDtd: 80,
    name: "United India Insurance",
  },
  NIA: {
    standardDtd: 65,
    officeMaxDtd: 75,
    roMaxDtd: 80,
    name: "New India Assurance",
  },
  NIC: {
    standardDtd: 60,
    officeMaxDtd: 70,
    roMaxDtd: 80,
    name: "National Insurance",
  },
  OICL: {
    standardDtd: 65,
    officeMaxDtd: 75,
    roMaxDtd: 80,
    name: "Oriental Insurance",
  },
};

export function getPsuDefaults(vehicleType?: VehicleType): Record<InsurerKey, PsuDiscountLimits> {
  return vehicleType === "MISC_D_CEV" ? PSU_CEV_DEFAULTS : PSU_DEFAULTS;
}

/**
 * 1. Statutory IRDAI Third-Party (TP) Premium
 * Official rates w.e.f. June 1, 2022 (currently in force nationwide).
 * - MISC-D (Commercial Construction Equipment / Excavator / JCB): Statutory TP ₹7,267
 */
export function calculateStatutoryTpPremium(
  vehicleType: VehicleType,
  fuel: string,
  cc?: number | string | null,
  kw?: number | string | null
): { tpPremium: number; description: string; slab: string } {
  const normFuel = String(fuel || "").trim().toUpperCase();
  const engineCc = Number(cc) || 0;
  const motorKw = Number(kw) || 0;

  // EXCAVATOR, JCB & MISC-D COMMERCIAL CONSTRUCTION EQUIPMENT
  if (vehicleType === "MISC_D_CEV") {
    return {
      tpPremium: 7267,
      description: "Class D / CEV Statutory TP (Excavator / JCB)",
      slab: "MISC-D CEV (₹7,267)",
    };
  }

  if (vehicleType === "TWO_WHEELER") {
    // Electric 2-Wheeler
    if (normFuel === "ELECTRIC" || (motorKw > 0 && engineCc === 0)) {
      if (motorKw <= 0) return { tpPremium: 0, description: "Electric 2W (Enter kW)", slab: "Pending kW" };
      if (motorKw <= 3) return { tpPremium: 457, description: "Electric 2W (<= 3 kW)", slab: "<= 3 kW" };
      if (motorKw <= 7) return { tpPremium: 607, description: "Electric 2W (> 3 kW to 7 kW)", slab: "3 - 7 kW" };
      if (motorKw <= 16) return { tpPremium: 1161, description: "Electric 2W (> 7 kW to 16 kW)", slab: "7 - 16 kW" };
      return { tpPremium: 2383, description: "Electric 2W (> 16 kW)", slab: "> 16 kW" };
    }

    // ICE 2-Wheeler
    if (engineCc <= 0) return { tpPremium: 0, description: "Two Wheeler (Enter CC)", slab: "Pending CC" };
    if (engineCc <= 75) return { tpPremium: 538, description: "Two Wheeler (<= 75 cc)", slab: "<= 75 cc" };
    if (engineCc <= 150) return { tpPremium: 714, description: "Two Wheeler (75 - 150 cc)", slab: "75 - 150 cc" };
    if (engineCc <= 350) return { tpPremium: 1366, description: "Two Wheeler (150 - 350 cc)", slab: "150 - 350 cc" };
    return { tpPremium: 2804, description: "Two Wheeler (> 350 cc)", slab: "> 350 cc" };
  }

  // PRIVATE CAR
  // Electric Private Car
  if (normFuel === "ELECTRIC" || (motorKw > 0 && engineCc === 0)) {
    if (motorKw <= 0) return { tpPremium: 0, description: "Electric Private Car (Enter kW)", slab: "Pending kW" };
    if (motorKw <= 30) return { tpPremium: 1780, description: "Electric Private Car (<= 30 kW)", slab: "<= 30 kW" };
    if (motorKw <= 65) return { tpPremium: 2904, description: "Electric Private Car (30 - 65 kW)", slab: "30 - 65 kW" };
    return { tpPremium: 6707, description: "Electric Private Car (> 65 kW)", slab: "> 65 kW" };
  }

  // If CC is 0 and kW is 0, return pending
  if (engineCc <= 0) {
    return { tpPremium: 0, description: "Private Car (Enter CC)", slab: "Pending CC" };
  }

  // Hybrid Private Car (7.5% discount per IRDAI)
  const isHybrid = normFuel === "HYBRID" || normFuel.includes("HYBRID") || normFuel.includes("PHEV");

  if (engineCc <= 1000) {
    const rate = isHybrid ? 1937 : 2094;
    return { tpPremium: rate, description: isHybrid ? "Hybrid Car (<= 1,000 cc, 7.5% IRDAI disc)" : "Private Car (<= 1,000 cc)", slab: "<= 1000 cc" };
  }
  if (engineCc <= 1500) {
    const rate = isHybrid ? 3160 : 3416;
    return { tpPremium: rate, description: isHybrid ? "Hybrid Car (1,001 - 1,500 cc, 7.5% IRDAI disc)" : "Private Car (1,001 - 1,500 cc)", slab: "1001 - 1500 cc" };
  }

  const rate = isHybrid ? 7298 : 7890;
  return { tpPremium: rate, description: isHybrid ? "Hybrid Car (> 1,500 cc, 7.5% IRDAI disc)" : "Private Car (> 1,500 cc)", slab: "> 1500 cc" };
}

/**
 * 2. Compulsory Owner-Driver PA & Paid Driver Liability
 */
export const STATUTORY_CPA_PREMIUM = 275; // Standard 1-Year CPA (₹15 Lakh Cover)
export const STATUTORY_PAID_DRIVER_PREMIUM = 50; // Legal Liability to Paid Driver

/**
 * 3. India Motor Tariff (IMT) Basic OD Rate %
 * Zone A: Ahmedabad, Bangalore, Chennai, Hyderabad, Kolkata, Mumbai, New Delhi, Pune.
 * Zone B: Rest of India (including Kerala).
 */
export function getTariffBasicOdRate(
  vehicleType: VehicleType,
  cc?: number | string | null,
  ageYears: number | string = 0,
  zone: Zone = "B"
): number {
  const engineCc = Number(cc) || 1200;
  const age = Number(ageYears) || 0;
  const isZoneA = String(zone).toUpperCase() === "A";

  if (vehicleType === "TWO_WHEELER") {
    if (age <= 5) {
      if (engineCc <= 150) return isZoneA ? 1.68 : 1.676;
      if (engineCc <= 350) return isZoneA ? 1.708 : 1.704;
      return isZoneA ? 1.796 : 1.76;
    }
    if (age <= 10) {
      if (engineCc <= 150) return isZoneA ? 1.764 : 1.76;
      if (engineCc <= 350) return isZoneA ? 1.793 : 1.789;
      return isZoneA ? 1.886 : 1.848;
    }
    // Age > 10
    if (engineCc <= 150) return isZoneA ? 1.806 : 1.802;
    if (engineCc <= 350) return isZoneA ? 1.836 : 1.832;
    return isZoneA ? 1.931 : 1.892;
  }

  // EXCAVATOR, JCB & MISC-D COMMERCIAL EQUIPMENT VEHICLES (CEV)
  // Class D / Misc Special Vehicles Tariff:
  // Age <= 5: 1.250% (Zone B) / 1.260% (Zone A)
  // Age 5-7:  1.262% (Zone B) / 1.274% (Zone A)
  // Age > 7:  1.268% (Zone B) / 1.281% (Zone A)
  if (vehicleType === "MISC_D_CEV") {
    if (age <= 5) return isZoneA ? 1.260 : 1.250;
    if (age <= 7) return isZoneA ? 1.274 : 1.262;
    return isZoneA ? 1.281 : 1.268;
  }

  // PRIVATE CAR
  if (age <= 5) {
    if (engineCc <= 1000) return isZoneA ? 3.127 : 3.039;
    if (engineCc <= 1500) return isZoneA ? 3.283 : 3.191;
    return isZoneA ? 3.44 : 3.343;
  }

  if (age <= 10) {
    if (engineCc <= 1000) return isZoneA ? 3.283 : 3.191;
    if (engineCc <= 1500) return isZoneA ? 3.447 : 3.351;
    return isZoneA ? 3.612 : 3.51;
  }

  // Age > 10
  if (engineCc <= 1000) return isZoneA ? 3.361 : 3.267;
  if (engineCc <= 1500) return isZoneA ? 3.529 : 3.43;
  return isZoneA ? 3.698 : 3.593;
}

/**
 * IMT-23 (Lamps, Tyres, Tubes Cover) for Excavators, JCBs & Commercial Vehicles
 * Standard tariff rate: 3.0% of Basic OD
 */
export function calculateImt23Premium(basicOd: number): number {
  return Math.round(((Math.max(0, Number(basicOd) || 0) * 3) / 100) * 10) / 10;
}

/**
 * IMT-47 (Overturning Risk Cover) for Excavators, JCBs, Mobile Cranes & CEVs
 * Statutory Tariff: 0.50% of IDV (₹5 per ₹1,000 IDV)
 */
export function calculateImt47Premium(idv: number): number {
  return Math.round((Math.max(0, Number(idv) || 0) * 0.5) / 100);
}

/**
 * 4. IRDAI Standard Depreciation Schedule for IDV
 */
export function getDepreciationPercent(ageYears: number | string): number {
  const age = Math.max(0, Number(ageYears) || 0);
  if (age <= 0.5) return 5;
  if (age <= 1) return 15;
  if (age <= 2) return 20;
  if (age <= 3) return 30;
  if (age <= 4) return 40;
  if (age <= 5) return 50;
  return 55;
}

export function calculateVehicleAge(registrationDate: string): string {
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

/**
 * 5. Estimated Ex-Showroom Database for popular Indian vehicles
 */
const ESTIMATED_EX_SHOWROOM_PRICES: Record<string, number> = {
  // Maruti Suzuki
  ALTO: 420000,
  "ALTO 800": 410000,
  "ALTO K10": 450000,
  WAGONR: 620000,
  "WAGON R": 620000,
  CELERIO: 580000,
  SWIFT: 720000,
  DZIRE: 770000,
  BALENO: 790000,
  BREZZA: 980000,
  FRONX: 890000,
  ERTIGA: 1040000,
  XL6: 1220000,
  CIAZ: 1010000,
  IGNIS: 640000,
  JIMNY: 1350000,
  GRANDVITARA: 1250000,
  "GRAND VITARA": 1250000,

  // Hyundai
  SANTRO: 520000,
  I10: 620000,
  "GRAND I10": 640000,
  "GRAND I10 NIOS": 660000,
  I20: 820000,
  "ELITE I20": 800000,
  AURA: 710000,
  EXTER: 750000,
  VENUE: 920000,
  CRETA: 1380000,
  VERNA: 1280000,
  ALCAZAR: 1850000,
  TUCSON: 3100000,

  // Tata
  TIAGO: 620000,
  TIGOR: 690000,
  ALTROZ: 780000,
  PUNCH: 760000,
  NEXON: 1020000,
  HARRIER: 1820000,
  SAFARI: 1950000,
  CURVV: 1150000,

  // Mahindra
  BOLERO: 1020000,
  "BOLERO NEO": 1050000,
  THAR: 1450000,
  "XUV 300": 980000,
  XUV300: 980000,
  XUV3XO: 920000,
  "XUV 700": 1780000,
  XUV700: 1780000,
  SCORPIO: 1450000,
  "SCORPIO N": 1650000,

  // Honda
  BRIO: 510000,
  AMAZE: 820000,
  JAZZ: 850000,
  WRV: 960000,
  "WR-V": 960000,
  CITY: 1340000,
  ELEVATE: 1320000,

  // Toyota
  GLANZA: 780000,
  URBANCRUISER: 980000,
  "URBAN CRUISER": 980000,
  HYRYDER: 1350000,
  INNOVA: 2150000,
  "INNOVA CRYSTA": 2250000,
  HYCROSS: 2450000,
  FORTUNER: 3650000,

  // Kia
  SONET: 920000,
  SELTOS: 1380000,
  CARENS: 1250000,

  // Two Wheelers
  ACTIVA: 85000,
  "ACTIVA 6G": 87000,
  "ACTIVA 125": 92000,
  DIO: 82000,
  SHINE: 88000,
  "CB SHINE": 88000,
  UNICORN: 118000,
  HORNET: 145000,
  JUPITER: 84000,
  "JUPITER 125": 92000,
  NTORQ: 98000,
  APACHE: 135000,
  "APACHE RTR": 138000,
  RAIDER: 105000,
  SPLENDOR: 80000,
  "SPLENDOR PLUS": 81000,
  PASSION: 84000,
  "HF DELUXE": 72000,
  GLAMOUR: 91000,
  PULSAR: 125000,
  "PULSAR 150": 128000,
  PLATINA: 73000,
  AVENGER: 132000,
  BULLET: 195000,
  "BULLET 350": 195000,
  "CLASSIC 350": 215000,
  METEOR: 225000,
  HUNTER: 175000,
  ACCESS: 93000,
  "ACCESS 125": 93000,
  BURGMAN: 105000,
  MAESTRO: 52000,
  "HERO MAESTRO": 52000,
  "MAESTRO EDGE": 68000,
  PLEASURE: 48000,
  "HERO PLEASURE": 48000,
  DESTINI: 65000,
  DUET: 50000,
  FASCINO: 78000,
  RAY: 72000,
  "RAY ZR": 78000,
  VESPA: 125000,

  // JCB & Backhoe Loaders (MISC-D CEV)
  "JCB 3DX": 3300000,
  "3DX": 3300000,
  "JCB 3DX PLUS": 3450000,
  "3DX PLUS": 3450000,
  "JCB 3DX SUPER": 3600000,
  "3DX SUPER": 3600000,
  "JCB 3DX XTRA": 3550000,
  "3DX XTRA": 3550000,
  "JCB 4DX": 4200000,
  "4DX": 4200000,
  "JCB 30PLUS": 2800000,
  "JCB NXT 205": 6700000,
  "JCB NXT 215": 7200000,
  "JCB": 3300000,
  "BACKHOE LOADER": 3300000,

  // Tata Hitachi Excavators & Backhoe Loaders
  "SHINRAI": 3250000,
  "SHINRAI PRIME": 3400000,
  "EX 70": 3200000,
  "EX70": 3200000,
  "EX 130": 5200000,
  "EX130": 5200000,
  "EX 200": 7200000,
  "EX200": 7200000,
  "EX 210": 7600000,
  "EX210": 7600000,
  "ZX 220": 8200000,
  "ZX220": 8200000,
  "ZAXIS 140": 5500000,
  "ZAXIS 220": 8200000,

  // Komatsu Excavators
  "PC71": 3400000,
  "PC 71": 3400000,
  "PC130": 5500000,
  "PC 130": 5500000,
  "PC210": 7500000,
  "PC 210": 7500000,
  "PC210-10M0": 7600000,

  // Hyundai Construction Equipment
  "R210": 6800000,
  "R 210": 6800000,
  "R215": 7000000,
  "R140": 5200000,
  "SMART 220": 7200000,

  // Sany Excavators
  "SY215": 6600000,
  "SY215C": 6600000,
  "SY80C": 3600000,
  "SY140": 5200000,

  // Kobelco
  "SK220": 7400000,
  "SK220XD": 7400000,
  "SK140": 5400000,

  // Caterpillar / CAT
  "CAT 424": 3400000,
  "CATERPILLAR 424": 3400000,
  "CAT 320": 7600000,

  // Volvo
  "EC200": 7200000,
  "EC210": 7800000,

  // Others
  "CASE 770": 3150000,
  "EARTHMASTER": 3100000,
  "DIGMAX": 2950000,
};

/**
 * 6. Intelligent IDV Auto-Calculation based on vehicle details & age
 */
export function calculateAutoIdv(
  vehicleType: VehicleType,
  make: string,
  model: string,
  ageYears: number | string
): { idv: number; exShowroom: number; depreciationPercent: number } {
  const age = Math.max(0, Number(ageYears) || 0);
  const depPct = getDepreciationPercent(age);

  // Normalize model string for lookup
  const cleanModel = String(model || "").toUpperCase().replace(/[^A-Z0-9\s]/g, "").trim();
  let exShowroom = 0;

  for (const [key, price] of Object.entries(ESTIMATED_EX_SHOWROOM_PRICES)) {
    if (cleanModel.includes(key) || key.includes(cleanModel)) {
      exShowroom = price;
      break;
    }
  }

  if (!exShowroom) {
    // Sensible vehicle class fallback
    if (vehicleType === "TWO_WHEELER") {
      exShowroom = 85000;
    } else if (vehicleType === "MISC_D_CEV") {
      exShowroom = 3300000; // Standard JCB 3DX baseline
    } else {
      exShowroom = 750000;
    }
  }

  const idvRaw = exShowroom * (1 - depPct / 100);
  // Round to nearest 500
  const idv = Math.round(idvRaw / 500) * 500;

  return { idv, exShowroom, depreciationPercent: depPct };
}

/**
 * 7. IRDAI No Claim Bonus (NCB) Schedule
 */
export function calculateNcbPercent(ageYears: number | string, claimStatus: string = "NO_CLAIM"): number {
  if (String(claimStatus).toUpperCase() === "CLAIM") return 0;
  const age = Math.max(0, Math.floor(Number(ageYears) || 0));
  if (age <= 0) return 0;
  if (age === 1) return 20;
  if (age === 2) return 25;
  if (age === 3) return 35;
  if (age === 4) return 45;
  return 50;
}

/**
 * 8. Comprehensive Premium & Discount Calculation for a Single Insurer
 */
export interface QuoteCalculationInput {
  insurerKey: InsurerKey;
  vehicleType?: VehicleType;
  idv: number;
  odRate: number;
  dtdDiscountPercent: number;
  ncbPercent: number;
  tpPremium: number;
  addonPremium?: number;
  imt23Premium?: number;
  includeImt23?: boolean;
  imt47Premium?: number;
  includeImt47?: boolean;
  paPremium?: number;
  liabilityPremium?: number;
  commissionRules?: {
    tpCommission?: number | null;
    odCommission?: number | null;
    addonCommission?: number | null;
    paCommission?: number | null;
    netPremiumCommission?: number | null;
    rewardPercent?: number | null;
    tdsPercent?: number | null;
  } | null;
}

export interface QuoteCalculationResult {
  idv: number;
  basicOd: number;
  odRate: number;
  dtdDiscountPercent: number;
  dtdDiscountAmount: number;
  odAfterDtd: number;
  imt23Premium: number;
  imt47Premium: number;
  ncbPercent: number;
  ncbDiscountAmount: number;
  netOdPremium: number;
  tpPremium: number;
  paPremium: number;
  liabilityPremium: number;
  addonPremium: number;
  netPremium: number;
  cgst: number;
  sgst: number;
  gst: number;
  grossPremium: number;
  commission: {
    tpCommission: number;
    odCommission: number;
    addonCommission: number;
    paCommission: number;
    netPremiumCommission: number;
    reward: number;
    grossCommission: number;
    tds: number;
    netPayout: number;
  };
}

export function calculatePsuQuote(input: QuoteCalculationInput): QuoteCalculationResult {
  const idv = Math.max(0, Number(input.idv) || 0);
  const odRate = Math.max(0, Number(input.odRate) || 0);
  const dtdDiscountPercent = Math.min(100, Math.max(0, Number(input.dtdDiscountPercent) || 0));
  const ncbPercent = Math.min(50, Math.max(0, Number(input.ncbPercent) || 0));
  const isCev = input.vehicleType === "MISC_D_CEV";

  // 1. Basic Own Damage
  const basicOd = idv > 0 && odRate > 0 ? (idv * odRate) / 100 : 0;

  // 2. DTD Discount
  const dtdDiscountAmount = (basicOd * dtdDiscountPercent) / 100;
  const odAfterDtd = Math.max(0, basicOd - dtdDiscountAmount);

  // 3. IMT-23 (Lamps, Tyres, Tubes - 3% of Basic OD)
  const imt23Premium =
    input.imt23Premium !== undefined
      ? Math.max(0, Number(input.imt23Premium) || 0)
      : input.includeImt23 && basicOd > 0
      ? (basicOd * 3) / 100
      : 0;

  // 4. IMT-47 Overturning Risk Cover (0.50% of IDV)
  const imt47Premium =
    input.imt47Premium !== undefined
      ? Math.max(0, Number(input.imt47Premium) || 0)
      : input.includeImt47 && idv > 0
      ? (idv * 0.5) / 100
      : 0;

  // 5. NCB Discount
  // In India Motor Tariff for Class D / MISC-D Commercial Vehicles (e.g. DUCO INSURE quote):
  // NCB is computed on (OD after DTD + IMT 23 + Overturning cover)
  let ncbDiscountAmount = 0;
  let netOdPremium = 0;

  if (isCev) {
    const ncbBase = odAfterDtd + imt23Premium + imt47Premium;
    ncbDiscountAmount = (ncbBase * ncbPercent) / 100;
    netOdPremium = Math.max(0, ncbBase - ncbDiscountAmount);
  } else {
    ncbDiscountAmount = (odAfterDtd * ncbPercent) / 100;
    netOdPremium = Math.max(0, odAfterDtd - ncbDiscountAmount) + imt23Premium + imt47Premium;
  }

  // 6. Other Covers
  const tpPremium = Math.max(0, Number(input.tpPremium) || 0);
  const paPremium = Math.max(0, Number(input.paPremium) || 0);
  const liabilityPremium = Math.max(0, Number(input.liabilityPremium) || 0);
  const addonPremium = Math.max(0, Number(input.addonPremium) || 0);

  // 7. Total Net Premium & GST (9% CGST + 9% SGST)
  const netPremium = Math.round(netOdPremium) + tpPremium + paPremium + liabilityPremium + addonPremium;
  const cgst = Math.round(netPremium * 0.09 * 100) / 100;
  const sgst = Math.round(netPremium * 0.09 * 100) / 100;
  const gst = cgst + sgst;
  const grossPremium = netPremium + gst;

  // 8. Agent Commission
  const comm = input.commissionRules;
  const tpCommRate = Number(comm?.tpCommission) || 2.5; // IRDAI statutory ceiling
  const odCommRate = Number(comm?.odCommission) || 15.0; // Standard OD ceiling
  const addonCommRate = Number(comm?.addonCommission) || 15.0;
  const paCommRate = Number(comm?.paCommission) || 15.0;
  const netCommRate = Number(comm?.netPremiumCommission) || 0;
  const rewardRate = Number(comm?.rewardPercent) || 0;
  const tdsRate = Number(comm?.tdsPercent) || 5.0;

  const tpComm = (tpPremium * tpCommRate) / 100;
  const odComm = (netOdPremium * odCommRate) / 100;
  const addonComm = (addonPremium * addonCommRate) / 100;
  const paComm = (paPremium * paCommRate) / 100;
  const netComm = (netPremium * netCommRate) / 100;
  const reward = (netPremium * rewardRate) / 100;

  const grossCommission = tpComm + odComm + addonComm + paComm + netComm + reward;
  const tds = (grossCommission * tdsRate) / 100;
  const netPayout = Math.max(0, grossCommission - tds);

  return {
    idv,
    basicOd,
    odRate,
    dtdDiscountPercent,
    dtdDiscountAmount,
    odAfterDtd,
    imt23Premium,
    imt47Premium,
    ncbPercent,
    ncbDiscountAmount,
    netOdPremium,
    tpPremium,
    paPremium,
    liabilityPremium,
    addonPremium,
    netPremium,
    cgst,
    sgst,
    gst,
    grossPremium,
    commission: {
      tpCommission: tpComm,
      odCommission: odComm,
      addonCommission: addonComm,
      paCommission: paComm,
      netPremiumCommission: netComm,
      reward,
      grossCommission,
      tds,
      netPayout,
    },
  };
}
