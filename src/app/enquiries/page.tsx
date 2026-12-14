"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import FollowUpExportBar from "@/components/FollowUpExportBar";
import StaffPerformanceChart from "@/components/StaffPerformanceChart";
import EnquiryFollowUpSwitch from "@/components/EnquiryFollowUpSwitch";
import {
  EnquiryLeadType,
  EnquiryStaffRef,
  FOLLOW_UP_DATE_PRESETS,
  FollowUpActorRecord,
  FollowUpDateField,
  FollowUpDatePreset,
  RegisteredStaffMember,
  UserFollowUpBucket,
  buildUserFilterOptions,
  computeStaffPerformanceStats,
  countUniqueFollowUpLeads,
  detectLocalStaffViewer,
  doesActorMatchFilterKey,
  doesEnquiryMatchUserFilter,
  doesIstDateMatchRange,
  formatIstDateKeyShort,
  formatUserFilterOptionLabel,
  getEnquiryLeadTypeBadge,
  getFollowUpTargetDateValue,
  getIstDateKey,
  getSimpleFollowUpStatusMeta,
  groupFollowUpsByUser,
  resolveEnquiryLeadType,
  resolveFollowUpDateRange,
  resolveSimpleFollowUpStatus,
} from "@/lib/followUpUsers";
import {
  buildBusinessFilterOptions,
  doesRecordMatchBusinessFilter,
} from "@/lib/businessCategoryUtils";

type Customer = {
  id?: string;
  customerId?: string | null;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
};

type EnquirySubAgentRef = {
  id: string;
  name?: string | null;
  code?: string | null;
  phone?: string | null;
};

type Enquiry = {
  id: string;
  enquiryId?: string | null;
  businessType?: string | null;
  businessCategory?: string | null;
  requirement?: string | null;
  remarks?: string | null;
  status?: string | null;
  enquiryDate?: string | null;
  nextFollowUpDate?: string | null;
  customer?: Customer | null;
  originStaffId?: string | null;
  originSupervisorId?: string | null;
  assignedStaffId?: string | null;
  assignedSupervisorId?: string | null;
  originSubAgentId?: string | null;
  assignedSubAgentId?: string | null;
  originStaff?: EnquiryStaffRef | null;
  originSupervisor?: EnquiryStaffRef | null;
  assignedStaff?: EnquiryStaffRef | null;
  assignedSupervisor?: EnquiryStaffRef | null;
  originSubAgent?: EnquirySubAgentRef | null;
  assignedSubAgent?: EnquirySubAgentRef | null;
};

type LeadType = EnquiryLeadType;
type SummaryFilter = "ALL" | "OPEN" | "FOLLOW_UP" | "CONVERTED" | "CLOSED";
type FollowUpStatusTab = "ALL" | "PENDING" | "COMPLETED" | "CLOSED";

type EnquiryApiResponse = {
  success?: boolean;
  message?: string;
  viewer?: {
    isStaff?: boolean;
    staffId?: string | null;
    staffName?: string | null;
  };
  enquiries?: Enquiry[];
  data?: Enquiry[];
};

type FollowUpListResponse = {
  success?: boolean;
  agent?: { id?: string; name?: string | null };
  followUps?: FollowUpActorRecord[];
};

function formatIstDateTime(value?: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function getLoggedInUserId(): string {
  if (typeof window === "undefined") return "";

  const direct = localStorage.getItem("userId");
  if (direct?.trim()) return direct.trim();

  for (const key of ["agentUser", "user"]) {
    const stored = localStorage.getItem(key);
    if (!stored) continue;

    try {
      const parsed = JSON.parse(stored);
      const id = String(parsed?.id || parsed?.userId || "").trim();
      if (id) {
        localStorage.setItem("userId", id);
        return id;
      }
    } catch {
      // Ignore invalid JSON in local storage
    }
  }

  return "";
}

function normalizeStatus(status?: string | null): string {
  return String(status || "NEW").trim().toUpperCase();
}

function getStatusLabel(status?: string | null): string {
  const value = normalizeStatus(status);
  switch (value) {
    case "NEW": return "New";
    case "OPEN": return "Open";
    case "FOLLOW_UP":
    case "FOLLOWUP": return "Follow-up";
    case "PENDING": return "Pending";
    case "CONVERTED": return "Converted";
    case "LOST": return "Lost";
    case "CLOSED": return "Closed";
    case "CANCELLED": return "Cancelled";
    default:
      return value
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (char) => char.toUpperCase());
  }
}

function getStatusStyle(status?: string | null): string {
  const value = normalizeStatus(status);
  if (value === "CONVERTED") return "bg-emerald-100 text-emerald-800";
  if (["FOLLOW_UP", "FOLLOWUP", "PENDING"].includes(value)) return "bg-orange-100 text-orange-800";
  if (["LOST", "CLOSED", "CANCELLED"].includes(value)) return "bg-red-100 text-red-800";
  return "bg-teal-100 text-teal-800";
}

function getLeadType(enquiry: Enquiry): LeadType {
  return resolveEnquiryLeadType(enquiry.remarks, enquiry.requirement);
}

function cleanPhoneNumber(value?: string | null): string {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("91") && digits.length === 12) return digits;
  return digits;
}

function matchesSummaryFilter(enquiry: Enquiry, filter: SummaryFilter): boolean {
  if (filter === "ALL") return true;
  const status = normalizeStatus(enquiry.status);
  if (filter === "OPEN") return status === "NEW" || status === "OPEN";
  if (filter === "FOLLOW_UP") return ["FOLLOW_UP", "FOLLOWUP", "PENDING"].includes(status);
  if (filter === "CLOSED") return ["LOST", "CLOSED", "CANCELLED"].includes(status);
  return status === "CONVERTED";
}

export default function EnquiriesPage() {
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpActorRecord[]>([]);
  const [registeredStaff, setRegisteredStaff] = useState<RegisteredStaffMember[]>([]);
  const [agentName, setAgentName] = useState("");
  const [viewer, setViewer] = useState(() => detectLocalStaffViewer());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [summaryFilter, setSummaryFilter] = useState<SummaryFilter>("ALL");
  const [selectedUserKey, setSelectedUserKey] = useState("ALL");
  const [selectedBusinessType, setSelectedBusinessType] = useState("ALL");
  const [customCategories, setCustomCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [followUpStatusTab, setFollowUpStatusTab] = useState<FollowUpStatusTab>("ALL");
  const [datePreset, setDatePreset] = useState<FollowUpDatePreset>("ALL");
  const [dateField, setDateField] = useState<FollowUpDateField>("FOLLOW_UP_DATE");
  const [customFromDate, setCustomFromDate] = useState("");
  const [customToDate, setCustomToDate] = useState("");
  const [showUserFollowUps, setShowUserFollowUps] = useState(true);
  const [expandedUserKeys, setExpandedUserKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    void loadEnquiries();
  }, []);

  async function loadEnquiries() {
    try {
      setLoading(true);
      setError("");

      const userId = getLoggedInUserId();
      if (!userId) {
        throw new Error("Logged-in user information was not found. Please login again.");
      }

      const [enquiriesResult, followUpsResult, staffResult, categoriesResult] = await Promise.allSettled([
        fetch(`/api/enquiries?userId=${encodeURIComponent(userId)}`, {
          cache: "no-store",
          credentials: "include",
        }),
        fetch(`/api/follow-ups?userId=${encodeURIComponent(userId)}`, {
          cache: "no-store",
          credentials: "include",
        }),
        fetch(`/api/staff?userId=${encodeURIComponent(userId)}`, {
          cache: "no-store",
          credentials: "include",
        }),
        fetch(`/api/marketing-categories?userId=${encodeURIComponent(userId)}`, {
          cache: "no-store",
          credentials: "include",
        }),
      ]);

      if (enquiriesResult.status !== "fulfilled") {
        throw new Error("Unable to load enquiries.");
      }

      const response = enquiriesResult.value;
      const data: EnquiryApiResponse = await response.json().catch(() => ({}));

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "Unable to load enquiries.");
      }

      const list = Array.isArray(data)
        ? data
        : Array.isArray(data.enquiries)
        ? data.enquiries
        : Array.isArray(data.data)
        ? data.data
        : [];

      setEnquiries(list);
      if (data.viewer) {
        setViewer({
          isStaff: Boolean(data.viewer.isStaff),
          staffId: String(data.viewer.staffId || ""),
          staffName: String(data.viewer.staffName || ""),
        });
      }

      if (followUpsResult.status === "fulfilled" && followUpsResult.value.ok) {
        const followUpData: FollowUpListResponse = await followUpsResult.value
          .json()
          .catch(() => ({}));
        setAgentName(String(followUpData.agent?.name || ""));
        setFollowUps(Array.isArray(followUpData.followUps) ? followUpData.followUps : []);
      } else {
        setFollowUps([]);
      }

      if (staffResult.status === "fulfilled" && staffResult.value.ok) {
        const staffData: { success?: boolean; staff?: RegisteredStaffMember[] } =
          await staffResult.value.json().catch(() => ({}));
        setRegisteredStaff(Array.isArray(staffData.staff) ? staffData.staff : []);
      } else {
        setRegisteredStaff([]);
      }

      if (categoriesResult.status === "fulfilled" && categoriesResult.value.ok) {
        const catData: { categories?: Array<{ id: string; name: string }> } =
          await categoriesResult.value.json().catch(() => ({}));
        setCustomCategories(Array.isArray(catData.categories) ? catData.categories : []);
      } else {
        setCustomCategories([]);
      }
    } catch (err) {
      console.error("LOAD ENQUIRIES ERROR:", err);
      setEnquiries([]);
      setFollowUps([]);
      setRegisteredStaff([]);
      setError(err instanceof Error ? err.message : "Unable to load enquiries.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteEnquiry(enquiryId: string) {
    if (deletingId) return;

    const activeUserId = getLoggedInUserId();
    if (!activeUserId) {
      setError("Logged-in user information was not found. Please login again.");
      return;
    }

    try {
      setDeletingId(enquiryId);
      setError("");
      setSuccessMessage("");

      const response = await fetch(
        `/api/enquiries?id=${encodeURIComponent(enquiryId)}&userId=${encodeURIComponent(activeUserId)}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const data: { success?: boolean; message?: string } = await response
        .json()
        .catch(() => ({}));

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "Unable to delete enquiry.");
      }

      setEnquiries((prev) => prev.filter((item) => item.id !== enquiryId));
      setFollowUps((prev) => prev.filter((item) => item.enquiryId !== enquiryId));
      setConfirmDeleteId("");
      setSuccessMessage(data.message || "Enquiry deleted successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete enquiry.");
    } finally {
      setDeletingId("");
    }
  }

  const activeDateRange = useMemo(
    () => resolveFollowUpDateRange(datePreset, customFromDate, customToDate),
    [datePreset, customFromDate, customToDate]
  );

  const isDateFilterActive =
    datePreset !== "ALL" && Boolean(activeDateRange.from || activeDateRange.to);

  const dateScopedFollowUps = useMemo(() => {
    if (!isDateFilterActive) return followUps;
    return followUps.filter((item) =>
      doesIstDateMatchRange(
        getFollowUpTargetDateValue(item, dateField),
        activeDateRange
      )
    );
  }, [followUps, isDateFilterActive, dateField, activeDateRange]);

  const allUserOptions = useMemo(() => {
    const allBuckets = groupFollowUpsByUser(dateScopedFollowUps, agentName);
    return buildUserFilterOptions(allBuckets, registeredStaff, agentName);
  }, [dateScopedFollowUps, registeredStaff, agentName]);

  const dateScopedEnquiries = useMemo(() => {
    if (!isDateFilterActive) return enquiries;

    const enquiryIdsWithFollowUpInRange = new Set<string>();
    for (const fu of dateScopedFollowUps) {
      if (fu.enquiryId) enquiryIdsWithFollowUpInRange.add(fu.enquiryId);
    }

    return enquiries.filter((enquiry) => {
      if (enquiryIdsWithFollowUpInRange.has(enquiry.id)) return true;
      const enquiryTargetDate =
        dateField === "NEXT_FOLLOW_UP_DATE"
          ? enquiry.nextFollowUpDate
          : enquiry.enquiryDate;
      return doesIstDateMatchRange(enquiryTargetDate, activeDateRange);
    });
  }, [enquiries, isDateFilterActive, dateScopedFollowUps, dateField, activeDateRange]);

  const staffPerformanceStats = useMemo(
    () =>
      computeStaffPerformanceStats(
        dateScopedEnquiries,
        dateScopedFollowUps,
        allUserOptions,
        agentName
      ),
    [dateScopedEnquiries, dateScopedFollowUps, allUserOptions, agentName]
  );

  const businessFilterOptions = useMemo(
    () => buildBusinessFilterOptions(enquiries, customCategories),
    [enquiries, customCategories]
  );

  // Optimized single-pass memoization for summary counts, enquiry list, and user-wise follow-ups
  const { counts, filteredEnquiries, latestFollowUpByEnquiry } = useMemo(() => {
    const query = search.trim().toLowerCase();
    const countsMap = { total: 0, open: 0, followUp: 0, converted: 0, closed: 0 };

    const followUpsByEnquiryMap = new Map<string, FollowUpActorRecord[]>();
    const latestMap = new Map<string, FollowUpActorRecord>();
    for (const item of followUps) {
      if (item.enquiryId && !latestMap.has(item.enquiryId)) {
        latestMap.set(item.enquiryId, item);
      }
    }

    for (const item of dateScopedFollowUps) {
      if (!item.enquiryId) continue;
      const list = followUpsByEnquiryMap.get(item.enquiryId);
      if (list) {
        list.push(item);
      } else {
        followUpsByEnquiryMap.set(item.enquiryId, [item]);
      }
    }

    const filtered = enquiries.filter((enquiry) => {
      const enquiryFollowUpsInScope = followUpsByEnquiryMap.get(enquiry.id) || [];
      if (
        !doesEnquiryMatchUserFilter(
          enquiry,
          enquiryFollowUpsInScope,
          selectedUserKey,
          allUserOptions,
          agentName
        )
      ) {
        return false;
      }

      if (isDateFilterActive) {
        const hasFollowUpInRange = enquiryFollowUpsInScope.length > 0;
        const enquiryTargetDate =
          dateField === "NEXT_FOLLOW_UP_DATE"
            ? enquiry.nextFollowUpDate
            : enquiry.enquiryDate;
        const hasEnquiryDateInRange = doesIstDateMatchRange(
          enquiryTargetDate,
          activeDateRange
        );
        if (!hasFollowUpInRange && !hasEnquiryDateInRange) {
          return false;
        }
      }

      if (
        !doesRecordMatchBusinessFilter(
          enquiry.businessType,
          enquiry.businessCategory,
          selectedBusinessType
        )
      ) {
        return false;
      }

      countsMap.total++;
      const status = normalizeStatus(enquiry.status);

      if (status === "NEW" || status === "OPEN") countsMap.open++;
      if (["FOLLOW_UP", "FOLLOWUP", "PENDING"].includes(status)) countsMap.followUp++;
      if (status === "CONVERTED") countsMap.converted++;
      if (["LOST", "CLOSED", "CANCELLED"].includes(status)) countsMap.closed++;

      if (!matchesSummaryFilter(enquiry, summaryFilter)) return false;
      if (!query) return true;

      const customer = enquiry.customer;
      const latestFu = latestMap.get(enquiry.id);
      return [
        enquiry.enquiryId,
        customer?.name,
        customer?.phone,
        enquiry.businessType,
        enquiry.businessCategory,
        enquiry.status,
        enquiry.originStaff?.name,
        enquiry.assignedStaff?.name,
        getLeadType(enquiry),
        latestFu?.comment,
        latestFu?.createdByName,
        latestFu?.createdByStaff?.name,
      ].some((val) => String(val || "").toLowerCase().includes(query));
    });

    return {
      counts: countsMap,
      filteredEnquiries: filtered,
      latestFollowUpByEnquiry: latestMap,
    };
  }, [
    enquiries,
    followUps,
    dateScopedFollowUps,
    isDateFilterActive,
    dateField,
    activeDateRange,
    search,
    summaryFilter,
    selectedUserKey,
    selectedBusinessType,
    allUserOptions,
    agentName,
  ]);

  const {
    visibleUserBuckets,
    filteredFollowUpCount,
    exportMatchedFollowUps,
  } = useMemo(() => {
    const query = search.trim().toLowerCase();

    const searchMatched = dateScopedFollowUps.filter((item) => {
      if (
        !doesRecordMatchBusinessFilter(
          item.enquiry?.businessType,
          item.enquiry?.businessCategory,
          selectedBusinessType
        )
      ) {
        return false;
      }

      const statusMeta = getSimpleFollowUpStatusMeta(resolveSimpleFollowUpStatus(item));
      if (followUpStatusTab !== "ALL" && statusMeta.bucket !== followUpStatusTab) {
        return false;
      }

      if (!query) return true;

      return [
        item.customer?.name,
        item.customer?.phone,
        item.customer?.customerId,
        item.enquiry?.businessType,
        item.enquiry?.businessCategory,
        item.comment,
        item.createdByName,
        item.createdByStaff?.name,
        item.createdByStaff?.staffCode,
        statusMeta.label,
      ].some((val) => String(val || "").toLowerCase().includes(query));
    });

    const buckets = groupFollowUpsByUser(searchMatched, agentName);
    const activeUserBuckets = buckets.filter((bucket) =>
      doesActorMatchFilterKey(bucket.actor, selectedUserKey, allUserOptions)
    );

    return {
      visibleUserBuckets: activeUserBuckets,
      filteredFollowUpCount: searchMatched.length,
      exportMatchedFollowUps: searchMatched,
    };
  }, [
    dateScopedFollowUps,
    agentName,
    search,
    followUpStatusTab,
    selectedUserKey,
    selectedBusinessType,
    allUserOptions,
  ]);

    const followUpLeadCount = useMemo(
    () => countUniqueFollowUpLeads(followUps),
    [followUps]
  );

  const exportMatchedLeadCount = useMemo(
    () => countUniqueFollowUpLeads(exportMatchedFollowUps),
    [exportMatchedFollowUps]
  );

  const hasAnyFilter =
    selectedUserKey !== "ALL" ||
    selectedBusinessType !== "ALL" ||
    followUpStatusTab !== "ALL" ||
    datePreset !== "ALL" ||
    dateField !== "FOLLOW_UP_DATE";

  function resetAllFilters() {
    setSelectedUserKey("ALL");
    setSelectedBusinessType("ALL");
    setFollowUpStatusTab("ALL");
    setDatePreset("ALL");
    setDateField("FOLLOW_UP_DATE");
    setCustomFromDate("");
    setCustomToDate("");
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 pb-24 text-slate-950">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={viewer.isStaff ? "/staff/dashboard" : "/dashboard"}
            className="inline-flex rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-black text-white hover:bg-slate-800"
          >
            ← Dashboard
          </Link>

          <EnquiryFollowUpSwitch
            activeTab="ENQUIRIES"
            enquiryCount={!loading ? enquiries.length : undefined}
            followUpCount={!loading ? followUpLeadCount : undefined}
          />
        </div>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-teal-700">Sales Management</p>
            <h1 className="mt-1 text-3xl font-black">Enquiries</h1>
            <p className="mt-1 text-sm font-semibold text-slate-500">
              Quick leads, follow-ups and conversions.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/follow-ups"
              className="rounded-xl border border-orange-300 bg-orange-50 px-4 py-2.5 text-sm font-black text-orange-800 hover:bg-orange-100"
            >
              📞 Follow-ups
            </Link>

            {!viewer.isStaff && (
              <Link
                href="/enquiries/import"
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-black text-emerald-800 hover:bg-emerald-100"
              >
                📊 Import Excel
              </Link>
            )}

            <Link
              href="/enquiries/add?leadType=RENEWAL_FOLLOW_UP"
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-black text-amber-900 hover:bg-amber-100 transition"
            >
              🔄 + Renewal Follow-up
            </Link>

            <Link
              href="/enquiries/add"
              className="rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 px-5 py-2.5 text-sm font-black text-white shadow-sm hover:from-teal-700 hover:to-cyan-700 transition"
            >
              + New Enquiry
            </Link>
          </div>
        </div>

        {!loading && (
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <SummaryCard
              label="Total"
              value={counts.total}
              icon="📥"
              active={summaryFilter === "ALL"}
              onClick={() => setSummaryFilter("ALL")}
            />
            <SummaryCard
              label="Open / New"
              value={counts.open}
              icon="🆕"
              active={summaryFilter === "OPEN"}
              onClick={() => setSummaryFilter("OPEN")}
            />
            <SummaryCard
              label="Follow-ups"
              value={counts.followUp}
              icon="⏰"
              active={summaryFilter === "FOLLOW_UP"}
              onClick={() => {
                setSummaryFilter("FOLLOW_UP");
                setShowUserFollowUps(true);
              }}
            />
            <SummaryCard
              label="Converted"
              value={counts.converted}
              icon="✅"
              active={summaryFilter === "CONVERTED"}
              onClick={() => setSummaryFilter("CONVERTED")}
            />
            <SummaryCard
              label="Closed / Lost"
              value={counts.closed}
              icon="❌"
              active={summaryFilter === "CLOSED"}
              onClick={() => setSummaryFilter("CLOSED")}
            />
          </div>
        )}

        <div className="mb-4 flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center">
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (summaryFilter !== "ALL") setSummaryFilter("ALL");
            }}
            placeholder="Search customer, phone, business type, remark, or user..."
            className="flex-1 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 font-semibold outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
          />

          <select
            aria-label="Filter by Business Type"
            value={selectedBusinessType}
            onChange={(e) => setSelectedBusinessType(e.target.value)}
            className="rounded-xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100 sm:min-w-[230px]"
          >
            <option value="ALL">
              All Business Types ({enquiries.length})
            </option>
            {businessFilterOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} ({opt.count})
              </option>
            ))}
          </select>
        </div>

        {!loading && !error && (
          <section className="mb-5 rounded-2xl border border-orange-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-black text-slate-900">
                    👥 User-wise Follow-up List
                  </h2>
                  <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-black text-orange-800">
                    {exportMatchedLeadCount} {exportMatchedLeadCount === 1 ? "lead" : "leads"} · {filteredFollowUpCount} {filteredFollowUpCount === 1 ? "log" : "logs"} · {visibleUserBuckets.length} {visibleUserBuckets.length === 1 ? "user" : "users"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-semibold text-slate-500">
                  Follow-ups grouped by the agent or staff user who logged them.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowUserFollowUps((prev) => !prev)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-black text-slate-700 hover:bg-slate-100"
                >
                  {showUserFollowUps ? "Hide List" : "Show List"}
                </button>
                <Link
                  href="/follow-ups"
                  className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-black text-orange-800 hover:bg-orange-100"
                >
                  Open Full Follow-ups →
                </Link>
              </div>
            </div>

            {showUserFollowUps && (
              <div className="mt-3 space-y-3">
                <div className="grid items-end gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
                  {viewer.isStaff ? (
                    <div>
                      <span className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-500">
                        Data Scope
                      </span>
                      <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm font-black text-blue-800">
                        🔒 My Leads Only{viewer.staffName ? ` (${viewer.staffName})` : ""}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="enquiry-user-followup-filter"
                        className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-500"
                      >
                        Filter by User / Staff
                      </label>
                      <select
                        id="enquiry-user-followup-filter"
                        value={selectedUserKey}
                        onChange={(e) => setSelectedUserKey(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                      >
                        <option value="ALL">
                          All Users / Staff ({dateScopedFollowUps.length})
                        </option>
                        {allUserOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {formatUserFilterOptionLabel(opt)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="enquiry-followup-status-filter"
                      className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-500"
                    >
                      Filter by Status
                    </label>
                    <select
                      id="enquiry-followup-status-filter"
                      value={followUpStatusTab}
                      onChange={(e) =>
                        setFollowUpStatusTab(e.target.value as FollowUpStatusTab)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                    >
                      <option value="ALL">All Status</option>
                      <option value="PENDING">Pending</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="CLOSED">Closed / Lost</option>
                    </select>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label
                        htmlFor="enquiry-followup-date-filter"
                        className="block whitespace-nowrap text-[11px] font-black uppercase tracking-wider text-slate-500"
                      >
                        Date Filter
                      </label>
                      {hasAnyFilter && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="whitespace-nowrap text-[11px] font-black text-orange-700 hover:underline"
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>
                    <select
                      id="enquiry-followup-date-filter"
                      value={datePreset}
                      onChange={(e) => {
                        const nextPreset = e.target.value as FollowUpDatePreset;
                        setDatePreset(nextPreset);
                        if (nextPreset === "CUSTOM" && !customFromDate && !customToDate) {
                          const todayKey = getIstDateKey(new Date());
                          setCustomFromDate(todayKey);
                          setCustomToDate(todayKey);
                        }
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                    >
                      {FOLLOW_UP_DATE_PRESETS.map((preset) => (
                        <option key={preset.value} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {datePreset !== "ALL" && (
                  <div className="grid gap-3 rounded-xl border border-orange-100 bg-orange-50/50 p-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="enquiry-followup-date-field"
                        className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-600"
                      >
                        Check Date By
                      </label>
                      <select
                        id="enquiry-followup-date-field"
                        value={dateField}
                        onChange={(e) =>
                          setDateField(e.target.value as FollowUpDateField)
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-orange-500"
                      >
                        <option value="FOLLOW_UP_DATE">
                          Follow-up Date (Activity)
                        </option>
                        <option value="NEXT_FOLLOW_UP_DATE">
                          Next Follow-up Date (Due)
                        </option>
                      </select>
                    </div>

                    {datePreset === "CUSTOM" ? (
                      <>
                        <div>
                          <label
                            htmlFor="enquiry-followup-from-date"
                            className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-600"
                          >
                            From Date
                          </label>
                          <input
                            id="enquiry-followup-from-date"
                            type="date"
                            value={customFromDate}
                            style={{ colorScheme: "light" }}
                            onChange={(e) => setCustomFromDate(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-orange-500"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="enquiry-followup-to-date"
                            className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-600"
                          >
                            To Date
                          </label>
                          <input
                            id="enquiry-followup-to-date"
                            type="date"
                            value={customToDate}
                            style={{ colorScheme: "light" }}
                            onChange={(e) => setCustomToDate(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-orange-500"
                          />
                        </div>
                      </>
                    ) : (
                      <div className="flex items-end sm:col-span-2">
                        <p className="rounded-xl border border-orange-200 bg-white px-3 py-2 text-xs font-bold text-slate-700">
                          Showing{" "}
                          <span className="font-black text-orange-700">
                            {dateField === "NEXT_FOLLOW_UP_DATE"
                              ? "Next Due"
                              : "Logged Follow-ups"}
                          </span>{" "}
                          for{" "}
                          <span className="font-black text-slate-900">
                            {activeDateRange.from === activeDateRange.to
                              ? formatIstDateKeyShort(activeDateRange.from)
                              : `${formatIstDateKeyShort(
                                  activeDateRange.from
                                )} – ${formatIstDateKeyShort(activeDateRange.to)}`}
                          </span>
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {!viewer.isStaff && (
                  <>
                    <FollowUpExportBar
                      items={exportMatchedFollowUps}
                      userOptions={allUserOptions}
                      selectedUserKey={selectedUserKey}
                      agentName={agentName}
                      dateSummary={
                        isDateFilterActive
                          ? activeDateRange.from === activeDateRange.to
                            ? formatIstDateKeyShort(activeDateRange.from)
                            : `${formatIstDateKeyShort(
                                activeDateRange.from
                              )} - ${formatIstDateKeyShort(activeDateRange.to)}`
                          : "All Dates"
                      }
                      statusLabel={
                        followUpStatusTab === "ALL"
                          ? "All Status"
                          : followUpStatusTab === "PENDING"
                            ? "Pending"
                            : followUpStatusTab === "COMPLETED"
                              ? "Completed"
                              : "Closed / Lost"
                      }
                      baseFileName="agentsindia-followups"
                    />

                    <StaffPerformanceChart
                      stats={staffPerformanceStats}
                      selectedUserKey={selectedUserKey}
                      dateLabel={
                        isDateFilterActive
                          ? activeDateRange.from === activeDateRange.to
                            ? formatIstDateKeyShort(activeDateRange.from)
                            : `${formatIstDateKeyShort(
                                activeDateRange.from
                              )} – ${formatIstDateKeyShort(activeDateRange.to)}`
                          : "All Dates"
                      }
                      onSelectUser={setSelectedUserKey}
                    />
                  </>
                )}

                {visibleUserBuckets.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs font-bold text-slate-500">
                    {selectedUserKey !== "ALL"
                      ? `No follow-ups recorded${isDateFilterActive ? " in this date range" : " yet"} for ${
                          allUserOptions.find((opt) => opt.key === selectedUserKey)?.name ||
                          "selected staff"
                        }.`
                      : isDateFilterActive
                      ? "No follow-ups found in the selected date range."
                      : "No follow-ups match the selected user or filter."}{" "}
                    Click{" "}
                    <span className="font-black text-orange-700">📅 + Add Follow-up</span> on any enquiry below to record one.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleUserBuckets.map((bucket) => (
                      <UserFollowUpSection
                        key={bucket.actor.key}
                        bucket={bucket}
                        expanded={
                          selectedUserKey !== "ALL" ||
                          Boolean(expandedUserKeys[bucket.actor.key])
                        }
                        onToggleExpand={() =>
                          setExpandedUserKeys((prev) => ({
                            ...prev,
                            [bucket.actor.key]: !prev[bucket.actor.key],
                          }))
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {successMessage && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-800">
            ✅ {successMessage}
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">
            ⚠️ {error}
          </div>
        )}

        {loading && (
          <div className="rounded-2xl border bg-white p-10 text-center font-bold text-slate-500">
            Loading enquiries...
          </div>
        )}

        {!loading && !error && filteredEnquiries.length === 0 && (
          <div className="rounded-2xl border bg-white p-10 text-center shadow-sm">
            <div className="text-5xl">📥</div>
            <h2 className="mt-3 text-lg font-black">No Enquiries Found</h2>
            <p className="mt-1 text-sm font-semibold text-slate-500">
              {selectedUserKey !== "ALL"
                ? `No leads entered or followed up by ${
                    allUserOptions.find((opt) => opt.key === selectedUserKey)?.name ||
                    "this staff member"
                  } yet.`
                : summaryFilter !== "ALL"
                ? "No entries match this active status card filter."
                : "Get started by adding a new enquiry lead."}
            </p>
            {selectedUserKey !== "ALL" || summaryFilter !== "ALL" || isDateFilterActive ? (
              <button
                type="button"
                onClick={() => {
                  resetAllFilters();
                  setSummaryFilter("ALL");
                }}
                className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-xs font-black text-slate-700 hover:bg-slate-200"
              >
                Show All Leads
              </button>
            ) : (
              <Link
                href="/enquiries/add"
                className="mt-5 inline-flex rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 px-5 py-2.5 text-sm font-black text-white hover:from-teal-700 hover:to-cyan-700 transition"
              >
                + New Enquiry
              </Link>
            )}
          </div>
        )}

        {!loading && filteredEnquiries.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-600">
                Enquiries ({filteredEnquiries.length})
              </h2>
              {summaryFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setSummaryFilter("ALL")}
                  className="text-xs font-black text-teal-700 hover:underline"
                >
                  Show All Enquiries
                </button>
              )}
            </div>
            {filteredEnquiries.map((enquiry) => (
              <EnquiryCard
                key={enquiry.id}
                enquiry={enquiry}
                latestFollowUp={latestFollowUpByEnquiry.get(enquiry.id)}
                confirmingDelete={confirmDeleteId === enquiry.id}
                deleting={deletingId === enquiry.id}
                onRequestDelete={() => setConfirmDeleteId(enquiry.id)}
                onCancelDelete={() => setConfirmDeleteId("")}
                onConfirmDelete={() => void handleDeleteEnquiry(enquiry.id)}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function UserFollowUpSection({
  bucket,
  expanded,
  onToggleExpand,
}: {
  bucket: UserFollowUpBucket<FollowUpActorRecord>;
  expanded: boolean;
  onToggleExpand: () => void;
}) {
  const defaultLimit = 5;
  const hasMore = bucket.items.length > defaultLimit;
  const visibleItems = expanded ? bucket.items : bucket.items.slice(0, defaultLimit);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-orange-100 text-xs font-black text-orange-800">
            {bucket.actor.name.charAt(0).toUpperCase()}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-black text-slate-900">
                {bucket.actor.name}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-700">
                {bucket.actor.roleLabel}
              </span>
              {bucket.actor.staffCode && (
                <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">
                  {bucket.actor.staffCode}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
            Total: {bucket.items.length}
          </span>
          {bucket.pendingCount > 0 && (
            <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-orange-800">
              Pending: {bucket.pendingCount}
            </span>
          )}
          {bucket.completedCount > 0 && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
              Done: {bucket.completedCount}
            </span>
          )}
        </div>
      </div>

      <div className="divide-y divide-slate-200/80">
        {visibleItems.map((item) => {
          const customerName = item.customer?.name || "Customer";
          const phone = item.customer?.phone || "";
          const whatsapp = cleanPhoneNumber(phone);
          const customerId = item.customer?.id || item.customerId || "";
          const enquiryId = item.enquiryId || item.enquiry?.id || "";
          const status = resolveSimpleFollowUpStatus(item);
          const statusMeta = getSimpleFollowUpStatusMeta(status);

          const addFollowUpHref = enquiryId
            ? `/follow-ups/add?enquiryId=${encodeURIComponent(enquiryId)}` +
              `&customerId=${encodeURIComponent(customerId)}` +
              `&name=${encodeURIComponent(customerName)}` +
              `&phone=${encodeURIComponent(phone)}` +
              `&businessType=${encodeURIComponent(item.enquiry?.businessType || "")}`
            : "";

          return (
            <div key={item.id} className="bg-white/80 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-slate-900">
                      {customerName}
                    </span>
                    {phone && (
                      <span className="text-xs font-bold text-slate-600">
                        📱 {phone}
                      </span>
                    )}
                    {(item.enquiry?.businessCategory || item.enquiry?.businessType) && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-700">
                        {item.enquiry?.businessCategory || item.enquiry?.businessType}
                      </span>
                    )}
                  </div>

                  <p className="mt-1.5 text-xs font-semibold text-slate-800">
                    “{item.comment}”
                  </p>

                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-slate-500">
                    <span>Follow-up: {formatIstDateTime(item.followUpDate)}</span>
                    {item.nextFollowUpDate && (
                      <span className="text-orange-700">
                        Next: {formatIstDateTime(item.nextFollowUpDate)}
                      </span>
                    )}
                  </div>
                </div>

                <span
                  className={`rounded-lg border px-2 py-1 text-[11px] font-black ${statusMeta.badgeClass}`}
                >
                  {statusMeta.label}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {phone && (
                  <a
                    href={`tel:${phone}`}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-emerald-800 hover:bg-emerald-100"
                  >
                    📞 Call
                  </a>
                )}
                {whatsapp && (
                  <a
                    href={`https://wa.me/${whatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white hover:bg-emerald-700"
                  >
                    WhatsApp
                  </a>
                )}
                {enquiryId && (
                  <Link
                    href={`/enquiries/${enquiryId}`}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-black text-slate-800 hover:bg-slate-100"
                  >
                    👁 View Enquiry
                  </Link>
                )}
                {addFollowUpHref &&
                  !["CONVERTED", "LOST", "CANCELLED"].includes(status) && (
                    <Link
                      href={addFollowUpHref}
                      className="rounded-lg bg-orange-600 px-2.5 py-1 text-[11px] font-black text-white hover:bg-orange-700"
                    >
                      📅 + Add Follow-up
                    </Link>
                  )}
              </div>
            </div>
          );
        })}
      </div>

      {hasMore && (
        <div className="border-t border-slate-200 bg-white px-3.5 py-2 text-center">
          <button
            type="button"
            onClick={onToggleExpand}
            className="text-xs font-black text-orange-700 hover:underline"
          >
            {expanded
              ? "Show fewer follow-ups"
              : `Show all ${bucket.items.length} follow-ups for ${bucket.actor.name}`}
          </button>
        </div>
      )}
    </div>
  );
}

function EnquiryCard({
  enquiry,
  latestFollowUp,
  confirmingDelete,
  deleting,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  enquiry: Enquiry;
  latestFollowUp?: FollowUpActorRecord;
  confirmingDelete: boolean;
  deleting: boolean;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const customer = enquiry.customer;
  const customerId = customer?.id || "";
  const name = customer?.name || "Lead";
  const phone = customer?.phone || "";
  const whatsapp = cleanPhoneNumber(phone);
  const leadType = getLeadType(enquiry);

  const addFollowUpHref =
    `/follow-ups/add?enquiryId=${encodeURIComponent(enquiry.id)}` +
    `&customerId=${encodeURIComponent(customerId)}` +
    `&name=${encodeURIComponent(name)}` +
    `&phone=${encodeURIComponent(phone)}` +
    `&businessType=${encodeURIComponent(enquiry.businessType || "")}`;

  const convertSubAgentHref =
    `/sub-agents/add?name=${encodeURIComponent(name)}` +
    `&phone=${encodeURIComponent(phone)}` +
    `&businessType=${encodeURIComponent(enquiry.businessType || "")}` +
    `&enquiryId=${encodeURIComponent(enquiry.id)}`;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {(() => {
              const badge = getEnquiryLeadTypeBadge(leadType);
              return (
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-black ${badge.badgeClass}`}
                >
                  {badge.label}
                </span>
              );
            })()}

            {(enquiry.businessCategory || enquiry.businessType) && (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-black text-slate-700">
                {enquiry.businessCategory || enquiry.businessType}
              </span>
            )}

            {(enquiry.assignedStaff?.name ||
              enquiry.originStaff?.name ||
              enquiry.assignedSupervisor?.name ||
              enquiry.originSupervisor?.name) && (
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-black text-amber-800">
                👤 Staff:{" "}
                {enquiry.assignedStaff?.name ||
                  enquiry.originStaff?.name ||
                  enquiry.assignedSupervisor?.name ||
                  enquiry.originSupervisor?.name}
              </span>
            )}

            {(enquiry.assignedSubAgent?.name ||
              enquiry.originSubAgent?.name) && (
              <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-black text-violet-800">
                🤝 Sub Agent:{" "}
                {enquiry.assignedSubAgent?.name ||
                  enquiry.originSubAgent?.name}
              </span>
            )}
          </div>

          <h2 className="mt-2 text-xl font-black">{name}</h2>

          {phone && <p className="mt-1 text-sm font-bold text-slate-600">📱 {phone}</p>}

          {latestFollowUp && (
            <p className="mt-1 text-xs font-bold text-slate-500">
              Latest follow-up by{" "}
              <span className="text-slate-800">
                {latestFollowUp.createdByStaff?.name ||
                  latestFollowUp.createdByName ||
                  "User"}
              </span>
              {latestFollowUp.nextFollowUpDate && (
                <span className="text-orange-700">
                  {" "}
                  · Next: {formatIstDateTime(latestFollowUp.nextFollowUpDate)}
                </span>
              )}
            </p>
          )}
        </div>

        <span className={`rounded-lg px-2.5 py-1.5 text-xs font-black ${getStatusStyle(enquiry.status)}`}>
          {getStatusLabel(enquiry.status)}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        {phone && (
          <a
            href={`tel:${phone}`}
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-800 hover:bg-emerald-100"
          >
            📞 Call
          </a>
        )}

        {whatsapp && (
          <a
            href={`https://wa.me/${whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-black text-white hover:bg-emerald-700"
          >
            WhatsApp
          </a>
        )}

        <Link
          href={`/enquiries/${enquiry.id}`}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-black text-slate-800 hover:bg-slate-100"
        >
          👁 View Enquiry
        </Link>

        {customerId &&
          !["CONVERTED", "LOST", "CLOSED", "CANCELLED"].includes(normalizeStatus(enquiry.status)) && (
            <Link
              href={addFollowUpHref}
              className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-black text-white hover:bg-orange-700"
            >
              📅 + Add Follow-up
            </Link>
          )}

        {leadType === "SUB_AGENT" && normalizeStatus(enquiry.status) !== "CONVERTED" && (
          <Link
            href={convertSubAgentHref}
            className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-black text-white hover:bg-violet-800"
          >
            🤝 Convert to Sub Agent
          </Link>
        )}

        {!confirmingDelete ? (
          <button
            type="button"
            onClick={onRequestDelete}
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-black text-rose-700 hover:bg-rose-100"
          >
            🗑️ Delete
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5">
            <span className="text-[11px] font-black text-rose-900">
              Delete this enquiry?
            </span>
            <button
              type="button"
              disabled={deleting}
              onClick={onConfirmDelete}
              className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-black text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? "Deleting..." : "Confirm Delete"}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={onCancelDelete}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  active,
  onClick,
}: {
  label: string;
  value: number;
  icon: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border p-4 text-left shadow-sm transition ${
        active ? "border-teal-500 bg-teal-50 ring-2 ring-teal-100" : "border-slate-200 bg-white hover:border-teal-300"
      }`}
    >
      <div className="text-xl">{icon}</div>
      <p className="mt-1 text-xs font-bold text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-black text-teal-700">{value}</p>
    </button>
  );
}