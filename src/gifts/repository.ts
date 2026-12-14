// src/gifts/repository.ts
// Saving and loading gift ideas (rules in gifts.ts). Every change re-syncs
// reminders, because birthday reminders mention open gift ideas.
import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { db } from "../db/client";
import { contactMemory } from "../db/schema";
import { createId } from "../lib/id";
import { syncReminderNotifications } from "../reminders/notificationSync";
import {
  cleanGiftText,
  Gift,
  GIFT_MEMORY_TYPES,
  GIFT_STATUS_TO_TYPE,
  giftStatusFromType,
  GiftStatus,
  sortGifts,
} from "./gifts";

function resync() {
  syncReminderNotifications().catch((error) =>
    console.log("Reminder sync after gift change failed:", error)
  );
}

export async function fetchGiftsForContact(contactId: string): Promise<Gift[]> {
  const rows = await db
    .select()
    .from(contactMemory)
    .where(
      and(
        eq(contactMemory.contactId, contactId),
        inArray(contactMemory.memoryType, GIFT_MEMORY_TYPES),
        isNull(contactMemory.deletedAt)
      )
    )
    .orderBy(asc(contactMemory.createdAt));

  const gifts: Gift[] = [];
  for (const row of rows) {
    const status = giftStatusFromType(row.memoryType);
    if (!status) continue;
    gifts.push({
      id: row.id,
      contactId: row.contactId,
      text: row.text,
      status,
      createdAt: row.createdAt,
    });
  }
  return sortGifts(gifts);
}

/** Returns false when the text was empty. */
export async function addGiftIdea(contactId: string, text: string): Promise<boolean> {
  const clean = cleanGiftText(text);
  if (!clean) return false;

  const now = new Date();
  await db.insert(contactMemory).values({
    id: await createId(),
    contactId,
    text: clean,
    memoryType: GIFT_STATUS_TO_TYPE.idea,
    date: null,
    isPinned: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });
  resync();
  return true;
}

export async function setGiftStatus(giftId: string, status: GiftStatus) {
  await db
    .update(contactMemory)
    .set({ memoryType: GIFT_STATUS_TO_TYPE[status], updatedAt: new Date() })
    .where(
      and(
        eq(contactMemory.id, giftId),
        inArray(contactMemory.memoryType, GIFT_MEMORY_TYPES),
        isNull(contactMemory.deletedAt)
      )
    );
  resync();
}

export async function deleteGift(giftId: string) {
  const now = new Date();
  await db
    .update(contactMemory)
    .set({ deletedAt: now, updatedAt: now })
    .where(
      and(
        eq(contactMemory.id, giftId),
        inArray(contactMemory.memoryType, GIFT_MEMORY_TYPES),
        isNull(contactMemory.deletedAt)
      )
    );
  resync();
}
