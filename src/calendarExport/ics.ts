// src/calendarExport/ics.ts
// Builds an .ics calendar file (the standard format every calendar app can
// import: Google Calendar, Apple Calendar, Outlook…). Pure code, no phone
// features, so it is fully tested in __tests__/ics.test.ts.
//
// Rules followed (RFC 5545):
// - lines end with CRLF and are folded at 75 bytes
// - text is escaped (\ ; , and new lines)
// - each birthday is an all-day event that repeats every year
// - Feb 29 birthdays fall on Feb 28 in other years, like inside the app

export type CalendarPerson = {
  id: string | number;
  name: string;
  /** "YYYY-MM-DD" */
  birthday: string;
};

export type CalendarOptions = {
  /** Used for the DTSTAMP line (when the file was made). */
  now: Date;
  /** Name shown for the imported calendar. */
  calendarName: string;
  /** Event title for one person, e.g. "Anna's birthday". */
  titleFor: (name: string) => string;
};

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Escapes text the way the .ics format needs. */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/**
 * Splits a long line into pieces of at most 75 bytes; each extra piece
 * starts with a space. Never cuts a letter (or emoji) in half.
 */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let currentBytes = 0;
  let limit = 75;

  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (currentBytes + bytes > limit) {
      parts.push(current);
      current = "";
      currentBytes = 0;
      limit = 74; // the leading space takes one byte
    }
    current += char;
    currentBytes += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function utcStamp(date: Date) {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/** A real calendar date, or null for anything malformed. */
function parseBirthday(value: string) {
  const match = DATE_RE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 1 ||
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function birthdayEvent(person: CalendarPerson, stamp: string, titleFor: (name: string) => string) {
  const date = parseBirthday(person.birthday);
  if (!date) return null;

  const { year, month, day } = date;
  const leapDay = month === 2 && day === 29;
  const start = `${year}${pad(month)}${pad(day)}`;
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const end = `${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`;
  // "last day of February" = Feb 29 in leap years, Feb 28 otherwise
  const rule = leapDay ? "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "FREQ=YEARLY";
  const safeId = String(person.id).replace(/[^A-Za-z0-9_-]/g, "");

  return [
    "BEGIN:VEVENT",
    `UID:birthday-${safeId}@birthdayly`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `RRULE:${rule}`,
    `SUMMARY:${escapeText(titleFor(person.name.trim()))}`,
    "TRANSP:TRANSPARENT",
    "CATEGORIES:BIRTHDAY",
    "END:VEVENT",
  ];
}

/** The whole .ics file. People without a valid birthday are skipped. */
export function buildBirthdayCalendar(people: CalendarPerson[], options: CalendarOptions): string {
  const stamp = utcStamp(options.now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Birthdayly//Birthday export//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(options.calendarName)}`,
  ];

  for (const person of people) {
    const event = birthdayEvent(person, stamp, options.titleFor);
    if (event) lines.push(...event);
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** How many people would end up in the file. */
export function countExportable(people: CalendarPerson[]): number {
  return people.filter((person) => parseBirthday(person.birthday) !== null).length;
}
