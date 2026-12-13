// src/notifications/notificationNavigation.ts
// What happens when the user taps a reminder notification or one of its
// buttons (Call / Text / Wished ✓).
import i18n from "../i18n";
import { useEffect } from "react";
import { Alert } from "react-native";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { openContactFromNotification, openHomeFromNotification } from "./navigationRef";
import { WEEKLY_SUMMARY_TYPE } from "../home/weeklySummary";
import { ACTION_CALL, ACTION_TEXT, ACTION_WISHED } from "./categories";
import { fetchContactById } from "../contacts/repository";
import { cleanPhone } from "../contacts/phone";
import { callPhone, logWished, textPhone, wishMessage } from "../contacts/quickActions";
import { celebrate, showToast } from "../components/ui";

type NotificationData = {
  type?: unknown;
  contactId?: unknown;
  contactName?: unknown;
  eventType?: unknown;
};

export function useNotificationTapNavigation() {
  useEffect(() => {
    let active = true;

    async function handleLastNotificationResponse() {
      try {
        const response = await Notifications.getLastNotificationResponseAsync();
        if (active && response) await handleNotificationResponse(response);
      } catch (error) {
        console.log("Read last notification response failed:", error);
      }
    }

    void handleLastNotificationResponse();

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      if (active) void handleNotificationResponse(response);
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
}

// ---------------------------------------------------------------------------
// De-duplication: the same response arrives from the listener and from
// "last response" on a cold start, and again on later starts until cleared.
// Handling it twice would log "wished" twice, so remember what was handled.
// ---------------------------------------------------------------------------
const HANDLED_KEY = "handled_notification_responses";
const HANDLED_MAX = 50;
const inFlight = new Set<string>();

function responseKey(response: Notifications.NotificationResponse) {
  const { notification, actionIdentifier } = response;
  return `${notification.request.identifier}|${notification.date}|${actionIdentifier}`;
}

async function readHandled(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(HANDLED_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function markHandled(key: string) {
  try {
    const list = (await readHandled()).filter((k) => k !== key);
    list.push(key);
    await AsyncStorage.setItem(HANDLED_KEY, JSON.stringify(list.slice(-HANDLED_MAX)));
  } catch {
    // The in-memory guard still prevents doubles in this session
  }
}

// ---------------------------------------------------------------------------

async function callOrText(contactId: string, mode: "call" | "text", eventType: number | null) {
  let person;
  try {
    person = await fetchContactById(contactId);
  } catch {
    Alert.alert(String(i18n.t("notify:actions.notFound")), String(i18n.t("notify:actions.notFoundText")));
    return;
  }

  const phone = cleanPhone(person.phone);
  if (!phone) {
    Alert.alert(String(i18n.t("notify:actions.noPhone")), String(i18n.t("notify:actions.noPhoneText", { name: person.first_name })));
    return;
  }

  if (mode === "call") await callPhone(phone);
  else await textPhone(phone, wishMessage(person.first_name, eventType));
}

async function markWished(contactId: string, contactName: string, eventType: number | null) {
  try {
    await logWished(contactId, eventType);
  } catch (error) {
    console.log("Log wished failed:", error);
    Alert.alert(String(i18n.t("notify:actions.notSaved")), String(i18n.t("notify:actions.notSavedText")), [
      { text: String(i18n.t("common:common.cancel")), style: "cancel" },
      { text: String(i18n.t("common:common.tryAgain")), onPress: () => void markWished(contactId, contactName, eventType) },
    ]);
    return;
  }
  // Opened after saving so the contact page shows the new interaction
  openContactFromNotification({ contactId, contactName });
  celebrate();
  showToast(String(i18n.t("notify:actions.wished")));
}

export async function handleNotificationResponse(response: Notifications.NotificationResponse) {
  const key = responseKey(response);
  if (inFlight.has(key)) return;
  inFlight.add(key);

  try {
    if ((await readHandled()).includes(key)) return;
    await markHandled(key);

    const data = (response.notification.request.content.data ?? {}) as NotificationData;
    if (data.type === WEEKLY_SUMMARY_TYPE) {
      openHomeFromNotification();
      return;
    }
    if (data.type !== "relationship_reminder") return;

    const contactId = normalizeString(data.contactId);
    if (!contactId) return;

    const contactName = normalizeString(data.contactName) || "Contact";
    const eventType = Number(data.eventType) || null;
    const action = response.actionIdentifier;

    if (action !== Notifications.DEFAULT_ACTION_IDENTIFIER) {
      // Android keeps the notification after a button press: remove it
      Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(() => {});
    }

    switch (action) {
      case ACTION_CALL:
        openContactFromNotification({ contactId, contactName });
        await callOrText(contactId, "call", eventType);
        return;
      case ACTION_TEXT:
        openContactFromNotification({ contactId, contactName });
        await callOrText(contactId, "text", eventType);
        return;
      case ACTION_WISHED:
        await markWished(contactId, contactName, eventType);
        return;
      default:
        openContactFromNotification({ contactId, contactName });
    }
  } finally {
    inFlight.delete(key);
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
  }
}

function normalizeString(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).trim();
}
