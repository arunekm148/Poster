/**
 * India Standard Time (Asia/Kolkata, UTC+05:30) date range helpers
 * for consistent daily login & analytics boundaries.
 */

export function getIstDateKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function getIstDayBounds(dateKey: string): {
  start: Date;
  end: Date;
} {
  const safeKey = /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? dateKey
    : getIstDateKey();

  return {
    start: new Date(`${safeKey}T00:00:00.000+05:30`),
    end: new Date(`${safeKey}T23:59:59.999+05:30`),
  };
}

export function getIstMonthStart(date: Date = new Date()): Date {
  const key = getIstDateKey(date);
  return new Date(`${key.slice(0, 7)}-01T00:00:00.000+05:30`);
}

export function getIstFinancialYearStart(date: Date = new Date()): Date {
  const key = getIstDateKey(date);
  const [yearStr, monthStr] = key.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const fyYear = month >= 4 ? year : year - 1;
  return new Date(`${fyYear}-04-01T00:00:00.000+05:30`);
}
