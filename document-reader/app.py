from __future__ import annotations

import io
import os
import re

try:
    import pymupdf as fitz  # modern PyMuPDF import
except ImportError:  # pragma: no cover
    import fitz  # fallback for older environments
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageEnhance, ImageOps

from parser import parse_document


APP_VERSION = "2.2.0"
MAX_FILE_SIZE = 12 * 1024 * 1024
MAX_PDF_PAGES = max(1, min(8, int(os.getenv("DOCUMENT_READER_MAX_PAGES", "5"))))
OCR_ENGINE = None

app = FastAPI(title="Agents India Document Reader", version=APP_VERSION)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=False,
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)


def get_ocr_engine():
    global OCR_ENGINE
    if OCR_ENGINE is None:
        try:
            from rapidocr import RapidOCR
        except Exception as exc:  # pragma: no cover - environment setup issue
            raise RuntimeError(
                "RapidOCR is not installed. Run setup-reader.bat inside document-reader."
            ) from exc
        OCR_ENGINE = RapidOCR(
            params={
                "EngineConfig.onnxruntime.intra_op_num_threads": 2,
                "Global.use_cls": False,
            }
        )
    return OCR_ENGINE


def preprocess_image(image: Image.Image) -> Image.Image:
    image = ImageOps.exif_transpose(image).convert("RGB")
    width, height = image.size
    max_dim = max(width, height)
    min_dim = min(width, height)

    # Downscale oversized camera images (> 1500px) to keep CPU inference fast (< 2.5s)
    if max_dim > 1500:
        scale = 1500 / max_dim
        image = image.resize(
            (int(width * scale), int(height * scale)),
            Image.Resampling.BILINEAR,
        )
    # Upscale tiny images (< 700px) so small text is legible
    elif min_dim < 700:
        scale = min(2.5, 700 / max(1, min_dim))
        image = image.resize(
            (int(width * scale), int(height * scale)),
            Image.Resampling.BILINEAR,
        )

    return image


def ocr_image(image: Image.Image) -> tuple[str, float | None]:
    image = preprocess_image(image)
    engine = get_ocr_engine()
    # Fast path: use_cls=False gives 3x speedup on CPU for upright documents
    result = engine(np.asarray(image), use_cls=False)

    txts = list(getattr(result, "txts", None) or [])
    scores = [float(value) for value in (getattr(result, "scores", None) or [])]

    # Resilient fallback: if no text found, try with angle classifier in case document is sideways
    if not txts:
        result = engine(np.asarray(image), use_cls=True)
        txts = list(getattr(result, "txts", None) or [])
        scores = [float(value) for value in (getattr(result, "scores", None) or [])]

    text = "\n".join(str(value).strip() for value in txts if str(value).strip())
    average = round(sum(scores) / len(scores), 3) if scores else None
    return text, average


def embedded_pdf_text(data: bytes) -> str:
    with fitz.open(stream=data, filetype="pdf") as doc:
        return "\n\f\n".join(page.get_text("text") for page in doc)


def pdf_page_image(page: fitz.Page) -> Image.Image:
    matrix = fitz.Matrix(1.8, 1.8)
    pix = page.get_pixmap(matrix=matrix, alpha=False)
    return Image.frombytes("RGB", [pix.width, pix.height], pix.samples)


def pdf_ocr_text(data: bytes, max_pages: int = 2) -> tuple[str, float | None]:
    texts: list[str] = []
    scores: list[float] = []

    with fitz.open(stream=data, filetype="pdf") as doc:
        for index, page in enumerate(doc):
            if index >= max_pages:
                break

            text, score = ocr_image(pdf_page_image(page))
            if text:
                texts.append(text)
            if score is not None:
                scores.append(score)

    average = round(sum(scores) / len(scores), 3) if scores else None
    return "\n\f\n".join(texts), average


def looks_like_good_embedded_text(text: str, hint: str) -> bool:
    compact = " ".join(text.split())
    if len(compact) < 200:
        return False

    upper = compact.upper()
    hint = hint.upper()

    if hint == "RC":
        has_rc_words = any(
            item in upper
            for item in (
                "REGISTRATION CERTIFICATE",
                "REGN NUMBER",
                "REGN. NUMBER",
                "VEHICLE CLASS",
                "CHASSIS",
                "ENGINE",
            )
        )
        has_registration = bool(
            re.search(
                r"\b[A-Z]{2}\s*[- ]?\s*\d{1,2}\s*[- ]?\s*[A-Z]{1,3}\s*[- ]?\s*\d{1,4}\b",
                upper,
            )
        )
        return has_rc_words and has_registration

    if hint == "AADHAAR":
        return any(
            item in upper
            for item in (
                "AADHAAR",
                "UNIQUE IDENTIFICATION AUTHORITY OF INDIA",
                "GOVERNMENT OF INDIA",
            )
        )

    return any(
        item in upper
        for item in (
            "POLICY",
            "CERTIFICATE OF INSURANCE",
            "INSURANCE START DATE",
            "PERIOD OF INSURANCE",
            "PERIOD OF COVER",
        )
    )


def needs_ocr_enrichment(parsed: dict, hint: str) -> bool:
    """Use local OCR when embedded PDF text misses key motor fields."""
    hint = hint.upper()

    if hint == "RC":
        # For motor quoting we need more than just registration/make/model.
        # If the PDF text layer misses registration date or CC/kW, enrich it
        # with local OCR instead of accepting a partially useful RC.
        required = [
            "vehicleRegistrationNumber",
            "ownerName",
            "vehicleMake",
            "vehicleModel",
            "fuelType",
        ]
        if any(parsed.get(key) in (None, "", []) for key in required):
            return True

        fuel = str(parsed.get("fuelType") or "").upper()
        if parsed.get("registrationDate") in (None, "", []):
            return True
        if fuel == "ELECTRIC":
            return parsed.get("motorKw") in (None, "", [])
        return parsed.get("engineCc") in (None, "", [])

    if hint in {"POLICY", "OLD_POLICY"}:
        required = [
            "companyName",
            "policyNumber",
            "vehicleRegistrationNumber",
            "startDate",
            "expiryDate",
            "vehicleIdv",
            "vehicleMake",
            "vehicleModel",
        ]
        if any(parsed.get(key) in (None, "", []) for key in required):
            return True
        fuel = str(parsed.get("fuelType") or "").upper()
        if fuel == "ELECTRIC":
            return parsed.get("motorKw") in (None, "", [])
        return parsed.get("engineCc") in (None, "", [])

    return False


@app.get("/health")
def health():
    return {
        "success": True,
        "service": "agentsindia-document-reader",
        "version": APP_VERSION,
        "maxPdfPages": MAX_PDF_PAGES,
    }


@app.post("/extract")
async def extract(
    file: UploadFile = File(...),
    documentType: str = Form("AUTO"),
):
    hint = re.sub(r"[\s-]+", "_", (documentType or "AUTO").strip().upper())
    if hint not in {"AUTO", "POLICY", "OLD_POLICY", "RC", "AADHAAR"}:
        hint = "AUTO"

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="The uploaded document is empty.")
    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="Document must be 12 MB or smaller.")

    filename = (file.filename or "document").lower()
    content_type = (file.content_type or "").lower()

    is_pdf = content_type == "application/pdf" or filename.endswith(".pdf")
    is_image = content_type.startswith("image/") or filename.endswith(
        (".jpg", ".jpeg", ".png", ".webp")
    )

    if not is_pdf and not is_image:
        raise HTTPException(
            status_code=400,
            detail="Use PDF, JPG, JPEG, PNG or WEBP documents.",
        )

    ocr_score = None
    source = "embedded_pdf_text"

    try:
        if is_pdf:
            embedded_text = embedded_pdf_text(data)
            text = embedded_text

            if not looks_like_good_embedded_text(embedded_text, hint):
                # Truly scanned / image-only PDF: run fast OCR on first 2 pages
                ocr_text, ocr_score = pdf_ocr_text(data, max_pages=2)
                if ocr_text.strip():
                    text = f"{embedded_text}\n\n--- LOCAL OCR ---\n{ocr_text}"
                    source = "scanned_pdf_ocr"
            else:
                # Digital vector PDF: instant 0.05s completion!
                source = "embedded_pdf_text"
        else:
            image = Image.open(io.BytesIO(data))
            text, ocr_score = ocr_image(image)
            source = "local_ocr"

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Local document reading failed: {exc}",
        ) from exc

    if not text.strip():
        raise HTTPException(
            status_code=422,
            detail="No readable text was found in this document.",
        )

    result = parse_document(text, hint)
    result["readerSource"] = source
    if ocr_score is not None:
        result["ocrConfidence"] = ocr_score

    # Do not return the full raw personal-document text to the browser.
    return {"success": True, "data": result}
