/**
 * Shared helpers for grouping and labelling follow-up records by the acting user
 * (Agent direct vs Staff / Supervisor vs legacy records).
 */

export type FollowUpActorRecord = {
  id: string;
  userId?: string;
  customerId: string;
  enquiryId?: string | null;
  comment: string;
  followUpDate: string;
  nextFollowUpDate?: string | null;
  status: string;
  outcome?: string;
  actionType?: string;
  createdByType?: "AGENT" | "STAFF" | string;
  createdByStaffId?: string | null;
  createdByName?: string | null;
  createdAt?: string | null;
  createdByStaff?: {
    id: string;
    staffCode?: string | null;
    name?: string | null;
    staffRole?: string | null;
  } | null;
  customer?: {
    id?: string;
    customerId?: string | null;
    name?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
  enquiry?: {
    id: string;
    businessType?: string | null;
    businessCategory?: string | null;
    requirement?: string | null;
    remarks?: string | null;
    status?: string | null;
  } | null;
};

export type FollowUpActorInfo = {
  key: string;
  name: string;
  roleLabel: "Agent" | "Staff" | "Supervisor" | "User" | "Old Data";
  staffCode: string | null;
  isLegacy: boolean;
};

export type UserFollowUpBucket<T extends FollowUpActorRecord> = {
  actor: FollowUpActorInfo;
  items: T[];
  pendingCount: number;
  completedCount: number;
  closedCount: number;
  nextScheduledCount: number;
  latestTimestamp: number;
};

export type SimpleFollowUpStatus =
  | "PENDING"
  | "READY_FOR_POLICY"
  | "CONVERTED"
  | "LOST"
  | "CANCELLED"
  | "COMPLETED";

export function resolveSimpleFollowUpStatus(
  item: FollowUpActorRecord
): SimpleFollowUpStatus {
  const enquiryStatus = String(item.enquiry?.status || "").toUpperCase();
  const outcome = String(item.outcome || "").toUpperCase();
  const actionType = String(item.actionType || "").toUpperCase();
  const status = String(item.status || "").toUpperCase();

  if (
    enquiryStatus === "CONVERTED" ||
    outcome === "BUSINESS_CLOSED" ||
    actionType === "BUSINESS_CLOSED"
  ) {
    return "CONVERTED";
  }

  if (
    enquiryStatus === "LOST" ||
    outcome === "CASE_LOST" ||
    actionType === "CASE_LOST"
  ) {
    return "LOST";
  }

  if (
    enquiryStatus === "CANCELLED" ||
    outcome === "CANCELLED" ||
    actionType === "CANCELLED" ||
    status === "CANCELLED"
  ) {
    return "CANCELLED";
  }

  if (actionType === "READY_FOR_POLICY") {
    return "READY_FOR_POLICY";
  }

  if (status === "COMPLETED") {
    return "COMPLETED";
  }

  return "PENDING";
}

export function getSimpleFollowUpStatusMeta(status: SimpleFollowUpStatus): {
  label: string;
  badgeClass: string;
  bucket: "PENDING" | "COMPLETED" | "CLOSED";
} {
  switch (status) {
    case "CONVERTED":
      return {
        label: "Converted",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
        bucket: "COMPLETED",
      };
    case "READY_FOR_POLICY":
      return {
        label: "Ready for Policy",
        badgeClass: "border-violet-200 bg-violet-50 text-violet-800",
        bucket: "PENDING",
      };
    case "COMPLETED":
      return {
        label: "Completed",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
        bucket: "COMPLETED",
      };
    case "LOST":
      return {
        label: "Lost",
        badgeClass: "border-red-200 bg-red-50 text-red-800",
        bucket: "CLOSED",
      };
    case "CANCELLED":
      return {
        label: "Cancelled",
        badgeClass: "border-slate-300 bg-slate-100 text-slate-800",
        bucket: "CLOSED",
      };
    default:
      return {
        label: "Pending",
        badgeClass: "border-orange-200 bg-orange-50 text-orange-800",
        bucket: "PENDING",
      };
  }
}

export function getFollowUpActorInfo(
  item: FollowUpActorRecord,
  fallbackAgentName?: string
): FollowUpActorInfo {
  const createdName = item.createdByName?.trim() || "";
  const staffName = item.createdByStaff?.name?.trim() || "";
  const staffCode = item.createdByStaff?.staffCode?.trim() || null;
  const resolvedName = createdName || staffName;

  if (!resolvedName) {
    return {
      key: "legacy:previous",
      name: fallbackAgentName?.trim()
        ? `${fallbackAgentName.trim()} (Previous)`
        : "Previous record",
      roleLabel: "Old Data",
      staffCode: null,
      isLegacy: true,
    };
  }

  if (item.createdByType === "STAFF") {
    const isSupervisor =
      String(item.createdByStaff?.staffRole || "").toUpperCase() === "SUPERVISOR";
    const key = item.createdByStaffId?.trim()
      ? `staff:${item.createdByStaffId.trim()}`
      : `staff-name:${resolvedName.toLowerCase()}`;

    return {
      key,
      name: resolvedName,
      roleLabel: isSupervisor ? "Supervisor" : "Staff",
      staffCode,
      isLegacy: false,
    };
  }

  if (item.createdByType === "AGENT") {
    return {
      key: `agent:${resolvedName.toLowerCase()}`,
      name: resolvedName,
      roleLabel: "Agent",
      staffCode: null,
      isLegacy: false,
    };
  }

  return {
    key: `user:${resolvedName.toLowerCase()}`,
    name: resolvedName,
    roleLabel: "User",
    staffCode,
    isLegacy: false,
  };
}

export type RegisteredStaffMember = {
  id: string;
  staffCode?: string | null;
  name?: string | null;
  staffRole?: string | null;
  isActive?: boolean;
};

export type UserFilterOption = {
  key: string;
  name: string;
  roleLabel: FollowUpActorInfo["roleLabel"];
  staffCode: string | null;
  count: number;
  pendingCount: number;
  isActive?: boolean;
};

export function buildUserFilterOptions<T extends FollowUpActorRecord>(
  buckets: UserFollowUpBucket<T>[],
  registeredStaff: RegisteredStaffMember[],
  fallbackAgentName?: string
): UserFilterOption[] {
  const byKey = new Map<string, UserFilterOption>();
  const staffKeysByLowerName = new Map<string, string>();

  for (const bucket of buckets) {
    const option: UserFilterOption = {
      key: bucket.actor.key,
      name: bucket.actor.name,
      roleLabel: bucket.actor.roleLabel,
      staffCode: bucket.actor.staffCode,
      count: bucket.items.length,
      pendingCount: bucket.pendingCount,
      isActive: true,
    };
    byKey.set(option.key, option);

    if (bucket.actor.roleLabel === "Staff" || bucket.actor.roleLabel === "Supervisor") {
      staffKeysByLowerName.set(bucket.actor.name.trim().toLowerCase(), option.key);
    }
  }

  // Ensure the centre/agent option is always selectable even if they only appear via staff setup
  if (fallbackAgentName?.trim()) {
    const cleanAgent = fallbackAgentName.trim();
    const agentKey = `agent:${cleanAgent.toLowerCase()}`;
    if (!byKey.has(agentKey)) {
      byKey.set(agentKey, {
        key: agentKey,
        name: cleanAgent,
        roleLabel: "Agent",
        staffCode: null,
        count: 0,
        pendingCount: 0,
        isActive: true,
      });
    }
  }

  for (const staff of registeredStaff) {
    const cleanName = staff.name?.trim() || "";
    if (!cleanName) continue;

    // Skip inactive staff unless they already logged follow-ups
    const staffKey = `staff:${staff.id}`;
    const existingByNameKey = staffKeysByLowerName.get(cleanName.toLowerCase());
    if (staff.isActive === false && !byKey.has(staffKey) && !existingByNameKey) {
      continue;
    }

    if (byKey.has(staffKey)) {
      const existing = byKey.get(staffKey)!;
      existing.isActive = staff.isActive ?? true;
      if (!existing.staffCode && staff.staffCode?.trim()) {
        existing.staffCode = staff.staffCode.trim();
      }
      continue;
    }

    if (existingByNameKey && byKey.has(existingByNameKey)) {
      continue;
    }

    const isSupervisor =
      String(staff.staffRole || "").toUpperCase() === "SUPERVISOR";

    byKey.set(staffKey, {
      key: staffKey,
      name: cleanName,
      roleLabel: isSupervisor ? "Supervisor" : "Staff",
      staffCode: staff.staffCode?.trim() || null,
      count: 0,
      pendingCount: 0,
      isActive: staff.isActive ?? true,
    });
  }

  return Array.from(byKey.values()).sort((a, b) => {
    const aLegacy = a.roleLabel === "Old Data";
    const bLegacy = b.roleLabel === "Old Data";
    if (aLegacy !== bLegacy) return aLegacy ? 1 : -1;

    if (b.count !== a.count) return b.count - a.count;
    return a.name.localeCompare(b.name);
  });
}

export function doesActorMatchFilterKey(
  actor: Pick<FollowUpActorInfo, "key" | "name" | "roleLabel">,
  selectedKey: string,
  options: UserFilterOption[]
): boolean {
  if (selectedKey === "ALL") return true;
  if (actor.key === selectedKey) return true;

  const selectedOption = options.find((opt) => opt.key === selectedKey);
  if (!selectedOption) return false;

  const isStaffOption =
    selectedOption.roleLabel === "Staff" ||
    selectedOption.roleLabel === "Supervisor";
  const isStaffActor =
    actor.roleLabel === "Staff" || actor.roleLabel === "Supervisor";

  return Boolean(
    isStaffOption &&
      isStaffActor &&
      actor.name.trim().toLowerCase() ===
        selectedOption.name.trim().toLowerCase()
  );
}

export function formatUserFilterOptionLabel(opt: UserFilterOption): string {
  const codePart = opt.staffCode ? ` · ${opt.staffCode}` : "";
  return `${opt.name} · ${opt.roleLabel}${codePart} (${opt.count})`;
}

export type EnquiryStaffRef = {
  id: string;
  name?: string | null;
  staffCode?: string | null;
  staffRole?: string | null;
};

export type EnquiryOwnerFields = {
  originStaffId?: string | null;
  originSupervisorId?: string | null;
  assignedStaffId?: string | null;
  assignedSupervisorId?: string | null;
  originStaff?: EnquiryStaffRef | null;
  originSupervisor?: EnquiryStaffRef | null;
  assignedStaff?: EnquiryStaffRef | null;
  assignedSupervisor?: EnquiryStaffRef | null;
};

function staffRefToActor(
  staff: EnquiryStaffRef | null | undefined
): Pick<FollowUpActorInfo, "key" | "name" | "roleLabel"> | null {
  if (!staff?.id) return null;
  const isSupervisor = String(staff.staffRole || "").toUpperCase() === "SUPERVISOR";
  return {
    key: `staff:${staff.id}`,
    name: staff.name?.trim() || "",
    roleLabel: isSupervisor ? "Supervisor" : "Staff",
  };
}

export function doesEnquiryMatchUserFilter(
  enquiry: EnquiryOwnerFields,
  enquiryFollowUps: FollowUpActorRecord[],
  selectedKey: string,
  options: UserFilterOption[],
  fallbackAgentName?: string
): boolean {
  if (selectedKey === "ALL") return true;

  const staffRefs = [
    enquiry.originStaff,
    enquiry.assignedStaff,
    enquiry.originSupervisor,
    enquiry.assignedSupervisor,
  ];

  let hasStaffOwner = Boolean(
    enquiry.originStaffId ||
      enquiry.assignedStaffId ||
      enquiry.originSupervisorId ||
      enquiry.assignedSupervisorId
  );

  for (const ref of staffRefs) {
    const actor = staffRefToActor(ref);
    if (!actor) continue;
    hasStaffOwner = true;
    if (doesActorMatchFilterKey(actor, selectedKey, options)) {
      return true;
    }
  }

  for (const fu of enquiryFollowUps) {
    const actor = getFollowUpActorInfo(fu, fallbackAgentName);
    if (doesActorMatchFilterKey(actor, selectedKey, options)) {
      return true;
    }
  }

  // Leads with no staff ownership or staff follow-ups belong to Admin/Agent direct
  const selectedOption = options.find((opt) => opt.key === selectedKey);
  if (selectedOption?.roleLabel === "Agent" && !hasStaffOwner) {
    const hasOnlyNonStaffFollowUps = enquiryFollowUps.every((fu) => {
      const actor = getFollowUpActorInfo(fu, fallbackAgentName);
      return actor.roleLabel !== "Staff" && actor.roleLabel !== "Supervisor";
    });
    return hasOnlyNonStaffFollowUps;
  }

  return false;
}

export function countUniqueFollowUpLeads(
  items: Pick<FollowUpActorRecord, "id" | "enquiryId" | "customerId">[]
): number {
  const keys = new Set<string>();
  for (const item of items) {
    const key =
      item.enquiryId ||
      (item.customerId ? `customer:${item.customerId}` : item.id);
    if (key) keys.add(key);
  }
  return keys.size;
}

export type FollowUpDatePreset =
  | "ALL"
  | "TODAY"
  | "YESTERDAY"
  | "LAST_7_DAYS"
  | "THIS_MONTH"
  | "CUSTOM";

export type FollowUpDateField = "FOLLOW_UP_DATE" | "NEXT_FOLLOW_UP_DATE";

export type FollowUpDateRange = {
  from: string | null;
  to: string | null;
};

export const FOLLOW_UP_DATE_PRESETS: {
  value: FollowUpDatePreset;
  label: string;
}[] = [
  { value: "ALL", label: "All Dates" },
  { value: "TODAY", label: "Today" },
  { value: "YESTERDAY", label: "Yesterday" },
  { value: "LAST_7_DAYS", label: "Last 7 Days" },
  { value: "THIS_MONTH", label: "This Month" },
  { value: "CUSTOM", label: "Custom Date Range" },
];

export function getIstDateKey(value?: string | Date | null): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function shiftIstDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return utc.toISOString().slice(0, 10);
}

export function resolveFollowUpDateRange(
  preset: FollowUpDatePreset,
  customFrom?: string,
  customTo?: string,
  referenceDate: Date = new Date()
): FollowUpDateRange {
  const todayKey = getIstDateKey(referenceDate);

  switch (preset) {
    case "TODAY":
      return { from: todayKey, to: todayKey };
    case "YESTERDAY": {
      const yesterdayKey = shiftIstDateKey(todayKey, -1);
      return { from: yesterdayKey, to: yesterdayKey };
    }
    case "LAST_7_DAYS":
      return { from: shiftIstDateKey(todayKey, -6), to: todayKey };
    case "THIS_MONTH":
      return { from: `${todayKey.slice(0, 7)}-01`, to: todayKey };
    case "CUSTOM": {
      const cleanFrom = customFrom?.trim() || null;
      const cleanTo = customTo?.trim() || null;
      if (cleanFrom && cleanTo && cleanFrom > cleanTo) {
        return { from: cleanTo, to: cleanFrom };
      }
      return { from: cleanFrom, to: cleanTo };
    }
    default:
      return { from: null, to: null };
  }
}

export function getFollowUpTargetDateValue(
  item: Pick<FollowUpActorRecord, "followUpDate" | "nextFollowUpDate" | "createdAt">,
  dateField: FollowUpDateField
): string | null | undefined {
  return dateField === "NEXT_FOLLOW_UP_DATE"
    ? item.nextFollowUpDate
    : item.followUpDate || item.createdAt;
}

export function doesIstDateMatchRange(
  value: string | Date | null | undefined,
  range: FollowUpDateRange
): boolean {
  if (!range.from && !range.to) return true;
  const dateKey = getIstDateKey(value);
  if (!dateKey) return false;
  if (range.from && dateKey < range.from) return false;
  if (range.to && dateKey > range.to) return false;
  return true;
}

export function formatIstDateKeyShort(dateKey: string | null): string {
  if (!dateKey) return "";
  const parsed = new Date(`${dateKey}T12:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return dateKey;
  return parsed.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export type EnquiryLeadType =
  | "CUSTOMER"
  | "SUB_AGENT"
  | "RENEWAL_FOLLOW_UP";

export function resolveEnquiryLeadType(
  remarks?: string | null,
  requirement?: string | null,
  sourceType?: string | null
): EnquiryLeadType {
  const source = String(sourceType || "").toUpperCase();
  const marker = `${remarks || ""} ${requirement || ""}`.toUpperCase();

  if (
    marker.includes("RENEWAL_FOLLOW_UP") ||
    marker.includes("RENEWAL FOLLOW-UP") ||
    marker.includes("RENEWAL FOLLOW UP")
  ) {
    return "RENEWAL_FOLLOW_UP";
  }

  if (
    source === "SUB_AGENT" ||
    marker.includes("SUB_AGENT") ||
    marker.includes("SUB-AGENT")
  ) {
    return "SUB_AGENT";
  }

  return "CUSTOMER";
}

export function getEnquiryLeadTypeBadge(leadType: EnquiryLeadType): {
  label: string;
  badgeClass: string;
} {
  switch (leadType) {
    case "RENEWAL_FOLLOW_UP":
      return {
        label: "🔄 Renewal Follow-up",
        badgeClass: "bg-amber-100 text-amber-800",
      };
    case "SUB_AGENT":
      return {
        label: "🤝 Sub Agent Lead",
        badgeClass: "bg-violet-100 text-violet-800",
      };
    default:
      return {
        label: "👤 Customer Lead",
        badgeClass: "bg-teal-100 text-teal-800",
      };
  }
}

export function groupFollowUpsByUser<T extends FollowUpActorRecord>(
  items: T[],
  fallbackAgentName?: string
): UserFollowUpBucket<T>[] {
  const map = new Map<string, UserFollowUpBucket<T>>();

  for (const item of items) {
    const actor = getFollowUpActorInfo(item, fallbackAgentName);
    const existing = map.get(actor.key);

    const status = resolveSimpleFollowUpStatus(item);
    const meta = getSimpleFollowUpStatusMeta(status);
    const ts = new Date(item.followUpDate || item.createdAt || 0).getTime() || 0;

    const bucket: UserFollowUpBucket<T> = existing || {
      actor,
      items: [],
      pendingCount: 0,
      completedCount: 0,
      closedCount: 0,
      nextScheduledCount: 0,
      latestTimestamp: 0,
    };

    bucket.items.push(item);

    if (meta.bucket === "PENDING") {
      bucket.pendingCount += 1;
    } else if (meta.bucket === "COMPLETED") {
      bucket.completedCount += 1;
    } else {
      bucket.closedCount += 1;
    }

    if (item.nextFollowUpDate && meta.bucket === "PENDING") {
      bucket.nextScheduledCount += 1;
    }

    if (ts > bucket.latestTimestamp) {
      bucket.latestTimestamp = ts;
    }

    map.set(actor.key, bucket);
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.actor.isLegacy !== b.actor.isLegacy) {
      return a.actor.isLegacy ? 1 : -1;
    }
    if (b.pendingCount !== a.pendingCount) {
      return b.pendingCount - a.pendingCount;
    }
    if (b.items.length !== a.items.length) {
      return b.items.length - a.items.length;
    }
    return b.latestTimestamp - a.latestTimestamp;
  });
}

export type EnquiryPerformanceInput = EnquiryOwnerFields & {
  id: string;
  status?: string | null;
};

export type StaffPerformanceStat = {
  key: string;
  name: string;
  roleLabel: FollowUpActorInfo["roleLabel"];
  staffCode: string | null;
  totalEnquiries: number;
  openEnquiries: number;
  followUpEnquiries: number;
  convertedEnquiries: number;
  closedEnquiries: number;
  totalFollowUps: number;
  pendingFollowUps: number;
  completedFollowUps: number;
  closedFollowUps: number;
  conversionRate: number;
};

export function computeStaffPerformanceStats(
  scopedEnquiries: EnquiryPerformanceInput[],
  scopedFollowUps: FollowUpActorRecord[],
  userOptions: UserFilterOption[],
  fallbackAgentName?: string
): StaffPerformanceStat[] {
  const followUpsByEnquiry = new Map<string, FollowUpActorRecord[]>();
  for (const fu of scopedFollowUps) {
    if (!fu.enquiryId) continue;
    const list = followUpsByEnquiry.get(fu.enquiryId);
    if (list) {
      list.push(fu);
    } else {
      followUpsByEnquiry.set(fu.enquiryId, [fu]);
    }
  }

  const buckets = groupFollowUpsByUser(scopedFollowUps, fallbackAgentName);
  const bucketByKey = new Map<string, UserFollowUpBucket<FollowUpActorRecord>>();
  const bucketByLowerName = new Map<string, UserFollowUpBucket<FollowUpActorRecord>>();

  for (const bucket of buckets) {
    bucketByKey.set(bucket.actor.key, bucket);
    if (
      bucket.actor.roleLabel === "Staff" ||
      bucket.actor.roleLabel === "Supervisor"
    ) {
      bucketByLowerName.set(bucket.actor.name.trim().toLowerCase(), bucket);
    }
  }

  return userOptions.map((opt) => {
    const matchedBucket =
      bucketByKey.get(opt.key) ||
      (opt.roleLabel === "Staff" || opt.roleLabel === "Supervisor"
        ? bucketByLowerName.get(opt.name.trim().toLowerCase())
        : undefined);

    let openEnquiries = 0;
    let followUpEnquiries = 0;
    let convertedEnquiries = 0;
    let closedEnquiries = 0;
    let totalEnquiries = 0;

    for (const enq of scopedEnquiries) {
      const enqFollowUps = followUpsByEnquiry.get(enq.id) || [];
      if (
        !doesEnquiryMatchUserFilter(
          enq,
          enqFollowUps,
          opt.key,
          userOptions,
          fallbackAgentName
        )
      ) {
        continue;
      }

      totalEnquiries += 1;
      const status = String(enq.status || "NEW").trim().toUpperCase();
      if (status === "CONVERTED") {
        convertedEnquiries += 1;
      } else if (["FOLLOW_UP", "FOLLOWUP", "PENDING"].includes(status)) {
        followUpEnquiries += 1;
      } else if (["LOST", "CLOSED", "CANCELLED"].includes(status)) {
        closedEnquiries += 1;
      } else {
        openEnquiries += 1;
      }
    }

    const conversionRate =
      totalEnquiries > 0
        ? Math.round((convertedEnquiries / totalEnquiries) * 100)
        : 0;

    return {
      key: opt.key,
      name: opt.name,
      roleLabel: opt.roleLabel,
      staffCode: opt.staffCode,
      totalEnquiries,
      openEnquiries,
      followUpEnquiries,
      convertedEnquiries,
      closedEnquiries,
      totalFollowUps: matchedBucket ? matchedBucket.items.length : 0,
      pendingFollowUps: matchedBucket ? matchedBucket.pendingCount : 0,
      completedFollowUps: matchedBucket ? matchedBucket.completedCount : 0,
      closedFollowUps: matchedBucket ? matchedBucket.closedCount : 0,
      conversionRate,
    };
  });
}

export const FOLLOW_UP_POSITIVE_STATUS_CHIPS = [
  { label: "✅ Positive Lead", text: "Positive lead — interested in policy" },
  { label: "📄 Quote Shared", text: "Positive — quotation shared, follow up for closing" },
  { label: "👍 Ready to Proceed", text: "Positive — ready to proceed / documents expected" },
  { label: "🤝 Callback Fixed", text: "Positive — discussion done, next follow-up fixed" },
] as const;

export const FOLLOW_UP_CALL_STATUS_CHIPS = [
  { label: "📵 Customer Not Attending", text: "Customer not attending call" },
  { label: "📞 Call Not Taking", text: "Ringing, call not taking" },
  { label: "🔌 Not Reachable", text: "Phone switched off / not reachable" },
  { label: "🗣️ Callback Requested", text: "Customer busy, requested callback" },
  { label: "💬 WhatsApp Sent", text: "Call not connected, sent WhatsApp follow-up" },
] as const;

export const CASE_LOST_REASON_CHIPS = [
  "Price too high",
  "Bought outside",
  "Not answering multiple calls",
  "Not interested",
] as const;

export const CANCELLATION_REASON_CHIPS = [
  "Customer cancelled request",
  "Duplicate entry",
  "Wrong / invalid number",
  "Policy already renewed",
] as const;

export type QuickNextFollowUpPreset = {
  label: string;
  addHours?: number;
  daysOffset?: number;
  hours?: number;
  minutes?: number;
};

export const QUICK_NEXT_FOLLOW_UP_PRESETS: readonly QuickNextFollowUpPreset[] = [
  { label: "+2 Hours", addHours: 2 },
  { label: "Tomorrow 10 AM", daysOffset: 1, hours: 10, minutes: 0 },
  { label: "Tomorrow 4 PM", daysOffset: 1, hours: 16, minutes: 0 },
  { label: "+2 Days", daysOffset: 2, hours: 10, minutes: 0 },
  { label: "+1 Week", daysOffset: 7, hours: 10, minutes: 0 },
];

export function formatLocalDateTimeInput(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export function buildQuickNextFollowUpInput(
  baseValue: string,
  preset: QuickNextFollowUpPreset
): string {
  const parsed = baseValue ? new Date(baseValue) : new Date();
  const baseDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const target = new Date(baseDate.getTime());

  if (typeof preset.addHours === "number") {
    target.setHours(target.getHours() + preset.addHours);
    return formatLocalDateTimeInput(target);
  }

  target.setDate(target.getDate() + (preset.daysOffset || 0));
  if (typeof preset.hours === "number") {
    target.setHours(preset.hours, preset.minutes || 0, 0, 0);
  }
  return formatLocalDateTimeInput(target);
}

export type LocalViewerInfo = {
  isStaff: boolean;
  staffId: string;
  staffName: string;
};

export function detectLocalStaffViewer(): LocalViewerInfo {
  if (typeof window === "undefined") {
    return { isStaff: false, staffId: "", staffName: "" };
  }

  const accountType = String(localStorage.getItem("accountType") || "")
    .trim()
    .toUpperCase();

  for (const key of ["staffUser", "user", "agentUser"]) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      const parsedType = String(parsed?.accountType || "").trim().toUpperCase();
      const hasStaffMeta = Boolean(
        parsed?.staffRole ||
          parsed?.staffCode ||
          parsedType === "STAFF" ||
          accountType === "STAFF"
      );
      if (hasStaffMeta && parsed?.id) {
        return {
          isStaff: true,
          staffId: String(parsed.id || ""),
          staffName: String(parsed.name || ""),
        };
      }
    } catch {
      // Ignore malformed localStorage
    }
  }

  if (accountType === "STAFF") {
    return {
      isStaff: true,
      staffId: String(localStorage.getItem("loginId") || ""),
      staffName: String(localStorage.getItem("userName") || ""),
    };
  }

  return { isStaff: false, staffId: "", staffName: "" };
}


