// src/contacts/wishTemplates.ts
// Ready-made birthday and anniversary messages for the "Text" button on
// notifications. The texts live in notify.json → wishTemplates (en/fr/sq).
//
// Which one? Picked from the person's name and the year: stable for that
// person all year (tapping Text twice gives the same message), different
// from person to person and from one year to the next.

export const EVENT_BIRTHDAY = 1;
export const EVENT_ANNIVERSARY = 2;

/** How many numbered templates each language has (checked by a test). */
export const WISH_TEMPLATE_COUNT = { birthday: 6, anniversary: 4 } as const;

/** A small stable hash (FNV-1a), so the choice doesn't change between runs. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value;
}

/** 1 … count */
export function pickTemplateNumber(count: number, seed: string): number {
  return (hash(seed) % count) + 1;
}

/** The translation key of the message, or null for other kinds of events. */
export function wishTemplateKey(
  firstName: string,
  eventType: number | null | undefined,
  today: Date
): string | null {
  const kind =
    eventType === EVENT_BIRTHDAY ? "birthday" : eventType === EVENT_ANNIVERSARY ? "anniversary" : null;
  if (!kind) return null;

  const name = firstName.trim();
  if (!name) return `notify:wishTemplates.${kind}NoName`;

  const number = pickTemplateNumber(
    WISH_TEMPLATE_COUNT[kind],
    `${kind}|${name.toLowerCase()}|${today.getFullYear()}`
  );
  return `notify:wishTemplates.${kind}.${number}`;
}
