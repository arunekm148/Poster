"use client";

import Link from "next/link";

type Props = {
  activeTab: "ENQUIRIES" | "FOLLOW_UPS";
  enquiryCount?: number;
  followUpCount?: number;
};

export default function EnquiryFollowUpSwitch({
  activeTab,
  enquiryCount,
  followUpCount,
}: Props) {
  const isEnquiries = activeTab === "ENQUIRIES";
  const isFollowUps = activeTab === "FOLLOW_UPS";

  return (
    <div
      role="tablist"
      aria-label="Switch between Enquiries and Follow-ups"
      className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm"
    >
      <Link
        href="/enquiries"
        role="tab"
        aria-selected={isEnquiries}
        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-black transition ${
          isEnquiries
            ? "bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-sm"
            : "text-slate-700 hover:bg-slate-100"
        }`}
      >
        <span>📋 Enquiries</span>
        {typeof enquiryCount === "number" && (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
              isEnquiries
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {enquiryCount}
          </span>
        )}
      </Link>

      <Link
        href="/follow-ups"
        role="tab"
        aria-selected={isFollowUps}
        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-black transition ${
          isFollowUps
            ? "bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-sm"
            : "text-slate-700 hover:bg-slate-100"
        }`}
      >
        <span>📞 Follow-ups</span>
        {typeof followUpCount === "number" && (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
              isFollowUps
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {followUpCount}
          </span>
        )}
      </Link>
    </div>
  );
}
