"use client";

import { ReactNode, useEffect, useMemo, useState } from "react";

export interface DateTimePickerFieldProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  required?: boolean;
  placeholder?: string;
  accent?: "orange" | "teal";
  headerRight?: ReactNode;
  helperText?: string;
  onDemandButtonLabel?: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const HOURS_12 = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"] as const;
const MINUTES_ALL = Array.from({ length: 60 }, (_, idx) => String(idx).padStart(2, "0"));
const QUICK_MINUTES = ["00", "15", "30", "45"] as const;
const QUICK_TIMES = [
  { label: "09:30 AM", hour24: 9, minute: 30 },
  { label: "10:00 AM", hour24: 10, minute: 0 },
  { label: "11:30 AM", hour24: 11, minute: 30 },
  { label: "02:30 PM", hour24: 14, minute: 30 },
  { label: "04:00 PM", hour24: 16, minute: 0 },
  { label: "05:30 PM", hour24: 17, minute: 30 },
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toDatePart(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function getDefaultDraftSource(value: string, min?: string): string {
  if (value && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return value;
  }
  if (min && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(min)) {
    const base = new Date(min);
    if (!Number.isNaN(base.getTime())) {
      base.setHours(base.getHours() + 1, 0, 0, 0);
      return `${toDatePart(base)}T${pad2(base.getHours())}:${pad2(base.getMinutes())}`;
    }
  }
  const now = new Date();
  return `${toDatePart(now)}T${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

function parseDateTimeParts(raw: string): {
  datePart: string;
  hour12: string;
  minute: string;
  period: "AM" | "PM";
  viewYear: number;
  viewMonth: number;
} {
  const [dateSegment = "", timeSegment = "09:00"] = raw.split("T");
  const [yStr, mStr, dStr] = dateSegment.split("-");
  const now = new Date();
  const year = Number(yStr) || now.getFullYear();
  const month = Number(mStr) || now.getMonth() + 1;
  const day = Number(dStr) || now.getDate();

  const [hhStr, mmStr] = timeSegment.split(":");
  const hour24 = Number(hhStr);
  const safeHour24 = Number.isFinite(hour24) && hour24 >= 0 && hour24 <= 23 ? hour24 : 9;
  const minuteNum = Number(mmStr);
  const safeMinute = Number.isFinite(minuteNum) && minuteNum >= 0 && minuteNum <= 59 ? minuteNum : 0;

  const period: "AM" | "PM" = safeHour24 >= 12 ? "PM" : "AM";
  const h12 = safeHour24 % 12 === 0 ? 12 : safeHour24 % 12;

  return {
    datePart: `${year}-${pad2(month)}-${pad2(day)}`,
    hour12: pad2(h12),
    minute: pad2(safeMinute),
    period,
    viewYear: year,
    viewMonth: month - 1,
  };
}

function buildValueFromParts(
  datePart: string,
  hour12: string,
  minute: string,
  period: "AM" | "PM"
): string {
  const hNum = Number(hour12) || 12;
  let hour24 = hNum % 12;
  if (period === "PM") hour24 += 12;
  return `${datePart}T${pad2(hour24)}:${minute}`;
}

export function formatReadableDateTime(raw: string): string {
  if (!raw) return "";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export default function DateTimePickerField({
  id,
  label,
  value,
  onChange,
  min,
  required = false,
  placeholder = "Click to select date & time",
  accent = "orange",
  headerRight,
  helperText,
  onDemandButtonLabel,
}: DateTimePickerFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [confirmedValue, setConfirmedValue] = useState<string>("");

  const [draftDate, setDraftDate] = useState<string>("");
  const [draftHour12, setDraftHour12] = useState<string>("09");
  const [draftMinute, setDraftMinute] = useState<string>("00");
  const [draftPeriod, setDraftPeriod] = useState<"AM" | "PM">("AM");
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());
  const [errorMsg, setErrorMsg] = useState<string>("");

  const minDatePart = useMemo(() => (min ? min.split("T")[0] : ""), [min]);

  const openPicker = () => {
    const source = getDefaultDraftSource(value, min);
    const parsed = parseDateTimeParts(source);
    setDraftDate(parsed.datePart);
    setDraftHour12(parsed.hour12);
    setDraftMinute(parsed.minute);
    setDraftPeriod(parsed.period);
    setViewYear(parsed.viewYear);
    setViewMonth(parsed.viewMonth);
    setErrorMsg("");
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ dateStr: string; day: number } | null> = [];

    for (let i = 0; i < firstDayOfMonth; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        dateStr: `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`,
        day,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const draftCombined = useMemo(() => {
    if (!draftDate) return "";
    return buildValueFromParts(draftDate, draftHour12, draftMinute, draftPeriod);
  }, [draftDate, draftHour12, draftMinute, draftPeriod]);

  const todayDateStr = useMemo(() => toDatePart(new Date()), []);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const applyQuickTime = (hour24: number, minute: number) => {
    const period: "AM" | "PM" = hour24 >= 12 ? "PM" : "AM";
    const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    setDraftHour12(pad2(h12));
    setDraftMinute(pad2(minute));
    setDraftPeriod(period);
    setErrorMsg("");
  };

  const handleJumpToday = () => {
    const today = new Date();
    const todayStr = toDatePart(today);
    setDraftDate(todayStr);
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setErrorMsg("");
  };

  const handleJumpTomorrow = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = toDatePart(tomorrow);
    setDraftDate(tomorrowStr);
    setViewYear(tomorrow.getFullYear());
    setViewMonth(tomorrow.getMonth());
    setErrorMsg("");
  };

  const handleConfirm = () => {
    if (!draftDate) {
      setErrorMsg("Please select a date first.");
      return;
    }
    const candidate = buildValueFromParts(draftDate, draftHour12, draftMinute, draftPeriod);
    if (min && candidate < min) {
      setErrorMsg(`Selected date & time must be on or after ${formatReadableDateTime(min)}.`);
      return;
    }
    onChange(candidate);
    setConfirmedValue(candidate);
    setErrorMsg("");
    setIsOpen(false);
  };

  const accentFocusBorder =
    accent === "teal"
      ? "hover:border-teal-400 focus-visible:border-teal-500 focus-visible:ring-teal-100"
      : "hover:border-orange-400 focus-visible:border-orange-500 focus-visible:ring-orange-100";

  const accentPickBtn =
    accent === "teal"
      ? "border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100"
      : "border-orange-300 bg-orange-50 text-orange-700 hover:bg-orange-100";

  const accentSelectedCell =
    accent === "teal"
      ? "bg-teal-600 text-white shadow-sm"
      : "bg-orange-600 text-white shadow-sm";

  const isConfirmed = Boolean(value && confirmedValue === value);

  return (
    <div>
      <div className="mb-1 flex min-h-[30px] items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="block truncate text-sm font-black text-slate-800 sm:text-base"
        >
          {label}
          {required ? " *" : ""}
        </label>
        {headerRight ? <div className="flex shrink-0 items-center gap-2">{headerRight}</div> : null}
      </div>

      {onDemandButtonLabel && !value ? (
        <button
          id={id}
          type="button"
          onClick={openPicker}
          className={`flex w-full items-center justify-center gap-2 rounded-xl border border-dashed px-3.5 py-2 text-sm font-black transition sm:text-base ${accentPickBtn}`}
          title="Click to select and confirm next follow-up date & time"
        >
          {onDemandButtonLabel}
        </button>
      ) : (
        <div className="flex items-stretch gap-2">
          <button
            id={id}
            type="button"
            onClick={openPicker}
            className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-left outline-none transition focus-visible:ring-2 ${accentFocusBorder}`}
            aria-label={label}
          >
            <span
              className={`truncate text-sm font-bold sm:text-base ${
                value ? "text-slate-950" : "font-medium text-slate-400"
              }`}
            >
              {value ? formatReadableDateTime(value) : placeholder}
            </span>
            {isConfirmed ? (
              <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-black text-emerald-700">
                ✓ Confirmed
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={openPicker}
            className={`shrink-0 rounded-xl border px-3.5 py-2 text-sm font-black transition ${accentPickBtn}`}
            title="Open calendar & time picker"
          >
            📅 Pick
          </button>
        </div>
      )}

      {helperText ? (
        <p className="mt-1 text-xs font-semibold text-slate-600 sm:text-sm">{helperText}</p>
      ) : null}

      {isOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-[1px]"
          onClick={() => setIsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${label} Picker`}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Select &amp; Confirm Date &amp; Time
                </p>
                <h3 className="text-sm font-black text-slate-900">{label}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ✕ Close
              </button>
            </div>

            <div className="max-h-[82vh] space-y-4 overflow-y-auto p-4">
              {/* Calendar Section */}
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-black text-slate-700 hover:bg-slate-100"
                    aria-label="Previous month"
                  >
                    ‹ Prev
                  </button>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <span className="text-sm font-black text-slate-900">
                      {MONTH_NAMES[viewMonth]} {viewYear}
                    </span>
                    <button
                      type="button"
                      onClick={handleJumpToday}
                      className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={handleJumpTomorrow}
                      className="rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-800 hover:bg-orange-100"
                    >
                      Tomorrow
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-black text-slate-700 hover:bg-slate-100"
                    aria-label="Next month"
                  >
                    Next ›
                  </button>
                </div>

                <div className="mb-1 grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS.map((dayName) => (
                    <div
                      key={dayName}
                      className="py-1 text-[11px] font-extrabold uppercase text-slate-400"
                    >
                      {dayName}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {calendarCells.map((cell, idx) => {
                    if (!cell) {
                      return <div key={`empty-${idx}`} className="h-8" />;
                    }
                    const isSelected = cell.dateStr === draftDate;
                    const isToday = cell.dateStr === todayDateStr;
                    const isDisabled = Boolean(minDatePart && cell.dateStr < minDatePart);

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => {
                          setDraftDate(cell.dateStr);
                          setErrorMsg("");
                        }}
                        className={`h-8 rounded-lg text-xs font-bold transition ${
                          isDisabled
                            ? "cursor-not-allowed text-slate-300"
                            : isSelected
                            ? accentSelectedCell
                            : isToday
                            ? "border border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Section */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wide text-slate-700">
                    Select Time
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    {draftHour12}:{draftMinute} {draftPeriod}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label
                      htmlFor={`${id || "dt"}-hour`}
                      className="mb-1 block text-[11px] font-bold text-slate-500"
                    >
                      Hour
                    </label>
                    <select
                      id={`${id || "dt"}-hour`}
                      value={draftHour12}
                      onChange={(e) => {
                        setDraftHour12(e.target.value);
                        setErrorMsg("");
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-black text-slate-900 outline-none focus:border-orange-500"
                    >
                      {HOURS_12.map((hh) => (
                        <option key={hh} value={hh}>
                          {hh}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor={`${id || "dt"}-minute`}
                      className="mb-1 block text-[11px] font-bold text-slate-500"
                    >
                      Minute
                    </label>
                    <select
                      id={`${id || "dt"}-minute`}
                      value={draftMinute}
                      onChange={(e) => {
                        setDraftMinute(e.target.value);
                        setErrorMsg("");
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-black text-slate-900 outline-none focus:border-orange-500"
                    >
                      {MINUTES_ALL.map((mm) => (
                        <option key={mm} value={mm}>
                          {mm}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <span className="mb-1 block text-[11px] font-bold text-slate-500">
                      AM / PM
                    </span>
                    <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-300 bg-white p-1">
                      {(["AM", "PM"] as const).map((p) => {
                        const active = draftPeriod === p;
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => {
                              setDraftPeriod(p);
                              setErrorMsg("");
                            }}
                            className={`rounded-md py-1.5 text-xs font-black transition ${
                              active
                                ? accentSelectedCell
                                : "text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {p}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Quick Minute Chips */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500">Min:</span>
                  {QUICK_MINUTES.map((mm) => (
                    <button
                      key={mm}
                      type="button"
                      onClick={() => {
                        setDraftMinute(mm);
                        setErrorMsg("");
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
                        draftMinute === mm
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      :{mm}
                    </button>
                  ))}
                </div>

                {/* Quick Business Time Presets */}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_TIMES.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyQuickTime(preset.hour24, preset.minute)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Draft Summary */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-black uppercase tracking-wide text-emerald-800">
                  Selected Date &amp; Time Preview
                </p>
                <p className="text-sm font-black text-slate-950">
                  {draftCombined ? formatReadableDateTime(draftCombined) : "Not selected"}
                </p>
              </div>

              {errorMsg ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                  {errorMsg}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                {!required && value ? (
                  <button
                    type="button"
                    onClick={() => {
                      onChange("");
                      setConfirmedValue("");
                      setIsOpen(false);
                    }}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    Clear
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                onClick={handleConfirm}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-emerald-700"
              >
                ✓ Confirm Date &amp; Time
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
