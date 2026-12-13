// src/reminders/defaultReminders.ts
// Default birthday reminders: when a contact has a birthday, the app keeps a
// yearly "birthday" event for them and gives it the user's default reminders
// (by default: on the day and one week before, at 09:00).
import i18n from "../i18n";
import { and, asc, eq, isNull } from "drizzle-orm";

import { db } from "../db/client";
import { appSetting, contact, contactEvent, reminder } from "../db/schema";
import { createEvent, updateEvent } from "../events/repository";
import { parseYMD } from "../events/occurrence";
import { createReminder } from "./repository";
import { withReminderSyncBatch } from "./notificationSync";

const SETTINGS_KEY = "reminders.birthday_defaults";
const EVENT_TYPE_BIRTHDAY = 1;
const MAX_DEFAULTS = 5;

export type DefaultReminderSettings = {
  /** 0 = on the day. Empty = no automatic reminders. */
  daysBefore: number[];
  /** "HH:MM" */
  timeOfDay: string;
};

export const DEFAULT_REMINDER_SETTINGS: DefaultReminderSettings = {
  daysBefore: [0, 7],
  timeOfDay: "09:00",
};

/** Choices offered on the settings screen. */
export const DAYS_BEFORE_CHOICES = [0, 1, 2, 3, 7, 14, 30];

function isValidTime(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [h, m] = value.split(":").map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

/** Cleans settings read from storage or typed by the user. */
export function normalizeDefaultReminderSettings(value: unknown): DefaultReminderSettings {
  const raw = (value ?? {}) as Partial<DefaultReminderSettings>;
  const days = Array.isArray(raw.daysBefore)
    ? Array.from(
        new Set(
          raw.daysBefore.filter(
            (d): d is number => Number.isInteger(d) && d >= 0 && d <= 365
          )
        )
      )
        .sort((a, b) => a - b)
        .slice(0, MAX_DEFAULTS)
    : DEFAULT_REMINDER_SETTINGS.daysBefore;

  return {
    daysBefore: days,
    timeOfDay: isValidTime(raw.timeOfDay) ? raw.timeOfDay : DEFAULT_REMINDER_SETTINGS.timeOfDay,
  };
}

export async function getDefaultReminderSettings(): Promise<DefaultReminderSettings> {
  try {
    const rows = await db
      .select({ value: appSetting.value })
      .from(appSetting)
      .where(eq(appSetting.key, SETTINGS_KEY))
      .limit(1);
    if (!rows[0]) return DEFAULT_REMINDER_SETTINGS;
    return normalizeDefaultReminderSettings(JSON.parse(rows[0].value));
  } catch (error) {
    console.log("Read default reminder settings failed:", error);
    return DEFAULT_REMINDER_SETTINGS;
  }
}

export async function saveDefaultReminderSettings(
  settings: DefaultReminderSettings
): Promise<DefaultReminderSettings> {
  const clean = normalizeDefaultReminderSettings(settings);
  const now = new Date();
  const value = JSON.stringify(clean);

  await db
    .insert(appSetting)
    .values({ key: SETTINGS_KEY, value, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: appSetting.key, set: { value, updatedAt: now } });

  return clean;
}

// ---------------------------------------------------------------------------

async function findBirthdayEvent(contactId: string) {
  const rows = await db
    .select()
    .from(contactEvent)
    .where(
      and(
        eq(contactEvent.contactId, contactId),
        eq(contactEvent.type, EVENT_TYPE_BIRTHDAY),
        eq(contactEvent.isRecurring, true),
        isNull(contactEvent.deletedAt)
      )
    )
    .orderBy(asc(contactEvent.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

async function eventHasReminders(eventId: string) {
  const rows = await db
    .select({ id: reminder.id })
    .from(reminder)
    .where(and(eq(reminder.eventId, eventId), isNull(reminder.deletedAt)))
    .limit(1);
  return rows.length > 0;
}

/** Adds the default reminders to an event that has none. Returns how many were added. */
export async function applyDefaultRemindersToEvent(
  eventId: string,
  settings?: DefaultReminderSettings
): Promise<number> {
  if (await eventHasReminders(eventId)) return 0;
  const { daysBefore, timeOfDay } = settings ?? (await getDefaultReminderSettings());

  return withReminderSyncBatch(async () => {
    for (const days of daysBefore) {
      await createReminder(eventId, {
        event: eventId,
        days_before: days,
        time_of_day: timeOfDay,
        is_active: true,
      });
    }
    return daysBefore.length;
  });
}

/**
 * Keeps the contact's yearly birthday event in line with their birthday.
 * Call it after the birthday was set, changed or removed.
 * - new birthday: creates the event with the default reminders
 * - changed birthday: moves the event (its reminders follow)
 * - removed birthday: turns the event off (its reminders stop)
 */
export async function syncContactBirthdayEvent(contactId: string) {
  const rows = await db
    .select()
    .from(contact)
    .where(and(eq(contact.id, contactId), isNull(contact.deletedAt)))
    .limit(1);
  const person = rows[0];
  if (!person) return;

  const birthday = person.birthday && parseYMD(person.birthday) ? person.birthday.slice(0, 10) : null;
  const existing = await findBirthdayEvent(contactId);

  if (!birthday) {
    if (existing?.isActive) await updateEvent(existing.id, { is_active: false });
    return;
  }

  if (!existing) {
    const created = await createEvent({
      contact: contactId,
      title: String(i18n.t("shared:auto.birthdayOf", { name: person.firstName })),
      type: EVENT_TYPE_BIRTHDAY,
      start_date: birthday,
      is_recurring: true,
      is_active: true,
    });
    await applyDefaultRemindersToEvent(String(created.id));
    return;
  }

  if (existing.startDate !== birthday || !existing.isActive) {
    await updateEvent(existing.id, { start_date: birthday, is_active: true });
  }
}

/**
 * "Apply to existing contacts": every contact with a birthday gets a birthday
 * event, and birthday events without any reminder get the defaults.
 * Events that already have reminders are left alone.
 */
export async function applyDefaultRemindersToExisting(): Promise<{
  eventsCreated: number;
  eventsUpdated: number;
}> {
  const settings = await getDefaultReminderSettings();
  let eventsCreated = 0;
  let eventsUpdated = 0;

  await withReminderSyncBatch(async () => {
    const people = await db
      .select({ id: contact.id, birthday: contact.birthday })
      .from(contact)
      .where(isNull(contact.deletedAt));

    for (const person of people) {
      if (!person.birthday || !parseYMD(person.birthday)) continue;
      try {
        const existing = await findBirthdayEvent(person.id);
        if (!existing) {
          await syncContactBirthdayEvent(person.id);
          eventsCreated += 1;
        } else if (existing.isActive) {
          const added = await applyDefaultRemindersToEvent(existing.id, settings);
          if (added > 0) eventsUpdated += 1;
        }
      } catch (error) {
        console.log("Apply default reminders failed for a contact:", error);
      }
    }
  });

  return { eventsCreated, eventsUpdated };
}
