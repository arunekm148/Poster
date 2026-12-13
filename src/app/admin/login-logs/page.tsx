"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type AdminUser = {
  id?: string;
  name?: string;
  phone?: string;
  email?: string | null;
  role?: string;
};

type LoginLogSummary = {
  dailyStaffLoginCount: number;
  dailyUniqueStaffCount: number;
  dailyCentreAdminLoginCount: number;
  dailyUniqueCentreAdminCount: number;
  dailyMasterAdminLoginCount: number;
  dailyFullLoginCount: number;

  fullStaffLoginCount: number;
  fullUniqueStaffCount: number;
  fullCentreAdminLoginCount: number;
  fullUniqueCentreAdminCount: number;
  fullMasterAdminLoginCount: number;
  fullTotalLoginCount: number;

  dailyTotalDataEntries: number;
  fullTotalDataEntries: number;
  dailyTotalPolicies: number;
  fullTotalPolicies: number;

  totalRegisteredCentreAdmins: number;
  activeRegisteredCentreAdmins: number;
  totalRegisteredStaff: number;
  activeRegisteredStaff: number;
};

type DailyBreakdownRow = {
  date: string;
  staffCount: number;
  uniqueStaff: number;
  centreAdminCount: number;
  uniqueCentres: number;
  masterAdminCount: number;
  fullCount: number;
};

type CentreSummaryRow = {
  centreKey: string;
  userId: string | null;
  centreName: string;
  phone: string;
  location: string;
  isActive: boolean;
  registeredStaffCount: number;
  centreAdminLogins: number;
  staffLogins: number;
  fullCount: number;
  customersCount: number;
  policiesCount: number;
  enquiriesCount: number;
  followUpsCount: number;
  subAgentsCount: number;
  activitiesCount: number;
  totalDataEntries: number;
  allTimeCustomers: number;
  allTimePolicies: number;
  allTimeEnquiries: number;
  allTimeFollowUps: number;
  allTimeSubAgents: number;
  allTimeActivities: number;
  allTimeTotalDataEntries: number;
  lastLoginAt: string | null;
};

type LoginLogRow = {
  id: string;
  userId: string | null;
  staffId: string | null;
  accountType: string;
  loginCategory: string;
  role: string;
  userName: string;
  userPhone: string;
  centreName: string | null;
  officeName: string | null;
  staffCode: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  loginAt: string;
  centreTotalPolicies?: number;
  centrePeriodPolicies?: number;
  centreTotalDataEntries?: number;
};

type CategoryFilter = "ALL" | "CENTRE_ADMIN" | "STAFF" | "MASTER_ADMIN";
type ViewTab = "LOGS" | "DAILY" | "CENTRES";

function isAdminRole(role?: string) {
  const normalized = String(role || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  return [
    "ADMIN",
    "MASTER_ADMIN",
    "MASTERADMIN",
    "SUPER_ADMIN",
    "SUPERADMIN",
  ].includes(normalized);
}

function getTodayIstKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatIstDateTime(value?: string | null) {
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

function formatDateLabel(dateKey: string) {
  if (!dateKey || dateKey === "ALL") return "All Dates (Full History)";
  const date = new Date(`${dateKey}T00:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function parseDeviceLabel(userAgent?: string | null) {
  const ua = String(userAgent || "");
  if (!ua) return "Unknown Device";
  const isMobile = /Android|iPhone|iPad|Mobile/i.test(ua);
  const os = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPad/i.test(ua)
    ? "iOS"
    : /Windows/i.test(ua)
    ? "Windows"
    : /Mac OS/i.test(ua)
    ? "Mac"
    : /Linux/i.test(ua)
    ? "Linux"
    : "Device";

  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /Chrome\//i.test(ua)
    ? "Chrome"
    : /Firefox\//i.test(ua)
    ? "Firefox"
    : /Safari\//i.test(ua)
    ? "Safari"
    : "Browser";

  return `${isMobile ? "📱" : "💻"} ${os} · ${browser}`;
}

function getCategoryBadge(loginCategory: string, role: string) {
  if (loginCategory === "CENTRE_ADMIN") {
    return {
      label: "🏢 Centre Admin",
      cls: "bg-teal-100 text-teal-800 border-teal-200",
    };
  }
  if (loginCategory === "STAFF") {
    const isSup = String(role || "").toUpperCase() === "SUPERVISOR";
    return {
      label: isSup ? "⭐ Supervisor (Staff)" : "👤 Staff",
      cls: isSup
        ? "bg-violet-100 text-violet-800 border-violet-200"
        : "bg-sky-100 text-sky-800 border-sky-200",
    };
  }
  return {
    label: "🛡️ Master Admin",
    cls: "bg-amber-100 text-amber-800 border-amber-200",
  };
}

const EMPTY_SUMMARY: LoginLogSummary = {
  dailyStaffLoginCount: 0,
  dailyUniqueStaffCount: 0,
  dailyCentreAdminLoginCount: 0,
  dailyUniqueCentreAdminCount: 0,
  dailyMasterAdminLoginCount: 0,
  dailyFullLoginCount: 0,
  fullStaffLoginCount: 0,
  fullUniqueStaffCount: 0,
  fullCentreAdminLoginCount: 0,
  fullUniqueCentreAdminCount: 0,
  fullMasterAdminLoginCount: 0,
  fullTotalLoginCount: 0,
  dailyTotalDataEntries: 0,
  fullTotalDataEntries: 0,
  dailyTotalPolicies: 0,
  fullTotalPolicies: 0,
  totalRegisteredCentreAdmins: 0,
  activeRegisteredCentreAdmins: 0,
  totalRegisteredStaff: 0,
  activeRegisteredStaff: 0,
};

export default function AdminLoginLogsPage() {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [accessError, setAccessError] = useState("");

  const [todayKey, setTodayKey] = useState(getTodayIstKey);
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIstKey);
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeTab, setActiveTab] = useState<ViewTab>("LOGS");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const tabParam = new URLSearchParams(window.location.search).get("tab")?.toUpperCase();
    if (tabParam === "CENTRES" || tabParam === "DAILY" || tabParam === "LOGS") {
      setActiveTab(tabParam);
    }
  }, []);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<LoginLogSummary>(EMPTY_SUMMARY);
  const [dailyBreakdown, setDailyBreakdown] = useState<DailyBreakdownRow[]>([]);
  const [centreSummary, setCentreSummary] = useState<CentreSummaryRow[]>([]);
  const [logs, setLogs] = useState<LoginLogRow[]>([]);

  useEffect(() => {
    try {
      const savedUser = localStorage.getItem("agentUser");
      if (!savedUser) {
        setAccessError("Please login before opening User Daily Login Logs.");
        setAuthLoading(false);
        return;
      }

      const parsed: AdminUser = JSON.parse(savedUser);
      if (!parsed?.id || !isAdminRole(parsed.role)) {
        setAccessError("Master Admin access only.");
        setAuthLoading(false);
        return;
      }

      setAdmin(parsed);
      setAuthLoading(false);
    } catch {
      setAccessError("Unable to read Admin session.");
      setAuthLoading(false);
    }
  }, []);

  const loadLoginLogs = useCallback(async () => {
    if (!admin?.id) return;

    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        adminId: admin.id,
        date: selectedDate,
        category,
        limit: "500",
      });

      if (debouncedSearch.trim()) {
        params.set("search", debouncedSearch.trim());
      }

      const response = await fetch(`/api/admin/login-logs?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load daily login logs.");
      }

      if (data.todayDateKey) {
        setTodayKey(data.todayDateKey);
      }

      setSummary(data.summary || EMPTY_SUMMARY);
      setDailyBreakdown(Array.isArray(data.dailyBreakdown) ? data.dailyBreakdown : []);
      setCentreSummary(Array.isArray(data.centreSummary) ? data.centreSummary : []);
      setLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch (err) {
      console.error("LOAD LOGIN LOGS ERROR:", err);
      setError(err instanceof Error ? err.message : "Unable to load daily login logs.");
    } finally {
      setLoading(false);
    }
  }, [admin?.id, selectedDate, category, debouncedSearch]);

  const centreTotals = useMemo(() => {
    return centreSummary.reduce(
      (acc, r) => {
        acc.centreAdminLogins += r.centreAdminLogins;
        acc.staffLogins += r.staffLogins;
        acc.fullCount += r.fullCount;
        acc.customersCount += r.customersCount;
        acc.policiesCount += r.policiesCount;
        acc.allTimePolicies += r.allTimePolicies;
        acc.enquiriesCount += r.enquiriesCount;
        acc.followUpsCount += r.followUpsCount;
        acc.subAgentsCount += r.subAgentsCount;
        acc.activitiesCount += r.activitiesCount;
        acc.totalDataEntries += r.totalDataEntries;
        acc.allTimeTotalDataEntries += r.allTimeTotalDataEntries;
        return acc;
      },
      {
        centreAdminLogins: 0,
        staffLogins: 0,
        fullCount: 0,
        customersCount: 0,
        policiesCount: 0,
        allTimePolicies: 0,
        enquiriesCount: 0,
        followUpsCount: 0,
        subAgentsCount: 0,
        activitiesCount: 0,
        totalDataEntries: 0,
        allTimeTotalDataEntries: 0,
      }
    );
  }, [centreSummary]);

  useEffect(() => {
    if (admin?.id) {
      void loadLoginLogs();
    }
  }, [admin?.id, loadLoginLogs]);

  function handleExportCsv() {
    const escapeCsv = (val: unknown) => {
      const text = String(val ?? "");
      return `"${text.replace(/"/g, '""')}"`;
    };

    if (activeTab === "CENTRES") {
      if (centreSummary.length === 0) return;

      const headers = [
        "Centre Name",
        "Phone",
        "Location",
        "Registered Staff",
        "Centre Admin Logins",
        "Staff Logins",
        "Full Login Count",
        "Customers (Period)",
        "Policies (Period)",
        "Total Policies (All-Time)",
        "Enquiries (Period)",
        "Follow-ups (Period)",
        "Sub-Agents (Period)",
        "Activities (Period)",
        "Total Data Entries (Period)",
        "All-Time Total Data Entries",
        "Last Login (IST)",
      ];

      const rows = centreSummary.map((c) => [
        c.centreName,
        c.phone,
        c.location,
        c.registeredStaffCount,
        c.centreAdminLogins,
        c.staffLogins,
        c.fullCount,
        c.customersCount,
        c.policiesCount,
        c.allTimePolicies,
        c.enquiriesCount,
        c.followUpsCount,
        c.subAgentsCount,
        c.activitiesCount,
        c.totalDataEntries,
        c.allTimeTotalDataEntries,
        formatIstDateTime(c.lastLoginAt),
      ]);

      const csv = [headers, ...rows]
        .map((line) => line.map(escapeCsv).join(","))
        .join("\n");

      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `agentsindia-centre-data-counts-${selectedDate.toLowerCase()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (logs.length === 0) return;

    const headers = [
      "Login Time (IST)",
      "Category",
      "Role",
      "Name",
      "Phone",
      "Staff Code",
      "Centre Name",
      "Office",
      "IP Address",
      "Device",
    ];

    const rows = logs.map((row) => [
      formatIstDateTime(row.loginAt),
      row.loginCategory,
      row.role,
      row.userName,
      row.userPhone,
      row.staffCode || "",
      row.centreName || "",
      row.officeName || "",
      row.ipAddress || "",
      parseDeviceLabel(row.userAgent).replace(/^[^\w]+/, ""),
    ]);

    const csv = [headers, ...rows]
      .map((line) => line.map(escapeCsv).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `agentsindia-login-logs-${selectedDate.toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="rounded-3xl bg-white p-10 text-center shadow-sm">
          <div className="text-5xl">📊</div>
          <p className="mt-4 font-black text-slate-700">Loading Daily Login Logs...</p>
        </div>
      </main>
    );
  }

  if (!admin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-5">
        <div className="w-full max-w-lg rounded-3xl bg-white p-8 text-center shadow-sm">
          <div className="text-5xl">🔒</div>
          <h1 className="mt-4 text-2xl font-black text-slate-950">
            Master Admin Access Required
          </h1>
          <p className="mt-3 font-semibold text-slate-600">{accessError}</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Link
              href="/admin"
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-black text-slate-700"
            >
              ← Admin Panel
            </Link>
            <Link
              href="/login"
              className="rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 px-5 py-3 font-black text-white shadow-md"
            >
              Login
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const periodLabel =
    selectedDate === "ALL"
      ? "All Time"
      : selectedDate === todayKey
      ? "Today (IST)"
      : formatDateLabel(selectedDate);

  return (
    <main className="min-h-screen bg-slate-100 pb-14 text-slate-950">
      <header className="border-b border-teal-500/20 bg-gradient-to-r from-slate-950 via-teal-950 to-slate-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <Link
                href="/admin"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-lg font-black transition hover:bg-white/20"
              >
                ←
              </Link>
              <div>
                <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-400">
                  Master Admin · User Analytics
                </p>
                <h1 className="mt-1 text-2xl font-black sm:text-3xl">
                  📊 Daily User Login Logs & Full Counts
                </h1>
                <p className="mt-1 text-sm font-semibold text-teal-100/90">
                  Staff login count, Centre Admin login count, and complete daily login audit trail.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void loadLoginLogs()}
                disabled={loading}
                className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-black transition hover:bg-white/20 disabled:opacity-50"
              >
                {loading ? "Refreshing..." : "🔄 Refresh"}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={
                  activeTab === "CENTRES"
                    ? centreSummary.length === 0
                    : logs.length === 0
                }
                className="rounded-xl bg-emerald-500/20 px-4 py-2.5 text-sm font-black text-emerald-100 transition hover:bg-emerald-500/30 disabled:opacity-40"
              >
                ⬇️ Export CSV
              </button>
            </div>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* SUMMARY COUNTS */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-3xl border border-teal-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-teal-700">
                Full Login Count ({periodLabel})
              </span>
              <span className="text-xl">📈</span>
            </div>
            <p className="mt-2 text-3xl font-black text-slate-950">
              {summary.dailyFullLoginCount}
            </p>
            <p className="mt-2 text-xs font-bold text-slate-500">
              All-Time Full Count:{" "}
              <span className="text-teal-700 font-black">{summary.fullTotalLoginCount}</span>
            </p>
          </div>

          <div className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-700">
                Centre Admin Logins ({periodLabel})
              </span>
              <span className="text-xl">🏢</span>
            </div>
            <p className="mt-2 text-3xl font-black text-emerald-700">
              {summary.dailyCentreAdminLoginCount}
            </p>
            <p className="mt-2 text-xs font-bold text-slate-500">
              Unique Centres: <span className="font-black text-slate-800">{summary.dailyUniqueCentreAdminCount}</span>{" "}
              · All-Time Full:{" "}
              <span className="font-black text-emerald-700">{summary.fullCentreAdminLoginCount}</span>
            </p>
          </div>

          <div className="rounded-3xl border border-sky-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-sky-700">
                Staff Logins ({periodLabel})
              </span>
              <span className="text-xl">👤</span>
            </div>
            <p className="mt-2 text-3xl font-black text-sky-700">
              {summary.dailyStaffLoginCount}
            </p>
            <p className="mt-2 text-xs font-bold text-slate-500">
              Unique Staff: <span className="font-black text-slate-800">{summary.dailyUniqueStaffCount}</span>{" "}
              · All-Time Full:{" "}
              <span className="font-black text-sky-700">{summary.fullStaffLoginCount}</span>
            </p>
          </div>

          <div className="rounded-3xl border border-indigo-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-indigo-700">
                Data Entry Count ({periodLabel})
              </span>
              <span className="text-xl">🗂️</span>
            </div>
            <p className="mt-2 text-3xl font-black text-indigo-700">
              {summary.dailyTotalDataEntries}
            </p>
            <p className="mt-2 text-xs font-bold text-slate-500">
              All-Time Entries:{" "}
              <span className="font-black text-indigo-700">{summary.fullTotalDataEntries}</span>{" "}
              · Total Policies:{" "}
              <span className="font-black text-emerald-700">{summary.fullTotalPolicies}</span>
            </p>
          </div>

          <div className="rounded-3xl border border-violet-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-violet-700">
                Registered Users (Full Count)
              </span>
              <span className="text-xl">👥</span>
            </div>
            <p className="mt-2 text-3xl font-black text-violet-700">
              {summary.totalRegisteredCentreAdmins + summary.totalRegisteredStaff}
            </p>
            <p className="mt-2 text-xs font-bold text-slate-500">
              Centre Admins:{" "}
              <span className="font-black text-slate-800">{summary.totalRegisteredCentreAdmins}</span>{" "}
              · Staff:{" "}
              <span className="font-black text-slate-800">{summary.totalRegisteredStaff}</span>
            </p>
          </div>
        </div>

        {/* FILTER CONTROLS */}
        <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey)}
                className={`rounded-xl px-4 py-2 text-xs font-black transition ${
                  selectedDate === todayKey
                    ? "bg-teal-700 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                Today ({todayKey})
              </button>

              <button
                type="button"
                onClick={() => setSelectedDate("ALL")}
                className={`rounded-xl px-4 py-2 text-xs font-black transition ${
                  selectedDate === "ALL"
                    ? "bg-teal-700 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                All Time (Full Count)
              </button>

              <input
                type="date"
                value={selectedDate === "ALL" ? "" : selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "ALL", label: "All Categories" },
                  { id: "CENTRE_ADMIN", label: "🏢 Centre Admin" },
                  { id: "STAFF", label: "👤 Staff" },
                  { id: "MASTER_ADMIN", label: "🛡️ Master Admin" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${
                    category === item.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user name, mobile number, centre name, office or staff code..."
              className="flex-1 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
            />
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-800">
            ⚠️ {error}
          </div>
        )}

        {/* VIEW TABS */}
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("LOGS")}
            className={`rounded-2xl px-5 py-2.5 text-sm font-black transition ${
              activeTab === "LOGS"
                ? "bg-teal-700 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            📋 Login Log Details ({logs.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("DAILY")}
            className={`rounded-2xl px-5 py-2.5 text-sm font-black transition ${
              activeTab === "DAILY"
                ? "bg-teal-700 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            📅 Daily Breakdown (30 Days)
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("CENTRES")}
            className={`rounded-2xl px-5 py-2.5 text-sm font-black transition ${
              activeTab === "CENTRES"
                ? "bg-teal-700 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            🏢 Centre Login & Data Entry Count ({centreSummary.length})
          </button>
        </div>

        {/* LOG DETAILS TABLE */}
        {activeTab === "LOGS" && (
          <div className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {loading ? (
              <div className="p-10 text-center font-bold text-slate-500">
                Loading login logs...
              </div>
            ) : logs.length === 0 ? (
              <div className="p-10 text-center">
                <div className="text-4xl">📭</div>
                <h2 className="mt-3 text-lg font-black text-slate-900">
                  No Login Logs Found
                </h2>
                <p className="mt-1 text-sm font-semibold text-slate-500">
                  No login records match {periodLabel} with the current filters.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-black uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3.5">Date & Time (IST)</th>
                      <th className="px-4 py-3.5">Login Type</th>
                      <th className="px-4 py-3.5">User Name</th>
                      <th className="px-4 py-3.5">Mobile</th>
                      <th className="px-4 py-3.5">Centre / Office</th>
                      <th className="px-4 py-3.5">Device / IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((row) => {
                      const badge = getCategoryBadge(row.loginCategory, row.role);
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-3.5 font-bold text-slate-800">
                            {formatIstDateTime(row.loginAt)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-black ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-black text-slate-950">{row.userName}</p>
                            {row.staffCode && (
                              <p className="text-xs font-bold text-slate-500">
                                Code: {row.staffCode}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 font-bold text-slate-700">
                            {row.userPhone}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-slate-800">
                              {row.centreName || "-"}
                            </p>
                            {row.officeName && (
                              <p className="text-xs font-semibold text-slate-500">
                                Office: {row.officeName}
                              </p>
                            )}
                            {row.loginCategory !== "MASTER_ADMIN" && (
                              <p className="mt-1 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-black text-emerald-800">
                                📄 Total Policies: {row.centreTotalPolicies ?? 0}
                                {selectedDate !== "ALL" && (
                                  <span className="font-semibold text-emerald-700">
                                    ({selectedDate === todayKey ? "Today" : "Day"}: {row.centrePeriodPolicies ?? 0})
                                  </span>
                                )}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs font-semibold text-slate-600">
                            <p>{parseDeviceLabel(row.userAgent)}</p>
                            {row.ipAddress && (
                              <p className="mt-0.5 text-slate-400">IP: {row.ipAddress}</p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* DATE-WISE BREAKDOWN TABLE */}
        {activeTab === "DAILY" && (
          <div className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {dailyBreakdown.length === 0 ? (
              <div className="p-10 text-center font-bold text-slate-500">
                No daily breakdown records recorded in the last 30 days.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-black uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3.5">Date (IST)</th>
                      <th className="px-4 py-3.5">Centre Admin Count</th>
                      <th className="px-4 py-3.5">Staff Login Count</th>
                      <th className="px-4 py-3.5">Master Admin Count</th>
                      <th className="px-4 py-3.5">Full Day Count</th>
                      <th className="px-4 py-3.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dailyBreakdown.map((day) => (
                      <tr key={day.date} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-3.5 font-black text-slate-900">
                          {formatDateLabel(day.date)}
                          {day.date === todayKey && (
                            <span className="ml-2 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-black text-teal-800">
                              TODAY
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-black text-emerald-700">
                            {day.centreAdminCount}
                          </span>{" "}
                          <span className="text-xs font-semibold text-slate-500">
                            ({day.uniqueCentres} unique)
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-black text-sky-700">{day.staffCount}</span>{" "}
                          <span className="text-xs font-semibold text-slate-500">
                            ({day.uniqueStaff} unique)
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-bold text-amber-700">
                          {day.masterAdminCount}
                        </td>
                        <td className="px-4 py-3.5 font-black text-slate-950">
                          {day.fullCount}
                        </td>
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDate(day.date);
                              setActiveTab("LOGS");
                            }}
                            className="rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-black text-teal-800 hover:bg-teal-100"
                          >
                            View Day Logs →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* CENTRE-WISE LOGIN & DATA ENTRY SUMMARY */}
        {activeTab === "CENTRES" && (
          <div className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {centreSummary.length === 0 ? (
              <div className="p-10 text-center font-bold text-slate-500">
                No centres match the current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-black uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3.5">Centre / Agent</th>
                      <th className="px-3 py-3.5 text-center">Centre Logins</th>
                      <th className="px-3 py-3.5 text-center">Staff Logins</th>
                      <th className="px-3 py-3.5 text-center">Full Logins</th>
                      <th className="px-3 py-3.5 text-center">Customers</th>
                      <th className="px-3 py-3.5 text-center">Policies ({periodLabel})</th>
                      <th className="px-3 py-3.5 text-center bg-emerald-50/80 text-emerald-800">
                        Total Policies
                      </th>
                      <th className="px-3 py-3.5 text-center">Enquiries</th>
                      <th className="px-3 py-3.5 text-center">Follow-ups</th>
                      <th className="px-3 py-3.5 text-center">Sub-Agents</th>
                      <th className="px-3 py-3.5 text-center">Activities</th>
                      <th className="px-4 py-3.5 text-center bg-indigo-50/70 text-indigo-800">
                        Data Entries ({periodLabel})
                      </th>
                      <th className="px-4 py-3.5 text-center">All-Time Entries</th>
                      <th className="px-4 py-3.5">Last Login (IST)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {centreSummary.map((c) => (
                      <tr key={c.centreKey} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <p className="font-black text-slate-950">{c.centreName}</p>
                          <p className="text-xs font-semibold text-slate-500">
                            {c.phone}
                            {c.location ? ` · ${c.location}` : ""}
                            {c.registeredStaffCount > 0
                              ? ` · ${c.registeredStaffCount} Staff`
                              : ""}
                          </p>
                        </td>
                        <td className="px-3 py-3.5 text-center font-black text-emerald-700">
                          {c.centreAdminLogins}
                        </td>
                        <td className="px-3 py-3.5 text-center font-black text-sky-700">
                          {c.staffLogins}
                        </td>
                        <td className="px-3 py-3.5 text-center font-black text-slate-950">
                          {c.fullCount}
                        </td>
                        <td className="px-3 py-3.5 text-center font-bold text-slate-800">
                          {c.customersCount}
                          {selectedDate !== "ALL" && c.allTimeCustomers > 0 && (
                            <span className="block text-[10px] font-semibold text-slate-400">
                              All: {c.allTimeCustomers}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-center font-bold text-slate-800">
                          {c.policiesCount}
                        </td>
                        <td className="bg-emerald-50/50 px-3 py-3.5 text-center text-base font-black text-emerald-700">
                          {c.allTimePolicies}
                        </td>
                        <td className="px-3 py-3.5 text-center font-bold text-slate-800">
                          {c.enquiriesCount}
                          {selectedDate !== "ALL" && c.allTimeEnquiries > 0 && (
                            <span className="block text-[10px] font-semibold text-slate-400">
                              All: {c.allTimeEnquiries}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-center font-bold text-slate-800">
                          {c.followUpsCount}
                          {selectedDate !== "ALL" && c.allTimeFollowUps > 0 && (
                            <span className="block text-[10px] font-semibold text-slate-400">
                              All: {c.allTimeFollowUps}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-center font-bold text-slate-800">
                          {c.subAgentsCount}
                          {selectedDate !== "ALL" && c.allTimeSubAgents > 0 && (
                            <span className="block text-[10px] font-semibold text-slate-400">
                              All: {c.allTimeSubAgents}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-center font-bold text-slate-800">
                          {c.activitiesCount}
                          {selectedDate !== "ALL" && c.allTimeActivities > 0 && (
                            <span className="block text-[10px] font-semibold text-slate-400">
                              All: {c.allTimeActivities}
                            </span>
                          )}
                        </td>
                        <td className="bg-indigo-50/40 px-4 py-3.5 text-center text-base font-black text-indigo-700">
                          {c.totalDataEntries}
                        </td>
                        <td className="px-4 py-3.5 text-center font-black text-slate-700">
                          {c.allTimeTotalDataEntries}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-slate-600">
                          {formatIstDateTime(c.lastLoginAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-black text-slate-900">
                    <tr>
                      <td className="px-4 py-3.5">
                        Total ({centreSummary.length} Centres)
                      </td>
                      <td className="px-3 py-3.5 text-center text-emerald-700">
                        {centreTotals.centreAdminLogins}
                      </td>
                      <td className="px-3 py-3.5 text-center text-sky-700">
                        {centreTotals.staffLogins}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {centreTotals.fullCount}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {centreTotals.customersCount}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {centreTotals.policiesCount}
                      </td>
                      <td className="bg-emerald-100/60 px-3 py-3.5 text-center text-base text-emerald-800">
                        {centreTotals.allTimePolicies}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {centreTotals.enquiriesCount}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {centreTotals.followUpsCount}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {centreTotals.subAgentsCount}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {centreTotals.activitiesCount}
                      </td>
                      <td className="bg-indigo-100/60 px-4 py-3.5 text-center text-base text-indigo-800">
                        {centreTotals.totalDataEntries}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {centreTotals.allTimeTotalDataEntries}
                      </td>
                      <td className="px-4 py-3.5">-</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
