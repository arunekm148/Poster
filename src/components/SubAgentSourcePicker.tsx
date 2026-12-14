"use client";

import { useState } from "react";

export type SubAgentOptionItem = {
  id: string;
  code?: string | null;
  name: string;
  phone?: string | null;
  whatsapp?: string | null;
  isActive?: boolean | null;
};

export type RenewalSourceMode = "ALL" | "DIRECT" | "SUB_AGENT";

function normalizeTenDigitPhone(value: string): string {
  return value.replace(/\D/g, "").slice(0, 10);
}

type Props = {
  userId: string;
  sourceMode: RenewalSourceMode;
  allowAllOption?: boolean;
  selectedSubAgentId: string;
  subAgents: SubAgentOptionItem[];
  loadingSubAgents?: boolean;
  onSourceModeChange: (mode: RenewalSourceMode) => void;
  onSubAgentSelect: (
    subAgentId: string,
    subAgent?: SubAgentOptionItem
  ) => void;
  onSubAgentCreated: (subAgent: SubAgentOptionItem) => void;
  label?: string;
  directLabel?: string;
  subAgentLabel?: string;
  directDescription?: string;
  subAgentDescription?: string;
  selectLabel?: string;
  required?: boolean;
};

export default function SubAgentSourcePicker({
  userId,
  sourceMode,
  allowAllOption = false,
  selectedSubAgentId,
  subAgents,
  loadingSubAgents = false,
  onSourceModeChange,
  onSubAgentSelect,
  onSubAgentCreated,
  label = "Renewal Source (Direct / Sub Agent)",
  directLabel = "👤 Direct",
  subAgentLabel = "🤝 Sub Agent",
  directDescription,
  subAgentDescription,
  selectLabel,
  required = false,
}: Props) {
  const [showCreator, setShowCreator] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");

  async function handleCreateSubAgent() {
    if (creating) return;

    const cleanName = newName.trim();
    const cleanPhone = normalizeTenDigitPhone(newPhone);

    if (cleanName.length < 2) {
      setCreateError("Please enter a valid Sub-Agent name.");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setCreateError("Please enter a valid 10 digit Sub-Agent mobile number.");
      return;
    }

    try {
      setCreating(true);
      setCreateError("");
      setCreateSuccess("");

      const response = await fetch("/api/sub-agents", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId,
          name: cleanName,
          phone: cleanPhone,
          whatsapp: cleanPhone,
          notes: newNotes.trim() || null,
        }),
      });

      const data: {
        success?: boolean;
        message?: string;
        subAgent?: SubAgentOptionItem;
      } = await response.json().catch(() => ({}));

      if (!response.ok || data.success === false || !data.subAgent?.id) {
        throw new Error(data.message || "Unable to create Sub-Agent.");
      }

      const created = data.subAgent;
      onSubAgentCreated(created);
      onSourceModeChange("SUB_AGENT");
      onSubAgentSelect(created.id, created);

      setCreateSuccess(
        data.message || `Sub-Agent ${created.name} created and selected.`
      );
      setNewName("");
      setNewPhone("");
      setNewNotes("");
      setShowCreator(false);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Unable to create Sub-Agent."
      );
    } finally {
      setCreating(false);
    }
  }

  const modeButtons: { value: RenewalSourceMode; label: string; description?: string }[] = [
    ...(allowAllOption ? [{ value: "ALL" as const, label: "All Sources" }] : []),
    { value: "DIRECT", label: directLabel, description: directDescription },
    { value: "SUB_AGENT", label: subAgentLabel, description: subAgentDescription },
  ];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-black text-slate-800">
          {label}
        </label>

        <button
          type="button"
          onClick={() => {
            setShowCreator((prev) => !prev);
            setCreateError("");
            setCreateSuccess("");
            if (sourceMode !== "SUB_AGENT") {
              onSourceModeChange("SUB_AGENT");
            }
          }}
          className="rounded-lg border border-violet-300 bg-violet-50 px-2.5 py-1 text-[11px] font-black text-violet-800 hover:bg-violet-100"
        >
          {showCreator ? "Close Sub-Agent Form" : "+ Create Sub Agent"}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {modeButtons.map((btn) => {
          const active = sourceMode === btn.value;
          return (
            <button
              key={btn.value}
              type="button"
              onClick={() => {
                onSourceModeChange(btn.value);
                if (btn.value !== "SUB_AGENT") {
                  onSubAgentSelect("", undefined);
                }
              }}
              className={`rounded-xl border px-3.5 py-2 text-left text-xs font-black transition ${
                active
                  ? btn.value === "SUB_AGENT"
                    ? "border-violet-600 bg-violet-600 text-white"
                    : "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div>{btn.label}</div>
              {btn.description && (
                <div
                  className={`mt-0.5 text-[11px] font-semibold ${
                    active ? "text-white/85" : "text-slate-500"
                  }`}
                >
                  {btn.description}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {createSuccess && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
          ✅ {createSuccess}
        </p>
      )}

      {sourceMode === "SUB_AGENT" && (
        <div>
          <label className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-600">
            {selectLabel || `Select Sub Agent from Database (${subAgents.length})`}
          </label>
          <select
            aria-label={selectLabel || "Select Sub Agent from Database"}
            required={required}
            value={selectedSubAgentId}
            disabled={loadingSubAgents}
            onChange={(e) => {
              const id = e.target.value;
              const match = subAgents.find((sa) => sa.id === id);
              onSubAgentSelect(id, match);
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:bg-slate-50"
          >
            <option value="">
              {loadingSubAgents
                ? "Loading Sub-Agents..."
                : subAgents.length === 0
                  ? "No Sub-Agents in database yet — click + Create Sub Agent"
                  : allowAllOption
                    ? "All Sub-Agents"
                    : "-- Select Sub Agent --"}
            </option>
            {subAgents.map((sa) => (
              <option key={sa.id} value={sa.id}>
                {sa.name}
                {sa.code ? ` · ${sa.code}` : ""}
                {sa.phone ? ` (${sa.phone})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {showCreator && (
        <div className="space-y-2.5 rounded-xl border border-violet-200 bg-violet-50/70 p-3">
          <p className="text-xs font-black text-violet-900">
            Quick Create Sub Agent (Saved to Database)
          </p>

          {createError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700">
              ⚠️ {createError}
            </p>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Sub-Agent Name *"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-950 outline-none focus:border-violet-500"
            />
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={newPhone}
              onChange={(e) => setNewPhone(normalizeTenDigitPhone(e.target.value))}
              placeholder="10 digit mobile *"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-950 outline-none focus:border-violet-500"
            />
          </div>

          <input
            type="text"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            placeholder="Location / Notes (Optional)"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-950 outline-none focus:border-violet-500"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={creating}
              onClick={handleCreateSubAgent}
              className="rounded-xl bg-violet-700 px-3.5 py-2 text-xs font-black text-white hover:bg-violet-800 disabled:opacity-50"
            >
              {creating ? "Creating..." : "Save Sub Agent"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreator(false);
                setCreateError("");
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
