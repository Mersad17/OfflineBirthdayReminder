// src/reminders/notificationSync.ts
// Keeps the phone's scheduled notifications in line with the reminders saved
// in SQLite. This is the only place that schedules event reminders.
//
// Why a sync instead of "schedule once when the reminder is created":
// - a phone notification fires once, but birthdays come back every year, so
//   the next one must be scheduled after each birthday;
// - iOS keeps only 64 pending notifications per app (Android fails at 500),
//   so only the soonest ones are scheduled and the rest follow later;
// - turning notifications off and on again, restoring a backup, or deleting
//   a contact must all end with the same, correct schedule.
//
// It runs when the app starts or comes back to the foreground, and after any
// reminder change. It also refreshes the Sunday summary (home/weeklySummary.ts).
import i18n from "../i18n";
import * as Notifications from "expo-notifications";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { db } from "../db/client";
import { contact, contactEvent, contactMemory, reminder } from "../db/schema";
import { REMINDER_STATUS } from "../events/types";
import { anniversaryInYear, daysBetweenYMD, parseYMD, toYMD } from "../events/occurrence";
import { fetchPushStatus } from "../notifications/api";
import {
  buildReminderNotificationContent,
  ensureNotificationPermissions,
  notificationKindFromEventType,
  scheduleNotificationContent,
} from "../notifications/notification";
import { CATEGORY_WISH, CATEGORY_WISH_WITH_PHONE } from "../notifications/categories";
import { cleanPhone } from "../contacts/phone";
import { calculateReminderSendAt, parseTime } from "./reminderScheduling";
import { scheduleWeeklySummary } from "../home/weeklySummary";
import { GIFT_STATUS_TO_TYPE, giftIdeasList, wantsGiftHint } from "../gifts/gifts";

/** Leaves room under iOS's 64 for check-in reminders and test notifications. */
export const MAX_SCHEDULED_REMINDERS = 50;
/** iOS keeps at most 64 pending notifications per app and silently drops the rest */
const IOS_PENDING_LIMIT = 64;
/** Kept free for the Sunday summary and a test notification */
const RESERVED_SLOTS = 2;
/** Event reminders always get at least this many slots, however many check-ins exist */
const MIN_REMINDER_SLOTS = 30;

const IDENTIFIER_PREFIX = "reminder-";
/** Check-in reminders share the prefix but are managed elsewhere. */
const CHECK_IN_PREFIX = "reminder-checkin-";

type ReminderRow = typeof reminder.$inferSelect;
type EventRow = typeof contactEvent.$inferSelect;
type ContactRow = typeof contact.$inferSelect;
type Row = { reminderRow: ReminderRow; eventRow: EventRow; contactRow: ContactRow };

export type ReminderSyncResult = {
  /** false when notifications are off in the app or blocked by the phone */
  notificationsEnabled: boolean;
  scheduled: number;
  kept: number;
  cancelled: number;
  /** Reminders with nothing left to send (one-off, already in the past) */
  skipped: number;
  /** Future reminders waiting for a free slot (beyond MAX_SCHEDULED_REMINDERS) */
  waiting: number;
  failed: number;
};

export function reminderIdentifier(reminderId: string) {
  return `${IDENTIFIER_PREFIX}${reminderId}`;
}

// ---------------------------------------------------------------------------
// Timing
// ---------------------------------------------------------------------------

/**
 * Next moment this reminder should fire, and the date of the event it is for.
 * Null when there is nothing left to send.
 */
export function nextReminderSendAt(
  reminderRow: Pick<ReminderRow, "daysBefore" | "absoluteDatetime" | "sendAt" | "timeOfDay">,
  eventRow: EventRow,
  now: Date = new Date()
): { sendAt: Date; eventDate: string } | null {
  const useAbsolute = reminderRow.absoluteDatetime && reminderRow.daysBefore == null;

  if (!eventRow.isRecurring || useAbsolute) {
    // One-off: a single moment, never moved to next year
    const sendAt = calculateReminderSendAt({
      eventRow,
      daysBefore: reminderRow.daysBefore,
      absoluteDatetime: reminderRow.absoluteDatetime,
      sendAt: reminderRow.sendAt,
      timeOfDay: reminderRow.timeOfDay,
    });
    if (!sendAt || sendAt.getTime() <= now.getTime()) return null;
    return { sendAt, eventDate: eventRow.startDate.slice(0, 10) };
  }

  // Yearly: the first occurrence whose reminder time is still ahead
  const start = parseYMD(eventRow.startDate);
  if (!start) return null;

  const daysBefore = Math.max(0, reminderRow.daysBefore ?? 0);
  const { hour, minute } = parseTime(reminderRow.timeOfDay ?? eventRow.startTime ?? "09:00");

  // A reminder can be up to a year before its event, so look two years ahead
  for (let offset = 0; offset <= 2; offset += 1) {
    const eventDate = anniversaryInYear(start.month, start.day, now.getFullYear() + offset);
    if (eventDate < eventRow.startDate.slice(0, 10)) continue; // starts in a later year
    const event = parseYMD(eventDate)!;
    const sendAt = new Date(event.year, event.month - 1, event.day - daysBefore, hour, minute, 0, 0);
    if (sendAt.getTime() > now.getTime()) return { sendAt, eventDate };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Notification text and buttons
// ---------------------------------------------------------------------------

function contactName(row: ContactRow) {
  return `${row.firstName || ""} ${row.lastName || ""}`.trim();
}

/** Days from the notification to the event (0 = on the day). */
function daysBefore(sendAt: Date, eventDate: string) {
  return daysBetweenYMD(toYMD(sendAt), eventDate);
}

export function buildReminderContent(
  row: Row,
  sendAt: Date,
  eventDate: string,
  giftIdeas: string[] = []
) {
  const { eventRow, contactRow, reminderRow } = row;
  const name = contactName(contactRow);
  const daysUntilEvent = daysBefore(sendAt, eventDate);
  const giftLine =
    giftIdeas.length > 0 && wantsGiftHint(eventRow.type, daysUntilEvent)
      ? String(i18n.t("notify:giftIdeas", { ideas: giftIdeasList(giftIdeas) }))
      : null;
  const wishable = eventRow.type === 1 || eventRow.type === 2;

  // Call / Text / Wished buttons only make sense on the day itself
  const categoryIdentifier =
    wishable && daysUntilEvent === 0
      ? cleanPhone(contactRow.phone)
        ? CATEGORY_WISH_WITH_PHONE
        : CATEGORY_WISH
      : null;

  return buildReminderNotificationContent({
    kind: notificationKindFromEventType(eventRow.type),
    reminderId: reminderRow.id,
    eventId: eventRow.id,
    contactId: eventRow.contactId,
    contactName: name,
    eventTitle: eventRow.title || String(i18n.t("notify:reminder")),
    // Birthdays and anniversaries get their own wording (see getNotificationCopy)
    message: wishable
      ? null
      : name
      ? String(i18n.t("notify:rememberFor", { name }))
      : String(i18n.t("notify:youHaveReminder")),
    daysUntilEvent,
    eventType: eventRow.type,
    categoryIdentifier,
    extraLine: giftLine,
  });
}

/** Open gift ideas (not bought or given yet) per contact, oldest first. */
async function loadGiftIdeas(contactIds: string[]): Promise<Map<string, string[]>> {
  const ideas = new Map<string, string[]>();
  if (contactIds.length === 0) return ideas;

  const rows = await db
    .select({ contactId: contactMemory.contactId, text: contactMemory.text })
    .from(contactMemory)
    .where(
      and(
        inArray(contactMemory.contactId, contactIds),
        eq(contactMemory.memoryType, GIFT_STATUS_TO_TYPE.idea),
        isNull(contactMemory.deletedAt)
      )
    )
    .orderBy(asc(contactMemory.createdAt));

  for (const row of rows) {
    const list = ideas.get(row.contactId) ?? [];
    list.push(row.text);
    ideas.set(row.contactId, list);
  }
  return ideas;
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

async function loadActiveReminders(): Promise<Row[]> {
  return db
    .select({ reminderRow: reminder, eventRow: contactEvent, contactRow: contact })
    .from(reminder)
    .innerJoin(contactEvent, eq(reminder.eventId, contactEvent.id))
    .innerJoin(contact, eq(contactEvent.contactId, contact.id))
    .where(
      and(
        isNull(reminder.deletedAt),
        eq(reminder.isActive, true),
        eq(reminder.status, REMINDER_STATUS.PENDING),
        isNull(contactEvent.deletedAt),
        eq(contactEvent.isActive, true),
        isNull(contact.deletedAt)
      )
    );
}

function isManagedIdentifier(identifier: string) {
  return identifier.startsWith(IDENTIFIER_PREFIX) && !identifier.startsWith(CHECK_IN_PREFIX);
}

function sameTime(a: Date | null | undefined, b: Date) {
  return !!a && a.getTime() === b.getTime();
}

async function runSync(askPermission: boolean): Promise<ReminderSyncResult> {
  const result: ReminderSyncResult = {
    notificationsEnabled: false,
    scheduled: 0,
    kept: 0,
    cancelled: 0,
    skipped: 0,
    waiting: 0,
    failed: 0,
  };

  const status = await fetchPushStatus();
  if (!status.app_enabled) return result; // the user turned reminders off in the app

  let granted = status.permission_granted;
  if (!granted && askPermission && status.can_ask_again !== false) {
    granted = await ensureNotificationPermissions();
  }
  if (!granted) return result;
  result.notificationsEnabled = true;

  const now = new Date();
  const rows = await loadActiveReminders();

  const planned: { row: Row; sendAt: Date; eventDate: string }[] = [];
  for (const row of rows) {
    const next = nextReminderSendAt(row.reminderRow, row.eventRow, now);
    if (next) planned.push({ row, ...next });
    else result.skipped += 1;
  }
  planned.sort((a, b) => a.sendAt.getTime() - b.sendAt.getTime());

  const scheduledList = await Notifications.getAllScheduledNotificationsAsync();
  const scheduled = new Map(scheduledList.map((n) => [n.identifier, n]));

  // "Talk every X days" check-ins use slots too: shrink the budget so the
  // total stays under the iOS limit
  const checkIns = scheduledList.filter((n) => n.identifier.startsWith(CHECK_IN_PREFIX)).length;
  const budget = Math.max(
    MIN_REMINDER_SLOTS,
    Math.min(MAX_SCHEDULED_REMINDERS, IOS_PENDING_LIMIT - RESERVED_SLOTS - checkIns)
  );

  const wanted = planned.slice(0, budget);
  const waiting = planned.slice(budget);
  result.waiting = waiting.length;

  const wantedIds = new Set(wanted.map((p) => reminderIdentifier(p.row.reminderRow.id)));

  // Birthday reminders shortly before the day list the person's gift ideas
  let giftIdeas = new Map<string, string[]>();
  try {
    giftIdeas = await loadGiftIdeas([
      ...new Set(
        wanted
          .filter((p) => wantsGiftHint(p.row.eventRow.type, daysBefore(p.sendAt, p.eventDate)))
          .map((p) => p.row.eventRow.contactId)
      ),
    ]);
  } catch (error) {
    console.log("Loading gift ideas for reminders failed:", error);
  }

  // 1. Remove notifications that no longer match a wanted reminder
  //    (deleted, disabled, already past, or pushed out by sooner ones)
  for (const identifier of scheduled.keys()) {
    if (!isManagedIdentifier(identifier) || wantedIds.has(identifier)) continue;
    try {
      await Notifications.cancelScheduledNotificationAsync(identifier);
      result.cancelled += 1;
    } catch (error) {
      console.log("Cancel stale reminder notification failed:", error);
    }
  }

  // 2. Schedule what is missing or changed; keep what is already right
  for (const { row, sendAt, eventDate } of wanted) {
    const id = row.reminderRow.id;
    const identifier = reminderIdentifier(id);
    const content = buildReminderContent(
      row,
      sendAt,
      eventDate,
      giftIdeas.get(row.eventRow.contactId) ?? []
    );
    const existing = scheduled.get(identifier);

    const unchanged =
      existing &&
      row.reminderRow.notificationId === identifier &&
      sameTime(row.reminderRow.sendAt, sendAt) &&
      existing.content.title === content.title &&
      existing.content.body === content.body;

    if (unchanged) {
      result.kept += 1;
      continue;
    }

    const notificationId = await scheduleNotificationContent({ identifier, content, sendAt });

    if (notificationId) result.scheduled += 1;
    else result.failed += 1;

    await db
      .update(reminder)
      .set({ sendAt, notificationId, updatedAt: new Date() })
      .where(eq(reminder.id, id));
  }

  // 3. Reminders waiting for a slot: keep their next date, no notification yet
  for (const { row, sendAt } of waiting) {
    if (row.reminderRow.notificationId === null && sameTime(row.reminderRow.sendAt, sendAt)) continue;
    await db
      .update(reminder)
      .set({ sendAt, notificationId: null, updatedAt: new Date() })
      .where(eq(reminder.id, row.reminderRow.id));
  }

  // 4. The Sunday summary (its own identifier, outside the reminder slots)
  try {
    await scheduleWeeklySummary(now);
  } catch (error) {
    console.log("Weekly summary not scheduled:", error);
  }

  return result;
}

// ---------------------------------------------------------------------------
// Public API: one sync at a time; calls made meanwhile share the next run.
// ---------------------------------------------------------------------------

let running: Promise<ReminderSyncResult> | null = null;
let rerunRequested = false;
let rerunAskPermission = false;
let batchDepth = 0;
let batchPending = false;
let batchAskPermission = false;

/**
 * Brings scheduled notifications in line with the database.
 * `askPermission`: may show the system permission prompt (only after a user
 * action such as creating a reminder, never on app start).
 */
export function syncReminderNotifications(
  options: { askPermission?: boolean } = {}
): Promise<ReminderSyncResult> {
  const askPermission = options.askPermission ?? false;

  if (batchDepth > 0) {
    batchPending = true;
    batchAskPermission = batchAskPermission || askPermission;
    return Promise.resolve(emptyResult());
  }

  if (running) {
    rerunRequested = true;
    rerunAskPermission = rerunAskPermission || askPermission;
    return running;
  }

  running = (async () => {
    let ask = askPermission;
    let last = emptyResult();
    try {
      do {
        rerunRequested = false;
        try {
          last = await runSync(ask);
        } catch (error) {
          console.log("Reminder notification sync failed:", error);
        }
        ask = rerunAskPermission;
        rerunAskPermission = false;
      } while (rerunRequested);
      return last;
    } finally {
      running = null;
    }
  })();

  return running;
}

/**
 * Runs `work` (e.g. importing many contacts) and syncs once at the end
 * instead of after every single reminder.
 */
export async function withReminderSyncBatch<T>(work: () => Promise<T>): Promise<T> {
  batchDepth += 1;
  try {
    return await work();
  } finally {
    batchDepth -= 1;
    if (batchDepth === 0 && batchPending) {
      const ask = batchAskPermission;
      batchPending = false;
      batchAskPermission = false;
      await syncReminderNotifications({ askPermission: ask });
    }
  }
}

function emptyResult(): ReminderSyncResult {
  return {
    notificationsEnabled: false,
    scheduled: 0,
    kept: 0,
    cancelled: 0,
    skipped: 0,
    waiting: 0,
    failed: 0,
  };
}
