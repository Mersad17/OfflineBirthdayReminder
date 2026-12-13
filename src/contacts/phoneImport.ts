// src/contacts/phoneImport.ts
// Reads contacts from the phone's address book and saves the chosen ones in
// the local database. Birthdays become yearly events with the default
// reminders (see reminders/defaultReminders.ts).
import i18n from "../i18n";
import * as Contacts from "expo-contacts";
import { isNull } from "drizzle-orm";

import { db } from "../db/client";
import { contact } from "../db/schema";
import { createContact } from "./repository";
import { CreateContactInput } from "./types";
import { withReminderSyncBatch } from "../reminders/notificationSync";

const NAME_MAX = 100;
const PHONE_MAX = 20;
const EMAIL_MAX = 254;
/** iOS stores 1604 as a "no year" marker: treat old years as missing */
const MIN_BIRTH_YEAR = 1900;

export type BirthdayParts = {
  day: number;
  /** 1-12 (expo-contacts months are 0-based) */
  month: number;
  year: number | null;
};

export type ImportCandidate = {
  deviceId: string;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  birthday: BirthdayParts | null;
  /** A contact with the same name is already saved (may be someone else) */
  alreadyExists: boolean;
};

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Case- and accent-insensitive "first last" key used to spot duplicates. */
export function nameKey(first?: string | null, last?: string | null) {
  return `${first ?? ""} ${last ?? ""}`
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** "YYYY-MM-DD" if the date is real and not in the future, else null. */
export function toIsoBirthday(day: number, month: number, year: number): string | null {
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) return null;
  const date = new Date(year, month - 1, day);
  // Rejects Feb 30, or Feb 29 in a non-leap year (Date would roll over)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (year < MIN_BIRTH_YEAR || date > today) return null;

  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** A 4-digit year typed by the user, or null. */
export function parseYearInput(text: string): number | null {
  const value = text.trim();
  return /^\d{4}$/.test(value) ? Number(value) : null;
}

export function formatBirthdayParts(birthday: BirthdayParts) {
  return birthday.year != null
    ? `${pad2(birthday.day)}/${pad2(birthday.month)}/${birthday.year}`
    : `${pad2(birthday.day)}/${pad2(birthday.month)}`;
}

export const displayName = (c: ImportCandidate) =>
  c.lastName ? `${c.firstName} ${c.lastName}` : c.firstName;

function normalizePhone(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  const value = (trimmed.startsWith("+") ? "+" : "") + digits;
  return value.length <= PHONE_MAX ? value : null;
}

function normalizeEmail(raw?: string): string | null {
  const email = raw?.trim();
  if (!email || email.length > EMAIL_MAX) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function pickPrimary<T extends { isPrimary?: boolean }>(items?: T[]): T | undefined {
  if (!items || items.length === 0) return undefined;
  return items.find((item) => item.isPrimary) ?? items[0];
}

function toBirthdayParts(birthday?: Contacts.Date): BirthdayParts | null {
  if (!birthday || typeof birthday.day !== "number" || typeof birthday.month !== "number") {
    return null;
  }
  const day = birthday.day;
  const month = birthday.month + 1;
  // Check day/month against a leap year so Feb 29 is accepted without a year
  if (!toIsoBirthday(day, month, 2000)) return null;

  const year =
    typeof birthday.year === "number" && toIsoBirthday(day, month, birthday.year)
      ? birthday.year
      : null;
  return { day, month, year };
}

/** True unless both birthdays are known and differ (then they are different people). */
function sameBirthdayOrUnknown(a: BirthdayParts | null, b: BirthdayParts | null) {
  if (!a || !b) return true;
  if (a.day !== b.day || a.month !== b.month) return false;
  return a.year == null || b.year == null || a.year === b.year;
}

type Candidate = Omit<ImportCandidate, "alreadyExists">;

function toCandidate(c: Contacts.ExistingContact): Candidate | null {
  const first = c.firstName?.trim();
  const firstName = (first || c.name?.trim() || "").slice(0, NAME_MAX);
  if (!firstName) return null;

  // When only the full name is known, it goes in the first name
  const lastRaw = first ? c.lastName?.trim() : "";
  const lastName = lastRaw ? lastRaw.slice(0, NAME_MAX) : null;

  return {
    deviceId: c.id,
    firstName,
    lastName,
    phone: normalizePhone(pickPrimary(c.phoneNumbers)?.number),
    email: normalizeEmail(pickPrimary(c.emails)?.email),
    birthday: toBirthdayParts(c.birthday),
  };
}

export type PermissionResult =
  | { status: "granted" }
  | { status: "denied"; canAskAgain: boolean }
  | { status: "unavailable" };

export async function requestContactsPermission(): Promise<PermissionResult> {
  if (!(await Contacts.isAvailableAsync())) return { status: "unavailable" };
  const result = await Contacts.requestPermissionsAsync();
  if (result.status === "granted") return { status: "granted" };
  return { status: "denied", canAskAgain: result.canAskAgain };
}

/** Reads the phone book and marks people already saved in the app. */
export async function loadImportCandidates(): Promise<ImportCandidate[]> {
  const [{ data }, existing] = await Promise.all([
    Contacts.getContactsAsync({
      fields: [
        Contacts.Fields.FirstName,
        Contacts.Fields.LastName,
        Contacts.Fields.Name,
        Contacts.Fields.Birthday,
        Contacts.Fields.PhoneNumbers,
        Contacts.Fields.Emails,
      ],
      sort: Contacts.SortTypes.FirstName,
    }),
    db
      .select({ firstName: contact.firstName, lastName: contact.lastName })
      .from(contact)
      .where(isNull(contact.deletedAt)),
  ]);

  const existingKeys = new Set(existing.map((c) => nameKey(c.firstName, c.lastName)));

  // The same person is often saved twice in a phone book (e.g. iCloud + Google).
  // Entries with the same name are merged unless their birthdays disagree:
  // then they are different people who share a name, and both are kept.
  const score = (c: Candidate) =>
    (c.birthday ? (c.birthday.year != null ? 4 : 2) : 0) + (c.phone ? 1 : 0) + (c.email ? 1 : 0);

  const byKey = new Map<string, Candidate[]>();
  for (const raw of data) {
    const candidate = toCandidate(raw);
    if (!candidate) continue;
    const key = nameKey(candidate.firstName, candidate.lastName);
    const group = byKey.get(key) ?? [];
    const index = group.findIndex((g) => sameBirthdayOrUnknown(g.birthday, candidate.birthday));
    if (index === -1) group.push(candidate);
    else if (score(candidate) > score(group[index])) group[index] = candidate;
    byKey.set(key, group);
  }

  return Array.from(byKey.entries())
    .flatMap(([key, group]) => group.map((c) => ({ ...c, alreadyExists: existingKeys.has(key) })))
    .sort((a, b) => displayName(a).localeCompare(displayName(b)));
}

export function toCreatePayload(c: ImportCandidate, isoBirthday: string | null): CreateContactInput {
  return {
    first_name: c.firstName,
    last_name: c.lastName,
    birthday: isoBirthday,
    phone: c.phone,
    email: c.email,
    is_favorite: false,
  };
}

export type ImportItem = { candidate: ImportCandidate; isoBirthday: string | null };

export type ImportResult = {
  imported: string[];
  /** Imported without the birthday (no year given) */
  birthdayNotSaved: string[];
  failed: { name: string; reason: string }[];
  /** Not imported because the plan's contact limit was reached */
  limitReached: { notImported: string[] } | null;
};

/**
 * Saves the contacts one by one. `remaining` is how many more contacts the
 * plan allows ("unlimited" for no limit). Notifications are scheduled once
 * at the end, not after every contact.
 */
export async function importContacts(
  items: ImportItem[],
  remaining: number | "unlimited",
  onProgress?: (done: number, total: number) => void
): Promise<ImportResult> {
  const result: ImportResult = {
    imported: [],
    birthdayNotSaved: [],
    failed: [],
    limitReached: null,
  };

  await withReminderSyncBatch(async () => {
    for (let i = 0; i < items.length; i += 1) {
      if (remaining !== "unlimited" && result.imported.length >= remaining) {
        result.limitReached = { notImported: items.slice(i).map((it) => displayName(it.candidate)) };
        break;
      }

      const { candidate, isoBirthday } = items[i];
      const name = displayName(candidate);
      try {
        await createContact(toCreatePayload(candidate, isoBirthday));
        result.imported.push(name);
        if (candidate.birthday && !isoBirthday) result.birthdayNotSaved.push(name);
      } catch (error: any) {
        result.failed.push({ name, reason: error?.message ?? i18n.t("people:import.unknownError") });
      }
      onProgress?.(i + 1, items.length);
    }
  });

  return result;
}
