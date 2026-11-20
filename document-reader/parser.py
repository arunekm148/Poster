
from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Iterable


# ---------------------------------------------------------------------------
# TEXT HELPERS
# ---------------------------------------------------------------------------


def _clean_text(value: str) -> str:
    value = value.replace("\u00a0", " ").replace("\ufeff", " ").replace("\r", "\n")
    value = re.sub(r"[\t ]+", " ", value)
    value = re.sub(r"\n{3,}", "\n\n", value)
    return value.strip()


def _flat(value: str) -> str:
    return re.sub(r"\s+", " ", _clean_text(value)).strip()


def _first(patterns: Iterable[str], text: str, flags: int = re.I | re.S) -> str | None:
    for pattern in patterns:
        match = re.search(pattern, text, flags)
        if match:
            value = match.group(1).strip(" :\t\n\r-")
            if value:
                return value
    return None


def _first_line(patterns: Iterable[str], text: str) -> str | None:
    return _first(patterns, text, re.I | re.M)


def _number(value: str | None) -> float | None:
    if not value:
        return None
    match = re.search(r"-?\d[\d,]*(?:\.\d+)?", value)
    if not match:
        return None
    try:
        return float(match.group(0).replace(",", ""))
    except ValueError:
        return None


def _money(value: str | None) -> float | None:
    number = _number(value)
    return round(number, 2) if number is not None else None


def _positive_money_candidates(values: Iterable[str | None]) -> float | None:
    parsed: list[float] = []
    for value in values:
        amount = _money(value)
        if amount is not None and amount > 0:
            parsed.append(amount)
    return max(parsed) if parsed else None


def _date_iso(value: str | None) -> str | None:
    if not value:
        return None

    raw = value.strip()

    token_match = re.search(
        r"(?:"
        r"\d{4}[./-]\d{1,2}[./-]\d{1,2}"
        r"|"
        r"\d{1,2}[./-]\d{1,2}[./-]\d{2,4}"
        r"|"
        r"\d{1,2}[-/. ]+[A-Za-z]{3,9}[-/. ]+\d{4}"
        r")",
        raw,
        re.I,
    )
    if token_match:
        raw = token_match.group(0)

    normalized = re.sub(r"[-. ]+", "/", raw.strip())

    for fmt in (
        "%d/%m/%Y",
        "%d/%m/%y",
        "%Y/%m/%d",
        "%d/%b/%Y",
        "%d/%B/%Y",
    ):
        try:
            return datetime.strptime(normalized, fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass

    return None


def _all_dates(text: str) -> list[str]:
    found: list[str] = []
    for match in re.finditer(
        r"\b(?:\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\b",
        text,
        re.I,
    ):
        iso = _date_iso(match.group(0))
        if iso and iso not in found:
            found.append(iso)
    return found


def _clean_name(value: str | None) -> str | None:
    if not value:
        return None
    value = re.sub(r"\s+", " ", value).strip(" :,-")
    value = re.sub(
        r"\s+(?:ADDRESS|PERIOD|POLICY|VEHICLE|REGISTRATION|MOBILE|PHONE|EMAIL)\b.*$",
        "",
        value,
        flags=re.I,
    ).strip()
    return value or None


# ---------------------------------------------------------------------------
# VEHICLE / INSURER HELPERS
# ---------------------------------------------------------------------------


def _normalize_registration(raw: str | None) -> str | None:
    if not raw:
        return None
    token = re.sub(r"[^A-Z0-9]", "", raw.upper())
    match = re.fullmatch(r"([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})", token)
    if not match:
        return raw.strip().upper()
    return "-".join(match.groups())


def _find_registration(text: str) -> str | None:
    upper = text.upper()
    patterns = [
        r"\b([A-Z]{2}\s*[- ]?\s*\d{1,2}\s*[- ]?\s*[A-Z]{1,3}\s*[- ]?\s*\d{1,4})\b",
        r"\b([A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4})\b",
    ]
    for pattern in patterns:
        for match in re.finditer(pattern, upper):
            candidate = match.group(1)
            compact = re.sub(r"[^A-Z0-9]", "", candidate)
            if len(compact) <= 11:
                return _normalize_registration(candidate)
    return None


def _insurer(text: str) -> str | None:
    upper = text.upper()
    known = [
        ("UNITED INDIA INSURANCE", "United India Insurance Company Limited"),
        ("NEW INDIA ASSURANCE", "The New India Assurance Company Limited"),
        ("ORIENTAL INSURANCE", "The Oriental Insurance Company Limited"),
        ("NATIONAL INSURANCE", "National Insurance Company Limited"),
        ("ICICI LOMBARD", "ICICI Lombard General Insurance Company Limited"),
        ("HDFC ERGO", "HDFC ERGO General Insurance Company Limited"),
        ("BAJAJ ALLIANZ", "Bajaj Allianz General Insurance Company Limited"),
        ("TATA AIG", "Tata AIG General Insurance Company Limited"),
        ("SBI GENERAL", "SBI General Insurance Company Limited"),
        ("RELIANCE GENERAL", "Reliance General Insurance Company Limited"),
        ("IFFCO TOKIO", "IFFCO Tokio General Insurance Company Limited"),
        ("CHOLA MS", "Cholamandalam MS General Insurance Company Limited"),
        ("CHOLAMANDALAM", "Cholamandalam MS General Insurance Company Limited"),
        ("GO DIGIT", "Go Digit General Insurance Limited"),
        ("DIGIT GENERAL", "Go Digit General Insurance Limited"),
        ("ACKO", "ACKO General Insurance Limited"),
        ("ZUNO", "Zuno General Insurance Limited"),
        ("ROYAL SUNDARAM", "Royal Sundaram General Insurance Company Limited"),
        ("KOTAK GENERAL", "Zurich Kotak General Insurance Company (India) Limited"),
        ("LIBERTY GENERAL", "Liberty General Insurance Limited"),
        ("FUTURE GENERALI", "Generali Central Insurance Company Limited"),
        ("GENERALI CENTRAL", "Generali Central Insurance Company Limited"),
        ("SHRIRAM GENERAL", "Shriram General Insurance Company Limited"),
        ("MAGMA HDI", "Magma General Insurance Limited"),
        ("MAGMA GENERAL", "Magma General Insurance Limited"),
        ("NAVI GENERAL", "Navi General Insurance Limited"),
        ("UNIVERSAL SOMPO", "Universal Sompo General Insurance Company Limited"),
    ]
    for needle, canonical in known:
        if needle in upper:
            return canonical

    line = _first_line(
        [r"^\s*([A-Z][A-Z &.()'/-]{4,100}(?:INSURANCE|ASSURANCE)[A-Z &.()'/-]*(?:LTD\.?|LIMITED))\s*$"],
        text,
    )
    return re.sub(r"\s+", " ", line).title() if line else None


def _vehicle_class(text: str, make_model: str = "") -> tuple[str | None, str | None]:
    upper = f"{text}\n{make_model}".upper()
    if any(
        item in upper
        for item in (
            "M'CYCLE",
            "M/CYCLE",
            "M/C ABOVE",
            "MOTORCYCLE",
            "MOTOR CYCLE",
            "SCOOTER",
            "TWO WHEELER",
            "2WN",
            "ACTIVA",
            "PASSION PRO",
        )
    ):
        subclass = "Scooter" if any(item in upper for item in ("SCOOTER", "ACTIVA")) else "Motorcycle"
        return "TWO_WHEELER", subclass
    if any(item in upper for item in ("PRIVATE CAR", "MOTOR CAR", "LMV CAR", "LMV-CAR")):
        return "PRIVATE_CAR", None
    if any(item in upper for item in ("GOODS CARRIAGE", "GOODS CARRYING", "TRUCK", "PICKUP")):
        return "GOODS_CARRYING", None
    if any(item in upper for item in ("PASSENGER CARRYING", "TAXI", "BUS", "AUTO RICKSHAW")):
        return "PASSENGER_CARRYING", None
    if any(item in upper for item in ("TRACTOR", "EXCAVATOR", "CRANE", "EARTH MOVER", "SPECIAL PURPOSE")):
        return "MISC_SPECIAL", None
    return None, None


def _cover_type(text: str) -> str | None:
    head = text[:5000].upper()
    if any(k in head for k in (
        "STANDALONE", "STANDALONE POLICY", "STANDALONE OWN DAMAGE",
        "STANDALONE OD", "STAND ALONE OWN DAMAGE", "SAOD", "OD ONLY",
        "OWN DAMAGE ONLY", "PVT CAR - STANDALONE", "3 YR TP + 1 YR OD",
        "3 YR TP", "3-YEAR TP", "5 YR TP + 1 YR OD", "5 YR TP"
    )):
        return "STANDALONE_OD"
    if "LIABILITY ONLY" in head or "ACT ONLY" in head:
        return "THIRD_PARTY"
    if any(item in head for item in ("PACKAGE POLICY", "PACKAGE", "COMPREHENSIVE")):
        return "COMPREHENSIVE"
    if "THIRD PARTY" in head:
        return "THIRD_PARTY"
    if "MOTOR INSURANCE" in head:
        return "STANDARD"
    return None


def _clean_field_value(value: str | None) -> str | None:
    if not value:
        return None
    value = re.sub(r"\s+", " ", value).strip(" :,-|/")
    return value or None


def _compact_serial(value: str | None) -> str | None:
    if not value:
        return None
    token = re.sub(r"[^A-Z0-9]", "", value.upper())
    return token or None


def _looks_like_chassis(value: str | None) -> bool:
    token = _compact_serial(value)
    if not token:
        return False
    return 16 <= len(token) <= 25 and any(c.isalpha() for c in token) and any(c.isdigit() for c in token)


def _plausible_person_name(value: str | None) -> bool:
    if not value:
        return False
    cleaned = re.sub(r"\s+", " ", value).strip(" :,-")
    upper = cleaned.upper()
    blocked = {
        "INSURED DETAILS", "POLICY DETAILS", "CUSTOMER DETAILS",
        "NAME OF INSURED", "NAME OF THE INSURED", "INSURED NAME",
        "VEHICLE DETAILS", "ADDRESS", "PERIOD OF COVER",
        "PERIOD OF INSURANCE", "POLICY NUMBER",
    }
    if upper in blocked:
        return False
    if any(ch.isdigit() for ch in cleaned):
        return False
    words = cleaned.split()
    if not 1 <= len(words) <= 8:
        return False
    return bool(re.fullmatch(r"[A-Za-z][A-Za-z .'-]{1,99}", cleaned))


def _extract_person_name(text: str) -> str | None:
    direct = _clean_name(_first_line([
        r"Name\s*of\s*the\s*Insured\s*:?[ \t]*([^\n]{2,100})",
        r"Name\s*of\s*Insured\s*:?[ \t]*([^\n]{2,100})",
        r"Insured\s*Name(?:/ID)?\s*:?[ \t]*([^\n]{2,100})",
    ], text))
    if _plausible_person_name(direct):
        return direct

    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines() if line.strip()]
    markers = ("INSURED DETAILS", "NAME OF THE INSURED", "NAME OF INSURED", "INSURED NAME", "INSURED NAME/ID")
    for i,line in enumerate(lines):
        u=line.upper()
        if not any(m in u for m in markers):
            continue
        if ":" in line:
            candidate=_clean_name(line.split(":",1)[1])
            if _plausible_person_name(candidate):
                return candidate
        for candidate_line in lines[i+1:i+8]:
            candidate=_clean_name(candidate_line)
            if _plausible_person_name(candidate):
                return candidate
    return None


def _extract_policy_number(text: str) -> str | None:
    """Extract a motor policy number without confusing it with vehicle registration."""
    flat = _flat(text)
    registration = _compact_serial(_find_registration(text))

    # Highest-confidence format first: many Indian motor policy numbers are long
    # numeric identifiers printed beside "Policy Number".
    direct_numeric = _first(
        [
            r"Policy\s*(?:No\.?|Number)\s*[:\-]?\s*(\d{12,30})",
            r"Policy\s*(?:No\.?|Number)\s*[:\-]?\s*([A-Z]{0,4}\d{10,30})",
        ],
        flat,
        re.I,
    )
    if direct_numeric:
        candidate = re.sub(r"\s+", "", direct_numeric).strip(" :,-")
        if _compact_serial(candidate) != registration:
            return candidate

    # OCR/table layouts sometimes place the value on the following line. Search
    # a short neighbourhood around a policy-number label and score candidates.
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines() if line.strip()]
    best: tuple[int, str] | None = None
    for i, line in enumerate(lines):
        if not re.search(r"\bPOLICY\s*(?:NO\.?|NUMBER)\b", line, re.I):
            continue
        window = " ".join(lines[i : i + 4])
        for candidate in re.findall(r"\b[A-Z0-9/-]{8,40}\b", window.upper()):
            compact = _compact_serial(candidate)
            if not compact or compact == registration:
                continue
            if re.fullmatch(r"[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}", compact):
                continue
            digits = sum(ch.isdigit() for ch in compact)
            score = 0
            if candidate.isdigit() and 12 <= len(candidate) <= 30:
                score += 100
            score += min(digits, 25)
            if len(compact) >= 14:
                score += 20
            if "/" in candidate or "-" in candidate:
                score += 3
            if best is None or score > best[0]:
                best = (score, candidate)
    if best and best[0] >= 20:
        return best[1]

    # Conservative fallback: long numeric token close to the first policy label.
    policy_pos = flat.upper().find("POLICY")
    if policy_pos >= 0:
        neighbourhood = flat[policy_pos : policy_pos + 700]
        candidates = re.findall(r"\b\d{14,30}\b", neighbourhood)
        if candidates:
            return candidates[0]
    return None

def _days_between_iso(start: str | None, end: str | None) -> int | None:
    if not start or not end:
        return None
    try:
        return (datetime.fromisoformat(end)-datetime.fromisoformat(start)).days
    except ValueError:
        return None


def _valid_body_type(value: str | None) -> str | None:
    value = _clean_field_value(value)
    if not value:
        return None

    upper = value.upper()
    canonical = (
        ("HATCH BACK", "HATCH BACK"),
        ("HATCHBACK", "HATCHBACK"),
        ("MICRO-CAR", "MICRO-CAR"),
        ("MICRO CAR", "MICRO CAR"),
        ("MOTOR CAR", "MOTOR CAR"),
        ("MOTOR CYCLE", "MOTOR CYCLE"),
        ("MOTORCYCLE", "MOTORCYCLE"),
        ("SCOOTER", "SCOOTER"),
        ("CONVERTIBLE", "CONVERTIBLE"),
        ("PICKUP", "PICKUP"),
        ("SEDAN", "SEDAN"),
        ("SALOON", "SALOON"),
        ("SUV", "SUV"),
        ("MUV", "MUV"),
        ("MPV", "MPV"),
        ("JEEP", "JEEP"),
        ("WAGON", "WAGON"),
        ("COUPE", "COUPE"),
        ("TRUCK", "TRUCK"),
        ("BUS", "BUS"),
        ("VAN", "VAN"),
        ("SOLO", "SOLO"),
    )
    for needle, result in canonical:
        if needle in upper:
            return result
    return None


def _looks_like_registration_token(value: str | None) -> bool:
    if not value:
        return False
    token = re.sub(r"[^A-Z0-9]", "", value.upper())
    return bool(re.fullmatch(r"[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}", token))


def _valid_vehicle_text(value: str | None, *, kind: str) -> str | None:
    value = _clean_field_value(value)
    if not value:
        return None
    upper = value.upper()
    if _looks_like_registration_token(value):
        return None
    blocked_common = {
        "AUTHORITY", "REGISTRATION AUTHORITY", "REGISTERING AUTHORITY",
        "OWNER", "INSURED", "VEHICLE", "MODEL", "MAKE", "VARIANT",
        "FUEL", "FUEL TYPE", "BODY TYPE", "PRIVATE CAR", "MOTOR CAR",
    }
    if upper in blocked_common:
        return None
    if kind == "make":
        if len(value) > 60 or sum(ch.isalpha() for ch in value) < 2:
            return None
    elif kind == "model":
        if len(value) > 120 or sum(ch.isalpha() for ch in value) < 2:
            return None
    elif kind == "variant":
        if len(value) > 50 or upper in {"AUTHORITY", "RTO", "INSURED", "OWNER"}:
            return None
    return value


def _infer_make_from_model(make: str | None, model: str | None) -> str | None:
    make = _valid_vehicle_text(make, kind="make")
    if make:
        return make
    if not model:
        return None
    upper = model.upper()
    known = [
        "MARUTI SUZUKI", "MARUTI", "TOYOTA", "HYUNDAI", "HONDA", "TATA",
        "MAHINDRA", "KIA", "RENAULT", "NISSAN", "SKODA", "VOLKSWAGEN",
        "FORD", "MG", "JEEP", "BMW", "MERCEDES-BENZ", "MERCEDES", "AUDI",
        "VOLVO", "LEXUS", "ISUZU", "FIAT", "CHEVROLET", "BAJAJ", "TVS",
        "HERO", "HONDA", "YAMAHA", "SUZUKI", "ROYAL ENFIELD", "ATHER", "OLA",
    ]
    for brand in known:
        if upper == brand or upper.startswith(brand + " "):
            return brand.title() if brand != "MG" else "MG"
    return None


def _extract_rc_fuel_loose(text: str) -> str | None:
    """Fallback for RC OCR where the fuel label and value land on different lines."""
    upper = text.upper()
    found: list[str] = []
    for token in ("DIESEL", "PETROL", "CNG", "LPG", "ELECTRIC", "HYBRID"):
        if re.search(rf"\b{token}\b", upper):
            found.append(token)
    if len(found) == 1:
        return found[0].title()
    # Prefer an explicit nearby RC phrase when more than one word appears.
    match = re.search(
        r"(?:FUEL|TYPE\s+OF\s+FUEL).{0,120}?\b(DIESEL|PETROL|CNG|LPG|ELECTRIC|HYBRID)\b",
        upper,
        re.S,
    )
    return match.group(1).title() if match else None


def _valid_policy_identifier(value: str | None) -> str | None:
    if not value:
        return None
    candidate = re.sub(r"\s+", "", value).strip(" :,-")
    compact = re.sub(r"[^A-Z0-9]", "", candidate.upper())
    # Avoid OCR words such as "Automobile" becoming policy numbers.
    if len(compact) < 8 or sum(ch.isdigit() for ch in compact) < 4:
        return None
    if _looks_like_registration_token(compact):
        return None
    return candidate


def _extract_make_model_variant(text: str) -> tuple[str | None, str | None, str | None]:
    make = _first_line(
        [
            r"Maker'?s?\s*Name\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,100})",
            r"Manufacturer(?:'s)?\s*Name\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,100})",
            r"Vehicle\s*Make\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,100})",
        ],
        text,
    )

    model = _first_line(
        [
            r"Model\s*Name\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,120})",
            r"Vehicle\s*Model\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,120})",
            r"Maker'?s?\s*Classification\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,120})",
            r"Brief\s*Description\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,120})",
        ],
        text,
    )

    variant = _first_line(
        [
            r"Variant\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{1,80})",
            r"Variant\s*/\s*Version\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{1,80})",
            r"Version\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{1,80})",
        ],
        text,
    )

    combined = _first(
        [
            r"(?:Vehicle\s*)?Make\s*/\s*Model\s*:?\s*([^\n]{3,180})",
            r"Vehicle\s*Make\s*&\s*Model\s*:?\s*([^\n]{3,180})",
            r"Make\s*&\s*Model\s*:?\s*([^\n]{3,180})",
        ],
        text,
        re.I | re.M,
    )

    if combined:
        combined = re.sub(r"\s+", " ", combined).strip(" :,-")
        combined = re.split(
            r"\b(?:TYPE OF BODY|FUEL TYPE|YEAR OF MFG|CUBIC CAPACITY|SEATING CAPACITY|ENGINE NO|CHASSIS NO)\b",
            combined,
            maxsplit=1,
            flags=re.I,
        )[0].strip()

        if not make or not model:
            if "/" in combined:
                parts = [item.strip() for item in combined.split("/") if item.strip()]
                if len(parts) >= 2:
                    make = make or parts[0]
                    model = model or parts[1]
                    if len(parts) >= 3 and not variant:
                        variant = parts[2]
            elif " & " in combined:
                parts = [item.strip() for item in combined.split(" & ", 1)]
                if len(parts) == 2:
                    make = make or parts[0]
                    model = model or parts[1]

    make = _clean_field_value(make)
    model = _clean_field_value(model)
    variant = _clean_field_value(variant)

    if model:
        model = re.sub(
            r"\s+(?:PETROL|DIESEL|ELECTRIC|EV|CNG|LPG|HYBRID)\s*$",
            "",
            model,
            flags=re.I,
        ).strip()

        if not variant:
            parts = model.split()
            if len(parts) >= 2:
                last = parts[-1].upper()
                variants = {
                    "XL", "XE", "XV", "VX", "VXI", "LXI", "ZX", "ZXI", "ZXI+",
                    "SX", "SXI", "EX", "GX", "GXI", "DX", "VDI", "LDI", "ZDI",
                    "AMT", "AT", "MT", "CVT", "STD", "DLX", "SPORT", "SPORTS",
                }
                if last in variants:
                    variant = parts[-1]
                    model = " ".join(parts[:-1]).strip()

    make = _infer_make_from_model(make, model)
    model = _valid_vehicle_text(model, kind="model")
    variant = _valid_vehicle_text(variant, kind="variant")
    return make, model, variant


def _extract_fuel(text: str) -> str | None:
    value = _first(
        [
            r"Type\s*of\s*body\s*/\s*Type\s*of\s*Fuel\s*:?\s*[^\n/]{0,80}/\s*(PETROL|DIESEL|ELECTRIC|EV|CNG|LPG|HYBRID)",
            r"Type\s*Of\s*Body\s*/\s*Fuel\s*Type\s*:?\s*[^\n/]{0,80}/\s*(PETROL|DIESEL|ELECTRIC|EV|CNG|LPG|HYBRID)",
            r"Fuel(?:\s*Type)?\s*:?\s*(PETROL|DIESEL|ELECTRIC|EV|CNG|LPG|HYBRID)",
            r"(?:BODY|MICRO-CAR|HATCHBACK|SEDAN|SALOON|SUV|SOLO|PILLION)[^\n/]{0,80}/\s*(PETROL|DIESEL|ELECTRIC|EV|CNG|LPG|HYBRID)",
        ],
        text,
    )
    if not value:
        return None
    value = value.upper()
    return "Electric" if value == "EV" else value.title()


def _extract_cc_kw(text: str, fuel: str | None = None) -> tuple[float | None, float | None]:
    flat = _flat(text)

    cc_raw = _first(
        [
            r"Cubic\s*capacity\s*\(?(?:cc|c\.c\.)\)?(?:\s*/\s*Wattage\s*\(?(?:kW|kw)\)?)?\s*:?\s*(\d{2,5}(?:\.\d+)?)\s*(?:CC|C\.C\.)?",
            r"Cubic\s*Capacity\s*:?\s*(\d{2,5}(?:\.\d+)?)",
            r"Cubic\s*Cap\.?\s*:?\s*(\d{2,5}(?:\.\d+)?)",
            r"Engine\s*Capacity\s*:?\s*(\d{2,5}(?:\.\d+)?)\s*(?:CC)?",
            r"\b(\d{2,5}(?:\.\d+)?)\s*CC\b",
        ],
        flat,
    )

    combined = re.search(
        r"Cubic\s*Cap\.?\s*/\s*Horse\s*Power\s*\(\s*BHP\s*/\s*Kw\s*\)"
        r"\s*:?\s*(\d{1,5}(?:\.\d+)?)\s*/\s*(\d{1,5}(?:\.\d+)?)",
        flat,
        re.I,
    )

    if not cc_raw and combined:
        cc_raw = combined.group(1)

    kw_raw = _first(
        [
            r"(?:Wattage|Motor\s*Power)\s*\(?(?:kW|kw)\)?\s*:?\s*(\d{1,4}(?:\.\d+)?)",
            r"Power\s*\(\s*kW\s*\)\s*:?\s*(\d{1,4}(?:\.\d+)?)",
            r"\b(\d{1,4}(?:\.\d+)?)\s*kW\b",
        ],
        flat,
    )

    if not kw_raw and combined and str(fuel or "").upper() == "ELECTRIC":
        kw_raw = combined.group(2)

    cc = _number(cc_raw)
    kw = _number(kw_raw)

    if cc is not None and not 20 <= cc <= 20000:
        cc = None
    if kw is not None and not 0 < kw <= 2000:
        kw = None

    if str(fuel or "").upper() == "ELECTRIC" and cc == 0:
        cc = None

    # Combined ICE policy/RC headings often say "CC / Wattage(kW)" even though
    # the printed value is an engine displacement such as 1198CC. Do not turn
    # that displacement into an electric motor kW value.
    if str(fuel or "").upper() != "ELECTRIC":
        kw = None

    return cc, kw


def _policy_product(text: str) -> str | None:
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines() if line.strip()]
    for line in lines[:100]:
        upper = line.upper()
        if "MOTORCYCLE / SCOOTER" in upper and ("PACKAGE" in upper or "LIABILITY ONLY" in upper):
            return line.title().replace("Uin:", "UIN:")
        if any(token in upper for token in ("PRIVATE CAR PACKAGE", "MOTOR PACKAGE", "MOTOR INSURANCE")) and len(line) < 160:
            return line.title()
    return None


def _serials(text: str) -> tuple[str | None, str | None]:
    flat=_flat(text)
    registration=_compact_serial(_find_registration(text))
    engine=_compact_serial(_first([
        r"Engine(?:/Motor)?\s*(?:No\.?|Number)\s*:?\s*([A-Z0-9-]{6,30})",
        r"Engine/Motor\s*No\s*:?\s*([A-Z0-9-]{6,30})",
    ],flat))
    chassis=_compact_serial(_first([
        r"Chassis\s*(?:No\.?|Number)\s*:?\s*([A-Z0-9-]{8,35})",
        r"Chasis\s*(?:No\.?|Number)\s*:?\s*([A-Z0-9-]{8,35})",
    ],flat))
    candidates=[]
    for token in re.findall(r"\b[A-Z0-9]{8,25}\b", text.upper()):
        c=_compact_serial(token)
        if not c or c==registration: continue
        if not (any(ch.isalpha() for ch in c) and any(ch.isdigit() for ch in c)): continue
        if c not in candidates: candidates.append(c)
    if engine and _looks_like_chassis(engine) and not chassis:
        chassis,engine=engine,None
    if not chassis:
        chassis=next((c for c in candidates if _looks_like_chassis(c)),None)
    if not engine:
        engine=next((c for c in candidates if c!=chassis and 8<=len(c)<=16 and not _looks_like_chassis(c)),None)
    if engine and chassis and _looks_like_chassis(engine) and not _looks_like_chassis(chassis):
        engine,chassis=chassis,engine
    return engine,chassis


# ---------------------------------------------------------------------------
# POLICY PARSING

# ---------------------------------------------------------------------------
# POLICY PARSING
# ---------------------------------------------------------------------------


def _policy_period(text: str) -> tuple[str | None, str | None]:
    flat = _flat(text)

    explicit = re.search(
        r"(?:Period\s+of\s+(?:Insurance|Cover|Policy)|Policy\s+Period)\s*:?\s*(?:From\s*)?"
        r"(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)?"
        r"\s*(?:To|Till|-)\s*(?:Midnight\s*of\s*)?"
        r"(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
        flat,
        re.I,
    )
    if explicit:
        return _date_iso(explicit.group(1)), _date_iso(explicit.group(2))

    start_raw = _first(
        [
            r"Insurance\s*Start\s*Date(?:\s*&\s*Time)?\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
            r"Policy\s*Start\s*Date(?:\s*&\s*Time)?\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
            r"Period\s+of\s+(?:Insurance|Cover).*?From.*?(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
        ],
        flat,
    )
    expiry_raw = _first(
        [
            r"Insurance\s*(?:Expiry|End)\s*Date(?:\s*&\s*Time)?\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
            r"Policy\s*(?:Expiry|End)\s*Date(?:\s*&\s*Time)?\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
            r"Period\s+of\s+(?:Insurance|Cover).*?(?:To|Till).*?(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
        ],
        flat,
    )
    return _date_iso(start_raw), _date_iso(expiry_raw)


def _specific_cover_period(text: str, cover: str) -> tuple[str | None, str | None]:
    flat = _flat(text)
    if cover == "OD":
        labels = r"(?:Own\s*Damage|OD)"
    else:
        labels = r"(?:Third\s*Party|TP|Liability)"

    match = re.search(
        labels
        + r"[^.]{0,120}?(?:Period|Cover|Policy)?\s*(?:From|Start(?:\s*Date)?)\s*:?\s*"
        + r"(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})"
        + r"[^.]{0,120}?(?:To|Till|Expiry(?:\s*Date)?|End(?:\s*Date)?)\s*:?\s*"
        + r"(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
        flat,
        re.I,
    )
    if match:
        return _date_iso(match.group(1)), _date_iso(match.group(2))

    start = _first(
        [labels + r"\s*(?:Start|From)(?:\s*Date)?\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})"],
        flat,
    )
    end = _first(
        [labels + r"\s*(?:Expiry|End|To)(?:\s*Date)?\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})"],
        flat,
    )
    return _date_iso(start), _date_iso(end)


def _premium_component(text: str, labels: list[str], *, min_value: float = 5, max_value: float = 10_000_000) -> float | None:
    lines=[re.sub(r"\s+"," ",line).strip() for line in text.splitlines() if line.strip()]
    flat=_flat(text)
    for label in labels:
        rx=re.compile(label,re.I)
        for i,line in enumerate(lines):
            if not rx.search(line): continue
            window=" ".join(lines[i:i+3])
            tail=rx.split(window,maxsplit=1)[-1]
            for token in re.findall(r"(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)",tail,re.I):
                amt=_money(token)
                if amt is None or 1900<=amt<=2100: continue
                if min_value<=amt<=max_value: return amt
        m=re.search(rf"{label}.{{0,100}}?(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{{1,2}})?)",flat,re.I)
        if m:
            amt=_money(m.group(1))
            if amt is not None and not 1900<=amt<=2100 and min_value<=amt<=max_value:
                return amt
    return None

def _policy_combined_serials(text: str) -> tuple[str | None, str | None]:
    """Return (engine, chassis), handling combined Chassis/Engine policy fields."""
    flat = _flat(text)
    patterns = [
        r"Chassis\s*(?:No\.?|Number)?\s*\.?\s*/\s*Engine(?:/Motor)?\s*(?:No\.?|Number)?\s*:?\s*([A-Z0-9-]{12,30})\s*/\s*([A-Z0-9-]{7,25})",
        r"Chassis\s*(?:No\.?|Number)?\s*(?:&|and)\s*Engine(?:/Motor)?\s*(?:No\.?|Number)?\s*:?\s*([A-Z0-9-]{12,30})\s*/\s*([A-Z0-9-]{7,25})",
    ]
    for pattern in patterns:
        match = re.search(pattern, flat, re.I)
        if match:
            chassis = _compact_serial(match.group(1))
            engine = _compact_serial(match.group(2))
            if chassis and engine:
                return engine, chassis

    # No combined field matched. Do not recurse; normal serial extraction
    # is handled separately by _serials().
    return None, None


def _policy_amount_after_label(
    text: str,
    labels: list[str],
    *,
    min_value: float = 10,
    max_value: float = 10_000_000,
    pick: str = "first",
    window: int = 180,
) -> float | None:
    """Read a premium amount near a label while ignoring row numbers / IMT numbers."""
    flat = _flat(text)
    for label in labels:
        for match in re.finditer(label, flat, re.I):
            tail = flat[match.end() : match.end() + window]
            candidates: list[float] = []
            for raw in re.findall(r"(?<![A-Za-z0-9])(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)(?![A-Za-z0-9])", tail, re.I):
                amount = _money(raw)
                if amount is None:
                    continue
                if 1900 <= amount <= 2100:  # often a year, not premium
                    continue
                if amount in {1, 2, 3, 4, 5, 28}:  # person counts / IMT numbers
                    continue
                if min_value <= amount <= max_value:
                    candidates.append(amount)
            if candidates:
                return candidates[-1] if pick == "last" else candidates[0]
    return None


def _policy_net_premium(text: str) -> float | None:
    flat = _flat(text)
    value = _first(
        [
            r"Net\s*Premium(?:\s*in\s*Rs)?\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)",
            r"Total\s*Premium\s*Before\s*Tax\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)",
            r"Premium\s*Before\s*Tax\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)",
        ],
        flat,
        re.I,
    )
    return _money(value)


def _policy_total_payable(text: str) -> float | None:
    flat = _flat(text)
    value = _first(
        [
            r"TOTAL\s+PAYABLE\s+PREMIUM\s*(?:₹|Rs\.?|INR)?\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)",
            r"Total\s*\(Rounded\s*Off\)\s*[:\-]?\s*(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)",
            r"Receipt\s*Amount\s*[:\-]?\s*(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)",
        ],
        flat,
        re.I,
    )
    return _money(value)


def _parse_policy(text: str) -> dict[str, Any]:
    flat = _flat(text)

    policy_number = _extract_policy_number(text)

    company = _insurer(text)
    registration = _find_registration(text)
    cover_type = _cover_type(text)
    start_date, expiry_date = _policy_period(text)
    od_start, od_expiry = _specific_cover_period(text, "OD")
    tp_start, tp_expiry = _specific_cover_period(text, "TP")

    # If the policy only prints one common period, map it only where the cover type supports it.
    if cover_type in {"COMPREHENSIVE", "STANDARD"}:
        od_start = od_start or start_date
        od_expiry = od_expiry or expiry_date
    elif cover_type == "STANDALONE_OD":
        od_start = od_start or start_date
        od_expiry = od_expiry or expiry_date
    elif cover_type == "THIRD_PARTY":
        tp_start = tp_start or start_date
        tp_expiry = tp_expiry or expiry_date

    is_future_tp_expiry = False
    if tp_expiry and od_expiry and tp_expiry > od_expiry:
        is_future_tp_expiry = True
        cover_type = "STANDALONE_OD"
    elif cover_type == "STANDALONE_OD":
        is_future_tp_expiry = True

    common_days = _days_between_iso(start_date, expiry_date)
    if (
        cover_type in {"COMPREHENSIVE", "STANDARD"}
        and tp_start is None
        and tp_expiry is None
        and common_days is not None
        and 300 <= common_days <= 370
    ):
        tp_start = start_date
        tp_expiry = expiry_date

    total_payable = _policy_total_payable(text)
    net_premium = _policy_net_premium(text)

    idv_candidates = [
        _first(
            [r"Total\s*Value\s*/\s*IDV\s*:?\s*(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)"],
            flat,
        ),
        _first(
            [r"Insured'?s?\s*Declared\s*Value(?:\s*\([^)]*\))?\s*:?\s*(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)"],
            flat,
        ),
        _first(
            [r"\bIDV\b[^\d]{0,50}([\d,]{4,}(?:\.\d{1,2})?)"],
            flat,
        ),
        _first(
            [r"INSURED\s+DECLARED\s+VALUE.*?\bVehicle\b.*?\b([\d,]{4,}(?:\.\d{1,2})?)\b"],
            flat,
        ),
    ]
    vehicle_idv = _positive_money_candidates(idv_candidates)
    # A four-digit year (for example 2024) is a common OCR false-positive IDV.
    if vehicle_idv is not None and (1900 <= vehicle_idv <= 2100 or vehicle_idv < 5000):
        vehicle_idv = None

    ncb_raw = _first(
        [
            r"(?:NCB|No\s*Claim\s*Bonus)(?:\s*Discount)?\s*[:%@-]?\s*(\d{1,3}(?:\.\d+)?)\s*%",
            r"(\d{1,3}(?:\.\d+)?)\s*%\s*(?:NCB|No\s*Claim\s*Bonus)",
        ],
        flat,
    )
    ncb = _money(ncb_raw)
    if ncb is not None and not 0 <= ncb <= 100:
        ncb = None

    year_raw = _first(
        [
            r"Year\s*(?:Of|of)\s*(?:Manufacture|Mfg)\s*:?\s*(\d{4})",
            r"Year\s*of\s*Mfg\s*.*?\b(19\d{2}|20\d{2})\b",
            r"Year\s*of\s*Manufacturing\s*:?\s*(\d{4})",
            r"Date\s*of\s*Purchase\s*.*?\b(19\d{2}|20\d{2})\b",
        ],
        flat,
    )

    engine, chassis = _serials(text)
    fuel = _extract_fuel(text)
    make, model, variant = _extract_make_model_variant(text)
    cc, kw = _extract_cc_kw(text, fuel)
    make_model = " ".join(item for item in (make, model, variant) if item)
    vehicle_class, subclass = _vehicle_class(text, make_model)

    owner = _extract_person_name(text)

    registration_authority = _first_line(
        [
            r"Name\s*of\s*registration\s*authority\s*:?\s*([^\n]{2,100})",
            r"Registration\s*Authority\s*:?\s*([^\n]{2,100})",
            r"RTO\s*:?\s*([^\n]{2,100})",
        ],
        text,
    )

    basic_od = _policy_amount_after_label(
        text,
        [r"Basic\s*OD\s*Premium", r"Basic\s*Own\s*Damage(?:\s*Premium)?", r"Basic\s*Premium\s*on\s*Vehicle", r"Basic\s*OD\b"],
        min_value=50,
        max_value=1_000_000,
        pick="first",
        window=100,
    )
    basic_tp = _policy_amount_after_label(
        text,
        [r"Basic\s*TP\s*Premium", r"Basic\s*Third\s*Party(?:\s*Premium)?", r"Basic\s*Premium\s*for\s*Third\s*Party", r"Basic\s*TP\b"],
        min_value=50,
        max_value=1_000_000,
        pick="first",
        window=100,
    )
    owner_pa = _policy_amount_after_label(
        text,
        [
            r"Compulsory\s*PA\s*Premium\s*for\s*Owner\s*Driver",
            r"PA\s*(?:Cover\s*)?(?:for\s*)?Owner[- ]?Driver",
            r"Personal\s*Accident\s*(?:Cover\s*)?(?:for\s*)?Owner[- ]?Driver",
            r"CPA\s*(?:Owner[- ]?Driver)?",
        ],
        min_value=50,
        max_value=100_000,
        pick="first",
        window=180,
    )
    paid_driver = _policy_amount_after_label(
        text,
        [
            r"Legal\s*Liability\s*Premium\s*for\s*Paid\s*Driver",
            r"LL\s*(?:to\s*)?Paid\s*Driver",
            r"Legal\s*Liability\s*(?:to\s*)?Paid\s*Driver",
            r"Paid\s*Driver",
        ],
        min_value=30,
        max_value=100_000,
        pick="first",
        window=120,
    )
    total_tp = _policy_amount_after_label(
        text,
        [r"Total\s*TP\s*Premium", r"Calculated\s*TP\s*Premium", r"Total\s*Third\s*Party(?:\s*Premium)?", r"Total\s*Liability\s*Premium"],
        min_value=50,
        max_value=1_000_000,
        pick="first",
        window=80,
    )

    # Keep both net and gross concepts distinct. For policies that don't print a
    # gross payable amount on the visible page, 'premium' falls back to net.
    premium = total_payable if total_payable is not None else net_premium

    return {
        "policyNumber": policy_number,
        "previousPolicyNumber": _valid_policy_identifier(_first(
            [
                r"Previous\s*Policy\s*No\.?\s*:?\s*([A-Z0-9/-]{6,40})",
                r"Previous\s*Policy\s*Number\s*:?\s*([A-Z0-9/-]{6,40})",
            ],
            flat,
            re.I,
        )),
        "companyName": company,
        "productName": _policy_product(text),
        "premium": premium,
        "sumInsured": None,
        "startDate": start_date,
        "expiryDate": expiry_date,
        "odStartDate": od_start,
        "odExpiryDate": od_expiry,
        "tpStartDate": tp_start,
        "tpExpiryDate": tp_expiry,
        "isFutureTpExpiry": is_future_tp_expiry,
        "motorVehicleClass": vehicle_class,
        "motorVehicleSubClass": subclass,
        "motorCoverType": cover_type,
        "vehicleRegistrationNumber": registration,
        "registrationDate": None,
        "registrationAuthority": registration_authority.strip(" :,-") if registration_authority else None,
        "vehicleMake": make,
        "vehicleModel": model,
        "vehicleVariant": variant,
        "vehicleYear": int(year_raw) if year_raw and year_raw.isdigit() else None,
        "vehicleIdv": vehicle_idv,
        "vehicleNcbPercent": ncb,
        "ownerName": owner,
        "engineNumber": engine,
        "chassisNumber": chassis,
        "fuelType": fuel,
        "engineCc": cc,
        "motorKw": kw,
        "basicOdPremium": basic_od,
        "basicTpPremium": basic_tp,
        "ownerDriverPaPremium": owner_pa,
        "paidDriverPremium": paid_driver,
        "totalTpPremium": total_tp,
        "netPremium": net_premium,
    }


# ---------------------------------------------------------------------------
# RC PARSING
# ---------------------------------------------------------------------------


def _parse_rc(text: str) -> dict[str, Any]:
    flat = _flat(text)
    registration = _find_registration(text)
    make, model, variant = _extract_make_model_variant(text)

    if not model:
        model = _first_line(
            [r"Brief\s*Description\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{3,100})"],
            text,
        )

    year_raw = None
    registration_date_raw = None

    # Check inverted Smart Card layout where values precede labels (e.g. Kerala/India digital cards)
    mfg_inverted = re.search(
        r"(?:(\d{1,2})[-/])?(\d{4})\s*(?:\n|\s+)\s*(?:Month[- ]?Year\s*of\s*Mfg|Year\s*of\s*Mfg|Mfg\s*Year)",
        text,
        re.I,
    )
    if mfg_inverted:
        year_raw = mfg_inverted.group(2)

    if not year_raw:
        year_raw = _first(
            [
                r"Year\s*of\s*mnfr\s*:?\s*(\d{4})",
                r"Year\s*of\s*m(?:anufacture|fg)\s*:?\s*(\d{4})",
                r"Month-Year\s*of\s*Mfg\.?\s*:?\s*(?:\d{1,2}[-/]?)?(\d{4})",
                r"Manufacturing\s*Date\s*:?\s*(?:\d{1,2}[-/])?(\d{4})",
            ],
            flat,
        )

    # Inverted Date of Regn where date precedes "Date of Regn": e.g. "13-08-2018\nDate of Regn."
    regn_inverted = re.search(
        r"(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\s*(?:\n|\s+)\s*Date\s*of\s*Regn",
        text,
        re.I,
    )
    if regn_inverted:
        registration_date_raw = regn_inverted.group(1)
    else:
        registration_date_raw = _first(
            [
                r"Date\s*of\s*Registration\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}[-/. ]+[A-Za-z]{3,9}[-/. ]+\d{4})",
                r"Date\s*of\s*Regn\.?\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}[-/. ]+[A-Za-z]{3,9}[-/. ]+\d{4})",
                r"Regn\.?\s*Date\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}[-/. ]+[A-Za-z]{3,9}[-/. ]+\d{4})",
                r"Registration\s*Date\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}[-/. ]+[A-Za-z]{3,9}[-/. ]+\d{4})",
            ],
            flat,
        )

    # Inverted Maker & Model where values precede "Maker's" / "Model Name"
    if not make:
        m_make = re.search(r"([A-Za-z0-9 .&'-]{2,60})\s*\n\s*Maker'?s", text, re.I)
        if m_make:
            make = m_make.group(1).strip()

    if not model:
        m_model = re.search(r"([A-Za-z0-9 .&'/-]{2,60})\s*\n\s*Model\s*Name", text, re.I)
        if m_model:
            model = m_model.group(1).strip()

    engine, chassis = _serials(text)
    fuel = _extract_fuel(text) or _extract_rc_fuel_loose(text)
    cc, kw = _extract_cc_kw(text, fuel)

    if not cc:
        m_cc = re.search(r"(\d{3,5}(?:\.\d{1,2})?)\s*(?:\n|\s+)\s*Cubic\s*Cap", text, re.I)
        if m_cc:
            cc = float(m_cc.group(1))

    # Clean future registration date (if validity date was picked by mistake)
    parsed_reg_iso = _date_iso(registration_date_raw)
    current_year_num = datetime.now().year
    if parsed_reg_iso:
        iso_year = int(parsed_reg_iso.split("-")[0])
        if iso_year > current_year_num:
            # 15-year fitness validity date -> correct to registration year
            corrected_year = iso_year - 15
            parsed_reg_iso = f"{corrected_year}-{parsed_reg_iso.split('-')[1]}-{parsed_reg_iso.split('-')[2]}"
            if not year_raw:
                year_raw = str(corrected_year)

    if not year_raw and parsed_reg_iso:
        year_raw = parsed_reg_iso.split("-")[0]

    # Final defensive cleanup for noisy OCR labels/values.
    make = _infer_make_from_model(make, model)
    model = _valid_vehicle_text(model, kind="model")
    variant = _valid_vehicle_text(variant, kind="variant")

    owner = _clean_name(
        _first_line(
            [
                r"Name\s*of\s*Regd\.?\s*Owner\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{3,100})",
                r"Owner\s*Name\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{3,100})",
                r"Registered\s*Owner\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{3,100})",
                r"Name\s*of\s*Owner\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{3,100})",
            ],
            text,
        )
    )

    registration_authority = _first_line(
        [
            r"Registering\s*Authority\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,100})",
            r"Registration\s*Authority\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,100})",
            r"Name\s*of\s*registration\s*authority\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,100})",
            r"RTO\s*:?[ \t]*(?:\n[ \t]*)?([^\n]{2,100})",
        ],
        text,
    )

    body_type = None

    # New Kerala digital RCs often render the colour/body pair across lines:
    # Colour:
    # / Body Type:
    # STORM WHITE
    # / HATCH BACK
    multiline_body = re.search(
        r"Body\s*Type\s*:?\s*\n\s*[^\n/]{1,80}\s*\n\s*/\s*([^\n]{2,60})",
        text,
        re.I,
    )
    if multiline_body:
        body_type = multiline_body.group(1).strip()

    if not body_type:
        body_match = re.search(
            r"Colour\s*:?\s*/\s*Body\s*Type\s*:?\s*([^/]{1,80})\s*/\s*([A-Za-z][A-Za-z -]{2,60})",
            flat,
            re.I,
        )
        if body_match:
            body_type = body_match.group(2).strip()

    if not body_type:
        body_type = _first_line(
            [
                r"Type\s*of\s*Body\s*:?\s*([^\n]{2,60})",
                r"Body\s*Type\s*:?\s*([^\n]{2,60})",
            ],
            text,
        )

    vehicle_class, subclass = _vehicle_class(
        text,
        " ".join(item for item in (make, model, variant) if item),
    )

    return {
        "policyNumber": None,
        "previousPolicyNumber": None,
        "companyName": None,
        "productName": None,
        "premium": None,
        "sumInsured": None,
        "startDate": None,
        "expiryDate": None,
        "odStartDate": None,
        "odExpiryDate": None,
        "tpStartDate": None,
        "motorVehicleClass": vehicle_class,
        "motorVehicleSubClass": subclass,
        "motorCoverType": None,
        "vehicleRegistrationNumber": registration,
        "registrationDate": parsed_reg_iso,
        "registrationAuthority": registration_authority.strip(" :,-") if registration_authority else None,
        "vehicleMake": make,
        "vehicleModel": model,
        "vehicleVariant": variant,
        "vehicleYear": int(year_raw) if year_raw and str(year_raw).isdigit() else None,
        "monthYearOfMfg": f"06-{year_raw}" if year_raw and str(year_raw).isdigit() else None,
        "vehicleIdv": None,
        "vehicleNcbPercent": None,
        "ownerName": owner,
        "engineNumber": engine,
        "chassisNumber": chassis,
        "fuelType": fuel,
        "engineCc": cc,
        "motorKw": kw,
        "bodyType": _valid_body_type(body_type),
        "basicOdPremium": None,
        "basicTpPremium": None,
        "ownerDriverPaPremium": None,
        "paidDriverPremium": None,
        "totalTpPremium": None,
        "netPremium": None,
    }


# ---------------------------------------------------------------------------
# AADHAAR PARSING
# ---------------------------------------------------------------------------


def _parse_aadhaar(text: str) -> dict[str, Any]:
    flat = _flat(text)
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines() if line.strip()]

    aadhaar_number = _first(
        [r"\b(\d{4}\s+\d{4}\s+\d{4})\b", r"\b(\d{12})\b"],
        flat,
        re.I,
    )
    last4 = re.sub(r"\D", "", aadhaar_number or "")[-4:] or None

    dob_raw = _first(
        [
            r"(?:DOB|Date\s*of\s*Birth)\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})",
            r"(?:DOB|Date\s*of\s*Birth)\s*:?\s*(\d{4}[/-]\d{1,2}[/-]\d{1,2})",
        ],
        flat,
        re.I,
    )
    yob = _first([r"(?:YOB|Year\s*of\s*Birth)\s*:?\s*(19\d{2}|20\d{2})"], flat, re.I)
    gender = _first([r"\b(MALE|FEMALE|TRANSGENDER)\b"], flat, re.I)

    name = _first(
        [r"(?:Name)\s*:?\s*([A-Z][A-Z .]{2,80}?)(?=\s+(?:DOB|YOB|Date of Birth|Year of Birth|Male|Female)\b)"],
        flat,
        re.I,
    )
    if not name:
        stop_words = {
            "GOVERNMENT OF INDIA",
            "GOVT OF INDIA",
            "AADHAAR",
            "UNIQUE IDENTIFICATION AUTHORITY OF INDIA",
            "MALE",
            "FEMALE",
            "TRANSGENDER",
            "DOB",
            "YOB",
            "ADDRESS",
        }
        for line in lines[:25]:
            upper = line.upper().strip(" :")
            if any(word in upper for word in stop_words):
                continue
            if re.fullmatch(r"[A-Za-z][A-Za-z .]{2,60}", line) and 1 <= len(line.split()) <= 6:
                name = line
                break

    address = _first(
        [r"Address\s*:?\s*(.{15,250}?)(?=\b\d{4}\s*\d{4}\s*\d{4}\b|\bVID\b|$)"],
        text,
        re.I | re.S,
    )
    if address:
        address = re.sub(r"\s+", " ", address).strip(" ,:;-")

    return {
        "policyNumber": None,
        "previousPolicyNumber": None,
        "companyName": None,
        "productName": None,
        "premium": None,
        "sumInsured": None,
        "startDate": None,
        "expiryDate": None,
        "odStartDate": None,
        "odExpiryDate": None,
        "tpStartDate": None,
        "tpExpiryDate": None,
        "motorVehicleClass": None,
        "motorVehicleSubClass": None,
        "motorCoverType": None,
        "vehicleRegistrationNumber": None,
        "registrationDate": None,
        "registrationAuthority": None,
        "vehicleMake": None,
        "vehicleModel": None,
        "vehicleVariant": None,
        "vehicleYear": None,
        "vehicleIdv": None,
        "vehicleNcbPercent": None,
        "ownerName": name,
        "engineNumber": None,
        "chassisNumber": None,
        "fuelType": None,
        "engineCc": None,
        "motorKw": None,
        "bodyType": None,
        "basicOdPremium": None,
        "basicTpPremium": None,
        "ownerDriverPaPremium": None,
        "paidDriverPremium": None,
        "totalTpPremium": None,
        "netPremium": None,
        "aadhaarName": name,
        "aadhaarDob": _date_iso(dob_raw),
        "aadhaarYearOfBirth": yob,
        "aadhaarGender": gender.title() if gender else None,
        "aadhaarAddress": address,
        "aadhaarLast4": last4,
    }


# ---------------------------------------------------------------------------
# DOCUMENT TYPE / CONFIDENCE
# ---------------------------------------------------------------------------


def _detect_document_type(text: str, hint: str) -> str:
    hint = (hint or "AUTO").upper()
    if hint in {"POLICY", "OLD_POLICY", "RC", "AADHAAR"}:
        return hint

    upper = text.upper()
    if "AADHAAR" in upper or "UNIQUE IDENTIFICATION AUTHORITY OF INDIA" in upper:
        return "AADHAAR"
    if "CERTIFICATE OF INSURANCE" in upper or "POLICY NUMBER" in upper or "POLICY NO" in upper:
        return "POLICY"
    if "REGISTRATION CERTIFICATE" in upper or "REGN. NUMBER" in upper or ("CHASSIS" in upper and "ENGINE" in upper):
        return "RC"
    return "UNKNOWN"


def _confidence(document_type: str, data: dict[str, Any]) -> float:
    if document_type in {"POLICY", "OLD_POLICY"}:
        keys = [
            "policyNumber",
            "companyName",
            "vehicleRegistrationNumber",
            "startDate",
            "expiryDate",
            "vehicleIdv",
            "vehicleMake",
            "vehicleModel",
            "engineCc",
        ]
    elif document_type == "RC":
        keys = [
            "vehicleRegistrationNumber",
            "registrationDate",
            "vehicleMake",
            "vehicleModel",
            "vehicleYear",
            "engineNumber",
            "chassisNumber",
            "ownerName",
            "fuelType",
            "engineCc",
        ]
    elif document_type == "AADHAAR":
        keys = ["aadhaarName", "aadhaarDob", "aadhaarYearOfBirth", "aadhaarGender", "aadhaarAddress", "aadhaarLast4"]
    else:
        keys = ["vehicleRegistrationNumber", "policyNumber", "vehicleMake", "vehicleModel"]

    found = sum(1 for key in keys if data.get(key) not in (None, "", []))
    return round(min(0.98, 0.35 + 0.63 * (found / max(1, len(keys)))), 2)


# ---------------------------------------------------------------------------
# PUBLIC ENTRY POINT
# ---------------------------------------------------------------------------


def parse_document(text: str, hint: str = "AUTO") -> dict[str, Any]:
    text = _clean_text(text)
    document_type = _detect_document_type(text, hint)

    if document_type in {"POLICY", "OLD_POLICY"}:
        data = _parse_policy(text)
        data["policyType"] = (
            "MOTOR"
            if any(data.get(key) for key in ("vehicleRegistrationNumber", "vehicleMake", "vehicleModel"))
            or "MOTOR" in text.upper()
            else None
        )
    elif document_type == "RC":
        data = _parse_rc(text)
        data["policyType"] = "MOTOR"
    elif document_type == "AADHAAR":
        data = _parse_aadhaar(text)
        data["policyType"] = None
    else:
        policy_data = _parse_policy(text)
        rc_data = _parse_rc(text)
        policy_count = sum(value not in (None, "", []) for value in policy_data.values())
        rc_count = sum(value not in (None, "", []) for value in rc_data.values())

        if policy_count >= rc_count:
            data, document_type = policy_data, "POLICY"
        else:
            data, document_type = rc_data, "RC"

        data["policyType"] = "MOTOR" if data.get("vehicleRegistrationNumber") else None

    detected = [key for key, value in data.items() if value not in (None, "", [])]
    data["documentType"] = document_type
    data["confidence"] = _confidence(document_type, data)
    data["detectedFields"] = detected
    data["remarks"] = [
        "Extracted locally by Agents India Document Reader.",
        "Please verify extracted values before saving the policy.",
    ]
    return data
