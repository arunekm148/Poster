"use client";

import {
  FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import Link from "next/link";

import {
  useRouter,
  useSearchParams,
} from "next/navigation";

import DateTimePickerField from "@/components/DateTimePickerField";
import {
  FOLLOW_UP_CALL_STATUS_CHIPS,
  FOLLOW_UP_POSITIVE_STATUS_CHIPS,
} from "@/lib/followUpUsers";

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

type FollowUpHistoryItem = {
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

  createdByType?:
    | "AGENT"
    | "STAFF"
    | string;

  createdByName?: string | null;

  createdByStaffId?: string | null;

  createdAt?: string | null;
  updatedAt?: string | null;
  completedAt?: string | null;

  lostReason?: string | null;
  cancellationReason?: string | null;

  customer?: {
    id: string;
    customerId?: string | null;
    name?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;

  enquiry?: {
    id: string;
    businessType?: string | null;
    requirement?: string | null;
    remarks?: string | null;
    status?: string | null;
    enquiryDate?: string | null;
    nextFollowUpDate?: string | null;
  } | null;
};

type ApiResponse = {
  success?: boolean;
  message?: string;

  agent?: {
    id?: string;
    name?: string;
  };

  followUps?: FollowUpHistoryItem[];

  followUp?: FollowUpHistoryItem;
};

/* -------------------------------------------------------------------------- */
/* LOGIN                                                                      */
/* -------------------------------------------------------------------------- */

function getLoggedInUserId(): string {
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
      // Ignore invalid local storage data
    }
  }

  return "";
}

/* -------------------------------------------------------------------------- */
/* DATE                                                                       */
/* -------------------------------------------------------------------------- */

function formatDateTimeInput(
  date: Date
): string {
  const year =
    date.getFullYear();

  const month =
    String(
      date.getMonth() +
      1
    ).padStart(
      2,
      "0"
    );

  const day =
    String(
      date.getDate()
    ).padStart(
      2,
      "0"
    );

  const hours =
    String(
      date.getHours()
    ).padStart(
      2,
      "0"
    );

  const minutes =
    String(
      date.getMinutes()
    ).padStart(
      2,
      "0"
    );

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function nowForDateTimeInput(): string {
  return formatDateTimeInput(
    new Date()
  );
}

type NextFollowUpPreset = {
  label: string;
  daysOffset?: number;
  hours?: number;
  minutes?: number;
  addHours?: number;
};

const NEXT_FOLLOW_UP_PRESETS: NextFollowUpPreset[] =
  [
    {
      label: "+2 Hours",
      addHours: 2,
    },
    {
      label: "Tomorrow 10 AM",
      daysOffset: 1,
      hours: 10,
      minutes: 0,
    },
    {
      label: "Tomorrow 4 PM",
      daysOffset: 1,
      hours: 16,
      minutes: 0,
    },
    {
      label: "+2 Days 10 AM",
      daysOffset: 2,
      hours: 10,
      minutes: 0,
    },
    {
      label: "+1 Week",
      daysOffset: 7,
      hours: 10,
      minutes: 0,
    },
  ];

function buildNextFollowUpValue(
  baseValue: string,
  preset: NextFollowUpPreset
): string {
  const parsedBase =
    baseValue
      ? new Date(
          baseValue
        )
      : new Date();

  const baseDate =
    Number.isNaN(
      parsedBase.getTime()
    )
      ? new Date()
      : parsedBase;

  const target =
    new Date(
      baseDate.getTime()
    );

  if (
    typeof preset.addHours ===
    "number"
  ) {
    target.setHours(
      target.getHours() +
      preset.addHours
    );

    return formatDateTimeInput(
      target
    );
  }

  target.setDate(
    target.getDate() +
    (preset.daysOffset || 0)
  );

  if (
    typeof preset.hours ===
    "number"
  ) {
    target.setHours(
      preset.hours,
      preset.minutes || 0,
      0,
      0
    );
  }

  return formatDateTimeInput(
    target
  );
}

function formatDateTime(
  value?: string | null
) {
  if (!value) {
    return "-";
  }

  const date =
    new Date(
      value
    );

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
      day:
        "2-digit",

      month:
        "short",

      year:
        "numeric",

      hour:
        "2-digit",

      minute:
        "2-digit",

      hour12:
        true,
    }
  );
}

/* -------------------------------------------------------------------------- */
/* LABELS                                                                     */
/* -------------------------------------------------------------------------- */

function getActionLabel(
  item: FollowUpHistoryItem
) {
  switch (
    item.actionType
  ) {
    case "FOLLOW_UP":
      return "Follow-up";

    case "CONTINUE":
      return "Continue";

    case "READY_FOR_POLICY":
      return "Ready for Policy";

    case "BUSINESS_CLOSED":
      return "Business Closed";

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
      return "Business Closed";

    case "CASE_LOST":
      return "Case Lost";

    case "CANCELLED":
      return "Cancelled";

    default:
      return "Follow-up";
  }
}

function getCreatorName(
  item: FollowUpHistoryItem,
  agentName: string
) {
  if (
    item.createdByName
      ?.trim()
  ) {
    return item.createdByName.trim();
  }

  if (
    item.createdByType ===
    "AGENT" &&
    agentName
  ) {
    return agentName;
  }

  return "Previous record";
}

function getCreatorRole(
  item: FollowUpHistoryItem
) {
  if (
    item.createdByType ===
    "STAFF"
  ) {
    return "Staff";
  }

  if (
    item.createdByType ===
    "AGENT"
  ) {
    return "Agent";
  }

  return "Old Data";
}

/* -------------------------------------------------------------------------- */
/* PAGE                                                                       */
/* -------------------------------------------------------------------------- */

export default function AddFollowUpPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="font-bold text-slate-500">
            Loading follow-up...
          </p>
        </main>
      }
    >
      <AddFollowUpContent />
    </Suspense>
  );
}

/* -------------------------------------------------------------------------- */
/* CONTENT                                                                    */
/* -------------------------------------------------------------------------- */

function AddFollowUpContent() {
  const router =
    useRouter();

  const searchParams =
    useSearchParams();

  const enquiryId =
    String(
      searchParams.get(
        "enquiryId"
      ) ||
      ""
    ).trim();

  const customerId =
    String(
      searchParams.get(
        "customerId"
      ) ||
      ""
    ).trim();

  const customerName =
    String(
      searchParams.get(
        "name"
      ) ||
      "Customer"
    ).trim();

  const customerPhone =
    String(
      searchParams.get(
        "phone"
      ) ||
      ""
    ).trim();

  const businessType =
    String(
      searchParams.get(
        "businessType"
      ) ||
      ""
    ).trim();

  /* ------------------------------------------------------------------------ */
  /* STATE                                                                    */
  /* ------------------------------------------------------------------------ */

  const [
    userId,
    setUserId,
  ] =
    useState(
      ""
    );

  const [
    agentName,
    setAgentName,
  ] =
    useState(
      ""
    );

  const [
    history,
    setHistory,
  ] =
    useState<
      FollowUpHistoryItem[]
    >(
      []
    );

  const [
    loadingHistory,
    setLoadingHistory,
  ] =
    useState(
      true
    );

  const [
    comment,
    setComment,
  ] =
    useState(
      ""
    );

  const [
    followUpDate,
    setFollowUpDate,
  ] =
    useState(
      nowForDateTimeInput()
    );

  const [
    nextFollowUpDate,
    setNextFollowUpDate,
  ] =
    useState(
      ""
    );

  const [
    saving,
    setSaving,
  ] =
    useState(
      false
    );

  const [
    error,
    setError,
  ] =
    useState(
      ""
    );

  const [
    success,
    setSuccess,
  ] =
    useState(
      ""
    );

  /* ------------------------------------------------------------------------ */
  /* HISTORY                                                                  */
  /* ------------------------------------------------------------------------ */

  const loadHistory =
    useCallback(
      async (
        activeUserId: string
      ) => {
        if (
          !activeUserId ||
          !enquiryId
        ) {
          setLoadingHistory(
            false
          );

          return;
        }

        try {
          setLoadingHistory(
            true
          );

          const response =
            await fetch(
              `/api/follow-ups?userId=${encodeURIComponent(
                activeUserId
              )}&enquiryId=${encodeURIComponent(
                enquiryId
              )}`,
              {
                cache:
                  "no-store",

                credentials:
                  "include",
              }
            );

          const data:
            ApiResponse =
            await response
              .json()
              .catch(
                () => ({})
              );

          if (
            !response.ok ||
            data.success ===
              false
          ) {
            throw new Error(
              data.message ||
              "Unable to load follow-up history."
            );
          }

          setAgentName(
            String(
              data.agent?.name ||
              ""
            )
          );

          setHistory(
            Array.isArray(
              data.followUps
            )
              ? data.followUps
              : []
          );
        } catch (
          err
        ) {
          console.error(
            "LOAD FOLLOW-UP HISTORY ERROR:",
            err
          );

          setHistory(
            []
          );

          setError(
            err instanceof Error
              ? err.message
              : "Unable to load follow-up history."
          );
        } finally {
          setLoadingHistory(
            false
          );
        }
      },
      [
        enquiryId,
      ]
    );

  /* ------------------------------------------------------------------------ */
  /* INITIAL LOAD                                                             */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    const activeUserId =
      getLoggedInUserId();

    if (
      !activeUserId
    ) {
      setLoadingHistory(
        false
      );

      setError(
        "Agent login information not found. Please login again."
      );

      return;
    }

    setUserId(
      activeUserId
    );

    if (
      !enquiryId ||
      !customerId
    ) {
      setLoadingHistory(
        false
      );

      setError(
        "Enquiry information is missing. Please open Add Follow-up from the Enquiries page."
      );

      return;
    }

    void loadHistory(
      activeUserId
    );
  }, [
    enquiryId,
    customerId,
    loadHistory,
  ]);

  /* ------------------------------------------------------------------------ */
  /* ENQUIRY / LEAD COMMENT                                                   */
  /* ------------------------------------------------------------------------ */

  const enquiryComment =
    useMemo(
      () => {
        const first =
          history.find(
            (
              item
            ) =>
              item.enquiry
                ?.remarks
                ?.trim() ||
              item.enquiry
                ?.requirement
                ?.trim()
          );

        if (!first) {
          return "";
        }

        const remarks =
          String(
            first.enquiry
              ?.remarks ||
            ""
          ).trim();

        const requirement =
          String(
            first.enquiry
              ?.requirement ||
            ""
          ).trim();

        if (
          remarks &&
          requirement
        ) {
          return `${requirement}\n${remarks}`;
        }

        return (
          remarks ||
          requirement
        );
      },
      [
        history,
      ]
    );

  /* ------------------------------------------------------------------------ */
  /* SAVE                                                                     */
  /* ------------------------------------------------------------------------ */

  async function saveFollowUp(
    event:
      FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) {
      return;
    }

    setError(
      ""
    );

    setSuccess(
      ""
    );

    const activeUserId =
      userId ||
      getLoggedInUserId();

    if (
      !activeUserId
    ) {
      setError(
        "Agent login information not found."
      );

      return;
    }

    if (
      !customerId
    ) {
      setError(
        "Customer information is missing."
      );

      return;
    }

    if (
      !enquiryId
    ) {
      setError(
        "Enquiry information is missing."
      );

      return;
    }

    if (
      !comment.trim()
    ) {
      setError(
        "Please enter follow-up remarks."
      );

      return;
    }

    if (
      !followUpDate
    ) {
      setError(
        "Please select follow-up date and time."
      );

      return;
    }

    const currentFollowUp =
      new Date(
        followUpDate
      );

    if (
      Number.isNaN(
        currentFollowUp.getTime()
      )
    ) {
      setError(
        "Please select a valid follow-up date & time."
      );

      return;
    }

    let nextFollowUp:
      | Date
      | null =
      null;

    if (
      nextFollowUpDate
    ) {
      nextFollowUp =
        new Date(
          nextFollowUpDate
        );

      if (
        Number.isNaN(
          nextFollowUp.getTime()
        )
      ) {
        setError(
          "Please select a valid next follow-up date & time."
        );

        return;
      }

      if (
        nextFollowUp <=
        currentFollowUp
      ) {
        setError(
          "Next follow-up time must be after the current follow-up time."
        );

        return;
      }
    }

    try {
      setSaving(
        true
      );

      const response =
        await fetch(
          "/api/follow-ups",
          {
            method:
              "POST",

            credentials:
              "include",

            headers: {
              "Content-Type":
                "application/json",
            },

            body:
              JSON.stringify({
                userId:
                  activeUserId,

                customerId,

                enquiryId,

                comment:
                  comment.trim(),

                followUpDate:
                  currentFollowUp.toISOString(),

                nextFollowUpDate:
                  nextFollowUp
                    ? nextFollowUp.toISOString()
                    : null,
              }),
          }
        );

      const data:
        ApiResponse =
        await response
          .json()
          .catch(
            () => ({})
          );

      if (
        !response.ok ||
        data.success ===
          false
      ) {
        throw new Error(
          data.message ||
          `Unable to save follow-up. Server returned ${response.status}.`
        );
      }

      setSuccess(
        data.message ||
        "Follow-up saved successfully."
      );

      /*
       * Keep user on this page so they can immediately
       * see the new comment added to the history.
       */

      setComment(
        ""
      );

      setFollowUpDate(
        nowForDateTimeInput()
      );

      setNextFollowUpDate(
        ""
      );

      await loadHistory(
        activeUserId
      );

      window.scrollTo({
        top:
          0,

        behavior:
          "smooth",
      });
    } catch (
      err
    ) {
      console.error(
        "SAVE FOLLOW-UP ERROR:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Unable to save follow-up."
      );
    } finally {
      setSaving(
        false
      );
    }
  }

  /* ------------------------------------------------------------------------ */
  /* RETURN                                                                   */
  /* ------------------------------------------------------------------------ */

  return (
    <main className="min-h-screen bg-slate-100/70 px-3 py-2 text-slate-950 sm:px-5 lg:flex lg:h-screen lg:flex-col lg:overflow-hidden lg:py-3">

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col lg:min-h-0">

        <div className="flex flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4 lg:min-h-0">

          {/* COMPACT TOP BAR */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="rounded-md bg-orange-100 px-2.5 py-0.5 text-xs font-black uppercase tracking-wider text-orange-800">
                Sales Follow-up
              </span>
              <h1 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
                Add Follow-up
              </h1>
              <span className="hidden text-sm font-semibold text-slate-500 md:inline">
                Record discussion &amp; schedule next step
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={
                  enquiryId
                    ? `/enquiries/${enquiryId}`
                    : "/enquiries"
                }
                className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-sm font-black text-white transition hover:bg-slate-800 sm:text-base"
              >
                ← Enquiry
              </Link>

              <Link
                href="/follow-ups"
                className="rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-1.5 text-sm font-black text-orange-800 transition hover:bg-orange-100 sm:text-base"
              >
                Follow-ups
              </Link>
            </div>
          </div>

          {/* ALERTS */}
          {error && (
            <div className="mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-bold text-red-700 sm:text-base">
              ⚠️ {error}
            </div>
          )}

          {success && (
            <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-bold text-emerald-700 sm:text-base">
              ✅ {success}
            </div>
          )}

          {/* MASTER-DETAIL SPLIT VIEWPORT */}
          <div className="mt-3 grid flex-1 gap-3.5 lg:min-h-0 lg:grid-cols-12">

            {/* LEFT PANE: CUSTOMER CONTEXT & SCROLLABLE TIMELINE */}
            <div className="flex flex-col gap-2.5 lg:col-span-5 lg:min-h-0">

              {/* CUSTOMER CARD */}
              <div className="shrink-0 rounded-xl border border-teal-200 bg-teal-50/80 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-wider text-teal-700">
                      Enquiry Customer
                    </p>
                    <h2 className="text-xl font-black leading-tight text-teal-950 sm:text-2xl">
                      {customerName}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {customerPhone && (
                      <span className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-sm font-black text-teal-900">
                        📱 {customerPhone}
                      </span>
                    )}
                    {businessType && (
                      <span className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-black uppercase text-white">
                        🛡️ {businessType}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* LEAD COMMENT */}
              <div className="shrink-0 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-amber-800">
                  Lead / Enquiry Comment
                </p>
                {enquiryComment ? (
                  <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-sm font-semibold leading-snug text-amber-950 sm:text-base">
                    {enquiryComment}
                  </p>
                ) : (
                  <p className="mt-0.5 text-sm font-semibold text-amber-800 sm:text-base">
                    No enquiry comment available.
                  </p>
                )}
              </div>

              {/* HISTORY TIMELINE (INTERNALLY SCROLLABLE) */}
              <div className="flex flex-1 flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-3 lg:min-h-0">
                <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                  <p className="text-xs font-black uppercase tracking-wide text-slate-700 sm:text-sm">
                    Previous Follow-up History
                  </p>
                  {!loadingHistory && (
                    <span className="rounded-md bg-white px-2.5 py-0.5 text-xs font-black text-slate-700 ring-1 ring-slate-200 sm:text-sm">
                      {history.length} record{history.length === 1 ? "" : "s"}
                    </span>
                  )}
                </div>

                {loadingHistory && (
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm font-bold text-slate-500 sm:text-base">
                    Loading previous follow-ups...
                  </div>
                )}

                {!loadingHistory && history.length === 0 && (
                  <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-4 py-4 text-center text-sm font-semibold text-slate-500 sm:text-base">
                    No previous follow-up yet. Your entry on the right will be the first record.
                  </div>
                )}

                {!loadingHistory && history.length > 0 && (
                  <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                    {history.map((item, index) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-slate-900 sm:text-base">
                              {getCreatorName(item, agentName)}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                                item.createdByType === "STAFF"
                                  ? "bg-violet-100 text-violet-800"
                                  : item.createdByType === "AGENT"
                                    ? "bg-teal-100 text-teal-800"
                                    : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {getCreatorRole(item)}
                            </span>
                            {index === 0 && (
                              <span className="rounded-md bg-orange-100 px-2 py-0.5 text-[11px] font-black text-orange-800">
                                Latest
                              </span>
                            )}
                          </div>

                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-black text-slate-700">
                            {getActionLabel(item)}
                          </span>
                        </div>

                        <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-slate-50 px-2.5 py-1.5 text-sm font-semibold leading-snug text-slate-800 sm:text-base">
                          {item.comment}
                        </p>

                        <div className="mt-1.5 flex flex-wrap gap-3 text-xs font-bold text-slate-500">
                          <span>
                            Follow-up: {formatDateTime(item.followUpDate)}
                          </span>
                          {item.nextFollowUpDate && (
                            <span className="text-orange-700">
                              Next: {formatDateTime(item.nextFollowUpDate)}
                            </span>
                          )}
                        </div>

                        {item.lostReason && (
                          <div className="mt-1.5 rounded-lg border border-red-200 bg-red-50 p-2 text-xs font-bold text-red-800 sm:text-sm">
                            Lost Reason: {item.lostReason}
                          </div>
                        )}

                        {item.cancellationReason && (
                          <div className="mt-1.5 rounded-lg border border-red-200 bg-red-50 p-2 text-xs font-bold text-red-800 sm:text-sm">
                            Cancellation Reason: {item.cancellationReason}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* RIGHT PANE: ADD NEW FOLLOW-UP ACTION FORM */}
            <form
              onSubmit={saveFollowUp}
              className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 lg:col-span-7 lg:min-h-0"
            >
              <div className="space-y-2.5">
                {/* SECTION HEADER */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-orange-100 px-2.5 py-0.5 text-xs font-black uppercase tracking-wide text-orange-800">
                      New Entry
                    </span>
                    <h3 className="text-lg font-black text-slate-950 sm:text-xl">
                      Add New Follow-up
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-slate-500 sm:text-sm">
                    Previous history stays intact
                  </span>
                </div>

                {/* REMARKS + QUICK POSITIVE / CALL STATUS */}
                <div>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="follow-up-remarks"
                      className="block text-sm font-black text-slate-800 sm:text-base"
                    >
                      New Follow-up Remarks *
                    </label>
                    <span className="text-[11px] font-bold text-slate-500">
                      Select positive lead or call status:
                    </span>
                  </div>

                  <div className="mb-1.5 flex flex-wrap gap-1">
                    {FOLLOW_UP_POSITIVE_STATUS_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() =>
                          setComment((prev) => {
                            const trimmed = prev.trim();
                            if (!trimmed) return chip.text;
                            if (trimmed.toLowerCase().includes(chip.text.toLowerCase())) {
                              return prev;
                            }
                            return `${chip.text} — ${trimmed}`;
                          })
                        }
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
                      >
                        {chip.label}
                      </button>
                    ))}
                    {FOLLOW_UP_CALL_STATUS_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() =>
                          setComment((prev) => {
                            const trimmed = prev.trim();
                            if (!trimmed) return chip.text;
                            if (trimmed.toLowerCase().includes(chip.text.toLowerCase())) {
                              return prev;
                            }
                            return `${chip.text} — ${trimmed}`;
                          })
                        }
                        className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  <textarea
                    id="follow-up-remarks"
                    rows={2}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder="Positive lead, quotation shared, customer not attending, or notes..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-semibold text-slate-950 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 lg:h-[64px]"
                  />
                </div>

                {/* NEXT FOLLOW-UP ONLY SELECTION (ACTION TIME RECORDED AUTOMATICALLY AT NOW) */}
                <div>
                  <DateTimePickerField
                    id="next-follow-up-datetime"
                    label="Next Follow-up Date & Time (Optional)"
                    value={nextFollowUpDate}
                    onChange={setNextFollowUpDate}
                    min={followUpDate || undefined}
                    accent="orange"
                    onDemandButtonLabel="📅 + Select Next Follow-up Date & Time"
                    headerRight={
                      nextFollowUpDate ? (
                        <button
                          type="button"
                          onClick={() => setNextFollowUpDate("")}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-black text-rose-700 transition hover:bg-rose-100 sm:text-sm"
                        >
                          Clear
                        </button>
                      ) : null
                    }
                  />
                </div>
              </div>

              {/* STICKY ACTION FOOTER */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 sm:flex-nowrap">
                <p className="min-w-0 truncate text-xs font-semibold text-slate-600 sm:text-sm">
                  {nextFollowUpDate ? (
                    <span>
                      Next:{" "}
                      <span className="font-black text-orange-700">
                        {formatDateTime(nextFollowUpDate)}
                      </span>
                    </span>
                  ) : (
                    <span>
                      Logged now ({formatDateTime(followUpDate)}) · Next follow-up optional
                    </span>
                  )}
                </p>

                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={
                      enquiryId
                        ? `/enquiries/${enquiryId}`
                        : "/enquiries"
                    }
                    className="rounded-xl border border-slate-300 bg-white px-5 py-2 text-base font-black text-slate-700 transition hover:bg-slate-100"
                  >
                    Cancel
                  </Link>

                  <button
                    type="submit"
                    disabled={saving || !enquiryId || !customerId}
                    className="rounded-xl bg-orange-600 px-6 py-2 text-base font-black text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save Follow-up"}
                  </button>
                </div>
              </div>
            </form>

          </div>

        </div>

      </div>

    </main>
  );
}