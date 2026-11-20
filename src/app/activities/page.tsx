"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

type ActivityType =
  | "CLIENT_VISIT"
  | "PHONE_CALL"
  | "MEETING"
  | "DEAL_CLOSURE"
  | "FOLLOW_UP";

type ActivityOutcome =
  | "COMPLETED"
  | "FOLLOW_UP_NEEDED"
  | "DEAL_CLOSED"
  | "RESCHEDULED"
  | "CANCELLED";

interface DailyActivity {
  id: string;
  userId: string;
  staffId?: string | null;
  officeId?: string | null;
  type: ActivityType;
  clientName: string;
  contactPerson?: string | null;
  contactPhone?: string | null;
  location?: string | null;
  date: string;
  time?: string | null;
  duration?: string | null;
  outcome: ActivityOutcome;
  dealValue?: number | string | null;
  notes: string;
  nextAction?: string | null;
  nextActionDate?: string | null;
  managerReviewed: boolean;
  managerFeedback?: string | null;
  reviewedById?: string | null;
  reviewedAt?: string | null;
  staff?: {
    id: string;
    name: string;
    staffCode: string;
    designation?: string | null;
    phone?: string | null;
  } | null;
  office?: {
    id: string;
    name: string;
    code: string;
    district?: string | null;
  } | null;
  reviewedBy?: {
    id: string;
    name: string;
    staffCode: string;
  } | null;
}

interface StaffMember {
  id: string;
  name: string;
  staffCode: string;
  phone?: string | null;
  staffRole: "STAFF" | "SUPERVISOR";
  designation?: string | null;
  officeId?: string | null;
}

interface OfficeOption {
  id: string;
  name: string;
  code: string;
  district?: string | null;
}

/* -------------------------------------------------------------------------- */
/* ICON COMPONENT                                                             */
/* -------------------------------------------------------------------------- */

function Icon({ name, className = "w-5 h-5" }: { name: string; className?: string }) {
  switch (name) {
    case "visit":
    case "CLIENT_VISIT":
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      );
    case "call":
    case "PHONE_CALL":
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
        </svg>
      );
    case "meeting":
    case "MEETING":
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      );
    case "deal":
    case "DEAL_CLOSURE":
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case "plus":
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
        </svg>
      );
    case "shield":
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
      );
    case "download":
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>
      );
    case "comment":
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
        </svg>
      );
    case "check":
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
        </svg>
      );
    default:
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" strokeWidth="2" />
        </svg>
      );
  }
}

/* -------------------------------------------------------------------------- */
/* MAIN COMPONENT                                                             */
/* -------------------------------------------------------------------------- */

export default function DailyActivitiesPage() {
  const [userId, setUserId] = useState<string>("");
  const [roleMode, setRoleMode] = useState<"sales_rep" | "branch_manager">("sales_rep");
  
  const [activities, setActivities] = useState<DailyActivity[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [officeList, setOfficeList] = useState<OfficeOption[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string>("");

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string>("");

  // Filters for Branch Manager Oversight
  const [filterStaff, setFilterStaff] = useState<string>("all");
  const [filterOffice, setFilterOffice] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterDate, setFilterDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Modals
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [feedbackModalActivity, setFeedbackModalActivity] = useState<DailyActivity | null>(null);
  const [feedbackText, setFeedbackText] = useState("");

  // New Activity Form State
  const [formType, setFormType] = useState<ActivityType>("CLIENT_VISIT");
  const [formClient, setFormClient] = useState("");
  const [formContactPerson, setFormContactPerson] = useState("");
  const [formContactPhone, setFormContactPhone] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formDuration, setFormDuration] = useState("45 mins");
  const [formTime, setFormTime] = useState("11:00");
  const [formOutcome, setFormOutcome] = useState<ActivityOutcome>("COMPLETED");
  const [formDealValue, setFormDealValue] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formNextAction, setFormNextAction] = useState("");
  const [formNextActionDate, setFormNextActionDate] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  // Initial Auth & Data Load
  useEffect(() => {
    try {
      const stored = localStorage.getItem("agentUser") || localStorage.getItem("user");
      let uId = localStorage.getItem("userId") || "";

      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.id || parsed.userId) {
          uId = parsed.id || parsed.userId;
        }
        if (parsed.role === "SUPERVISOR" || parsed.staffRole === "SUPERVISOR") {
          setRoleMode("branch_manager");
        }
        if (parsed.staffId) {
          setSelectedStaffId(parsed.staffId);
        }
      }

      setUserId(uId);

      if (uId) {
        loadStaffAndOffices(uId);
        loadActivities(uId);
      } else {
        setLoading(false);
      }
    } catch {
      setLoading(false);
    }
  }, []);

  const loadStaffAndOffices = async (uid: string) => {
    try {
      const [staffRes, officeRes] = await Promise.allSettled([
        fetch(`/api/staff?userId=${encodeURIComponent(uid)}`).then(r => r.json()),
        fetch(`/api/staff/offices?userId=${encodeURIComponent(uid)}`).then(r => r.json()),
      ]);

      if (staffRes.status === "fulfilled" && staffRes.value.success) {
        const sList: StaffMember[] = staffRes.value.data || staffRes.value.staff || [];
        setStaffList(sList);
        if (!selectedStaffId && sList.length > 0) {
          setSelectedStaffId(sList[0].id);
        }
      }

      if (officeRes.status === "fulfilled" && officeRes.value.success) {
        const oList: OfficeOption[] = officeRes.value.data || officeRes.value.offices || [];
        setOfficeList(oList);
      }
    } catch (err) {
      console.error("Error loading team data:", err);
    }
  };

  const loadActivities = useCallback(async (uid: string) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/activities?userId=${encodeURIComponent(uid)}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setActivities(json.data);
      }
    } catch (err) {
      console.error("Error loading activities:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Submit New Activity
  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formClient.trim() || !formNotes.trim()) {
      alert("Please enter Client Name and Activity Notes.");
      return;
    }

    const currentStaff = staffList.find(s => s.id === selectedStaffId);

    const payload = {
      userId,
      staffId: selectedStaffId || null,
      officeId: currentStaff?.officeId || (officeList[0]?.id ?? null),
      type: formType,
      clientName: formClient.trim(),
      contactPerson: formContactPerson.trim(),
      contactPhone: formContactPhone.trim(),
      location: formLocation.trim(),
      date: new Date().toISOString(),
      time: formTime,
      duration: formDuration,
      outcome: formOutcome,
      dealValue: formDealValue ? Number(formDealValue) : null,
      notes: formNotes.trim(),
      nextAction: formNextAction.trim(),
      nextActionDate: formNextActionDate || null,
    };

    try {
      const res = await fetch("/api/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setActivities(prev => [data.data, ...prev]);
        setIsLogModalOpen(false);
        showToast(`Activity for ${formClient} logged successfully!`);
        // Reset form
        setFormClient("");
        setFormContactPerson("");
        setFormContactPhone("");
        setFormLocation("");
        setFormDealValue("");
        setFormNotes("");
        setFormNextAction("");
        setFormNextActionDate("");
      } else {
        alert(data.message || "Failed to create activity.");
      }
    } catch (err) {
      alert("Network error while submitting activity.");
    }
  };

  // Branch Manager Feedback
  const handleSaveFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackModalActivity) return;

    try {
      const res = await fetch(`/api/activities/${feedbackModalActivity.id}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedback: feedbackText.trim(),
          reviewedById: selectedStaffId || null,
        }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setActivities(prev =>
          prev.map(a => (a.id === feedbackModalActivity.id ? data.data : a))
        );
        setFeedbackModalActivity(null);
        setFeedbackText("");
        showToast("Feedback sent to Sales Manager!");
      }
    } catch {
      alert("Failed to submit manager feedback.");
    }
  };

  // Quick Ack
  const handleQuickAck = async (activityId: string) => {
    try {
      const res = await fetch(`/api/activities/${activityId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedback: "Reviewed and approved by Branch Manager.",
          reviewedById: selectedStaffId || null,
        }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setActivities(prev =>
          prev.map(a => (a.id === activityId ? data.data : a))
        );
        showToast("Activity acknowledged!");
      }
    } catch {
      alert("Error acknowledging activity.");
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    const headers = [
      "Activity ID",
      "Sales Rep",
      "Branch",
      "Type",
      "Client Name",
      "Contact",
      "Date",
      "Outcome",
      "Deal Value",
      "Notes",
      "Next Action",
      "Reviewed",
      "Manager Notes"
    ];
    const rows = activities.map(a => [
      `"${a.id}"`,
      `"${a.staff?.name || "Self"}"`,
      `"${a.office?.name || ""}"`,
      `"${a.type}"`,
      `"${a.clientName.replace(/"/g, '""')}"`,
      `"${a.contactPerson || ""}"`,
      `"${a.date ? a.date.slice(0, 10) : ""}"`,
      `"${a.outcome}"`,
      `"${a.dealValue || 0}"`,
      `"${a.notes.replace(/"/g, '""')}"`,
      `"${a.nextAction || ""}"`,
      `"${a.managerReviewed ? "Yes" : "No"}"`,
      `"${a.managerFeedback || ""}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const encoded = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encoded);
    link.setAttribute("download", `Daily_Activities_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Activity report exported!");
  };

  // KPIs
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayActivities = useMemo(() => {
    return activities.filter(a => a.date && a.date.slice(0, 10) === todayStr);
  }, [activities, todayStr]);

  const visitsToday = todayActivities.filter(a => a.type === "CLIENT_VISIT").length;
  const callsToday = todayActivities.filter(a => a.type === "PHONE_CALL").length;
  const meetingsToday = todayActivities.filter(a => a.type === "MEETING").length;
  const closedRevenueToday = todayActivities
    .filter(a => a.outcome === "DEAL_CLOSED")
    .reduce((sum, a) => sum + Number(a.dealValue || 0), 0);

  // Filtered List for Oversight Feed
  const filteredActivities = useMemo(() => {
    return activities.filter(act => {
      if (filterStaff !== "all" && act.staffId !== filterStaff) return false;
      if (filterOffice !== "all" && act.officeId !== filterOffice) return false;
      if (filterType !== "all" && act.type !== filterType) return false;
      if (filterDate && act.date && act.date.slice(0, 10) !== filterDate) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const m1 = act.clientName?.toLowerCase().includes(q);
        const m2 = act.notes?.toLowerCase().includes(q);
        const m3 = act.staff?.name?.toLowerCase().includes(q);
        if (!m1 && !m2 && !m3) return false;
      }
      return true;
    });
  }, [activities, filterStaff, filterOffice, filterType, filterDate, searchQuery]);

  // Current Sales Rep's Own Activities
  const myActivities = useMemo(() => {
    if (!selectedStaffId) return activities;
    return activities.filter(a => a.staffId === selectedStaffId);
  }, [activities, selectedStaffId]);

  const activeStaff = staffList.find(s => s.id === selectedStaffId) || staffList[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center space-x-3 border border-slate-700 animate-fade-in">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
          <p className="text-sm font-semibold">{toast}</p>
        </div>
      )}

      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            
            {/* Logo & Navigation */}
            <div className="flex items-center space-x-3">
              <Link href="/dashboard" className="text-xs text-slate-500 hover:text-slate-800 flex items-center space-x-1 mr-2">
                <span>← Dashboard</span>
              </Link>
              <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-bold shadow-md shadow-indigo-600/20">
                <Icon name="CLIENT_VISIT" className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="font-extrabold text-base tracking-tight text-slate-900">
                  Daily Activity Tracker
                </h1>
                <p className="text-xs text-slate-500">Sales &amp; Branch Management</p>
              </div>
            </div>

            {/* Role Switcher Toolbar */}
            <div className="flex items-center space-x-3">
              <div className="bg-slate-100 p-1 rounded-xl flex items-center border border-slate-200 text-xs">
                <button
                  onClick={() => setRoleMode("sales_rep")}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                    roleMode === "sales_rep"
                      ? "bg-white text-indigo-600 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Sales Manager View
                </button>
                <button
                  onClick={() => setRoleMode("branch_manager")}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                    roleMode === "branch_manager"
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Branch Manager Oversight
                </button>
              </div>

              {/* Rep selector if multiple staff */}
              {roleMode === "sales_rep" && staffList.length > 0 && (
                <select
                  value={selectedStaffId}
                  onChange={e => setSelectedStaffId(e.target.value)}
                  className="hidden sm:block text-xs font-semibold bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700"
                >
                  {staffList.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.staffRole})
                    </option>
                  ))}
                </select>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <div className={`${roleMode === "branch_manager" ? "bg-slate-900 text-white" : "bg-gradient-to-r from-indigo-700 to-indigo-600 text-white"} py-6 px-4 shadow-inner`}>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-xs opacity-80 mb-1">
              <span className="font-bold uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full">
                {roleMode === "branch_manager" ? "Branch Oversight Portal" : "Field Sales Logging"}
              </span>
              <span>• Date: {new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight">
              {roleMode === "branch_manager"
                ? "Branch Manager Real-Time Oversight"
                : `Sales Manager: ${activeStaff?.name || "Active Staff"}`}
            </h2>
            <p className="text-xs opacity-85 mt-1 max-w-xl">
              {roleMode === "branch_manager"
                ? "Review your team's field visits, client negotiations, calls, and provide direct feedback and coaching."
                : "Record client visits, calls, demos, committed next steps, and keep your branch manager updated."}
            </p>
          </div>

          <div className="flex items-center space-x-2">
            {roleMode === "sales_rep" ? (
              <button
                onClick={() => setIsLogModalOpen(true)}
                className="flex items-center space-x-2 bg-white text-indigo-700 hover:bg-slate-100 font-bold px-4 py-2.5 rounded-xl shadow-lg transition-transform active:scale-95 text-xs"
              >
                <Icon name="plus" className="w-4 h-4 text-indigo-600" />
                <span>Log New Activity</span>
              </button>
            ) : (
              <button
                onClick={handleExportCSV}
                className="flex items-center space-x-2 bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3.5 py-2 rounded-xl text-xs font-semibold backdrop-blur-sm"
              >
                <Icon name="download" className="w-4 h-4" />
                <span>Export Daily CSV</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Body */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">
        
        {/* ============================================================ */}
        {/* VIEW 1: SALES MANAGER (QUICK LOG & MY ACTIVITY LOG) */}
        {/* ============================================================ */}
        {roleMode === "sales_rep" ? (
          <div className="space-y-8">
            {/* Quick KPI Quota Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase">Field Visits</span>
                <div className="mt-2 text-2xl font-black text-slate-900">{visitsToday}</div>
                <div className="mt-2 text-[11px] text-blue-600 font-medium">In-person client meetings</div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase">Phone Calls</span>
                <div className="mt-2 text-2xl font-black text-slate-900">{callsToday}</div>
                <div className="mt-2 text-[11px] text-purple-600 font-medium">Voice outreach &amp; follow-ups</div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase">Demos &amp; Meetings</span>
                <div className="mt-2 text-2xl font-black text-slate-900">{meetingsToday}</div>
                <div className="mt-2 text-[11px] text-emerald-600 font-medium">Formal presentations</div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase">Closed Revenue</span>
                <div className="mt-2 text-2xl font-black text-slate-900">₹{closedRevenueToday.toLocaleString()}</div>
                <div className="mt-2 text-[11px] text-amber-600 font-medium">Total conversions today</div>
              </div>
            </div>

            {/* My Activities Timeline */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base text-slate-900">My Recorded Activities</h3>
                  <p className="text-xs text-slate-500">Directly synchronized with your Branch Manager</p>
                </div>
                <button
                  onClick={() => setIsLogModalOpen(true)}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  + Add Activity
                </button>
              </div>

              {myActivities.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-bold text-slate-700">No activities recorded today</p>
                  <p className="text-xs text-slate-400 mt-1">Click &quot;Log New Activity&quot; to submit your first client interaction.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {myActivities.map(act => (
                    <div key={act.id} className="p-5 hover:bg-slate-50/70 transition-colors">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="flex items-start space-x-3 flex-1">
                          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center flex-shrink-0">
                            <Icon name={act.type} className="w-5 h-5" />
                          </div>
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center space-x-2">
                              <h4 className="font-bold text-slate-900 text-base">{act.clientName}</h4>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                                {act.type.replace("_", " ")}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                                {act.outcome}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 flex flex-wrap gap-x-4">
                              {act.contactPerson && <span>Contact: {act.contactPerson}</span>}
                              {act.location && <span>Location: {act.location}</span>}
                              {act.dealValue && <span className="font-bold text-emerald-700">Deal: ₹{Number(act.dealValue).toLocaleString()}</span>}
                            </div>
                            <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-100 mt-2">
                              {act.notes}
                            </p>
                            {act.nextAction && (
                              <div className="text-[11px] text-indigo-700 bg-indigo-50/60 px-2.5 py-1 rounded-lg">
                                <strong>Next Action:</strong> {act.nextAction}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Branch Manager Feedback */}
                        <div className="lg:w-72 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                          <div className="font-bold text-slate-800 flex items-center justify-between mb-1">
                            <span>Branch Manager Status</span>
                            {act.managerReviewed ? (
                              <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                                Reviewed
                              </span>
                            ) : (
                              <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold">
                                Pending Review
                              </span>
                            )}
                          </div>
                          {act.managerFeedback ? (
                            <p className="italic text-slate-600 mt-1">“{act.managerFeedback}”</p>
                          ) : (
                            <p className="text-[11px] text-slate-400 italic">No feedback added yet.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ============================================================ */
          /* VIEW 2: BRANCH MANAGER OVERSIGHT */
          /* ============================================================ */
          <div className="space-y-8">
            {/* Branch KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase">Total Team Logs</span>
                <div className="mt-2 text-3xl font-black text-slate-900">{todayActivities.length}</div>
                <div className="mt-1 text-xs text-slate-500">Logged today across branch</div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase">Field Visits</span>
                <div className="mt-2 text-3xl font-black text-blue-600">{visitsToday}</div>
                <div className="mt-1 text-xs text-slate-500">Client office visits</div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase">Calls &amp; Meetings</span>
                <div className="mt-2 text-3xl font-black text-indigo-600">{callsToday + meetingsToday}</div>
                <div className="mt-1 text-xs text-slate-500">Touchpoints &amp; discussions</div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase">Deals Won (Revenue)</span>
                <div className="mt-2 text-3xl font-black text-emerald-600">₹{closedRevenueToday.toLocaleString()}</div>
                <div className="mt-1 text-xs text-slate-500">Direct branch sales</div>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-bold text-base text-slate-900">Team Activity Oversight Feed</h3>
                <span className="text-xs text-slate-500">Showing {filteredActivities.length} logs</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Sales Manager</label>
                  <select
                    value={filterStaff}
                    onChange={e => setFilterStaff(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white"
                  >
                    <option value="all">All Sales Managers</option>
                    {staffList.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Activity Type</label>
                  <select
                    value={filterType}
                    onChange={e => setFilterType(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white"
                  >
                    <option value="all">All Types</option>
                    <option value="CLIENT_VISIT">Client Visit</option>
                    <option value="PHONE_CALL">Phone Call</option>
                    <option value="MEETING">Meeting</option>
                    <option value="DEAL_CLOSURE">Deal Closure</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Date</label>
                  <input
                    type="date"
                    value={filterDate}
                    onChange={e => setFilterDate(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Search</label>
                  <input
                    type="text"
                    placeholder="Search client, notes..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Feed List */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
              {filteredActivities.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-bold text-slate-700">No activities match your filters</p>
                  <button
                    onClick={() => {
                      setFilterStaff("all");
                      setFilterType("all");
                      setFilterDate("");
                      setSearchQuery("");
                    }}
                    className="mt-3 px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                filteredActivities.map(act => (
                  <div key={act.id} className="p-5 hover:bg-slate-50/70 transition-colors">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      
                      <div className="flex items-start space-x-3 flex-1">
                        <div className="w-10 h-10 rounded-full bg-indigo-900 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                          {act.staff?.name ? act.staff.name.slice(0, 2).toUpperCase() : "SM"}
                        </div>

                        <div className="space-y-1 flex-1">
                          <div className="flex items-center space-x-2">
                            <h4 className="font-bold text-slate-900 text-base">{act.clientName}</h4>
                            <span className="text-xs font-semibold text-slate-500">• {act.staff?.name || "Staff"}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                              {act.type.replace("_", " ")}
                            </span>
                          </div>

                          <div className="text-xs text-slate-500 flex flex-wrap gap-x-3">
                            {act.contactPerson && <span>Contact: {act.contactPerson}</span>}
                            {act.location && <span>Loc: {act.location}</span>}
                            {act.dealValue && <span className="font-bold text-emerald-700">Value: ₹{Number(act.dealValue).toLocaleString()}</span>}
                          </div>

                          <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-100 mt-2">
                            {act.notes}
                          </p>

                          {act.nextAction && (
                            <div className="text-[11px] text-indigo-800 bg-indigo-50/60 px-2.5 py-1 rounded-lg">
                              <strong>Committed Next Step:</strong> {act.nextAction}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Manager Review Controls */}
                      <div className="lg:w-80 bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-1 text-xs">
                            <span className="font-bold text-slate-800">Manager Review</span>
                            {act.managerReviewed ? (
                              <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                                Reviewed
                              </span>
                            ) : (
                              <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold">
                                Needs Review
                              </span>
                            )}
                          </div>
                          {act.managerFeedback ? (
                            <p className="text-xs text-slate-600 italic">“{act.managerFeedback}”</p>
                          ) : (
                            <p className="text-[11px] text-slate-400 italic">No feedback posted yet.</p>
                          )}
                        </div>

                        <div className="mt-3 pt-2 border-t border-slate-200 flex items-center space-x-2">
                          {!act.managerReviewed && (
                            <button
                              onClick={() => handleQuickAck(act.id)}
                              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5 rounded-lg shadow-xs"
                            >
                              Quick Ack
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setFeedbackModalActivity(act);
                              setFeedbackText(act.managerFeedback || "");
                            }}
                            className="flex-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold py-1.5 rounded-lg shadow-xs"
                          >
                            {act.managerFeedback ? "Edit Note" : "Add Feedback"}
                          </button>
                        </div>
                      </div>

                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>

      {/* MODAL 1: LOG NEW ACTIVITY */}
      {isLogModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-100">
            <div className="bg-indigo-600 p-5 text-white flex items-center justify-between">
              <h3 className="font-bold text-base">Log Sales Activity</h3>
              <button onClick={() => setIsLogModalOpen(false)} className="text-white hover:opacity-80">✕</button>
            </div>

            <form onSubmit={handleCreateActivity} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Activity Type *</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "CLIENT_VISIT", label: "Visit" },
                    { id: "PHONE_CALL", label: "Call" },
                    { id: "MEETING", label: "Meeting" }
                  ].map(t => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => setFormType(t.id as ActivityType)}
                      className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                        formType === t.id ? "bg-indigo-50 border-indigo-600 text-indigo-700" : "border-slate-200"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Client / Company Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Apollo Logistics Ltd"
                  value={formClient}
                  onChange={e => setFormClient(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2.5 focus:outline-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Contact Person</label>
                  <input
                    type="text"
                    placeholder="e.g. Rajesh Kumar"
                    value={formContactPerson}
                    onChange={e => setFormContactPerson(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    placeholder="e.g. 9876543210"
                    value={formContactPhone}
                    onChange={e => setFormContactPhone(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Outcome</label>
                  <select
                    value={formOutcome}
                    onChange={e => setFormOutcome(e.target.value as ActivityOutcome)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white"
                  >
                    <option value="COMPLETED">Completed</option>
                    <option value="FOLLOW_UP_NEEDED">Follow-up Needed</option>
                    <option value="DEAL_CLOSED">Deal Closed 🎉</option>
                    <option value="RESCHEDULED">Rescheduled</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Deal Potential (₹)</label>
                  <input
                    type="number"
                    placeholder="e.g. 50000"
                    value={formDealValue}
                    onChange={e => setFormDealValue(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Meeting Notes / Discussion Summary *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Discussed vehicle insurance renewal and commercial fleet quote..."
                  value={formNotes}
                  onChange={e => setFormNotes(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl p-3 focus:outline-indigo-500"
                ></textarea>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Committed Next Step</label>
                <input
                  type="text"
                  placeholder="e.g. Send revised premium schedule by Thursday"
                  value={formNextAction}
                  onChange={e => setFormNextAction(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLogModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-indigo-600 text-white rounded-xl shadow-md"
                >
                  Save Activity
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: MANAGER FEEDBACK */}
      {feedbackModalActivity && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-100">
            <div className="bg-slate-900 p-5 text-white flex items-center justify-between">
              <h3 className="font-bold text-base">Branch Manager Coaching</h3>
              <button onClick={() => setFeedbackModalActivity(null)} className="text-white hover:opacity-80">✕</button>
            </div>

            <form onSubmit={handleSaveFeedback} className="p-5 space-y-4">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                <strong className="text-slate-800">{feedbackModalActivity.clientName}</strong>
                <p className="text-slate-600 mt-1">{feedbackModalActivity.notes}</p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Your Coaching &amp; Feedback</label>
                <textarea
                  required
                  rows={4}
                  placeholder="e.g. Great progress! Please offer our special commercial tier rate and follow up on Monday..."
                  value={feedbackText}
                  onChange={e => setFeedbackText(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl p-3 focus:outline-indigo-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFeedbackModalActivity(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-indigo-600 text-white rounded-xl shadow-md"
                >
                  Post Feedback
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
