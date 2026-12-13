// src/events/occurrence.ts
// Date-only helpers for yearly events (birthdays, anniversaries).
// All dates are "YYYY-MM-DD" strings in the phone's local calendar.

const pad2 = (n: number) => String(n).padStart(2, "0");

export function toYMD(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayYMD(): string {
  return toYMD(new Date());
}

/** Parses "YYYY-MM-DD" (extra text such as a time is ignored). Null if invalid. */
export function parseYMD(value?: string | null): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function isLeapYear(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** The yearly date in `year`. Feb 29 falls on Feb 28 in non-leap years. */
export function anniversaryInYear(month: number, day: number, year: number): string {
  const safeDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return `${year}-${pad2(month)}-${pad2(safeDay)}`;
}

/**
 * Next date the event happens on or after `from` (default: today).
 * One-off events simply return their start date (which may be in the past).
 */
export function nextOccurrenceYMD(
  startDate: string,
  isRecurring: boolean,
  from: string = todayYMD()
): string | null {
  const start = parseYMD(startDate);
  if (!start) return null;
  if (!isRecurring) return startDate.slice(0, 10);

  const fromYear = parseYMD(from)?.year ?? new Date().getFullYear();
  const thisYear = anniversaryInYear(start.month, start.day, fromYear);
  return thisYear >= from ? thisYear : anniversaryInYear(start.month, start.day, fromYear + 1);
}

/** Last date a yearly event happened strictly before `from` (default: today). */
export function previousOccurrenceYMD(startDate: string, from: string = todayYMD()): string | null {
  const start = parseYMD(startDate);
  if (!start) return null;

  const fromYear = parseYMD(from)?.year ?? new Date().getFullYear();
  const thisYear = anniversaryInYear(start.month, start.day, fromYear);
  return thisYear < from ? thisYear : anniversaryInYear(start.month, start.day, fromYear - 1);
}

/** Whole days from `a` to `b` (positive when b is later). DST-safe. */
export function daysBetweenYMD(a: string, b: string): number {
  const pa = parseYMD(a);
  const pb = parseYMD(b);
  if (!pa || !pb) return 0;
  const ua = Date.UTC(pa.year, pa.month - 1, pa.day);
  const ub = Date.UTC(pb.year, pb.month - 1, pb.day);
  return Math.round((ub - ua) / 86_400_000);
}
