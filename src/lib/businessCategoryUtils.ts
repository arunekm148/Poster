export const DEFAULT_FILTER_CATEGORY_LABELS = [
  "Health Insurance",
  "Motor Insurance",
  "Life Insurance",
  "General Insurance",
  "Investment",
  "Loan",
  "Other",
] as const;

export function getEnquiryBusinessCategoryLabel(
  businessType?: string | null,
  businessCategory?: string | null
): string {
  const custom = String(businessCategory ?? "").trim();
  if (custom) {
    return custom;
  }

  const normalized = String(businessType ?? "").trim().toUpperCase();
  switch (normalized) {
    case "HEALTH":
    case "HEALTH INSURANCE":
      return "Health Insurance";
    case "MOTOR":
    case "MOTOR INSURANCE":
      return "Motor Insurance";
    case "LIFE":
    case "LIFE INSURANCE":
      return "Life Insurance";
    case "GENERAL":
    case "GENERAL INSURANCE":
      return "General Insurance";
    case "INVESTMENT":
      return "Investment";
    case "LOAN":
      return "Loan";
    case "OTHER":
      return "Other";
    default:
      return String(businessType ?? "").trim();
  }
}

export function getBusinessCategoryKey(
  businessType?: string | null,
  businessCategory?: string | null
): string {
  return getEnquiryBusinessCategoryLabel(businessType, businessCategory)
    .trim()
    .toUpperCase();
}

export function doesRecordMatchBusinessFilter(
  businessType: string | null | undefined,
  businessCategory: string | null | undefined,
  selectedBusinessKey: string
): boolean {
  if (!selectedBusinessKey || selectedBusinessKey === "ALL") {
    return true;
  }
  return (
    getBusinessCategoryKey(businessType, businessCategory) ===
    selectedBusinessKey.trim().toUpperCase()
  );
}

export type BusinessFilterOption = {
  value: string;
  label: string;
  count: number;
};

export function buildBusinessFilterOptions(
  records: Array<{
    businessType?: string | null;
    businessCategory?: string | null;
  }>,
  customCategories: Array<{ name?: string | null }> = []
): BusinessFilterOption[] {
  const counts = new Map<string, { label: string; count: number }>();

  for (const label of DEFAULT_FILTER_CATEGORY_LABELS) {
    counts.set(label.toUpperCase(), { label, count: 0 });
  }

  for (const cat of customCategories) {
    const label = String(cat?.name ?? "").trim();
    if (!label) continue;
    const key = label.toUpperCase();
    if (!counts.has(key)) {
      counts.set(key, { label, count: 0 });
    }
  }

  for (const rec of records) {
    const label = getEnquiryBusinessCategoryLabel(
      rec.businessType,
      rec.businessCategory
    );
    if (!label) continue;
    const key = label.toUpperCase();
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { label, count: 1 });
    }
  }

  return Array.from(counts.entries()).map(([value, entry]) => ({
    value,
    label: entry.label,
    count: entry.count,
  }));
}
