// src/reminders/smartReminderRepository.ts
import i18n from "../i18n";
import { AppId } from "../contacts/types";
import { createEvent } from "../events/repository";
import { EventTypeValue } from "../events/types";
import { createReminder } from "./repository";

const EVENT_TYPE_OTHER: EventTypeValue = 6;

const DEFAULT_TIME_OF_DAY = "09:00";

function todayStart() {
  const date = new Date();

  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseDate(value?: string | null) {
  if (!value) return null;

  const normalized = value.includes("T") ? value : `${value}T00:00:00`;
  const date = new Date(normalized);

  return Number.isNaN(date.getTime()) ? null : date;
}

function addDays(date: Date, days: number) {
  const copy = new Date(date);

  copy.setDate(copy.getDate() + days);

  return copy;
}

function toYMD(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  return `${y}-${m}-${d}`;
}

function normalizeTime(time?: string | null) {
  if (!time) return DEFAULT_TIME_OF_DAY;

  const [hourRaw, minuteRaw] = time.split(":");

  const hour = Number(hourRaw);
  const minute = Number(minuteRaw);

  if (
    Number.isNaN(hour) ||
    Number.isNaN(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return DEFAULT_TIME_OF_DAY;
  }

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function buildDateTime(date: Date, time?: string | null) {
  const safeTime = normalizeTime(time);
  const [hour, minute] = safeTime.split(":").map(Number);

  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hour,
    minute,
    0,
    0
  );
}

function ensureFutureDateTime(date: Date, time?: string | null) {
  const candidate = buildDateTime(date, time);

  if (candidate.getTime() > Date.now()) {
    return candidate;
  }

  return buildDateTime(addDays(todayStart(), 1), time);
}

function cleanText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export async function createRelativeSmartReminder(args: {
  contactId: AppId;
  text: string;
  daysFromNow: number;
  timeOfDay?: string | null;
}) {
  const text = cleanText(args.text);

  if (!text) {
    throw new Error(String(i18n.t("shared:errors.writeWhat")));
  }

  if (args.daysFromNow < 0) {
    throw new Error(String(i18n.t("shared:errors.futureDate")));
  }

  const timeOfDay = normalizeTime(args.timeOfDay);
  const sendAt = ensureFutureDateTime(
    addDays(todayStart(), args.daysFromNow),
    timeOfDay
  );

  const event = await createEvent({
    contact: args.contactId,
    title: text,
    type: EVENT_TYPE_OTHER,
    start_date: toYMD(sendAt),
    start_time: timeOfDay,
    is_recurring: false,
    is_active: true,
  });

  return createReminder(event.id, {
    event: event.id,
    send_at: sendAt.toISOString(),
    absolute_datetime: sendAt.toISOString(),
    time_of_day: timeOfDay,
    is_active: true,
  });
}

export async function createCustomDateSmartReminder(args: {
  contactId: AppId;
  text: string;
  date: string;
  timeOfDay?: string | null;
}) {
  const text = cleanText(args.text);

  if (!text) {
    throw new Error(String(i18n.t("shared:errors.writeWhat")));
  }

  const parsedDate = parseDate(args.date);

  if (!parsedDate) {
    throw new Error(String(i18n.t("shared:errors.validDate")));
  }

  const timeOfDay = normalizeTime(args.timeOfDay);
  const sendAt = ensureFutureDateTime(parsedDate, timeOfDay);

  const event = await createEvent({
    contact: args.contactId,
    title: text,
    type: EVENT_TYPE_OTHER,
    start_date: toYMD(sendAt),
    start_time: timeOfDay,
    is_recurring: false,
    is_active: true,
  });

  return createReminder(event.id, {
    event: event.id,
    send_at: sendAt.toISOString(),
    absolute_datetime: sendAt.toISOString(),
    time_of_day: timeOfDay,
    is_active: true,
  });
}

