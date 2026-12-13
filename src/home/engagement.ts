// src/home/engagement.ts
// Plain calculations behind the Home extras: weekly streak, birthday ages and
// milestones, "on this day", and when the Sunday summary is sent.
// No database or phone code here, so it is easy to test (see __tests__).
import { parseYMD } from "../events/occurrence";

/** People to talk to each week before the weekly goal is reached. */
export const WEEKLY_GOAL = 3;

const DAY_MS = 86_400_000;

// ---------------------------------------------------------------------------
// Weeks (Monday to Sunday, phone's local time)
// ---------------------------------------------------------------------------

/** Monday 00:00 of the week `date` is in. */
export function startOfWeek(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysSinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);
  return start;
}

/** Whole weeks between the weeks of `a` and `b` (0 = same week). DST-safe. */
function weeksBetween(a: Date, b: Date) {
  const wa = startOfWeek(a);
  const wb = startOfWeek(b);
  const ua = Date.UTC(wa.getFullYear(), wa.getMonth(), wa.getDate());
  const ub = Date.UTC(wb.getFullYear(), wb.getMonth(), wb.getDate());
  return Math.round((ub - ua) / (7 * DAY_MS));
}

export type WeeklyProgress = {
  /** Different people talked to this week */
  peopleThisWeek: number;
  /** This week's goal (never more than the number of people saved) */
  goal: number;
  /** Weeks in a row with at least one talk, this week included when it has one */
  streakWeeks: number;
  /** True when this week has no talk yet but last week did: the streak is still alive */
  streakAtRisk: boolean;
};

/**
 * @param talks every saved talk (who and when), any order
 * @param totalPeople how many people are saved, to keep the goal reachable
 */
export function weeklyProgress(
  talks: { contactId: string; happenedAt: Date }[],
  totalPeople: number,
  now: Date = new Date()
): WeeklyProgress {
  const peopleThisWeek = new Set<string>();
  const weeksWithTalks = new Set<number>();

  for (const talk of talks) {
    const weeksAgo = weeksBetween(talk.happenedAt, now);
    if (weeksAgo < 0) continue; // a date in the future: ignore
    weeksWithTalks.add(weeksAgo);
    if (weeksAgo === 0) peopleThisWeek.add(talk.contactId);
  }

  // Count back from this week, or from last week if this week is still empty
  const firstWeek = weeksWithTalks.has(0) ? 0 : 1;
  let streakWeeks = 0;
  while (weeksWithTalks.has(firstWeek + streakWeeks)) streakWeeks += 1;

  return {
    peopleThisWeek: peopleThisWeek.size,
    goal: Math.max(1, Math.min(WEEKLY_GOAL, totalPeople)),
    streakWeeks,
    streakAtRisk: firstWeek === 1 && streakWeeks > 0,
  };
}

// ---------------------------------------------------------------------------
// Ages and milestones
// ---------------------------------------------------------------------------

export const EVENT_BIRTHDAY = 1;
export const EVENT_ANNIVERSARY = 2;

/**
 * How many years a birthday or anniversary celebrates on `occurrence`
 * ("turns 30", "10 years"). Null for other events or an unlikely year.
 */
export function yearsAt(
  eventType: number,
  startDate: string,
  occurrence: string
): number | null {
  if (eventType !== EVENT_BIRTHDAY && eventType !== EVENT_ANNIVERSARY) return null;

  const start = parseYMD(startDate);
  const next = parseYMD(occurrence);
  if (!start || !next || start.year < 1900) return null;

  const years = next.year - start.year;
  return years >= 1 && years <= 130 ? years : null;
}

/** Round numbers worth planning something bigger for. */
export function isMilestone(eventType: number, years: number | null): boolean {
  if (!years) return false;

  if (eventType === EVENT_BIRTHDAY) {
    return years === 1 || years === 18 || years % 10 === 0;
  }
  if (eventType === EVENT_ANNIVERSARY) {
    return years === 1 || years % 5 === 0;
  }
  return false;
}

// ---------------------------------------------------------------------------
// On this day
// ---------------------------------------------------------------------------

/**
 * Month-day keys ("MM-DD") that count as "this day" in earlier years.
 * On Feb 28 of a normal year, Feb 29 counts too, so leap-day memories still show.
 */
export function onThisDayKeys(now: Date = new Date()): string[] {
  const md = `${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const year = now.getFullYear();
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return md === "02-28" && !leap ? ["02-28", "02-29"] : [md];
}

// ---------------------------------------------------------------------------
// Sunday summary
// ---------------------------------------------------------------------------

export const SUMMARY_HOUR = 18;

/** Next Sunday at 18:00 strictly after `now`. */
export function nextSummaryTime(now: Date = new Date()): Date {
  const daysToSunday = (7 - now.getDay()) % 7;
  const sendAt = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysToSunday,
    SUMMARY_HOUR,
    0,
    0,
    0
  );
  if (sendAt.getTime() <= now.getTime()) sendAt.setDate(sendAt.getDate() + 7);
  return sendAt;
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}
