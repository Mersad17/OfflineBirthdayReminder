// src/contacts/quickActions.ts
// Reaching out to a contact: call, text, and logging "wished".
// Used by the notification buttons.
import i18n from "../i18n";
import { Alert, Linking, Platform } from "react-native";

import { createInteraction } from "../interactions/repository";
import { InteractionType } from "../interactions/types";
import { cleanPhone } from "./phone";
import { EVENT_ANNIVERSARY, EVENT_BIRTHDAY, wishTemplateKey } from "./wishTemplates";

/** A ready-made message for the day (see wishTemplates.ts); "" for other events. */
export function wishMessage(firstName: string, eventType?: number | null, today = new Date()) {
  const name = (firstName || "").trim();
  const key = wishTemplateKey(name, eventType, today);
  return key ? String(i18n.t(key, { name })) : "";
}

export function wishNote(eventType?: number | null) {
  if (eventType === EVENT_BIRTHDAY) return String(i18n.t("notify:actions.wishedBirthday"));
  if (eventType === EVENT_ANNIVERSARY) return String(i18n.t("notify:actions.wishedAnniversary"));
  return String(i18n.t("notify:actions.wishedThem"));
}

async function openUrl(url: string, failText: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(String(i18n.t("notify:actions.cantOpen")), failText);
  }
}

export async function callPhone(phone: string) {
  await openUrl(`tel:${cleanPhone(phone)}`, String(i18n.t("notify:actions.cantOpenPhone")));
}

export async function textPhone(phone: string, body?: string) {
  const number = cleanPhone(phone);
  if (!body) return openUrl(`sms:${number}`, String(i18n.t("notify:actions.cantOpenMessages")));
  // iOS expects "&body=", Android "?body="
  const separator = Platform.OS === "ios" ? "&" : "?";
  await openUrl(`sms:${number}${separator}body=${encodeURIComponent(body)}`, String(i18n.t("notify:actions.cantOpenMessages")));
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
