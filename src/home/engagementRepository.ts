// src/home/engagementRepository.ts
// Database reads for the Home extras (weekly streak, "on this day") and the
// Sunday summary. The calculations themselves live in ./engagement.ts.
import { and, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";

import { db } from "../db/client";
import { contact, contactEvent, contactMemory, interaction } from "../db/schema";
import { nextOccurrenceYMD, toYMD } from "../events/occurrence";
import { onThisDayKeys, WeeklyProgress, weeklyProgress } from "./engagement";

const LOCAL_USER_ID = "local";

/** A streak can't be longer than this, so older talks are not read. */
const STREAK_LOOKBACK_DAYS = 400;

const ON_THIS_DAY_LIMIT = 3;

function contactName(row: { firstName: string; lastName: string | null }) {
  return `${row.firstName} ${row.lastName || ""}`.trim();
}

// ---------------------------------------------------------------------------
// Weekly streak
// ---------------------------------------------------------------------------

export async function fetchWeeklyProgress(now: Date = new Date()): Promise<WeeklyProgress> {
  const since = new Date(now.getTime() - STREAK_LOOKBACK_DAYS * 86_400_000);

  const [talks, people] = await Promise.all([
    db
      .select({ contactId: interaction.contactId, happenedAt: interaction.happenedAt })
      .from(interaction)
      .innerJoin(contact, eq(interaction.contactId, contact.id))
      .where(
        and(
          isNull(interaction.deletedAt),
          isNull(contact.deletedAt),
          gte(interaction.happenedAt, since)
        )
      ),
    db
      .select({ count: sql<number>`count(*)` })
      .from(contact)
      .where(and(eq(contact.userId, LOCAL_USER_ID), isNull(contact.deletedAt))),
  ]);

  return weeklyProgress(talks, Number(people[0]?.count ?? 0), now);
}

// ---------------------------------------------------------------------------
// On this day
// ---------------------------------------------------------------------------

export type OnThisDayItem = {
  key: string;
  kind: "talk" | "note";
  contactId: string;
  name: string;
  yearsAgo: number;
  /** The talk's note or the note's text, if any */
  text: string | null;
};

export async function fetchOnThisDay(now: Date = new Date()): Promise<OnThisDayItem[]> {
  const keys = onThisDayKeys(now);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Earlier years only: anything before Jan 1 of this year
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  // Dates are stored in milliseconds; compare month-day in the phone's time zone
  const talkDay = sql<string>`strftime('%m-%d', ${interaction.happenedAt} / 1000, 'unixepoch', 'localtime')`;
  const noteDay = sql<string>`strftime('%m-%d', ${contactMemory.createdAt} / 1000, 'unixepoch', 'localtime')`;

  const [talks, notes] = await Promise.all([
    db
      .select({
        id: interaction.id,
        contactId: interaction.contactId,
        happenedAt: interaction.happenedAt,
        note: interaction.note,
        firstName: contact.firstName,
        lastName: contact.lastName,
      })
      .from(interaction)
      .innerJoin(contact, eq(interaction.contactId, contact.id))
      .where(
        and(
          isNull(interaction.deletedAt),
          isNull(contact.deletedAt),
          lt(interaction.happenedAt, startOfYear),
          inArray(talkDay, keys)
        )
      ),
    db
      .select({
        id: contactMemory.id,
        contactId: contactMemory.contactId,
        createdAt: contactMemory.createdAt,
        text: contactMemory.text,
        firstName: contact.firstName,
        lastName: contact.lastName,
      })
      .from(contactMemory)
      .innerJoin(contact, eq(contactMemory.contactId, contact.id))
      .where(
        and(
          isNull(contactMemory.deletedAt),
          isNull(contact.deletedAt),
          inArray(contactMemory.memoryType, ["note", "important"]),
          lt(contactMemory.createdAt, startOfYear),
          inArray(noteDay, keys)
        )
      ),
  ]);

  const yearsAgo = (date: Date) => startOfToday.getFullYear() - date.getFullYear();

  const items: OnThisDayItem[] = [
    ...talks.map((row) => ({
      key: `talk-${row.id}`,
      kind: "talk" as const,
      contactId: row.contactId,
      name: contactName(row),
      yearsAgo: yearsAgo(row.happenedAt),
      text: row.note?.trim() || null,
    })),
    ...notes.map((row) => ({
      key: `note-${row.id}`,
      kind: "note" as const,
      contactId: row.contactId,
      name: contactName(row),
      yearsAgo: yearsAgo(row.createdAt),
      text: row.text?.trim() || null,
    })),
  ];

  // Most recent year first; with text before without (more to remember)
  items.sort((a, b) => a.yearsAgo - b.yearsAgo || Number(!!b.text) - Number(!!a.text));
  return items.slice(0, ON_THIS_DAY_LIMIT);
}

// ---------------------------------------------------------------------------
// Sunday summary: dates in the week after the summary is sent
// ---------------------------------------------------------------------------

export type WeekAheadItem = { name: string; date: string; type: number };

/** Dates from the day after `sendAt` through 7 days later (Monday to Sunday). */
export async function fetchWeekAhead(sendAt: Date): Promise<WeekAheadItem[]> {
  const from = toYMD(new Date(sendAt.getFullYear(), sendAt.getMonth(), sendAt.getDate() + 1));
  const to = toYMD(new Date(sendAt.getFullYear(), sendAt.getMonth(), sendAt.getDate() + 7));

  const rows = await db
    .select({
      startDate: contactEvent.startDate,
      isRecurring: contactEvent.isRecurring,
      type: contactEvent.type,
      firstName: contact.firstName,
      lastName: contact.lastName,
    })
    .from(contactEvent)
    .innerJoin(contact, eq(contactEvent.contactId, contact.id))
    .where(
      and(
        eq(contactEvent.userId, LOCAL_USER_ID),
        eq(contactEvent.isActive, true),
        isNull(contactEvent.deletedAt),
        isNull(contact.deletedAt)
      )
    );

  const items: WeekAheadItem[] = [];
  for (const row of rows) {
    const date = nextOccurrenceYMD(row.startDate, row.isRecurring, from);
    if (date && date >= from && date <= to) {
      items.push({ name: row.firstName.trim() || contactName(row), date, type: row.type });
    }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}
