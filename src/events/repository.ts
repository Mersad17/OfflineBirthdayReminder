import i18n from "../i18n";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  like,
  lt,
  or,
  type SQL,
} from "drizzle-orm";

import { AppId, Contact } from "../contacts/types";
import { db } from "../db/client";
import { contact, contactEvent, reminder } from "../db/schema";

import {
  CreateEventInput,
  EventDTO,
  EventTypeValue,
  HomeEventDTO,
  HomeSummaryDTO,
  ReminderDTO,
  UpdateEventPayload,
} from "./types";
import { createId } from "../lib/id";
import { daysBetweenYMD, nextOccurrenceYMD, previousOccurrenceYMD } from "./occurrence";
import { yearsAt } from "../home/engagement";
import { cancelLocalReminder } from "../notifications/localReminder";
import { updateReminder } from "../reminders/repository";

const LOCAL_USER_ID = "local";
const PAGE_SIZE = 50;
/** Yearly events celebrated within this many days show as "recently celebrated" */
const RECENT_DAYS = 30;

export type FetchEventsParams = {
  filter?: "upcoming" | "past" | "no_reminder";
  page?: number;
  q?: string;
  no_reminder?: boolean;
  type?: EventTypeValue[];
  contact_id?: AppId | number;
};

function now() {
  return new Date();
}

function todayDateOnly() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function toDateOnly(value: unknown): string | null {
  if (!value) return null;

  if (typeof value === "string") {
    return value.slice(0, 10);
  }

  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  return String(value).slice(0, 10);
}

function toIso(value: Date | null | undefined): string {
  if (!value) return new Date().toISOString();
  return value.toISOString();
}

function toId(id: AppId | number | null | undefined): string | null {
  if (id === null || id === undefined || id === "") return null;
  return String(id);
}

function parseDateOnly(dateString: string) {
  const [year, month, day] = dateString.split("-").map(Number);

  if (!year || !month || !day) {
    return new Date(dateString);
  }

  return new Date(year, month - 1, day);
}

function daysBetweenToday(dateString: string) {
  const today = new Date();
  const target = parseDateOnly(dateString);

  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);

  const diff = target.getTime() - today.getTime();

  return Math.round(diff / (1000 * 60 * 60 * 24));
}

function getMonthLabel(dateString: string) {
  const date = parseDateOnly(dateString);

  return date.toLocaleDateString(i18n.language, {
    month: "long",
  });
}

function getDurationMinutes(args: {
  startDate: string;
  startTime?: string | null;
  endDate?: string | null;
  endTime?: string | null;
}) {
  if (!args.startTime || !args.endTime) return null;

  const start = new Date(`${args.startDate}T${args.startTime}`);
  const end = new Date(`${args.endDate || args.startDate}T${args.endTime}`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null;
  }

  const diff = end.getTime() - start.getTime();

  if (diff <= 0) return null;

  return Math.round(diff / 60000);
}

function mapContactMini(row: typeof contact.$inferSelect | null) {
  if (!row) return null;

  return {
    id: row.id,
    first_name: row.firstName,
    last_name: row.lastName,
    birthday: row.birthday,
    email: row.email,
    phone: row.phone,
    group: row.groupId,
    is_favorite: row.isFavorite,
    created_at: toIso(row.createdAt),
    short_description: row.shortDescription,
    photo: row.photoUri,
    photo_uri: row.photoUri,
    talk_every_days: row.talkEveryDays,
    talk_last_at: row.talkLastAt,
    talk_next_at: row.talkNextAt,
    talk_notified_at: row.talkNotifiedAt,
  };
}
function mapReminderToApi(row: typeof reminder.$inferSelect): ReminderDTO {
  return {
    id: row.id,
    event: row.eventId,
    days_before: row.daysBefore,
    absolute_datetime: row.absoluteDatetime
      ? row.absoluteDatetime.toISOString()
      : null,
    time_of_day: row.timeOfDay,
    send_at: row.sendAt ? row.sendAt.toISOString() : null,
    status: row.status,
    is_active: row.isActive,
    notification_id: row.notificationId,
    created_at: row.createdAt?.toISOString(),
    updated_at: row.updatedAt?.toISOString(),
  };
}
function mapEventToApi(row: {
  event: typeof contactEvent.$inferSelect;
  contactRow?: typeof contact.$inferSelect | null;
}): EventDTO {
  const contactName = row.contactRow
    ? `${row.contactRow.firstName} ${row.contactRow.lastName || ""}`.trim()
    : "";

  // Yearly events (birthdays...) count from their next date, not the original year
  const nextOccurrence =
    nextOccurrenceYMD(row.event.startDate, row.event.isRecurring) ?? row.event.startDate;
  const daysUntil = daysBetweenToday(nextOccurrence);

  return {
    id: row.event.id,

    title: row.event.title,

    contact: row.event.contactId,
    contact_id: row.event.contactId,
    contact_detail: mapContactMini(row.contactRow ?? null) as Contact | null,

    contact_name: contactName || String(i18n.t("shared:errors.unknownPerson")),
    contact_first_name: row.contactRow?.firstName ?? "",
    contact_last_name: row.contactRow?.lastName ?? "",
    contact_photo: row.contactRow?.photoUri ?? null,

    type: row.event.type as EventTypeValue,

    start_date: row.event.startDate,
    start_time: row.event.startTime,

    end_date: row.event.endDate,
    end_time: row.event.endTime,

    is_recurring: row.event.isRecurring,
    is_active: row.event.isActive,

    created_at: toIso(row.event.createdAt),
    updated_at: toIso(row.event.updatedAt),

    reminders: [],
    has_reminder: false,
    reminder_count: 0,

    next_occurrence: nextOccurrence,
    month_label: getMonthLabel(nextOccurrence),
    days_until: daysUntil,
    duration_minutes: getDurationMinutes({
      startDate: row.event.startDate,
      startTime: row.event.startTime,
      endDate: row.event.endDate,
      endTime: row.event.endTime,
    }),
  };
}

function mapHomeEventToApi(
  row: {
    event: typeof contactEvent.$inferSelect;
    contactRow: typeof contact.$inferSelect;
  },
  occurrence: string
): HomeEventDTO {
  const contactName = `${row.contactRow.firstName} ${
    row.contactRow.lastName || ""
  }`.trim();

  return {
    id: row.event.id,
    contact_id: row.event.contactId,
    contact_name: contactName || String(i18n.t("shared:errors.unknownPerson")),
    type: row.event.type as EventTypeValue,
    next_occurrence: occurrence,
    days_until: daysBetweenToday(occurrence),
    years: row.event.isRecurring
      ? yearsAt(row.event.type, row.event.startDate, occurrence)
      : null,
  };
}

async function fetchEventRowById(id: AppId | number) {
  const eventId = String(id);

  const rows = await db
    .select({
      event: contactEvent,
      contactRow: contact,
    })
    .from(contactEvent)
    .leftJoin(contact, eq(contactEvent.contactId, contact.id))
    .where(
      and(
        eq(contactEvent.id, eventId),
        eq(contactEvent.userId, LOCAL_USER_ID),
        isNull(contactEvent.deletedAt)
      )
    )
    .limit(1);

  return rows[0] ?? null;
}

export async function fetchEvents(params?: FetchEventsParams) {
  const {
    filter = "upcoming",
    page = 1,
    q,
    no_reminder,
    type,
    contact_id,
  } = params || {};

  const today = todayDateOnly();

  const conditions: SQL[] = [
    eq(contactEvent.userId, LOCAL_USER_ID),
    eq(contactEvent.isActive, true),
    isNull(contactEvent.deletedAt),
  ];

  const contactId = toId(contact_id);

  if (contactId) {
    conditions.push(eq(contactEvent.contactId, contactId));
  }

  if (Array.isArray(type) && type.length > 0) {
    conditions.push(inArray(contactEvent.type, type));
  }

  // Yearly events always come back, so they are never "past".
  // A multi-day event that started earlier but has not ended yet is upcoming.
  if (filter === "upcoming") {
    conditions.push(
      or(
        eq(contactEvent.isRecurring, true),
        gte(contactEvent.startDate, today),
        gte(contactEvent.endDate, today)
      ) as SQL
    );
  }

  if (filter === "past") {
    conditions.push(eq(contactEvent.isRecurring, false));
    conditions.push(lt(contactEvent.startDate, today));
    conditions.push(
      or(isNull(contactEvent.endDate), lt(contactEvent.endDate, today)) as SQL
    );
  }

  if (filter === "no_reminder" || no_reminder) {
    // Later we can filter using the reminder table.
  }

  if (q?.trim()) {
    const search = `%${q.trim()}%`;

    conditions.push(
      or(
        like(contactEvent.title, search),
        like(contact.firstName, search),
        like(contact.lastName, search)
      ) as SQL
    );
  }

  const rows = await db
    .select({
      event: contactEvent,
      contactRow: contact,
    })
    .from(contactEvent)
    .leftJoin(contact, eq(contactEvent.contactId, contact.id))
    .where(and(...conditions))
    .orderBy(
      filter === "past"
        ? desc(contactEvent.startDate)
        : asc(contactEvent.startDate),
      asc(contactEvent.startTime)
    );

  if (filter === "upcoming") {
    // Soonest first, using the next date of yearly events
    const nextOf = (row: (typeof rows)[number]) =>
      row.event.isRecurring
        ? nextOccurrenceYMD(row.event.startDate, true, today) ?? row.event.startDate
        : row.event.startDate < today
        ? today // multi-day event in progress
        : row.event.startDate;

    rows.sort((a, b) => {
      const byDate = nextOf(a).localeCompare(nextOf(b));
      return byDate !== 0
        ? byDate
        : (a.event.startTime ?? "").localeCompare(b.event.startTime ?? "");
    });
  }

  const start = (page - 1) * PAGE_SIZE;
  const pageRows = rows.slice(start, start + PAGE_SIZE);

  return {
    count: rows.length,
    next: rows.length > start + PAGE_SIZE ? page + 1 : null,
    previous: page > 1 ? page - 1 : null,
    results: pageRows.map(mapEventToApi),
  };
}

export async function createEvent(
  payload: CreateEventInput
): Promise<EventDTO> {
  const date = now();
  const eventId = await createId();

  const contactId = toId(payload.contact);

  if (!contactId) {
    throw new Error(String(i18n.t("shared:errors.contactRequired")));
  }

  const startDate = toDateOnly(payload.start_date);

  if (!startDate) {
    throw new Error(String(i18n.t("shared:errors.dateRequired")));
  }

  await db.insert(contactEvent).values({
    id: eventId,
    userId: LOCAL_USER_ID,

    contactId,

    title: payload.title?.trim() || String(i18n.t("shared:eventTypes.fallback")),

    type: payload.type ?? 6,

    startDate,
    startTime: payload.start_time ?? null,

    endDate: toDateOnly(payload.end_date),
    endTime: payload.end_time ?? null,

    isRecurring: payload.is_recurring ?? false,
    isActive: payload.is_active ?? true,

    createdAt: date,
    updatedAt: date,
    deletedAt: null,
  });

  return fetchEventById(eventId);
}

export async function fetchEventById(
  id: AppId | number
): Promise<EventDTO> {
  const eventId = String(id);

  const row = await fetchEventRowById(eventId);

  if (!row) {
    throw new Error(String(i18n.t("shared:errors.eventNotFound")));
  }

  const reminderRows = await db
    .select()
    .from(reminder)
    .where(
      and(
        eq(reminder.eventId, eventId),
        isNull(reminder.deletedAt)
      )
    )
    .orderBy(asc(reminder.sendAt));

  const mappedEvent = mapEventToApi(row);
  const reminders = reminderRows.map(mapReminderToApi);

  return {
    ...mappedEvent,
    reminders,
    has_reminder: reminders.length > 0,
    reminder_count: reminders.length,
  };
}

export async function fetchEventsForContact(
  contactId: AppId | number,
  page = 1
) {
  return fetchEvents({
    contact_id: contactId,
    page,
    filter: "upcoming",
  });
}
async function safeCancelEventReminderNotifications(eventId: string) {
  const reminderRows = await db
    .select()
    .from(reminder)
    .where(and(eq(reminder.eventId, eventId), isNull(reminder.deletedAt)));

  for (const reminderRow of reminderRows) {
    if (!reminderRow.notificationId) continue;

    try {
      await cancelLocalReminder(reminderRow.notificationId);
    } catch (error) {
      console.log("Cancel event reminder notification failed:", error);
    }
  }

  await db
    .update(reminder)
    .set({
      deletedAt: now(),
      updatedAt: now(),
      isActive: false,
      notificationId: null,
    })
    .where(and(eq(reminder.eventId, eventId), isNull(reminder.deletedAt)));
}
export async function deleteEvent(id: AppId | number) {
  const eventId = String(id);

  await safeCancelEventReminderNotifications(eventId);

  await db
    .update(contactEvent)
    .set({
      deletedAt: now(),
      updatedAt: now(),
      isActive: false,
    })
    .where(
      and(
        eq(contactEvent.id, eventId),
        eq(contactEvent.userId, LOCAL_USER_ID),
        isNull(contactEvent.deletedAt)
      )
    );

  return {
    data: null,
    status: 204,
  };
}
async function refreshEventRemindersAfterEventUpdate(eventId: string) {
  const reminderRows = await db
    .select()
    .from(reminder)
    .where(and(eq(reminder.eventId, eventId), isNull(reminder.deletedAt)));

  for (const reminderRow of reminderRows) {
    try {
      await updateReminder(reminderRow.id, {
        event: eventId,
        days_before: reminderRow.daysBefore,
        absolute_datetime: reminderRow.absoluteDatetime
          ? reminderRow.absoluteDatetime.toISOString()
          : null,
        time_of_day: reminderRow.timeOfDay,
        send_at: null,
        status: reminderRow.status,
        is_active: reminderRow.isActive,
      } as any);
    } catch (error) {
      console.log("Refresh event reminder failed:", error);
    }
  }
}
export async function updateEvent(
  id: AppId | number,
  payload: UpdateEventPayload
): Promise<EventDTO> {
  const eventId = String(id);

  const updateData: Partial<typeof contactEvent.$inferInsert> = {
    updatedAt: now(),
  };

  if (payload.contact !== undefined) {
    const contactId = toId(payload.contact);

    if (!contactId) {
      throw new Error(String(i18n.t("shared:errors.contactRequired")));
    }

    updateData.contactId = contactId;
  }

  if (payload.title !== undefined) {
    updateData.title = payload.title?.trim() || String(i18n.t("shared:eventTypes.fallback"));
  }

  if (payload.type !== undefined) {
    updateData.type = payload.type;
  }

  if (payload.start_date !== undefined) {
    const startDate = toDateOnly(payload.start_date);

    if (!startDate) {
      throw new Error(String(i18n.t("shared:errors.dateRequired")));
    }

    updateData.startDate = startDate;
  }

  if (payload.start_time !== undefined) {
    updateData.startTime = payload.start_time;
  }

  if (payload.end_date !== undefined) {
    updateData.endDate = toDateOnly(payload.end_date);
  }

  if (payload.end_time !== undefined) {
    updateData.endTime = payload.end_time;
  }

  if (payload.is_recurring !== undefined) {
    updateData.isRecurring = payload.is_recurring;
  }

  if (payload.is_active !== undefined) {
    updateData.isActive = payload.is_active;
  }

  await db
    .update(contactEvent)
    .set(updateData)
    .where(
      and(
        eq(contactEvent.id, eventId),
        eq(contactEvent.userId, LOCAL_USER_ID),
        isNull(contactEvent.deletedAt)
      )
    );
    const shouldRefreshReminders =
      payload.start_date !== undefined ||
      payload.start_time !== undefined ||
      payload.type !== undefined ||
      payload.is_recurring !== undefined ||
      payload.is_active !== undefined;

    if (shouldRefreshReminders) {
      await refreshEventRemindersAfterEventUpdate(eventId);
    }
  return fetchEventById(eventId);
}

export async function fetchHomeSummary(): Promise<HomeSummaryDTO> {
  const today = todayDateOnly();

  const baseConditions = and(
    eq(contactEvent.userId, LOCAL_USER_ID),
    eq(contactEvent.isActive, true),
    isNull(contactEvent.deletedAt),
    isNull(contact.deletedAt)
  );

  // One query, then dates are computed here: a birthday saved as 1990-05-01
  // must show up every year, which a SQL comparison on start_date can't do.
  const rows = await db
    .select({
      event: contactEvent,
      contactRow: contact,
    })
    .from(contactEvent)
    .innerJoin(contact, eq(contactEvent.contactId, contact.id))
    .where(baseConditions)
    .orderBy(asc(contactEvent.startTime));

  type Row = (typeof rows)[number];
  const upcomingEntries: { row: Row; date: string }[] = [];
  const recentEntries: { row: Row; date: string }[] = [];

  for (const row of rows) {
    const { startDate, isRecurring } = row.event;

    if (isRecurring) {
      const next = nextOccurrenceYMD(startDate, true, today);
      if (next) upcomingEntries.push({ row, date: next });

      const previous = previousOccurrenceYMD(startDate, today);
      if (previous && daysBetweenYMD(previous, today) <= RECENT_DAYS) {
        recentEntries.push({ row, date: previous });
      }
    } else if (startDate >= today) {
      upcomingEntries.push({ row, date: startDate });
    } else {
      recentEntries.push({ row, date: startDate });
    }
  }

  upcomingEntries.sort((a, b) => a.date.localeCompare(b.date));
  recentEntries.sort((a, b) => b.date.localeCompare(a.date));

  const toHome = (entry: { row: Row; date: string }) =>
    mapHomeEventToApi(entry.row, entry.date);

  const activeContacts = await db
    .select()
    .from(contact)
    .where(
      and(
        eq(contact.userId, LOCAL_USER_ID),
        isNull(contact.deletedAt)
      )
    );

  const todayItems = upcomingEntries
    .filter((entry) => entry.date === today)
    .map(toHome);
  const upcomingItems = upcomingEntries.map(toHome);
  const recentlyCelebratedItems = recentEntries.slice(0, 5).map(toHome);

  const upcomingWeekCount = upcomingItems.filter(
    (item) => item.days_until >= 0 && item.days_until <= 7
  ).length;

  const typeCountMap: Record<EventTypeValue, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
  };

  upcomingItems.forEach((item) => {
    typeCountMap[item.type] = (typeCountMap[item.type] ?? 0) + 1;
  });

  const typeInsights = Object.entries(typeCountMap)
    .filter(([_, count]) => count > 0)
    .map(([type, count]) => ({
      type: Number(type) as EventTypeValue,
      count,
    }));

  return {
    today: todayItems,
    upcoming: upcomingItems,
    recently_celebrated: recentlyCelebratedItems,
    type_insights: typeInsights,
    meta: {
      upcoming_week_count: upcomingWeekCount,
      total_contacts: activeContacts.length,
    },
  };
}