// src/notifications/categories.ts
// Button sets shown on reminder notifications. Kept free of app imports so any
// module can use the constants without creating import cycles (i18n has no
// app imports, so it is safe here).
import * as Notifications from "expo-notifications";
import i18n from "../i18n";
import { Platform } from "react-native";

/** Birthday / anniversary on the day, contact has a phone number */
export const CATEGORY_WISH_WITH_PHONE = "event_today_phone";
/** Birthday / anniversary on the day, no phone number */
export const CATEGORY_WISH = "event_today";

export const ACTION_CALL = "call";
export const ACTION_TEXT = "text";
export const ACTION_WISHED = "wished";

/** Registers the button sets. Safe to call on every app start. */
export async function registerNotificationCategories() {
  if (Platform.OS === "web") return;

  // Every button opens the app: dialing, the SMS composer and saving to the
  // local database all need the app running.
  const options = { opensAppToForeground: true };
  const call = { identifier: ACTION_CALL, buttonTitle: String(i18n.t("notify:buttons.call")), options };
  const text = { identifier: ACTION_TEXT, buttonTitle: String(i18n.t("notify:buttons.text")), options };
  const wished = { identifier: ACTION_WISHED, buttonTitle: String(i18n.t("notify:buttons.wished")), options };

  try {
    await Promise.all([
      Notifications.setNotificationCategoryAsync(CATEGORY_WISH_WITH_PHONE, [call, text, wished]),
      Notifications.setNotificationCategoryAsync(CATEGORY_WISH, [wished]),
    ]);
  } catch (error) {
    console.log("Register notification categories failed:", error);
  }
}
