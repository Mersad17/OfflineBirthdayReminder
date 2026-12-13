// src/contacts/quickActions.ts
// Reaching out to a contact: call, text, and logging "wished".
// Used by the notification buttons.
import { Alert, Linking, Platform } from "react-native";

import { createInteraction } from "../interactions/repository";
import { InteractionType } from "../interactions/types";
import { cleanPhone } from "./phone";

export const EVENT_BIRTHDAY = 1;
export const EVENT_ANNIVERSARY = 2;

/** Events where "wishing" someone makes sense. */
export function isWishable(eventType?: number | null) {
  return eventType === EVENT_BIRTHDAY || eventType === EVENT_ANNIVERSARY;
}

export function wishMessage(firstName: string, eventType?: number | null) {
  if (eventType === EVENT_BIRTHDAY) return `Happy birthday ${firstName}! 🎂`;
  if (eventType === EVENT_ANNIVERSARY) return `Happy anniversary ${firstName}! 💍`;
  return "";
}

export function wishNote(eventType?: number | null) {
  if (eventType === EVENT_BIRTHDAY) return "Wished happy birthday 🎂";
  if (eventType === EVENT_ANNIVERSARY) return "Wished happy anniversary 💍";
  return "Wished them";
}

async function openUrl(url: string, what: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert("Couldn't open", `This device can't open ${what}.`);
  }
}

export async function callPhone(phone: string) {
  await openUrl(`tel:${cleanPhone(phone)}`, "the phone app");
}

export async function textPhone(phone: string, body?: string) {
  const number = cleanPhone(phone);
  if (!body) return openUrl(`sms:${number}`, "the messages app");
  // iOS expects "&body=", Android "?body="
  const separator = Platform.OS === "ios" ? "&" : "?";
  await openUrl(`sms:${number}${separator}body=${encodeURIComponent(body)}`, "the messages app");
}

/** Saves a "wished" interaction for now. Throws if the database write fails. */
export async function logWished(contactId: string, eventType?: number | null) {
  await createInteraction({
    contact_id: contactId,
    happened_at: new Date().toISOString(),
    type: InteractionType.MESSAGE,
    note: wishNote(eventType),
    duration_minutes: null,
  });
}
