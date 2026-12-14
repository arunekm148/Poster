"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import FollowUpExportBar from "@/components/FollowUpExportBar";
import EnquiryFollowUpSwitch from "@/components/EnquiryFollowUpSwitch";
import DateTimePickerField from "@/components/DateTimePickerField";
import {
  CASE_LOST_REASON_CHIPS,
  CANCELLATION_REASON_CHIPS,
  EnquiryLeadType,
  FOLLOW_UP_CALL_STATUS_CHIPS,
  FOLLOW_UP_DATE_PRESETS,
  FOLLOW_UP_POSITIVE_STATUS_CHIPS,
  FollowUpDateField,
  FollowUpDatePreset,
  RegisteredStaffMember,
  buildUserFilterOptions,
  detectLocalStaffViewer,
  doesActorMatchFilterKey,
  doesIstDateMatchRange,
  formatIstDateKeyShort,
  formatLocalDateTimeInput,
  formatUserFilterOptionLabel,
  getEnquiryLeadTypeBadge,
  getFollowUpActorInfo,
  getFollowUpTargetDateValue,
  getIstDateKey,
  groupFollowUpsByUser,
  resolveEnquiryLeadType,
  resolveFollowUpDateRange,
} from "@/lib/followUpUsers";
import {
  buildBusinessFilterOptions,
  doesRecordMatchBusinessFilter,
} from "@/lib/businessCategoryUtils";

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

type FollowUp = {
  id: string;
  userId: string;
  customerId: string;
  enquiryId?: string | null;

  comment: string;

  followUpDate: string;
  nextFollowUpDate?: string | null;

  status:
    | "PENDING"
    | "COMPLETED"
    | "CANCELLED"
    | string;

  outcome?:
    | "CONTINUE"
    | "BUSINESS_CLOSED"
    | "CASE_LOST"
    | "CANCELLED"
    | string;

  actionType?:
    | "FOLLOW_UP"
    | "CONTINUE"
    | "READY_FOR_POLICY"
    | "BUSINESS_CLOSED"
    | "CASE_LOST"
    | "CANCELLED"
    | string;

  lostReason?: string | null;
  cancellationReason?: string | null;

  createdByType?:
    | "AGENT"
    | "STAFF"
    | string;

  createdByStaffId?: string | null;
  createdByName?: string | null;

  completedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;

  createdByStaff?: {
    id: string;
    staffCode?: string | null;
    name?: string | null;
    staffRole?: string | null;
  } | null;

  customer?: {
    id: string;
    customerId?: string | null;
    name?: string | null;
    phone?: string | null;
    email?: string | null;
    sourceType?: string | null;
    subAgentId?: string | null;

    subAgent?: {
      id: string;
      code?: string | null;
      name?: string | null;
    } | null;
  } | null;

  enquiry?: {
    id: string;
    businessType?: string | null;
    businessCategory?: string | null;
    requirement?: string | null;
    remarks?: string | null;
    status?: string | null;
    enquiryDate?: string | null;
    nextFollowUpDate?: string | null;
    convertedAt?: string | null;
    closedAt?: string | null;
  } | null;
};

type Outcome =
  | "CONTINUE"
  | "READY_FOR_POLICY"
  | "BUSINESS_CLOSED"
  | "CASE_LOST"
  | "CANCELLED";

type LeadType = EnquiryLeadType;

type EffectiveStatus =
  | "PENDING"
  | "READY_FOR_POLICY"
  | "CONVERTED"
  | "LOST"
  | "CANCELLED"
  | "COMPLETED";

type FollowUpGroup = {
  key: string;

  enquiryId: string;

  customerId: string;

  items: FollowUp[];

  current: FollowUp | null;

  latest: FollowUp;

  effectiveStatus: EffectiveStatus;
};

type ApiResponse = {
  success?: boolean;
  message?: string;

  agent?: {
    id?: string;
    name?: string;
  };

  viewer?: {
    isStaff?: boolean;
    staffId?: string | null;
    staffName?: string | null;
  };

  followUps?: FollowUp[];
};

/* -------------------------------------------------------------------------- */
/* USER                                                                       */
/* -------------------------------------------------------------------------- */

function getLoggedInUserId() {
  if (
    typeof window ===
    "undefined"
  ) {
    return "";
  }

  const direct =
    localStorage.getItem(
      "userId"
    );

  if (
    direct?.trim()
  ) {
    return direct.trim();
  }

  for (
    const key of [
      "agentUser",
      "user",
    ]
  ) {
    const stored =
      localStorage.getItem(
        key
      );

    if (!stored) {
      continue;
    }

    try {
      const parsed =
        JSON.parse(
          stored
        );

      const id =
        String(
          parsed?.id ||
          parsed?.userId ||
          ""
        ).trim();

      if (id) {
        localStorage.setItem(
          "userId",
          id
        );

        return id;
      }
    } catch {
      // Ignore invalid local storage.
    }
  }

  return "";
}

/* -------------------------------------------------------------------------- */
/* DATE                                                                       */
/* -------------------------------------------------------------------------- */

function formatDate(
  value?: string | null
) {
  if (!value) {
    return "-";
  }

  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "-";
  }

  return date.toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
}

function formatDateTime(
  value?: string | null
) {
  if (!value) {
    return "-";
  }

  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "-";
  }

  return date.toLocaleString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",

      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }
  );
}

function toDateInputValue(
  value?: string | null
) {
  const date =
    value
      ? new Date(value)
      : new Date();

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "";
  }

  return [
    date.getFullYear(),

    String(
      date.getMonth() + 1
    ).padStart(
      2,
      "0"
    ),

    String(
      date.getDate()
    ).padStart(
      2,
      "0"
    ),
  ].join("-");
}

/* -------------------------------------------------------------------------- */
/* PHONE                                                                      */
/* -------------------------------------------------------------------------- */

function cleanPhone(
  phone?: string | null
) {
  const digits =
    String(
      phone || ""
    ).replace(
      /\D/g,
      ""
    );

  if (
    digits.length ===
    10
  ) {
    return `91${digits}`;
  }

  if (
    digits.startsWith(
      "91"
    ) &&
    digits.length ===
      12
  ) {
    return digits;
  }

  return digits;
}

/* -------------------------------------------------------------------------- */
/* LEAD TYPE                                                                  */
/* -------------------------------------------------------------------------- */

function getLeadType(
  item: FollowUp
): LeadType {
  return resolveEnquiryLeadType(
    item.enquiry?.remarks,
    item.enquiry?.requirement,
    item.customer?.sourceType
  );
}

/* -------------------------------------------------------------------------- */
/* TERMINAL / EFFECTIVE STATUS                                                */
/* -------------------------------------------------------------------------- */

function isTerminalAction(
  item: FollowUp
) {
  return (
    item.actionType ===
      "BUSINESS_CLOSED" ||
    item.actionType ===
      "CASE_LOST" ||
    item.actionType ===
      "CANCELLED"
  );
}

function getEffectiveStatus(
  items: FollowUp[]
): EffectiveStatus {
  if (
    items.length ===
    0
  ) {
    return "COMPLETED";
  }

  const latest =
    items[0];

  /*
   * First trust the real enquiry status.
   * This prevents an old pending row from keeping a
   * converted/lost/closed enquiry displayed as Pending.
   */

  const enquiryStatus =
    String(
      latest.enquiry?.status ||
      ""
    ).toUpperCase();

  if (
    enquiryStatus ===
    "CONVERTED"
  ) {
    return "CONVERTED";
  }

  if (
    enquiryStatus ===
    "LOST"
  ) {
    return "LOST";
  }

  if (
    enquiryStatus ===
    "CLOSED"
  ) {
    return "CANCELLED";
  }

  /*
   * Then inspect latest history action.
   */

  if (
    latest.actionType ===
    "BUSINESS_CLOSED" ||
    latest.outcome ===
    "BUSINESS_CLOSED"
  ) {
    return "CONVERTED";
  }

  if (
    latest.actionType ===
    "CASE_LOST" ||
    latest.outcome ===
    "CASE_LOST"
  ) {
    return "LOST";
  }

  if (
    latest.actionType ===
    "CANCELLED" ||
    latest.outcome ===
    "CANCELLED"
  ) {
    return "CANCELLED";
  }

  if (
    latest.actionType ===
    "READY_FOR_POLICY"
  ) {
    return "READY_FOR_POLICY";
  }

  /*
   * Only show Pending when the lead itself is still open.
   */

  if (
    enquiryStatus ===
      "NEW" ||
    enquiryStatus ===
      "FOLLOW_UP" ||
    !enquiryStatus
  ) {
    const pending =
      items.some(
        (item) =>
          item.status ===
          "PENDING"
      );

    if (pending) {
      return "PENDING";
    }
  }

  return "COMPLETED";
}

function getStatusName(
  status: EffectiveStatus
) {
  switch (status) {
    case "PENDING":
      return "Pending";

    case "READY_FOR_POLICY":
      return "Ready for Policy";

    case "CONVERTED":
      return "Converted";

    case "LOST":
      return "Lost";

    case "CANCELLED":
      return "Cancelled";

    case "COMPLETED":
      return "Completed";

    default:
      return status;
  }
}

function getStatusStyle(
  status: EffectiveStatus
) {
  switch (status) {
    case "PENDING":
      return "border-orange-200 bg-orange-50 text-orange-800";

    case "READY_FOR_POLICY":
      return "border-violet-200 bg-violet-50 text-violet-800";

    case "CONVERTED":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";

    case "COMPLETED":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";

    case "LOST":
      return "border-red-200 bg-red-50 text-red-800";

    case "CANCELLED":
      return "border-slate-300 bg-slate-100 text-slate-800";

    default:
      return "border-slate-200 bg-slate-50 text-slate-700";
  }
}

/* -------------------------------------------------------------------------- */
/* ACTION                                                                     */
/* -------------------------------------------------------------------------- */

function getActionName(
  item: FollowUp
) {
  switch (
    item.actionType
  ) {
    case "FOLLOW_UP":
      return "Follow-up Created";

    case "CONTINUE":
      return "Continue Follow-up";

    case "READY_FOR_POLICY":
      return "Ready for Policy";

    case "BUSINESS_CLOSED":
      return "Business Closed / Converted";

    case "CASE_LOST":
      return "Case Lost";

    case "CANCELLED":
      return "Cancelled";

    default:
      break;
  }

  switch (
    item.outcome
  ) {
    case "BUSINESS_CLOSED":
      return "Business Closed / Converted";

    case "CASE_LOST":
      return "Case Lost";

    case "CANCELLED":
      return "Cancelled";

    default:
      return "Follow-up";
  }
}

function getActionStyle(
  item: FollowUp
) {
  switch (
    item.actionType
  ) {
    case "READY_FOR_POLICY":
      return "bg-violet-100 text-violet-800";

    case "BUSINESS_CLOSED":
      return "bg-emerald-100 text-emerald-800";

    case "CASE_LOST":
    case "CANCELLED":
      return "bg-red-100 text-red-800";

    case "CONTINUE":
      return "bg-teal-100 text-teal-800";

    default:
      break;
  }

  switch (
    item.outcome
  ) {
    case "BUSINESS_CLOSED":
      return "bg-emerald-100 text-emerald-800";

    case "CASE_LOST":
    case "CANCELLED":
      return "bg-red-100 text-red-800";

    default:
      return "bg-slate-100 text-slate-700";
  }
}

/* -------------------------------------------------------------------------- */
/* CREATOR                                                                    */
/* -------------------------------------------------------------------------- */

function hasRealCreator(
  item: FollowUp
) {
  return Boolean(
    item.createdByName?.trim() ||
    item.createdByStaff?.name?.trim()
  );
}

function getCreatorName(
  item: FollowUp
) {
  if (
    item.createdByName
      ?.trim()
  ) {
    return item.createdByName.trim();
  }

  if (
    item.createdByStaff
      ?.name
      ?.trim()
  ) {
    return item.createdByStaff.name.trim();
  }

  /*
   * IMPORTANT:
   * Old rows were given database defaults after the
   * new columns were added. createdByType=AGENT on an
   * old row does NOT prove which person created it.
   */

  return "Previous record";
}

function getCreatorType(
  item: FollowUp
) {
  if (
    !hasRealCreator(
      item
    )
  ) {
    return "Old Data";
  }

  if (
    item.createdByType ===
    "STAFF"
  ) {
    return item.createdByStaff
      ?.staffRole ===
      "SUPERVISOR"
      ? "Supervisor"
      : "Staff";
  }

  if (
    item.createdByType ===
    "AGENT"
  ) {
    return "Agent";
  }

  return "User";
}

function getActorPrefix(
  item: FollowUp
) {
  if (
    item.actionType ===
      "BUSINESS_CLOSED" ||
    item.outcome ===
      "BUSINESS_CLOSED"
  ) {
    return "Closed by";
  }

  if (
    item.actionType ===
      "CASE_LOST" ||
    item.outcome ===
      "CASE_LOST"
  ) {
    return "Marked lost by";
  }

  if (
    item.actionType ===
      "CANCELLED" ||
    item.outcome ===
      "CANCELLED"
  ) {
    return "Cancelled by";
  }

  if (
    item.actionType ===
    "READY_FOR_POLICY"
  ) {
    return "Marked ready by";
  }

  if (
    item.actionType ===
    "CONTINUE"
  ) {
    return "Followed up by";
  }

  return "Created by";
}

/* -------------------------------------------------------------------------- */
/* PAGE                                                                       */
/* -------------------------------------------------------------------------- */

export default function FollowUpsPage() {
  const router =
    useRouter();

  const [
    userId,
    setUserId,
  ] =
    useState("");

  const [
    followUps,
    setFollowUps,
  ] =
    useState<FollowUp[]>(
      []
    );

  const [
    registeredStaff,
    setRegisteredStaff,
  ] =
    useState<
      RegisteredStaffMember[]
    >(
      []
    );

  const [
    agentName,
    setAgentName,
  ] =
    useState("");

  const [
    enquiryCount,
    setEnquiryCount,
  ] =
    useState<number | undefined>(
      undefined
    );

  const [
    viewer,
    setViewer,
  ] =
    useState(() =>
      detectLocalStaffViewer()
    );

  const [
    loading,
    setLoading,
  ] =
    useState(true);

  const [
    error,
    setError,
  ] =
    useState("");

  const [
    success,
    setSuccess,
  ] =
    useState("");

  const [
    search,
    setSearch,
  ] =
    useState("");

  const [
    selectedUserKey,
    setSelectedUserKey,
  ] =
    useState("ALL");

  const [selectedBusinessType, setSelectedBusinessType] = useState("ALL");
  const [customCategories, setCustomCategories] = useState<
    Array<{ id: string; name: string }>
  >([]);

  const [
    datePreset,
    setDatePreset,
  ] =
    useState<FollowUpDatePreset>(
      "ALL"
    );

  const [
    dateField,
    setDateField,
  ] =
    useState<FollowUpDateField>(
      "FOLLOW_UP_DATE"
    );

  const [
    customFromDate,
    setCustomFromDate,
  ] =
    useState("");

  const [
    customToDate,
    setCustomToDate,
  ] =
    useState("");

  const [
    selectedFollowUp,
    setSelectedFollowUp,
  ] =
    useState<FollowUp | null>(
      null
    );

  const [
    selectedOutcome,
    setSelectedOutcome,
  ] =
    useState<Outcome | null>(
      null
    );

  const [
    actionInitialComment,
    setActionInitialComment,
  ] =
    useState("");

  const [
    statusFilter,
    setStatusFilter,
  ] =
    useState<"ALL" | "PENDING" | "COMPLETED" | "CLOSED">(
      "ALL"
    );

  const [
    activeGroupKey,
    setActiveGroupKey,
  ] =
    useState("");

  /* ------------------------------------------------------------------------ */
  /* LOAD                                                                     */
  /* ------------------------------------------------------------------------ */

      const loadFollowUps =
    useCallback(
      async (
        id: string
      ) => {
        try {
          setLoading(true);
          setError("");

          const [followUpsResult, staffResult, enquiriesResult, categoriesResult] =
            await Promise.allSettled([
              fetch(
                `/api/follow-ups?userId=${encodeURIComponent(
                  id
                )}`,
                {
                  cache:
                    "no-store",

                  credentials:
                    "include",
                }
              ),
              fetch(
                `/api/staff?userId=${encodeURIComponent(
                  id
                )}`,
                {
                  cache:
                    "no-store",

                  credentials:
                    "include",
                }
              ),
              fetch(
                `/api/enquiries?userId=${encodeURIComponent(
                  id
                )}`,
                {
                  cache:
                    "no-store",

                  credentials:
                    "include",
                }
              ),
              fetch(
                `/api/marketing-categories?userId=${encodeURIComponent(
                  id
                )}`,
                {
                  cache:
                    "no-store",

                  credentials:
                    "include",
                }
              ),
            ]);

          if (
            followUpsResult.status !==
            "fulfilled"
          ) {
            throw new Error(
              "Unable to load follow-ups."
            );
          }

          const response =
            followUpsResult.value;

          let data:
            ApiResponse & {
              agent?: {
                name?: string | null;
              };
            } = {};

          try {
            data =
              await response.json();
          } catch {
            data = {};
          }

          if (
            !response.ok ||
            data.success ===
              false
          ) {
            throw new Error(
              data.message ||
                "Unable to load follow-ups."
            );
          }

          setAgentName(
            String(
              data.agent?.name ||
                ""
            )
          );

          if (data.viewer) {
            setViewer({
              isStaff: Boolean(data.viewer.isStaff),
              staffId: String(data.viewer.staffId || ""),
              staffName: String(data.viewer.staffName || ""),
            });
          }

          setFollowUps(
            Array.isArray(
              data.followUps
            )
              ? data.followUps
              : []
          );

          if (
            staffResult.status ===
              "fulfilled" &&
            staffResult.value.ok
          ) {
            const staffData: {
              staff?: RegisteredStaffMember[];
            } = await staffResult.value
              .json()
              .catch(() => ({}));
            setRegisteredStaff(
              Array.isArray(
                staffData.staff
              )
                ? staffData.staff
                : []
            );
          } else {
            setRegisteredStaff(
              []
            );
          }

          if (
            enquiriesResult.status ===
              "fulfilled" &&
            enquiriesResult.value.ok
          ) {
            const enqData: {
              enquiries?: unknown[];
              data?: unknown[];
            } = await enquiriesResult.value
              .json()
              .catch(() => ({}));
            const enqList = Array.isArray(enqData)
              ? enqData
              : Array.isArray(enqData.enquiries)
                ? enqData.enquiries
                : Array.isArray(enqData.data)
                  ? enqData.data
                  : [];
            setEnquiryCount(enqList.length);
          } else {
            setEnquiryCount(undefined);
          }

          if (
            categoriesResult.status === "fulfilled" &&
            categoriesResult.value.ok
          ) {
            const catData: {
              categories?: Array<{ id: string; name: string }>;
            } = await categoriesResult.value.json().catch(() => ({}));
            setCustomCategories(
              Array.isArray(catData.categories) ? catData.categories : []
            );
          } else {
            setCustomCategories([]);
          }
        } catch (
          err
        ) {
          console.error(
            "LOAD FOLLOW UPS:",
            err
          );

          setFollowUps(
            []
          );

          setError(
            err instanceof Error
              ? err.message
              : "Unable to load follow-ups."
          );
        } finally {
          setLoading(false);
        }
      },
      []
    );

  useEffect(() => {
    const id =
      getLoggedInUserId();

    if (!id) {
      setLoading(false);

      setError(
        "Logged-in user information was not found. Please login again."
      );

      return;
    }

    setUserId(id);

    void loadFollowUps(
      id
    );
  }, [
    loadFollowUps,
  ]);

  /* ------------------------------------------------------------------------ */
  /* GROUP HISTORY                                                            */
  /* ------------------------------------------------------------------------ */

  const groups =
    useMemo(
      () => {
        const map =
          new Map<
            string,
            FollowUp[]
          >();

        for (
          const item of
          followUps
        ) {
          const key =
            item.enquiryId ||
            item.enquiry?.id ||
            `${item.customerId}-${item.enquiry?.businessType || "OTHER"}`;

          const currentItems =
            map.get(key) ||
            [];

          currentItems.push(
            item
          );

          map.set(
            key,
            currentItems
          );
        }

        const result:
          FollowUpGroup[] =
          [];

        for (
          const [
            key,
            items,
          ] of map
        ) {
          const sorted =
            [
              ...items,
            ].sort(
              (
                a,
                b
              ) => {
                const aTime =
                  new Date(
                    a.createdAt ||
                    a.followUpDate
                  ).getTime();

                const bTime =
                  new Date(
                    b.createdAt ||
                    b.followUpDate
                  ).getTime();

                return (
                  bTime -
                  aTime
                );
              }
            );

          const latest =
            sorted[0];

          const effectiveStatus =
            getEffectiveStatus(
              sorted
            );

          /*
           * IMPORTANT:
           *
           * Once lead is terminal, an old pending row
           * must not become the current follow-up.
           */

          let current:
            FollowUp | null =
            null;

          if (
            effectiveStatus ===
            "PENDING"
          ) {
            current =
              sorted.find(
                (item) =>
                  item.status ===
                  "PENDING"
              ) ||
              null;
          }

          result.push({
            key,

            enquiryId:
              latest.enquiryId ||
              latest.enquiry?.id ||
              "",

            customerId:
              latest.customerId,

            items:
              sorted,

            current,

            latest,

            effectiveStatus,
          });
        }

        return result.sort(
          (
            a,
            b
          ) => {
            const rank = (status: EffectiveStatus) => {
              if (status === "PENDING" || status === "READY_FOR_POLICY") return 0;
              if (status === "CONVERTED" || status === "COMPLETED") {
                return 1;
              }
              return 2;
            };

            const aRank = rank(a.effectiveStatus);
            const bRank = rank(b.effectiveStatus);
            if (aRank !== bRank) {
              return aRank - bRank;
            }

            if (a.effectiveStatus === "PENDING") {
              const aNext = a.current?.nextFollowUpDate
                ? new Date(a.current.nextFollowUpDate).getTime()
                : Number.POSITIVE_INFINITY;
              const bNext = b.current?.nextFollowUpDate
                ? new Date(b.current.nextFollowUpDate).getTime()
                : Number.POSITIVE_INFINITY;
              if (aNext !== bNext) {
                return aNext - bNext;
              }
            }

            const aTime =
              new Date(
                a.latest.createdAt ||
                a.latest.followUpDate
              ).getTime();

            const bTime =
              new Date(
                b.latest.createdAt ||
                b.latest.followUpDate
              ).getTime();

            return (
              bTime -
              aTime
            );
          }
        );
      },
      [
        followUps,
      ]
    );

  /* ------------------------------------------------------------------------ */
  /* FILTER                                                                   */
  /* ------------------------------------------------------------------------ */

  const activeDateRange =
    useMemo(
      () =>
        resolveFollowUpDateRange(
          datePreset,
          customFromDate,
          customToDate
        ),
      [
        datePreset,
        customFromDate,
        customToDate,
      ]
    );

  const isDateFilterActive =
    datePreset !==
      "ALL" &&
    Boolean(
      activeDateRange.from ||
        activeDateRange.to
    );

  const dateScopedFollowUps =
    useMemo(() => {
      if (
        !isDateFilterActive
      ) {
        return followUps;
      }

      return followUps.filter(
        (item) =>
          doesIstDateMatchRange(
            getFollowUpTargetDateValue(
              item,
              dateField
            ),
            activeDateRange
          )
      );
    }, [
      followUps,
      isDateFilterActive,
      dateField,
      activeDateRange,
    ]);

  const userOptions =
    useMemo(
      () => {
        const buckets =
          groupFollowUpsByUser(
            dateScopedFollowUps,
            agentName
          );
        return buildUserFilterOptions(
          buckets,
          registeredStaff,
          agentName
        );
      },
      [
        dateScopedFollowUps,
        registeredStaff,
        agentName,
      ]
    );

  const businessFilterOptions = useMemo(
    () =>
      buildBusinessFilterOptions(
        groups.map((g) => ({
          businessType: g.latest.enquiry?.businessType,
          businessCategory: g.latest.enquiry?.businessCategory,
        })),
        customCategories
      ),
    [groups, customCategories]
  );

  const filteredGroups =
    useMemo(
      () => {
        const value =
          search
            .trim()
            .toLowerCase();

        return groups.filter(
          (
            group
          ) => {
            if (
              statusFilter === "PENDING" &&
              group.effectiveStatus !== "PENDING" &&
              group.effectiveStatus !== "READY_FOR_POLICY"
            ) {
              return false;
            }
            if (
              statusFilter === "COMPLETED" &&
              group.effectiveStatus !== "CONVERTED" &&
              group.effectiveStatus !== "COMPLETED"
            ) {
              return false;
            }
            if (
              statusFilter === "CLOSED" &&
              group.effectiveStatus !== "CANCELLED" &&
              group.effectiveStatus !== "LOST"
            ) {
              return false;
            }

            const itemsInRange =
              isDateFilterActive
                ? group.items.filter(
                    (
                      item
                    ) =>
                      doesIstDateMatchRange(
                        getFollowUpTargetDateValue(
                          item,
                          dateField
                        ),
                        activeDateRange
                      )
                  )
                : group.items;

            if (
              itemsInRange.length ===
              0
            ) {
              return false;
            }

            if (
              selectedUserKey !==
                "ALL" &&
              !itemsInRange.some(
                (item) =>
                  doesActorMatchFilterKey(
                    getFollowUpActorInfo(
                      item,
                      agentName
                    ),
                    selectedUserKey,
                    userOptions
                  )
              )
            ) {
              return false;
            }

            if (
              !doesRecordMatchBusinessFilter(
                group.latest.enquiry?.businessType,
                group.latest.enquiry?.businessCategory,
                selectedBusinessType
              )
            ) {
              return false;
            }

            if (!value) {
              return true;
            }

            const item =
              group.latest;

            const searchText =
              [
                item.customer
                  ?.name,

                item.customer
                  ?.phone,

                item.customer
                  ?.customerId,

                item.enquiry
                  ?.businessType,

                item.enquiry
                  ?.businessCategory,

                item.enquiry
                  ?.requirement,

                item.enquiry
                  ?.remarks,

                group.effectiveStatus,

                ...group.items.map(
                  (
                    history
                  ) =>
                    history.comment
                ),

                ...group.items.map(
                  (
                    history
                  ) =>
                    history.createdByName
                ),
              ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();

            return searchText.includes(
              value
            );
          }
        );
      },
      [
        groups,
        statusFilter,
        search,
        selectedUserKey,
        selectedBusinessType,
        isDateFilterActive,
        dateField,
        activeDateRange,
        agentName,
        userOptions,
      ]
    );

  const selectedGroup =
    filteredGroups.find((g) => g.key === activeGroupKey) ||
    filteredGroups[0] ||
    null;

  /* ------------------------------------------------------------------------ */
  /* COUNTS                                                                   */
  /* ------------------------------------------------------------------------ */

  const pendingCount =
    groups.filter(
      (group) =>
        group.effectiveStatus ===
          "PENDING" ||
        group.effectiveStatus ===
          "READY_FOR_POLICY"
    ).length;

  const completedCount =
    groups.filter(
      (group) =>
        group.effectiveStatus ===
          "CONVERTED" ||
        group.effectiveStatus ===
          "COMPLETED"
    ).length;

  const cancelledCount =
    groups.filter(
      (group) =>
        group.effectiveStatus ===
          "CANCELLED" ||
        group.effectiveStatus ===
          "LOST"
    ).length;

  /* ------------------------------------------------------------------------ */
  /* ACTION                                                                   */
  /* ------------------------------------------------------------------------ */

  function openAction(
    item: FollowUp,
    outcome: Outcome,
    initialComment = ""
  ) {
    setSelectedFollowUp(
      item
    );

    setSelectedOutcome(
      outcome
    );

    setActionInitialComment(
      initialComment
    );

    setError("");
    setSuccess("");
  }

  function closeAction() {
    setSelectedFollowUp(
      null
    );

    setSelectedOutcome(
      null
    );

    setActionInitialComment("");
  }

  /* ------------------------------------------------------------------------ */
  /* UI                                                                       */
  /* ------------------------------------------------------------------------ */

  const selectedStatusLabel =
    statusFilter === "PENDING"
      ? "Pending Only"
      : statusFilter === "COMPLETED"
        ? "Completed Only"
        : statusFilter === "CLOSED"
          ? "Closed / Lost Only"
          : "All Status";

  return (
    <main className="min-h-screen bg-slate-100/70 px-3 py-2 text-slate-950 sm:px-5 lg:flex lg:h-screen lg:flex-col lg:overflow-hidden lg:py-3">

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4 lg:min-h-0">

        {/* TOP BAR (SINGLE ROW) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={viewer.isStaff ? "/staff/dashboard" : "/dashboard"}
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-black text-white transition hover:bg-slate-800"
            >
              ← Dashboard
            </Link>

            <div className="flex items-baseline gap-2">
              <h1 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
                Follow-ups
              </h1>
              <span className="hidden text-xs font-black uppercase tracking-wider text-orange-700 lg:inline">
                {viewer.isStaff ? "My Follow-ups Only" : "Sales Management"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <EnquiryFollowUpSwitch
              activeTab="FOLLOW_UPS"
              enquiryCount={!loading ? enquiryCount : undefined}
              followUpCount={!loading ? groups.length : undefined}
            />

            <Link
              href="/enquiries/add?leadType=RENEWAL_FOLLOW_UP"
              className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-black text-amber-900 transition hover:bg-amber-100 sm:text-sm"
            >
              🔄 + Renewal
            </Link>

            <Link
              href="/enquiries/add"
              className="rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 px-3.5 py-2 text-xs font-black text-white shadow-xs transition hover:from-teal-700 hover:to-cyan-700 sm:text-sm"
            >
              + New Enquiry
            </Link>
          </div>

        </div>

        {/* ALERTS */}
        {success && (
          <div className="mt-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-bold text-emerald-800">
            ✅ {success}
          </div>
        )}

        {error && (
          <div className="mt-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2 text-sm font-bold text-red-800">
            ⚠️ {error}
          </div>
        )}

        {/* COMPACT SEARCH + STAFF + DATE + INLINE EXPORT BAR */}
        <div className="mt-2.5 space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5">

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={
                viewer.isStaff
                  ? "Search customer, mobile, or remark..."
                  : "Search customer, mobile, remark, staff..."
              }
              className="min-w-[200px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 sm:text-base"
            />

            {viewer.isStaff ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-black text-blue-800 sm:text-sm">
                🔒 My Follow-ups Only{viewer.staffName ? ` (${viewer.staffName})` : ""}
              </span>
            ) : (
              <select
                aria-label="Filter follow-ups by user or staff"
                value={selectedUserKey}
                onChange={(event) => setSelectedUserKey(event.target.value)}
                disabled={loading}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-orange-500 disabled:bg-slate-50"
              >
                <option value="ALL">
                  All Users / Staff ({dateScopedFollowUps.length})
                </option>
                {userOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {formatUserFilterOptionLabel(opt)}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter follow-ups by Business Type"
              value={selectedBusinessType}
              onChange={(event) => setSelectedBusinessType(event.target.value)}
              disabled={loading}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-teal-500 disabled:bg-slate-50"
            >
              <option value="ALL">
                All Business Types ({groups.length})
              </option>
              {businessFilterOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({opt.count})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter follow-ups by date"
              value={datePreset}
              onChange={(event) => {
                const nextPreset = event.target.value as FollowUpDatePreset;
                setDatePreset(nextPreset);
                if (nextPreset === "CUSTOM" && !customFromDate && !customToDate) {
                  const todayKey = getIstDateKey(new Date());
                  setCustomFromDate(todayKey);
                  setCustomToDate(todayKey);
                }
              }}
              disabled={loading}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-orange-500 disabled:bg-slate-50"
            >
              {FOLLOW_UP_DATE_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>

            {!loading && !viewer.isStaff && (
              <FollowUpExportBar
                inline
                items={dateScopedFollowUps.filter((item) => {
                  if (
                    !doesRecordMatchBusinessFilter(
                      item.enquiry?.businessType,
                      item.enquiry?.businessCategory,
                      selectedBusinessType
                    )
                  ) {
                    return false;
                  }
                  const value = search.trim().toLowerCase();
                  if (!value) return true;
                  return [
                    item.customer?.name,
                    item.customer?.phone,
                    item.customer?.customerId,
                    item.enquiry?.businessType,
                    item.enquiry?.businessCategory,
                    item.comment,
                    item.createdByName,
                    item.createdByStaff?.name,
                  ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                    .includes(value);
                })}
                userOptions={userOptions}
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
                statusLabel={selectedStatusLabel}
                baseFileName="agentsindia-followups-register"
              />
            )}
          </div>

          {datePreset !== "ALL" && (
            <div className="grid gap-2.5 rounded-xl border border-orange-200 bg-orange-50/60 p-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-600">
                  Check Date By
                </label>
                <select
                  aria-label="Date field mode"
                  value={dateField}
                  onChange={(e) => setDateField(e.target.value as FollowUpDateField)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-orange-500"
                >
                  <option value="FOLLOW_UP_DATE">Follow-up Date (Activity)</option>
                  <option value="NEXT_FOLLOW_UP_DATE">Next Follow-up Date (Due)</option>
                </select>
              </div>

              {datePreset === "CUSTOM" ? (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-600">
                      From Date
                    </label>
                    <input
                      type="date"
                      value={customFromDate}
                      style={{ colorScheme: "light" }}
                      onChange={(e) => setCustomFromDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-600">
                      To Date
                    </label>
                    <input
                      type="date"
                      value={customToDate}
                      style={{ colorScheme: "light" }}
                      onChange={(e) => setCustomToDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-orange-500"
                    />
                  </div>
                </>
              ) : (
                <div className="flex items-end justify-between gap-2 sm:col-span-2">
                  <p className="rounded-lg border border-orange-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700">
                    Range:{" "}
                    <span className="font-black text-slate-900">
                      {activeDateRange.from === activeDateRange.to
                        ? formatIstDateKeyShort(activeDateRange.from)
                        : `${formatIstDateKeyShort(
                            activeDateRange.from
                          )} – ${formatIstDateKeyShort(activeDateRange.to)}`}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedUserKey("ALL");
                      setDatePreset("ALL");
                      setDateField("FOLLOW_UP_DATE");
                      setCustomFromDate("");
                      setCustomToDate("");
                      setStatusFilter("ALL");
                    }}
                    className="rounded-lg border border-orange-200 bg-white px-3 py-1.5 text-xs font-black text-orange-700 hover:bg-orange-100"
                  >
                    Reset Filters
                  </button>
                </div>
              )}
            </div>
          )}

        </div>

        {/* LOADING */}
        {loading && (
          <div className="mt-3 flex flex-1 flex-col items-center justify-center rounded-2xl border bg-slate-50 p-10 text-center">
            <div className="text-4xl">⏳</div>
            <p className="mt-3 text-base font-bold text-slate-600">
              Loading follow-up history...
            </p>
          </div>
        )}

        {/* MASTER-DETAIL ORDERED WORKSPACE */}
        {!loading && (
          <div className="mt-2.5 grid flex-1 gap-3.5 lg:min-h-0 lg:grid-cols-[380px_minmax(0,1fr)]">

            {/* LEFT QUEUE: STATUS TABS + CLEAN 2-LINE ORDERED FOLLOW-UP ROWS */}
            <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:min-h-0">
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-slate-200 bg-slate-50/90 px-2.5 py-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { key: "ALL", label: "All", count: groups.length, activeClass: "bg-slate-900 text-white" },
                      { key: "PENDING", label: "Pending", count: pendingCount, activeClass: "bg-orange-600 text-white" },
                      { key: "COMPLETED", label: "Done", count: completedCount, activeClass: "bg-emerald-600 text-white" },
                      { key: "CLOSED", label: "Lost", count: cancelledCount, activeClass: "bg-rose-600 text-white" },
                    ] as const
                  ).map((tab) => {
                    const active = statusFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStatusFilter(tab.key)}
                        className={`rounded-lg px-2 py-1 text-xs font-black transition ${
                          active
                            ? `${tab.activeClass} shadow-xs`
                            : "text-slate-600 hover:bg-slate-200/70"
                        }`}
                      >
                        {tab.label} ({tab.count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {filteredGroups.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
                  <div className="text-3xl">📞</div>
                  <p className="mt-2 text-base font-black text-slate-900">No Follow-ups Found</p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-500">
                    Try another status tab or clear search.
                  </p>
                </div>
              ) : (
                <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
                  {filteredGroups.map((group, idx) => {
                    const latest = group.latest;
                    const current = group.current;
                    const isSelected = selectedGroup?.key === group.key;
                    const phone = latest.customer?.phone || "";
                    const businessType = latest.enquiry?.businessCategory || latest.enquiry?.businessType || "-";
                    const leadType = getLeadType(latest);

                    return (
                      <button
                        key={group.key}
                        type="button"
                        onClick={() => setActiveGroupKey(group.key)}
                        className={`w-full px-3 py-2.5 text-left transition ${
                          isSelected
                            ? "border-l-4 border-l-orange-500 bg-orange-50/70"
                            : "border-l-4 border-l-transparent bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="text-xs font-black text-slate-400">
                              #{idx + 1}
                            </span>
                            <span className="truncate text-sm font-black text-slate-950 sm:text-base">
                              {latest.customer?.name || "Customer"}
                            </span>
                            {leadType === "RENEWAL_FOLLOW_UP" && (
                              <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-800">
                                Renewal
                              </span>
                            )}
                          </div>

                          <span
                            className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-black ${getStatusStyle(
                              group.effectiveStatus
                            )}`}
                          >
                            {getStatusName(group.effectiveStatus)}
                          </span>
                        </div>

                        <div className="mt-1 flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                          <span className="truncate">
                            {phone ? `${phone} · ` : ""}{businessType}
                            {latest.comment ? ` · ${latest.comment}` : ""}
                          </span>
                          <span className="shrink-0 font-bold text-slate-700">
                            {group.effectiveStatus === "PENDING" && current?.nextFollowUpDate
                              ? formatDate(current.nextFollowUpDate)
                              : `${group.items.length} note${group.items.length === 1 ? "" : "s"}`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* RIGHT DETAIL PANE: SELECTED LEAD + ORDERED HISTORY + ACTIONS */}
            {!selectedGroup ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <p className="text-base font-black text-slate-700">No follow-up lead selected</p>
                <p className="mt-1 text-sm font-semibold text-slate-500">
                  Switch status filter or clear search to view leads.
                </p>
              </div>
            ) : (() => {
              const latest = selectedGroup.latest;
              const current = selectedGroup.current;
              const phone = latest.customer?.phone || "";
              const whatsapp = cleanPhone(phone);
              const leadType = getLeadType(latest);
              const leadBadge = getEnquiryLeadTypeBadge(leadType);
              const businessType = latest.enquiry?.businessCategory || latest.enquiry?.businessType || "-";
              const closedHistory = selectedGroup.items.find((item) =>
                isTerminalAction(item)
              );

              return (
                <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:min-h-0">

                  {/* COMPACT WIDE LEAD HEADER + INLINE ACTIONS */}
                  <div className="shrink-0 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="text-lg font-black text-slate-950 sm:text-xl">
                            {latest.customer?.name || "Customer"}
                          </h2>
                          {latest.customer?.customerId && (
                            <span className="rounded-md bg-teal-100 px-2 py-0.5 text-xs font-black text-teal-800">
                              {latest.customer.customerId}
                            </span>
                          )}
                          <span className={`rounded-md px-2 py-0.5 text-xs font-black ${leadBadge.badgeClass}`}>
                            {leadBadge.label}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-black ${getStatusStyle(
                              selectedGroup.effectiveStatus
                            )}`}
                          >
                            {getStatusName(selectedGroup.effectiveStatus)}
                          </span>
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-bold text-slate-600 sm:text-sm">
                          {phone && <span>📱 {phone}</span>}
                          <span>🛡️ {businessType}</span>
                          {latest.customer?.subAgent?.name && (
                            <span className="text-amber-800">
                              🤝 {latest.customer.subAgent.code} - {latest.customer.subAgent.name}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {phone && (
                          <a
                            href={`tel:${phone}`}
                            className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-black text-emerald-800 transition hover:bg-emerald-50"
                          >
                            📞 Call
                          </a>
                        )}
                        {whatsapp && (
                          <a
                            href={`https://wa.me/${whatsapp}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-black text-white transition hover:bg-emerald-700"
                          >
                            WhatsApp
                          </a>
                        )}
                        {selectedGroup.enquiryId && (
                          <>
                            <Link
                              href={`/enquiries/${selectedGroup.enquiryId}`}
                              className="rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1.5 text-xs font-black text-teal-800 transition hover:bg-teal-100"
                            >
                              👁 View
                            </Link>
                            <Link
                              href={`/enquiries/${selectedGroup.enquiryId}/edit`}
                              className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-black text-amber-800 transition hover:bg-amber-100"
                            >
                              ✏️ Edit
                            </Link>
                          </>
                        )}
                      </div>
                    </div>

                    {/* NEXT DUE OR TERMINAL STATUS BANNER */}
                    {selectedGroup.effectiveStatus === "PENDING" && current?.nextFollowUpDate && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1">
                        <span className="text-xs font-black uppercase tracking-wide text-orange-700">
                          Next Scheduled Follow-up
                        </span>
                        <span className="text-xs font-black text-orange-950 sm:text-sm">
                          📅 {formatDate(current.nextFollowUpDate)}
                        </span>
                      </div>
                    )}

                    {closedHistory && selectedGroup.effectiveStatus !== "PENDING" && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs">
                        <span className="font-black text-slate-700">
                          {getActorPrefix(closedHistory)}:
                        </span>
                        <span className="font-black text-slate-950">
                          {getCreatorName(closedHistory)}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-black text-slate-600">
                          {getCreatorType(closedHistory)}
                        </span>
                        <span className="font-bold text-slate-500">
                          {formatDateTime(
                            closedHistory.createdAt ||
                              closedHistory.completedAt ||
                              closedHistory.followUpDate
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* ORDERED FOLLOW-UP HISTORY TIMELINE (SCROLLABLE INSIDE DETAIL PANE) */}
                  <div className="flex flex-1 flex-col overflow-hidden p-3 lg:min-h-0">
                    <div className="mb-1.5 flex shrink-0 items-center justify-between">
                      <p className="text-xs font-black uppercase tracking-wider text-slate-600 sm:text-sm">
                        Follow-up History ({selectedGroup.items.length} record{selectedGroup.items.length === 1 ? "" : "s"})
                      </p>
                      {selectedGroup.enquiryId && selectedGroup.customerId && (
                        <Link
                          href={`/follow-ups/add?enquiryId=${encodeURIComponent(
                            selectedGroup.enquiryId
                          )}&customerId=${encodeURIComponent(
                            selectedGroup.customerId
                          )}&name=${encodeURIComponent(
                            latest.customer?.name || ""
                          )}&phone=${encodeURIComponent(
                            phone
                          )}&businessType=${encodeURIComponent(businessType)}`}
                          className="rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-black text-orange-800 transition hover:bg-orange-100"
                        >
                          + Add Full Entry
                        </Link>
                      )}
                    </div>

                    <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                      {selectedGroup.items.map((history, index) => (
                        <div
                          key={history.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-black uppercase text-slate-500">
                                {getActorPrefix(history)}:
                              </span>
                              <span className="text-sm font-black text-slate-900 sm:text-base">
                                {getCreatorName(history)}
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                                  !hasRealCreator(history)
                                    ? "bg-slate-100 text-slate-600"
                                    : history.createdByType === "STAFF"
                                      ? "bg-violet-100 text-violet-800"
                                      : "bg-teal-100 text-teal-800"
                                }`}
                              >
                                {getCreatorType(history)}
                              </span>
                              <span className="text-xs font-bold text-slate-500">
                                {formatDateTime(history.createdAt || history.followUpDate)}
                              </span>
                              {index === 0 && (
                                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800">
                                  Latest
                                </span>
                              )}
                            </div>

                            <span
                              className={`rounded-lg px-2.5 py-0.5 text-xs font-black ${getActionStyle(
                                history
                              )}`}
                            >
                              {getActionName(history)}
                            </span>
                          </div>

                          <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-white px-3 py-2 text-sm font-semibold leading-snug text-slate-800 sm:text-base">
                            {history.comment}
                          </p>

                          <div className="mt-1.5 flex flex-wrap gap-4 text-xs font-bold text-slate-500">
                            <span>
                              Follow-up: {formatDateTime(history.followUpDate)}
                            </span>
                            {history.nextFollowUpDate && (
                              <span className="text-orange-700">
                                Next: {formatDateTime(history.nextFollowUpDate)}
                              </span>
                            )}
                            {history.completedAt && (
                              <span className="text-emerald-700">
                                Completed: {formatDateTime(history.completedAt)}
                              </span>
                            )}
                          </div>

                          {history.lostReason && (
                            <div className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2 text-xs font-bold text-red-800 sm:text-sm">
                              Lost Reason: {history.lostReason}
                            </div>
                          )}

                          {history.cancellationReason && (
                            <div className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2 text-xs font-bold text-red-800 sm:text-sm">
                              Cancellation Reason: {history.cancellationReason}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* STICKY UPDATE FOLLOW-UP ACTION FOOTER */}
                  {(selectedGroup.effectiveStatus === "PENDING" ||
                    selectedGroup.effectiveStatus === "READY_FOR_POLICY") &&
                    (current || latest) && (() => {
                      const actionTarget = current || latest;
                      return (
                    <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-3.5 py-2.5">
                      <p className="mb-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500">
                        Update Follow-up Outcome
                      </p>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
                        <button
                          type="button"
                          onClick={() =>
                            openAction(
                              actionTarget,
                              "CONTINUE",
                              "Customer not attending call — call not reachable"
                            )
                          }
                          className="rounded-xl bg-amber-100 px-2 py-2 text-xs font-black text-amber-900 transition hover:bg-amber-200"
                          title="Log unreachable / not-attending call and pick next follow-up date"
                        >
                          📵 Not Attending
                        </button>

                        <button
                          type="button"
                          onClick={() => openAction(actionTarget, "CONTINUE")}
                          className="rounded-xl bg-teal-100 px-2 py-2 text-xs font-black text-teal-800 transition hover:bg-teal-200"
                        >
                          📅 Next Follow-up
                        </button>

                        {leadType === "CUSTOMER" ? (
                          <button
                            type="button"
                            onClick={() => openAction(actionTarget, "READY_FOR_POLICY")}
                            className="rounded-xl bg-violet-100 px-2 py-2 text-xs font-black text-violet-800 transition hover:bg-violet-200"
                          >
                            📄 Ready Policy
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const params = new URLSearchParams({
                                conversion: "1",
                                followUpId: actionTarget.id,
                                enquiryId: actionTarget.enquiryId || "",
                                name: actionTarget.customer?.name || "",
                                phone: actionTarget.customer?.phone || "",
                                businessType: actionTarget.enquiry?.businessType || "",
                              });
                              router.push(`/sub-agents/add?${params.toString()}`);
                            }}
                            className="rounded-xl bg-violet-100 px-2 py-2 text-xs font-black text-violet-800 transition hover:bg-violet-200"
                          >
                            🤝 Sub Agent
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openAction(actionTarget, "BUSINESS_CLOSED")}
                          className="rounded-xl bg-emerald-100 px-2 py-2 text-xs font-black text-emerald-800 transition hover:bg-emerald-200"
                        >
                          ✅ Closed
                        </button>

                        <button
                          type="button"
                          onClick={() => openAction(actionTarget, "CASE_LOST")}
                          className="rounded-xl bg-red-100 px-2 py-2 text-xs font-black text-red-800 transition hover:bg-red-200"
                        >
                          ❌ Case Lost
                        </button>

                        <button
                          type="button"
                          onClick={() => openAction(actionTarget, "CANCELLED")}
                          className="rounded-xl bg-slate-200 px-2 py-2 text-xs font-black text-slate-800 transition hover:bg-slate-300"
                        >
                          🚫 Cancel
                        </button>
                      </div>
                    </div>
                      );
                    })()}

                </section>
              );
            })()}

          </div>
        )}

      </div>

      {/* MODAL */}

      {selectedFollowUp &&
        selectedOutcome && (
          <ActionModal
            followUp={
              selectedFollowUp
            }
            outcome={
              selectedOutcome
            }
            initialComment={
              actionInitialComment
            }
            userId={
              userId
            }
            onClose={
              closeAction
            }
            onSaved={async (
              message
            ) => {
              closeAction();

              setSuccess(
                message
              );

              await loadFollowUps(
                userId
              );

              window.scrollTo({
                top: 0,
                behavior:
                  "smooth",
              });
            }}
            onError={
              setError
            }
          />
        )}

    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* MODAL                                                                      */
/* -------------------------------------------------------------------------- */

function ActionModal({
  followUp,
  outcome: initialOutcome,
  initialComment = "",
  userId,
  onClose,
  onSaved,
  onError,
}: {
  followUp: FollowUp;
  outcome: Outcome;
  initialComment?: string;
  userId: string;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const router = useRouter();

  const [activeOutcome, setActiveOutcome] = useState<Outcome>(initialOutcome);
  const [comment, setComment] = useState(initialComment);
  const [followUpDate, setFollowUpDate] = useState(() =>
    formatLocalDateTimeInput(new Date())
  );
  const [nextDate, setNextDate] = useState("");
  const [lostReason, setLostReason] = useState("");
  const [cancellationReason, setCancellationReason] = useState("");
  const [modalError, setModalError] = useState("");
  const [saving, setSaving] = useState(false);

  const leadType = getLeadType(followUp);

  useEffect(() => {
    setActiveOutcome(initialOutcome);
    setComment(initialComment);
    setModalError("");
  }, [initialOutcome, initialComment, followUp.id]);

  function applyCallChip(text: string) {
    setComment((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return text;
      if (trimmed.toLowerCase().includes(text.toLowerCase())) return prev;
      return `${text} — ${trimmed}`;
    });
    setModalError("");
  }

  async function save() {
    const cleanComment = comment.trim();

    if (activeOutcome === "CONTINUE" && !cleanComment) {
      setModalError("Please enter follow-up remarks or click a call status chip.");
      return;
    }

    if (activeOutcome === "CASE_LOST" && !lostReason.trim()) {
      setModalError("Please enter the case lost reason.");
      return;
    }

    if (activeOutcome === "CANCELLED" && !cancellationReason.trim()) {
      setModalError("Please enter the cancellation reason.");
      return;
    }

    const derivedComment =
      cleanComment ||
      (activeOutcome === "CASE_LOST"
        ? `Case lost: ${lostReason.trim()}`
        : activeOutcome === "CANCELLED"
          ? `Cancelled: ${cancellationReason.trim()}`
          : activeOutcome === "READY_FOR_POLICY"
            ? "Marked Ready for Policy"
            : "Business closed / Converted");

    const parsedActionDate = followUpDate ? new Date(followUpDate) : new Date();
    const actionIso = !Number.isNaN(parsedActionDate.getTime())
      ? parsedActionDate.toISOString()
      : new Date().toISOString();

    let nextIso: string | undefined;
    if (activeOutcome === "CONTINUE" && nextDate) {
      const parsedNext = new Date(nextDate);
      if (Number.isNaN(parsedNext.getTime())) {
        setModalError("Please select a valid next follow-up date & time.");
        return;
      }
      nextIso = parsedNext.toISOString();
    }

    try {
      setSaving(true);
      setModalError("");
      onError("");

      const response = await fetch("/api/follow-ups", {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: followUp.id,
          userId,
          outcome: activeOutcome,
          comment: derivedComment,
          followUpDate: actionIso,
          ...(nextIso ? { nextFollowUpDate: nextIso } : {}),
          ...(activeOutcome === "CASE_LOST"
            ? { lostReason: lostReason.trim() }
            : {}),
          ...(activeOutcome === "CANCELLED"
            ? { cancellationReason: cancellationReason.trim() }
            : {}),
        }),
      });

      let data: {
        success?: boolean;
        message?: string;
        customerId?: string;
        enquiryId?: string;
        readyForPolicy?: boolean;
      } = {};

      try {
        data = await response.json();
      } catch {
        data = {};
      }

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "Unable to update follow-up.");
      }

      if (activeOutcome === "READY_FOR_POLICY" && data.customerId) {
        router.push(`/policies/add?customerId=${encodeURIComponent(data.customerId)}`);
        return;
      }

      if (
        activeOutcome === "BUSINESS_CLOSED" &&
        leadType === "CUSTOMER" &&
        data.customerId
      ) {
        router.push(`/policies/add?customerId=${encodeURIComponent(data.customerId)}`);
        return;
      }

      await onSaved(data.message || "Follow-up updated successfully.");
    } catch (err) {
      console.error("SAVE FOLLOW UP:", err);
      const msg = err instanceof Error ? err.message : "Unable to update follow-up.";
      setModalError(msg);
      onError(msg);
    } finally {
      setSaving(false);
    }
  }

  const outcomeOptions: Array<{
    key: Outcome;
    label: string;
    activeClass: string;
  }> = [
    {
      key: "CONTINUE",
      label: "📅 Next Follow-up",
      activeClass: "bg-teal-600 text-white",
    },
    ...(leadType === "CUSTOMER"
      ? [
          {
            key: "READY_FOR_POLICY" as Outcome,
            label: "📄 Ready Policy",
            activeClass: "bg-violet-600 text-white",
          },
        ]
      : []),
    {
      key: "BUSINESS_CLOSED",
      label: "✅ Business Closed",
      activeClass: "bg-emerald-600 text-white",
    },
    {
      key: "CASE_LOST",
      label: "❌ Case Lost",
      activeClass: "bg-rose-600 text-white",
    },
    {
      key: "CANCELLED",
      label: "🚫 Cancel",
      activeClass: "bg-slate-800 text-white",
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[1px]">

      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">

        {/* COMPACT HEADER + OUTCOME SWITCHER */}
        <div className="shrink-0 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="text-xs font-black uppercase tracking-wider text-teal-700">
                New History Entry
              </span>
              <h2 className="text-lg font-black text-slate-950 sm:text-xl">
                {followUp.customer?.name || "Customer"}
              </h2>
              {followUp.customer?.phone && (
                <span className="text-xs font-bold text-slate-500">
                  📱 {followUp.customer.phone}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm font-black text-slate-600 hover:bg-slate-100"
              aria-label="Close modal"
            >
              ✕
            </button>
          </div>

          <div className="mt-2 flex flex-wrap gap-1">
            {outcomeOptions.map((opt) => {
              const isSelected = activeOutcome === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setActiveOutcome(opt.key);
                    setModalError("");
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-black transition ${
                    isSelected
                      ? `${opt.activeClass} shadow-xs`
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* BODY */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">

          {modalError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 sm:text-sm">
              ⚠️ {modalError}
            </div>
          )}

          {/* COMPACT PREVIOUS REMARK */}
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-2">
            <span className="text-[11px] font-black uppercase text-teal-700">
              Previous:
            </span>
            <span className="line-clamp-1 flex-1 text-xs font-semibold text-teal-950 sm:text-sm">
              {followUp.comment}
            </span>
            <span className="text-[11px] font-bold text-teal-700">
              (Unchanged)
            </span>
          </div>

          {/* CONTINUE / CALLBACK: POSITIVE + CALL STATUS CHIPS + REMARKS + NEXT FOLLOW-UP ONLY */}
          {activeOutcome === "CONTINUE" && (
            <>
              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-black text-slate-900 sm:text-base">
                    Follow-up Remarks *
                  </label>
                  <span className="text-[11px] font-bold text-slate-500">
                    1-click status:
                  </span>
                </div>

                <div className="mb-1.5 flex flex-wrap gap-1">
                  {FOLLOW_UP_POSITIVE_STATUS_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => applyCallChip(chip.text)}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
                    >
                      {chip.label}
                    </button>
                  ))}
                  {FOLLOW_UP_CALL_STATUS_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => applyCallChip(chip.text)}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  value={comment}
                  onChange={(event) => {
                    setComment(event.target.value);
                    setModalError("");
                  }}
                  placeholder="Positive lead, quotation shared, customer not attending, or notes..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold text-slate-950 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 sm:text-base"
                />
              </div>

              <DateTimePickerField
                id="modal-next-datetime"
                label="Next Follow-up Date & Time (Optional)"
                value={nextDate}
                onChange={(val) => {
                  setNextDate(val);
                  setModalError("");
                }}
                min={followUpDate || undefined}
                accent="orange"
                onDemandButtonLabel="📅 + Select Next Follow-up Date & Time"
                headerRight={
                  nextDate ? (
                    <button
                      type="button"
                      onClick={() => setNextDate("")}
                      className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-black text-rose-700 hover:bg-rose-100"
                    >
                      Clear
                    </button>
                  ) : null
                }
                helperText={`Follow-up logged at: ${formatDateTime(
                  followUpDate
                )} (Auto Now)`}
              />
            </>
          )}

          {/* READY / BUSINESS CLOSED: COMPACT BANNER + OPTIONAL NOTE + DATE */}
          {(activeOutcome === "READY_FOR_POLICY" || activeOutcome === "BUSINESS_CLOSED") && (
            <>
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-sm font-semibold ${
                  activeOutcome === "READY_FOR_POLICY"
                    ? "border-violet-200 bg-violet-50 text-violet-800"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800"
                }`}
              >
                {activeOutcome === "READY_FOR_POLICY"
                  ? "📄 Enquiry will be saved as Ready for Policy, then Add Policy opens."
                  : "✅ Enquiry will be marked Converted and saved permanently in history."}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-black text-slate-800">
                    Closing Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder="Optional note..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-950 outline-none focus:border-teal-500"
                  />
                </div>

                <DateTimePickerField
                  id="modal-action-datetime-close"
                  label="Follow-up Date & Time"
                  value={followUpDate}
                  onChange={setFollowUpDate}
                  accent="teal"
                />
              </div>
            </>
          )}

          {/* CASE LOST: ONLY REASON + DATE (NO FORCED FOLLOW-UP REMARKS) */}
          {activeOutcome === "CASE_LOST" && (
            <div className="space-y-3">
              <div className="rounded-xl border border-red-200 bg-red-50/60 p-3">
                <label className="block text-sm font-black text-red-800">
                  Case Lost Reason *
                </label>

                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CASE_LOST_REASON_CHIPS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => {
                        setLostReason(reason);
                        setModalError("");
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                        lostReason === reason
                          ? "border-red-600 bg-red-600 text-white"
                          : "border-red-200 bg-white text-red-800 hover:bg-red-100"
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  value={lostReason}
                  onChange={(event) => {
                    setLostReason(event.target.value);
                    setModalError("");
                  }}
                  placeholder="Enter why this case was lost..."
                  className="mt-2 w-full rounded-xl border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-slate-950 outline-none focus:border-red-500"
                />
              </div>

              <DateTimePickerField
                id="modal-action-datetime-lost"
                label="Lost Date & Time"
                value={followUpDate}
                onChange={setFollowUpDate}
                accent="teal"
              />
            </div>
          )}

          {/* CANCEL WITH REASON: ONLY REASON + DATE */}
          {activeOutcome === "CANCELLED" && (
            <div className="space-y-3">
              <div className="rounded-xl border border-red-200 bg-red-50/60 p-3">
                <label className="block text-sm font-black text-red-800">
                  Cancellation Reason *
                </label>

                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CANCELLATION_REASON_CHIPS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => {
                        setCancellationReason(reason);
                        setModalError("");
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                        cancellationReason === reason
                          ? "border-red-600 bg-red-600 text-white"
                          : "border-red-200 bg-white text-red-800 hover:bg-red-100"
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  value={cancellationReason}
                  onChange={(event) => {
                    setCancellationReason(event.target.value);
                    setModalError("");
                  }}
                  placeholder="Enter reason for cancelling..."
                  className="mt-2 w-full rounded-xl border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-slate-950 outline-none focus:border-red-500"
                />
              </div>

              <DateTimePickerField
                id="modal-action-datetime-cancel"
                label="Cancellation Date & Time"
                value={followUpDate}
                onChange={setFollowUpDate}
                accent="teal"
              />
            </div>
          )}

        </div>

        {/* STICKY FOOTER */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-slate-300 bg-white px-5 py-2 text-sm font-black text-slate-700 hover:bg-slate-100 sm:text-base"
          >
            Back
          </button>

          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className={`flex-1 rounded-xl px-5 py-2 text-sm font-black text-white shadow-sm transition disabled:opacity-50 sm:text-base ${
              activeOutcome === "CASE_LOST" || activeOutcome === "CANCELLED"
                ? "bg-rose-600 hover:bg-rose-700"
                : activeOutcome === "BUSINESS_CLOSED"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700"
            }`}
          >
            {saving
              ? "Saving..."
              : activeOutcome === "CASE_LOST"
                ? "Save Case Lost"
                : activeOutcome === "CANCELLED"
                  ? "Save Cancellation"
                  : activeOutcome === "BUSINESS_CLOSED"
                    ? "Confirm Business Closed"
                    : "Save Follow-up History"}
          </button>
        </div>

      </div>

    </div>
  );
}