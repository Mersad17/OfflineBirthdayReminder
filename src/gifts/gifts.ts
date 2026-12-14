// src/gifts/gifts.ts
// Gift ideas for a person. Pure rules only (no database), tested in
// __tests__/gifts.test.ts.
//
// Gifts are stored in the contact_memory table with their own memory types,
// so backups already carry them and no database change was needed. Normal
// memory lists leave these types out (see GIFT_MEMORY_TYPES).

export type GiftStatus = "idea" | "bought" | "given";

export const GIFT_STATUS_TO_TYPE: Record<GiftStatus, string> = {
  idea: "gift_idea",
  bought: "gift_bought",
  given: "gift_given",
};

export const GIFT_MEMORY_TYPES = Object.values(GIFT_STATUS_TO_TYPE);

export const GIFT_TEXT_MAX = 120;

/** Birthday reminders this many days ahead (or fewer) mention gift ideas. */
export const GIFT_HINT_MAX_DAYS = 14;

export type Gift = {
  id: string;
  contactId: string;
  text: string;
  status: GiftStatus;
  createdAt: Date;
};

export function giftStatusFromType(memoryType: string): GiftStatus | null {
  const entry = (Object.entries(GIFT_STATUS_TO_TYPE) as [GiftStatus, string][]).find(
    ([, type]) => type === memoryType
  );
  return entry ? entry[0] : null;
}

/** The next step when the user taps a gift: idea → bought → given → idea. */
export function nextGiftStatus(status: GiftStatus): GiftStatus {
  return status === "idea" ? "bought" : status === "bought" ? "given" : "idea";
}

/** Ideas first, then bought, then given; oldest first inside each group. */
export function sortGifts(gifts: Gift[]): Gift[] {
  const rank: Record<GiftStatus, number> = { idea: 0, bought: 1, given: 2 };
  return [...gifts].sort(
    (a, b) => rank[a.status] - rank[b.status] || a.createdAt.getTime() - b.createdAt.getTime()
  );
}

/** Cleans what the user typed; null when nothing is left. */
export function cleanGiftText(text: string): string | null {
  const clean = text.replace(/\s+/g, " ").trim().slice(0, GIFT_TEXT_MAX).trim();
  return clean || null;
}

/** Should this reminder mention gift ideas? Birthdays only, 1–14 days before. */
export function wantsGiftHint(eventType: number | null | undefined, daysUntilEvent: number) {
  return eventType === 1 && daysUntilEvent >= 1 && daysUntilEvent <= GIFT_HINT_MAX_DAYS;
}

/** "Watch, Book" — at most 3 ideas, the rest as "+2". */
export function giftIdeasList(ideas: string[], max = 3): string {
  const shown = ideas.slice(0, max).join(", ");
  const rest = ideas.length - max;
  return rest > 0 ? `${shown} +${rest}` : shown;
}
