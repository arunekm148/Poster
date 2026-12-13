"use client";

import { useState } from "react";
import { StaffPerformanceStat } from "@/lib/followUpUsers";

type Props = {
  stats: StaffPerformanceStat[];
  selectedUserKey: string;
  dateLabel: string;
  onSelectUser: (userKey: string) => void;
};

type ChartViewMode = "ALL" | "ENQUIRIES" | "FOLLOWUPS";

function percentWidth(part: number, maxVal: number): string {
  if (!part || !maxVal) return "0%";
  const pct = Math.max(4, Math.min(100, (part / maxVal) * 100));
  return `${pct.toFixed(1)}%`;
}

export default function StaffPerformanceChart({
  stats,
  selectedUserKey,
  dateLabel,
  onSelectUser,
}: Props) {
  const [viewMode, setViewMode] = useState<ChartViewMode>("ALL");
  const [collapsed, setCollapsed] = useState(false);

  if (stats.length === 0) {
    return null;
  }

  const maxEnquiries = Math.max(...stats.map((s) => s.totalEnquiries), 1);
  const maxFollowUps = Math.max(...stats.map((s) => s.totalFollowUps), 1);

  const teamTotals = stats.reduce(
    (acc, row) => {
      acc.enquiries += row.totalEnquiries;
      acc.open += row.openEnquiries;
      acc.inFollowUp += row.followUpEnquiries;
      acc.converted += row.convertedEnquiries;
      acc.closed += row.closedEnquiries;
      acc.followUps += row.totalFollowUps;
      acc.pendingFollowUps += row.pendingFollowUps;
      acc.doneFollowUps += row.completedFollowUps;
      return acc;
    },
    {
      enquiries: 0,
      open: 0,
      inFollowUp: 0,
      converted: 0,
      closed: 0,
      followUps: 0,
      pendingFollowUps: 0,
      doneFollowUps: 0,
    }
  );

  // Build SVG donut chart arcs for overall enquiry status mix
  const donutSize = 104;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = [
    {
      label: "Open / New",
      count: teamTotals.open,
      stroke: "#06b6d4",
      dotClass: "bg-cyan-500",
    },
    {
      label: "Follow-up",
      count: teamTotals.inFollowUp,
      stroke: "#f97316",
      dotClass: "bg-orange-500",
    },
    {
      label: "Converted",
      count: teamTotals.converted,
      stroke: "#10b981",
      dotClass: "bg-emerald-500",
    },
    {
      label: "Closed / Lost",
      count: teamTotals.closed,
      stroke: "#94a3b8",
      dotClass: "bg-slate-400",
    },
  ];

  const totalDonut = Math.max(
    donutSegments.reduce((sum, seg) => sum + seg.count, 0),
    0
  );

  let cumulativeFraction = 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
            📊 Staff-wise Enquiry & Follow-up Performance ({dateLabel})
          </h3>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
            Visual comparison of leads handled, follow-ups logged, and conversions. Click any staff bar to filter.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "ALL", label: "Both Charts" },
              { value: "ENQUIRIES", label: "Enquiries" },
              { value: "FOLLOWUPS", label: "Follow-ups" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setViewMode(tab.value)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                viewMode === tab.value
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-black text-slate-600 hover:bg-slate-100"
          >
            {collapsed ? "Expand Graph" : "Collapse"}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="mt-3 grid gap-3 lg:grid-cols-[240px_1fr]">
          {/* LEFT: TEAM DONUT + TOTALS */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-3">
              <svg
                width={donutSize}
                height={donutSize}
                viewBox={`0 0 ${donutSize} ${donutSize}`}
                className="shrink-0 -rotate-90"
                aria-label="Enquiry status donut chart"
              >
                <circle
                  cx={donutSize / 2}
                  cy={donutSize / 2}
                  r={radius}
                  fill="transparent"
                  stroke="#e2e8f0"
                  strokeWidth="12"
                />
                {totalDonut > 0 &&
                  donutSegments.map((seg) => {
                    if (seg.count === 0) return null;
                    const fraction = seg.count / totalDonut;
                    const dashLength = fraction * circumference;
                    const dashOffset = -cumulativeFraction * circumference;
                    cumulativeFraction += fraction;
                    return (
                      <circle
                        key={seg.label}
                        cx={donutSize / 2}
                        cy={donutSize / 2}
                        r={radius}
                        fill="transparent"
                        stroke={seg.stroke}
                        strokeWidth="12"
                        strokeDasharray={`${dashLength} ${circumference}`}
                        strokeDashoffset={dashOffset}
                      />
                    );
                  })}
              </svg>

              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Team Totals
                </p>
                <p className="text-xl font-black text-slate-900">
                  {teamTotals.enquiries}{" "}
                  <span className="text-xs font-bold text-slate-500">
                    Leads
                  </span>
                </p>
                <p className="text-sm font-black text-orange-700">
                  {teamTotals.followUps}{" "}
                  <span className="text-xs font-bold text-slate-500">
                    Follow-ups
                  </span>
                </p>
              </div>
            </div>

            <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5">
              {donutSegments.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between text-[11px] font-bold text-slate-600"
                >
                  <span className="flex items-center gap-1.5">
                    <span className={`h-2.5 w-2.5 rounded-full ${seg.dotClass}`} />
                    {seg.label}
                  </span>
                  <span className="font-black text-slate-900">{seg.count}</span>
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-slate-100 pt-1 text-[11px] font-bold text-slate-600">
                <span>Follow-ups Done / Pending</span>
                <span className="font-black text-emerald-700">
                  {teamTotals.doneFollowUps} /{" "}
                  <span className="text-amber-700">
                    {teamTotals.pendingFollowUps}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT: STAFF-WISE BAR CHARTS */}
          <div className="space-y-2">
            {stats.map((row) => {
              const isSelected = selectedUserKey === row.key;
              return (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => onSelectUser(isSelected ? "ALL" : row.key)}
                  className={`block w-full rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? "border-orange-500 bg-orange-50 ring-2 ring-orange-100"
                      : "border-slate-200 bg-white hover:border-orange-300"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-black text-slate-900">
                        {row.name}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-700">
                        {row.roleLabel}
                      </span>
                      {row.staffCode && (
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">
                          {row.staffCode}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
                      <span className="rounded-md bg-teal-50 px-2 py-0.5 text-teal-800">
                        Enquiries: {row.totalEnquiries}
                      </span>
                      <span className="rounded-md bg-orange-50 px-2 py-0.5 text-orange-800">
                        Follow-ups: {row.totalFollowUps}
                      </span>
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-800">
                        Conv: {row.conversionRate}%
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 space-y-2">
                    {(viewMode === "ALL" || viewMode === "ENQUIRIES") && (
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-500">
                          <span>Enquiry Summary ({row.totalEnquiries})</span>
                          <span>
                            Open {row.openEnquiries} · Follow-up{" "}
                            {row.followUpEnquiries} · Converted{" "}
                            {row.convertedEnquiries}
                          </span>
                        </div>
                        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                          {row.openEnquiries > 0 && (
                            <div
                              style={{
                                width: percentWidth(
                                  row.openEnquiries,
                                  maxEnquiries
                                ),
                              }}
                              className="h-full bg-cyan-500 transition-all"
                              title={`Open / New: ${row.openEnquiries}`}
                            />
                          )}
                          {row.followUpEnquiries > 0 && (
                            <div
                              style={{
                                width: percentWidth(
                                  row.followUpEnquiries,
                                  maxEnquiries
                                ),
                              }}
                              className="h-full bg-orange-500 transition-all"
                              title={`In Follow-up: ${row.followUpEnquiries}`}
                            />
                          )}
                          {row.convertedEnquiries > 0 && (
                            <div
                              style={{
                                width: percentWidth(
                                  row.convertedEnquiries,
                                  maxEnquiries
                                ),
                              }}
                              className="h-full bg-emerald-500 transition-all"
                              title={`Converted: ${row.convertedEnquiries}`}
                            />
                          )}
                          {row.closedEnquiries > 0 && (
                            <div
                              style={{
                                width: percentWidth(
                                  row.closedEnquiries,
                                  maxEnquiries
                                ),
                              }}
                              className="h-full bg-slate-400 transition-all"
                              title={`Closed / Lost: ${row.closedEnquiries}`}
                            />
                          )}
                        </div>
                      </div>
                    )}

                    {(viewMode === "ALL" || viewMode === "FOLLOWUPS") && (
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-500">
                          <span>Follow-up Activity ({row.totalFollowUps})</span>
                          <span>
                            Done {row.completedFollowUps} · Pending{" "}
                            {row.pendingFollowUps} · Closed{" "}
                            {row.closedFollowUps}
                          </span>
                        </div>
                        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                          {row.completedFollowUps > 0 && (
                            <div
                              style={{
                                width: percentWidth(
                                  row.completedFollowUps,
                                  maxFollowUps
                                ),
                              }}
                              className="h-full bg-emerald-500 transition-all"
                              title={`Done / Converted: ${row.completedFollowUps}`}
                            />
                          )}
                          {row.pendingFollowUps > 0 && (
                            <div
                              style={{
                                width: percentWidth(
                                  row.pendingFollowUps,
                                  maxFollowUps
                                ),
                              }}
                              className="h-full bg-amber-500 transition-all"
                              title={`Pending: ${row.pendingFollowUps}`}
                            />
                          )}
                          {row.closedFollowUps > 0 && (
                            <div
                              style={{
                                width: percentWidth(
                                  row.closedFollowUps,
                                  maxFollowUps
                                ),
                              }}
                              className="h-full bg-rose-400 transition-all"
                              title={`Closed / Lost: ${row.closedFollowUps}`}
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}

            <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 pt-1 text-[10px] font-bold text-slate-500">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-cyan-500" /> Open / New
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-orange-500" /> In Follow-up
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Converted / Done
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Pending Follow-up
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-400" /> Closed / Lost
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
