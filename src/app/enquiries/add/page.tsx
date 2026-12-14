"use client";

import {
  FormEvent,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useRouter,
  useSearchParams,
} from "next/navigation";
import { EnquiryLeadType } from "@/lib/followUpUsers";
import DateTimePickerField from "@/components/DateTimePickerField";
import SubAgentSourcePicker, {
  RenewalSourceMode,
  SubAgentOptionItem,
} from "@/components/SubAgentSourcePicker";

type LeadType = EnquiryLeadType;

type Customer = {
  id: string;
  name?: string | null;
  phone?: string | null;
  isActive?: boolean;
};

type CustomerApiResponse = {
  success?: boolean;
  message?: string;
  customers?: Customer[];
  data?: Customer[] | Customer;
  customer?: Customer;
};

type EnquiryApiResponse = {
  success?: boolean;
  message?: string;
  enquiry?: { id?: string };
  data?: { id?: string };
};

type MarketingCategoryOption = {
  id: string;
  name: string;
};

function getLoggedInUserId() {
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
      // Ignore invalid local storage.
    }
  }

  return "";
}

function todayForInput() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizePhone(value: string) {
  return value.replace(/\D/g, "").slice(0, 10);
}

function formatDateTimeInputLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

const RENEWAL_FOLLOW_UP_QUICK_DATES: {
  label: string;
  daysOffset?: number;
  monthsOffset?: number;
  hours: number;
}[] = [
  { label: "Today 5 PM", daysOffset: 0, hours: 17 },
  { label: "Tomorrow 10 AM", daysOffset: 1, hours: 10 },
  { label: "+1 Week", daysOffset: 7, hours: 10 },
  { label: "+1 Month", monthsOffset: 1, hours: 10 },
];

function buildQuickRenewalDate(option: (typeof RENEWAL_FOLLOW_UP_QUICK_DATES)[number]): string {
  const target = new Date();
  if (option.monthsOffset) {
    target.setMonth(target.getMonth() + option.monthsOffset);
  }
  if (option.daysOffset) {
    target.setDate(target.getDate() + option.daysOffset);
  }
  target.setHours(option.hours, 0, 0, 0);
  return formatDateTimeInputLocal(target);
}

export default function AddEnquiryPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="font-bold text-slate-500">Loading enquiry...</p>
        </main>
      }
    >
      <AddEnquiryContent />
    </Suspense>
  );
}

function AddEnquiryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [userId, setUserId] = useState("");
  const [name, setName] = useState(searchParams.get("name") || "");
  const [phone, setPhone] = useState(
    normalizePhone(searchParams.get("phone") || "")
  );
  const [businessType, setBusinessType] = useState(
    searchParams.get("businessType") || ""
  );
  const initialLeadParam = String(
    searchParams.get("leadType") || ""
  ).toUpperCase();

  const [leadType, setLeadType] = useState<LeadType>(
    initialLeadParam === "RENEWAL_FOLLOW_UP"
      ? "RENEWAL_FOLLOW_UP"
      : initialLeadParam === "SUB_AGENT"
        ? "SUB_AGENT"
        : "CUSTOMER"
  );
  const [renewalFollowUpDate, setRenewalFollowUpDate] = useState("");
  const [renewalNotes, setRenewalNotes] = useState("");
  const [renewalSourceMode, setRenewalSourceMode] =
    useState<RenewalSourceMode>("DIRECT");
  const [subAgents, setSubAgents] = useState<SubAgentOptionItem[]>([]);
  const [loadingSubAgents, setLoadingSubAgents] = useState(false);
  const [selectedSubAgentId, setSelectedSubAgentId] = useState(
    searchParams.get("subAgentId") || ""
  );
  const [customCategories, setCustomCategories] = useState<MarketingCategoryOption[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [isAgentOwner, setIsAgentOwner] = useState(true);
  const [showCategoryCreator, setShowCategoryCreator] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState("");
  const [categorySuccess, setCategorySuccess] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const activeUserId = getLoggedInUserId();

    if (!activeUserId) {
      setError("Agent login information not found. Please login again.");
      return;
    }

    setUserId(activeUserId);
    if (searchParams.get("subAgentId")) {
      setRenewalSourceMode("SUB_AGENT");
    }

    if (typeof window !== "undefined") {
      try {
        const storedAgentUser = localStorage.getItem("agentUser");
        const parsed = storedAgentUser ? JSON.parse(storedAgentUser) : null;
        const isStaff =
          String(parsed?.accountType || "").toUpperCase() === "STAFF" ||
          Boolean(localStorage.getItem("staffId"));
        setIsAgentOwner(!isStaff);
      } catch {
        setIsAgentOwner(true);
      }
    }

    void (async () => {
      try {
        setLoadingSubAgents(true);
        setLoadingCategories(true);
        const [subRes, catRes] = await Promise.all([
          fetch(
            `/api/sub-agents?userId=${encodeURIComponent(activeUserId)}&activeOnly=true`,
            {
              cache: "no-store",
              credentials: "include",
            }
          ),
          fetch(
            `/api/marketing-categories?userId=${encodeURIComponent(activeUserId)}`,
            {
              cache: "no-store",
              credentials: "include",
            }
          ),
        ]);

        const subData: { subAgents?: SubAgentOptionItem[] } = await subRes
          .json()
          .catch(() => ({}));
        setSubAgents(Array.isArray(subData.subAgents) ? subData.subAgents : []);

        const catData: { categories?: MarketingCategoryOption[] } = await catRes
          .json()
          .catch(() => ({}));
        setCustomCategories(
          Array.isArray(catData.categories) ? catData.categories : []
        );
      } catch {
        setSubAgents([]);
        setCustomCategories([]);
      } finally {
        setLoadingSubAgents(false);
        setLoadingCategories(false);
      }
    })();
  }, [searchParams]);

  const needsMandatorySubAgent =
    (leadType === "CUSTOMER" || leadType === "RENEWAL_FOLLOW_UP") &&
    renewalSourceMode === "SUB_AGENT";

  const canSave = useMemo(
    () =>
      Boolean(
        name.trim() &&
          /^[6-9]\d{9}$/.test(phone) &&
          businessType &&
          (!needsMandatorySubAgent || Boolean(selectedSubAgentId)) &&
          !saving
      ),
    [name, phone, businessType, needsMandatorySubAgent, selectedSubAgentId, saving]
  );

  async function handleSaveMarketingCategory() {
    if (savingCategory) return;

    const cleanName = newCategoryName.trim().replace(/\s+/g, " ");
    if (cleanName.length < 2) {
      setCategoryError("Please enter a category name (at least 2 characters).");
      return;
    }

    const activeUserId = userId || getLoggedInUserId();
    if (!activeUserId) {
      setCategoryError("Agent login information not found. Please login again.");
      return;
    }

    try {
      setSavingCategory(true);
      setCategoryError("");
      setCategorySuccess("");

      const res = await fetch("/api/marketing-categories", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: activeUserId,
          name: cleanName,
        }),
      });

      const data: {
        success?: boolean;
        message?: string;
        category?: MarketingCategoryOption;
      } = await res.json().catch(() => ({}));

      if (!res.ok || data.success === false || !data.category?.name) {
        throw new Error(data.message || "Unable to add marketing category.");
      }

      const savedCat = data.category;
      setCustomCategories((prev) =>
        prev.some((c) => c.id === savedCat.id || c.name.toLowerCase() === savedCat.name.toLowerCase())
          ? prev
          : [...prev, savedCat].sort((a, b) => a.name.localeCompare(b.name))
      );
      setBusinessType(`CUSTOM:${savedCat.name}`);
      setNewCategoryName("");
      setShowCategoryCreator(false);
      setCategorySuccess(data.message || `Added "${savedCat.name}" to Business Type list.`);
    } catch (err) {
      setCategoryError(
        err instanceof Error ? err.message : "Unable to add marketing category."
      );
    } finally {
      setSavingCategory(false);
    }
  }

  async function findExistingCustomer(
    activeUserId: string,
    cleanPhone: string
  ) {
    const response = await fetch(
      `/api/customers?userId=${encodeURIComponent(activeUserId)}&limit=500`,
      {
        cache: "no-store",
        credentials: "include",
      }
    );

    if (!response.ok) return null;

    let data: CustomerApiResponse | Customer[] = [];

    try {
      data = await response.json();
    } catch {
      return null;
    }

    const list = Array.isArray(data)
      ? data
      : Array.isArray(data.customers)
        ? data.customers
        : Array.isArray(data.data)
          ? data.data
          : [];

    return (
      list.find(
        (customer) =>
          normalizePhone(String(customer.phone || "")) === cleanPhone &&
          customer.isActive !== false
      ) || null
    );
  }

  async function createLightCustomer(
    activeUserId: string,
    cleanName: string,
    cleanPhone: string,
    sourceType: "SELF" | "SUB_AGENT" = "SELF",
    subAgentId: string | null = null
  ) {
    const response = await fetch("/api/customers", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        userId: activeUserId,
        name: cleanName,
        phone: cleanPhone,
        sourceType,
        subAgentId: sourceType === "SUB_AGENT" ? subAgentId : null,
        isActive: true,
      }),
    });

    let data: CustomerApiResponse = {};

    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok || data.success === false) {
      throw new Error(data.message || "Unable to prepare enquiry contact.");
    }

    const directData =
      data.data && !Array.isArray(data.data)
        ? data.data
        : undefined;

    const customerId =
      data.customer?.id ||
      directData?.id;

    if (!customerId) {
      throw new Error("Customer ID was not returned by the server.");
    }

    return customerId;
  }

  async function saveEnquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const activeUserId = userId || getLoggedInUserId();

      if (!activeUserId) {
        throw new Error(
          "Agent login information not found. Please login again."
        );
      }

      const cleanName = name.trim();
      const cleanPhone = normalizePhone(phone);

      if (!cleanName) {
        throw new Error("Please enter name.");
      }

      if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
        throw new Error("Please enter a valid 10 digit mobile number.");
      }

      if (!businessType) {
        throw new Error("Please select business type.");
      }

      if (
        (leadType === "CUSTOMER" || leadType === "RENEWAL_FOLLOW_UP") &&
        renewalSourceMode === "SUB_AGENT" &&
        !selectedSubAgentId
      ) {
        throw new Error(
          "Please select the respective Sub-Agent from the dropdown."
        );
      }

      const useSubAgentSource =
        (leadType === "CUSTOMER" || leadType === "RENEWAL_FOLLOW_UP") &&
        renewalSourceMode === "SUB_AGENT" &&
        Boolean(selectedSubAgentId);

      const selectedSubAgent = useSubAgentSource
        ? subAgents.find((item) => item.id === selectedSubAgentId)
        : undefined;

      const existingCustomer = await findExistingCustomer(
        activeUserId,
        cleanPhone
      );

      const customerId =
        existingCustomer?.id ||
        (await createLightCustomer(
          activeUserId,
          cleanName,
          cleanPhone,
          useSubAgentSource ? "SUB_AGENT" : "SELF",
          useSubAgentSource ? selectedSubAgentId : null
        ));

      const marker =
        leadType === "RENEWAL_FOLLOW_UP"
          ? "[LEAD_TYPE:RENEWAL_FOLLOW_UP]"
          : leadType === "SUB_AGENT"
            ? "[LEAD_TYPE:SUB_AGENT]"
            : "[LEAD_TYPE:CUSTOMER]";

      const cleanRenewalNotes = renewalNotes.trim();
      const subAgentLabel = selectedSubAgent
        ? `${selectedSubAgent.name}${selectedSubAgent.code ? ` (${selectedSubAgent.code})` : ""}`
        : "";

      const parsedNextFollowUp =
        leadType === "RENEWAL_FOLLOW_UP" && renewalFollowUpDate
          ? new Date(renewalFollowUpDate)
          : null;

      if (
        parsedNextFollowUp &&
        Number.isNaN(parsedNextFollowUp.getTime())
      ) {
        throw new Error("Please select a valid renewal follow-up date & time.");
      }

      const nextFollowUpIso = parsedNextFollowUp
        ? parsedNextFollowUp.toISOString()
        : null;

      const sourceTag =
        leadType === "RENEWAL_FOLLOW_UP"
          ? useSubAgentSource && subAgentLabel
            ? `[RENEWAL_SOURCE:SUB_AGENT · ${subAgentLabel}]`
            : "[RENEWAL_SOURCE:DIRECT]"
          : "";

      const remarksValue =
        leadType === "RENEWAL_FOLLOW_UP"
          ? [marker, sourceTag, cleanRenewalNotes].filter(Boolean).join(" ")
          : marker;

      const requirementValue =
        leadType === "SUB_AGENT"
          ? "Sub-Agent Lead"
          : leadType === "RENEWAL_FOLLOW_UP"
            ? useSubAgentSource && subAgentLabel
              ? `Renewal Follow-up (Non-entered Case · Sub Agent: ${subAgentLabel})`
              : "Renewal Follow-up (Non-entered Case · Direct)"
            : null;

      const response = await fetch("/api/enquiries", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: activeUserId,
          customerId,
          subAgentId: useSubAgentSource ? selectedSubAgentId : null,
          businessType,
          requirement: requirementValue,
          remarks: remarksValue,
          enquiryDate: todayForInput(),
          nextFollowUpDate: nextFollowUpIso,
        }),
      });

      let data: EnquiryApiResponse = {};

      try {
        data = await response.json();
      } catch {
        data = {};
      }

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "Unable to create enquiry.");
      }

      const enquiryId =
        data.enquiry?.id ||
        data.data?.id ||
        "";

      if (leadType === "RENEWAL_FOLLOW_UP" && enquiryId) {
        const defaultFollowUpNote = useSubAgentSource && subAgentLabel
          ? `Renewal follow-up (Sub Agent: ${subAgentLabel}, non-entered policy).`
          : "Renewal follow-up added (Direct, non-entered policy).";

        await fetch("/api/follow-ups", {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId: activeUserId,
            customerId,
            enquiryId,
            comment: cleanRenewalNotes
              ? useSubAgentSource && subAgentLabel
                ? `Sub Agent: ${subAgentLabel} — ${cleanRenewalNotes}`
                : cleanRenewalNotes
              : defaultFollowUpNote,
            followUpDate: new Date().toISOString(),
            nextFollowUpDate: nextFollowUpIso,
          }),
        }).catch(() => null);
      }

      setSuccess(
        leadType === "RENEWAL_FOLLOW_UP"
          ? "Renewal follow-up saved successfully."
          : "Enquiry saved successfully."
      );

      window.setTimeout(() => {
        if (enquiryId) {
          router.push(`/enquiries/${enquiryId}`);
          return;
        }

        router.push("/enquiries");
      }, 500);
    } catch (err) {
      console.error("SAVE ENQUIRY ERROR:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to create enquiry."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 pb-24 text-slate-950">
      <div className="mx-auto max-w-xl">
        <button
          type="button"
          onClick={() => router.push("/enquiries")}
          className="mb-4 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-black text-slate-700"
        >
          ← Back to Enquiries
        </button>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <p className="text-xs font-black uppercase tracking-wider text-teal-700">
            Quick Lead Entry
          </p>

          <h1 className="mt-1 text-2xl font-black">
            New Enquiry
          </h1>

          <p className="mt-2 text-sm font-semibold text-slate-500">
            Enter only the basic lead information. More details can be added later.
          </p>

          {error && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">
              ⚠️ {error}
            </div>
          )}

          {success && (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-700">
              ✅ {success}
            </div>
          )}

          <form onSubmit={saveEnquiry} className="mt-6 space-y-5">
            <Field label="Name *">
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Customer / lead name"
                className={inputClass}
              />
            </Field>

            <Field label="Mobile Number *">
              <input
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(event) =>
                  setPhone(normalizePhone(event.target.value))
                }
                placeholder="10 digit mobile number"
                className={inputClass}
              />
            </Field>

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <label className="block text-sm font-black text-slate-800">
                  Business Type *
                </label>

                {isAgentOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCategoryCreator((prev) => !prev);
                      setCategoryError("");
                      setCategorySuccess("");
                    }}
                    className="rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-black text-teal-800 hover:bg-teal-100"
                  >
                    {showCategoryCreator ? "Close Category" : "+ Add Category"}
                  </button>
                )}
              </div>

              <select
                value={businessType}
                disabled={loadingCategories}
                onChange={(event) => {
                  const val = event.target.value;
                  if (val === "__ADD_NEW_CATEGORY__") {
                    setShowCategoryCreator(true);
                    setCategoryError("");
                    setCategorySuccess("");
                    return;
                  }
                  setBusinessType(val);
                  setCategorySuccess("");
                }}
                className={inputClass}
              >
                <option value="">Select Business Type</option>
                <option value="HEALTH">Health Insurance</option>
                <option value="MOTOR">Motor Insurance</option>
                <option value="LIFE">Life Insurance</option>
                <option value="GENERAL">General Insurance</option>
                <option value="INVESTMENT">Investment</option>
                <option value="LOAN">Loan</option>
                {customCategories.map((cat) => (
                  <option key={cat.id} value={`CUSTOM:${cat.name}`}>
                    {cat.name}
                  </option>
                ))}
                <option value="OTHER">Other</option>
                {isAgentOwner && (
                  <option value="__ADD_NEW_CATEGORY__">
                    + Add New Marketing Category...
                  </option>
                )}
              </select>

              {categorySuccess && (
                <p className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                  ✅ {categorySuccess}
                </p>
              )}

              {isAgentOwner && showCategoryCreator && (
                <div className="mt-2.5 space-y-2.5 rounded-xl border border-teal-200 bg-teal-50/60 p-3.5">
                  <p className="text-xs font-black text-teal-900">
                    Add New Marketing Category to List
                  </p>

                  {categoryError && (
                    <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700">
                      ⚠️ {categoryError}
                    </p>
                  )}

                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Travel Insurance, Mutual Fund, Credit Card"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-950 outline-none focus:border-teal-600"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={savingCategory}
                      onClick={handleSaveMarketingCategory}
                      className="rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-black text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      {savingCategory ? "Saving..." : "Save Category"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCategoryCreator(false);
                        setCategoryError("");
                      }}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="mb-2 block text-sm font-black text-slate-800">
                Lead Type *
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <LeadTypeButton
                  active={leadType === "CUSTOMER"}
                  title="Customer"
                  icon="👤"
                  onClick={() => setLeadType("CUSTOMER")}
                />

                <LeadTypeButton
                  active={leadType === "SUB_AGENT"}
                  title="Sub Agent"
                  icon="🤝"
                  onClick={() => setLeadType("SUB_AGENT")}
                />

                <LeadTypeButton
                  active={leadType === "RENEWAL_FOLLOW_UP"}
                  title="Renewal Follow-up"
                  subtitle="Non-entered policy case"
                  icon="🔄"
                  accent="orange"
                  onClick={() => setLeadType("RENEWAL_FOLLOW_UP")}
                />
              </div>

              {leadType === "CUSTOMER" && (
                <div className="mt-3 rounded-2xl border border-teal-200 bg-teal-50/50 p-4">
                  <SubAgentSourcePicker
                    userId={userId || getLoggedInUserId()}
                    sourceMode={renewalSourceMode}
                    allowAllOption={false}
                    selectedSubAgentId={selectedSubAgentId}
                    subAgents={subAgents}
                    loadingSubAgents={loadingSubAgents}
                    onSourceModeChange={setRenewalSourceMode}
                    onSubAgentSelect={(id) => setSelectedSubAgentId(id)}
                    onSubAgentCreated={(created) =>
                      setSubAgents((prev) =>
                        prev.some((item) => item.id === created.id)
                          ? prev
                          : [created, ...prev]
                      )
                    }
                    label="Customer Type *"
                    directLabel="👤 Direct Customer"
                    directDescription="The agent’s own customer."
                    subAgentLabel="🤝 Sub-Agent Customer"
                    subAgentDescription="Customer sourced through the agent’s sub-agent."
                    selectLabel={`Select Sub-Agent * (${subAgents.length})`}
                    required={true}
                  />
                </div>
              )}

              {leadType === "SUB_AGENT" && (
                <p className="mt-2 rounded-xl bg-violet-50 p-3 text-xs font-semibold text-violet-700">
                  This lead can later be converted to a Sub Agent from the enquiry page.
                </p>
              )}

              {leadType === "RENEWAL_FOLLOW_UP" && (
                <div className="mt-3 space-y-3 rounded-2xl border border-orange-200 bg-orange-50/60 p-4">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-orange-800">
                      🔄 Non-Entered Renewal Case Details
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-slate-600">
                      Choose Direct or a Sub Agent from your database, or create a new Sub Agent right here.
                    </p>
                  </div>

                  <SubAgentSourcePicker
                    userId={userId || getLoggedInUserId()}
                    sourceMode={renewalSourceMode}
                    allowAllOption={false}
                    selectedSubAgentId={selectedSubAgentId}
                    subAgents={subAgents}
                    loadingSubAgents={loadingSubAgents}
                    onSourceModeChange={setRenewalSourceMode}
                    onSubAgentSelect={(id) => setSelectedSubAgentId(id)}
                    onSubAgentCreated={(created) =>
                      setSubAgents((prev) =>
                        prev.some((item) => item.id === created.id)
                          ? prev
                          : [created, ...prev]
                      )
                    }
                    label="Renewal Source (Direct or Sub Agent) *"
                  />

                  <div>
                    <DateTimePickerField
                      id="renewal-followup-datetime"
                      label="Next Renewal Follow-up Date & Time (Optional)"
                      value={renewalFollowUpDate}
                      onChange={setRenewalFollowUpDate}
                      accent="orange"
                      headerRight={
                        renewalFollowUpDate ? (
                          <button
                            type="button"
                            onClick={() => setRenewalFollowUpDate("")}
                            className="text-xs font-bold text-rose-700 hover:underline"
                          >
                            Clear
                          </button>
                        ) : null
                      }
                    />

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {RENEWAL_FOLLOW_UP_QUICK_DATES.map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() =>
                            setRenewalFollowUpDate(buildQuickRenewalDate(opt))
                          }
                          className="rounded-lg border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-bold text-orange-800 hover:bg-orange-100"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="renewal-followup-notes"
                      className="mb-1.5 block text-xs font-black text-slate-800"
                    >
                      Existing Policy / Vehicle / Renewal Note (Optional)
                    </label>
                    <textarea
                      id="renewal-followup-notes"
                      rows={2}
                      value={renewalNotes}
                      onChange={(e) => setRenewalNotes(e.target.value)}
                      placeholder="e.g. Vehicle No., Current Insurer, Policy Expiry Date..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-950 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!canSave}
              className={`w-full rounded-xl px-5 py-3.5 font-black text-white shadow-md disabled:cursor-not-allowed disabled:opacity-50 ${
                leadType === "RENEWAL_FOLLOW_UP"
                  ? "bg-gradient-to-r from-orange-600 to-amber-600 shadow-orange-700/20 hover:from-orange-700 hover:to-amber-700"
                  : "bg-gradient-to-r from-teal-600 to-cyan-600 shadow-teal-700/20 hover:from-teal-700 hover:to-cyan-700"
              }`}
            >
              {saving
                ? "Saving..."
                : leadType === "RENEWAL_FOLLOW_UP"
                  ? "Save Renewal Follow-up"
                  : "Save Enquiry"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-950 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-black text-slate-800">
        {label}
      </label>
      {children}
    </div>
  );
}

function LeadTypeButton({
  active,
  title,
  subtitle,
  icon,
  accent = "teal",
  onClick,
}: {
  active: boolean;
  title: string;
  subtitle?: string;
  icon: string;
  accent?: "teal" | "orange";
  onClick: () => void;
}) {
  const activeStyle =
    accent === "orange"
      ? "border-orange-500 bg-orange-50 ring-2 ring-orange-100"
      : "border-teal-500 bg-teal-50 ring-2 ring-teal-100";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border p-4 text-left transition ${
        active
          ? activeStyle
          : "border-slate-200 bg-white hover:border-teal-300"
      }`}
    >
      <div className="text-2xl">{icon}</div>
      <p className="mt-2 font-black">{title}</p>
      {subtitle && (
        <p className="mt-0.5 text-[11px] font-bold text-slate-500">
          {subtitle}
        </p>
      )}
    </button>
  );
}
