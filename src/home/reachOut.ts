// src/home/reachOut.ts
// Picks the people the user should get back in touch with, for the Home screen.
import { and, eq, isNull } from "drizzle-orm";

import { db } from "../db/client";
import { contact } from "../db/schema";
import { AppId } from "../contacts/types";

const LOCAL_USER_ID = "local";

/** Favorites with no "talk every X days" rhythm show up after this many quiet days. */
const FAVORITE_QUIET_DAYS = 30;

export type ReachOutReason =
  /** The contact has a rhythm ("talk every X days") and the date has passed. */
  | "due"
  /** A favorite you haven't talked to in a long time. */
  | "long_time"
  /** A favorite with no conversation logged yet. */
  | "never";

export type ReachOutItem = {
  contactId: AppId;
  name: string;
  reason: ReachOutReason;
  /** Days since the last logged conversation, or null if none. */
  daysSinceLastTalk: number | null;
  /** For "due": days past the planned date (0 = due today). */
  daysOverdue: number;
};

function todayYMD() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function daysBetweenYMD(from: string, to: string) {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;

  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

function reasonRank(reason: ReachOutReason) {
  return reason === "due" ? 0 : reason === "long_time" ? 1 : 2;
}

export async function fetchReachOutList(): Promise<ReachOutItem[]> {
  const today = todayYMD();

  const rows = await db
    .select({
      id: contact.id,
      firstName: contact.firstName,
      lastName: contact.lastName,
      isFavorite: contact.isFavorite,
      talkEveryDays: contact.talkEveryDays,
      talkLastAt: contact.talkLastAt,
      talkNextAt: contact.talkNextAt,
    })
    .from(contact)
    .where(and(eq(contact.userId, LOCAL_USER_ID), isNull(contact.deletedAt)));

  const items: ReachOutItem[] = [];

  for (const row of rows) {
    const name = [row.firstName, row.lastName].filter(Boolean).join(" ").trim();
    const daysSinceLastTalk = row.talkLastAt
      ? daysBetweenYMD(row.talkLastAt, today)
      : null;

    const hasRhythm =
      typeof row.talkEveryDays === "number" && row.talkEveryDays > 0;

    if (hasRhythm) {
      // A rhythm with no conversation yet counts as due right away.
      const daysOverdue = row.talkNextAt
        ? daysBetweenYMD(row.talkNextAt, today)
        : 0;

      if (daysOverdue >= 0) {
        items.push({
          contactId: row.id,
          name,
          reason: "due",
          daysSinceLastTalk,
          daysOverdue,
        });
      }
      continue;
    }

    if (!row.isFavorite) continue;

    if (daysSinceLastTalk === null) {
      items.push({
        contactId: row.id,
        name,
        reason: "never",
        daysSinceLastTalk,
        daysOverdue: 0,
      });
    } else if (daysSinceLastTalk >= FAVORITE_QUIET_DAYS) {
      items.push({
        contactId: row.id,
        name,
        reason: "long_time",
        daysSinceLastTalk,
        daysOverdue: 0,
      });
    }
  }

  return items.sort((a, b) => {
    const byReason = reasonRank(a.reason) - reasonRank(b.reason);
    if (byReason !== 0) return byReason;
    if (a.reason === "due") return b.daysOverdue - a.daysOverdue;
    return (b.daysSinceLastTalk ?? 0) - (a.daysSinceLastTalk ?? 0);
  });
}
