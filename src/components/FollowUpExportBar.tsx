"use client";

import { useState } from "react";
import {
  FollowUpActorRecord,
  UserFilterOption,
  detectLocalStaffViewer,
  doesActorMatchFilterKey,
  getFollowUpActorInfo,
} from "@/lib/followUpUsers";
import {
  exportFollowUpsToExcel,
  exportFollowUpsToPdf,
} from "@/lib/followUpExport";

type Props = {
  items: FollowUpActorRecord[];
  userOptions: UserFilterOption[];
  selectedUserKey: string;
  agentName?: string;
  dateSummary: string;
  statusLabel: string;
  baseFileName?: string;
  inline?: boolean;
};

export default function FollowUpExportBar({
  items,
  userOptions,
  selectedUserKey,
  agentName,
  dateSummary,
  statusLabel,
  baseFileName = "agentsindia-followups",
  inline = false,
}: Props) {
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  if (detectLocalStaffViewer().isStaff) {
    return null;
  }

  const selectedOption =
    selectedUserKey !== "ALL"
      ? userOptions.find((opt) => opt.key === selectedUserKey)
      : undefined;

  async function runExport(
    format: "PDF" | "EXCEL",
    scope: "SELECTED" | "ALL_STAFF"
  ) {
    if (exportingKey) return;

    const useSingleStaff = scope === "SELECTED" && Boolean(selectedOption);
    const scopedOptions = useSingleStaff && selectedOption
      ? [selectedOption]
      : userOptions;

    const scopedItems = useSingleStaff
      ? items.filter((item) =>
          doesActorMatchFilterKey(
            getFollowUpActorInfo(item, agentName),
            selectedUserKey,
            userOptions
          )
        )
      : items;

    const scopeLabel = useSingleStaff && selectedOption
      ? `${selectedOption.name} (${selectedOption.roleLabel})`
      : "All Staff & Users";

    const safeSlug = useSingleStaff && selectedOption
      ? `${baseFileName}-${selectedOption.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "staff"}`
      : `${baseFileName}-all-staff`;

    const payload = {
      items: scopedItems,
      userOptions: scopedOptions,
      agentName,
      scopeLabel,
      dateSummary,
      statusLabel,
      fileSlug: safeSlug,
    };

    try {
      setExportingKey(`${format}-${scope}`);
      setNotice("");
      const savedName =
        format === "PDF"
          ? await exportFollowUpsToPdf(payload)
          : exportFollowUpsToExcel(payload);
      setNotice(`Downloaded ${savedName}`);
    } catch (err) {
      setNotice(
        err instanceof Error ? `Export failed: ${err.message}` : "Export failed."
      );
    } finally {
      setExportingKey(null);
    }
  }

  if (inline) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {selectedOption && (
          <>
            <button
              type="button"
              disabled={Boolean(exportingKey)}
              onClick={() => void runExport("PDF", "SELECTED")}
              className="rounded-lg border border-rose-300 bg-white px-2.5 py-2 text-xs font-black text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
              title={`Export PDF for ${selectedOption.name}`}
            >
              {exportingKey === "PDF-SELECTED" ? "PDF..." : `📄 ${selectedOption.name}`}
            </button>

            <button
              type="button"
              disabled={Boolean(exportingKey)}
              onClick={() => void runExport("EXCEL", "SELECTED")}
              className="rounded-lg border border-emerald-300 bg-white px-2.5 py-2 text-xs font-black text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
              title={`Export Excel for ${selectedOption.name}`}
            >
              {exportingKey === "EXCEL-SELECTED" ? "XLS..." : `📊 ${selectedOption.name}`}
            </button>
          </>
        )}

        <button
          type="button"
          disabled={Boolean(exportingKey)}
          onClick={() => void runExport("PDF", "ALL_STAFF")}
          className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-black text-white transition hover:bg-rose-700 disabled:opacity-50 sm:text-sm"
          title="Download PDF report (All Staff)"
        >
          {exportingKey === "PDF-ALL_STAFF" ? "PDF..." : "📄 PDF"}
        </button>

        <button
          type="button"
          disabled={Boolean(exportingKey)}
          onClick={() => void runExport("EXCEL", "ALL_STAFF")}
          className="rounded-xl bg-emerald-700 px-3 py-2 text-xs font-black text-white transition hover:bg-emerald-800 disabled:opacity-50 sm:text-sm"
          title="Download Excel report (All Staff)"
        >
          {exportingKey === "EXCEL-ALL_STAFF" ? "Excel..." : "📊 Excel"}
        </button>

        {notice && (
          <span className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800">
            {notice}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900">
          📤 Export Report
        </span>
        {notice && (
          <span className="rounded-lg bg-white px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 shadow-xs">
            {notice}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {selectedOption && (
          <>
            <button
              type="button"
              disabled={Boolean(exportingKey)}
              onClick={() => void runExport("PDF", "SELECTED")}
              className="rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-black text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
            >
              {exportingKey === "PDF-SELECTED"
                ? "Generating PDF..."
                : `📄 PDF (${selectedOption.name})`}
            </button>

            <button
              type="button"
              disabled={Boolean(exportingKey)}
              onClick={() => void runExport("EXCEL", "SELECTED")}
              className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-black text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
            >
              {exportingKey === "EXCEL-SELECTED"
                ? "Generating Excel..."
                : `📊 Excel (${selectedOption.name})`}
            </button>
          </>
        )}

        <button
          type="button"
          disabled={Boolean(exportingKey)}
          onClick={() => void runExport("PDF", "ALL_STAFF")}
          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-black text-white transition hover:bg-rose-700 disabled:opacity-50"
        >
          {exportingKey === "PDF-ALL_STAFF"
            ? "Generating PDF..."
            : "📄 PDF (All Staff)"}
        </button>

        <button
          type="button"
          disabled={Boolean(exportingKey)}
          onClick={() => void runExport("EXCEL", "ALL_STAFF")}
          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-black text-white transition hover:bg-emerald-800 disabled:opacity-50"
        >
          {exportingKey === "EXCEL-ALL_STAFF"
            ? "Generating Excel..."
            : "📊 Excel (All Staff)"}
        </button>
      </div>
    </div>
  );
}
