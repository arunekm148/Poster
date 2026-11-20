import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 15 * 1024 * 1024;

const ALLOWED_DOCUMENT_TYPES = [
  "AUTO",
  "POLICY",
  "OLD_POLICY",
  "RC",
  "AADHAAR",
] as const;

type AllowedDocumentType = (typeof ALLOWED_DOCUMENT_TYPES)[number];

function getReaderConfig() {
  const configuredUrl = process.env.DOCUMENT_READER_URL?.trim();
  const token = process.env.DOCUMENT_READER_TOKEN?.trim();
  const isProduction = process.env.NODE_ENV === "production";
  const url = configuredUrl || (isProduction ? "" : "http://127.0.0.1:8001/extract");

  return {
    url,
    token,
    isProduction,
  };
}

/**
 * Direct Gemini 3.8 Flash Vision Extraction
 * Reads Indian Registration Certificates (RC) and Motor Insurance Policies
 */
async function extractWithGemini(file: File, documentType: string) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_DOCUMENT_MODEL?.trim() || "gemini-3.8-flash";
  if (!apiKey) return null;

  try {
    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");
    const mimeType =
      file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg");

    const prompt = `You are an expert Indian vehicle Registration Certificate (RC) and Motor Insurance Policy document reader.
Analyze this document thoroughly and extract all vehicle and insurance details into JSON with exact keys:
{
  "documentType": "${documentType === "AUTO" ? "RC or OLD_POLICY" : documentType}",
  "vehicleRegistrationNumber": string or null (e.g. "KL17S4430"),
  "motorVehicleClass": string or null (e.g. "EXCAVATOR (NT) (OTH)", "JCB", "BACKHOE LOADER", "MOTOR CAR", "TWO WHEELER", "GOODS CARRIER"),
  "vehicleMake": string or null (e.g. "JCB INDIA LTD", "MARUTI SUZUKI", "HONDA"),
  "vehicleModel": string or null (e.g. "3DX - 2WD Side Shift Backhoe Lo", "SWIFT", "ACTIVA"),
  "vehicleVariant": string or null,
  "fuelType": "DIESEL" or "PETROL" or "CNG" or "ELECTRIC" or null,
  "engineCc": number or string or null (cubic capacity e.g. 4765),
  "motorKw": number or string or null (power in kW e.g. 76),
  "dateOfRegistration": string or null (DD-MM-YYYY or YYYY-MM-DD),
  "monthYearOfMfg": string or null (e.g. "06-2018" or "2018"),
  "ownerName": string or null (Registered Owner Name or Insured Name e.g. "ABHILASH GEORGE"),
  "address": string or null (Full Permanent Address or Communication Address),
  "chassisNumber": string or null (Chassis or VIN Number),
  "engineNumber": string or null (Engine Number),
  "vehicleIdv": number or null (Insured Declared Value e.g. 1650000),
  "vehicleNcbPercent": number or null (No Claim Bonus percentage e.g. 0, 20, 25, 35, 50),
  "totalTpPremium": number or null (e.g. 7267 or 7592),
  "basicTpPremium": number or null,
  "ownerDriverPaPremium": number or null,
  "paidDriverPremium": number or null,
  "basicOdPremium": number or null,
  "odDiscountPercent": number or null
}
Return only valid JSON without markdown code fences.`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: base64Data } },
              ],
            },
          ],
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      console.error("Gemini OCR HTTP error:", res.status, errText);
      return null;
    }

    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const cleaned = rawText
      .replace(/```json/gi, "")
      .replace(/```/g, "")
      .trim();

    const parsed = JSON.parse(cleaned);
    return parsed;
  } catch (error) {
    console.error("Gemini OCR extraction exception:", error);
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const incoming = await request.formData();
    const file = incoming.get("file");
    const requestedType = String(incoming.get("documentType") || "AUTO").toUpperCase();

    /* ---------------------------------------------------------------------- */
    /* VALIDATE FILE                                                          */
    /* ---------------------------------------------------------------------- */

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          message: "Please select a document to read.",
        },
        { status: 400 }
      );
    }

    if (file.size <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "The selected document is empty.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          message: "Document must be 15 MB or smaller.",
        },
        { status: 413 }
      );
    }

    const lowerName = file.name.toLowerCase();
    const allowed =
      file.type === "application/pdf" ||
      file.type.startsWith("image/") ||
      lowerName.endsWith(".pdf") ||
      lowerName.endsWith(".jpg") ||
      lowerName.endsWith(".jpeg") ||
      lowerName.endsWith(".png") ||
      lowerName.endsWith(".webp");

    if (!allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Use PDF, JPG, JPEG, PNG or WEBP documents.",
        },
        { status: 400 }
      );
    }

    const documentType: AllowedDocumentType = ALLOWED_DOCUMENT_TYPES.includes(
      requestedType as AllowedDocumentType
    )
      ? (requestedType as AllowedDocumentType)
      : "AUTO";

    /* ---------------------------------------------------------------------- */
    /* PRIMARY: AGENTS INDIA DOCUMENT READER (LOCAL & VPS HOSTINGER)          */
    /* ---------------------------------------------------------------------- */

    const reader = getReaderConfig();

    if (reader.url) {
      const body = new FormData();
      body.append("file", file, file.name || "document");
      body.append("documentType", documentType);

      const headers: Record<string, string> = {};
      if (reader.token) {
        headers["X-AgentsIndia-Token"] = reader.token;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);

      try {
        const response = await fetch(reader.url, {
          method: "POST",
          headers,
          body,
          cache: "no-store",
          signal: controller.signal,
        });

        clearTimeout(timeout);
        const payload = await response.json().catch(() => null);

        if (response.ok && payload?.success && payload?.data) {
          return NextResponse.json({
            success: true,
            data: payload.data || payload.result || {},
          });
        }
      } catch (microserviceErr) {
        clearTimeout(timeout);
        console.warn("Primary document reader connection failed, trying fallback:", microserviceErr);
      }
    }

    /* ---------------------------------------------------------------------- */
    /* SECONDARY FALLBACK: GEMINI VISION (ONLY IF PRIMARY IS OFFLINE)        */
    /* ---------------------------------------------------------------------- */

    if (process.env.GEMINI_API_KEY) {
      const geminiResult = await extractWithGemini(file, documentType);
      if (geminiResult && typeof geminiResult === "object") {
        return NextResponse.json({
          success: true,
          data: geminiResult,
        });
      }
    }

    return NextResponse.json(
      {
        success: false,
        message: "Unable to extract document text. Please ensure image/PDF is clear.",
      },
      { status: 422 }
    );
  } catch (error) {
    console.error("POLICY AUTOFILL ERROR:", error);
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : "Unable to read this document.",
      },
      { status: 500 }
    );
  }
}